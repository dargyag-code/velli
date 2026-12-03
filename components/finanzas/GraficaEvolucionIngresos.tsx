'use client';

import React, { useState } from 'react';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import {
  escalaGraficaCop,
  formatearCopCompacto,
  type EvolucionIngresos,
} from '@/lib/reportes/finanzas';

// «Evolución de ingresos» · Dirección «Aire» (`DESIGN.md` §2.4 y §5.7):
// tarjeta blanca con borde de 1px, barras de máximo 24px (`max-w-6`) redondeadas
// 4px solo en el extremo del dato (`rounded-t-[4px]`), grilla entera `1px border-borde`
// (nunca punteada), línea base `1px border-eje`, leyenda y botón «Ver tabla» (≥44px).

const ALTO_BARRAS = 160;

export default function GraficaEvolucionIngresos({
  evolucion,
  costosPorTramo,
  cargando = false,
  className = '',
}: {
  evolucion: EvolucionIngresos;
  /** Segunda serie opcional (insumos + comisiones del tramo) para comparar Ingresos vs. costos. */
  costosPorTramo?: readonly number[];
  cargando?: boolean;
  className?: string;
}) {
  const [verTabla, setVerTabla] = useState(false);
  const { tramos, totalCop } = evolucion;
  const mostrarCostos =
    Array.isArray(costosPorTramo) &&
    costosPorTramo.length === tramos.length &&
    costosPorTramo.some((v) => v > 0);

  const maximoCombinado = tramos.reduce((max, t, idx) => {
    const costo = mostrarCostos ? costosPorTramo[idx] ?? 0 : 0;
    return Math.max(max, t.totalCop, costo);
  }, 0);
  const escala = mostrarCostos ? escalaGraficaCop(maximoCombinado) : evolucion.escalaCop;
  const totalCostos = mostrarCostos
    ? costosPorTramo.reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0)
    : 0;

  const sinIngresos = !cargando && totalCop === 0 && totalCostos === 0;
  const alto = (valor: number) =>
    escala > 0 && valor > 0 ? Math.max(4, Math.round((valor / escala) * ALTO_BARRAS)) : 0;

  return (
    <article
      className={`rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 flex flex-col gap-4 min-w-0 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
            Evolución de ingresos
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-leyenda text-tinta-2">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-1 shrink-0" />
              Ingresos cobrados
            </span>
            {mostrarCostos && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-2 shrink-0" />
                Insumos y comisiones
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setVerTabla((v) => !v)}
          aria-pressed={verTabla}
          className="min-h-[44px] h-11 px-3 rounded-control bg-lienzo hover:bg-bento border border-borde-control font-sans text-secundario font-medium text-tinta cursor-pointer transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta"
        >
          {verTabla ? 'Ver gráfico' : 'Ver tabla'}
        </button>
      </div>

      {verTabla ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="h-10 border-b border-borde text-etiqueta text-tinta-2">
                <th scope="col" className="py-2 pr-3 font-semibold">Tramo</th>
                <th scope="col" className="py-2 px-3 font-semibold text-right">Ingresos cobrados</th>
                {mostrarCostos && (
                  <th scope="col" className="py-2 pl-3 font-semibold text-right">Insumos y comisiones</th>
                )}
              </tr>
            </thead>
            <tbody>
              {tramos.map((tramo, idx) => (
                <tr key={tramo.clave} className="h-12 border-b border-borde hover:bg-bento">
                  <td className="py-2 pr-3 text-secundario text-tinta tabular-nums">
                    {tramo.etiqueta}
                  </td>
                  <td className="py-2 px-3 text-secundario font-semibold text-tinta tabular-nums text-right">
                    {formatearPrecioCop(tramo.totalCop)}
                  </td>
                  {mostrarCostos && (
                    <td className="py-2 pl-3 text-secundario text-tinta tabular-nums text-right">
                      {formatearPrecioCop(costosPorTramo[idx] ?? 0)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="flex gap-3">
            <div
              aria-hidden="true"
              className="flex flex-col justify-between pt-2 text-leyenda leading-none text-tinta-2 tabular-nums shrink-0 text-right"
              style={{ height: ALTO_BARRAS + 8 }}
            >
              <span>{formatearCopCompacto(escala)}</span>
              <span>{formatearCopCompacto(escala / 2)}</span>
              <span>$0</span>
            </div>

            <div className="relative flex-1 min-w-0" style={{ height: ALTO_BARRAS + 8 }}>
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 flex flex-col justify-between"
                style={{ height: ALTO_BARRAS }}
              >
                <span className="block border-t border-borde" />
                <span className="block border-t border-borde" />
                <span className="block border-t border-eje" />
              </div>

              <ol className="relative m-0 p-0 list-none h-full flex items-end gap-2 sm:gap-3">
                {tramos.map((tramo, i) => {
                  const costoTramo = mostrarCostos ? costosPorTramo[i] ?? 0 : 0;
                  return (
                    <li
                      key={tramo.clave}
                      className="flex-1 min-w-0 h-full flex items-end justify-center gap-0.5"
                    >
                      <span className="sr-only">
                        {tramo.etiqueta}: {formatearPrecioCop(tramo.totalCop)}
                        {mostrarCostos ? ` · Costos ${formatearPrecioCop(costoTramo)}` : ''}
                      </span>
                      <span
                        aria-hidden="true"
                        title={`${tramo.etiqueta}: ${formatearPrecioCop(tramo.totalCop)}`}
                        className="block w-full max-w-6 rounded-t-[4px] rounded-b-none bg-serie-1 transition-[height] duration-150"
                        style={{ height: cargando ? 0 : alto(tramo.totalCop) }}
                      />
                      {mostrarCostos && (
                        <span
                          aria-hidden="true"
                          title={`${tramo.etiqueta} (insumos y comisiones): ${formatearPrecioCop(costoTramo)}`}
                          className="block w-full max-w-6 rounded-t-[4px] rounded-b-none bg-serie-2 transition-[height] duration-150"
                          style={{ height: cargando ? 0 : alto(costoTramo) }}
                        />
                      )}
                    </li>
                  );
                })}
              </ol>

              {sinIngresos && (
                <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 m-0 text-center text-secundario text-tinta-2">
                  Aún no hay cobros en este periodo
                </p>
              )}
            </div>
          </div>

          <div aria-hidden="true" className="flex gap-3">
            <span className="shrink-0 invisible text-leyenda tabular-nums">
              {formatearCopCompacto(escala)}
            </span>
            <div className="flex-1 min-w-0 flex gap-2 sm:gap-3">
              {tramos.map((tramo) => (
                <span
                  key={tramo.clave}
                  className="flex-1 min-w-0 text-center text-leyenda leading-none text-tinta-2 tabular-nums truncate"
                >
                  {tramo.etiqueta}
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      <p className="m-0 text-leyenda text-tinta-2 tabular-nums">
        Total del periodo: {cargando ? '…' : formatearPrecioCop(totalCop)} · COP
      </p>
    </article>
  );
}
