import React from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * Tonos de estado · Dirección «Aire» (DESIGN.md §2.3): paso oscuro ≥ 7:1 para
 * texto e ícono sobre su tinte. `neutro` es la decisión (borrador, anulada,
 * cancelada); `neutro-tinta` el dato neutro que se lee en tinta.
 */
export type TonoChipAire = 'exito' | 'info' | 'aviso' | 'error' | 'neutro' | 'neutro-tinta';

export const CLASES_TONO_CHIP: Record<TonoChipAire, string> = {
  exito: 'bg-exito-50 text-exito',
  info: 'bg-info-50 text-info',
  aviso: 'bg-aviso-50 text-aviso',
  error: 'bg-error-50 text-error',
  neutro: 'bg-neutro text-tinta-2',
  'neutro-tinta': 'bg-neutro text-tinta',
};

export interface ChipAireProps {
  tono: TonoChipAire;
  /** Ícono lucide de 14 px: obligatorio, un estado nunca es solo color. */
  icono: LucideIcon;
  children: React.ReactNode;
  className?: string;
  title?: string;
}

/** Chip de estado: 24 px de alto, `rounded-full`, ícono de 14 px y etiqueta de 13 px/600. */
export default function ChipAire({ tono, icono: Icono, children, className = '', title }: ChipAireProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-etiqueta leading-none whitespace-nowrap shrink-0 ${CLASES_TONO_CHIP[tono]} ${className}`.trim()}
    >
      <Icono size={14} strokeWidth={2} aria-hidden="true" className="shrink-0" />
      <span>{children}</span>
    </span>
  );
}
