// ══════════════════════════════════════════════════════════════════════════
// Vista mensual de la agenda (#07)
//
// Grilla calendario de lunes a domingo en `America/Bogota`, con el conteo de
// citas de cada día. Motor puro: la página solo pinta lo que devuelve.
//
// Conteo por día (sin ruido visual):
//   · "Por atender": pendientes, confirmadas y en atención.
//   · "Completadas": servicios ya atendidos.
//   · Canceladas y no asistidas no se cuentan.
// ══════════════════════════════════════════════════════════════════════════

import { contarConPlural } from '@/lib/utils';
import {
  diaSemanaBogota,
  esFechaYmdValida,
  formatearFechaBogotaYmd,
  hoyBogotaYmd,
  sumarDiasYmd,
  type AppointmentStatus,
} from './disponibilidad';

export const ENCABEZADOS_SEMANA_LUNES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

const DIAS_LARGOS_LUNES = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const;

const NOMBRES_MES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const ESTADOS_POR_ATENDER: ReadonlySet<AppointmentStatus> = new Set<AppointmentStatus>([
  'pending',
  'confirmed',
  'in_chair',
]);

function partesYmd(fechaYmd: string): [number, number, number] {
  if (!esFechaYmdValida(fechaYmd)) {
    throw new RangeError(`Fecha inválida para la vista mensual: ${fechaYmd}`);
  }
  const [y, m, d] = fechaYmd.trim().split('-').map(Number);
  return [y, m, d];
}

function aYmd(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Primer día (`YYYY-MM-01`) del mes de una fecha. */
export function inicioMesYmd(fechaYmd: string): string {
  const [y, m] = partesYmd(fechaYmd);
  return aYmd(y, m, 1);
}

/**
 * Primer día del mes que queda `meses` después (o antes, si es negativo),
 * cruzando el cambio de año: diciembre + 1 = enero del año siguiente.
 */
export function sumarMesesYmd(fechaYmd: string, meses: number): string {
  const [y, m] = partesYmd(fechaYmd);
  const indice = y * 12 + (m - 1) + Math.trunc(meses);
  const anio = Math.floor(indice / 12);
  const mes = (((indice % 12) + 12) % 12) + 1;
  return aYmd(anio, mes, 1);
}

/** Cantidad de días del mes de una fecha (28 a 31, con años bisiestos). */
export function diasDelMes(fechaYmd: string): number {
  const [y, m] = partesYmd(fechaYmd);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Título del mes, p. ej. `Noviembre 2026`. */
export function tituloMes(fechaYmd: string): string {
  const [y, m] = partesYmd(fechaYmd);
  return `${NOMBRES_MES[m - 1]} ${y}`;
}

/** Columna de la grilla: 0 = lunes … 6 = domingo (hora Bogotá). */
export function columnaLunesADomingo(fechaYmd: string): number {
  return (diaSemanaBogota(fechaYmd) + 6) % 7;
}

export interface RangoGrillaMensual {
  /** Primer día del mes visible (`YYYY-MM-01`). */
  mesYmd: string;
  /** Lunes con el que arranca la primera fila. */
  inicioYmd: string;
  /** Lunes siguiente al domingo de la última fila (límite exclusivo). */
  finExclusivoYmd: string;
  /** Todos los días de la grilla, en múltiplos de 7. */
  diasYmd: string[];
  /** Solo los días que pertenecen al mes. */
  diasMesYmd: string[];
}

/**
 * Días de la grilla del mes: arranca el lunes de la semana del día 1 y termina
 * el domingo de la semana del último día (4 a 6 filas).
 */
export function rangoGrillaMensual(fechaYmd: string): RangoGrillaMensual {
  const mesYmd = inicioMesYmd(fechaYmd);
  const totalDiasMes = diasDelMes(mesYmd);
  const ultimoDiaMes = sumarDiasYmd(mesYmd, totalDiasMes - 1);
  const diasPrevios = columnaLunesADomingo(mesYmd);
  const diasPosteriores = 6 - columnaLunesADomingo(ultimoDiaMes);
  const totalCeldas = diasPrevios + totalDiasMes + diasPosteriores;

  const inicioYmd = sumarDiasYmd(mesYmd, -diasPrevios);
  const diasYmd = Array.from({ length: totalCeldas }, (_, i) => sumarDiasYmd(inicioYmd, i));
  const diasMesYmd = diasYmd.slice(diasPrevios, diasPrevios + totalDiasMes);

  return {
    mesYmd,
    inicioYmd,
    finExclusivoYmd: sumarDiasYmd(inicioYmd, totalCeldas),
    diasYmd,
    diasMesYmd,
  };
}

export interface CitaConteoMensual {
  startsAt: string | Date;
  status: AppointmentStatus;
}

export interface ConteoCitasDia {
  porAtender: number;
  completadas: number;
}

/** Conteo de citas por fecha calendario de Bogotá (`YYYY-MM-DD`). */
export function contarCitasPorDiaBogota(
  citas: readonly CitaConteoMensual[]
): Map<string, ConteoCitasDia> {
  const conteo = new Map<string, ConteoCitasDia>();
  for (const cita of citas) {
    const esPorAtender = ESTADOS_POR_ATENDER.has(cita.status);
    const esCompletada = cita.status === 'completed';
    if (!esPorAtender && !esCompletada) continue;

    const instante = typeof cita.startsAt === 'string' ? new Date(cita.startsAt) : cita.startsAt;
    if (Number.isNaN(instante.getTime())) continue;

    const dia = formatearFechaBogotaYmd(instante);
    const actual = conteo.get(dia) ?? { porAtender: 0, completadas: 0 };
    if (esPorAtender) actual.porAtender += 1;
    else actual.completadas += 1;
    conteo.set(dia, actual);
  }
  return conteo;
}

export interface DiaGrillaMensual extends ConteoCitasDia {
  fechaYmd: string;
  diaMes: number;
  /** `false` para los días del mes anterior o siguiente que completan la fila. */
  enMes: boolean;
  esHoy: boolean;
}

export interface GrillaMensual extends RangoGrillaMensual {
  titulo: string;
  semanas: DiaGrillaMensual[][];
  /** Totales solo de los días del mes visible. */
  totalPorAtender: number;
  totalCompletadas: number;
}

export function construirGrillaMensual(params: {
  fechaYmd: string;
  citas: readonly CitaConteoMensual[];
  /** "Hoy" en Bogotá; se puede fijar en pruebas. */
  hoyYmd?: string;
}): GrillaMensual {
  const rango = rangoGrillaMensual(params.fechaYmd);
  const hoy = params.hoyYmd ?? hoyBogotaYmd();
  const conteo = contarCitasPorDiaBogota(params.citas);
  const mesActual = rango.mesYmd.slice(0, 7);

  let totalPorAtender = 0;
  let totalCompletadas = 0;

  const dias: DiaGrillaMensual[] = rango.diasYmd.map((fechaYmd) => {
    const enMes = fechaYmd.slice(0, 7) === mesActual;
    const citasDia = conteo.get(fechaYmd) ?? { porAtender: 0, completadas: 0 };
    if (enMes) {
      totalPorAtender += citasDia.porAtender;
      totalCompletadas += citasDia.completadas;
    }
    return {
      fechaYmd,
      diaMes: Number(fechaYmd.slice(8, 10)),
      enMes,
      esHoy: fechaYmd === hoy,
      porAtender: citasDia.porAtender,
      completadas: citasDia.completadas,
    };
  });

  const semanas: DiaGrillaMensual[][] = [];
  for (let i = 0; i < dias.length; i += 7) {
    semanas.push(dias.slice(i, i + 7));
  }

  return {
    ...rango,
    titulo: tituloMes(rango.mesYmd),
    semanas,
    totalPorAtender,
    totalCompletadas,
  };
}

/** Resumen de citas de un día o de un mes: "3 por atender y 1 completada". */
export function resumirConteoCitas(conteo: ConteoCitasDia): string {
  const partes: string[] = [];
  if (conteo.porAtender > 0) partes.push(`${conteo.porAtender} por atender`);
  if (conteo.completadas > 0) {
    partes.push(contarConPlural(conteo.completadas, 'completada', 'completadas'));
  }
  return partes.length > 0 ? partes.join(' y ') : 'sin citas';
}

/** Texto para lectores de pantalla: "Lunes 30 de noviembre: 3 por atender. Ver el día". */
export function describirDiaGrilla(dia: Pick<DiaGrillaMensual, 'fechaYmd' | 'porAtender' | 'completadas'>): string {
  const [, m, d] = partesYmd(dia.fechaYmd);
  const diaSemana = DIAS_LARGOS_LUNES[columnaLunesADomingo(dia.fechaYmd)];
  return `${diaSemana} ${d} de ${NOMBRES_MES[m - 1].toLowerCase()}: ${resumirConteoCitas(dia)}. Ver el día`;
}
