'use client';

import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  CircleCheck,
  Clock,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import ChipAire, { type TonoChipAire } from '@/components/aire/ChipAire';
import {
  CLASE_BENTO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_BOTON_SECUNDARIO_BLOQUE,
} from '@/components/aire/clases';
import VelvetTopHeader from '@/components/v2/VelvetTopHeader';
import {
  PLANES,
  PLAN_IDS_COMERCIALES,
  formatearCop,
  obtenerPlanPorCodigo,
  type PlanId,
} from '@/lib/subscription/plans';
import { getSuscripcionEfectiva, type SuscripcionEfectiva } from '@/lib/subscription/estado';
import { showToast } from '@/lib/toast';
import { formatDate } from '@/lib/utils';

const ESTADO_CHIP: Record<
  SuscripcionEfectiva['estado'],
  { texto: string; tono: TonoChipAire; icono: LucideIcon }
> = {
  trialing: {
    texto: 'Prueba gratuita activa',
    tono: 'info',
    icono: Sparkles,
  },
  active: {
    texto: 'Suscripción activa',
    tono: 'exito',
    icono: CircleCheck,
  },
  past_due: {
    texto: 'En días de gracia',
    tono: 'aviso',
    icono: TriangleAlert,
  },
  expired: {
    texto: 'Vencida',
    tono: 'neutro',
    icono: Clock,
  },
  canceled: {
    texto: 'Cancelada',
    tono: 'neutro',
    icono: Ban,
  },
};

export default function PlanesPage() {
  const [sub, setSub] = useState<SuscripcionEfectiva | null>(null);
  const [subLoading, setSubLoading] = useState(true);
  const [payingPlan, setPayingPlan] = useState<PlanId | null>(null);

  useEffect(() => {
    getSuscripcionEfectiva()
      .then(setSub)
      .finally(() => setSubLoading(false));
  }, []);

  const pagar = async (plan: PlanId) => {
    if (payingPlan) return;
    setPayingPlan(plan);
    try {
      const res = await fetch('/api/pagos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        showToast(data.error ?? 'No se pudo iniciar el pago', 'error');
        setPayingPlan(null);
        return;
      }
      window.location.href = data.url;
    } catch (e) {
      console.error('[planes.pagar]', e);
      showToast('Sin conexión. Revisa tu internet e intenta de nuevo.', 'error');
      setPayingPlan(null);
    }
  };

  const estadoUi = sub ? ESTADO_CHIP[sub.estado] : null;
  const necesitaPagar = sub && (sub.estado === 'past_due' || sub.estado === 'expired');
  const planActualDef = obtenerPlanPorCodigo(sub?.plan);

  return (
    <div className="min-h-screen bg-lienzo text-tinta font-sans pb-32">
      <VelvetTopHeader accionPrimariaEnPagina />

      <main className="max-w-6xl mx-auto px-4 lg:px-8 pt-8">
        <div className="mb-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="m-0 text-titulo-pagina text-tinta">
              Planes y precios
            </h1>
            <p className="m-0 text-cuerpo text-tinta-2 max-w-2xl">
              Precios mensuales fijos en pesos colombianos con agenda en línea, página pública, cotizaciones rápidas y control de ganancias sin comisión por cita.
            </p>
          </div>

          <ChipAire tono="exito" icono={CircleCheck} className="self-start sm:self-auto tabular-nums">
            0 % comisión por cita agendada
          </ChipAire>
        </div>

        {/* Estado actual de la suscripción */}
        <div className={`${CLASE_BENTO} mb-7 flex flex-wrap items-center justify-between gap-3`}>
          <div className="space-y-0.5">
            <p className="m-0 text-etiqueta text-tinta-2">
              Estado de tu cuenta
            </p>
            {subLoading ? (
              <p className="m-0 text-secundario text-tinta-2">Consultando suscripción…</p>
            ) : sub ? (
              <p className="m-0 text-subtitulo text-tinta tabular-nums">
                {planActualDef ? `Plan ${planActualDef.nombre}` : 'Periodo de prueba activo'}
                {sub.vence && (
                  <span className="font-normal text-secundario text-tinta-2">
                    {' · '}
                    {sub.estado === 'expired' ? 'venció el' : 'vence el'} {formatDate(sub.vence)}
                  </span>
                )}
              </p>
            ) : (
              <p className="m-0 text-secundario text-tinta-2">
                No se pudo consultar el estado de tu suscripción
              </p>
            )}
          </div>

          {estadoUi && (
            <ChipAire tono={estadoUi.tono} icono={estadoUi.icono}>
              {estadoUi.texto}
            </ChipAire>
          )}
        </div>

        {/* Grilla de los 3 planes comerciales */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          {PLAN_IDS_COMERCIALES.map((id) => {
            const def = PLANES[id];
            const esDestacado = Boolean(def.destacado);
            const esActual =
              sub?.plan === id && (sub.estado === 'active' || sub.estado === 'past_due');

            return (
              <section
                key={id}
                className={`rounded-bento p-6 bg-lienzo text-tinta flex flex-col justify-between relative transition-colors ${
                  esDestacado
                    ? 'border-2 border-tinta'
                    : 'border border-borde'
                }`}
              >
                {esDestacado && (
                  <div className="absolute -top-3 right-5 bg-lienzo rounded-full">
                    <ChipAire tono="neutro-tinta" icono={Sparkles}>
                      Más elegido
                    </ChipAire>
                  </div>
                )}

                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-block text-leyenda text-tinta-2 mb-1 tabular-nums">
                        {def.etiquetaCapacidad}
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="m-0 text-titulo-seccion text-tinta">
                          Plan {def.nombre}
                        </h2>
                        {esActual && (
                          <ChipAire tono="exito" icono={CircleCheck}>
                            Tu plan
                          </ChipAire>
                        )}
                      </div>
                      <p className="m-0 text-secundario text-tinta-2 mt-1.5">
                        {def.tagline}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 pb-5 border-b border-borde">
                    <div className="flex items-baseline gap-2">
                      <span className="text-titulo-pagina text-tinta tabular-nums">
                        {formatearCop(def.precioCop)}
                      </span>
                      <span className="text-secundario text-tinta-2">
                        COP / mes
                      </span>
                    </div>
                  </div>

                  <ul className="mt-5 space-y-3 mb-7 pl-0 list-none">
                    {def.beneficios.map((beneficio, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 text-secundario text-tinta"
                      >
                        <Check
                          size={16}
                          strokeWidth={2.4}
                          aria-hidden="true"
                          className="shrink-0 mt-0.5 text-exito"
                        />
                        <span>{beneficio}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={payingPlan !== null}
                  aria-disabled={payingPlan !== null}
                  onClick={() => pagar(id)}
                  className={esDestacado ? CLASE_BOTON_PRIMARIO_BLOQUE : CLASE_BOTON_SECUNDARIO_BLOQUE}
                >
                  {payingPlan === id
                    ? 'Guardando…'
                    : esActual || (necesitaPagar && sub?.plan === id)
                      ? `Renovar plan ${def.nombre} · 30 días`
                      : `Elegir plan ${def.nombre}`}
                </button>
              </section>
            );
          })}
        </div>

        {/* Nota de confianza Bold */}
        <div className="mt-7 flex items-start gap-2.5 text-secundario text-tinta-2 px-1">
          <ShieldCheck size={16} aria-hidden="true" className="text-tinta shrink-0 mt-0.5" />
          <p className="m-0">
            Pago seguro procesado por Bold (PSE, Nequi y tarjetas). Modelo prepago de 30 días sin débitos automáticos ni cobros por cita: la consulta de tu información y la descarga de copias de seguridad siempre siguen disponibles.
          </p>
        </div>
      </main>
    </div>
  );
}
