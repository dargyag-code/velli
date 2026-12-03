import React from 'react';
import { Ban, CircleCheck, FilePen, Send, type LucideIcon } from 'lucide-react';
import ChipAire, { type TonoChipAire } from '@/components/aire/ChipAire';
import type { EstadoCotizacion } from '@/lib/cotizador/db';

export interface ConfigEstadoCotizacion {
  label: string;
  tono: TonoChipAire;
  icono: LucideIcon;
}

/**
 * Estados de cotización · Dirección «Aire» (DESIGN.md §2.3): borrador y
 * anulada en neutro (anular es una decisión, no un error), enviada en info
 * («Por cobrar», como la nombra la app) y cobrada en éxito.
 */
export const ESTADO_COTIZACION_CHIP: Record<EstadoCotizacion, ConfigEstadoCotizacion> = {
  borrador: { label: 'Borrador', tono: 'neutro', icono: FilePen },
  enviada: { label: 'Por cobrar', tono: 'info', icono: Send },
  cobrada: { label: 'Cobrada', tono: 'exito', icono: CircleCheck },
  anulada: { label: 'Anulada', tono: 'neutro', icono: Ban },
};

export default function ChipEstadoCotizacion({
  estado,
  className,
}: {
  estado: EstadoCotizacion;
  className?: string;
}) {
  const cfg = ESTADO_COTIZACION_CHIP[estado];
  return (
    <ChipAire tono={cfg.tono} icono={cfg.icono} className={className}>
      {cfg.label}
    </ChipAire>
  );
}
