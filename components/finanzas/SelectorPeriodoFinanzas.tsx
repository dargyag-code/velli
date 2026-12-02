'use client';

import React from 'react';
import { OPCIONES_PERIODO_REPORTES, type PeriodoReportes } from '@/lib/reportes/periodos';

// Selector de periodo (Figma «Periodo financiero»): píldora crema con borde y
// la opción activa en Obsidiana con texto blanco.

export default function SelectorPeriodoFinanzas({
  periodo,
  onCambiar,
}: {
  periodo: PeriodoReportes;
  onCambiar: (periodo: PeriodoReportes) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Periodo"
      className="flex w-full sm:w-auto sm:inline-flex items-center gap-1 p-1 rounded-full bg-crema border-[1.5px] border-border"
    >
      {OPCIONES_PERIODO_REPORTES.map((opcion) => {
        const activo = periodo === opcion.key;
        return (
          <button
            key={opcion.key}
            type="button"
            onClick={() => onCambiar(opcion.key)}
            aria-pressed={activo}
            className={`flex-1 sm:flex-none h-8 px-3.5 rounded-full border-0 text-xs leading-none whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              activo
                ? 'bg-ink text-white font-semibold'
                : 'bg-transparent text-ink-muted font-medium hover:text-ink'
            }`}
          >
            {opcion.label}
          </button>
        );
      })}
    </div>
  );
}
