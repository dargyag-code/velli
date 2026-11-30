'use client';

// ══════════════════════════════════════════════════════════════════════════
// FilterBar · buscador + control segmentado + píldoras de categoría
//
// Primitiva Base Neutra (kit D2): buscador con lupa y botón para limpiar,
// control segmentado opcional sobre `surface-subtle` y píldoras horizontales
// de categoría. Es controlada: quien la usa guarda el texto y la selección y
// decide cómo filtrar.
// ══════════════════════════════════════════════════════════════════════════

import React from 'react';
import { Search, X } from 'lucide-react';

export interface OpcionFiltro<T extends string = string> {
  readonly id: T;
  readonly etiqueta: string;
  /** Cantidad de elementos de la opción; se muestra atenuada junto a la etiqueta. */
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
  className = '',
}: FilterBarProps<TSegmento, TCategoria>) {
  return (
    <div className={`space-y-3 ${className}`.trim()}>
      {segmentos && segmentos.length > 0 && (
        <div
          role="group"
          aria-label={etiquetaSegmentos}
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-subtle border border-border"
        >
          {segmentos.map((segmento) => {
            const activo = segmento.id === segmentoActivo;
            return (
              <button
                key={segmento.id}
                type="button"
                aria-pressed={activo}
                onClick={() => onSegmentoChange?.(segmento.id)}
                className={`min-h-[36px] px-3 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  activo
                    ? 'bg-surface text-ink border-border'
                    : 'bg-transparent text-ink-muted border-transparent hover:text-ink'
                }`}
              >
                {segmento.etiqueta}
                {typeof segmento.conteo === 'number' && (
                  <span className="ml-1.5 tabular-nums text-ink-subtle">{segmento.conteo}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div
        role="search"
        className="h-11 flex items-center gap-2 pl-3.5 pr-1.5 rounded-lg bg-surface border border-border focus-within:border-ink transition-colors"
      >
        <Search size={16} aria-hidden className="shrink-0 text-ink-subtle" />
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={busqueda}
          onChange={(e) => onBusquedaChange(e.target.value)}
          placeholder={placeholder}
          aria-label={etiquetaBusqueda ?? placeholder}
          className="flex-1 min-w-0 h-full bg-transparent border-none outline-none font-sans text-sm text-ink placeholder:text-ink-subtle"
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => onBusquedaChange('')}
            aria-label="Limpiar búsqueda"
            className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center border-none bg-transparent text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer transition-colors"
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
                className={`min-h-[44px] shrink-0 px-4 rounded-lg border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activa
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink-muted border-border hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                {categoria.etiqueta}
                {typeof categoria.conteo === 'number' && (
                  <span
                    className={`ml-1.5 tabular-nums ${activa ? 'text-white/70' : 'text-ink-subtle'}`}
                  >
                    {categoria.conteo}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
