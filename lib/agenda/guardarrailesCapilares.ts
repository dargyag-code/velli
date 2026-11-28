// ══════════════════════════════════════════════════════════════════════════
// Guardarraíles clínicos capilares portados al motor activo `appointments` (A13).
//
// Regla de arquitectura multi-vertical (Ola B + Ola C2):
// - Las funciones base (`clasificarServicio`, `parcheValidoPara`,
//   `evaluarConfirmacionCita`, `duracionBloqueoTipo4`, `solapaConBloqueoTipo4`)
//   mantienen paridad estricta con la capa legal (`tests/gobernanza.legal.test.ts`
//   y `lib/color/integracion.ts`).
// - En la Agenda operativa (`public.appointments`), `evaluarGuardarrailesCitaAppointments`
//   se activa ÚNICAMENTE cuando `hairClinicalPackActivo === true` (`hair_studio`),
//   manteniendo 0 alertas/bloqueos capilares en `nail_bar`, `barber_studio`,
//   `spa_estetica` y `beauty_lounge`.
// ══════════════════════════════════════════════════════════════════════════

import type { TipoConsentimiento } from '@/lib/legal';
import { CONSENTIMIENTO_VERSIONES } from '@/lib/legal';
import { tieneConsentimientoVigente } from '@/lib/consentimientos';

export type ClaseServicio = 'bloqueo_tipo4' | 'decoloracion' | 'color' | 'otro';

export const SERVICIOS_AGENDA = [
  'Diagnóstico capilar',
  'Corte',
  'Tratamiento en cabina',
  'Peinado / definición',
  'Color / tinte',
  'Decoloración / mechas',
  'Día de lavado tipo 4',
  'Instalación de peinado protector',
] as const;

export const PARCHE_MIN_HORAS = 48;
export const PARCHE_VALIDEZ_DIAS = 14;

export const BLOQUEO_TIPO4_MIN_MINUTOS = 120;
export const BLOQUEO_TIPO4_MAX_MINUTOS = 240;
export const BLOQUEO_TIPO4_DEFAULT_MINUTOS = 180;

export function clasificarServicio(servicio: string | null | undefined): ClaseServicio {
  if (!servicio) return 'otro';
  const s = servicio.toLowerCase();
  if (
    s.includes('lavado tipo 4') ||
    s.includes('dia de lavado') ||
    s.includes('día de lavado') ||
    (s.includes('instalaci') && s.includes('protector')) ||
    s.includes('peinado protector')
  ) {
    return 'bloqueo_tipo4';
  }
  if (
    s.includes('decolor') ||
    s.includes('mecha') ||
    s.includes('balayage') ||
    s.includes('babylight') ||
    s.includes('highlight') ||
    s.includes('platino') ||
    s.includes('platinado')
  ) {
    return 'decoloracion';
  }
  if (
    s.includes('tinte') ||
    s.includes('tintur') ||
    s.includes('color') ||
    s.includes('matiz')
  ) {
    return 'color';
  }
  return 'otro';
}

export function duracionBloqueoTipo4(minutosConfigurados?: number | null): number {
  const m = minutosConfigurados ?? BLOQUEO_TIPO4_DEFAULT_MINUTOS;
  return Math.min(
    BLOQUEO_TIPO4_MAX_MINUTOS,
    Math.max(BLOQUEO_TIPO4_MIN_MINUTOS, m)
  );
}

export interface PruebaSensibilidad {
  id: string;
  clientaId: string;
  aplicadoAt: string;
  resultado: 'negativo' | 'positivo';
  notas?: string;
}

export function parcheValidoPara(
  pruebas: Pick<PruebaSensibilidad, 'aplicadoAt' | 'resultado'>[],
  fechaServicio: Date
): boolean {
  const limiteSuperior = fechaServicio.getTime() - PARCHE_MIN_HORAS * 3600_000;
  const limiteInferior = fechaServicio.getTime() - PARCHE_VALIDEZ_DIAS * 86400_000;
  return pruebas.some((p) => {
    if (p.resultado !== 'negativo') return false;
    const t = new Date(p.aplicadoAt).getTime();
    return t <= limiteSuperior && t >= limiteInferior;
  });
}

export interface IntervaloCita {
  fecha: string;
  duracionMinutos: number;
  servicio?: string | null;
  estado?: string | null;
}

function intervalo(c: IntervaloCita): [number, number] {
  const inicio = new Date(c.fecha).getTime();
  return [inicio, inicio + (c.duracionMinutos || 60) * 60_000];
}

export function solapaConBloqueoTipo4(
  nueva: IntervaloCita,
  existentes: IntervaloCita[]
): boolean {
  const activa = (c: IntervaloCita) =>
    !['cancelada', 'cancelled', 'no_show'].includes(c.estado ?? 'pendiente');
  if (!activa(nueva)) return false;
  const nuevaEsBloqueo = clasificarServicio(nueva.servicio) === 'bloqueo_tipo4';
  const [ni, nf] = intervalo(nueva);
  return existentes.some((c) => {
    if (!activa(c)) return false;
    const esBloqueo = clasificarServicio(c.servicio) === 'bloqueo_tipo4';
    if (!nuevaEsBloqueo && !esBloqueo) return false;
    const [ci, cf] = intervalo(c);
    return ni < cf && ci < nf;
  });
}

export interface BloqueoConfirmacion {
  codigo: 'parche_sensibilidad' | 'consentimiento_quimico';
  mensaje: string;
}

export function evaluarConfirmacionCita(params: {
  servicio: string | null | undefined;
  fechaCita: Date;
  clienta: { nuevaEnColor?: boolean; cambioMarcaQuimica?: boolean };
  pruebas: Pick<PruebaSensibilidad, 'aplicadoAt' | 'resultado'>[];
  consentimientos: { tipo: TipoConsentimiento; versionAceptada: string; aceptado: boolean }[];
  versiones?: Record<TipoConsentimiento, string>;
}): BloqueoConfirmacion[] {
  const bloqueos: BloqueoConfirmacion[] = [];
  const clase = clasificarServicio(params.servicio);
  if (clase !== 'color' && clase !== 'decoloracion') return bloqueos;

  const marcada =
    !!params.clienta.nuevaEnColor || !!params.clienta.cambioMarcaQuimica;
  if (marcada && !parcheValidoPara(params.pruebas, params.fechaCita)) {
    bloqueos.push({
      codigo: 'parche_sensibilidad',
      mensaje:
        'Cliente nuevo en color o con cambio de marca química: registra una prueba de sensibilidad negativa aplicada al menos 48 horas antes de la cita (validez 14 días).',
    });
  }

  if (clase === 'decoloracion') {
    const vigente = tieneConsentimientoVigente(
      params.consentimientos,
      'consentimiento_quimico',
      params.versiones ?? CONSENTIMIENTO_VERSIONES
    );
    if (!vigente) {
      bloqueos.push({
        codigo: 'consentimiento_quimico',
        mensaje:
          'La decoloración requiere el consentimiento informado de servicios químicos firmado y vigente en la ficha del cliente.',
      });
    }
  }

  return bloqueos;
}

export function traducirErrorAgenda(mensaje: string): string {
  if (mensaje.includes('PARCHE_SENSIBILIDAD_REQUERIDO')) {
    return 'Falta la prueba de sensibilidad: regístrala en la ficha del cliente (aplicada al menos 48 h antes de la cita).';
  }
  if (mensaje.includes('CONSENTIMIENTO_QUIMICO_REQUERIDO')) {
    return 'Falta el consentimiento de servicios químicos: el cliente debe firmarlo en su ficha antes de confirmar la decoloración.';
  }
  if (mensaje.includes('AGENDA_BLOQUEADA')) {
    return 'Ese horario está reservado por un bloque extendido (día de lavado tipo 4 / instalación protectora). Elige otro horario.';
  }
  if (mensaje.includes('SUSCRIPCION_VENCIDA')) {
    return 'Tu suscripción está vencida: renueva tu plan para seguir agendando.';
  }
  return 'No se pudo guardar la cita. Intenta de nuevo.';
}

export interface EvaluarGuardarrailesAppointmentsParams {
  hairClinicalPackActivo: boolean;
  servicioNombre?: string | null;
  servicioCategoria?: string | null;
  duracionActualMinutos?: number | null;
  bloqueoTipo4Minutos?: number | null;
  fechaCita: Date;
  cliente?: {
    id?: string | null;
    nuevaEnColor?: boolean;
    cambioMarcaQuimica?: boolean;
    tipoCabelloPrincipal?: string | null;
  } | null;
  pruebas?: Pick<PruebaSensibilidad, 'aplicadoAt' | 'resultado'>[];
  consentimientos?: { tipo: TipoConsentimiento; versionAceptada: string; aceptado: boolean }[];
}

export interface ResultadoGuardarrailesAppointments {
  aplicaPackCapilar: boolean;
  claseServicio: ClaseServicio;
  sugerenciaDuracionTipo4Minutos: number | null;
  alertaParche48h: string | null;
  bloqueoConsentimientoDecoloracion: string | null;
  bloqueosConfirmacion: BloqueoConfirmacion[];
}

/**
 * Evalúa los guardarraíles capilares sobre el motor activo `appointments` (A13):
 * - Si `hairClinicalPackActivo` es `false` (`nail_bar`, `barber_studio`, `spa_estetica`, `beauty_lounge`),
 *   devuelve todo en `null`/`[]` sin interferir jamás con servicios no capilares.
 * - Si `hairClinicalPackActivo` es `true` (`hair_studio`), evalúa parche 48 h, consentimiento
 *   químico previo a decoloración y sugerencia de bloque extendido para cabello tipo 4.
 */
export function evaluarGuardarrailesCitaAppointments(
  params: EvaluarGuardarrailesAppointmentsParams
): ResultadoGuardarrailesAppointments {
  if (!params.hairClinicalPackActivo) {
    return {
      aplicaPackCapilar: false,
      claseServicio: 'otro',
      sugerenciaDuracionTipo4Minutos: null,
      alertaParche48h: null,
      bloqueoConsentimientoDecoloracion: null,
      bloqueosConfirmacion: [],
    };
  }

  let clase = clasificarServicio(params.servicioNombre);
  if (clase === 'otro' && params.servicioCategoria) {
    const cat = params.servicioCategoria.toLowerCase();
    if (cat === 'decoloracion') clase = 'decoloracion';
    else if (cat === 'color') clase = 'color';
  }

  const esClienteTipo4 = Boolean(
    params.cliente?.tipoCabelloPrincipal &&
      params.cliente.tipoCabelloPrincipal.trim().startsWith('4')
  );
  const requiereSugerenciaTipo4 =
    clase === 'bloqueo_tipo4' ||
    (esClienteTipo4 && (clase === 'decoloracion' || clase === 'color' || params.servicioCategoria === 'rizos'));

  const duracionRecomendada = duracionBloqueoTipo4(params.bloqueoTipo4Minutos);
  const duracionActual = params.duracionActualMinutos ?? 60;
  const sugerenciaDuracionTipo4Minutos =
    requiereSugerenciaTipo4 && duracionActual < duracionRecomendada
      ? duracionRecomendada
      : null;

  const servicioEvaluado =
    clase === 'decoloracion'
      ? 'Decoloración'
      : clase === 'color'
        ? 'Color / tinte'
        : params.servicioNombre ?? null;

  const bloqueosConfirmacion = params.cliente
    ? evaluarConfirmacionCita({
        servicio: servicioEvaluado,
        fechaCita: params.fechaCita,
        clienta: {
          nuevaEnColor: params.cliente.nuevaEnColor,
          cambioMarcaQuimica: params.cliente.cambioMarcaQuimica,
        },
        pruebas: params.pruebas ?? [],
        consentimientos: params.consentimientos ?? [],
      })
    : [];

  let alertaParche48h =
    bloqueosConfirmacion.find((b) => b.codigo === 'parche_sensibilidad')?.mensaje ?? null;

  if (!alertaParche48h && (clase === 'color' || clase === 'decoloracion') && !params.cliente?.id) {
    alertaParche48h =
      'Servicio químico capilar: verifica prueba de sensibilidad 48 h antes si es primera coloración o cambio de marca.';
  }

  const bloqueoConsentimientoDecoloracion =
    bloqueosConfirmacion.find((b) => b.codigo === 'consentimiento_quimico')?.mensaje ?? null;

  return {
    aplicaPackCapilar: true,
    claseServicio: clase,
    sugerenciaDuracionTipo4Minutos,
    alertaParche48h,
    bloqueoConsentimientoDecoloracion,
    bloqueosConfirmacion,
  };
}
