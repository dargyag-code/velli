'use client';
import React from 'react';

export type BtnVariant = 'primary' | 'gold' | 'dark' | 'ghost' | 'outline' | 'soft';
export type BtnSize = 'sm' | 'md' | 'lg';

interface BtnProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: BtnVariant;
  size?: BtnSize;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  children?: React.ReactNode;
}

const variantStyles: Record<BtnVariant, React.CSSProperties> = {
  primary: {
    background: '#111111',
    color: '#FFFFFF',
    border: '1px solid #111111',
  },
  gold: {
    background: '#F4F4F5',
    color: '#111111',
    border: '1px solid #E4E4E7',
  },
  dark: {
    background: '#111111',
    color: '#FFFFFF',
    border: '1px solid #111111',
  },
  ghost: {
    background: 'transparent',
    color: '#111111',
    border: 'none',
  },
  outline: {
    background: '#FFFFFF',
    color: '#111111',
    border: '1px solid #E4E4E7',
  },
  soft: {
    background: '#F4F4F5',
    color: '#111111',
    border: '1px solid #E4E4E7',
  },
};

const sizeStyles: Record<BtnSize, React.CSSProperties> = {
  sm: { minHeight: 40, padding: '8px 14px', fontSize: 12, borderRadius: 8 },
  md: { minHeight: 44, padding: '10px 18px', fontSize: 13, borderRadius: 8 },
  lg: { minHeight: 48, padding: '12px 22px', fontSize: 14, borderRadius: 8 },
};

export default function Btn({
  variant = 'primary',
  size = 'md',
  fullWidth,
  icon,
  iconRight,
  children,
  style,
  disabled,
  className = '',
  ...rest
}: BtnProps) {
  const v = variantStyles[variant];
  const s = sizeStyles[size];
  return (
    <button
      disabled={disabled}
      className={`active:scale-[0.98] transition-colors hover:opacity-95 ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        fontFamily: 'var(--font-sans)',
        whiteSpace: 'nowrap',
        ...v,
        ...s,
        width: fullWidth ? '100%' : undefined,
        ...style,
      }}
      {...rest}
    >
      {icon}
      {children}
      {iconRight}
    </button>
  );
}
