'use client';

import React from 'react';
import { clasePerillaInterruptor, clasePistaInterruptor } from '@/components/aire/clases';

/**
 * Interruptor · Dirección «Aire» (DESIGN.md §5.3): apagado con pista blanca y
 * borde `borde-control`; encendido en tinta con perilla blanca. Nunca coral
 * ni opacidad: deshabilitado en bento sólido. El área táctil mide ≥ 44 px.
 */
export interface InterruptorEstudioPopProps {
  activo: boolean;
  onCambiar: (siguiente: boolean) => void;
  etiquetaAria: string;
  textoVisible?: string;
  textoOculto?: string;
  disabled?: boolean;
}

export default function InterruptorEstudioPop({
  activo,
  onCambiar,
  etiquetaAria,
  textoVisible,
  textoOculto,
  disabled = false,
}: InterruptorEstudioPopProps) {
  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={activo}
        aria-label={etiquetaAria}
        aria-disabled={disabled || undefined}
        disabled={disabled}
        onClick={() => onCambiar(!activo)}
        className={`min-h-[44px] px-0.5 inline-flex items-center bg-transparent border-0 ${
          disabled ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <span aria-hidden="true" className={clasePistaInterruptor(activo, disabled)}>
          <span className={clasePerillaInterruptor(activo)} />
        </span>
      </button>
      {(textoVisible || textoOculto) && (
        <span
          className={`text-secundario whitespace-nowrap ${
            activo ? 'text-tinta font-semibold' : 'text-tinta-2 font-medium'
          }`}
        >
          {activo ? textoVisible : textoOculto}
        </span>
      )}
    </div>
  );
}
