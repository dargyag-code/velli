-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN PRE-D2 · BLINDAJE DE SEGURIDAD: pagos, funciones y storage.
--
-- Estado: BORRADOR. La aplica Vanessa a mano en Supabase SQL Editor. El
-- código de `fix/hardening-pre-d2` funciona con o sin ella; la migración
-- cierra en la base lo que el código ya no necesita.
--
-- Origen: `docs/AUDITORIA_INTEGRAL_POST_PASO5.md` y los avisos de Security
-- Advisor (0 errores): funciones SECURITY DEFINER ejecutables por `anon` o
-- `authenticated` y "Public Bucket Allows Listing" en `vitrina-media`.
--
-- Garantías:
-- 1. Aditiva e idempotente: sin DROP TABLE, sin TRUNCATE, sin tocar columnas
--    ni migraciones históricas. Se puede re-ejecutar.
-- 2. Ningún dato cambia. Solo cambian: el cuerpo de `procesar_evento_pago`
--    (misma firma), privilegios EXECUTE de funciones, una política SELECT de
--    storage y el límite de tamaño del bucket `fotos`.
-- 3. Un solo DROP: `DROP POLICY IF EXISTS vitrina_media_select_public`, para
--    reemplazarla por una política acotada en la misma transacción.
-- 4. No mueve ni toca la extensión `btree_gist` (exclusión de citas en
--    `appointments`): el barrido de la sección 5 excluye toda función que
--    pertenezca a una extensión.
-- 5. Antes de revocar se revisó en el repo cómo se invoca cada función
--    (RPC desde el código, políticas RLS, triggers). Ninguna política RLS que
--    use estos helpers aplica a `anon` ni a `PUBLIC`: todas son
--    `TO authenticated`.
--
-- Contenido:
--   1. Integridad de pagos: el monto del evento debe coincidir con el cobro.
--   2. Funciones internas o sin uso: EXECUTE solo para `service_role`.
--   3. Funciones que solo llama el servidor con `service_role`, y la única
--      excepción pública documentada (`cotizacion_publica`).
--   4. Helpers de RLS/Storage y RPC de la app: sin `anon`, con `authenticated`.
--   5. Barrido: ninguna otra función SECURITY DEFINER queda para `anon`.
--   6. Storage: `vitrina-media` sin listado público y tope de 5 MB en `fotos`.
--   7. Consultas de verificación (solo lectura, comentadas al final). La 7.0
--      se corre ANTES de aplicar: confirma en la base que ninguna política,
--      vista o función vigente depende de lo que se revoca.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;


-- ── 1. INTEGRIDAD DE PAGOS (`procesar_evento_pago`) ─────────────────────────
-- Misma firma, mismo dueño y mismo comportamiento que `schema.sql`, más una
-- regla: un evento `approved` con monto distinto a `payments.amount` no
-- aprueba el pago ni activa ni extiende la suscripción; devuelve
-- 'amount_mismatch' sin escribir nada.
--
-- El link de Bold se crea con monto cerrado y sin propina
-- (`amount_type = 'CLOSE'`, `tip_amount = 0`), así que el total del evento
-- debe ser exactamente el monto cobrado. El webhook descarta los eventos
-- `approved` sin monto antes de llegar aquí. La única llamada sin monto
-- (`p_amount` NULL) es la reconciliación de `/api/pagos/estado`, que consulta
-- el estado del link directamente a la API de Bold con la llave privada.

CREATE OR REPLACE FUNCTION public.procesar_evento_pago(
  p_tipo text,
  p_reference text,
  p_provider_payment_id text,
  p_amount integer,
  p_metodo text,
  p_raw jsonb
)
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_pay public.payments%ROWTYPE;
  v_inicio timestamptz;
  v_fin timestamptz;
  v_periodo constant interval := interval '30 days';
BEGIN
  SELECT * INTO v_pay FROM public.payments
   WHERE reference = p_reference
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'unknown_reference';
  END IF;

  IF p_tipo = 'approved' THEN
    IF v_pay.status = 'approved' THEN
      RETURN 'already_applied';  -- reintento de Bold o replay: no-op
    END IF;

    -- Blindaje pre-D2: solo se aprueba lo que se cobró completo.
    IF p_amount IS NOT NULL AND p_amount <> v_pay.amount THEN
      RETURN 'amount_mismatch';
    END IF;

    UPDATE public.payments SET
      status              = 'approved',
      provider_payment_id = COALESCE(p_provider_payment_id, provider_payment_id),
      metodo              = COALESCE(p_metodo, metodo),
      raw_webhook         = COALESCE(p_raw, raw_webhook),
      paid_at             = now()
    WHERE id = v_pay.id;

    -- Extender la suscripción: +30 días desde max(now, vencimiento actual).
    -- Pago durante el periodo = se acumula al final; pago tras vencer (o en
    -- trial) = el periodo arranca ahora. Sin prorrateo entre planes.
    SELECT GREATEST(COALESCE(s.current_period_end, now()), now())
      INTO v_inicio
      FROM public.subscriptions s WHERE s.user_id = v_pay.user_id
      FOR UPDATE;

    IF NOT FOUND THEN
      v_inicio := now();
      INSERT INTO public.subscriptions (user_id, plan, status, current_period_end)
      VALUES (v_pay.user_id, v_pay.plan, 'active', v_inicio + v_periodo)
      ON CONFLICT (user_id) DO UPDATE SET
        plan = EXCLUDED.plan, status = 'active',
        current_period_end = EXCLUDED.current_period_end, canceled_at = NULL;
    ELSE
      UPDATE public.subscriptions SET
        plan               = v_pay.plan,
        status             = 'active',
        current_period_end = v_inicio + v_periodo,
        canceled_at        = NULL
      WHERE user_id = v_pay.user_id;
    END IF;

    v_fin := v_inicio + v_periodo;
    UPDATE public.payments SET
      period_start = v_inicio,
      period_end   = v_fin,
      subscription_id = (SELECT id FROM public.subscriptions WHERE user_id = v_pay.user_id)
    WHERE id = v_pay.id;

    RETURN 'applied';
  END IF;

  -- rejected / voided: registrar sin tocar la suscripción. Un pago approved
  -- no se degrada a rejected por un evento tardío fuera de orden.
  IF p_tipo IN ('rejected', 'voided') THEN
    IF v_pay.status = 'approved' AND p_tipo = 'rejected' THEN
      RETURN 'already_applied';
    END IF;
    UPDATE public.payments SET
      status              = CASE WHEN p_tipo = 'voided' THEN 'voided' ELSE 'rejected' END,
      provider_payment_id = COALESCE(p_provider_payment_id, provider_payment_id),
      metodo              = COALESCE(p_metodo, metodo),
      raw_webhook         = COALESCE(p_raw, raw_webhook)
    WHERE id = v_pay.id;
    RETURN 'marked_' || p_tipo;
  END IF;

  RAISE EXCEPTION 'procesar_evento_pago: tipo desconocido %', p_tipo;
END;
$$;

-- Solo el servidor (webhook y reconciliación con `service_role`) la ejecuta.
REVOKE ALL ON FUNCTION public.procesar_evento_pago(text, text, text, integer, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.procesar_evento_pago(text, text, text, integer, text, jsonb)
  TO service_role;


-- ── 2. FUNCIONES INTERNAS O SIN USO: solo `service_role` ────────────────────
-- Se buscan por nombre (todas sus firmas) para no depender de los argumentos
-- y no fallar si alguna no existe en este entorno.
--
-- Triggers (PostgreSQL no revisa EXECUTE al dispararlos, así que siguen
-- funcionando):
--   handle_new_user (auth.users), citas_guard_legal, kb_auditar y el event
--   trigger rls_auto_enable.
-- Sin llamadas desde la app (revisado en el repo):
--   funnel_activacion (solo `getFunnelActivacion`, código sin uso),
--   ia_analisis_del_mes (módulo de IA retirado), resumen_utilidad_neta_org,
--   agenda_disponibilidad_publica (la agenda pública usa
--   `/api/public/appointments` con `service_role`), public_brand_settings y
--   salones_del_usuario (puente del cotizador: ninguna política ni función
--   vigente la usa desde `migration-multitenant-rbac.sql`).

DO $$
DECLARE
  r record;
  v_firma text;
BEGIN
  FOR r IN
    SELECT n.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid) AS args
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = ANY (ARRAY[
         'handle_new_user',
         'citas_guard_legal',
         'rls_auto_enable',
         'kb_auditar',
         'funnel_activacion',
         'ia_analisis_del_mes',
         'resumen_utilidad_neta_org',
         'agenda_disponibilidad_publica',
         'public_brand_settings',
         'salones_del_usuario'
       ])
  LOOP
    v_firma := format('%I.%I(%s)', r.nspname, r.proname, r.args);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_firma);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_firma);
  END LOOP;
END $$;


-- ── 3. FUNCIONES PÚBLICAS: servidor con `service_role` y una excepción ──────
-- 3.1 `vitrina_publica_por_slug`: solo la llama `lib/vitrina/servidor.ts` con
--     el cliente admin (`service_role`) para `/s/[slug]` y los pedidos
--     públicos. Ni `anon` ni `authenticated` la necesitan.

DO $$
DECLARE
  r record;
  v_firma text;
BEGIN
  FOR r IN
    SELECT n.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid) AS args
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = 'vitrina_publica_por_slug'
  LOOP
    v_firma := format('%I.%I(%s)', r.nspname, r.proname, r.args);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_firma);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_firma);
  END LOOP;
END $$;

-- 3.2 EXCEPCIÓN DOCUMENTADA: `cotizacion_publica(p_token uuid)` CONSERVA
--     `anon`. La página `/c/[token]` (server component) la llama con un
--     cliente de llave anónima y sin sesión (`obtenerClienteAnonimo()` en
--     `lib/cotizador/db.ts`). Es SECURITY DEFINER, exige un token UUID
--     aleatorio, la página la limita por IP (`cotizacionPublicaLimiter`) y
--     solo devuelve campos públicos: salón, color, servicio, precio final,
--     moneda, vigencia y si lleva la marca Veli. Nunca costos, fórmula ni
--     comisiones (AGENTS.md §3). Esta migración no cambia sus privilegios.


-- ── 4. HELPERS DE RLS/STORAGE Y RPC DE LA APP: sin `anon` ───────────────────
-- Las políticas RLS que usan estos helpers son todas `TO authenticated`, y
-- las RPC las llama la app con la sesión del usuario. `anon` no las
-- necesita; `authenticated` y `service_role` conservan EXECUTE.

DO $$
DECLARE
  r record;
  v_firma text;
BEGIN
  FOR r IN
    SELECT n.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid) AS args
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = ANY (ARRAY[
         -- Helpers de políticas RLS y de storage
         'current_user_org_ids',
         'has_org_role',
         'can_manage_vitrina_media_object',
         'current_specialist_ids',
         'es_cuenta_corporativa',
         'es_cuenta_fundadora',
         'clasificar_servicio',
         'slugify_organization_name',
         -- RPC que la app llama con la sesión del usuario
         'suscripcion_efectiva',
         'publicar_plantilla_precio',
         'cotizaciones_operativas_silla',
         'crear_cotizacion_operativa_silla',
         'insumos_operativos_silla',
         'registrar_medicion_atencion',
         'vincular_pedido_vitrina',
         'vincular_atencion_cita_vitrina'
       ])
  LOOP
    v_firma := format('%I.%I(%s)', r.nspname, r.proname, r.args);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_firma);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_firma);
  END LOOP;
END $$;


-- ── 5. BARRIDO: ninguna otra SECURITY DEFINER para `anon` ──────────────────
-- Red de seguridad para funciones creadas fuera del repo (panel de
-- Supabase). Quita `anon` de toda función SECURITY DEFINER de `public` que
-- aún lo tenga, salvo `cotizacion_publica` (sección 3.2). Conserva
-- `authenticated` si ya lo tenía, para no romper ningún uso con sesión.
-- Excluye las funciones de extensiones (p. ej. `btree_gist`).

DO $$
DECLARE
  r record;
  v_firma text;
  v_authenticated boolean;
BEGIN
  FOR r IN
    SELECT p.oid, n.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid) AS args
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prosecdef
       AND p.proname <> 'cotizacion_publica'
       AND NOT EXISTS (
         SELECT 1
           FROM pg_catalog.pg_depend d
          WHERE d.classid = 'pg_catalog.pg_proc'::regclass
            AND d.objid = p.oid
            AND d.deptype = 'e'
       )
       AND pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
  LOOP
    v_firma := format('%I.%I(%s)', r.nspname, r.proname, r.args);
    v_authenticated := pg_catalog.has_function_privilege('authenticated', r.oid, 'EXECUTE');
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_firma);
    IF v_authenticated THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_firma);
    END IF;
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_firma);
    RAISE NOTICE 'Barrido de seguridad: % sin EXECUTE para anon', v_firma;
  END LOOP;
END $$;


-- ── 6. STORAGE ──────────────────────────────────────────────────────────────
-- 6.1 `vitrina-media`: el bucket sigue PÚBLICO, así que las URLs
--     `/storage/v1/object/public/vitrina-media/...` de productos y logos
--     siguen sirviéndose sin RLS. Lo que se cierra es el listado: la política
--     SELECT abierta a `anon` y `authenticated` permitía listar todo el
--     bucket. El código no lista objetos (no hay `.list()`); solo sube,
--     reemplaza y borra desde `/api/storage/vitrina` con la sesión de owner o
--     manager, y Storage pide SELECT para borrar. La nueva política deja ver
--     solo los archivos que la sesión puede gestionar
--     (`can_manage_vitrina_media_object`: carpeta del propio estudio, rol
--     owner o manager).

DROP POLICY IF EXISTS vitrina_media_select_public ON storage.objects;
DROP POLICY IF EXISTS vitrina_media_select_admin ON storage.objects;
CREATE POLICY vitrina_media_select_admin ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'vitrina-media'
    AND public.can_manage_vitrina_media_object(name)
  );

-- 6.2 `fotos` (privado): tope de 5 MB por archivo. El logo de marca que sube
--     Configuración se anuncia con un máximo de 3 MB.

UPDATE storage.buckets
   SET file_size_limit = 5242880
 WHERE id = 'fotos'
   AND (file_size_limit IS NULL OR file_size_limit > 5242880);

NOTIFY pgrst, 'reload schema';

COMMIT;


-- ── 7. CONSULTAS DE VERIFICACIÓN (solo lectura) ─────────────────────────────
-- Ninguna escribe. La 7.0 va ANTES de aplicar; el resto, después.
--
-- 7.0 ANTES DE APLICAR. La revisión de esta migración se hizo sobre el repo;
--     estas consultas confirman en la base que nada vigente depende de lo que
--     se revoca (esperado: 0 filas en las tres).
--   a) Políticas, vistas o funciones que llamen a las funciones de la
--      sección 2 que no son triggers:
-- SELECT 'politica' AS tipo, schemaname || '.' || tablename || ' · ' || policyname AS objeto
--   FROM pg_policies
--  WHERE concat_ws(' ', qual, with_check) ~ '(salones_del_usuario|resumen_utilidad_neta_org|public_brand_settings|agenda_disponibilidad_publica|funnel_activacion|ia_analisis_del_mes|vitrina_publica_por_slug)\s*\('
-- UNION ALL
-- SELECT 'vista', schemaname || '.' || viewname
--   FROM pg_views
--  WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
--    AND definition ~ '(salones_del_usuario|resumen_utilidad_neta_org|public_brand_settings|agenda_disponibilidad_publica|funnel_activacion|ia_analisis_del_mes|vitrina_publica_por_slug)\s*\('
-- UNION ALL
-- SELECT 'funcion', n.nspname || '.' || p.proname
--   FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace
--  WHERE n.nspname = 'public'
--    AND NOT p.prosecdef
--    AND p.proname NOT IN ('salones_del_usuario', 'resumen_utilidad_neta_org', 'public_brand_settings',
--                          'agenda_disponibilidad_publica', 'funnel_activacion', 'ia_analisis_del_mes',
--                          'vitrina_publica_por_slug')
--    AND p.prosrc ~ '(salones_del_usuario|resumen_utilidad_neta_org|public_brand_settings|agenda_disponibilidad_publica|funnel_activacion|ia_analisis_del_mes|vitrina_publica_por_slug)\s*\(';
--   b) Políticas que aplican a anon o PUBLIC y usan helpers de la sección 4:
-- SELECT schemaname, tablename, policyname, roles
--   FROM pg_policies
--  WHERE (roles @> ARRAY['anon']::name[] OR roles @> ARRAY['public']::name[])
--    AND concat_ws(' ', qual, with_check) ~ '(current_user_org_ids|has_org_role|can_manage_vitrina_media_object|current_specialist_ids|es_cuenta_corporativa|es_cuenta_fundadora|clasificar_servicio)\s*\(';
--   c) Código que liste objetos de `vitrina-media` como anon: no hay consulta
--      SQL posible; en el repo no existe ningún `.list()` de Storage.
--
-- 7.1 La función de pagos valida el monto (esperado: true):
-- SELECT pg_get_functiondef(
--          'public.procesar_evento_pago(text,text,text,integer,text,jsonb)'::regprocedure
--        ) LIKE '%amount_mismatch%' AS valida_monto;
--
-- 7.2 Internas, sin uso o solo de servidor (esperado: anon = false y
--     authenticated = false en todas; service_role = true):
-- SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
--        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
--        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated,
--        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role
--   FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
--  WHERE p.proname IN (
--    'procesar_evento_pago', 'handle_new_user', 'citas_guard_legal',
--    'rls_auto_enable', 'kb_auditar', 'funnel_activacion',
--    'ia_analisis_del_mes', 'resumen_utilidad_neta_org',
--    'agenda_disponibilidad_publica', 'public_brand_settings',
--    'salones_del_usuario', 'vitrina_publica_por_slug'
--  )
--  ORDER BY 1, 2;
--
-- 7.3 Helpers de RLS/Storage y RPC de la app (esperado: anon = false y
--     authenticated = true en todas):
-- SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
--        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
--        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated
--   FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
--  WHERE p.proname IN (
--    'current_user_org_ids', 'has_org_role', 'can_manage_vitrina_media_object',
--    'current_specialist_ids', 'es_cuenta_corporativa', 'es_cuenta_fundadora',
--    'clasificar_servicio', 'slugify_organization_name', 'suscripcion_efectiva',
--    'publicar_plantilla_precio', 'cotizaciones_operativas_silla',
--    'crear_cotizacion_operativa_silla', 'insumos_operativos_silla',
--    'registrar_medicion_atencion', 'vincular_pedido_vitrina',
--    'vincular_atencion_cita_vitrina'
--  )
--  ORDER BY 1, 2;
--
-- 7.4 SECURITY DEFINER que anon aún puede ejecutar, sin contar extensiones
--     (esperado: 1 fila, cotizacion_publica):
-- SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
--   FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
--  WHERE p.prosecdef
--    AND has_function_privilege('anon', p.oid, 'EXECUTE')
--    AND NOT EXISTS (
--      SELECT 1 FROM pg_depend d
--       WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
--    )
--  ORDER BY 1;
--
-- 7.5 Políticas de `vitrina-media` (esperado: 4 filas: select_admin solo para
--     authenticated, más insert/update/delete_admin; ninguna select_public):
-- SELECT policyname, cmd, roles
--   FROM pg_policies
--  WHERE schemaname = 'storage' AND tablename = 'objects'
--    AND policyname LIKE 'vitrina_media_%'
--  ORDER BY policyname;
--
-- 7.6 Buckets (esperado: fotos privado con 5242880; vitrina-media público
--     con 3145728, así que sus URLs públicas siguen funcionando):
-- SELECT id, public, file_size_limit, allowed_mime_types
--   FROM storage.buckets
--  WHERE id IN ('fotos', 'vitrina-media')
--  ORDER BY id;
--
-- 7.7 Pagos aprobados por webhook cuyo total no coincide con el cobro
--     (esperado: 0):
-- SELECT id, reference, amount, raw_webhook->'data'->'amount'->>'total' AS total_webhook
--   FROM public.payments
--  WHERE status = 'approved'
--    AND raw_webhook->'data'->'amount'->>'total' ~ '^[0-9]+(\.[0-9]+)?$'
--    AND round((raw_webhook->'data'->'amount'->>'total')::numeric) <> amount;
--
-- 7.8 La extensión btree_gist sigue en su lugar (esperado: 1 fila, public):
-- SELECT extname, extnamespace::regnamespace AS esquema
--   FROM pg_extension
--  WHERE extname = 'btree_gist';
