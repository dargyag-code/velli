'use client';

import React, { useState } from 'react';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import { contarConPlural } from '@/lib/utils';

export interface ItemBarraEspecialista {
  clave: string;
  nombre: string;
  serviciosCerrados: number;
  totalFacturado: number;
}

// «Ingresos por especialista» · Dirección «Aire» (`DESIGN.md` §2.4 y §5.7):
// barras horizontales en un solo tono azul (`bg-serie-1`), NUNCA coloreando cada
// especialista con un color distinto en gráficos financieros, ordenadas de mayor
// a menor, con leyenda y botón «Ver tabla» (≥44px).

export default function GraficaBarrasEspecialistas({
  items,
  className = '',
}: {
  items: readonly ItemBarraEspecialista[];
  className?: string;
}) {
  const [verTabla, setVerTabla] = useState(false);
  const ordenados = [...items]
    .filter((i) => i.totalFacturado > 0)
    .sort((a, b) => b.totalFacturado - a.totalFacturado);
  const maximo = ordenados[0]?.totalFacturado || 1;

  if (ordenados.length === 0) return null;

  return (
    <article
      className={`rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 flex flex-col gap-4 min-w-0 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
            Ingresos por especialista
          </h2>
          <span className="inline-flex items-center gap-1.5 text-leyenda text-tinta-2">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-1 shrink-0" />
            Ventas generadas en servicios · COP
          </span>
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
                <th scope="col" className="py-2 pr-3 font-semibold">Especialista</th>
                <th scope="col" className="py-2 px-3 font-semibold text-right">Atenciones</th>
                <th scope="col" className="py-2 pl-3 font-semibold text-right">Facturado</th>
              </tr>
            </thead>
            <tbody>
              {ordenados.map((item) => (
                <tr key={item.clave} className="h-12 border-b border-borde hover:bg-bento">
                  <td className="py-2 pr-3 text-secundario font-medium text-tinta truncate max-w-[200px]">
                    {item.nombre}
                  </td>
                  <td className="py-2 px-3 text-secundario text-tinta-2 tabular-nums text-right">
                    {item.serviciosCerrados}
                  </td>
                  <td className="py-2 pl-3 text-secundario font-semibold text-tinta tabular-nums text-right whitespace-nowrap">
                    {formatearPrecioCop(item.totalFacturado)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ol className="m-0 p-0 list-none flex flex-col gap-3.5">
          {ordenados.map((item) => (
            <li key={item.clave} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-secundario leading-tight">
                <span className="min-w-0 truncate font-medium text-tinta">
                  {item.nombre}{' '}
                  <span className="text-leyenda text-tinta-2 tabular-nums">
                    · {contarConPlural(item.serviciosCerrados, 'atención', 'atenciones')}
                  </span>
                </span>
                <span className="shrink-0 font-semibold text-tinta tabular-nums">
                  {formatearPrecioCop(item.totalFacturado)}
                </span>
              </div>
              <div className="h-3 rounded-r-[4px] bg-neutro overflow-hidden">
                <div
                  className="h-full rounded-r-[4px] rounded-l-none bg-serie-1"
                  style={{
                    width: `${Math.max(6, Math.round((item.totalFacturado / maximo) * 100))}%`,
                  }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
