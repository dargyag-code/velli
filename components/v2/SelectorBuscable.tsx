'use client';

// ══════════════════════════════════════════════════════════════════════════
// SelectorBuscable · elegir una opción entre muchas
//
// Reemplaza los "muros" de decenas de botones (servicios del estudio en
// Servicios y tarifas, Reglas de comisión y el simulador): FilterBar
// (buscador + píldoras de categoría) sobre una lista con alto fijo y
// desplazamiento. Es controlado: quien lo usa guarda la opción elegida.
// ══════════════════════════════════════════════════════════════════════════

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import FilterBar, { type OpcionFiltro } from './FilterBar';

export interface OpcionSelectorBuscable {
  readonly id: string;
  readonly etiqueta: string;
  /** Texto secundario a la derecha, por ejemplo "$45.000 · 60 min". */
  readonly detalle?: string;
  /** Categoría con la que filtran las píldoras. */
  readonly categoria?: string;
  /** Texto adicional que también se busca (por ejemplo, el nombre de la categoría). */
  readonly textoBusqueda?: string;
  /** Marca corta junto al nombre, por ejemplo "Inactivo". */
  readonly insignia?: string;
  /** Opción inactiva: se muestra atenuada pero se puede elegir. */
  readonly atenuada?: boolean;
}

const TODAS = 'todas';

function normalizarBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Opciones que coinciden con la búsqueda (sin tildes ni mayúsculas) y la categoría. */
export function filtrarOpcionesSelector(
  opciones: readonly OpcionSelectorBuscable[],
  filtro: { readonly busqueda?: string; readonly categoria?: string }
): OpcionSelectorBuscable[] {
  const consulta = normalizarBusqueda(filtro.busqueda ?? '');
  const categoria = filtro.categoria && filtro.categoria !== TODAS ? filtro.categoria : null;
  return opciones.filter((opcion) => {
    if (categoria && opcion.categoria !== categoria) return false;
    if (!consulta) return true;
    return normalizarBusqueda(`${opcion.etiqueta} ${opcion.textoBusqueda ?? ''}`).includes(
      consulta
    );
  });
}

export interface SelectorBuscableProps {
  /** Nombre del selector: título visible y nombre accesible de la lista. */
  etiqueta: string;
  /** Oculta el título cuando la sección ya lo dice. */
  ocultarEtiqueta?: boolean;
  opciones: readonly OpcionSelectorBuscable[];
  valor: string;
  onChange: (id: string) => void;
  placeholder: string;
  /** Opción fija al inicio de la lista, por ejemplo "Todos los servicios". */
  opcionGeneral?: { readonly id: string; readonly etiqueta: string; readonly detalle?: string };
  /** Píldoras de categoría; la primera suele ser "Todos" con id `todas`. */
  categorias?: readonly OpcionFiltro[];
  className?: string;
}

export default function SelectorBuscable({
  etiqueta,
  ocultarEtiqueta = false,
  opciones,
  valor,
  onChange,
  placeholder,
  opcionGeneral,
  categorias,
  className = '',
}: SelectorBuscableProps) {
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState<string>(TODAS);
  const listaRef = useRef<HTMLDivElement>(null);

  const categoriaEfectiva = categorias?.some((c) => c.id === categoria) ? categoria : TODAS;
  const visibles = useMemo(
    () => filtrarOpcionesSelector(opciones, { busqueda, categoria: categoriaEfectiva }),
    [opciones, busqueda, categoriaEfectiva]
  );
  const mostrarGeneral = Boolean(opcionGeneral) && !busqueda.trim() && categoriaEfectiva === TODAS;

  // Si la opción elegida quedó fuera de la vista de la lista, se desplaza hasta ella.
  useEffect(() => {
    const lista = listaRef.current;
    const elegida = lista?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!lista || !elegida) return;
    const arriba = elegida.offsetTop;
    const abajo = arriba + elegida.offsetHeight;
    if (arriba < lista.scrollTop || abajo > lista.scrollTop + lista.clientHeight) {
      lista.scrollTop = Math.max(0, arriba - (lista.clientHeight - elegida.offsetHeight) / 2);
    }
  }, [valor]);

  const pintarFila = (opcion: {
    id: string;
    etiqueta: string;
    detalle?: string;
    insignia?: string;
    atenuada?: boolean;
  }) => {
    const elegida = opcion.id === valor;
    return (
      <button
        key={opcion.id || 'opcion-general'}
        type="button"
        aria-pressed={elegida}
        onClick={() => onChange(opcion.id)}
        className={`w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-3 text-left text-xs border-none transition-colors cursor-pointer ${
          elegida
            ? 'bg-primary text-white'
            : opcion.atenuada
              ? 'bg-surface text-ink-subtle hover:bg-surface-subtle'
              : 'bg-surface text-ink hover:bg-surface-subtle'
        }`}
      >
        <span className="min-w-0 flex items-center gap-2">
          {elegida ? (
            <Check size={14} aria-hidden className="shrink-0" />
          ) : (
            <span aria-hidden className="w-3.5 shrink-0" />
          )}
          <span className="truncate font-semibold">{opcion.etiqueta}</span>
          {opcion.insignia && (
            <span
              className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                elegida ? 'bg-white/15 text-white' : 'bg-surface-subtle text-ink-muted'
              }`}
            >
              {opcion.insignia}
            </span>
          )}
        </span>
        {opcion.detalle && (
          <span
            className={`shrink-0 tabular-nums text-[11px] ${
              elegida ? 'text-white/80' : 'text-ink-muted'
            }`}
          >
            {opcion.detalle}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className={`space-y-2.5 ${className}`.trim()}>
      {!ocultarEtiqueta && (
        <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted">
          {etiqueta}
        </span>
      )}

      <FilterBar
        busqueda={busqueda}
        onBusquedaChange={setBusqueda}
        placeholder={placeholder}
        etiquetaBusqueda={`Buscar · ${etiqueta}`}
        categorias={categorias && categorias.length > 2 ? categorias : undefined}
        categoriaActiva={categoriaEfectiva}
        onCategoriaChange={setCategoria}
        etiquetaCategorias={`Categorías · ${etiqueta}`}
      />

      <div
        ref={listaRef}
        role="group"
        aria-label={etiqueta}
        className="relative max-h-72 overflow-y-auto rounded-lg border border-border bg-surface divide-y divide-border"
      >
        {mostrarGeneral && opcionGeneral && pintarFila(opcionGeneral)}
        {visibles.map((opcion) => pintarFila(opcion))}
        {visibles.length === 0 && (
          <p className="m-0 px-3.5 py-3 text-xs text-ink-subtle">
            Ninguna opción coincide con la búsqueda.
          </p>
        )}
      </div>
    </div>
  );
}
