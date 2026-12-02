'use client';

import React, { useRef } from 'react';
import { PESTANAS_FINANZAS, type PestanaFinanzas } from '@/lib/reportes/finanzas';

// Pestañas de sub-sección de Finanzas · Dirección «Aire» (`DESIGN.md` §5.2 y §5.7):
// subrayado coral de 2px (`border-coral`) en la pestaña activa sobre divisor
// `border-b border-borde`, con objetivo táctil ≥ 44px y navegación por flechas.

const FOCO_VISIBLE =
  'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-tinta';

export function idPestanaFinanzas(pestana: PestanaFinanzas): string {
  return `finanzas-pestana-${pestana}`;
}

export function idPanelFinanzas(pestana: PestanaFinanzas): string {
  return `finanzas-panel-${pestana}`;
}

export default function PestanasFinanzas({
  activa,
  onCambiar,
}: {
  activa: PestanaFinanzas;
  onCambiar: (pestana: PestanaFinanzas) => void;
}) {
  const botones = useRef<Array<HTMLButtonElement | null>>([]);

  const irA = (indice: number) => {
    const total = PESTANAS_FINANZAS.length;
    const destino = (indice + total) % total;
    onCambiar(PESTANAS_FINANZAS[destino].key);
    botones.current[destino]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Secciones de Finanzas"
      className="flex items-stretch gap-5 sm:gap-7 border-b border-borde overflow-x-auto v-noscroll"
    >
      {PESTANAS_FINANZAS.map((pestana, indice) => {
        const activo = pestana.key === activa;
        return (
          <button
            key={pestana.key}
            ref={(el) => {
              botones.current[indice] = el;
            }}
            type="button"
            role="tab"
            id={idPestanaFinanzas(pestana.key)}
            aria-selected={activo}
            aria-controls={activo ? idPanelFinanzas(pestana.key) : undefined}
            tabIndex={activo ? 0 : -1}
            onClick={() => onCambiar(pestana.key)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') irA(indice + 1);
              else if (e.key === 'ArrowLeft') irA(indice - 1);
              else if (e.key === 'Home') irA(0);
              else if (e.key === 'End') irA(PESTANAS_FINANZAS.length - 1);
              else return;
              e.preventDefault();
            }}
            className={`shrink-0 min-h-[44px] h-11 px-1 -mb-px bg-transparent border-0 border-b-2 text-secundario whitespace-nowrap cursor-pointer transition-colors ${FOCO_VISIBLE} ${
              activo
                ? 'border-coral text-tinta font-semibold'
                : 'border-transparent text-tinta-2 font-medium hover:text-tinta'
            }`}
          >
            {pestana.label}
          </button>
        );
      })}
    </div>
  );
}
