import React from 'react';
import type { InsigniaPlan } from '@/lib/subscription/plans';

// Insignia compacta del plan junto al nombre del estudio (sidebar y Drawer
// «Más») bajo Dirección «Aire» (`DESIGN.md` §2.3): prueba en tinte de aviso,
// plan activo en neutro con texto tinta y alerta en aviso con borde semántico.

const CLASES_TONO: Record<InsigniaPlan['tono'], string> = {
  prueba: 'bg-aviso-50 text-aviso',
  plan: 'bg-neutro text-tinta',
  alerta: 'bg-aviso-50 text-aviso border border-aviso',
};

function tituloInsignia(insignia: InsigniaPlan): string | undefined {
  if (insignia.tono === 'plan') return `Plan ${insignia.texto}`;
  if (insignia.texto.startsWith('Prueba')) return 'Prueba gratuita: días restantes';
  return undefined;
}

export default function InsigniaPlanEstudio({
  insignia,
  className = '',
}: {
  insignia: InsigniaPlan;
  className?: string;
}) {
  return (
    <span
      title={tituloInsignia(insignia)}
      className={`inline-flex items-center justify-center h-6 px-2.5 rounded-full text-leyenda font-semibold leading-none tabular-nums whitespace-nowrap ${CLASES_TONO[insignia.tono]} ${className}`}
    >
      {insignia.texto}
    </span>
  );
}
