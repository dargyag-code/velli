'use client';
// ══════════════════════════════════════════════════════════════════════════
// R5 · Canas «más del 50 %». El asistente guarda ese tramo, que abarca dos
// de CO-05: 1/2 tubo de serie natural (50–75 %) o 3/4 con el oxidante
// bloqueado a 20 vol (75–100 %). La estilista elige con un toque; mientras no
// elija, la calculadora no muestra guía ni fórmula.
//
// Dirección «Aire» (DESIGN.md §5.3): grilla 2×2 sin partir porcentajes en dos
// líneas (`whitespace-nowrap`); activo en `bg-neutro border-borde-control`.
// ══════════════════════════════════════════════════════════════════════════

import { TriangleAlert } from 'lucide-react';
import { PORCENTAJE_CANAS_POR_TRAMO } from '@/lib/color/integracion';

const TRAMOS: { v: number; label: string }[] = [
  { v: PORCENTAJE_CANAS_POR_TRAMO.entre_50_75, label: '50–75%' },
  { v: PORCENTAJE_CANAS_POR_TRAMO.mas_75, label: '75–100%' },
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
      <span id="tramo-canas" className="block text-etiqueta font-semibold text-tinta">
        Desempate clínico de canas
      </span>
      <p
        className={`m-0 mt-0.5 mb-2 flex items-start gap-1.5 text-leyenda ${
          pendiente ? 'text-aviso' : 'text-tinta-2'
        }`}
      >
        {pendiente && <TriangleAlert size={14} aria-hidden="true" className="shrink-0 mt-0.5" />}
        <span>
          {pendiente
            ? 'El diagnóstico indica «más del 50%». Elige el tramo exacto.'
            : 'Tramo de canas confirmado para cobertura.'}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {TRAMOS.map(({ v, label }) => {
          const on = valor === v;
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(v)}
              className={`min-h-[44px] px-2.5 py-1.5 rounded-control border text-etiqueta tabular-nums whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                on
                  ? 'bg-neutro border-borde-control text-tinta font-semibold'
                  : 'bg-bento border-transparent text-tinta-2 font-medium hover:bg-neutro hover:text-tinta'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
