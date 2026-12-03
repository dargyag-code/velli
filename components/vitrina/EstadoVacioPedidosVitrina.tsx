'use client';

import React from 'react';
import { Share2 } from 'lucide-react';
import { CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO } from '@/components/aire/clases';

export interface EstadoVacioPedidosVitrinaProps {
  tieneFiltrosActivos?: boolean;
  onCompartirVitrina: () => void;
  onLimpiarFiltros?: () => void;
}

/**
 * Estado vacío de pedidos · Dirección «Aire» (DESIGN.md §8): bloque bento con
 * la mascota recoloreada (96 px en móvil y 120 px en escritorio), una frase en
 * tinta y una sola acción coral, «Compartir mi vitrina».
 */
export default function EstadoVacioPedidosVitrina({
  tieneFiltrosActivos = false,
  onCompartirVitrina,
  onLimpiarFiltros,
}: EstadoVacioPedidosVitrinaProps) {
  return (
    <section className="bg-bento rounded-bento border border-borde px-6 py-12 sm:py-14 text-center flex flex-col items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/illustrations/veli-gato-relajado.svg"
        alt=""
        aria-hidden="true"
        width={120}
        height={113}
        className="w-24 sm:w-[120px] h-auto mx-auto mb-6 block select-none fade-in"
      />

      <h2 className="m-0 text-titulo-seccion text-tinta max-w-xl">
        {tieneFiltrosActivos
          ? 'No hay pedidos en este filtro'
          : 'Todavía no tienes pedidos'}
      </h2>

      <p className="mt-2 mb-0 text-secundario text-tinta-2 max-w-md">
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

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {tieneFiltrosActivos && onLimpiarFiltros && (
          <button type="button" onClick={onLimpiarFiltros} className={CLASE_BOTON_SECUNDARIO}>
            Ver todos los pedidos
          </button>
        )}
        <button
          type="button"
          onClick={onCompartirVitrina}
          className={`${CLASE_BOTON_PRIMARIO} min-w-[220px]`}
        >
          <Share2 size={18} aria-hidden="true" />
          <span>Compartir mi vitrina</span>
        </button>
      </div>
    </section>
  );
}
