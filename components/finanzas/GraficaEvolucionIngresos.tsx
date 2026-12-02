import React from 'react';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import { formatearCopCompacto, type EvolucionIngresos } from '@/lib/reportes/finanzas';

// «Evolución de ingresos» (Figma, Finanzas · Resumen): barras redondeadas en
// azul lavanda, el tramo más alto en Cobalto con su monto en una etiqueta
// Lima (texto en tinta) y el total del periodo al pie.

const ALTO_BARRAS = 140; // px del área de barras (sin la etiqueta del pico)

export default function GraficaEvolucionIngresos({
  evolucion,
  cargando = false,
  className = '',
}: {
  evolucion: EvolucionIngresos;
  cargando?: boolean;
  className?: string;
}) {
  const { tramos, totalCop, indicePico, escalaCop } = evolucion;
  const sinIngresos = !cargando && totalCop === 0;
  const alto = (valor: number) =>
    escalaCop > 0 && valor > 0 ? Math.max(4, Math.round((valor / escalaCop) * ALTO_BARRAS)) : 0;

  return (
    <article
      className={`rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6 flex flex-col gap-3 min-w-0 ${className}`}
    >
      <h2 className="m-0 text-lg font-bold leading-tight text-ink">Evolución de ingresos</h2>

      <div className="flex gap-3">
        <div
          aria-hidden="true"
          className="flex flex-col justify-between pt-6 text-[11px] leading-none text-ink-muted tabular-nums shrink-0"
          style={{ height: ALTO_BARRAS + 24 }}
        >
          <span>{formatearCopCompacto(escalaCop)}</span>
          <span>{formatearCopCompacto(escalaCop / 2)}</span>
          <span>$0</span>
        </div>

        <div className="relative flex-1 min-w-0" style={{ height: ALTO_BARRAS + 24 }}>
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 flex flex-col justify-between" style={{ height: ALTO_BARRAS }}>
            <span className="block border-t border-dashed border-border" />
            <span className="block border-t border-dashed border-border" />
            <span className="block border-t border-border" />
          </div>

          <ol className="relative m-0 p-0 list-none h-full flex items-end gap-2 sm:gap-3">
            {tramos.map((tramo, i) => {
              const esPico = i === indicePico;
              return (
                <li key={tramo.clave} className="flex-1 min-w-0 h-full flex flex-col items-center justify-end">
                  <span className="sr-only">
                    {tramo.etiqueta}: {formatearPrecioCop(tramo.totalCop)}
                  </span>
                  {esPico && !cargando && (
                    <span
                      aria-hidden="true"
                      className="mb-1.5 px-2 py-0.5 rounded-full bg-lima text-ink text-[11px] font-bold leading-tight tabular-nums whitespace-nowrap"
                    >
                      {formatearPrecioCop(tramo.totalCop)}
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className={`block w-full max-w-11 rounded-[10px] transition-[height] duration-200 ${
                      esPico ? 'bg-primary' : 'bg-lavanda'
                    }`}
                    style={{ height: cargando ? 0 : alto(tramo.totalCop) }}
                  />
                </li>
              );
            })}
          </ol>

          {sinIngresos && (
            <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 m-0 text-center text-xs font-medium text-ink-muted">
              Aún no hay cobros en este periodo
            </p>
          )}
        </div>
      </div>

      <div aria-hidden="true" className="flex gap-3">
        <span className="shrink-0 invisible text-[11px] tabular-nums">{formatearCopCompacto(escalaCop)}</span>
        <div className="flex-1 min-w-0 flex gap-2 sm:gap-3">
          {tramos.map((tramo) => (
            <span
              key={tramo.clave}
              className="flex-1 min-w-0 text-center text-[10px] sm:text-[11px] leading-none text-ink-muted tabular-nums truncate"
            >
              {tramo.etiqueta}
            </span>
          ))}
        </div>
      </div>

      <p className="m-0 text-xs text-ink-muted tabular-nums">
        Total del periodo: {cargando ? '…' : formatearPrecioCop(totalCop)} · COP
      </p>
    </article>
  );
}
