'use client';

import React from 'react';

const FOCO_VISIBLE =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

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
        disabled={disabled}
        onClick={() => onCambiar(!activo)}
        className={`relative inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full p-[3px] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${FOCO_VISIBLE} ${
          activo
            ? 'tactil bg-primary border-primary-lip'
            : 'bg-surface-subtle border-[1.5px] border-border'
        }`}
      >
        <span
          aria-hidden="true"
          className={`block h-5 w-5 rounded-full bg-surface transition-transform duration-150 ${
            activo ? 'translate-x-[18px]' : 'translate-x-0'
          }`}
        />
      </button>
      {(textoVisible || textoOculto) && (
        <span
          className={`text-xs font-semibold whitespace-nowrap ${
            activo ? 'text-cielo-ink' : 'text-ink-muted'
          }`}
        >
          {activo ? textoVisible : textoOculto}
        </span>
      )}
    </div>
  );
}
