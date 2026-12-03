'use client';

import React, { useRef } from 'react';
import { PESTANAS_VITRINA, type PestanaVitrina } from '@/lib/vitrina/panel';
import { clasePestanaSubrayada } from '@/components/aire/clases';

// Pestañas de «Vitrina y pedidos» · Dirección «Aire» (DESIGN.md §5.7 y §5.9):
// subrayado de 2 px coral en la activa (texto tinta 600) e inactivas en
// `tinta-2` 500 sobre una línea base de 1 px. En móvil 390 px corren en una
// sola fila con scroll horizontal sin desborde.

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
      className="flex gap-6 border-b border-borde overflow-x-auto v-noscroll max-w-full"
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
            className={`shrink-0 border-x-0 border-t-0 ${clasePestanaSubrayada(activo)}`}
          >
            {pestana.label}
          </button>
        );
      })}
    </div>
  );
}
