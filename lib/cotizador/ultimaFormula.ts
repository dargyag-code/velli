// ══════════════════════════════════════════════════════════════════════════
// Última fórmula de un cliente (ficha interna, Dirección «Aire»)
//
// Sale de la cotización más reciente, no anulada, que guardó dosificación
// (`formula.gramosTinte`). Una línea corta por componente para pintarla en
// JetBrains Mono (`text-codigo`). Es dato técnico privado: solo se muestra en
// la ficha autenticada, nunca en rutas públicas (AGENTS.md §3).
// ══════════════════════════════════════════════════════════════════════════

import { obtenerSemillaServicio } from '@/lib/semilla-financiera';
import type { Cotizacion } from './db';

export interface UltimaFormulaCliente {
  cotizacionId: string;
  servicioNombre: string;
  /** Instante del cobro o, si no se cobró, de la creación. */
  fecha: string;
  lineas: string[];
}

function numeroPositivo(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isFinite(valor) && valor > 0 ? valor : null;
}

export function ultimaFormulaDeCotizaciones(
  cotizaciones: readonly Cotizacion[]
): UltimaFormulaCliente | null {
  let elegida: { cot: Cotizacion; instante: string; gramos: number } | null = null;
  for (const cot of cotizaciones) {
    if (cot.estado === 'anulada') continue;
    const gramos = numeroPositivo(cot.formula?.['gramosTinte']);
    if (gramos === null) continue;
    const instante = cot.cobradoAt || cot.createdAt || '';
    if (!elegida || instante > elegida.instante) elegida = { cot, instante, gramos };
  }
  if (!elegida) return null;

  const { cot, instante } = elegida;
  const gramos = Math.round(elegida.gramos);
  const unidad =
    obtenerSemillaServicio({ nombre: cot.servicioNombre }).unidadFisica === 'onza_30ml'
      ? 'ml'
      : 'g';
  const lineas = [`Mezcla · ${gramos} ${unidad}`];
  const mlOxidante = numeroPositivo(cot.formula?.['mlOxidante']);
  if (mlOxidante !== null) {
    lineas.push(`Oxidante · ${Math.round(mlOxidante)} ml`);
    const proporcion = Math.round((mlOxidante / elegida.gramos) * 100) / 100;
    lineas.push(
      `Proporción 1:${proporcion.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`
    );
  }
  return { cotizacionId: cot.id, servicioNombre: cot.servicioNombre, fecha: instante, lineas };
}
