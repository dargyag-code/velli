import React from 'react';
import type { InsigniaPlan } from '@/lib/subscription/plans';

// Insignia compacta del plan junto al nombre del estudio (sidebar y Drawer
// «Más»). Prueba en Mantequilla suave, plan al día en Cielo Cobalto y aviso
// (vence pronto, días de gracia o vencido) en Mantequilla plena. El texto
// sobre Mantequilla va siempre en tinta.

const CLASES_TONO: Record<InsigniaPlan['tono'], string> = {
  prueba: 'bg-mantequilla-suave text-ink',
  plan: 'bg-cielo text-cielo-ink',
  alerta: 'bg-mantequilla text-ink',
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
      className={`inline-flex items-center justify-center h-6 px-3 rounded-full text-[11px] font-semibold leading-none tabular-nums whitespace-nowrap ${CLASES_TONO[insignia.tono]} ${className}`}
    >
      {insignia.texto}
    </span>
  );
}
