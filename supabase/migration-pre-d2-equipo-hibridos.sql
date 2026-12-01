-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN PRE-D2 · PASO 4: Equipo con acceso (#05, #06), salones híbridos
-- (#24) y tope de especialistas por plan.
--
-- Estado: BORRADOR. La aplica Vanessa a mano en Supabase SQL Editor ANTES de
-- desplegar el código de `feat/pre-d2-paso4-equipo-hibridos`. El código
-- actual de producción sigue funcionando con esta migración aplicada.
--
-- Garantías:
-- 1. 100 % aditiva e idempotente: sin DROP TABLE, sin TRUNCATE, sin borrar ni
--    renombrar columnas. Se puede re-ejecutar sin duplicar datos.
-- 2. Cada backfill pausa TRIGGER USER solo en la tabla intervenida y lo
--    reactiva en el mismo bloque.
-- 3. La tabla nueva lleva `organization_id uuid NOT NULL` indexado, RLS
--    activada y políticas explícitas de lectura y escritura.
-- 4. Ningún dato se borra: aceptar una invitación o revocar un acceso solo
--    cambia `active`/`activo` y vínculos; el historial de cobros, citas y
--    nómina queda intacto.
--
-- Contenido:
--   1. public.organization_invitations (RLS, guardia de cambios e índices)
--   2. public.organizations.verticales_activas (backfill y sincronía con `vertical`)
--   3. public.servicios_salon.especialidad (backfill desde el catálogo o la vertical)
--   4. Plan efectivo y tope de especialistas activos (soft cap) en public.estilistas
--   5. Aceptación atómica de invitaciones (solo service_role)
--   6. Privilegios y recarga de esquema
--   7. Consultas de verificación (solo lectura, comentadas al final)
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 1. INVITACIONES DE EQUIPO (`public.organization_invitations` · #05) ─────
-- Solo se guarda el hash SHA-256 (hex) del token: el enlace `/unirse/<token>`
-- se muestra una sola vez al crearlo y no se puede reconstruir desde la base.

CREATE TABLE IF NOT EXISTS public.organization_invitations (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (
    char_length(email) BETWEEN 3 AND 254
    AND email = lower(btrim(email))
    AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  role text NOT NULL CHECK (role IN ('specialist', 'manager')),
  estilista_id uuid REFERENCES public.estilistas(id) ON DELETE SET NULL,
  token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organization_invitations_token_hash_key UNIQUE (token_hash),
  CONSTRAINT organization_invitations_un_solo_cierre CHECK (accepted_at IS NULL OR revoked_at IS NULL),
  CONSTRAINT organization_invitations_vigencia_check CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_organization_invitations_organization_id
  ON public.organization_invitations (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_organization_invitations_estilista
  ON public.organization_invitations (estilista_id)
  WHERE estilista_id IS NOT NULL;

-- Una sola invitación abierta por correo y por especialista en cada estudio.
-- Reinvitar revoca primero la anterior (lo hace el servidor).
CREATE UNIQUE INDEX IF NOT EXISTS uq_organization_invitations_correo_abierta
  ON public.organization_invitations (organization_id, email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_organization_invitations_estilista_abierta
  ON public.organization_invitations (organization_id, estilista_id)
  WHERE estilista_id IS NOT NULL AND accepted_at IS NULL AND revoked_at IS NULL;

-- ── 2. ESPECIALIDADES ACTIVAS (`organizations.verticales_activas` · #24) ────
-- `vertical` sigue siendo la especialidad principal (retrocompatibilidad) y
-- siempre está dentro de `verticales_activas`.

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS verticales_activas text[];

ALTER TABLE public.organizations DISABLE TRIGGER USER;
UPDATE public.organizations
   SET verticales_activas = ARRAY[vertical]
 WHERE verticales_activas IS NULL
    OR cardinality(verticales_activas) = 0
    OR NOT (vertical = ANY (verticales_activas));
ALTER TABLE public.organizations ENABLE TRIGGER USER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'organizations_verticales_activas_check'
      AND conrelid = 'public.organizations'::regclass
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_verticales_activas_check CHECK (
        verticales_activas IS NULL
        OR (
          cardinality(verticales_activas) BETWEEN 1 AND 5
          AND verticales_activas <@ ARRAY[
            'hair_studio', 'nail_bar', 'barber_studio', 'spa_estetica', 'beauty_lounge'
          ]::text[]
          AND vertical = ANY (verticales_activas)
        )
      );
  END IF;
END $$;

-- Mantiene `vertical` y `verticales_activas` coherentes en cada escritura:
-- - Lista vacía o nula → ARRAY[vertical].
-- - Cliente anterior que solo cambia `vertical` → el giro reemplaza la lista.
-- - Se desactiva la principal → pasa a principal la primera de la lista.
-- - Inserción o cambio de ambas con la principal fuera → se antepone.
CREATE OR REPLACE FUNCTION public.organizations_sync_verticales_activas()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_validas constant text[] := ARRAY[
    'hair_studio', 'nail_bar', 'barber_studio', 'spa_estetica', 'beauty_lounge'
  ];
  v_lista text[];
BEGIN
  SELECT coalesce(array_agg(s.v ORDER BY s.primera), ARRAY[]::text[])
    INTO v_lista
    FROM (
      SELECT lower(btrim(u.x)) AS v, min(u.ord) AS primera
        FROM unnest(coalesce(NEW.verticales_activas, ARRAY[]::text[])) WITH ORDINALITY AS u(x, ord)
       WHERE lower(btrim(u.x)) = ANY (v_validas)
       GROUP BY lower(btrim(u.x))
    ) s;

  IF TG_OP = 'UPDATE'
     AND NEW.verticales_activas IS NOT DISTINCT FROM OLD.verticales_activas
     AND NEW.vertical IS DISTINCT FROM OLD.vertical
     AND NOT (NEW.vertical = ANY (v_lista)) THEN
    v_lista := ARRAY[NEW.vertical];
  ELSIF cardinality(v_lista) = 0 THEN
    v_lista := ARRAY[NEW.vertical];
  ELSIF NOT (NEW.vertical = ANY (v_lista)) THEN
    IF TG_OP = 'UPDATE' AND NEW.vertical IS NOT DISTINCT FROM OLD.vertical THEN
      NEW.vertical := v_lista[1];
    ELSE
      v_lista := array_prepend(NEW.vertical, v_lista);
    END IF;
  END IF;

  NEW.verticales_activas := v_lista;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.organizations_sync_verticales_activas() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS organizations_sync_verticales_activas ON public.organizations;
CREATE TRIGGER organizations_sync_verticales_activas
  BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.organizations_sync_verticales_activas();

-- ── 3. ESPECIALIDAD DE CADA SERVICIO (`servicios_salon.especialidad` · #24) ──
-- `categoria` es un enum genérico cuyo sentido cambia por especialidad
-- (`peinado` = pedicura en uñas y cejas en beauty_lounge): cada servicio
-- guarda la suya para que no colisionen en un salón híbrido.

ALTER TABLE public.servicios_salon
  ADD COLUMN IF NOT EXISTS especialidad text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'servicios_salon_especialidad_check'
      AND conrelid = 'public.servicios_salon'::regclass
  ) THEN
    ALTER TABLE public.servicios_salon
      ADD CONSTRAINT servicios_salon_especialidad_check CHECK (
        especialidad IS NULL
        OR especialidad IN ('hair_studio', 'nail_bar', 'barber_studio', 'spa_estetica', 'beauty_lounge')
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_servicios_salon_organization_especialidad
  ON public.servicios_salon (organization_id, especialidad)
  WHERE activo;

-- Backfill: 1) la especialidad que ya trae `perfil_extendido`, 2) la del
-- procedimiento del catálogo maestro (`perfil_extendido.marketProcedureId`;
-- 11 ids `nail-*` de cejas y pestañas son de beauty_lounge desde el Paso 1),
-- 3) la vertical actual de la organización, 4) hair_studio.
ALTER TABLE public.servicios_salon DISABLE TRIGGER USER;
WITH catalogo (procedure_id, especialidad) AS (
  VALUES
    -- hair_studio (32)
    ('hair-corte-personalizado', 'hair_studio'),
    ('hair-corte-cambio-look', 'hair_studio'),
    ('hair-corte-puntas', 'hair_studio'),
    ('hair-corte-flequillo', 'hair_studio'),
    ('hair-corte-infantil', 'hair_studio'),
    ('hair-cepillado-blower', 'hair_studio'),
    ('hair-cepillado-plancha', 'hair_studio'),
    ('hair-cepillado-ondas', 'hair_studio'),
    ('hair-lavado-secado-express', 'hair_studio'),
    ('hair-retoque-raiz', 'hair_studio'),
    ('hair-tinte-global', 'hair_studio'),
    ('hair-bano-de-color', 'hair_studio'),
    ('hair-tinte-sin-amoniaco', 'hair_studio'),
    ('hair-color-fantasia', 'hair_studio'),
    ('hair-falso-crecimiento', 'hair_studio'),
    ('hair-balayage-completo', 'hair_studio'),
    ('hair-babylights', 'hair_studio'),
    ('hair-contorno-money-piece', 'hair_studio'),
    ('hair-decoloracion-global', 'hair_studio'),
    ('hair-correccion-color', 'hair_studio'),
    ('hair-keratina-alisado', 'hair_studio'),
    ('hair-aminoacidos-capilares', 'hair_studio'),
    ('hair-cirugia-capilar', 'hair_studio'),
    ('hair-botox-capilar', 'hair_studio'),
    ('hair-hidratacion-profunda', 'hair_studio'),
    ('hair-repolarizacion', 'hair_studio'),
    ('hair-reparacion-enlaces-plex', 'hair_studio'),
    ('hair-detox-cuero-cabelludo', 'hair_studio'),
    ('hair-corte-en-seco-rizos', 'hair_studio'),
    ('hair-definicion-rizos', 'hair_studio'),
    ('hair-corte-definicion-rizos', 'hair_studio'),
    ('hair-transicion-desintoxicacion-rizos', 'hair_studio'),
    -- nail_bar (19)
    ('nail-manicura-tradicional', 'nail_bar'),
    ('nail-manicura-semipermanente', 'nail_bar'),
    ('nail-manicura-rusa-combinada', 'nail_bar'),
    ('nail-nivelacion-rubber-base', 'nail_bar'),
    ('nail-manicura-sin-esmalte', 'nail_bar'),
    ('nail-acrilicas-set-nuevo', 'nail_bar'),
    ('nail-polygel-set-nuevo', 'nail_bar'),
    ('nail-press-on-soft-gel', 'nail_bar'),
    ('nail-kapping-forrado', 'nail_bar'),
    ('nail-nail-art-diseno', 'nail_bar'),
    ('nail-reparacion-una', 'nail_bar'),
    ('nail-mantenimiento-acrilicas', 'nail_bar'),
    ('nail-mantenimiento-polygel', 'nail_bar'),
    ('nail-retiro-semipermanente', 'nail_bar'),
    ('nail-retiro-acrilicas-polygel', 'nail_bar'),
    ('nail-pedicura-tradicional', 'nail_bar'),
    ('nail-pedicura-semipermanente', 'nail_bar'),
    ('nail-pedicura-spa', 'nail_bar'),
    ('nail-pedicura-clinica-sin-esmalte', 'nail_bar'),
    -- barber_studio (21)
    ('barber-corte-fade', 'barber_studio'),
    ('barber-corte-clasico-tijera', 'barber_studio'),
    ('barber-corte-rapado-buzz', 'barber_studio'),
    ('barber-corte-visagismo-autor', 'barber_studio'),
    ('barber-mantenimiento-contornos', 'barber_studio'),
    ('barber-corte-junior', 'barber_studio'),
    ('barber-perfilado-barba', 'barber_studio'),
    ('barber-ritual-toalla-caliente', 'barber_studio'),
    ('barber-afeitado-tradicional', 'barber_studio'),
    ('barber-hidratacion-barba', 'barber_studio'),
    ('barber-combo-corte-barba', 'barber_studio'),
    ('barber-combo-corte-barba-cejas', 'barber_studio'),
    ('barber-combo-ritual-premium', 'barber_studio'),
    ('barber-combo-corte-cejas', 'barber_studio'),
    ('barber-perfilado-cejas', 'barber_studio'),
    ('barber-facial-express-mascarilla', 'barber_studio'),
    ('barber-depilacion-nariz-oidos', 'barber_studio'),
    ('barber-limpieza-facial-barberia', 'barber_studio'),
    ('barber-camuflaje-canas-cabello', 'barber_studio'),
    ('barber-pigmentacion-barba', 'barber_studio'),
    ('barber-platinado-decoloracion', 'barber_studio'),
    -- spa_estetica (27)
    ('spa-limpieza-facial-profunda', 'spa_estetica'),
    ('spa-hidrafacial', 'spa_estetica'),
    ('spa-hidrodermoabrasion-estetica', 'spa_estetica'),
    ('spa-dermapen-microneedling', 'spa_estetica'),
    ('spa-nanoneedling-epidermico', 'spa_estetica'),
    ('spa-peeling-quimico-suave', 'spa_estetica'),
    ('spa-dermaplaning-hidratacion', 'spa_estetica'),
    ('spa-facial-hidratante-glow', 'spa_estetica'),
    ('spa-masaje-relajante-60', 'spa_estetica'),
    ('spa-masaje-descontracturante', 'spa_estetica'),
    ('spa-masaje-piedras-volcanicas', 'spa_estetica'),
    ('spa-masaje-craneofacial-cuello', 'spa_estetica'),
    ('spa-masaje-reductor-sesion', 'spa_estetica'),
    ('spa-masaje-parejas', 'spa_estetica'),
    ('spa-drenaje-linfatico-manual', 'spa_estetica'),
    ('spa-drenaje-postoperatorio-especializado', 'spa_estetica'),
    ('spa-maderoterapia-corporal', 'spa_estetica'),
    ('spa-exfoliacion-hidratacion-corporal', 'spa_estetica'),
    ('spa-limpieza-espalda', 'spa_estetica'),
    ('spa-radiofrecuencia-vacumterapia', 'spa_estetica'),
    ('spa-cera-axilas', 'spa_estetica'),
    ('spa-cera-bikini-brasileno', 'spa_estetica'),
    ('spa-cera-piernas-completas', 'spa_estetica'),
    ('spa-cera-espalda-pecho', 'spa_estetica'),
    ('spa-laser-zona-pequena', 'spa_estetica'),
    ('spa-laser-zona-mediana', 'spa_estetica'),
    ('spa-laser-zona-grande', 'spa_estetica'),
    -- beauty_lounge (30)
    ('nail-diseno-cejas-hilo-cera', 'beauty_lounge'),
    ('nail-cejas-henna', 'beauty_lounge'),
    ('nail-laminado-cejas', 'beauty_lounge'),
    ('nail-laminado-cejas-tinte', 'beauty_lounge'),
    ('nail-depilacion-bozo-hilo-cera', 'beauty_lounge'),
    ('nail-lifting-pestanas', 'beauty_lounge'),
    ('nail-extensiones-pelo-a-pelo-clasicas', 'beauty_lounge'),
    ('nail-extensiones-efecto-rimel-hibridas', 'beauty_lounge'),
    ('nail-extensiones-volumen-ruso', 'beauty_lounge'),
    ('nail-retoque-pestanas', 'beauty_lounge'),
    ('nail-retiro-pestanas', 'beauty_lounge'),
    ('lounge-maquillaje-social', 'beauty_lounge'),
    ('lounge-maquillaje-piel-blindada', 'beauty_lounge'),
    ('lounge-maquillaje-novia', 'beauty_lounge'),
    ('lounge-prueba-maquillaje-peinado-novia', 'beauty_lounge'),
    ('lounge-maquillaje-editorial-fotos', 'beauty_lounge'),
    ('lounge-maquillaje-express-ojos', 'beauty_lounge'),
    ('lounge-clase-automaquillaje', 'beauty_lounge'),
    ('lounge-ondas-glam-agua', 'beauty_lounge'),
    ('lounge-peinado-recogido-evento', 'beauty_lounge'),
    ('lounge-peinado-ondas-sueltas', 'beauty_lounge'),
    ('lounge-peinado-coleta-pulida', 'beauty_lounge'),
    ('lounge-peinado-novia', 'beauty_lounge'),
    ('lounge-combo-maquillaje-peinado-social', 'beauty_lounge'),
    ('lounge-paquete-novia-completo', 'beauty_lounge'),
    ('lounge-paquete-quinceanera-grado', 'beauty_lounge'),
    ('lounge-combo-manos-pies-semipermanente', 'beauty_lounge'),
    ('lounge-combo-mirada-cejas-pestanas', 'beauty_lounge'),
    ('lounge-combo-refresh-express', 'beauty_lounge'),
    ('lounge-dia-de-spa-integral', 'beauty_lounge')
)
UPDATE public.servicios_salon s
   SET especialidad = coalesce(
     CASE
       WHEN s.perfil_extendido->>'especialidad'
            IN ('hair_studio', 'nail_bar', 'barber_studio', 'spa_estetica', 'beauty_lounge')
         THEN s.perfil_extendido->>'especialidad'
     END,
     (SELECT c.especialidad FROM catalogo c
       WHERE c.procedure_id = s.perfil_extendido->>'marketProcedureId'),
     (SELECT o.vertical FROM public.organizations o
       WHERE o.id = COALESCE(s.organization_id, s.user_id)),
     'hair_studio'
   )
 WHERE s.especialidad IS NULL;
ALTER TABLE public.servicios_salon ENABLE TRIGGER USER;

-- Servicios nuevos sin especialidad: la de `perfil_extendido` o la principal
-- del estudio. El código de la app siempre la envía explícita.
CREATE OR REPLACE FUNCTION public.servicios_salon_especialidad_defecto()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.especialidad IS NULL THEN
    IF NEW.perfil_extendido->>'especialidad'
       IN ('hair_studio', 'nail_bar', 'barber_studio', 'spa_estetica', 'beauty_lounge') THEN
      NEW.especialidad := NEW.perfil_extendido->>'especialidad';
    ELSE
      SELECT o.vertical INTO NEW.especialidad
        FROM public.organizations o
       WHERE o.id = COALESCE(NEW.organization_id, NEW.user_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.servicios_salon_especialidad_defecto() FROM PUBLIC, anon, authenticated;

-- El nombre ordena el trigger después de `aa_set_default_org_servicios_salon`.
DROP TRIGGER IF EXISTS servicios_salon_especialidad_defecto ON public.servicios_salon;
CREATE TRIGGER servicios_salon_especialidad_defecto
  BEFORE INSERT ON public.servicios_salon
  FOR EACH ROW EXECUTE FUNCTION public.servicios_salon_especialidad_defecto();


-- ── 4. PLAN EFECTIVO Y TOPE DE ESPECIALISTAS POR PLAN (soft cap · #05) ──────
-- Espejo de `suscripcion_efectiva()` + `featuresEfectivas()` (TS):
--   trialing → como Corporativo · expired / sin plan → como Estudio.
-- Tope: Estudio ('basico') 2 · Salón ('pro') 6 · Corporativo ('pro_ia') sin límite.
-- Soft cap: solo bloquea crear o reactivar especialistas cuando el estudio ya
-- llegó al tope; quien lo supera sigue operando y liquidando a su equipo.

CREATE OR REPLACE FUNCTION public.plan_efectivo_organizacion(p_org_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_titular uuid;
  v_sub public.subscriptions%ROWTYPE;
  v_deadline timestamptz;
BEGIN
  IF p_org_id IS NULL THEN
    RETURN 'sin_plan';
  END IF;

  SELECT om.user_id INTO v_titular
    FROM public.organization_members om
   WHERE om.organization_id = p_org_id
     AND om.role = 'owner'
     AND om.active = true
   ORDER BY om.created_at ASC
   LIMIT 1;

  SELECT * INTO v_sub
    FROM public.subscriptions s
   WHERE s.user_id = COALESCE(v_titular, p_org_id);

  IF NOT FOUND THEN
    RETURN 'sin_plan';
  END IF;

  v_deadline := COALESCE(v_sub.current_period_end, v_sub.trial_ends_at);
  IF v_deadline IS NULL THEN
    RETURN 'sin_plan';
  END IF;

  IF now() <= v_deadline THEN
    IF v_sub.status = 'trialing' THEN
      RETURN 'trialing';
    END IF;
    RETURN COALESCE(v_sub.plan, 'sin_plan');
  END IF;

  -- Periodo de gracia (`past_due`): conserva su plan.
  IF v_sub.status <> 'canceled' AND now() <= v_deadline + interval '3 days' THEN
    RETURN COALESCE(v_sub.plan, 'sin_plan');
  END IF;

  RETURN 'sin_plan';
END;
$$;

CREATE OR REPLACE FUNCTION public.tope_especialistas_organizacion(p_org_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  -- NULL = sin límite.
  SELECT CASE public.plan_efectivo_organizacion(p_org_id)
    WHEN 'trialing' THEN NULL
    WHEN 'pro_ia' THEN NULL
    WHEN 'pro' THEN 6
    ELSE 2
  END;
$$;

CREATE OR REPLACE FUNCTION public.organizacion_permite_administradores(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.plan_efectivo_organizacion(p_org_id) IN ('trialing', 'pro', 'pro_ia');
$$;

REVOKE ALL ON FUNCTION public.plan_efectivo_organizacion(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tope_especialistas_organizacion(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.organizacion_permite_administradores(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_efectivo_organizacion(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.tope_especialistas_organizacion(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.organizacion_permite_administradores(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.estilistas_tope_plan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_org uuid;
  v_tope integer;
  v_activos integer;
BEGIN
  IF current_setting('velli.internal_sync', true) = '1' THEN
    RETURN NEW;
  END IF;

  -- Solo cuenta cuando un especialista queda activo: alta activa o reactivación.
  IF NOT NEW.activo THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.activo THEN
    RETURN NEW;
  END IF;

  v_org := COALESCE(NEW.organization_id, NEW.user_id);
  IF v_org IS NULL THEN
    RETURN NEW;
  END IF;

  v_tope := public.tope_especialistas_organizacion(v_org);
  IF v_tope IS NULL THEN
    RETURN NEW;
  END IF;

  -- Serializa altas simultáneas del mismo estudio.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('estilistas_tope:' || v_org::text));

  SELECT count(*) INTO v_activos
    FROM public.estilistas e
   WHERE COALESCE(e.organization_id, e.user_id) = v_org
     AND e.activo = true
     AND e.id <> NEW.id;

  IF v_activos >= v_tope THEN
    RAISE EXCEPTION 'TOPE_ESPECIALISTAS: tu plan permite % especialistas activos. Desactiva uno o cambia de plan para sumar más.', v_tope;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.estilistas_tope_plan() FROM PUBLIC, anon, authenticated;

-- El nombre ordena el trigger después de `aa_set_default_org_estilistas`.
DROP TRIGGER IF EXISTS estilistas_tope_plan ON public.estilistas;
CREATE TRIGGER estilistas_tope_plan
  BEFORE INSERT OR UPDATE OF activo ON public.estilistas
  FOR EACH ROW EXECUTE FUNCTION public.estilistas_tope_plan();

-- 4.1 Guardia de invitaciones: normaliza el alta y bloquea cambios indebidos.
-- Solo el servidor (service_role, sin `auth.uid()`) registra la aceptación;
-- `owner`/`manager` solo pueden revocar. El rol Administrador exige plan
-- Salón o Corporativo.
CREATE OR REPLACE FUNCTION public.organization_invitations_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.email := lower(btrim(NEW.email));
    NEW.invited_by := COALESCE(NEW.invited_by, v_uid);
    NEW.accepted_at := NULL;
    NEW.accepted_by := NULL;
    NEW.revoked_at := NULL;
    NEW.revoked_by := NULL;

    IF NEW.role = 'manager'
       AND NOT public.organizacion_permite_administradores(NEW.organization_id) THEN
      RAISE EXCEPTION 'PLAN_SIN_ADMINISTRADORES: el rol Administrador está disponible desde el plan Salón';
    END IF;

    IF NEW.estilista_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.estilistas e
       WHERE e.id = NEW.estilista_id
         AND COALESCE(e.organization_id, e.user_id) = NEW.organization_id
    ) THEN
      RAISE EXCEPTION 'REFERENCIA_OTRO_SALON: el especialista no pertenece a este estudio';
    END IF;

    RETURN NEW;
  END IF;

  -- UPDATE: lo enviado no cambia. Los vínculos a usuarios o especialistas
  -- borrados pueden quedar en NULL (ON DELETE SET NULL).
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR (NEW.estilista_id IS DISTINCT FROM OLD.estilista_id AND NEW.estilista_id IS NOT NULL)
     OR (NEW.invited_by IS DISTINCT FROM OLD.invited_by AND NEW.invited_by IS NOT NULL) THEN
    RAISE EXCEPTION 'INVITACION_INMUTABLE: una invitación enviada no se edita; revócala y crea otra';
  END IF;

  IF OLD.accepted_at IS NOT NULL AND (
       NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
    OR (NEW.accepted_by IS DISTINCT FROM OLD.accepted_by AND NEW.accepted_by IS NOT NULL)
    OR NEW.revoked_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'INVITACION_CERRADA: la invitación ya fue aceptada';
  END IF;

  IF OLD.revoked_at IS NOT NULL AND (
       NEW.revoked_at IS DISTINCT FROM OLD.revoked_at
    OR (NEW.revoked_by IS DISTINCT FROM OLD.revoked_by AND NEW.revoked_by IS NOT NULL)
    OR NEW.accepted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'INVITACION_CERRADA: la invitación ya fue revocada';
  END IF;

  IF OLD.accepted_at IS NULL AND NEW.accepted_at IS NOT NULL THEN
    IF v_uid IS NOT NULL THEN
      RAISE EXCEPTION 'INVITACION_ACEPTACION_SERVIDOR: la aceptación la registra el servidor';
    END IF;
    IF OLD.expires_at <= now() THEN
      RAISE EXCEPTION 'INVITACION_VENCIDA: la invitación venció';
    END IF;
  ELSIF NEW.accepted_by IS DISTINCT FROM OLD.accepted_by AND NEW.accepted_by IS NOT NULL THEN
    RAISE EXCEPTION 'INVITACION_INMUTABLE: la aceptación la registra el servidor';
  END IF;

  IF OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL THEN
    NEW.revoked_by := COALESCE(NEW.revoked_by, v_uid);
  ELSIF NEW.revoked_by IS DISTINCT FROM OLD.revoked_by AND NEW.revoked_by IS NOT NULL THEN
    RAISE EXCEPTION 'INVITACION_INMUTABLE: solo se registra quién revoca al revocar';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.organization_invitations_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS organization_invitations_guard ON public.organization_invitations;
CREATE TRIGGER organization_invitations_guard
  BEFORE INSERT OR UPDATE ON public.organization_invitations
  FOR EACH ROW EXECUTE FUNCTION public.organization_invitations_guard();

-- 4.2 RLS de invitaciones: solo `owner` y `manager` del estudio las ven y
-- administran; `manager` solo invita o revoca especialistas. Sin DELETE: el
-- historial de invitaciones no se borra.
ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS organization_invitations_select_admin ON public.organization_invitations;
CREATE POLICY organization_invitations_select_admin ON public.organization_invitations
  FOR SELECT TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['owner', 'manager']));

DROP POLICY IF EXISTS organization_invitations_insert_admin ON public.organization_invitations;
CREATE POLICY organization_invitations_insert_admin ON public.organization_invitations
  FOR INSERT TO authenticated
  WITH CHECK (
    invited_by = (SELECT auth.uid())
    AND (
      public.has_org_role(organization_id, ARRAY['owner'])
      OR (
        public.has_org_role(organization_id, ARRAY['manager'])
        AND role = 'specialist'
      )
    )
  );

DROP POLICY IF EXISTS organization_invitations_update_admin ON public.organization_invitations;
CREATE POLICY organization_invitations_update_admin ON public.organization_invitations
  FOR UPDATE TO authenticated
  USING (
    public.has_org_role(organization_id, ARRAY['owner'])
    OR (
      public.has_org_role(organization_id, ARRAY['manager'])
      AND role = 'specialist'
    )
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['owner'])
    OR (
      public.has_org_role(organization_id, ARRAY['manager'])
      AND role = 'specialist'
    )
  );


-- ── 5. ACEPTACIÓN ATÓMICA DE INVITACIONES (solo service_role) ───────────────
-- La llama `POST /api/equipo/invitaciones/aceptar` con la identidad que el
-- servidor ya verificó. Todo ocurre en una transacción: si algo falla (tope
-- del plan, otra cuenta vinculada…) la invitación sigue abierta.

-- ¿El estudio propio de la persona tiene operación real? Clientes, cotizaciones,
-- citas, pedidos, pagos, plan contratado u otros miembros cuentan como uso;
-- la semilla automática (servicios, insumos, "Especialista principal") no.
CREATE OR REPLACE FUNCTION public.estudio_propio_en_uso(p_org_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_en_uso boolean := false;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.organization_members om
     WHERE om.organization_id = p_org_id AND om.user_id <> p_user_id
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.subscriptions s
     WHERE s.user_id = p_user_id
       AND (s.plan IS NOT NULL OR s.status IN ('active', 'past_due'))
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.clientas c
     WHERE COALESCE(c.organization_id, c.user_id) = p_org_id
  ) THEN
    RETURN true;
  END IF;

  IF to_regclass('public.cotizaciones') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.cotizaciones q WHERE COALESCE(q.organization_id, q.user_id) = $1)'
      INTO v_en_uso USING p_org_id;
    IF v_en_uso THEN RETURN true; END IF;
  END IF;

  IF to_regclass('public.appointments') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.appointments a WHERE a.organization_id = $1)'
      INTO v_en_uso USING p_org_id;
    IF v_en_uso THEN RETURN true; END IF;
  END IF;

  IF to_regclass('public.public_orders') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.public_orders po WHERE po.organization_id = $1)'
      INTO v_en_uso USING p_org_id;
    IF v_en_uso THEN RETURN true; END IF;
  END IF;

  IF to_regclass('public.payments') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.payments p WHERE p.user_id = $1 AND p.status = ''approved'')'
      INTO v_en_uso USING p_user_id;
    IF v_en_uso THEN RETURN true; END IF;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.estudio_propio_en_uso(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.estudio_propio_en_uso(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.aceptar_invitacion_equipo(
  p_token_hash text,
  p_user_id uuid,
  p_email text,
  p_nombre text DEFAULT NULL
)
RETURNS TABLE (
  organizacion_id uuid,
  rol text,
  especialista_id uuid,
  estudio_propio_liberado boolean,
  ya_aceptada boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inv public.organization_invitations%ROWTYPE;
  v_est public.estilistas%ROWTYPE;
  v_mem record;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_nombre text := left(nullif(btrim(coalesce(p_nombre, '')), ''), 80);
  v_liberado boolean := false;
  v_estilista uuid;
  v_titular uuid;
BEGIN
  IF p_user_id IS NULL OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'INVITACION_NO_ENCONTRADA: el enlace no es válido';
  END IF;

  SELECT * INTO v_inv
    FROM public.organization_invitations i
   WHERE i.token_hash = p_token_hash
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITACION_NO_ENCONTRADA: el enlace no es válido';
  END IF;

  -- Repetir la aceptación con la misma cuenta no hace nada nuevo.
  IF v_inv.accepted_at IS NOT NULL THEN
    IF v_inv.accepted_by = p_user_id THEN
      RETURN QUERY
        SELECT v_inv.organization_id,
               v_inv.role,
               (SELECT e.id FROM public.estilistas e
                 WHERE COALESCE(e.organization_id, e.user_id) = v_inv.organization_id
                   AND e.member_id = p_user_id
                 ORDER BY e.activo DESC, e.created_at ASC
                 LIMIT 1),
               false,
               true;
      RETURN;
    END IF;
    RAISE EXCEPTION 'INVITACION_USADA: esta invitación ya fue aceptada con otra cuenta';
  END IF;

  IF v_inv.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'INVITACION_REVOCADA: la invitación fue revocada';
  END IF;
  IF v_inv.expires_at <= now() THEN
    RAISE EXCEPTION 'INVITACION_VENCIDA: la invitación venció';
  END IF;
  IF v_email = '' OR v_email <> v_inv.email THEN
    RAISE EXCEPTION 'INVITACION_OTRO_CORREO: la invitación es para otro correo';
  END IF;
  IF v_inv.role = 'manager'
     AND NOT public.organizacion_permite_administradores(v_inv.organization_id) THEN
    RAISE EXCEPTION 'PLAN_SIN_ADMINISTRADORES: el rol Administrador está disponible desde el plan Salón';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.organization_members om
     WHERE om.organization_id = v_inv.organization_id
       AND om.user_id = p_user_id
       AND om.role = 'owner'
  ) THEN
    RAISE EXCEPTION 'INVITACION_PROPIO_ESTUDIO: ya eres titular de este estudio';
  END IF;

  -- Una cuenta opera un solo estudio: solo se libera el estudio propio que
  -- creó el registro y que nunca se usó. Nada se borra.
  FOR v_mem IN
    SELECT om.id, om.organization_id, om.role
      FROM public.organization_members om
     WHERE om.user_id = p_user_id
       AND om.active = true
       AND om.organization_id <> v_inv.organization_id
  LOOP
    IF v_mem.role <> 'owner'
       OR v_mem.organization_id <> p_user_id
       OR public.estudio_propio_en_uso(v_mem.organization_id, p_user_id) THEN
      RAISE EXCEPTION 'CUENTA_CON_OTRO_ESTUDIO: esta cuenta ya opera otro estudio en Veli';
    END IF;
    UPDATE public.organization_members om
       SET active = false
     WHERE om.id = v_mem.id;
    v_liberado := true;
  END LOOP;

  INSERT INTO public.organization_members (organization_id, user_id, role, active)
  VALUES (v_inv.organization_id, p_user_id, v_inv.role, true)
  ON CONFLICT ON CONSTRAINT organization_members_org_user_key
  DO UPDATE SET role = EXCLUDED.role, active = true;

  IF v_inv.estilista_id IS NOT NULL THEN
    SELECT * INTO v_est
      FROM public.estilistas e
     WHERE e.id = v_inv.estilista_id
       AND COALESCE(e.organization_id, e.user_id) = v_inv.organization_id
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'ESPECIALISTA_NO_ENCONTRADO: el especialista de la invitación ya no existe';
    END IF;
    IF v_est.member_id IS NOT NULL AND v_est.member_id <> p_user_id AND v_est.activo THEN
      RAISE EXCEPTION 'ESPECIALISTA_CON_OTRA_CUENTA: ese especialista ya tiene otra cuenta vinculada';
    END IF;

    -- Una cuenta queda vinculada a una sola fila de especialista por estudio.
    UPDATE public.estilistas e
       SET member_id = NULL
     WHERE COALESCE(e.organization_id, e.user_id) = v_inv.organization_id
       AND e.member_id = p_user_id
       AND e.id <> v_est.id;

    -- Reactivar cuenta contra el tope del plan (trigger `estilistas_tope_plan`).
    UPDATE public.estilistas e
       SET member_id = p_user_id,
           activo = true
     WHERE e.id = v_est.id;
    v_estilista := v_est.id;
  ELSIF v_inv.role = 'specialist' THEN
    SELECT e.id INTO v_estilista
      FROM public.estilistas e
     WHERE COALESCE(e.organization_id, e.user_id) = v_inv.organization_id
       AND e.member_id = p_user_id
     ORDER BY e.activo DESC, e.created_at ASC
     LIMIT 1;

    IF v_estilista IS NOT NULL THEN
      UPDATE public.estilistas e
         SET activo = true
       WHERE e.id = v_estilista
         AND NOT e.activo;
    ELSE
      SELECT om.user_id INTO v_titular
        FROM public.organization_members om
       WHERE om.organization_id = v_inv.organization_id
         AND om.role = 'owner'
         AND om.active = true
       ORDER BY om.created_at ASC
       LIMIT 1;

      INSERT INTO public.estilistas (user_id, organization_id, nombre, activo, member_id)
      VALUES (
        COALESCE(v_titular, v_inv.invited_by, v_inv.organization_id),
        v_inv.organization_id,
        COALESCE(v_nombre, left(split_part(v_email, '@', 1), 80)),
        true,
        p_user_id
      )
      RETURNING estilistas.id INTO v_estilista;
    END IF;
  END IF;

  UPDATE public.organization_invitations i
     SET accepted_at = now(),
         accepted_by = p_user_id
   WHERE i.id = v_inv.id;

  RETURN QUERY SELECT v_inv.organization_id, v_inv.role, v_estilista, v_liberado, false;
END;
$$;

REVOKE ALL ON FUNCTION public.aceptar_invitacion_equipo(text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aceptar_invitacion_equipo(text, uuid, text, text) TO service_role;


-- ── 6. PRIVILEGIOS EXPLÍCITOS Y RECARGA DE ESQUEMA POSTGREST ───────────────

REVOKE ALL ON TABLE public.organization_invitations FROM anon;
REVOKE ALL ON TABLE public.organization_invitations FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.organization_invitations TO authenticated;
GRANT ALL ON TABLE public.organization_invitations TO service_role;

NOTIFY pgrst, 'reload schema';


-- ── 7. CONSULTAS DE VERIFICACIÓN (solo lectura) ─────────────────────────────
-- Ejecutar por separado después de aplicar. Ninguna escribe.
--
-- 7.1 Tabla, RLS y políticas de invitaciones (esperado: rls = true y 3 políticas):
-- SELECT c.relname, c.relrowsecurity AS rls,
--        (SELECT count(*) FROM pg_policies p
--          WHERE p.schemaname = 'public' AND p.tablename = 'organization_invitations') AS politicas
--   FROM pg_class c
--  WHERE c.oid = 'public.organization_invitations'::regclass;
--
-- 7.2 Columnas nuevas (esperado: 2 filas):
-- SELECT table_name, column_name, data_type
--   FROM information_schema.columns
--  WHERE table_schema = 'public'
--    AND ((table_name = 'organizations' AND column_name = 'verticales_activas')
--      OR (table_name = 'servicios_salon' AND column_name = 'especialidad'));
--
-- 7.3 Organizaciones sin backfill o incoherentes (esperado: 0):
-- SELECT count(*) AS incoherentes
--   FROM public.organizations o
--  WHERE o.verticales_activas IS NULL
--     OR cardinality(o.verticales_activas) = 0
--     OR NOT (o.vertical = ANY (o.verticales_activas));
--
-- 7.4 Servicios sin especialidad (esperado: 0) y reparto por especialidad:
-- SELECT count(*) FILTER (WHERE especialidad IS NULL) AS sin_especialidad,
--        count(*) FILTER (WHERE especialidad = 'hair_studio') AS hair_studio,
--        count(*) FILTER (WHERE especialidad = 'nail_bar') AS nail_bar,
--        count(*) FILTER (WHERE especialidad = 'barber_studio') AS barber_studio,
--        count(*) FILTER (WHERE especialidad = 'spa_estetica') AS spa_estetica,
--        count(*) FILTER (WHERE especialidad = 'beauty_lounge') AS beauty_lounge
--   FROM public.servicios_salon;
--
-- 7.5 Servicios cuya especialidad difiere de la principal del estudio
--     (catálogo de otra especialidad; revisar a ojo, no es un error):
-- SELECT o.name AS estudio, o.vertical AS principal, s.nombre, s.especialidad,
--        s.perfil_extendido->>'marketProcedureId' AS procedimiento
--   FROM public.servicios_salon s
--   JOIN public.organizations o ON o.id = COALESCE(s.organization_id, s.user_id)
--  WHERE s.especialidad IS DISTINCT FROM o.vertical
--  ORDER BY o.name, s.nombre;
--
-- 7.6 Triggers nuevos (esperado: 4 filas):
-- SELECT event_object_table AS tabla, trigger_name
--   FROM information_schema.triggers
--  WHERE trigger_schema = 'public'
--    AND trigger_name IN (
--      'organizations_sync_verticales_activas',
--      'servicios_salon_especialidad_defecto',
--      'estilistas_tope_plan',
--      'organization_invitations_guard'
--    )
--  GROUP BY event_object_table, trigger_name
--  ORDER BY 1, 2;
--
-- 7.7 Estudios por encima del tope de su plan (soft cap: siguen operando,
--     solo no pueden sumar especialistas):
-- SELECT o.name, public.plan_efectivo_organizacion(o.id) AS plan_efectivo,
--        public.tope_especialistas_organizacion(o.id) AS tope,
--        count(e.id) FILTER (WHERE e.activo) AS activos
--   FROM public.organizations o
--   LEFT JOIN public.estilistas e ON COALESCE(e.organization_id, e.user_id) = o.id
--  GROUP BY o.id, o.name
-- HAVING public.tope_especialistas_organizacion(o.id) IS NOT NULL
--    AND count(e.id) FILTER (WHERE e.activo) > public.tope_especialistas_organizacion(o.id)
--  ORDER BY activos DESC;
--
-- 7.8 Funciones nuevas sin EXECUTE para anon/authenticated (esperado: 0 filas):
-- SELECT p.proname, r.rolname
--   FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
--   CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(rolname)
--  WHERE p.proname IN (
--          'plan_efectivo_organizacion', 'tope_especialistas_organizacion',
--          'organizacion_permite_administradores', 'estudio_propio_en_uso',
--          'aceptar_invitacion_equipo'
--        )
--    AND has_function_privilege(r.rolname, p.oid, 'EXECUTE');
--
-- 7.9 Invitaciones abiertas por estudio (debe arrancar vacía):
-- SELECT o.name, i.email, i.role, i.expires_at
--   FROM public.organization_invitations i
--   JOIN public.organizations o ON o.id = i.organization_id
--  WHERE i.accepted_at IS NULL AND i.revoked_at IS NULL
--  ORDER BY i.created_at DESC;
