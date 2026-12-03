import React from 'react';
import {
  Ban,
  CalendarCheck,
  CircleCheck,
  Clock,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import type { AppointmentStatus } from '@/lib/agenda/disponibilidad';

export interface ConfigEstadoCitaAgenda {
  label: string;
  chipClasses: string;
  cardSurfaceClass: string;
  icon: LucideIcon | null;
  puntoCoral?: boolean;
}

/**
 * Estados semánticos de Agenda · Dirección «Aire» (`DESIGN.md` §2.3 y §5.6).
 * Siempre combinan ícono (o punto coral en atención) + etiqueta + tinte; nunca
 * dependen solo del color ni usan opacidad/transparencia.
 */
export const STATUS_BADGE: Record<AppointmentStatus, ConfigEstadoCitaAgenda> = {
  pending: {
    label: 'Por confirmar',
    chipClasses: 'bg-aviso-50 text-aviso',
    cardSurfaceClass: 'bg-lienzo',
    icon: Clock,
  },
  confirmed: {
    label: 'Confirmada',
    chipClasses: 'bg-info-50 text-info',
    cardSurfaceClass: 'bg-lienzo',
    icon: CalendarCheck,
  },
  in_chair: {
    label: 'En atención',
    chipClasses: 'bg-tinta text-white',
    cardSurfaceClass: 'bg-lienzo',
    icon: null,
    puntoCoral: true,
  },
  completed: {
    label: 'Completada',
    chipClasses: 'bg-exito-50 text-exito',
    cardSurfaceClass: 'bg-lienzo',
    icon: CircleCheck,
  },
  no_show: {
    label: 'No asistió',
    chipClasses: 'bg-error-50 text-error',
    cardSurfaceClass: 'bg-lienzo',
    icon: UserX,
  },
  cancelled: {
    label: 'Cancelada',
    chipClasses: 'bg-neutro text-tinta-2',
    cardSurfaceClass: 'bg-bento',
    icon: Ban,
  },
};

export function ChipEstadoCita({
  status,
  compacto = false,
  className = '',
}: {
  status: AppointmentStatus;
  compacto?: boolean;
  className?: string;
}) {
  const cfg = STATUS_BADGE[status];
  const Icono = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-sans font-semibold leading-none whitespace-nowrap shrink-0 ${
        compacto ? 'px-2 py-1 text-leyenda' : 'px-2.5 py-1 text-leyenda'
      } ${cfg.chipClasses} ${className}`.trim()}
    >
      {cfg.puntoCoral ? (
        <span aria-hidden="true" className="w-2 h-2 rounded-full bg-coral shrink-0" />
      ) : Icono ? (
        <Icono size={14} strokeWidth={2} aria-hidden="true" className="shrink-0" />
      ) : null}
      <span>{cfg.label}</span>
    </span>
  );
}

export interface ColorEquipoEspecialista {
  barraClass: string;
  anilloClass: string;
  puntoClass: string;
}

const COLORES_SERIE_EQUIPO: ReadonlyArray<ColorEquipoEspecialista> = [
  { barraClass: 'bg-serie-1', anilloClass: 'ring-serie-1', puntoClass: 'bg-serie-1' },
  { barraClass: 'bg-serie-2', anilloClass: 'ring-serie-2', puntoClass: 'bg-serie-2' },
  { barraClass: 'bg-serie-3', anilloClass: 'ring-serie-3', puntoClass: 'bg-serie-3' },
  { barraClass: 'bg-serie-4', anilloClass: 'ring-serie-4', puntoClass: 'bg-serie-4' },
  { barraClass: 'bg-serie-5', anilloClass: 'ring-serie-5', puntoClass: 'bg-serie-5' },
  { barraClass: 'bg-serie-6', anilloClass: 'ring-serie-6', puntoClass: 'bg-serie-6' },
  { barraClass: 'bg-serie-7', anilloClass: 'ring-serie-7', puntoClass: 'bg-serie-7' },
  { barraClass: 'bg-serie-8', anilloClass: 'ring-serie-8', puntoClass: 'bg-serie-8' },
];

const COLOR_EQUIPO_DESBORDE: ColorEquipoEspecialista = {
  barraClass: 'bg-eje',
  anilloClass: 'ring-eje',
  puntoClass: 'bg-eje',
};

/**
 * Asigna el color de equipo según el orden fijo de especialistas (`serie-1`..`serie-8`).
 * A partir del 9.º especialista devuelve `eje` + iniciales (DESIGN.md §2.4).
 */
export function obtenerColorEquipoPorIndice(indice: number): ColorEquipoEspecialista {
  if (indice >= 0 && indice < COLORES_SERIE_EQUIPO.length) {
    return COLORES_SERIE_EQUIPO[indice];
  }
  return COLOR_EQUIPO_DESBORDE;
}

export function obtenerInicialesEspecialista(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'ES';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
}
