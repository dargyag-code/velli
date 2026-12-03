// ══════════════════════════════════════════════════════════════════════════
// Próxima cita por cliente (lista de Clientes, Dirección «Aire»)
//
// Funciones puras: de las citas leídas con RLS (`listarAppointmentsRango`)
// sale la primera cita futura de cada cliente, por confirmar o confirmada, y
// su etiqueta corta en hora Bogotá («Hoy 09:30», «Mañana 16:00» o
// «sáb 12 dic · 10:00»). Las horas van en Inter tabular, nunca en mono.
// ══════════════════════════════════════════════════════════════════════════

import type { AppointmentRecord, AppointmentStatus } from '@/lib/agenda/disponibilidad';
import {
  fechaISOEnZonaNegocio,
  horaEnZonaNegocio,
  sumarDiasISO,
  ZONA_HORARIA_NEGOCIO,
} from '@/lib/utils';

/** Estados que cuentan como próxima cita: por confirmar y confirmada. */
export const ESTADOS_PROXIMA_CITA: readonly AppointmentStatus[] = ['pending', 'confirmed'];

/** Días hacia adelante que se consultan para la próxima cita. */
export const DIAS_VENTANA_PROXIMA_CITA = 60;

/** Primera cita futura (por confirmar o confirmada) de cada cliente con ficha. */
export function proximaCitaPorClienta(
  citas: readonly AppointmentRecord[],
  ahora: Date = new Date()
): Map<string, AppointmentRecord> {
  const mapa = new Map<string, AppointmentRecord>();
  const ahoraMs = ahora.getTime();
  for (const cita of citas) {
    if (!cita.clientaId) continue;
    if (!ESTADOS_PROXIMA_CITA.includes(cita.status)) continue;
    const inicio = new Date(cita.startsAt).getTime();
    if (Number.isNaN(inicio) || inicio < ahoraMs) continue;
    const actual = mapa.get(cita.clientaId);
    if (!actual || inicio < new Date(actual.startsAt).getTime()) {
      mapa.set(cita.clientaId, cita);
    }
  }
  return mapa;
}

/** Etiqueta corta de la próxima cita, siempre en la zona del negocio. */
export function etiquetaProximaCita(startsAt: string, ahora: Date = new Date()): string {
  const instante = new Date(startsAt);
  const fecha = fechaISOEnZonaNegocio(instante);
  const hora = horaEnZonaNegocio(instante);
  const hoy = fechaISOEnZonaNegocio(ahora);
  if (fecha === hoy) return `Hoy ${hora}`;
  if (fecha === sumarDiasISO(hoy, 1)) return `Mañana ${hora}`;

  const partes: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const parte of new Intl.DateTimeFormat('es-CO', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: ZONA_HORARIA_NEGOCIO,
  }).formatToParts(instante)) {
    partes[parte.type] = parte.value.replace(/\.$/, '');
  }
  const dia = [partes.weekday, partes.day, partes.month].filter(Boolean).join(' ');
  return `${dia} · ${hora}`;
}
