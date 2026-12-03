import React from 'react';

// ══════════════════════════════════════════════════════════════════════════
// Wordmark de Veli · Dirección «Aire» (DESIGN.md §2.2): «Veli» en Inter 800
// sobre tinta con el punto circular en Coral Veli sobre la «ı» sin punto
// (U+0131) para conservar la pronunciación llana «Veli» (no «Velí»). Lectores
// de pantalla y buscadores leen «Veli» desde `aria-label`.
// ══════════════════════════════════════════════════════════════════════════

export interface VeliWordmarkProps {
  /** Tamaño de letra en px (24–28 en sidebar, 22–24 en cabecera móvil). */
  size?: number;
  className?: string;
}

export function VeliWordmark({ size = 26, className = '' }: VeliWordmarkProps) {
  return (
    <span
      role="img"
      aria-label="Veli"
      className={`inline-flex items-baseline font-sans font-extrabold leading-none tracking-[-0.03em] text-tinta select-none ${className}`}
      style={{ fontSize: `${size}px` }}
    >
      <span aria-hidden="true">Vel</span>
      <span aria-hidden="true" className="relative inline-block">
        {'ı'}
        <span
          data-veli-punto=""
          className="absolute left-1/2 -translate-x-1/2 rounded-full bg-coral"
          style={{ top: '0.06em', width: '0.2em', height: '0.2em' }}
        />
      </span>
    </span>
  );
}

/**
 * Marca compacta para el sidebar recogido y espacios cuadrados: «V» blanca
 * sobre tinta con punto coral de marca.
 */
export function VeliMarcaCompacta({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label="Veli"
      className={`inline-flex items-center justify-center shrink-0 rounded-control bg-tinta text-lienzo font-sans font-extrabold leading-none tracking-[-0.03em] select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.56)}px` }}
    >
      <span aria-hidden="true" className="relative inline-block">
        V
        <span
          data-veli-punto=""
          className="absolute -top-0.5 -right-1.5 w-[5px] h-[5px] rounded-full bg-coral"
        />
      </span>
    </span>
  );
}

/**
 * Logo de Veli con la API compartida (`collapsed`, `size`), usada por login,
 * páginas legales, Unirse y Configuración.
 */
export function VeliLogoMark({
  collapsed = false,
  size = 26,
}: {
  collapsed?: boolean;
  size?: number;
}) {
  return collapsed ? <VeliMarcaCompacta size={size} /> : <VeliWordmark size={size} />;
}
