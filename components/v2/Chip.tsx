import React from 'react';
import type { LucideIcon } from 'lucide-react';
import ChipAire, { type TonoChipAire } from '@/components/aire/ChipAire';

/**
 * Chip heredado del kit v2, ya sobre la Dirección «Aire» (DESIGN.md §2.3).
 * Los tonos antiguos se traducen a estados semánticos y el ícono es
 * obligatorio: un estado nunca se comunica solo con color.
 */
export type ChipTone = 'green' | 'gold' | 'blue' | 'purple' | 'amber' | 'ghost';

const TONO_AIRE: Record<ChipTone, TonoChipAire> = {
  green: 'exito',
  gold: 'neutro-tinta',
  blue: 'info',
  purple: 'neutro-tinta',
  amber: 'aviso',
  ghost: 'neutro',
};

interface ChipProps {
  children: React.ReactNode;
  tone?: ChipTone;
  icon: LucideIcon;
  className?: string;
}

export default function Chip({ children, tone = 'green', icon, className = '' }: ChipProps) {
  return (
    <ChipAire tono={TONO_AIRE[tone]} icono={icon} className={className}>
      {children}
    </ChipAire>
  );
}
