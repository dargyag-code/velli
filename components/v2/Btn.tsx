'use client';
import React from 'react';

/**
 * Botón · Dirección «Aire» (DESIGN.md §5.2).
 * - `primary`: coral, una sola acción principal por vista.
 * - `outline`, `soft`, `gold` y `dark`: secundario blanco con `borde-control`.
 * - `ghost`: transparente con hover neutro.
 * - `danger`: destructivo en contorno; `dangerSolid` solo dentro del diálogo de confirmación.
 * Deshabilitado sólido (bento + `tinta-2`), nunca con opacidad.
 */
export type BtnVariant =
  | 'primary'
  | 'gold'
  | 'dark'
  | 'ghost'
  | 'outline'
  | 'soft'
  | 'danger'
  | 'dangerSolid';
export type BtnSize = 'sm' | 'md' | 'lg';

interface BtnProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: BtnVariant;
  size?: BtnSize;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  children?: React.ReactNode;
}

const SECUNDARIO = 'bg-lienzo hover:bg-bento border-borde-control text-tinta font-medium';

export const CLASES_VARIANTE_BTN: Record<BtnVariant, string> = {
  primary: 'bg-coral-600 hover:bg-coral-700 border-coral-600 hover:border-coral-700 text-white',
  gold: SECUNDARIO,
  dark: SECUNDARIO,
  outline: SECUNDARIO,
  soft: SECUNDARIO,
  ghost: 'bg-transparent hover:bg-neutro border-transparent text-tinta font-medium',
  danger: 'bg-lienzo hover:bg-error-50 border-error text-error',
  dangerSolid: 'bg-error border-error text-white',
};

const CLASES_TAMANO_BTN: Record<BtnSize, string> = {
  sm: 'min-h-[44px] h-11 px-3.5 text-secundario font-semibold',
  md: 'min-h-[44px] h-11 px-4 text-boton',
  lg: 'min-h-[48px] h-12 px-5 text-boton',
};

export default function Btn({
  variant = 'primary',
  size = 'md',
  fullWidth,
  icon,
  iconRight,
  children,
  disabled,
  className = '',
  type = 'button',
  ...rest
}: BtnProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-control border whitespace-nowrap cursor-pointer transition-colors duration-150 disabled:bg-bento disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed ${
        CLASES_TAMANO_BTN[size]
      } ${CLASES_VARIANTE_BTN[variant]} ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
      {...rest}
    >
      {icon}
      {children}
      {iconRight}
    </button>
  );
}
