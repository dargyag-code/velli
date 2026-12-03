'use client';
// ══════════════════════════════════════════════════════════════════════════
// R5 · Canas «más del 50 %». El asistente guarda ese tramo, que abarca dos
// de CO-05: 1/2 tubo de serie natural (50–75 %) o 3/4 con el oxidante
// bloqueado a 20 vol (75–100 %). La estilista elige con un toque; mientras no
// elija, la calculadora no muestra guía ni fórmula.
//
// Dirección «Aire» (DESIGN.md §5.3): control segmentado sobre pista neutro;
// mientras falta el tramo, el aviso va en tinte de aviso con `TriangleAlert`.
// ══════════════════════════════════════════════════════════════════════════

import { TriangleAlert } from 'lucide-react';
import { PORCENTAJE_CANAS_POR_TRAMO } from '@/lib/color/integracion';
import { claseSegmento } from '@/components/aire/clases';

const TRAMOS: { v: number; label: string }[] = [
  { v: PORCENTAJE_CANAS_POR_TRAMO.entre_50_75, label: 'Entre 50 y 75 %' },
  { v: PORCENTAJE_CANAS_POR_TRAMO.mas_75, label: 'Más del 75 %' },
];

export default function SelectorTramoCanas({
  valor,
  onChange,
}: {
  valor: number | null;
  onChange: (v: number) => void;
}) {
  const pendiente = valor === null;
  return (
    <div role="group" aria-labelledby="tramo-canas">
      <span id="tramo-canas" className="block text-secundario font-semibold text-tinta">
        Porcentaje de canas
      </span>
      <p
        className={`m-0 mt-1 mb-2 flex items-start gap-1.5 text-secundario ${
          pendiente ? 'text-aviso' : 'text-tinta-2'
        }`}
      >
        {pendiente && <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />}
        <span>
          {pendiente
            ? 'El diagnóstico indica «más del 50 %». Elige el tramo exacto para calcular la cobertura.'
            : 'Tramo de canas seleccionado para calcular la cobertura.'}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-1 p-1 rounded-control bg-neutro">
        {TRAMOS.map(({ v, label }) => {
          const on = valor === v;
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(v)}
              className={`tabular-nums ${claseSegmento(on)}`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
