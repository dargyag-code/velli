'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ChevronRight, Sparkles } from 'lucide-react';
import { getSuscripcionEfectiva, type SuscripcionEfectiva } from '@/lib/subscription/estado';

// ── Banner global de suscripción (Veli · Dirección «Aire») ──────────────────
// Solo aparece para administración (owner/manager) cuando hay algo accionable:
// trial por terminar (≤ 5 días), periodo de gracia (past_due) o plan vencido.
// Activa / trial holgado = cero ruido. Usa botón secundario para no duplicar
// la acción coral de la vista.

interface BannerContent {
  icono: React.ReactNode;
  titulo: string;
  detalle: string;
  cta: string;
  containerClass: string;
  accentClass: string;
  ctaClass: string;
}

const CTA_SECUNDARIO =
  'bg-lienzo hover:bg-bento border border-borde-control text-tinta rounded-control';

function contenido(sub: SuscripcionEfectiva): BannerContent | null {
  if (sub.estado === 'expired') {
    return {
      icono: <AlertCircle size={16} strokeWidth={1.75} />,
      titulo: 'Tu plan venció',
      detalle: 'Tus datos siguen intactos, pero ya no puedes crear registros nuevos.',
      cta: 'Renovar plan',
      containerClass: 'bg-error-50 border-borde',
      accentClass: 'text-error',
      ctaClass: CTA_SECUNDARIO,
    };
  }
  if (sub.estado === 'past_due') {
    return {
      icono: <AlertCircle size={16} strokeWidth={1.75} />,
      titulo: 'Tu plan venció · estás en días de gracia',
      detalle: 'Renueva ahora para seguir registrando clientes, citas y servicios sin interrupción.',
      cta: 'Renovar',
      containerClass: 'bg-aviso-50 border-borde',
      accentClass: 'text-aviso',
      ctaClass: CTA_SECUNDARIO,
    };
  }
  if (
    (sub.estado === 'trialing' || sub.estado === 'canceled') &&
    sub.diasRestantes !== null &&
    sub.diasRestantes <= 5
  ) {
    const dias =
      sub.diasRestantes === 0
        ? 'hoy'
        : sub.diasRestantes === 1
          ? 'mañana'
          : `en ${sub.diasRestantes} días`;
    return {
      icono: <Sparkles size={16} strokeWidth={1.75} />,
      titulo:
        sub.estado === 'trialing'
          ? `Tu prueba gratuita termina ${dias}`
          : `Tu plan termina ${dias}`,
      detalle: 'Elige un plan para operar sin interrupciones.',
      cta: 'Ver planes',
      containerClass: 'bg-bento border-borde',
      accentClass: 'text-tinta',
      ctaClass: CTA_SECUNDARIO,
    };
  }
  return null;
}

export interface SubscriptionBannerProps {
  suscripcion?: SuscripcionEfectiva | null;
}

export default function SubscriptionBanner({ suscripcion }: SubscriptionBannerProps = {}) {
  const [subInterna, setSubInterna] = useState<SuscripcionEfectiva | null>(
    suscripcion ?? null
  );

  useEffect(() => {
    if (suscripcion !== undefined) {
      setSubInterna(suscripcion);
      return;
    }
    let cancelado = false;
    getSuscripcionEfectiva()
      .then((res) => {
        if (!cancelado) setSubInterna(res);
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [suscripcion]);

  if (!subInterna) return null;
  const c = contenido(subInterna);
  if (!c) return null;

  return (
    <div className="border-b border-borde bg-lienzo px-4 lg:px-8 py-2">
      <Link
        href="/planes"
        className={`max-w-5xl mx-auto rounded-tarjeta border px-3.5 py-2.5 flex items-center justify-between gap-3 no-underline transition-colors ${c.containerClass}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`shrink-0 flex items-center ${c.accentClass}`}>{c.icono}</span>
          <div className="min-w-0 font-sans">
            <span className={`text-etiqueta block sm:inline ${c.accentClass}`}>
              {c.titulo}
            </span>
            <span className="hidden sm:inline text-tinta-2 mx-1.5">·</span>
            <span className="text-leyenda text-tinta-2 block sm:inline truncate">
              {c.detalle}
            </span>
          </div>
        </div>

        <span
          className={`h-9 px-3 text-etiqueta inline-flex items-center gap-1 shrink-0 tabular-nums ${c.ctaClass}`}
        >
          <span>{c.cta}</span>
          <ChevronRight size={13} />
        </span>
      </Link>
    </div>
  );
}
