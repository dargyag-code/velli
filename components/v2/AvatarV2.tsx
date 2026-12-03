import React from 'react';
import { getInitials } from '@/lib/utils';

export type AvatarTone = '1' | '2' | '3' | '4';
export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

interface AvatarV2Props {
  nombre: string;
  tone?: AvatarTone;
  size?: AvatarSize;
  /** Anillo de 2 px en un color de equipo (`ring-serie-N`), opcional. */
  ringClassName?: string;
}

/**
 * Avatar de iniciales · Dirección «Aire»: neutros de la paleta (sin hex
 * sueltos) y texto en tinta; el tono 3 es la píldora en tinta con texto blanco.
 */
const CLASES_TONO: Record<AvatarTone, string> = {
  '1': 'bg-neutro text-tinta',
  '2': 'bg-borde text-tinta',
  '3': 'bg-tinta text-white',
  '4': 'bg-bento text-tinta border border-borde',
};

const CLASES_TAMANO: Record<AvatarSize, string> = {
  sm: 'w-[34px] h-[34px] text-etiqueta',
  md: 'w-11 h-11 text-secundario font-semibold',
  lg: 'w-14 h-14 text-subtitulo',
  xl: 'w-[72px] h-[72px] text-titulo-seccion',
};

/** Auto-asigna tono a partir del tipo de rizo si no se pasa explícito */
export function toneFromTipoRizo(tipoRizo?: string): AvatarTone {
  if (!tipoRizo) return '1';
  const g = tipoRizo[0];
  if (g === '1') return '1';
  if (g === '2') return '2';
  if (g === '3') return '3';
  if (g === '4') return '4';
  return '1';
}

export default function AvatarV2({ nombre, tone = '1', size = 'md', ringClassName }: AvatarV2Props) {
  const initials = nombre ? getInitials(nombre) : '?';
  return (
    <div
      aria-hidden="true"
      className={`rounded-full flex items-center justify-center shrink-0 tabular-nums ${CLASES_TONO[tone]} ${CLASES_TAMANO[size]} ${
        ringClassName ? `ring-2 ring-offset-2 ring-offset-lienzo ${ringClassName}` : ''
      }`.trim()}
    >
      {initials}
    </div>
  );
}
