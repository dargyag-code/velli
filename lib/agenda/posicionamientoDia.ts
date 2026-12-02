import {
  formatearHoraBogotaHm,
  parsearMinutosHm,
  type AppointmentRecord,
  type SpecialistScheduleRule,
} from '@/lib/agenda/disponibilidad';

/** Escala vertical canónica de Agenda Día en escritorio (`DESIGN.md` §5.6): `1h = 96px`. */
export const ALTO_HORA_AGENDA_PX = 96;
export const HORA_INICIO_DEFECTO_AGENDA = 8;
export const HORA_FIN_DEFECTO_AGENDA = 20;

export interface RangoHorasDiaAgenda {
  horaInicio: number;
  horaFin: number;
  horas: number[];
  altoTotalPx: number;
}

export interface CitaPosicionadaDia {
  cita: AppointmentRecord;
  inicioMin: number;
  finMin: number;
  duracionMin: number;
  topPx: number;
  heightPx: number;
  columnaSolape: number;
  totalColumnasSolape: number;
  /** Citas `< 30 min`: se pintan en una sola línea compacta (`09:30 · Nombre`). */
  esCompacta: boolean;
}

export function minutosBogotaDesdeIso(iso: string): number {
  const hm = formatearHoraBogotaHm(iso);
  return parsearMinutosHm(hm) ?? HORA_INICIO_DEFECTO_AGENDA * 60;
}

export function calcularRangoHorasDiaAgenda(
  citas: readonly AppointmentRecord[],
  schedules: readonly SpecialistScheduleRule[] = []
): RangoHorasDiaAgenda {
  let minHora = HORA_INICIO_DEFECTO_AGENDA;
  let maxHora = HORA_FIN_DEFECTO_AGENDA;

  for (const regla of schedules) {
    if (!regla.active) continue;
    const ini = parsearMinutosHm(regla.startTime);
    const fin = parsearMinutosHm(regla.endTime);
    if (ini !== null) minHora = Math.min(minHora, Math.floor(ini / 60));
    if (fin !== null) maxHora = Math.max(maxHora, Math.ceil(fin / 60));
  }

  for (const cita of citas) {
    const ini = minutosBogotaDesdeIso(cita.startsAt);
    const duracionMs = new Date(cita.endsAt).getTime() - new Date(cita.startsAt).getTime();
    const duracionMin = Number.isFinite(duracionMs) && duracionMs > 0 ? Math.round(duracionMs / 60_000) : 60;
    const fin = ini + duracionMin;
    minHora = Math.min(minHora, Math.floor(ini / 60));
    maxHora = Math.max(maxHora, Math.ceil(fin / 60));
  }

  const horaInicio = Math.max(5, Math.min(12, minHora));
  const horaFin = Math.max(horaInicio + 6, Math.min(23, maxHora));
  const cantidadHoras = horaFin - horaInicio;
  const horas = Array.from({ length: cantidadHoras }, (_, idx) => horaInicio + idx);

  return {
    horaInicio,
    horaFin,
    horas,
    altoTotalPx: cantidadHoras * ALTO_HORA_AGENDA_PX,
  };
}

/**
 * Calcula `topPx`, `heightPx` proporcional a la duración real (incluyendo citas
 * multi-hora) y columnas de solape dentro de una columna de especialista.
 */
export function posicionarCitasColumnaDia(
  citasColumna: readonly AppointmentRecord[],
  horaInicioGrilla: number,
  altoHoraPx: number = ALTO_HORA_AGENDA_PX
): CitaPosicionadaDia[] {
  if (citasColumna.length === 0) return [];

  const ordenadas = [...citasColumna].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const baseMin = horaInicioGrilla * 60;

  const baseItems = ordenadas.map((cita) => {
    const inicioMin = minutosBogotaDesdeIso(cita.startsAt);
    const diffMs = new Date(cita.endsAt).getTime() - new Date(cita.startsAt).getTime();
    const duracionMin =
      Number.isFinite(diffMs) && diffMs > 0 ? Math.max(15, Math.round(diffMs / 60_000)) : 60;
    const finMin = inicioMin + duracionMin;
    const topPx = Math.max(0, Math.round(((inicioMin - baseMin) / 60) * altoHoraPx));
    const heightPx = Math.max(28, Math.round((duracionMin / 60) * altoHoraPx));
    return {
      cita,
      inicioMin,
      finMin,
      duracionMin,
      topPx,
      heightPx,
      esCompacta: duracionMin < 30,
    };
  });

  // Agrupación de clusters solapados para repartir ancho sin tapar citas
  const resultado: CitaPosicionadaDia[] = [];
  let cursor = 0;
  while (cursor < baseItems.length) {
    const cluster = [baseItems[cursor]];
    let maxFinCluster = baseItems[cursor].finMin;
    let j = cursor + 1;
    while (j < baseItems.length && baseItems[j].inicioMin < maxFinCluster) {
      cluster.push(baseItems[j]);
      maxFinCluster = Math.max(maxFinCluster, baseItems[j].finMin);
      j += 1;
    }

    const finPorCarril: number[] = [];
    const carrilesAsignados: number[] = [];
    for (const item of cluster) {
      let carril = finPorCarril.findIndex((fin) => fin <= item.inicioMin);
      if (carril === -1) {
        carril = finPorCarril.length;
        finPorCarril.push(item.finMin);
      } else {
        finPorCarril[carril] = item.finMin;
      }
      carrilesAsignados.push(carril);
    }

    const totalColumnasSolape = Math.max(1, finPorCarril.length);
    cluster.forEach((item, idx) => {
      resultado.push({
        ...item,
        columnaSolape: carrilesAsignados[idx],
        totalColumnasSolape,
      });
    });

    cursor = j;
  }

  return resultado;
}

export function calcularTopLineaAhoraPx(
  horaHmBogota: string,
  rango: RangoHorasDiaAgenda,
  altoHoraPx: number = ALTO_HORA_AGENDA_PX
): number | null {
  const minutos = parsearMinutosHm(horaHmBogota);
  if (minutos === null) return null;
  const minInicio = rango.horaInicio * 60;
  const minFin = rango.horaFin * 60;
  if (minutos < minInicio || minutos > minFin) return null;
  return Math.round(((minutos - minInicio) / 60) * altoHoraPx);
}
