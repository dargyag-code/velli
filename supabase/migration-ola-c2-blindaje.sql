-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN OLA C2: Blindaje Financiero Append-Only, Liquidación de Nómina,
-- Historial de Insumos, RBAC por Especialista en Agenda, Suscripción por
-- Organización y Retiro Definitivo de `#3B0D1E` (C6, A2, A5, A7, A12, M13, M14)
--
-- Garantías de despliegue seguro en producción:
-- 1. 100% aditiva e idempotente: sin DROP TABLE, sin TRUNCATE ni borrado de
--    columnas. Puede ejecutarse en Supabase SQL Editor ANTES del deploy del
--    código sin interrumpir tráfico vivo y re-ejecutarse sin duplicar datos.
-- 2. Todo backfill deshabilita temporalmente `TRIGGER USER` sobre la tabla
--    intervenida y la reactiva inmediatamente en el mismo bloque transaccional.
-- 3. Toda nueva tabla incluye `organization_id uuid NOT NULL` indexado,
--    `ENABLE ROW LEVEL SECURITY` y políticas explícitas de lectura/escritura.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. INMUTABILIDAD FINANCIERA DE COBROS Y AJUSTES COMPENSATORIOS (C6) ────

-- 1.1 Endurecer `cotizaciones_ciclo()`: una vez en estado `'cobrada'`, queda
--     prohibido mutar `precio_cobrado`, `costo_producto_estimado`, `costo_detalle`,
--     `comision_estimada`, `comision_detalle`, `estilista_id`, `estilista_nombre`
--     o `cobrado_at`. Cualquier corrección posterior va a `cotizacion_ajustes`.
CREATE OR REPLACE FUNCTION public.cotizaciones_ciclo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.token_publico IS DISTINCT FROM OLD.token_publico THEN
      RAISE EXCEPTION 'COTIZACION_INMUTABLE: no cambian la organización ni el enlace público';
    END IF;

    IF NEW.estado IS DISTINCT FROM OLD.estado AND NOT (
         (OLD.estado = 'borrador' AND NEW.estado IN ('enviada', 'cobrada', 'anulada'))
      OR (OLD.estado = 'enviada' AND NEW.estado IN ('cobrada', 'anulada'))
    ) THEN
      RAISE EXCEPTION 'COTIZACION_TRANSICION: de % a % no está permitido', OLD.estado, NEW.estado;
    END IF;

    IF OLD.estado <> 'borrador' AND (
         NEW.precio_cotizado IS DISTINCT FROM OLD.precio_cotizado
      OR NEW.precio_calculado IS DISTINCT FROM OLD.precio_calculado
      OR NEW.variables IS DISTINCT FROM OLD.variables
      OR NEW.servicio_nombre IS DISTINCT FROM OLD.servicio_nombre
      OR NEW.vigencia_hasta IS DISTINCT FROM OLD.vigencia_hasta
      OR NEW.con_marca_velli IS DISTINCT FROM OLD.con_marca_velli
    ) THEN
      RAISE EXCEPTION 'COTIZACION_INMUTABLE: lo enviado al cliente no se modifica; anula y cotiza de nuevo';
    END IF;

    IF OLD.estado = 'cobrada' AND (
         NEW.precio_cobrado IS DISTINCT FROM OLD.precio_cobrado
      OR NEW.costo_producto_estimado IS DISTINCT FROM OLD.costo_producto_estimado
      OR NEW.costo_detalle IS DISTINCT FROM OLD.costo_detalle
      OR NEW.comision_estimada IS DISTINCT FROM OLD.comision_estimada
      OR NEW.comision_detalle IS DISTINCT FROM OLD.comision_detalle
      OR NEW.estilista_id IS DISTINCT FROM OLD.estilista_id
      OR NEW.estilista_nombre IS DISTINCT FROM OLD.estilista_nombre
      OR NEW.cobrado_at IS DISTINCT FROM OLD.cobrado_at
    ) THEN
      RAISE EXCEPTION 'COTIZACION_COBRADA_INMUTABLE: una cotización cobrada no se sobrescribe; registra un evento compensatorio en cotizacion_ajustes';
    END IF;

    IF OLD.estado = 'anulada' AND NEW.precio_cobrado IS DISTINCT FROM OLD.precio_cobrado THEN
      RAISE EXCEPTION 'COTIZACION_INMUTABLE: una cotización anulada no se cobra';
    END IF;
  END IF;

  IF NEW.estado = 'enviada' AND NEW.enviada_at IS NULL THEN
    NEW.enviada_at := now();
  END IF;
  IF NEW.estado = 'cobrada' AND NEW.cobrado_at IS NULL THEN
    NEW.cobrado_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cotizaciones_ciclo ON public.cotizaciones;
CREATE TRIGGER cotizaciones_ciclo
  BEFORE INSERT OR UPDATE ON public.cotizaciones
  FOR EACH ROW EXECUTE FUNCTION public.cotizaciones_ciclo();

-- 1.2 Tabla append-only `public.cotizacion_ajustes`
CREATE TABLE IF NOT EXISTS public.cotizacion_ajustes (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cotizacion_id uuid NOT NULL REFERENCES public.cotizaciones(id) ON DELETE CASCADE,
  tipo_ajuste text NOT NULL DEFAULT 'correccion_cobro'
    CHECK (tipo_ajuste IN (
      'correccion_cobro',
      'descuento_posterior',
      'cargo_adicional',
      'reverso_parcial',
      'ajuste_comision'
    )),
  monto_delta_cop integer NOT NULL,
  comision_delta_cop integer NOT NULL DEFAULT 0,
  motivo text NOT NULL CHECK (char_length(btrim(motivo)) >= 3),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cotizacion_ajustes_organization_id
  ON public.cotizacion_ajustes (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cotizacion_ajustes_cotizacion_id
  ON public.cotizacion_ajustes (cotizacion_id, created_at ASC);

CREATE OR REPLACE FUNCTION public.cotizacion_ajustes_inmutables()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'COTIZACION_AJUSTE_INMUTABLE: los eventos compensatorios son append-only y no permiten UPDATE ni DELETE';
END;
$$;

DROP TRIGGER IF EXISTS cotizacion_ajustes_inmutables ON public.cotizacion_ajustes;
CREATE TRIGGER cotizacion_ajustes_inmutables
  BEFORE UPDATE OR DELETE ON public.cotizacion_ajustes
  FOR EACH ROW EXECUTE FUNCTION public.cotizacion_ajustes_inmutables();

CREATE OR REPLACE FUNCTION public.cotizacion_ajustes_validar_e_hidratar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cot_org uuid;
  v_cot_user uuid;
  v_cot_estado text;
BEGIN
  SELECT COALESCE(c.organization_id, c.user_id), c.user_id, c.estado
    INTO v_cot_org, v_cot_user, v_cot_estado
    FROM public.cotizaciones c
   WHERE c.id = NEW.cotizacion_id;

  IF v_cot_org IS NULL THEN
    RAISE EXCEPTION 'COTIZACION_NO_ENCONTRADA: la cotización referenciada no existe';
  END IF;

  IF NEW.organization_id IS NULL THEN
    NEW.organization_id := v_cot_org;
  ELSIF NEW.organization_id IS DISTINCT FROM v_cot_org THEN
    RAISE EXCEPTION 'AJUSTE_OTRA_ORGANIZACION: la cotización no pertenece a esta organización';
  END IF;

  IF v_cot_estado <> 'cobrada' THEN
    RAISE EXCEPTION 'COTIZACION_NO_COBRADA: solo se registran ajustes compensatorios sobre cotizaciones cobradas';
  END IF;

  IF NEW.created_by IS NULL THEN
    NEW.created_by := (SELECT auth.uid());
  END IF;

  INSERT INTO public.cotizacion_eventos (
    cotizacion_id,
    user_id,
    organization_id,
    tipo,
    datos
  )
  VALUES (
    NEW.cotizacion_id,
    v_cot_user,
    NEW.organization_id,
    'cobro_corregido',
    jsonb_build_object(
      'tipo_ajuste', NEW.tipo_ajuste,
      'monto_delta_cop', NEW.monto_delta_cop,
      'comision_delta_cop', NEW.comision_delta_cop,
      'motivo', btrim(NEW.motivo),
      'created_by', NEW.created_by
    )
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.cotizacion_ajustes_validar_e_hidratar() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS aa_cotizacion_ajustes_validar ON public.cotizacion_ajustes;
CREATE TRIGGER aa_cotizacion_ajustes_validar
  BEFORE INSERT ON public.cotizacion_ajustes
  FOR EACH ROW EXECUTE FUNCTION public.cotizacion_ajustes_validar_e_hidratar();

ALTER TABLE public.cotizacion_ajustes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cotizacion_ajustes_select_admin ON public.cotizacion_ajustes;
CREATE POLICY cotizacion_ajustes_select_admin ON public.cotizacion_ajustes
  FOR SELECT TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['owner', 'manager']));

DROP POLICY IF EXISTS cotizacion_ajustes_insert_admin ON public.cotizacion_ajustes;
CREATE POLICY cotizacion_ajustes_insert_admin ON public.cotizacion_ajustes
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'manager']));


-- ── 2. ESPECIALISTAS, LIBRO DE NÓMINA E HISTORIAL DE INSUMOS/COMISIONES ────

-- 2.1 Vínculo usuario-especialista (`member_id`) y WhatsApp (`telefono`) en `estilistas`
ALTER TABLE public.estilistas
  ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.estilistas
  ADD COLUMN IF NOT EXISTS telefono text
    CHECK (telefono IS NULL OR char_length(btrim(telefono)) <= 32);

CREATE INDEX IF NOT EXISTS idx_estilistas_member_id
  ON public.estilistas (member_id)
  WHERE member_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_estilistas_org_member_activo
  ON public.estilistas (COALESCE(organization_id, user_id), member_id)
  WHERE member_id IS NOT NULL AND activo = true;

-- Helper seguro para resolver el/los `estilistas.id` del usuario autenticado en una organización
CREATE OR REPLACE FUNCTION public.current_specialist_ids(p_org_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.id
  FROM public.estilistas e
  WHERE COALESCE(e.organization_id, e.user_id) = p_org_id
    AND e.member_id = (SELECT auth.uid())
    AND e.activo = true;
$$;

REVOKE ALL ON FUNCTION public.current_specialist_ids(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_specialist_ids(uuid) TO authenticated, service_role;

-- 2.2 Libro append-only de liquidaciones de nómina (`public.liquidaciones_nomina` · A12)
CREATE TABLE IF NOT EXISTS public.liquidaciones_nomina (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  estilista_id uuid NOT NULL REFERENCES public.estilistas(id) ON DELETE RESTRICT,
  periodo_inicio date NOT NULL,
  periodo_fin date NOT NULL,
  cotizaciones_ids jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(cotizaciones_ids) = 'array'),
  total_servicios_cop integer NOT NULL DEFAULT 0 CHECK (total_servicios_cop >= 0),
  total_comision_cop integer NOT NULL DEFAULT 0 CHECK (total_comision_cop >= 0),
  estado text NOT NULL DEFAULT 'pagada'
    CHECK (estado IN ('pendiente', 'pagada', 'anulada')),
  pagado_en timestamptz,
  pagado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notas text CHECK (notas IS NULL OR char_length(notas) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT liquidaciones_nomina_periodo_check CHECK (periodo_fin >= periodo_inicio)
);

CREATE INDEX IF NOT EXISTS idx_liquidaciones_nomina_organization_id
  ON public.liquidaciones_nomina (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_liquidaciones_nomina_estilista
  ON public.liquidaciones_nomina (estilista_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.liquidaciones_nomina_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'LIQUIDACION_INMUTABLE: el libro de liquidaciones es append-only y no permite eliminar registros';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.estilistas e
      WHERE e.id = NEW.estilista_id
        AND COALESCE(e.organization_id, e.user_id) = NEW.organization_id
    ) THEN
      RAISE EXCEPTION 'LIQUIDACION_OTRA_ORGANIZACION: el especialista no pertenece a esta organización';
    END IF;

    IF NEW.estado = 'pagada' AND NEW.pagado_en IS NULL THEN
      NEW.pagado_en := now();
    END IF;
    IF NEW.estado = 'pagada' AND NEW.pagado_por IS NULL THEN
      NEW.pagado_por := (SELECT auth.uid());
    END IF;
    RETURN NEW;
  END IF;

  -- TG_OP = 'UPDATE': prohibido mutar montos, especialista, periodo o cotizaciones liquidadas
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.estilista_id IS DISTINCT FROM OLD.estilista_id
     OR NEW.periodo_inicio IS DISTINCT FROM OLD.periodo_inicio
     OR NEW.periodo_fin IS DISTINCT FROM OLD.periodo_fin
     OR NEW.cotizaciones_ids IS DISTINCT FROM OLD.cotizaciones_ids
     OR NEW.total_servicios_cop IS DISTINCT FROM OLD.total_servicios_cop
     OR NEW.total_comision_cop IS DISTINCT FROM OLD.total_comision_cop THEN
    RAISE EXCEPTION 'LIQUIDACION_INMUTABLE: los montos y servicios de una liquidación no se sobrescriben';
  END IF;

  IF OLD.estado = 'pagada' AND NEW.estado IS DISTINCT FROM OLD.estado THEN
    RAISE EXCEPTION 'LIQUIDACION_INMUTABLE: una liquidación ya pagada no puede reabrirse';
  END IF;

  IF NEW.estado = 'pagada' AND OLD.estado <> 'pagada' THEN
    NEW.pagado_en := COALESCE(NEW.pagado_en, now());
    NEW.pagado_por := COALESCE(NEW.pagado_por, (SELECT auth.uid()));
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.liquidaciones_nomina_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS liquidaciones_nomina_guard ON public.liquidaciones_nomina;
CREATE TRIGGER liquidaciones_nomina_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.liquidaciones_nomina
  FOR EACH ROW EXECUTE FUNCTION public.liquidaciones_nomina_guard();

ALTER TABLE public.liquidaciones_nomina ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS liquidaciones_nomina_select_access ON public.liquidaciones_nomina;
CREATE POLICY liquidaciones_nomina_select_access ON public.liquidaciones_nomina
  FOR SELECT TO authenticated
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'manager'])
    OR (
      public.has_org_role(organization_id, ARRAY['specialist'])
      AND estilista_id IN (SELECT public.current_specialist_ids(organization_id))
    )
  );

DROP POLICY IF EXISTS liquidaciones_nomina_insert_admin ON public.liquidaciones_nomina;
CREATE POLICY liquidaciones_nomina_insert_admin ON public.liquidaciones_nomina
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'manager']));

DROP POLICY IF EXISTS liquidaciones_nomina_update_admin ON public.liquidaciones_nomina;
CREATE POLICY liquidaciones_nomina_update_admin ON public.liquidaciones_nomina
  FOR UPDATE TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'manager']));

-- 2.3 Historial append-only de compras/cambios de costo de insumos (`M14`)
CREATE TABLE IF NOT EXISTS public.movimientos_compra_insumos (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES public.productos_salon(id) ON DELETE CASCADE,
  precio_compra_anterior integer NOT NULL CHECK (precio_compra_anterior >= 0),
  precio_compra_nuevo integer NOT NULL CHECK (precio_compra_nuevo >= 0),
  presentacion_cantidad numeric(10, 2) NOT NULL CHECK (presentacion_cantidad > 0),
  unidad text NOT NULL CHECK (unidad IN ('g', 'ml', 'unidad')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_movimientos_compra_insumos_organization_id
  ON public.movimientos_compra_insumos (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movimientos_compra_insumos_producto
  ON public.movimientos_compra_insumos (producto_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.movimientos_compra_insumos_inmutables()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'MOVIMIENTO_INSUMO_INMUTABLE: el historial de costos de insumos es append-only y no se edita ni elimina';
END;
$$;

DROP TRIGGER IF EXISTS movimientos_compra_insumos_inmutables ON public.movimientos_compra_insumos;
CREATE TRIGGER movimientos_compra_insumos_inmutables
  BEFORE UPDATE OR DELETE ON public.movimientos_compra_insumos
  FOR EACH ROW EXECUTE FUNCTION public.movimientos_compra_insumos_inmutables();

ALTER TABLE public.movimientos_compra_insumos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS movimientos_compra_insumos_select_admin ON public.movimientos_compra_insumos;
CREATE POLICY movimientos_compra_insumos_select_admin ON public.movimientos_compra_insumos
  FOR SELECT TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['owner', 'manager']));

DROP POLICY IF EXISTS movimientos_compra_insumos_insert_admin ON public.movimientos_compra_insumos;
CREATE POLICY movimientos_compra_insumos_insert_admin ON public.movimientos_compra_insumos
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'manager']));

-- 2.4 Versionado estricto en `public.comisiones` (y en `reglas_comision` si existiera · M13)
DO $$
BEGIN
  IF to_regclass('public.comisiones') IS NOT NULL THEN
    ALTER TABLE public.comisiones
      ADD COLUMN IF NOT EXISTS vigente_desde timestamptz NOT NULL DEFAULT now();
    ALTER TABLE public.comisiones
      ADD COLUMN IF NOT EXISTS vigente_hasta timestamptz;
    ALTER TABLE public.comisiones
      ADD COLUMN IF NOT EXISTS activa boolean NOT NULL DEFAULT true;

    ALTER TABLE public.comisiones DISABLE TRIGGER USER;
    UPDATE public.comisiones
       SET activa = (vigente_hasta IS NULL)
     WHERE activa IS DISTINCT FROM (vigente_hasta IS NULL);
    ALTER TABLE public.comisiones ENABLE TRIGGER USER;
  END IF;

  IF to_regclass('public.reglas_comision') IS NOT NULL THEN
    ALTER TABLE public.reglas_comision
      ADD COLUMN IF NOT EXISTS vigente_desde timestamptz NOT NULL DEFAULT now();
    ALTER TABLE public.reglas_comision
      ADD COLUMN IF NOT EXISTS vigente_hasta timestamptz;
    ALTER TABLE public.reglas_comision
      ADD COLUMN IF NOT EXISTS activa boolean NOT NULL DEFAULT true;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.comisiones_versionadas_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.activa := (NEW.vigente_hasta IS NULL);
    RETURN NEW;
  END IF;

  -- En UPDATE solo se permite cerrar una regla vigente (vigente_hasta + activa = false);
  -- jamás sobrescribir valor, tipo, base ni alcance histórico.
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.estilista_id IS DISTINCT FROM OLD.estilista_id
     OR NEW.servicio_id IS DISTINCT FROM OLD.servicio_id
     OR NEW.tipo IS DISTINCT FROM OLD.tipo
     OR NEW.valor IS DISTINCT FROM OLD.valor
     OR NEW.base IS DISTINCT FROM OLD.base
     OR NEW.vigente_desde IS DISTINCT FROM OLD.vigente_desde THEN
    RAISE EXCEPTION 'COMISION_INMUTABLE: cierra la regla vigente y crea una nueva en lugar de sobrescribirla';
  END IF;

  IF OLD.vigente_hasta IS NOT NULL AND NEW.vigente_hasta IS DISTINCT FROM OLD.vigente_hasta THEN
    RAISE EXCEPTION 'COMISION_INMUTABLE: una regla cerrada no puede reabrirse';
  END IF;

  NEW.activa := (NEW.vigente_hasta IS NULL);
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.comisiones') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS comisiones_versionadas_guard ON public.comisiones;
    CREATE TRIGGER comisiones_versionadas_guard
      BEFORE INSERT OR UPDATE ON public.comisiones
      FOR EACH ROW EXECUTE FUNCTION public.comisiones_versionadas_guard();
  END IF;
END $$;


-- ── 3. RLS DE AGENDA POR ESPECIALISTA (`public.appointments` · A2) ─────────
-- `owner` y `manager` gestionan todas las citas de su `organization_id`.
-- `specialist` únicamente puede leer, crear y actualizar citas de su
-- `organization_id` donde `specialist_id` corresponda a su fila vinculada en
-- `public.estilistas` (`member_id = auth.uid()`).

DO $$
BEGIN
  IF to_regclass('public.appointments') IS NOT NULL THEN
    ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS appointments_select_member ON public.appointments;
    DROP POLICY IF EXISTS appointments_insert_member ON public.appointments;
    DROP POLICY IF EXISTS appointments_update_member ON public.appointments;

    DROP POLICY IF EXISTS appointments_select_rbac ON public.appointments;
    CREATE POLICY appointments_select_rbac ON public.appointments
      FOR SELECT TO authenticated
      USING (
        public.has_org_role(organization_id, ARRAY['owner', 'manager'])
        OR (
          public.has_org_role(organization_id, ARRAY['specialist'])
          AND specialist_id IN (SELECT public.current_specialist_ids(organization_id))
        )
      );

    DROP POLICY IF EXISTS appointments_insert_rbac ON public.appointments;
    CREATE POLICY appointments_insert_rbac ON public.appointments
      FOR INSERT TO authenticated
      WITH CHECK (
        public.has_org_role(organization_id, ARRAY['owner', 'manager'])
        OR (
          public.has_org_role(organization_id, ARRAY['specialist'])
          AND specialist_id IN (SELECT public.current_specialist_ids(organization_id))
        )
      );

    DROP POLICY IF EXISTS appointments_update_rbac ON public.appointments;
    CREATE POLICY appointments_update_rbac ON public.appointments
      FOR UPDATE TO authenticated
      USING (
        public.has_org_role(organization_id, ARRAY['owner', 'manager'])
        OR (
          public.has_org_role(organization_id, ARRAY['specialist'])
          AND specialist_id IN (SELECT public.current_specialist_ids(organization_id))
        )
      )
      WITH CHECK (
        public.has_org_role(organization_id, ARRAY['owner', 'manager'])
        OR (
          public.has_org_role(organization_id, ARRAY['specialist'])
          AND specialist_id IN (SELECT public.current_specialist_ids(organization_id))
        )
      );
  END IF;

  IF to_regclass('public.appointment_events') IS NOT NULL THEN
    DROP POLICY IF EXISTS appointment_events_select_member ON public.appointment_events;
    DROP POLICY IF EXISTS appointment_events_select_rbac ON public.appointment_events;
    CREATE POLICY appointment_events_select_rbac ON public.appointment_events
      FOR SELECT TO authenticated
      USING (
        public.has_org_role(organization_id, ARRAY['owner', 'manager'])
        OR (
          public.has_org_role(organization_id, ARRAY['specialist'])
          AND EXISTS (
            SELECT 1
            FROM public.appointments a
            WHERE a.id = appointment_events.appointment_id
              AND a.organization_id = appointment_events.organization_id
              AND a.specialist_id IN (SELECT public.current_specialist_ids(appointment_events.organization_id))
          )
        )
      );
  END IF;
END $$;


-- ── 4. SUSCRIPCIÓN RESUELTA POR ORGANIZACIÓN (`A7`) ────────────────────────
-- Resuelve la suscripción efectiva del estudio a partir de la organización
-- activa del usuario (`owner` titular), permitiendo que `manager` y `specialist`
-- hereden el estado real del estudio sin ver falsos vencimientos.

CREATE OR REPLACE FUNCTION public.suscripcion_efectiva(p_user_id uuid DEFAULT NULL)
RETURNS TABLE (estado text, plan text, vence timestamptz, dias_restantes integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_uid uuid;
  v_org_id uuid;
  v_billing_uid uuid;
  v_sub public.subscriptions%ROWTYPE;
  v_deadline timestamptz;
  v_gracia constant interval := interval '3 days';
BEGIN
  v_actor_uid := COALESCE((SELECT auth.uid()), p_user_id);
  IF v_actor_uid IS NULL THEN
    RETURN QUERY SELECT 'expired'::text, NULL::text, NULL::timestamptz, NULL::integer;
    RETURN;
  END IF;

  SELECT om.organization_id INTO v_org_id
  FROM public.organization_members om
  WHERE om.user_id = v_actor_uid
    AND om.active = true
  ORDER BY
    CASE om.role WHEN 'owner' THEN 1 WHEN 'manager' THEN 2 ELSE 3 END,
    om.created_at ASC
  LIMIT 1;

  IF v_org_id IS NOT NULL THEN
    SELECT om.user_id INTO v_billing_uid
    FROM public.organization_members om
    WHERE om.organization_id = v_org_id
      AND om.role = 'owner'
      AND om.active = true
    ORDER BY om.created_at ASC
    LIMIT 1;
  END IF;

  v_billing_uid := COALESCE(v_billing_uid, v_org_id, v_actor_uid);

  SELECT * INTO v_sub
  FROM public.subscriptions s
  WHERE s.user_id = v_billing_uid;

  IF NOT FOUND AND v_billing_uid IS DISTINCT FROM v_actor_uid THEN
    SELECT * INTO v_sub
    FROM public.subscriptions s
    WHERE s.user_id = v_actor_uid;
  END IF;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'expired'::text, NULL::text, NULL::timestamptz, NULL::integer;
    RETURN;
  END IF;

  v_deadline := COALESCE(v_sub.current_period_end, v_sub.trial_ends_at);

  IF v_deadline IS NULL THEN
    RETURN QUERY SELECT 'expired'::text, v_sub.plan, NULL::timestamptz, NULL::integer;
    RETURN;
  END IF;

  IF now() <= v_deadline THEN
    RETURN QUERY SELECT
      CASE
        WHEN v_sub.status = 'canceled' THEN 'canceled'
        WHEN v_sub.status = 'trialing' THEN 'trialing'
        ELSE 'active'
      END,
      v_sub.plan,
      v_deadline,
      GREATEST(0, EXTRACT(day FROM (v_deadline - now()))::integer);
    RETURN;
  END IF;

  IF v_sub.status <> 'canceled' AND now() <= v_deadline + v_gracia THEN
    RETURN QUERY SELECT 'past_due'::text, v_sub.plan, v_deadline, 0;
    RETURN;
  END IF;

  RETURN QUERY SELECT 'expired'::text, v_sub.plan, v_deadline, 0;
END;
$$;

REVOKE ALL ON FUNCTION public.suscripcion_efectiva(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.suscripcion_efectiva(uuid) TO authenticated, service_role;

-- Actualizar `resumen_utilidad_neta_org` para reflejar los deltas de `cotizacion_ajustes`
CREATE OR REPLACE FUNCTION public.resumen_utilidad_neta_org(
  p_org_id uuid,
  p_desde timestamptz DEFAULT NULL
)
RETURNS TABLE (
  servicios_cobrados bigint,
  ingresos_cobrados bigint,
  inversion_quimica bigint,
  comisiones_equipo bigint,
  utilidad_neta_salon bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_org_role(p_org_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'FORBIDDEN_ROLE: el rol specialist no tiene acceso a reportes de utilidad neta';
  END IF;

  RETURN QUERY
  WITH ajustes_por_cot AS (
    SELECT
      ca.cotizacion_id,
      coalesce(sum(ca.monto_delta_cop), 0)::bigint AS delta_cobro,
      coalesce(sum(ca.comision_delta_cop), 0)::bigint AS delta_comision
    FROM public.cotizacion_ajustes ca
    WHERE ca.organization_id = p_org_id
    GROUP BY ca.cotizacion_id
  )
  SELECT
    count(*)::bigint AS servicios_cobrados,
    coalesce(
      sum(coalesce(c.precio_cobrado, c.precio_cotizado) + coalesce(aj.delta_cobro, 0)),
      0
    )::bigint AS ingresos_cobrados,
    coalesce(sum(coalesce(c.costo_producto_estimado, 0)), 0)::bigint AS inversion_quimica,
    coalesce(
      sum(coalesce(c.comision_estimada, 0) + coalesce(aj.delta_comision, 0)),
      0
    )::bigint AS comisiones_equipo,
    coalesce(
      sum(
        (coalesce(c.precio_cobrado, c.precio_cotizado) + coalesce(aj.delta_cobro, 0))
        - coalesce(c.costo_producto_estimado, 0)
        - (coalesce(c.comision_estimada, 0) + coalesce(aj.delta_comision, 0))
      ),
      0
    )::bigint AS utilidad_neta_salon
  FROM public.cotizaciones c
  LEFT JOIN ajustes_por_cot aj ON aj.cotizacion_id = c.id
  WHERE COALESCE(c.organization_id, c.user_id) = p_org_id
    AND c.estado = 'cobrada'
    AND (p_desde IS NULL OR coalesce(c.cobrado_at, c.created_at) >= p_desde);
END;
$$;

REVOKE ALL ON FUNCTION public.resumen_utilidad_neta_org(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resumen_utilidad_neta_org(uuid, timestamptz) TO authenticated, service_role;


-- ── 5. RETIRO DEFINITIVO DE `#3B0D1E` Y COPY NEUTRO EN SQL (`A5`) ──────────

-- 5.1 Defaults neutros Veli (`#111111` / `#F4F4F5`) y backfill seguro con triggers pausados
DO $$
BEGIN
  IF to_regclass('public.brand_settings') IS NOT NULL THEN
    ALTER TABLE public.brand_settings
      ALTER COLUMN primary_color SET DEFAULT '#111111';
    ALTER TABLE public.brand_settings
      ALTER COLUMN accent_color SET DEFAULT '#F4F4F5';

    ALTER TABLE public.brand_settings DISABLE TRIGGER USER;
    UPDATE public.brand_settings
       SET primary_color = '#111111'
     WHERE upper(btrim(primary_color)) = '#3B0D1E';
    ALTER TABLE public.brand_settings ENABLE TRIGGER USER;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'brand_settings_no_legacy_plum_check'
        AND conrelid = 'public.brand_settings'::regclass
    ) THEN
      ALTER TABLE public.brand_settings
        ADD CONSTRAINT brand_settings_no_legacy_plum_check
        CHECK (upper(btrim(primary_color)) <> '#3B0D1E');
    END IF;
  END IF;

  IF to_regclass('public.profiles') IS NOT NULL AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'color_primario'
  ) THEN
    ALTER TABLE public.profiles DISABLE TRIGGER USER;
    UPDATE public.profiles
       SET color_primario = '#111111'
     WHERE upper(btrim(coalesce(color_primario, ''))) = '#3B0D1E';
    ALTER TABLE public.profiles ENABLE TRIGGER USER;
  END IF;
END $$;

-- 5.2 Actualizar RPCs públicas (`public_brand_settings`, `vitrina_publica_por_slug`, `cotizacion_publica`)
CREATE OR REPLACE FUNCTION public.public_brand_settings(p_slug text)
RETURNS TABLE (
  organization_id uuid,
  slug text,
  display_name text,
  logo_url text,
  primary_color text,
  accent_color text,
  public_tagline text,
  legal_footer text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    o.id,
    o.slug,
    coalesce(nullif(btrim(bs.display_name), ''), o.name),
    bs.logo_url,
    CASE
      WHEN bs.primary_color IS NULL OR upper(btrim(bs.primary_color)) IN ('', '#3B0D1E', '#000000', '#2D5A27')
        THEN '#111111'
      ELSE bs.primary_color
    END,
    coalesce(nullif(btrim(bs.accent_color), ''), '#F4F4F5'),
    bs.public_tagline,
    bs.legal_footer
  FROM public.organizations o
  LEFT JOIN public.brand_settings bs ON bs.organization_id = o.id
  WHERE o.slug = lower(btrim(p_slug));
$$;

REVOKE ALL ON FUNCTION public.public_brand_settings(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_brand_settings(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.vitrina_publica_por_slug(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_brand jsonb;
  v_services jsonb := '[]'::jsonb;
  v_products jsonb := '[]'::jsonb;
BEGIN
  IF p_slug IS NULL OR char_length(btrim(p_slug)) = 0 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_org
  FROM public.organizations o
  WHERE o.slug = lower(btrim(p_slug))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'organizationId', v_org.id,
    'displayName', coalesce(nullif(btrim(bs.display_name), ''), v_org.name),
    'logoUrl', bs.logo_url,
    'primaryColor', CASE
      WHEN bs.primary_color IS NULL OR upper(btrim(bs.primary_color)) IN ('', '#3B0D1E', '#000000', '#2D5A27')
        THEN '#111111'
      ELSE bs.primary_color
    END,
    'accentColor', coalesce(nullif(btrim(bs.accent_color), ''), '#F4F4F5'),
    'publicTagline', bs.public_tagline,
    'legalFooter', bs.legal_footer
  )
  INTO v_brand
  FROM public.organizations o2
  LEFT JOIN public.brand_settings bs ON bs.organization_id = o2.id
  WHERE o2.id = v_org.id;

  IF to_regclass('public.servicios_salon') IS NOT NULL THEN
    SELECT coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.nombre,
          'category', s.categoria,
          'durationMinutes', s.duracion_minutos,
          'priceCop', coalesce(pp.precio_base, 0),
          'sortOrder', s.orden
        )
        ORDER BY s.orden ASC, s.nombre ASC
      ),
      '[]'::jsonb
    )
    INTO v_services
    FROM public.servicios_salon s
    LEFT JOIN public.plantillas_precio pp
      ON pp.servicio_id = s.id AND pp.vigente_hasta IS NULL
    WHERE COALESCE(s.organization_id, s.user_id) = v_org.id
      AND s.activo = true;
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', cp.id,
        'name', cp.name,
        'slug', cp.slug,
        'category', cp.category,
        'description', cp.description,
        'priceCop', cp.price_cop,
        'variants', cp.variants_json,
        'imageUrl', cp.image_url,
        'inStock', cp.in_stock,
        'sortOrder', cp.sort_order
      )
      ORDER BY cp.sort_order ASC, cp.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_products
  FROM public.catalog_products cp
  WHERE cp.organization_id = v_org.id
    AND cp.active = true;

  RETURN jsonb_build_object(
    'organization', jsonb_build_object(
      'id', v_org.id,
      'slug', v_org.slug,
      'name', v_org.name,
      'city', v_org.city,
      'vertical', v_org.vertical,
      'conMarcaVelli', (v_org.plan <> 'pro_ia')
    ),
    'brand', v_brand,
    'services', v_services,
    'products', v_products
  );
END;
$$;

REVOKE ALL ON FUNCTION public.vitrina_publica_por_slug(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vitrina_publica_por_slug(text) TO anon, authenticated, service_role;

DO $$
BEGIN
  IF to_regclass('public.cotizaciones') IS NOT NULL THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public.cotizacion_publica(p_token uuid)
      RETURNS TABLE (
        salon text,
        color_salon text,
        servicio text,
        precio integer,
        moneda text,
        vigencia_hasta date,
        vigente boolean,
        con_marca_velli boolean
      )
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
      AS $body$
        SELECT
          coalesce(
            nullif(btrim(bs.display_name), ''),
            nullif(btrim(o.name), ''),
            nullif(btrim(p.nombre_salon), ''),
            'Tu estudio'
          ),
          CASE
            WHEN coalesce(nullif(btrim(bs.primary_color), ''), nullif(btrim(p.color_primario), '')) IS NULL
              OR upper(btrim(coalesce(nullif(btrim(bs.primary_color), ''), nullif(btrim(p.color_primario), ''))))
                 IN ('#3B0D1E', '#000000', '#2D5A27')
              THEN '#111111'
            ELSE coalesce(nullif(btrim(bs.primary_color), ''), nullif(btrim(p.color_primario), ''))
          END,
          c.servicio_nombre,
          c.precio_cotizado,
          c.moneda,
          c.vigencia_hasta,
          c.vigencia_hasta >= (now() AT TIME ZONE 'America/Bogota')::date,
          c.con_marca_velli
        FROM public.cotizaciones c
        JOIN public.profiles p ON p.id = c.user_id
        LEFT JOIN public.organizations o
          ON o.id = COALESCE(c.organization_id, c.user_id)
        LEFT JOIN public.brand_settings bs
          ON bs.organization_id = COALESCE(c.organization_id, c.user_id)
        WHERE c.token_publico = p_token
          AND c.estado IN ('enviada', 'cobrada');
      $body$;
    $fn$;

    REVOKE ALL ON FUNCTION public.cotizacion_publica(uuid) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.cotizacion_publica(uuid) TO anon, authenticated, service_role;
  END IF;
END $$;

-- 5.3 `handle_new_user`: etiqueta neutra `'Especialista'` / `'Mi Estudio'` y Base Neutra `#111111`
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_display_name text;
  v_vertical text;
BEGIN
  v_display_name := left(
    coalesce(
      nullif(btrim(NEW.raw_user_meta_data->>'nombre_salon'), ''),
      nullif(btrim(NEW.raw_user_meta_data->>'nombre'), ''),
      'Mi Estudio'
    ),
    120
  );

  v_vertical := CASE
    WHEN NEW.raw_user_meta_data->>'vertical' IN (
      'hair_studio',
      'nail_bar',
      'barber_studio',
      'spa_estetica',
      'beauty_lounge'
    ) THEN NEW.raw_user_meta_data->>'vertical'
    ELSE 'hair_studio'
  END;

  INSERT INTO public.profiles (id, nombre, nombre_salon, legal_aceptado_at, legal_version)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(btrim(NEW.raw_user_meta_data->>'nombre'), ''), 'Especialista'),
    NULLIF(btrim(NEW.raw_user_meta_data->>'nombre_salon'), ''),
    CASE
      WHEN NEW.raw_user_meta_data->>'legal_version' IS NOT NULL THEN now()
      ELSE NULL
    END,
    NULLIF(NEW.raw_user_meta_data->>'legal_version', '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.subscriptions (user_id, status, trial_ends_at)
  VALUES (NEW.id, 'trialing', now() + interval '14 days')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.eventos_activacion (user_id, evento)
  VALUES (NEW.id, 'registro')
  ON CONFLICT (user_id, evento) DO NOTHING;

  INSERT INTO public.organizations (id, slug, name, vertical, plan)
  VALUES (
    NEW.id,
    public.slugify_organization_name(v_display_name, NEW.id),
    v_display_name,
    v_vertical,
    'trialing'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.organization_members (organization_id, user_id, role, active)
  VALUES (NEW.id, NEW.id, 'owner', true)
  ON CONFLICT (organization_id, user_id) DO NOTHING;

  INSERT INTO public.brand_settings (organization_id, display_name, primary_color, accent_color)
  VALUES (NEW.id, v_display_name, '#111111', '#F4F4F5')
  ON CONFLICT (organization_id) DO NOTHING;

  RETURN NEW;
END;
$$;


-- ── 6. PRIVILEGIOS EXPLÍCITOS Y RECARGA DE ESQUEMA POSTGREST ───────────────

REVOKE ALL ON TABLE
  public.cotizacion_ajustes,
  public.liquidaciones_nomina,
  public.movimientos_compra_insumos
FROM anon;

GRANT SELECT, INSERT ON TABLE public.cotizacion_ajustes TO authenticated;
REVOKE UPDATE, DELETE ON TABLE public.cotizacion_ajustes FROM authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.liquidaciones_nomina TO authenticated;
REVOKE DELETE ON TABLE public.liquidaciones_nomina FROM authenticated;

GRANT SELECT, INSERT ON TABLE public.movimientos_compra_insumos TO authenticated;
REVOKE UPDATE, DELETE ON TABLE public.movimientos_compra_insumos FROM authenticated;

GRANT ALL ON TABLE
  public.cotizacion_ajustes,
  public.liquidaciones_nomina,
  public.movimientos_compra_insumos
TO service_role;

NOTIFY pgrst, 'reload schema';
