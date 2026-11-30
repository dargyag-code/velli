import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import type { PublicOrderStatus, PublicOrderType } from '@/lib/vitrina/tipos';
import {
  asignarFechasCierrePedidos,
  type EventoCierrePedido,
  type LineaPedidoTienda,
  type PedidoTiendaReporte,
} from './tienda';

// Supabase entrega como máximo 1.000 filas por consulta: se pagina para que
// "Todo" no corte pedidos en silencio.
const TAMANO_PAGINA = 1000;
const MAX_PAGINAS = 10;

function getClient(client?: SupabaseClient): SupabaseClient {
  return client ?? (createBrowserClient() as unknown as SupabaseClient);
}

function esTablaInexistente(error: { code?: string } | null): boolean {
  return Boolean(
    error?.code === '42P01' || error?.code === 'PGRST205' || error?.code === 'PGRST202'
  );
}

function filaAPedidoTienda(r: Record<string, unknown>): PedidoTiendaReporte {
  const lineas = Array.isArray(r.items_json) ? r.items_json : [];
  const items: LineaPedidoTienda[] = lineas
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((it) => ({
      kind: it.kind === 'service' ? 'service' : 'product',
      name: String(it.name ?? ''),
      ...(typeof it.variantLabel === 'string' ? { variantLabel: it.variantLabel } : {}),
      quantity: Math.max(0, Math.round(Number(it.quantity ?? 0)) || 0),
      lineTotalCop: Math.max(0, Math.round(Number(it.lineTotalCop ?? 0)) || 0),
    }));

  return {
    id: String(r.id),
    orderCode: String(r.order_code ?? ''),
    orderType: (r.order_type as PublicOrderType) ?? 'product_cart',
    status: (r.status as PublicOrderStatus) ?? 'sent_to_whatsapp',
    createdAt: String(r.created_at ?? ''),
    items,
  };
}

/** Fechas de cierre (`completed`) de la bitácora append-only de pedidos. */
async function listarCierresPedidos(
  supabase: SupabaseClient,
  organizationId: string
): Promise<EventoCierrePedido[]> {
  const eventos: EventoCierrePedido[] = [];
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina += 1) {
    const desde = pagina * TAMANO_PAGINA;
    const { data, error } = await supabase
      .from('public_order_events')
      .select('order_id, created_at')
      .eq('organization_id', organizationId)
      .eq('event_type', 'completed')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(desde, desde + TAMANO_PAGINA - 1);

    if (error) throw error;
    const filas = (data ?? []) as Array<Record<string, unknown>>;
    for (const fila of filas) {
      eventos.push({ orderId: String(fila.order_id), createdAt: String(fila.created_at ?? '') });
    }
    if (filas.length < TAMANO_PAGINA) break;
  }
  return eventos;
}

/**
 * Pedidos de tienda (`product_cart`) completados de la organización, con la
 * fecha real de cierre. Solo lee columnas de pedido y de producto: nada de
 * datos del cliente final.
 */
export async function listarPedidosTiendaCompletados(
  organizationId: string,
  client?: SupabaseClient
): Promise<PedidoTiendaReporte[]> {
  const supabase = getClient(client);
  const pedidos: PedidoTiendaReporte[] = [];

  for (let pagina = 0; pagina < MAX_PAGINAS; pagina += 1) {
    const desde = pagina * TAMANO_PAGINA;
    const { data, error } = await supabase
      .from('public_orders')
      .select('id, order_code, order_type, status, items_json, created_at')
      .eq('organization_id', organizationId)
      .eq('order_type', 'product_cart')
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(desde, desde + TAMANO_PAGINA - 1);

    if (error) {
      if (esTablaInexistente(error)) return [];
      throw error;
    }
    const filas = (data ?? []) as Array<Record<string, unknown>>;
    pedidos.push(...filas.map(filaAPedidoTienda));
    if (filas.length < TAMANO_PAGINA) break;
  }

  if (pedidos.length === 0) return [];

  // Si la bitácora no se puede leer, cada pedido entra por su fecha de creación.
  const eventos = await listarCierresPedidos(supabase, organizationId).catch((err) => {
    console.warn('[reportes.tienda] sin bitácora de cierres; se usa la fecha del pedido', err);
    return [] as EventoCierrePedido[];
  });
  return asignarFechasCierrePedidos(pedidos, eventos);
}
