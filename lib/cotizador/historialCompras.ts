// ══════════════════════════════════════════════════════════════════════════
// Historial de precio de compra de insumos (`movimientos_compra_insumos`).
//
// Es un registro append-only: cada cambio de precio de compra queda como un
// movimiento que nunca se edita ni se borra (trigger en la base). Aquí solo
// se ordena y se describe para mostrarlo en Insumos y costos.
// ══════════════════════════════════════════════════════════════════════════

import type { MovimientoCompraInsumo } from './db';

function instante(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/** Movimientos agrupados por insumo, del más reciente al más antiguo. */
export function historialComprasPorInsumo(
  movimientos: readonly MovimientoCompraInsumo[]
): Record<string, MovimientoCompraInsumo[]> {
  const porInsumo: Record<string, MovimientoCompraInsumo[]> = {};
  for (const movimiento of movimientos) {
    (porInsumo[movimiento.productoId] ??= []).push(movimiento);
  }
  for (const lista of Object.values(porInsumo)) {
    lista.sort((a, b) => instante(b.createdAt) - instante(a.createdAt));
  }
  return porInsumo;
}

/**
 * Variación del precio de compra con signo y en porcentaje entero ("+6%",
 * "−3%", "0%"), o `null` si no había precio anterior con qué comparar.
 */
export function variacionPrecioCompra(
  movimiento: Pick<MovimientoCompraInsumo, 'precioCompraAnterior' | 'precioCompraNuevo'>
): string | null {
  if (movimiento.precioCompraAnterior <= 0) return null;
  const porcentaje = Math.round(
    ((movimiento.precioCompraNuevo - movimiento.precioCompraAnterior) /
      movimiento.precioCompraAnterior) *
      100
  );
  if (porcentaje === 0) return '0%';
  return `${porcentaje > 0 ? '+' : '−'}${Math.abs(porcentaje)}%`;
}

/** Presentación legible del envase: "60 g", "1.000 ml", "1 und.". */
export function formatearPresentacionInsumo(
  cantidad: number,
  unidad: MovimientoCompraInsumo['unidad']
): string {
  const numero = cantidad.toLocaleString('es-CO', { maximumFractionDigits: 2 });
  return `${numero} ${unidad === 'unidad' ? 'und.' : unidad}`;
}
