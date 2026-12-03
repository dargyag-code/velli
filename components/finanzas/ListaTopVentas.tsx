'use client';

import React, { useState } from 'react';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import type { ItemTopVentas } from '@/lib/reportes/finanzas';

// «Top 5 servicios y productos» · Dirección «Aire» (`DESIGN.md` §2.4 y §5.7):
// barras horizontales en un solo tono azul (`bg-serie-1`) sobre pista `bg-neutro`,
// ordenadas de mayor a menor, redondeadas 4px únicamente en el extremo derecho
// del dato (`rounded-r-[4px]`), con leyenda y botón «Ver tabla» (≥44px).

export default function ListaTopVentas({
  items,
  className = '',
}: {
  items: readonly ItemTopVentas[];
  className?: string;
}) {
  const [verTabla, setVerTabla] = useState(false);
  const maximo = items[0]?.totalCop || 1;

  return (
    <article
      className={`rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 flex flex-col gap-4 min-w-0 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
            Top 5 servicios y productos
          </h2>
          <span className="inline-flex items-center gap-1.5 text-leyenda text-tinta-2">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-1 shrink-0" />
            Facturado en COP (mayor a menor)
          </span>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setVerTabla((v) => !v)}
            aria-pressed={verTabla}
            className="min-h-[44px] h-11 px-3 rounded-control bg-lienzo hover:bg-bento border border-borde-control font-sans text-secundario font-medium text-tinta cursor-pointer transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta"
          >
            {verTabla ? 'Ver gráfico' : 'Ver tabla'}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="m-0 text-secundario text-tinta-2">
          Cuando cobres servicios o ventas de tienda, aquí verás lo que más vende el estudio.
        </p>
      ) : verTabla ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="h-10 border-b border-borde text-etiqueta text-tinta-2">
                <th scope="col" className="py-2 pr-3 font-semibold">Concepto</th>
                <th scope="col" className="py-2 px-2 font-semibold">Canal</th>
                <th scope="col" className="py-2 pl-3 font-semibold text-right">Facturado</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.clave} className="h-12 border-b border-borde hover:bg-bento">
                  <td className="py-2 pr-3 text-secundario text-tinta truncate max-w-[180px]">
                    {item.nombre}
                  </td>
                  <td className="py-2 px-2 text-leyenda text-tinta-2">
                    {item.tipo === 'servicio' ? 'Servicio' : 'Tienda'}
                  </td>
                  <td className="py-2 pl-3 text-secundario font-semibold text-tinta tabular-nums text-right whitespace-nowrap">
                    {formatearPrecioCop(item.totalCop)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ol className="m-0 p-0 list-none flex flex-col gap-3.5">
          {items.map((item) => (
            <li key={item.clave} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-secundario leading-tight">
                <span className="min-w-0 truncate font-medium text-tinta">
                  {item.nombre}
                  {item.tipo === 'tienda' && <span className="text-tinta-2"> · Tienda</span>}
                </span>
                <span className="shrink-0 font-semibold text-tinta tabular-nums">
                  {formatearPrecioCop(item.totalCop)}
                </span>
              </div>
              <div className="h-3 rounded-r-[4px] bg-neutro overflow-hidden">
                <div
                  className="h-full rounded-r-[4px] rounded-l-none bg-serie-1"
                  style={{ width: `${Math.max(6, Math.round((item.totalCop / maximo) * 100))}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
