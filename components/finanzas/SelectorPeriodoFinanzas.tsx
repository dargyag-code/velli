'use client';

import React from 'react';
import { OPCIONES_PERIODO_REPORTES, type PeriodoReportes } from '@/lib/reportes/periodos';

// Selector de periodo financiero · Dirección «Aire» (`DESIGN.md` §5.2 y §5.7):
// control segmentado sobre `bg-neutro` con opción activa en `bg-lienzo border-borde-control`
// y objetivo táctil ≥ 44px.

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
      className="flex w-full sm:w-auto sm:inline-flex items-center gap-1 p-1 rounded-control bg-neutro overflow-x-auto v-noscroll"
    >
      {OPCIONES_PERIODO_REPORTES.map((opcion) => {
        const activo = periodo === opcion.key;
        return (
          <button
            key={opcion.key}
            type="button"
            onClick={() => onCambiar(opcion.key)}
            aria-pressed={activo}
            className={`flex-1 sm:flex-none min-h-[44px] h-11 px-3.5 rounded-control text-secundario leading-none whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta ${
              activo
                ? 'bg-lienzo border border-borde-control text-tinta font-semibold'
                : 'bg-transparent border border-transparent text-tinta-2 font-medium hover:text-tinta'
            }`}
          >
            {opcion.label}
          </button>
        );
      })}
    </div>
  );
}
