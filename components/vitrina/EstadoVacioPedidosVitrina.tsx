'use client';

import React from 'react';

const FOCO_VISIBLE =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export interface EstadoVacioPedidosVitrinaProps {
  tieneFiltrosActivos?: boolean;
  onCompartirVitrina: () => void;
  onLimpiarFiltros?: () => void;
}

export default function EstadoVacioPedidosVitrina({
  tieneFiltrosActivos = false,
  onCompartirVitrina,
  onLimpiarFiltros,
}: EstadoVacioPedidosVitrinaProps) {
  return (
    <section className="bg-surface rounded-bento border-[1.5px] border-border px-6 py-14 sm:py-16 text-center flex flex-col items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/illustrations/veli-gato-relajado.svg"
        alt=""
        aria-hidden="true"
        width={166}
        height={157}
        className="mx-auto mb-6 block select-none"
      />

      <h2 className="m-0 font-display text-[24px] sm:text-[28px] font-extrabold leading-[1.25] tracking-[-0.02em] text-ink max-w-xl">
        {tieneFiltrosActivos
          ? 'No hay pedidos en este filtro'
          : 'Todavía no tienes pedidos'}
      </h2>

      <p className="mt-2.5 mb-0 font-sans text-sm sm:text-[15px] font-medium leading-[1.45] text-ink-muted max-w-md">
        {tieneFiltrosActivos ? (
          'Prueba con otro estado o limpia la búsqueda para ver todas tus solicitudes.'
        ) : (
          <>
            Comparte tu vitrina para que tus clientes la conozcan.
            <br />
            Tus pedidos aparecerán aquí.
          </>
        )}
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        {tieneFiltrosActivos && onLimpiarFiltros ? (
          <>
            <button
              type="button"
              onClick={onLimpiarFiltros}
              className={`h-11 px-6 rounded-full bg-surface hover:bg-surface-subtle border-[1.5px] border-border font-sans text-sm font-semibold text-ink cursor-pointer transition-colors ${FOCO_VISIBLE}`}
            >
              Ver todos los pedidos
            </button>
            <button
              type="button"
              onClick={onCompartirVitrina}
              className={`tactil h-11 px-6 rounded-full bg-primary hover:bg-primary-hover border-primary-lip font-sans text-sm font-bold text-primary-fg cursor-pointer ${FOCO_VISIBLE}`}
            >
              Compartir mi vitrina
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onCompartirVitrina}
            className={`tactil h-12 px-8 min-w-[220px] rounded-full bg-primary hover:bg-primary-hover border-primary-lip font-sans text-[15px] font-bold text-primary-fg inline-flex items-center justify-center cursor-pointer ${FOCO_VISIBLE}`}
          >
            Compartir mi vitrina
          </button>
        )}
      </div>
    </section>
  );
}
