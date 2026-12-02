'use client';

import React, { useRef } from 'react';
import { PESTANAS_VITRINA, type PestanaVitrina } from '@/lib/vitrina/panel';

// Control segmentado táctil de las 3 pestañas de «Vitrina y pedidos»
// (Figma «Pestañas de Vitrina»): cápsula Cielo Cobalto y pestaña activa en
// Cobalto Estudio con labio táctil inferior y texto blanco. En móvil 390px
// corre en 1 sola fila con scroll horizontal sin desborde.

const FOCO_VISIBLE =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function idPestanaVitrina(pestana: PestanaVitrina): string {
  return `vitrina-pestana-${pestana}`;
}

export function idPanelVitrina(pestana: PestanaVitrina): string {
  return `vitrina-panel-${pestana}`;
}

export default function PestanasVitrina({
  activa,
  onCambiar,
  soloPedidos = false,
}: {
  activa: PestanaVitrina;
  onCambiar: (pestana: PestanaVitrina) => void;
  soloPedidos?: boolean;
}) {
  const botones = useRef<Array<HTMLButtonElement | null>>([]);
  const pestanas = soloPedidos ? PESTANAS_VITRINA.slice(0, 1) : PESTANAS_VITRINA;

  const irA = (indice: number) => {
    const total = pestanas.length;
    const destino = (indice + total) % total;
    onCambiar(pestanas[destino].key);
    botones.current[destino]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Secciones de Vitrina y pedidos"
      className="flex gap-1 p-1 rounded-full bg-cielo overflow-x-auto v-noscroll max-w-full"
    >
      {pestanas.map((pestana, indice) => {
        const activo = pestana.key === activa;
        return (
          <button
            key={pestana.key}
            ref={(el) => {
              botones.current[indice] = el;
            }}
            type="button"
            role="tab"
            id={idPestanaVitrina(pestana.key)}
            aria-selected={activo}
            aria-controls={activo ? idPanelVitrina(pestana.key) : undefined}
            tabIndex={activo ? 0 : -1}
            onClick={() => onCambiar(pestana.key)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') irA(indice + 1);
              else if (e.key === 'ArrowLeft') irA(indice - 1);
              else if (e.key === 'Home') irA(0);
              else if (e.key === 'End') irA(pestanas.length - 1);
              else return;
              e.preventDefault();
            }}
            className={`shrink-0 lg:flex-1 h-9 px-4 rounded-full text-[13px] leading-none whitespace-nowrap cursor-pointer transition-colors ${FOCO_VISIBLE} ${
              activo
                ? 'tactil bg-primary border-primary-lip text-primary-fg font-semibold hover:bg-primary-hover'
                : 'bg-transparent border-0 text-ink-muted font-medium hover:text-ink'
            }`}
          >
            {pestana.label}
          </button>
        );
      })}
    </div>
  );
}
