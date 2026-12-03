'use client';

// ══════════════════════════════════════════════════════════════════════════
// FilterBar · buscador + control segmentado + píldoras de categoría
//
// Dirección «Aire» (DESIGN.md §5.3 y §5.9): buscador de 48 px en móvil y
// 44 px en escritorio con texto de 16 px y borde `borde-control`; segmentado
// sobre pista neutro con segmento activo blanco; píldoras de categoría de
// 44 px marcadas en tinta (nunca coral ni Cobalto). Es controlada: quien la
// usa guarda el texto y la selección y decide cómo filtrar.
// ══════════════════════════════════════════════════════════════════════════

import React from 'react';
import { Search, X } from 'lucide-react';
import { claseChipFiltroCompacto, claseChipOpcion, claseSegmento } from '@/components/aire/clases';

export interface OpcionFiltro<T extends string = string> {
  readonly id: T;
  readonly etiqueta: string;
  /** Cantidad de elementos de la opción; se muestra junto a la etiqueta. */
  readonly conteo?: number;
}

export interface FilterBarProps<
  TSegmento extends string = string,
  TCategoria extends string = string,
> {
  busqueda: string;
  onBusquedaChange: (valor: string) => void;
  placeholder: string;
  /** Nombre accesible del buscador. Por defecto, el placeholder. */
  etiquetaBusqueda?: string;
  /** Acciones al final del buscador, por ejemplo "Ordenar". */
  acciones?: React.ReactNode;
  segmentos?: readonly OpcionFiltro<TSegmento>[];
  segmentoActivo?: TSegmento;
  onSegmentoChange?: (id: TSegmento) => void;
  etiquetaSegmentos?: string;
  categorias?: readonly OpcionFiltro<TCategoria>[];
  categoriaActiva?: TCategoria;
  onCategoriaChange?: (id: TCategoria) => void;
  etiquetaCategorias?: string;
  /** Barra horizontal densa (buscador `h-11` / `lg:h-10` + chips en neutro sin píldoras negras). */
  compacta?: boolean;
  className?: string;
}

export default function FilterBar<
  TSegmento extends string = string,
  TCategoria extends string = string,
>({
  busqueda,
  onBusquedaChange,
  placeholder,
  etiquetaBusqueda,
  acciones,
  segmentos,
  segmentoActivo,
  onSegmentoChange,
  etiquetaSegmentos = 'Vista',
  categorias,
  categoriaActiva,
  onCategoriaChange,
  etiquetaCategorias = 'Categorías',
  compacta = false,
  className = '',
}: FilterBarProps<TSegmento, TCategoria>) {
  if (compacta) {
    return (
      <div className={`flex flex-col sm:flex-row sm:items-center gap-2 min-w-0 ${className}`.trim()}>
        <div
          role="search"
          className="h-11 lg:h-10 sm:w-52 lg:w-56 shrink-0 flex items-center gap-2 pl-3 pr-1 rounded-control bg-lienzo border border-borde-control focus-within:border-tinta transition-colors"
        >
          <Search size={16} aria-hidden className="shrink-0 text-tinta-2" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={busqueda}
            onChange={(e) => onBusquedaChange(e.target.value)}
            placeholder={placeholder}
            aria-label={etiquetaBusqueda ?? placeholder}
            className="flex-1 min-w-0 h-full bg-transparent border-none outline-none font-sans text-cuerpo text-tinta placeholder:text-tinta-2"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => onBusquedaChange('')}
              aria-label="Limpiar búsqueda"
              className="shrink-0 w-9 h-9 rounded-control flex items-center justify-center border-none bg-transparent text-tinta-2 hover:text-tinta hover:bg-neutro cursor-pointer transition-colors"
            >
              <X size={15} aria-hidden />
            </button>
          )}
          {acciones}
        </div>

        {categorias && categorias.length > 0 && (
          <div
            role="group"
            aria-label={etiquetaCategorias}
            className="v-noscroll flex items-center gap-1.5 overflow-x-auto"
          >
            {categorias.map((categoria) => {
              const activa = categoria.id === categoriaActiva;
              return (
                <button
                  key={categoria.id}
                  type="button"
                  aria-pressed={activa}
                  onClick={() => onCategoriaChange?.(categoria.id)}
                  className={`shrink-0 ${claseChipFiltroCompacto(activa)}`}
                >
                  {categoria.etiqueta}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${className}`.trim()}>
      {segmentos && segmentos.length > 0 && (
        <div
          role="group"
          aria-label={etiquetaSegmentos}
          className="inline-flex items-center gap-1 p-1 rounded-control bg-neutro max-w-full overflow-x-auto v-noscroll"
        >
          {segmentos.map((segmento) => {
            const activo = segmento.id === segmentoActivo;
            return (
              <button
                key={segmento.id}
                type="button"
                aria-pressed={activo}
                onClick={() => onSegmentoChange?.(segmento.id)}
                className={`shrink-0 whitespace-nowrap ${claseSegmento(activo)}`}
              >
                {segmento.etiqueta}
                {typeof segmento.conteo === 'number' && (
                  <span className="ml-1.5 tabular-nums text-tinta-2">{segmento.conteo}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div
        role="search"
        className="h-12 sm:h-11 flex items-center gap-2 pl-3.5 pr-1 rounded-control bg-lienzo border border-borde-control focus-within:border-tinta transition-colors"
      >
        <Search size={18} aria-hidden className="shrink-0 text-tinta-2" />
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={busqueda}
          onChange={(e) => onBusquedaChange(e.target.value)}
          placeholder={placeholder}
          aria-label={etiquetaBusqueda ?? placeholder}
          className="flex-1 min-w-0 h-full bg-transparent border-none outline-none font-sans text-cuerpo text-tinta placeholder:text-tinta-2"
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => onBusquedaChange('')}
            aria-label="Limpiar búsqueda"
            className="shrink-0 w-11 h-11 rounded-control flex items-center justify-center border-none bg-transparent text-tinta-2 hover:text-tinta hover:bg-neutro cursor-pointer transition-colors"
          >
            <X size={16} aria-hidden />
          </button>
        )}
        {acciones}
      </div>

      {categorias && categorias.length > 0 && (
        <div
          role="group"
          aria-label={etiquetaCategorias}
          className="v-noscroll flex gap-2 overflow-x-auto pb-1"
        >
          {categorias.map((categoria) => {
            const activa = categoria.id === categoriaActiva;
            return (
              <button
                key={categoria.id}
                type="button"
                aria-pressed={activa}
                onClick={() => onCategoriaChange?.(categoria.id)}
                className={`shrink-0 whitespace-nowrap ${claseChipOpcion(activa)}`}
              >
                {categoria.etiqueta}
                {typeof categoria.conteo === 'number' && (
                  <span className="tabular-nums">{categoria.conteo}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
