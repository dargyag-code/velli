// ══════════════════════════════════════════════════════════════════════════
// Puente de solicitudes de la vitrina (#16)
//
// Un pedido de la vitrina con servicios (`service_inquiry` o carrito mixto)
// se convierte en una cita (Agenda) o en una atención (Atención, `/`). El
// vínculo queda en `public_orders.appointment_id` / `cotizacion_id` y lo
// guarda la RPC `vincular_pedido_vitrina`.
//
// Cero doble conteo:
//   · Los servicios de un pedido nunca suman como ingreso de tienda
//     (`lib/reportes/tienda.ts`): se cuentan una sola vez, cuando la atención
//     vinculada se cobra.
//   · La tarjeta del pedido muestra en qué va la solicitud (Agendado, En
//     atención, Cobrado en atención) y deja de ofrecer «Agendar cita» y
//     «Abrir en atención» mientras haya una cita o una atención activa.
//     Solo vuelve a ofrecerlas si la cita se canceló o la atención se anuló,
//     igual que la guardia `public_orders_vinculos_guard` en la base.
// ══════════════════════════════════════════════════════════════════════════

import { formatearFechaBogotaYmd, formatearHoraBogotaHm } from '@/lib/agenda/disponibilidad';
import type { PublicOrder, ValidatedOrderItem } from './tipos';

const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATRON_CODIGO_PEDIDO = /^[A-Z0-9][A-Z0-9-]{2,23}$/i;

export function esUuidPuente(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_UUID.test(valor.trim());
}

// ── Servicios del pedido ───────────────────────────────────────────────────

export function serviciosDelPedido(
  pedido: Pick<PublicOrder, 'items'>
): ValidatedOrderItem[] {
  return pedido.items.filter((item) => item.kind === 'service');
}

/** Pedidos que se pueden agendar o atender: solicitudes de servicio y carritos con servicios. */
export function pedidoTieneServicios(pedido: Pick<PublicOrder, 'orderType' | 'items'>): boolean {
  return pedido.orderType === 'service_inquiry' || pedido.items.some((i) => i.kind === 'service');
}

// ── Estado del puente ──────────────────────────────────────────────────────

/** Estados de cita que ya no retienen la solicitud: se puede agendar de nuevo. */
const CITA_INACTIVA: ReadonlySet<string> = new Set(['cancelled', 'no_show']);

export interface VinculoCitaPedido {
  id: string;
  status: string;
  startsAt?: string | null;
  specialistId?: string | null;
  serviceId?: string | null;
  clientaId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
}

export interface VinculoCotizacionPedido {
  id: string;
  estado: string;
}

export type EstadoPuentePedido =
  | 'sin_servicios'
  | 'cancelado'
  | 'pendiente'
  | 'agendado'
  | 'cita_atendida'
  | 'cita_cancelada'
  | 'en_atencion'
  | 'atencion_anulada'
  | 'cobrado_en_atencion';

export type TonoPuentePedido = 'neutro' | 'ok' | 'alerta';

export interface PuentePedido {
  estado: EstadoPuentePedido;
  /** Texto del indicador en la tarjeta; `null` si no hay nada que mostrar. */
  etiqueta: string | null;
  tono: TonoPuentePedido;
  /** «Agendar cita»: no hay cita activa ni atención activa. */
  puedeAgendar: boolean;
  /** «Abrir en atención»: no hay atención activa (con cita activa, se abre desde ella). */
  puedeAbrirAtencion: boolean;
  /** La atención sale de la cita vinculada (queda unida a la cita y al pedido). */
  atencionDesdeCita: boolean;
}

const ETIQUETAS_PUENTE: Record<EstadoPuentePedido, { etiqueta: string | null; tono: TonoPuentePedido }> = {
  sin_servicios: { etiqueta: null, tono: 'neutro' },
  cancelado: { etiqueta: null, tono: 'neutro' },
  pendiente: { etiqueta: 'Por agendar', tono: 'alerta' },
  agendado: { etiqueta: 'Agendado', tono: 'neutro' },
  cita_atendida: { etiqueta: 'Cita atendida', tono: 'ok' },
  cita_cancelada: { etiqueta: 'Cita cancelada', tono: 'alerta' },
  en_atencion: { etiqueta: 'En atención · por cobrar', tono: 'neutro' },
  atencion_anulada: { etiqueta: 'Atención anulada', tono: 'alerta' },
  cobrado_en_atencion: { etiqueta: 'Cobrado en atención', tono: 'ok' },
};

/**
 * En qué va una solicitud de la vitrina según sus vínculos. Si el pedido
 * tiene una cita o una cotización vinculada pero aún no se leyó su estado,
 * se asume activa: es más seguro no ofrecer una acción que duplicarla.
 */
export function resolverPuentePedido(
  pedido: Pick<PublicOrder, 'orderType' | 'items' | 'status'> & {
    appointmentId?: string | null;
    cotizacionId?: string | null;
  },
  vinculos: { cita?: VinculoCitaPedido | null; cotizacion?: VinculoCotizacionPedido | null } = {}
): PuentePedido {
  const armar = (
    estado: EstadoPuentePedido,
    acciones: Partial<Pick<PuentePedido, 'puedeAgendar' | 'puedeAbrirAtencion' | 'atencionDesdeCita'>> = {}
  ): PuentePedido => ({
    estado,
    ...ETIQUETAS_PUENTE[estado],
    puedeAgendar: acciones.puedeAgendar ?? false,
    puedeAbrirAtencion: acciones.puedeAbrirAtencion ?? false,
    atencionDesdeCita: acciones.atencionDesdeCita ?? false,
  });

  if (!pedidoTieneServicios(pedido)) return armar('sin_servicios');
  if (pedido.status === 'cancelled') return armar('cancelado');

  const tieneCita = esUuidPuente(pedido.appointmentId);
  const tieneCotizacion = esUuidPuente(pedido.cotizacionId);
  const estadoCotizacion = tieneCotizacion ? vinculos.cotizacion?.estado ?? 'enviada' : null;
  const estadoCita = tieneCita ? vinculos.cita?.status ?? 'confirmed' : null;

  if (estadoCotizacion === 'cobrada') return armar('cobrado_en_atencion');
  if (estadoCotizacion !== null && estadoCotizacion !== 'anulada') return armar('en_atencion');

  if (estadoCita === 'completed') return armar('cita_atendida');
  if (estadoCita !== null && !CITA_INACTIVA.has(estadoCita)) {
    return armar('agendado', { puedeAbrirAtencion: true, atencionDesdeCita: true });
  }

  const reabrir = { puedeAgendar: true, puedeAbrirAtencion: true };
  if (estadoCita !== null) return armar('cita_cancelada', reabrir);
  if (estadoCotizacion === 'anulada') return armar('atencion_anulada', reabrir);
  return armar('pendiente', reabrir);
}

/** Fecha de la cita en hora de Bogotá: "12/12 · 15:30". */
export function textoFechaCitaPedido(startsAt: string | null | undefined): string | null {
  if (!startsAt || Number.isNaN(new Date(startsAt).getTime())) return null;
  const [, mes, dia] = formatearFechaBogotaYmd(startsAt).split('-');
  return `${dia}/${mes} · ${formatearHoraBogotaHm(startsAt)}`;
}

/** Explicación corta bajo el indicador de la tarjeta del pedido. */
export function descripcionPuentePedido(
  estado: EstadoPuentePedido,
  fechaCita?: string | null
): string | null {
  switch (estado) {
    case 'pendiente':
      return 'Agenda la cita o ábrela en Atención: el servicio se cobra una sola vez.';
    case 'agendado':
      return fechaCita
        ? `Cita el ${fechaCita}. Ábrela en Atención cuando llegue el cliente.`
        : 'Ábrela en Atención cuando llegue el cliente.';
    case 'cita_atendida':
      return 'La cita ya se completó.';
    case 'cita_cancelada':
      return 'La cita se canceló o el cliente no llegó: puedes agendar de nuevo.';
    case 'en_atencion':
      return 'La atención está en Por cobrar.';
    case 'atencion_anulada':
      return 'La atención se anuló: puedes agendar o atender de nuevo.';
    case 'cobrado_en_atencion':
      return 'Se cobró en Atención y se cuenta una sola vez en Reportes.';
    default:
      return null;
  }
}

export interface ResumenPuenteVitrina {
  /** Pedidos con servicios que siguen abiertos (no cancelados). */
  solicitudes: number;
  porAgendar: number;
  agendadas: number;
  enAtencion: number;
  cobradas: number;
}

/** Conteo de solicitudes de servicio por estado del puente, para el encabezado de pedidos. */
export function resumirPuenteVitrina(estados: readonly EstadoPuentePedido[]): ResumenPuenteVitrina {
  const resumen: ResumenPuenteVitrina = {
    solicitudes: 0,
    porAgendar: 0,
    agendadas: 0,
    enAtencion: 0,
    cobradas: 0,
  };
  for (const estado of estados) {
    if (estado === 'sin_servicios' || estado === 'cancelado') continue;
    resumen.solicitudes += 1;
    if (estado === 'pendiente' || estado === 'cita_cancelada' || estado === 'atencion_anulada') {
      resumen.porAgendar += 1;
    } else if (estado === 'agendado' || estado === 'cita_atendida') {
      resumen.agendadas += 1;
    } else if (estado === 'en_atencion') {
      resumen.enAtencion += 1;
    } else if (estado === 'cobrado_en_atencion') {
      resumen.cobradas += 1;
    }
  }
  return resumen;
}

// ── URLs prellenadas ───────────────────────────────────────────────────────

function parametrosBasePedido(
  pedido: Pick<PublicOrder, 'id' | 'orderCode' | 'customerName' | 'customerPhone' | 'items'>
): URLSearchParams {
  const qs = new URLSearchParams();
  qs.set('pedidoId', pedido.id);
  if (PATRON_CODIGO_PEDIDO.test(pedido.orderCode.trim())) qs.set('orderCode', pedido.orderCode.trim());
  qs.set('customerName', pedido.customerName.trim());
  qs.set('customerPhone', pedido.customerPhone.trim());
  const servicio = serviciosDelPedido(pedido).find((item) => esUuidPuente(item.itemId));
  if (servicio) qs.set('servicioId', servicio.itemId.trim());
  return qs;
}

/** `/agenda` con el modal de nueva cita listo: cliente, WhatsApp y primer servicio del pedido. */
export function construirUrlAgendarPedido(
  pedido: Pick<PublicOrder, 'id' | 'orderCode' | 'customerName' | 'customerPhone' | 'items'>
): string {
  return `/agenda?${parametrosBasePedido(pedido).toString()}`;
}

/**
 * `/` (Atención) con cliente y servicio del pedido. Si el pedido ya tiene
 * una cita activa, la atención sale de esa cita (`appointmentId`, mismo
 * especialista) para que al cobrar se complete la cita y no se duplique.
 */
export function construirUrlAtencionPedido(
  pedido: Pick<PublicOrder, 'id' | 'orderCode' | 'customerName' | 'customerPhone' | 'items'>,
  cita?: VinculoCitaPedido | null
): string {
  const qs = parametrosBasePedido(pedido);
  if (cita && esUuidPuente(cita.id)) {
    qs.set('appointmentId', cita.id.trim());
    if (esUuidPuente(cita.specialistId)) qs.set('estilistaId', cita.specialistId.trim());
    if (esUuidPuente(cita.serviceId)) qs.set('servicioId', cita.serviceId.trim());
    if (esUuidPuente(cita.clientaId)) qs.set('clientaId', cita.clientaId.trim());
  }
  return `/?${qs.toString()}`;
}

// ── Lectura de la URL en Agenda y Atención ─────────────────────────────────

export interface PrefillPedidoVitrina {
  pedidoId: string;
  orderCode: string | null;
  customerName: string;
  customerPhone: string;
  servicioId: string | null;
}

/**
 * Datos del pedido que llegan por la URL. Todo se valida: el id del pedido
 * debe ser un UUID (si no, no hay puente), el nombre y el WhatsApp se
 * recortan a lo que aceptan las citas y nunca se confía en ellos para
 * vincular: el vínculo lo valida la base con la organización del pedido.
 */
export function leerPrefillPedidoVitrina(
  busqueda: string | URLSearchParams | null | undefined
): PrefillPedidoVitrina | null {
  if (!busqueda) return null;
  const qs = typeof busqueda === 'string' ? new URLSearchParams(busqueda) : busqueda;
  const pedidoId = qs.get('pedidoId')?.trim() ?? '';
  if (!esUuidPuente(pedidoId)) return null;

  const nombre = (qs.get('customerName') ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
  const telefono = (qs.get('customerPhone') ?? '').replace(/[^\d+\s-]/g, '').trim().slice(0, 24);
  const servicioId = qs.get('servicioId')?.trim() ?? '';
  const orderCode = qs.get('orderCode')?.trim() ?? '';

  return {
    pedidoId: pedidoId.toLowerCase(),
    orderCode: PATRON_CODIGO_PEDIDO.test(orderCode) ? orderCode : null,
    customerName: nombre.length >= 2 ? nombre : '',
    customerPhone: telefono.replace(/\D/g, '').length >= 7 ? telefono : '',
    servicioId: esUuidPuente(servicioId) ? servicioId.toLowerCase() : null,
  };
}

/** Nota de la cita creada desde una solicitud de la vitrina. */
export function notaCitaDesdePedido(prefill: Pick<PrefillPedidoVitrina, 'orderCode'>): string {
  return prefill.orderCode
    ? `Solicitud de la vitrina ${prefill.orderCode}`
    : 'Solicitud de la vitrina';
}

// ── Copy de la vitrina pública (/s/[slug]) ─────────────────────────────────
// «Agendar cita» reserva un horario real; «+ Pedir cotización» suma el
// servicio a la solicitud por WhatsApp, sin reservar horario.

export const COPY_VITRINA_PUBLICA = {
  agendarServicio: 'Agendar cita',
  agregarServicioSolicitud: 'Pedir cotización',
  ayudaServicios:
    '«Agendar cita» reserva tu horario. «Pedir cotización» suma el servicio a tu solicitud por WhatsApp, sin reservar horario.',
} as const;
