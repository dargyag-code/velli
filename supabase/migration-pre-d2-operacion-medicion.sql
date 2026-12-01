-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN PRE-D2 · PASO 5: Puente de solicitudes de la vitrina (#16) y
-- medición granular de insumos y tiempo real (#26).
--
-- Estado: BORRADOR. La aplica Vanessa a mano en Supabase SQL Editor ANTES de
-- desplegar el código de `feat/pre-d2-paso5-medicion-vitrina-csv`. El código
-- actual de producción sigue funcionando con esta migración aplicada.
--
-- Garantías:
-- 1. 100 % aditiva e idempotente: sin DROP TABLE, sin TRUNCATE, sin borrar ni
--    renombrar columnas ni tocar migraciones históricas. Re-ejecutable.
-- 2. La tabla nueva lleva `organization_id uuid NOT NULL` indexado, RLS
--    activada y políticas explícitas. Es append-only: el consumo de insumos
--    no se edita ni se borra (AGENTS.md §3, inventario inmutable).
-- 3. Ningún dato existente cambia: solo columnas nuevas en NULL.
--
-- Contenido:
--   1. Vínculo de solicitudes de servicio de la vitrina con su cita o su
--      cotización (`public_orders`) y RPC `vincular_pedido_vitrina` y
--      `vincular_atencion_cita_vitrina`.
--   2. Duración real de la atención (`cotizaciones.duracion_real_min`).
--   3. Consumo real de insumos por atención (`cotizacion_consumos_insumos`).
--   4. RPC `registrar_medicion_atencion` (costos calculados en servidor) y
--      `insumos_operativos_silla` (catálogo sin precios para especialistas).
--   5. Privilegios y recarga de esquema.
--   6. Consultas de verificación (solo lectura, comentadas al final).
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 1. VÍNCULO DE SOLICITUDES DE LA VITRINA (#16) ──────────────────────────
-- Una solicitud con servicios (`service_inquiry` o líneas de servicio de un
-- carrito mixto) puede quedar vinculada a UNA cita y/o a UNA cotización.
-- Los índices parciales únicos impiden que una misma cita o cotización se
-- vincule a dos pedidos. Reportes nunca suma servicios desde los pedidos: se
-- cuentan una sola vez, como cotización cobrada.

ALTER TABLE public.public_orders
  ADD COLUMN IF NOT EXISTS appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL;
ALTER TABLE public.public_orders
  ADD COLUMN IF NOT EXISTS cotizacion_id uuid REFERENCES public.cotizaciones(id) ON DELETE SET NULL;
ALTER TABLE public.public_orders
  ADD COLUMN IF NOT EXISTS vinculado_at timestamptz;
ALTER TABLE public.public_orders
  ADD COLUMN IF NOT EXISTS vinculado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_public_orders_appointment
  ON public.public_orders (appointment_id)
  WHERE appointment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_public_orders_cotizacion
  ON public.public_orders (cotizacion_id)
  WHERE cotizacion_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_public_orders_org_vinculados
  ON public.public_orders (organization_id, vinculado_at DESC)
  WHERE vinculado_at IS NOT NULL;

-- Guardia de vínculos: misma organización, solo pedidos con servicios y no
-- cancelados, y un vínculo activo no se reemplaza por otro. Solo se puede
-- volver a agendar si la cita vinculada se canceló o no se presentó, y volver
-- a atender si la cotización vinculada se anuló. El vínculo puede quedar en
-- NULL si se borra la cita o la cotización vinculada.
CREATE OR REPLACE FUNCTION public.public_orders_vinculos_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_nuevo_vinculo boolean := false;
BEGIN
  IF OLD.appointment_id IS NOT NULL
     AND NEW.appointment_id IS NOT NULL
     AND NEW.appointment_id IS DISTINCT FROM OLD.appointment_id
     AND EXISTS (
       SELECT 1 FROM public.appointments a
        WHERE a.id = OLD.appointment_id
          AND a.status NOT IN ('cancelled', 'no_show')
     ) THEN
    RAISE EXCEPTION 'PEDIDO_YA_VINCULADO: este pedido ya tiene una cita activa';
  END IF;
  IF OLD.cotizacion_id IS NOT NULL
     AND NEW.cotizacion_id IS NOT NULL
     AND NEW.cotizacion_id IS DISTINCT FROM OLD.cotizacion_id
     AND EXISTS (
       SELECT 1 FROM public.cotizaciones q
        WHERE q.id = OLD.cotizacion_id
          AND q.estado <> 'anulada'
     ) THEN
    RAISE EXCEPTION 'PEDIDO_YA_VINCULADO: este pedido ya tiene una atención activa';
  END IF;

  IF NEW.appointment_id IS NOT NULL AND NEW.appointment_id IS DISTINCT FROM OLD.appointment_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.appointments a
       WHERE a.id = NEW.appointment_id
         AND a.organization_id = NEW.organization_id
    ) THEN
      RAISE EXCEPTION 'REFERENCIA_OTRO_SALON: la cita no pertenece a este estudio';
    END IF;
    v_nuevo_vinculo := true;
  END IF;

  IF NEW.cotizacion_id IS NOT NULL AND NEW.cotizacion_id IS DISTINCT FROM OLD.cotizacion_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.cotizaciones q
       WHERE q.id = NEW.cotizacion_id
         AND COALESCE(q.organization_id, q.user_id) = NEW.organization_id
    ) THEN
      RAISE EXCEPTION 'REFERENCIA_OTRO_SALON: la cotización no pertenece a este estudio';
    END IF;
    v_nuevo_vinculo := true;
  END IF;

  IF v_nuevo_vinculo THEN
    IF NOT (
      NEW.order_type = 'service_inquiry'
      OR NEW.items_json @> '[{"kind": "service"}]'::jsonb
    ) THEN
      RAISE EXCEPTION 'PEDIDO_SIN_SERVICIO: el pedido no trae servicios para agendar o atender';
    END IF;
    IF NEW.status = 'cancelled' THEN
      RAISE EXCEPTION 'PEDIDO_CANCELADO: un pedido cancelado no se agenda ni se atiende';
    END IF;
    NEW.vinculado_at := COALESCE(OLD.vinculado_at, now());
    NEW.vinculado_por := COALESCE(OLD.vinculado_por, (SELECT auth.uid()));
  ELSIF OLD.vinculado_at IS NOT NULL AND NEW.vinculado_at IS DISTINCT FROM OLD.vinculado_at THEN
    RAISE EXCEPTION 'PEDIDO_VINCULO_INMUTABLE: la fecha del vínculo no se modifica';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.public_orders_vinculos_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS public_orders_vinculos_guard ON public.public_orders;
CREATE TRIGGER public_orders_vinculos_guard
  BEFORE UPDATE ON public.public_orders
  FOR EACH ROW EXECUTE FUNCTION public.public_orders_vinculos_guard();

-- 1.1 Vincular desde la app. Cualquier miembro activo del estudio (la persona
-- que agenda o atiende); la guardia valida organización y servicios. Repetir
-- el mismo vínculo no hace nada nuevo.
CREATE OR REPLACE FUNCTION public.vincular_pedido_vitrina(
  p_order_id uuid,
  p_appointment_id uuid DEFAULT NULL,
  p_cotizacion_id uuid DEFAULT NULL
)
RETURNS TABLE (
  pedido_id uuid,
  cita_id uuid,
  cotizacion_vinculada_id uuid,
  vinculado_en timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_pedido public.public_orders%ROWTYPE;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'NO_AUTENTICADO: inicia sesión para vincular el pedido';
  END IF;
  IF (p_appointment_id IS NULL) = (p_cotizacion_id IS NULL) THEN
    RAISE EXCEPTION 'VINCULO_INVALIDO: indica una cita o una cotización';
  END IF;

  SELECT * INTO v_pedido
    FROM public.public_orders o
   WHERE o.id = p_order_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PEDIDO_NO_ENCONTRADO: el pedido no existe en tu estudio';
  END IF;
  IF NOT public.has_org_role(v_pedido.organization_id, ARRAY['owner', 'manager', 'specialist']) THEN
    RAISE EXCEPTION 'PEDIDO_NO_ENCONTRADO: el pedido no existe en tu estudio';
  END IF;

  -- Un especialista solo vincula las atenciones que él mismo abrió.
  IF p_cotizacion_id IS NOT NULL
     AND NOT public.has_org_role(v_pedido.organization_id, ARRAY['owner', 'manager'])
     AND NOT EXISTS (
       SELECT 1 FROM public.cotizaciones q
        WHERE q.id = p_cotizacion_id
          AND q.user_id = (SELECT auth.uid())
     ) THEN
    RAISE EXCEPTION 'COTIZACION_NO_ENCONTRADA: la atención no existe en tu estudio';
  END IF;

  IF p_appointment_id IS NOT NULL AND v_pedido.appointment_id IS DISTINCT FROM p_appointment_id THEN
    UPDATE public.public_orders o
       SET appointment_id = p_appointment_id
     WHERE o.id = p_order_id;
  ELSIF p_cotizacion_id IS NOT NULL AND v_pedido.cotizacion_id IS DISTINCT FROM p_cotizacion_id THEN
    UPDATE public.public_orders o
       SET cotizacion_id = p_cotizacion_id
     WHERE o.id = p_order_id;
  END IF;

  RETURN QUERY
    SELECT o.id, o.appointment_id, o.cotizacion_id, o.vinculado_at
      FROM public.public_orders o
     WHERE o.id = p_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.vincular_pedido_vitrina(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vincular_pedido_vitrina(uuid, uuid, uuid) TO authenticated, service_role;

-- 1.2 Si la atención nace de una cita agendada desde la vitrina (la agenda
-- abre Atención con `appointmentId`), la cotización queda vinculada al mismo
-- pedido. Sin pedido con esa cita, o si ya tiene una atención activa, no hace
-- nada.
CREATE OR REPLACE FUNCTION public.vincular_atencion_cita_vitrina(
  p_appointment_id uuid,
  p_cotizacion_id uuid
)
RETURNS TABLE (
  pedido_id uuid,
  cita_id uuid,
  cotizacion_vinculada_id uuid,
  vinculado_en timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'NO_AUTENTICADO: inicia sesión para vincular el pedido';
  END IF;
  IF p_appointment_id IS NULL OR p_cotizacion_id IS NULL THEN
    RAISE EXCEPTION 'VINCULO_INVALIDO: indica la cita y la cotización';
  END IF;

  SELECT o.id INTO v_order_id
    FROM public.public_orders o
   WHERE o.appointment_id = p_appointment_id
     AND o.status <> 'cancelled'
     AND (
       o.cotizacion_id IS NULL
       OR EXISTS (
         SELECT 1 FROM public.cotizaciones q
          WHERE q.id = o.cotizacion_id
            AND q.estado = 'anulada'
       )
     )
     AND public.has_org_role(o.organization_id, ARRAY['owner', 'manager', 'specialist']);

  IF v_order_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT * FROM public.vincular_pedido_vitrina(v_order_id, NULL, p_cotizacion_id);
END;
$$;

REVOKE ALL ON FUNCTION public.vincular_atencion_cita_vitrina(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vincular_atencion_cita_vitrina(uuid, uuid) TO authenticated, service_role;


-- ── 2. DURACIÓN REAL DE LA ATENCIÓN (#26) ──────────────────────────────────
-- Minutos reales del servicio, opcional. Una vez registrada no cambia.

ALTER TABLE public.cotizaciones
  ADD COLUMN IF NOT EXISTS duracion_real_min integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'cotizaciones_duracion_real_check'
      AND conrelid = 'public.cotizaciones'::regclass
  ) THEN
    ALTER TABLE public.cotizaciones
      ADD CONSTRAINT cotizaciones_duracion_real_check
      CHECK (duracion_real_min IS NULL OR duracion_real_min BETWEEN 1 AND 1440);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.cotizaciones_duracion_real_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.duracion_real_min IS NOT NULL
     AND NEW.duracion_real_min IS DISTINCT FROM OLD.duracion_real_min THEN
    RAISE EXCEPTION 'MEDICION_INMUTABLE: la duración real ya registrada no se modifica';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.cotizaciones_duracion_real_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS cotizaciones_duracion_real_guard ON public.cotizaciones;
CREATE TRIGGER cotizaciones_duracion_real_guard
  BEFORE UPDATE OF duracion_real_min ON public.cotizaciones
  FOR EACH ROW EXECUTE FUNCTION public.cotizaciones_duracion_real_guard();


-- ── 3. CONSUMO REAL DE INSUMOS POR ATENCIÓN (#26) ──────────────────────────
-- Movimiento de inventario append-only: cada fila guarda el insumo, la
-- cantidad en su unidad y el costo unitario del momento (snapshot), para que
-- un cambio futuro de precio de compra no reescriba el pasado.

CREATE TABLE IF NOT EXISTS public.cotizacion_consumos_insumos (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cotizacion_id uuid NOT NULL REFERENCES public.cotizaciones(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES public.productos_salon(id) ON DELETE RESTRICT,
  producto_nombre text NOT NULL CHECK (char_length(btrim(producto_nombre)) BETWEEN 1 AND 120),
  cantidad numeric(10, 2) NOT NULL CHECK (cantidad > 0 AND cantidad <= 100000),
  unidad text NOT NULL CHECK (unidad IN ('g', 'ml', 'unidad')),
  costo_unitario_snapshot numeric(12, 4) NOT NULL CHECK (costo_unitario_snapshot >= 0),
  costo_total_cop integer NOT NULL CHECK (costo_total_cop >= 0),
  registrado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cotizacion_consumos_insumos_organization_id
  ON public.cotizacion_consumos_insumos (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cotizacion_consumos_insumos_cotizacion
  ON public.cotizacion_consumos_insumos (cotizacion_id);
CREATE INDEX IF NOT EXISTS idx_cotizacion_consumos_insumos_producto
  ON public.cotizacion_consumos_insumos (producto_id);

CREATE OR REPLACE FUNCTION public.cotizacion_consumos_insumos_inmutables()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'CONSUMO_INMUTABLE: el consumo registrado es append-only; corrige con un registro nuevo';
END;
$$;

REVOKE ALL ON FUNCTION public.cotizacion_consumos_insumos_inmutables() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS cotizacion_consumos_insumos_inmutables ON public.cotizacion_consumos_insumos;
CREATE TRIGGER cotizacion_consumos_insumos_inmutables
  BEFORE UPDATE OR DELETE ON public.cotizacion_consumos_insumos
  FOR EACH ROW EXECUTE FUNCTION public.cotizacion_consumos_insumos_inmutables();

-- RLS: los costos solo los leen `owner` y `manager` (igual que
-- `productos_salon`). No hay política de INSERT: el consumo entra solo por
-- `registrar_medicion_atencion()`, que calcula el costo en el servidor.
ALTER TABLE public.cotizacion_consumos_insumos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cotizacion_consumos_insumos_select_admin ON public.cotizacion_consumos_insumos;
CREATE POLICY cotizacion_consumos_insumos_select_admin ON public.cotizacion_consumos_insumos
  FOR SELECT TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['owner', 'manager']));

-- Escritura cubierta de forma explícita: nadie inserta directo, ni siquiera
-- `owner` (así nadie fija costos a mano); UPDATE y DELETE los bloquea el
-- trigger append-only.
DROP POLICY IF EXISTS cotizacion_consumos_insumos_insert_rpc ON public.cotizacion_consumos_insumos;
CREATE POLICY cotizacion_consumos_insumos_insert_rpc ON public.cotizacion_consumos_insumos
  FOR INSERT TO authenticated
  WITH CHECK (false);


-- ── 4. RPC DE MEDICIÓN ─────────────────────────────────────────────────────

-- 4.1 Registra la duración real y el consumo de una atención. Cualquier
-- miembro del estudio; un especialista solo sobre las cotizaciones que creó.
-- El costo unitario sale de `productos_salon` en el servidor (nunca del
-- navegador) y queda como snapshot. Una atención registra su consumo una vez.
CREATE OR REPLACE FUNCTION public.registrar_medicion_atencion(
  p_cotizacion_id uuid,
  p_duracion_real_min integer DEFAULT NULL,
  p_consumos jsonb DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  cotizacion uuid,
  insumos_registrados integer,
  costo_insumos_cop bigint,
  duracion_registrada integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_consumos jsonb := COALESCE(p_consumos, '[]'::jsonb);
  v_cot record;
  v_prod record;
  v_item jsonb;
  v_producto_id uuid;
  v_texto_cantidad text;
  v_cantidad numeric;
  v_unitario numeric;
  v_total integer;
  v_registrados integer := 0;
  v_suma bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NO_AUTENTICADO: inicia sesión para registrar la medición';
  END IF;
  IF jsonb_typeof(v_consumos) <> 'array' THEN
    RAISE EXCEPTION 'MEDICION_INVALIDA: el consumo debe ser una lista de insumos';
  END IF;
  IF jsonb_array_length(v_consumos) > 40 THEN
    RAISE EXCEPTION 'MEDICION_INVALIDA: envía hasta 40 insumos';
  END IF;
  IF p_duracion_real_min IS NOT NULL AND (p_duracion_real_min < 1 OR p_duracion_real_min > 1440) THEN
    RAISE EXCEPTION 'MEDICION_INVALIDA: la duración real va de 1 a 1.440 minutos';
  END IF;
  IF jsonb_array_length(v_consumos) = 0 AND p_duracion_real_min IS NULL THEN
    RAISE EXCEPTION 'MEDICION_VACIA: no hay insumos ni duración para registrar';
  END IF;

  SELECT q.id,
         COALESCE(q.organization_id, q.user_id) AS org,
         q.user_id,
         q.estado,
         q.duracion_real_min
    INTO v_cot
    FROM public.cotizaciones q
   WHERE q.id = p_cotizacion_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'COTIZACION_NO_ENCONTRADA: la atención no existe en tu estudio';
  END IF;
  IF NOT public.has_org_role(v_cot.org, ARRAY['owner', 'manager', 'specialist']) THEN
    RAISE EXCEPTION 'COTIZACION_NO_ENCONTRADA: la atención no existe en tu estudio';
  END IF;
  IF NOT public.has_org_role(v_cot.org, ARRAY['owner', 'manager'])
     AND v_cot.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'COTIZACION_NO_ENCONTRADA: la atención no existe en tu estudio';
  END IF;
  IF v_cot.estado = 'anulada' THEN
    RAISE EXCEPTION 'COTIZACION_ANULADA: una atención anulada no registra consumo';
  END IF;

  IF jsonb_array_length(v_consumos) > 0 AND EXISTS (
    SELECT 1 FROM public.cotizacion_consumos_insumos c WHERE c.cotizacion_id = v_cot.id
  ) THEN
    RAISE EXCEPTION 'MEDICION_YA_REGISTRADA: el consumo de esta atención ya se registró';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_consumos)
  LOOP
    IF coalesce(v_item->>'producto_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'MEDICION_INVALIDA: insumo inválido';
    END IF;
    v_texto_cantidad := btrim(coalesce(v_item->>'cantidad', ''));
    IF v_texto_cantidad !~ '^[0-9]+(\.[0-9]+)?$' THEN
      RAISE EXCEPTION 'MEDICION_INVALIDA: cantidad inválida';
    END IF;
    v_producto_id := (v_item->>'producto_id')::uuid;
    v_cantidad := round(v_texto_cantidad::numeric, 2);
    IF v_cantidad <= 0 OR v_cantidad > 100000 THEN
      RAISE EXCEPTION 'MEDICION_INVALIDA: la cantidad debe ser mayor que 0';
    END IF;

    SELECT p.id, p.nombre, p.unidad, p.presentacion_cantidad, p.precio_compra
      INTO v_prod
      FROM public.productos_salon p
     WHERE p.id = v_producto_id
       AND COALESCE(p.organization_id, p.user_id) = v_cot.org;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'INSUMO_NO_ENCONTRADO: el insumo no pertenece a tu estudio';
    END IF;

    v_unitario := round(v_prod.precio_compra::numeric / v_prod.presentacion_cantidad, 4);
    v_total := round(v_cantidad * v_unitario)::integer;

    INSERT INTO public.cotizacion_consumos_insumos (
      organization_id,
      cotizacion_id,
      producto_id,
      producto_nombre,
      cantidad,
      unidad,
      costo_unitario_snapshot,
      costo_total_cop,
      registrado_por
    )
    VALUES (
      v_cot.org,
      v_cot.id,
      v_prod.id,
      left(btrim(v_prod.nombre), 120),
      v_cantidad,
      v_prod.unidad,
      v_unitario,
      v_total,
      v_uid
    );

    v_registrados := v_registrados + 1;
    v_suma := v_suma + v_total;
  END LOOP;

  IF p_duracion_real_min IS NOT NULL THEN
    IF v_cot.duracion_real_min IS NOT NULL AND v_cot.duracion_real_min <> p_duracion_real_min THEN
      RAISE EXCEPTION 'MEDICION_YA_REGISTRADA: la duración real de esta atención ya se registró';
    END IF;
    UPDATE public.cotizaciones q
       SET duracion_real_min = p_duracion_real_min
     WHERE q.id = v_cot.id
       AND q.duracion_real_min IS NULL;
  END IF;

  -- El costo solo vuelve a `owner`/`manager`: un especialista no ve costos.
  RETURN QUERY
    SELECT v_cot.id,
           v_registrados,
           CASE
             WHEN public.has_org_role(v_cot.org, ARRAY['owner', 'manager']) THEN v_suma
             ELSE NULL::bigint
           END,
           COALESCE(p_duracion_real_min, v_cot.duracion_real_min);
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_medicion_atencion(uuid, integer, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_medicion_atencion(uuid, integer, jsonb) TO authenticated, service_role;

-- 4.2 Catálogo de insumos activos SIN precios de compra, para que un
-- especialista mida su consumo sin ver costos (Ola C2: los costos son solo
-- de `owner`/`manager`).
CREATE OR REPLACE FUNCTION public.insumos_operativos_silla(p_org_id uuid)
RETURNS TABLE (
  id uuid,
  nombre text,
  marca text,
  tipo text,
  unidad text,
  presentacion_cantidad numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_org_role(p_org_id, ARRAY['owner', 'manager', 'specialist']) THEN
    RAISE EXCEPTION 'FORBIDDEN_ORG: no perteneces a esta organización';
  END IF;

  RETURN QUERY
  SELECT p.id, p.nombre, p.marca, p.tipo, p.unidad, p.presentacion_cantidad
    FROM public.productos_salon p
   WHERE COALESCE(p.organization_id, p.user_id) = p_org_id
     AND p.activo = true
   ORDER BY p.nombre ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.insumos_operativos_silla(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.insumos_operativos_silla(uuid) TO authenticated, service_role;


-- ── 5. PRIVILEGIOS EXPLÍCITOS Y RECARGA DE ESQUEMA ─────────────────────────

REVOKE ALL ON TABLE public.cotizacion_consumos_insumos FROM anon;
REVOKE ALL ON TABLE public.cotizacion_consumos_insumos FROM authenticated;
GRANT SELECT ON TABLE public.cotizacion_consumos_insumos TO authenticated;
GRANT ALL ON TABLE public.cotizacion_consumos_insumos TO service_role;

NOTIFY pgrst, 'reload schema';


-- ── 6. CONSULTAS DE VERIFICACIÓN (solo lectura) ─────────────────────────────
-- Ejecutar por separado después de aplicar. Ninguna escribe.
--
-- 6.1 Columnas nuevas (esperado: 5 filas):
-- SELECT table_name, column_name, data_type
--   FROM information_schema.columns
--  WHERE table_schema = 'public'
--    AND ((table_name = 'public_orders'
--          AND column_name IN ('appointment_id', 'cotizacion_id', 'vinculado_at', 'vinculado_por'))
--      OR (table_name = 'cotizaciones' AND column_name = 'duracion_real_min'))
--  ORDER BY table_name, column_name;
--
-- 6.2 Tabla de consumo con RLS y sus políticas (esperado: rls = true, politicas = 2):
-- SELECT c.relname, c.relrowsecurity AS rls,
--        (SELECT count(*) FROM pg_policies p
--          WHERE p.schemaname = 'public' AND p.tablename = 'cotizacion_consumos_insumos') AS politicas
--   FROM pg_class c
--  WHERE c.oid = 'public.cotizacion_consumos_insumos'::regclass;
--
-- 6.3 Índices parciales únicos de vínculos (esperado: 2 filas):
-- SELECT indexname, indexdef FROM pg_indexes
--  WHERE schemaname = 'public'
--    AND indexname IN ('uq_public_orders_appointment', 'uq_public_orders_cotizacion');
--
-- 6.4 Triggers nuevos (esperado: 3 filas):
-- SELECT event_object_table AS tabla, trigger_name
--   FROM information_schema.triggers
--  WHERE trigger_schema = 'public'
--    AND trigger_name IN (
--      'public_orders_vinculos_guard',
--      'cotizaciones_duracion_real_guard',
--      'cotizacion_consumos_insumos_inmutables'
--    )
--  GROUP BY event_object_table, trigger_name
--  ORDER BY 1, 2;
--
-- 6.5 Funciones nuevas: EXECUTE para authenticated y nunca para anon
--     (esperado: 4 filas con authenticated = true y anon = false):
-- SELECT p.proname,
--        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated,
--        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon
--   FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
--  WHERE p.proname IN (
--    'vincular_pedido_vitrina',
--    'vincular_atencion_cita_vitrina',
--    'registrar_medicion_atencion',
--    'insumos_operativos_silla'
--  );
--
-- 6.6 Ningún pedido vinculado a una cita o cotización de otro estudio (esperado: 0):
-- SELECT count(*) AS cruzados
--   FROM public.public_orders o
--   LEFT JOIN public.appointments a ON a.id = o.appointment_id
--   LEFT JOIN public.cotizaciones q ON q.id = o.cotizacion_id
--  WHERE (o.appointment_id IS NOT NULL AND a.organization_id IS DISTINCT FROM o.organization_id)
--     OR (o.cotizacion_id IS NOT NULL AND COALESCE(q.organization_id, q.user_id) IS DISTINCT FROM o.organization_id);
--
-- 6.7 Solicitudes de servicio convertidas por estudio (debe arrancar en 0):
-- SELECT o.organization_id,
--        count(*) FILTER (WHERE o.appointment_id IS NOT NULL) AS agendadas,
--        count(*) FILTER (WHERE o.cotizacion_id IS NOT NULL) AS en_atencion
--   FROM public.public_orders o
--  WHERE o.vinculado_at IS NOT NULL
--  GROUP BY o.organization_id;
--
-- 6.8 Consumo registrado que no cuadra con su snapshot (esperado: 0):
-- SELECT count(*) AS descuadres
--   FROM public.cotizacion_consumos_insumos c
--  WHERE c.costo_total_cop <> round(c.cantidad * c.costo_unitario_snapshot);
--
-- 6.9 Duración estimada vs. real de atenciones cobradas y medidas:
-- SELECT count(*) AS atenciones_medidas,
--        round(avg(s.duracion_minutos)) AS promedio_estimado_min,
--        round(avg(q.duracion_real_min)) AS promedio_real_min
--   FROM public.cotizaciones q
--   JOIN public.servicios_salon s ON s.id = q.servicio_id
--  WHERE q.estado = 'cobrada' AND q.duracion_real_min IS NOT NULL AND s.duracion_minutos IS NOT NULL;
--
-- Importador CSV de servicios e insumos (#02 fase 2): no cambia el esquema.
-- Usa las tablas y la RLS existentes y marca cada fila con
-- perfil_extendido->>'origen' = 'importacion_csv'.
--
-- 6.10 Servicios e insumos importados por estudio:
-- SELECT 'servicios' AS catalogo, COALESCE(s.organization_id, s.user_id) AS estudio, count(*) AS importados
--   FROM public.servicios_salon s
--  WHERE s.perfil_extendido->>'origen' = 'importacion_csv'
--  GROUP BY 2
-- UNION ALL
-- SELECT 'insumos', COALESCE(p.organization_id, p.user_id), count(*)
--   FROM public.productos_salon p
--  WHERE p.perfil_extendido->>'origen' = 'importacion_csv'
--  GROUP BY 2;
--
-- 6.11 Servicios importados activos sin tarifa vigente (esperado: 0; si aparece
--      alguno, se tarifa a mano en Servicios y tarifas):
-- SELECT s.id, s.nombre
--   FROM public.servicios_salon s
--  WHERE s.perfil_extendido->>'origen' = 'importacion_csv'
--    AND s.activo
--    AND NOT EXISTS (
--      SELECT 1 FROM public.plantillas_precio p
--       WHERE p.servicio_id = s.id AND p.vigente_hasta IS NULL
--    );
--
-- 6.12 Nombres activos repetidos en un estudio con algún servicio importado (esperado: 0):
-- SELECT COALESCE(s.organization_id, s.user_id) AS estudio,
--        lower(btrim(s.nombre)) AS nombre,
--        count(*) AS activos
--   FROM public.servicios_salon s
--  WHERE s.activo
--  GROUP BY 1, 2
-- HAVING count(*) > 1
--    AND bool_or(s.perfil_extendido->>'origen' = 'importacion_csv');
