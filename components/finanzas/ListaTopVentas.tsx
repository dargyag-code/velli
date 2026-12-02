import React from 'react';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import type { ItemTopVentas } from '@/lib/reportes/finanzas';

// «Top 5 servicios y productos» (Figma, Finanzas · Resumen): barras gruesas
// de 8px tipo swatch sobre un carril neutro, Cobalto para servicios y Rosa
// Esmalte para tienda, con el monto alineado a la derecha.

export default function ListaTopVentas({
  items,
  className = '',
}: {
  items: readonly ItemTopVentas[];
  className?: string;
}) {
  const maximo = items[0]?.totalCop || 1;

  return (
    <article
      className={`rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6 flex flex-col gap-4 min-w-0 ${className}`}
    >
      <h2 className="m-0 text-lg font-bold leading-tight text-ink">Top 5 servicios y productos</h2>

      {items.length === 0 ? (
        <p className="m-0 text-xs font-medium text-ink-muted">
          Cuando cobres servicios o ventas de tienda, aquí verás lo que más vende el estudio.
        </p>
      ) : (
        <ol className="m-0 p-0 list-none flex flex-col gap-3.5">
          {items.map((item) => (
            <li key={item.clave} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-[13px] leading-tight">
                <span className="min-w-0 truncate font-medium text-ink">
                  {item.nombre}
                  {item.tipo === 'tienda' && <span className="text-ink-muted"> · Tienda</span>}
                </span>
                <span className="shrink-0 font-bold text-ink tabular-nums">
                  {formatearPrecioCop(item.totalCop)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
                <div
                  className={`h-full rounded-full ${item.tipo === 'servicio' ? 'bg-primary' : 'bg-rosa'}`}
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
