'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Settings, SlidersHorizontal, Store, type LucideIcon } from 'lucide-react';
import type { AccesoDrawerMas, TonoAccesoDrawer } from '@/lib/organizations';
import type { InsigniaPlan } from '@/lib/subscription/plans';
import { signOut } from '@/lib/profile';
import { showToast } from '@/lib/toast';
import { friendlyError } from '@/lib/errors';
import InsigniaPlanEstudio from '@/components/v2/InsigniaPlanEstudio';

// ══════════════════════════════════════════════════════════════════════════
// Drawer «Más» (móvil, Veli · Estudio Pop): bottom sheet sobre la barra
// inferior, con el estudio y su plan, una grilla Bento 2×2 de accesos
// secundarios y «Cerrar sesión». La barra sigue visible debajo, con «Más»
// activo; tocar fuera, pulsar Escape o volver a tocar «Más» lo cierra.
// ══════════════════════════════════════════════════════════════════════════

const FONDO_TONO: Record<TonoAccesoDrawer, string> = {
  cielo: 'bg-cielo',
  mantequilla: 'bg-mantequilla-suave',
  menta: 'bg-menta-suave',
  rosa: 'bg-rosa-suave',
};

const ICONO_ACCESO: Record<AccesoDrawerMas['key'], LucideIcon> = {
  vitrina: Store,
  calibracion: SlidersHorizontal,
  configuracion: Settings,
  vitrinaPublica: Store,
};

export interface DrawerMasProps {
  id: string;
  nombreEstudio: string;
  /** Insignia del plan ya filtrada por rol (solo el titular la ve). */
  insignia: InsigniaPlan | null;
  accesos: readonly AccesoDrawerMas[];
  /** `devolverFoco`: el cierre vino del teclado o del fondo, no de navegar. */
  onCerrar: (devolverFoco: boolean) => void;
}

export default function DrawerMas({ id, nombreEstudio, insignia, accesos, onCerrar }: DrawerMasProps) {
  const router = useRouter();
  const hojaRef = useRef<HTMLDivElement>(null);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const tituloId = `${id}-titulo`;

  useEffect(() => {
    hojaRef.current?.focus();
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflowPrevio;
    };
  }, []);

  useEffect(() => {
    const alPresionarTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar(true);
    };
    // El Drawer solo existe en móvil: si la ventana pasa a escritorio, se
    // cierra para no dejar el scroll bloqueado.
    const escritorio = window.matchMedia('(min-width: 1024px)');
    const alCambiarAncho = (e: MediaQueryListEvent) => {
      if (e.matches) onCerrar(false);
    };
    window.addEventListener('keydown', alPresionarTecla);
    escritorio.addEventListener('change', alCambiarAncho);
    return () => {
      window.removeEventListener('keydown', alPresionarTecla);
      escritorio.removeEventListener('change', alCambiarAncho);
    };
  }, [onCerrar]);

  const cerrarSesion = async () => {
    setCerrandoSesion(true);
    try {
      await signOut();
      router.push('/auth/login');
      router.refresh();
    } catch (e) {
      console.error('[auth.signOut]', e);
      setCerrandoSesion(false);
      showToast(friendlyError(e), 'error');
    }
  };

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => onCerrar(true)}
        className="lg:hidden fixed inset-0 z-40 bg-ink/[0.24] veli-fade-enter"
      />
      <div
        ref={hojaRef}
        id={id}
        role="dialog"
        aria-labelledby={tituloId}
        tabIndex={-1}
        className="lg:hidden fixed inset-x-0 z-50 mx-auto w-full max-w-[480px] bottom-[var(--veli-barra-movil-h)] max-h-[calc(100dvh_-_var(--veli-barra-movil-h)_-_24px)] overflow-y-auto rounded-t-[24px] border-[1.5px] border-b-0 border-border bg-surface p-5 flex flex-col gap-4 outline-none veli-sheet-enter"
      >
        <div className="flex justify-center" aria-hidden="true">
          <span className="block h-1 w-10 rounded-full bg-lavanda" />
        </div>

        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2
              id={tituloId}
              className="m-0 font-display text-[22px] font-extrabold leading-tight tracking-[-0.01em] text-ink truncate"
            >
              {nombreEstudio}
            </h2>
            <p className="m-0 mt-0.5 text-[11px] font-medium leading-[1.4] text-ink-muted">
              Tu estudio, a tu manera
            </p>
          </div>
          {insignia && <InsigniaPlanEstudio insignia={insignia} className="shrink-0" />}
        </div>

        <nav aria-label="Más opciones" className="grid grid-cols-2 gap-3">
          {accesos.map((acceso) => {
            const Icono = ICONO_ACCESO[acceso.key];
            return (
              <Link
                key={acceso.key}
                href={acceso.href}
                target={acceso.externo ? '_blank' : undefined}
                rel={acceso.externo ? 'noopener noreferrer' : undefined}
                onClick={() => onCerrar(false)}
                className={`tactil-ficha min-h-[140px] p-3 rounded-bento border-[1.5px] border-border flex flex-col items-start gap-2 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${FONDO_TONO[acceso.tono]}`}
              >
                <span className="w-8 h-8 rounded-control bg-surface flex items-center justify-center text-cielo-ink shrink-0">
                  <Icono size={20} aria-hidden />
                </span>
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold leading-[1.4] text-ink">
                  {acceso.label}
                  {acceso.externo && <ArrowUpRight size={14} aria-hidden className="shrink-0" />}
                </span>
                <span className="text-[11px] font-medium leading-[1.4] text-ink-muted">
                  {acceso.descripcion}
                </span>
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={cerrarSesion}
          disabled={cerrandoSesion}
          className="h-11 w-full shrink-0 rounded-full border-[1.5px] border-border bg-surface text-[13px] font-semibold text-ink cursor-pointer transition-colors hover:bg-canvas disabled:opacity-60 disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {cerrandoSesion ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </button>
      </div>
    </>
  );
}
