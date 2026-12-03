// ══════════════════════════════════════════════════════════════════════════
// Ingresos de tienda en /reportes (#08)
//
// Cuenta solo pedidos de la vitrina pública que:
//   · son de tienda (`product_cart`), nunca `service_inquiry`;
//   · quedaron `completed` (ni enviados, ni confirmados, ni cancelados);
//   · cerraron dentro del periodo: fecha del evento `completed` en la
//     bitácora inmutable `public_order_events` o, si no se pudo leer, la
//     creación del pedido.
//
// De cada pedido suma solo las líneas de producto. La vitrina guarda como
// `product_cart` cualquier carrito con al menos un producto, aunque traiga
// servicios; esos servicios se cobran al atenderlos (cotización en Atención),
// así que sumarlos aquí los contaría dos veces. El puente de solicitudes
// (#16, `lib/vitrina/puente.ts`) vincula cada pedido con su cita y su
// atención: el servicio entra a Reportes una sola vez, como cotización
// cobrada, aunque el pedido también quede `completed`.
//
// No toca la nómina: las comisiones salen solo de los servicios cobrados.
// ══════════════════════════════════════════════════════════════════════════

import type { PublicOrderStatus, PublicOrderType } from '@/lib/vitrina/tipos';
import { estaEnPeriodoReportes } from './periodos';

export interface LineaPedidoTienda {
  kind: 'product' | 'service';
  name: string;
  variantLabel?: string;
  quantity: number;
  lineTotalCop: number;
}

export interface PedidoTiendaReporte {
  id: string;
  orderCode: string;
  orderType: PublicOrderType;
  status: PublicOrderStatus;
  createdAt: string;
  /** Fecha del evento `completed` de la bitácora, si se pudo leer. */
  completedAt?: string | null;
  items: LineaPedidoTienda[];
}

export interface EventoCierrePedido {
  orderId: string;
  createdAt: string;
}

/**
 * Asigna a cada pedido la fecha de su evento `completed`. Si la bitácora
 * trajera más de uno, vale el primero.
 */
export function asignarFechasCierrePedidos(
  pedidos: readonly PedidoTiendaReporte[],
  eventos: readonly EventoCierrePedido[]
): PedidoTiendaReporte[] {
  const cierres = new Map<string, { iso: string; ms: number }>();
  for (const evento of eventos) {
    const ms = new Date(evento.createdAt).getTime();
    if (Number.isNaN(ms)) continue;
    const previo = cierres.get(evento.orderId);
    if (!previo || ms < previo.ms) cierres.set(evento.orderId, { iso: evento.createdAt, ms });
  }
  return pedidos.map((pedido) => ({
    ...pedido,
    completedAt: cierres.get(pedido.id)?.iso ?? pedido.completedAt ?? null,
  }));
}

/** Fecha con la que el pedido entra al periodo: cierre real o, en su defecto, creación. */
export function fechaCierrePedidoTienda(
  pedido: Pick<PedidoTiendaReporte, 'createdAt' | 'completedAt'>
): string {
  return pedido.completedAt || pedido.createdAt;
}

export function esVentaTiendaCobrada(
  pedido: Pick<PedidoTiendaReporte, 'orderType' | 'status'>
): boolean {
  return pedido.orderType === 'product_cart' && pedido.status === 'completed';
}

function montoLinea(linea: LineaPedidoTienda): number {
  return Number.isFinite(linea.lineTotalCop) ? Math.max(0, Math.round(linea.lineTotalCop)) : 0;
}

/** Ingreso de tienda de un pedido: solo sus líneas de producto. */
export function ingresoProductosPedido(pedido: Pick<PedidoTiendaReporte, 'items'>): number {
  return pedido.items.reduce(
    (total, linea) => (linea.kind === 'product' ? total + montoLinea(linea) : total),
    0
  );
}

export interface ProductoVendidoTienda {
  nombre: string;
  unidades: number;
  totalCop: number;
}

export interface ResumenVentasTienda {
  totalCop: number;
  cantidadPedidos: number;
  unidades: number;
  ticketPromedioCop: number;
  /** Servicios que venían en carritos mixtos: se cobran en Atención, no aquí. */
  serviciosExcluidosCop: number;
  /** Productos vendidos, de mayor a menor ingreso. */
  productos: ProductoVendidoTienda[];
}

/** Nombre del producto vendido en una línea: "Aceite · 30 ml" o "Producto". */
function nombreProductoLinea(linea: LineaPedidoTienda): string {
  return linea.variantLabel?.trim()
    ? `${linea.name.trim()} · ${linea.variantLabel.trim()}`
    : linea.name.trim() || 'Producto';
}

export interface PedidoTiendaDelPeriodo {
  id: string;
  orderCode: string;
  /** Fecha con la que el pedido entra al periodo (cierre real o creación). */
  fechaIso: string;
  productos: string[];
  unidades: number;
  /** Solo las líneas de producto: los servicios del carrito se cobran en Atención. */
  totalCop: number;
}

/**
 * Pedidos de tienda cobrados dentro del periodo, cada uno con solo sus
 * líneas de producto. Mismo criterio que `resumirVentasTienda`: la suma de
 * `totalCop` es su total y un carrito solo de servicios no aparece.
 */
export function pedidosTiendaDelPeriodo(
  pedidos: readonly PedidoTiendaReporte[],
  inicio: Date | null
): PedidoTiendaDelPeriodo[] {
  const resultado: PedidoTiendaDelPeriodo[] = [];
  for (const pedido of pedidos) {
    if (!esVentaTiendaCobrada(pedido)) continue;
    const fechaIso = fechaCierrePedidoTienda(pedido);
    if (!estaEnPeriodoReportes(fechaIso, inicio)) continue;
    const lineas = pedido.items.filter((linea) => linea.kind === 'product');
    if (lineas.length === 0) continue;
    resultado.push({
      id: pedido.id,
      orderCode: pedido.orderCode,
      fechaIso,
      productos: lineas.map(nombreProductoLinea),
      unidades: lineas.reduce((suma, linea) => suma + Math.max(0, Math.round(linea.quantity)), 0),
      totalCop: lineas.reduce((suma, linea) => suma + montoLinea(linea), 0),
    });
  }
  return resultado;
}

export function resumirVentasTienda(
  pedidos: readonly PedidoTiendaReporte[],
  inicio: Date | null
): ResumenVentasTienda {
  let totalCop = 0;
  let cantidadPedidos = 0;
  let unidades = 0;
  let serviciosExcluidosCop = 0;
  const productos = new Map<string, ProductoVendidoTienda>();

  for (const pedido of pedidos) {
    if (!esVentaTiendaCobrada(pedido)) continue;
    if (!estaEnPeriodoReportes(fechaCierrePedidoTienda(pedido), inicio)) continue;

    let tieneProductos = false;
    for (const linea of pedido.items) {
      if (linea.kind !== 'product') {
        serviciosExcluidosCop += montoLinea(linea);
        continue;
      }
      tieneProductos = true;
      const monto = montoLinea(linea);
      const cantidad = Math.max(0, Math.round(linea.quantity));
      totalCop += monto;
      unidades += cantidad;

      const nombre = nombreProductoLinea(linea);
      const clave = nombre.toLowerCase();
      const acumulado = productos.get(clave) ?? { nombre, unidades: 0, totalCop: 0 };
      acumulado.unidades += cantidad;
      acumulado.totalCop += monto;
      productos.set(clave, acumulado);
    }
    if (tieneProductos) cantidadPedidos += 1;
  }

  return {
    totalCop,
    cantidadPedidos,
    unidades,
    ticketPromedioCop: cantidadPedidos > 0 ? Math.round(totalCop / cantidadPedidos) : 0,
    serviciosExcluidosCop,
    productos: Array.from(productos.values()).sort(
      (a, b) =>
        b.totalCop - a.totalCop || b.unidades - a.unidades || a.nombre.localeCompare(b.nombre, 'es')
    ),
  };
}
