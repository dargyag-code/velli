'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CircleAlert, CircleCheck, Clock, ShieldCheck } from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BENTO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_BOTON_SECUNDARIO_BLOQUE,
} from '@/components/aire/clases';
import { VeliWordmark } from '@/components/v2/VeliWordmark';
import { obtenerPlanPorCodigo } from '@/lib/subscription/plans';
import { formatDate } from '@/lib/utils';

// ─── Confirmación de pago ──────────────────────────────────────────────────
// Página de retorno del checkout de Bold. Consulta /api/pagos/estado (que
// además reconcilia contra el proveedor si el webhook aún no llegó) con
// polling corto. Tres salidas: aprobado, rechazado/expirado, o "en proceso"
// (PSE puede tardar — se ofrece re-verificar manualmente).

const POLL_MS = 3_000;
const MAX_POLLS = 10; // ~30s de espera automática

interface EstadoRespuesta {
  pago: string;
  plan: string;
  suscripcion: { estado: string; plan: string | null; vence: string | null } | null;
}

function ConfirmacionInner() {
  const router = useRouter();
  const ref = useSearchParams().get('ref');

  const [resultado, setResultado] = useState<EstadoRespuesta | null>(null);
  const [agotado, setAgotado] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const polls = useRef(0);

  const esFinal = (pago: string) =>
    pago === 'approved' ||
    pago === 'rejected' ||
    pago === 'voided' ||
    pago === 'expired' ||
    pago === 'error';

  const consultar = useCallback(async (): Promise<EstadoRespuesta | null> => {
    if (!ref) return null;
    try {
      const res = await fetch(`/api/pagos/estado?ref=${encodeURIComponent(ref)}`);
      if (!res.ok) return null;
      return (await res.json()) as EstadoRespuesta;
    } catch {
      return null;
    }
  }, [ref]);

  useEffect(() => {
    if (!ref) return;
    let activo = true;
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      const data = await consultar();
      if (!activo) return;
      if (data) setResultado(data);
      if (data && esFinal(data.pago)) return;
      polls.current += 1;
      if (polls.current >= MAX_POLLS) {
        setAgotado(true);
        return;
      }
      timer = setTimeout(tick, POLL_MS);
    };

    tick();
    return () => {
      activo = false;
      clearTimeout(timer);
    };
  }, [ref, consultar]);

  const reverificar = async () => {
    setVerificando(true);
    const data = await consultar();
    if (data) setResultado(data);
    setVerificando(false);
  };

  const planNombre = resultado ? obtenerPlanPorCodigo(resultado.plan)?.nombre ?? null : null;

  let cuerpo: React.ReactNode;

  if (!ref) {
    cuerpo = (
      <EstadoCard
        chip={
          <ChipAire tono="aviso" icono={CircleAlert}>
            Referencia no encontrada
          </ChipAire>
        }
        titulo="Enlace incompleto"
        detalle="No encontramos la referencia del pago. Si pagaste, tu plan se activará apenas confirmemos el pago."
        accion={
          <button
            type="button"
            onClick={() => router.push('/planes')}
            className={CLASE_BOTON_PRIMARIO_BLOQUE}
          >
            Volver a planes
          </button>
        }
      />
    );
  } else if (resultado?.pago === 'approved') {
    cuerpo = (
      <EstadoCard
        chip={
          <ChipAire tono="exito" icono={CircleCheck}>
            Suscripción activa
          </ChipAire>
        }
        titulo="¡Pago confirmado!"
        detalle={
          <>
            {planNombre ? `Tu plan ${planNombre} está activo` : 'Tu plan está activo'}
            {resultado.suscripcion?.vence ? (
              <>
                {' '}
                hasta el{' '}
                <span className="font-semibold text-tinta tabular-nums">
                  {formatDate(resultado.suscripcion.vence)}
                </span>
                .
              </>
            ) : (
              '.'
            )}{' '}
            Gracias por confiar en Veli.
          </>
        }
        accion={
          <button
            type="button"
            onClick={() => router.push('/')}
            className={CLASE_BOTON_PRIMARIO_BLOQUE}
          >
            Ir al inicio
          </button>
        }
      />
    );
  } else if (resultado && esFinal(resultado.pago)) {
    cuerpo = (
      <EstadoCard
        chip={
          <ChipAire tono="aviso" icono={CircleAlert}>
            Transacción no aprobada
          </ChipAire>
        }
        titulo="El pago no se completó"
        detalle="Tu banco no aprobó la transacción o el pago fue cancelado. No se hizo ningún cobro; puedes intentar de nuevo."
        accion={
          <button
            type="button"
            onClick={() => router.push('/planes')}
            className={CLASE_BOTON_PRIMARIO_BLOQUE}
          >
            Intentar de nuevo
          </button>
        }
      />
    );
  } else {
    cuerpo = (
      <EstadoCard
        chip={
          agotado ? (
            <ChipAire tono="neutro-tinta" icono={Clock}>
              En verificación bancaria
            </ChipAire>
          ) : (
            <div className="w-12 h-12 rounded-tarjeta bg-lienzo border border-borde flex items-center justify-center">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full border-2 border-tinta border-t-transparent animate-spin inline-block"
              />
            </div>
          )
        }
        titulo={agotado ? 'Tu pago sigue en proceso' : 'Confirmando tu pago…'}
        detalle={
          agotado
            ? 'Algunos medios (como PSE) tardan unos minutos. Tu plan se activará automáticamente apenas el banco confirme; también puedes verificar ahora.'
            : 'Estamos verificando el estado de tu transacción. Esto toma solo unos segundos.'
        }
        accion={
          agotado ? (
            <div className="flex flex-col gap-2.5 w-full">
              <button
                type="button"
                onClick={reverificar}
                disabled={verificando}
                aria-disabled={verificando}
                className={CLASE_BOTON_PRIMARIO_BLOQUE}
              >
                {verificando ? 'Verificando…' : 'Verificar ahora'}
              </button>
              <button
                type="button"
                onClick={() => router.push('/')}
                className={CLASE_BOTON_SECUNDARIO_BLOQUE}
              >
                Ir al inicio
              </button>
            </div>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="min-h-screen bg-lienzo text-tinta font-sans pb-24">
      <header className="sticky top-0 z-30 bg-lienzo border-b border-borde">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-3">
          <Link
            href="/planes"
            className="min-h-[44px] inline-flex items-center gap-2 text-secundario text-tinta underline underline-offset-[3px]"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Volver a planes</span>
          </Link>
          <VeliWordmark size={24} />
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 sm:px-8 pt-10">
        {cuerpo}

        <div className="mt-6 flex items-start gap-2.5 text-secundario text-tinta-2 px-1">
          <ShieldCheck size={16} aria-hidden="true" className="text-tinta shrink-0 mt-0.5" />
          <p className="m-0">
            Transacción procesada de forma segura por Bold. Tu información operativa y los datos de tu estudio permanecen protegidos.
          </p>
        </div>
      </main>
    </div>
  );
}

function EstadoCard({
  chip,
  titulo,
  detalle,
  accion,
}: {
  chip: React.ReactNode;
  titulo: string;
  detalle: React.ReactNode;
  accion?: React.ReactNode;
}) {
  return (
    <section className={`${CLASE_BENTO} flex flex-col items-center text-center`}>
      {chip}
      <h1 className="m-0 mt-4 text-titulo-pagina text-tinta">
        {titulo}
      </h1>
      <p className="m-0 mt-2 text-cuerpo text-tinta-2 max-w-sm">
        {detalle}
      </p>
      {accion && <div className="mt-6 w-full">{accion}</div>}
    </section>
  );
}

export default function ConfirmacionPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-lienzo text-tinta flex items-center justify-center p-6 font-sans text-secundario text-tinta-2">
          Verificando estado del pago…
        </div>
      }
    >
      <ConfirmacionInner />
    </Suspense>
  );
}
