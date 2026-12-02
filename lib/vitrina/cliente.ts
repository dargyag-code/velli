import type { SupabaseClient } from '@supabase/supabase-js';
import type { VerticalSalon } from '@/lib/flags/verticales';
import { obtenerContextoOrganizacionActivaCliente } from '@/lib/organizations';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import { generarSlugProducto, sanitizarVariantesProducto } from './motor';
import {
  esUuidPuente,
  type VinculoCitaPedido,
  type VinculoCotizacionPedido,
} from './puente';
import type {
  CatalogProduct,
  CatalogProductVariant,
  PublicOrder,
  PublicOrderStatus,
  PublicOrderType,
  ValidatedOrderItem,
} from './tipos';

export interface OrganizacionPanelResumen {
  id: string;
  organizationId: string;
  slug: string;
  name: string;
  vertical: VerticalSalon;
  /** Especialidades activas del salón (#24); siempre incluye `vertical`. */
  verticalesActivas?: VerticalSalon[];
  featureFlags: Record<string, unknown>;
  city?: string | null;
  whatsappPhone?: string | null;
  role: 'owner' | 'manager' | 'specialist';
}

function getClient(client?: SupabaseClient): SupabaseClient {
  return client ?? (createBrowserClient() as unknown as SupabaseClient);
}

function esTablaInexistente(error: { code?: string } | null): boolean {
  return Boolean(
    error?.code === '42P01' || error?.code === 'PGRST205' || error?.code === 'PGRST202'
  );
}

/** Columna o función nueva que aún no existe (migración del Paso 5 sin aplicar). */
function esEsquemaPendiente(error: { code?: string } | null): boolean {
  return Boolean(
    error?.code === '42703' ||
      error?.code === 'PGRST204' ||
      error?.code === 'PGRST202' ||
      error?.code === '42883'
  );
}

const COLUMNAS_PEDIDO_BASE =
  'id, organization_id, order_code, customer_name, customer_phone, order_type, items_json, total_cop, notes, status, created_at';
/** Con los vínculos del puente de solicitudes (#16). */
const COLUMNAS_PEDIDO = `${COLUMNAS_PEDIDO_BASE}, appointment_id, cotizacion_id, vinculado_at`;

function rowToCatalogProduct(r: Record<string, unknown>): CatalogProduct {
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    name: String(r.name ?? ''),
    slug: String(r.slug ?? ''),
    category: String(r.category ?? 'General'),
    description: typeof r.description === 'string' ? r.description : null,
    priceCop: Math.max(0, Math.round(Number(r.price_cop ?? 0))),
    variants: sanitizarVariantesProducto(r.variants_json),
    imageUrl: typeof r.image_url === 'string' ? r.image_url : null,
    inStock: Boolean(r.in_stock),
    active: Boolean(r.active),
    sortOrder: Number(r.sort_order ?? 0),
    createdAt: typeof r.created_at === 'string' ? r.created_at : undefined,
    updatedAt: typeof r.updated_at === 'string' ? r.updated_at : undefined,
  };
}

function rowToPublicOrder(r: Record<string, unknown>): PublicOrder {
  const rawItems = Array.isArray(r.items_json) ? r.items_json : [];
  const items: ValidatedOrderItem[] = rawItems
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((it) => ({
      kind: it.kind === 'service' ? 'service' : 'product',
      itemId: String(it.itemId ?? ''),
      name: String(it.name ?? ''),
      ...(typeof it.variantId === 'string' ? { variantId: it.variantId } : {}),
      ...(typeof it.variantLabel === 'string' ? { variantLabel: it.variantLabel } : {}),
      quantity: Math.max(1, Math.round(Number(it.quantity ?? 1))),
      unitPriceCop: Math.max(0, Math.round(Number(it.unitPriceCop ?? 0))),
      lineTotalCop: Math.max(0, Math.round(Number(it.lineTotalCop ?? 0))),
    }));

  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    orderCode: String(r.order_code ?? ''),
    customerName: String(r.customer_name ?? ''),
    customerPhone: String(r.customer_phone ?? ''),
    orderType: (r.order_type as PublicOrderType) ?? 'product_cart',
    items,
    totalCop: Math.max(0, Math.round(Number(r.total_cop ?? 0))),
    notes: typeof r.notes === 'string' ? r.notes : null,
    status: (r.status as PublicOrderStatus) ?? 'sent_to_whatsapp',
    createdAt: String(r.created_at ?? ''),
    appointmentId: esUuidPuente(r.appointment_id) ? r.appointment_id : null,
    cotizacionId: esUuidPuente(r.cotizacion_id) ? r.cotizacion_id : null,
    vinculadoAt: typeof r.vinculado_at === 'string' ? r.vinculado_at : null,
  };
}

export async function obtenerOrganizacionActivaPanel(
  client?: SupabaseClient
): Promise<OrganizacionPanelResumen | null> {
  const supabase = getClient(client);
  const ctx = await obtenerContextoOrganizacionActivaCliente(supabase);
  if (!ctx) return null;

  return {
    id: ctx.id,
    organizationId: ctx.organizationId,
    slug: ctx.slug,
    name: ctx.name,
    vertical: ctx.vertical,
    verticalesActivas: ctx.verticalesActivas,
    featureFlags: ctx.featureFlags,
    city: ctx.city,
    whatsappPhone: ctx.whatsappPhone,
    role: ctx.role,
  };
}

export async function actualizarVisibilidadVitrinaOrganizacion(
  organizationId: string,
  visible: boolean,
  fetcher: typeof fetch = fetch
): Promise<boolean> {
  const res = await fetcher('/api/vitrina/visibilidad', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ organizationId, visible }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    visible?: boolean;
    error?: string;
  };
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error ?? 'No se pudo actualizar la visibilidad de tu vitrina');
  }
  return Boolean(payload.visible);
}

export async function listarCatalogProductsOrg(
  organizationId: string,
  client?: SupabaseClient
): Promise<CatalogProduct[]> {
  const supabase = getClient(client);
  const { data, error } = await supabase
    .from('catalog_products')
    .select(
      'id, organization_id, name, slug, category, description, price_cop, variants_json, image_url, in_stock, active, sort_order, created_at, updated_at'
    )
    .eq('organization_id', organizationId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToCatalogProduct(r as Record<string, unknown>));
}

export async function crearCatalogProduct(
  input: {
    organizationId: string;
    name: string;
    category: string;
    description?: string | null;
    priceCop: number;
    variants?: CatalogProductVariant[];
    imageUrl?: string | null;
    inStock?: boolean;
    active?: boolean;
    sortOrder?: number;
  },
  client?: SupabaseClient
): Promise<CatalogProduct> {
  const supabase = getClient(client);
  const slugBase = generarSlugProducto(input.name);
  const sufijo = Math.random().toString(36).slice(2, 6);
  const slug = `${slugBase}-${sufijo}`;

  const { data, error } = await supabase
    .from('catalog_products')
    .insert({
      organization_id: input.organizationId,
      name: input.name.trim(),
      slug,
      category: input.category.trim() || 'Cuidado en casa',
      description: input.description?.trim() || null,
      price_cop: Math.max(0, Math.round(input.priceCop)),
      variants_json: sanitizarVariantesProducto(input.variants ?? []),
      image_url: input.imageUrl?.trim() || null,
      in_stock: input.inStock ?? true,
      active: input.active ?? true,
      sort_order: input.sortOrder ?? 0,
    })
    .select('*')
    .single();

  if (error) throw error;
  return rowToCatalogProduct(data as Record<string, unknown>);
}

export async function actualizarCatalogProduct(
  id: string,
  patch: {
    name?: string;
    category?: string;
    description?: string | null;
    priceCop?: number;
    variants?: CatalogProductVariant[];
    imageUrl?: string | null;
    inStock?: boolean;
    active?: boolean;
    sortOrder?: number;
  },
  client?: SupabaseClient
): Promise<CatalogProduct> {
  const supabase = getClient(client);
  const updateObj: Record<string, unknown> = {};
  if (patch.name !== undefined) updateObj.name = patch.name.trim();
  if (patch.category !== undefined) updateObj.category = patch.category.trim() || 'General';
  if (patch.description !== undefined) updateObj.description = patch.description?.trim() || null;
  if (patch.priceCop !== undefined) updateObj.price_cop = Math.max(0, Math.round(patch.priceCop));
  if (patch.variants !== undefined) {
    updateObj.variants_json = sanitizarVariantesProducto(patch.variants);
  }
  if (patch.imageUrl !== undefined) updateObj.image_url = patch.imageUrl?.trim() || null;
  if (patch.inStock !== undefined) updateObj.in_stock = patch.inStock;
  if (patch.active !== undefined) updateObj.active = patch.active;
  if (patch.sortOrder !== undefined) updateObj.sort_order = patch.sortOrder;

  const { data, error } = await supabase
    .from('catalog_products')
    .update(updateObj)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return rowToCatalogProduct(data as Record<string, unknown>);
}

export async function eliminarCatalogProduct(
  id: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = getClient(client);
  const { error } = await supabase.from('catalog_products').delete().eq('id', id);
  if (error) throw error;
}

export async function listarPublicOrdersOrg(
  organizationId: string,
  client?: SupabaseClient
): Promise<PublicOrder[]> {
  const supabase = getClient(client);
  const consultar = (columnas: string) =>
    supabase
      .from('public_orders')
      .select(columnas)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(100);

  let { data, error } = await consultar(COLUMNAS_PEDIDO);
  if (error && esEsquemaPendiente(error)) {
    ({ data, error } = await consultar(COLUMNAS_PEDIDO_BASE));
  }

  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return ((data ?? []) as unknown[]).map((r) => rowToPublicOrder(r as Record<string, unknown>));
}

export async function actualizarEstadoPublicOrder(
  orderId: string,
  nextStatus: PublicOrderStatus,
  client?: SupabaseClient
): Promise<PublicOrder> {
  const supabase = getClient(client);
  const actualizar = (columnas: string) =>
    supabase
      .from('public_orders')
      .update({ status: nextStatus })
      .eq('id', orderId)
      .select(columnas)
      .single();

  let { data, error } = await actualizar(COLUMNAS_PEDIDO);
  if (error && esEsquemaPendiente(error)) {
    ({ data, error } = await actualizar(COLUMNAS_PEDIDO_BASE));
  }

  if (error) throw error;
  return rowToPublicOrder(data as unknown as Record<string, unknown>);
}

// ── Puente de solicitudes de servicio (#16) ────────────────────────────────

export interface VinculosPedidosVitrina {
  citas: Record<string, VinculoCitaPedido>;
  cotizaciones: Record<string, VinculoCotizacionPedido>;
}

/**
 * Estado de las citas y atenciones vinculadas a los pedidos, para el
 * indicador de cada tarjeta. Lo lee `owner`/`manager` (la RLS de
 * `cotizaciones` no deja leer a especialistas); si algo falla, la tarjeta
 * asume el vínculo activo y no ofrece acciones que lo dupliquen.
 */
export async function listarVinculosPedidos(
  pedidos: readonly Pick<PublicOrder, 'appointmentId' | 'cotizacionId'>[],
  client?: SupabaseClient
): Promise<VinculosPedidosVitrina> {
  const supabase = getClient(client);
  const idsCitas = [...new Set(pedidos.map((p) => p.appointmentId).filter(esUuidPuente))];
  const idsCotizaciones = [
    ...new Set(pedidos.map((p) => p.cotizacionId).filter(esUuidPuente)),
  ];
  const vinculos: VinculosPedidosVitrina = { citas: {}, cotizaciones: {} };

  const [citasRes, cotizacionesRes] = await Promise.all([
    idsCitas.length > 0
      ? supabase
          .from('appointments')
          .select(
            'id, status, starts_at, specialist_id, service_id, clienta_id, customer_name, customer_phone'
          )
          .in('id', idsCitas)
      : Promise.resolve({ data: [], error: null }),
    idsCotizaciones.length > 0
      ? supabase.from('cotizaciones').select('id, estado').in('id', idsCotizaciones)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (!citasRes.error) {
    for (const fila of (citasRes.data ?? []) as Array<Record<string, unknown>>) {
      const id = String(fila.id ?? '');
      if (!esUuidPuente(id)) continue;
      vinculos.citas[id] = {
        id,
        status: String(fila.status ?? 'confirmed'),
        startsAt: typeof fila.starts_at === 'string' ? fila.starts_at : null,
        specialistId: typeof fila.specialist_id === 'string' ? fila.specialist_id : null,
        serviceId: typeof fila.service_id === 'string' ? fila.service_id : null,
        clientaId: typeof fila.clienta_id === 'string' ? fila.clienta_id : null,
        customerName: typeof fila.customer_name === 'string' ? fila.customer_name : null,
        customerPhone: typeof fila.customer_phone === 'string' ? fila.customer_phone : null,
      };
    }
  }
  if (!cotizacionesRes.error) {
    for (const fila of (cotizacionesRes.data ?? []) as Array<Record<string, unknown>>) {
      const id = String(fila.id ?? '');
      if (!esUuidPuente(id)) continue;
      vinculos.cotizaciones[id] = { id, estado: String(fila.estado ?? 'enviada') };
    }
  }
  return vinculos;
}

export type ResultadoVinculoPedido =
  | { ok: true }
  | { ok: false; motivo: 'sin_migracion' | 'invalido' | 'error'; mensaje?: string };

function mensajeErrorVinculo(error: { message?: string } | null): string | undefined {
  const texto = error?.message ?? '';
  const separador = texto.indexOf(': ');
  return separador > 0 ? texto.slice(separador + 2) : undefined;
}

/**
 * Vincula un pedido de la vitrina con la cita o la atención que nació de él
 * (`vincular_pedido_vitrina`). Nunca lanza: la cita o la cotización ya
 * quedaron guardadas y el vínculo es complementario.
 */
export async function vincularPedidoVitrina(
  params: { pedidoId: string; appointmentId?: string | null; cotizacionId?: string | null },
  client?: SupabaseClient
): Promise<ResultadoVinculoPedido> {
  const citaValida = esUuidPuente(params.appointmentId);
  const cotizacionValida = esUuidPuente(params.cotizacionId);
  if (!esUuidPuente(params.pedidoId) || citaValida === cotizacionValida) {
    return { ok: false, motivo: 'invalido' };
  }
  try {
    const { error } = await getClient(client).rpc('vincular_pedido_vitrina', {
      p_order_id: params.pedidoId,
      p_appointment_id: citaValida ? params.appointmentId : null,
      p_cotizacion_id: cotizacionValida ? params.cotizacionId : null,
    });
    if (!error) return { ok: true };
    if (esEsquemaPendiente(error)) return { ok: false, motivo: 'sin_migracion' };
    return { ok: false, motivo: 'error', mensaje: mensajeErrorVinculo(error) };
  } catch {
    return { ok: false, motivo: 'error' };
  }
}

/**
 * Atención abierta desde una cita: si esa cita vino de una solicitud de la
 * vitrina, la cotización queda vinculada al mismo pedido. Sin pedido, no
 * hace nada. Nunca lanza.
 */
export async function vincularAtencionDeCitaVitrina(
  appointmentId: string,
  cotizacionId: string,
  client?: SupabaseClient
): Promise<ResultadoVinculoPedido> {
  if (!esUuidPuente(appointmentId) || !esUuidPuente(cotizacionId)) {
    return { ok: false, motivo: 'invalido' };
  }
  try {
    const { error } = await getClient(client).rpc('vincular_atencion_cita_vitrina', {
      p_appointment_id: appointmentId,
      p_cotizacion_id: cotizacionId,
    });
    if (!error) return { ok: true };
    if (esEsquemaPendiente(error)) return { ok: false, motivo: 'sin_migracion' };
    return { ok: false, motivo: 'error', mensaje: mensajeErrorVinculo(error) };
  } catch {
    return { ok: false, motivo: 'error' };
  }
}
