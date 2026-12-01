import React from 'react';

// ══════════════════════════════════════════════════════════════════════════
// Wordmark de Veli · Estudio Pop: «Veli» en Fredoka Bold Obsidiana y, en
// lugar del punto de la «i», una cápsula Cobalto inclinada. La «i» se pinta
// con la ı sin punto (U+0131, incluida en el subset latino) para que la
// cápsula no se monte sobre el punto de la fuente; lectores de pantalla y
// buscadores leen «Veli» desde `aria-label`.
// ══════════════════════════════════════════════════════════════════════════

export interface VeliWordmarkProps {
  /** Tamaño de letra en px (Figma: 32 en el sidebar, 26 en la cabecera móvil). */
  size?: number;
  className?: string;
}

export function VeliWordmark({ size = 32, className = '' }: VeliWordmarkProps) {
  return (
    <span
      role="img"
      aria-label="Veli"
      className={`inline-flex items-baseline font-brand font-bold leading-none tracking-[-0.01em] text-ink select-none ${className}`}
      style={{ fontSize: `${size}px` }}
    >
      <span aria-hidden="true">Vel</span>
      <span aria-hidden="true" className="relative inline-block">
        {'ı'}
        <span
          data-veli-capsula=""
          className="absolute left-1/2 rounded-full bg-primary"
          style={{
            top: '0.02em',
            width: '0.15em',
            height: '0.27em',
            transform: 'translateX(-50%) rotate(24deg)',
          }}
        />
      </span>
    </span>
  );
}

/**
 * Marca compacta para el sidebar recogido y los espacios cuadrados: «V»
 * blanca sobre Cobalto (sobre Cobalto el texto siempre va en blanco).
 */
export function VeliMarcaCompacta({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label="Veli"
      className={`inline-flex items-center justify-center shrink-0 rounded-[30%] bg-primary text-primary-fg font-brand font-bold leading-none select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.6)}px` }}
    >
      <span aria-hidden="true">V</span>
    </span>
  );
}

/**
 * Logo de Veli con la API de siempre (`collapsed`, `size`), usada por el
 * login, las páginas legales, Unirse y Configuración: completo es el
 * wordmark; recogido, la marca compacta.
 */
export function VeliLogoMark({
  collapsed = false,
  size = 28,
}: {
  collapsed?: boolean;
  size?: number;
}) {
  return collapsed ? <VeliMarcaCompacta size={size} /> : <VeliWordmark size={size} />;
}
