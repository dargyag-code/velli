// ══════════════════════════════════════════════════════════════════════════
// Medición de atenciones (#26) · acceso a datos desde el navegador
//
// La RLS manda: `cotizacion_consumos_insumos` solo la leen owner/manager y
// nadie inserta directo; el consumo entra por la RPC
// `registrar_medicion_atencion`, que calcula el costo en la base. Un
// especialista elige insumos con `insumos_operativos_silla`, que no trae
// precios de compra.
// ══════════════════════════════════════════════════════════════════════════

import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type {
  ConsumoRegistrado,
  InsumoMedible,
  ItemConsumoMedido,
  SolicitudMedicionAtencion,
  UnidadInsumo,
} from './consumo';

const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getClient(client?: SupabaseClient): SupabaseClient {
  return client ?? (createClient() as unknown as SupabaseClient);
}

/** Tabla, columna o función del Paso 5 que aún no existe en la base. */
function esEsquemaPendiente(error: { code?: string } | null): boolean {
  return ['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205'].includes(
    error?.code ?? ''
  );
}

function unidadValida(valor: unknown): UnidadInsumo {
  return valor === 'g' || valor === 'ml' ? valor : 'unidad';
}

/** Insumos activos sin precios para un especialista (RPC `insumos_operativos_silla`). */
export async function listarInsumosOperativosSilla(
  organizationId: string,
  client?: SupabaseClient
): Promise<InsumoMedible[]> {
  if (!PATRON_UUID.test(organizationId)) return [];
  const { data, error } = await getClient(client).rpc('insumos_operativos_silla', {
    p_org_id: organizationId,
  });
  if (error) {
    if (esEsquemaPendiente(error)) return [];
    throw error;
  }
  return ((data ?? []) as Array<Record<string, unknown>>)
    .map((fila) => ({
      id: String(fila.id ?? ''),
      nombre: String(fila.nombre ?? '').trim(),
      marca: typeof fila.marca === 'string' ? fila.marca : null,
      tipo: typeof fila.tipo === 'string' ? fila.tipo : null,
      unidad: unidadValida(fila.unidad),
      presentacionCantidad: Number(fila.presentacion_cantidad ?? 0),
      precioCompra: null,
    }))
    .filter((insumo) => PATRON_UUID.test(insumo.id) && insumo.nombre !== '');
}

export type ResultadoMedicion =
  | { ok: true; insumosRegistrados: number; costoInsumosCop: number | null }
  | { ok: false; motivo: 'sin_migracion' | 'error'; mensaje?: string };

/**
 * Guarda el consumo y la duración real de una atención. Nunca lanza: la
 * cotización ya quedó guardada y la medición es complementaria.
 */
export async function registrarMedicionAtencion(
  solicitud: SolicitudMedicionAtencion,
  client?: SupabaseClient
): Promise<ResultadoMedicion> {
  try {
    const { data, error } = await getClient(client).rpc('registrar_medicion_atencion', {
      p_cotizacion_id: solicitud.p_cotizacion_id,
      p_duracion_real_min: solicitud.p_duracion_real_min,
      p_consumos: solicitud.p_consumos,
    });
    if (error) {
      if (esEsquemaPendiente(error)) return { ok: false, motivo: 'sin_migracion' };
      const texto = error.message ?? '';
      const separador = texto.indexOf(': ');
      return {
        ok: false,
        motivo: 'error',
        mensaje: separador > 0 ? texto.slice(separador + 2) : undefined,
      };
    }
    const fila = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
    return {
      ok: true,
      insumosRegistrados: Number(fila?.insumos_registrados ?? 0),
      costoInsumosCop:
        typeof fila?.costo_insumos_cop === 'number' || typeof fila?.costo_insumos_cop === 'string'
          ? Number(fila.costo_insumos_cop)
          : null,
    };
  } catch {
    return { ok: false, motivo: 'error' };
  }
}

/**
 * Consumo ya registrado por atención (solo owner/manager por RLS). Sin la
 * migración del Paso 5 devuelve un mapa vacío.
 */
export async function listarConsumosRegistrados(
  cotizacionIds: readonly string[],
  client?: SupabaseClient
): Promise<Record<string, ConsumoRegistrado>> {
  const ids = [...new Set(cotizacionIds.filter((id) => PATRON_UUID.test(id)))];
  if (ids.length === 0) return {};

  const { data, error } = await getClient(client)
    .from('cotizacion_consumos_insumos')
    .select('cotizacion_id, producto_id, producto_nombre, cantidad, unidad, costo_unitario_snapshot, costo_total_cop')
    .in('cotizacion_id', ids)
    .order('created_at', { ascending: true });
  if (error) {
    if (esEsquemaPendiente(error)) return {};
    throw error;
  }

  const consumos: Record<string, ConsumoRegistrado> = {};
  for (const fila of (data ?? []) as Array<Record<string, unknown>>) {
    const cotizacionId = String(fila.cotizacion_id ?? '');
    if (!PATRON_UUID.test(cotizacionId)) continue;
    const item: ItemConsumoMedido = {
      productoId: String(fila.producto_id ?? ''),
      nombre: String(fila.producto_nombre ?? ''),
      unidad: unidadValida(fila.unidad),
      cantidad: Number(fila.cantidad ?? 0),
      costoUnitario: Number(fila.costo_unitario_snapshot ?? 0),
      costoTotalCop: Math.max(0, Math.round(Number(fila.costo_total_cop ?? 0))),
    };
    const actual = consumos[cotizacionId] ?? { cotizacionId, items: [], costoTotalCop: 0 };
    actual.items.push(item);
    actual.costoTotalCop += item.costoTotalCop ?? 0;
    consumos[cotizacionId] = actual;
  }
  return consumos;
}
