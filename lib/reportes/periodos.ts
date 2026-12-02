// ══════════════════════════════════════════════════════════════════════════
// Periodos de /reportes en hora de Bogotá (#08)
//
// Todos arrancan a las 00:00 de Bogotá, sin importar la zona del dispositivo,
// y valen igual para los servicios cobrados y para las ventas de tienda:
//   · "Esta semana": desde el lunes de la semana en curso (corte de nómina).
//   · "Este mes": desde el día 1 del mes en curso.
//   · "30 días": los últimos 30 días calendario, contando hoy.
//   · "Todo": sin límite.
// ══════════════════════════════════════════════════════════════════════════

import {
  fechaISOEnZonaNegocio,
  formatDateShort,
  instanteDesdeFechaHoraNegocio,
  sumarDiasISO,
} from '@/lib/utils';

export type PeriodoReportes = 'semana' | 'mes_actual' | 'treinta_dias' | 'todo';

export const OPCIONES_PERIODO_REPORTES: ReadonlyArray<{ key: PeriodoReportes; label: string }> = [
  { key: 'semana', label: 'Esta semana' },
  { key: 'mes_actual', label: 'Este mes' },
  { key: 'treinta_dias', label: '30 días' },
  { key: 'todo', label: 'Todo' },
];

/** Día de la semana de una fecha calendario: 0 = domingo … 6 = sábado. */
function diaSemanaFechaISO(fecha: string): number {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Fecha calendario (`YYYY-MM-DD`, Bogotá) en la que arranca el periodo; `null` = todo. */
export function fechaInicioPeriodoReportes(
  periodo: PeriodoReportes,
  ahora: Date = new Date()
): string | null {
  if (periodo === 'todo') return null;
  const hoy = fechaISOEnZonaNegocio(ahora);
  if (periodo === 'semana') {
    const diasDesdeLunes = (diaSemanaFechaISO(hoy) + 6) % 7;
    return sumarDiasISO(hoy, -diasDesdeLunes);
  }
  if (periodo === 'mes_actual') return `${hoy.slice(0, 7)}-01`;
  return sumarDiasISO(hoy, -29);
}

/** Instante desde el que cuenta el periodo (00:00 de Bogotá); `null` = todo. */
export function inicioPeriodoReportes(
  periodo: PeriodoReportes,
  ahora: Date = new Date()
): Date | null {
  const fecha = fechaInicioPeriodoReportes(periodo, ahora);
  return fecha ? instanteDesdeFechaHoraNegocio(fecha, '00:00') : null;
}

/**
 * ¿El instante cae dentro del periodo? Sin inicio ("Todo") todo cuenta; con
 * inicio, una fecha vacía o inválida queda fuera.
 */
export function estaEnPeriodoReportes(
  fechaIso: string | null | undefined,
  inicio: Date | null
): boolean {
  if (inicio === null) return true;
  if (!fechaIso) return false;
  const instante = new Date(fechaIso).getTime();
  return !Number.isNaN(instante) && instante >= inicio.getTime();
}

export const MESES_CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

function partesFechaCorta(fecha: string): { dia: string; mes: string; anio: string } {
  const [anio, mes, dia] = fecha.split('-');
  return { dia, mes: MESES_CORTOS[Number(mes) - 1] ?? mes, anio };
}

/**
 * Rango del periodo en hora Bogotá, de su primer día a hoy: "02 nov – 01 dic
 * 2026" (con el año en los dos extremos si cambia) o "Todo el historial".
 */
export function describirRangoPeriodoReportes(
  periodo: PeriodoReportes,
  ahora: Date = new Date()
): string {
  const inicio = fechaInicioPeriodoReportes(periodo, ahora);
  if (!inicio) return 'Todo el historial';
  const hoy = fechaISOEnZonaNegocio(ahora);
  const desde = partesFechaCorta(inicio);
  const hasta = partesFechaCorta(hoy);
  if (inicio === hoy) return `${hasta.dia} ${hasta.mes} ${hasta.anio}`;
  if (desde.anio !== hasta.anio) {
    return `${desde.dia} ${desde.mes} ${desde.anio} – ${hasta.dia} ${hasta.mes} ${hasta.anio}`;
  }
  return `${desde.dia} ${desde.mes} – ${hasta.dia} ${hasta.mes} ${hasta.anio}`;
}

/** Texto corto del arranque del periodo: "Desde el 30/11/2026" o "Todo el historial". */
export function describirInicioPeriodoReportes(
  periodo: PeriodoReportes,
  ahora: Date = new Date()
): string {
  const fecha = fechaInicioPeriodoReportes(periodo, ahora);
  return fecha ? `Desde el ${formatDateShort(fecha)}` : 'Todo el historial';
}
