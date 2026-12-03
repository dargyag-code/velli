'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  ChevronRight,
  LogOut,
  Settings,
  SlidersHorizontal,
  Store,
  type LucideIcon,
} from 'lucide-react';
import type { AccesoDrawerMas } from '@/lib/organizations';
import type { InsigniaPlan } from '@/lib/subscription/plans';
import { signOut } from '@/lib/profile';
import { showToast } from '@/lib/toast';
import { friendlyError } from '@/lib/errors';
import InsigniaPlanEstudio from '@/components/v2/InsigniaPlanEstudio';

// ══════════════════════════════════════════════════════════════════════════
// Drawer «Más» (móvil, Veli · Dirección «Aire» `DESIGN.md` §5.1): hoja inferior
// (`rounded-t-hoja bg-lienzo shadow-flotante`) con filas limpias de lista de
// 56px estilo menú de Notion y «Cerrar sesión» secundario al pie.
// ══════════════════════════════════════════════════════════════════════════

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
        className="lg:hidden fixed inset-0 z-40 bg-tinta/30 veli-fade-enter"
      />
      <div
        ref={hojaRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        className="lg:hidden fixed inset-x-0 z-50 mx-auto w-full max-w-[480px] bottom-[var(--veli-barra-movil-h)] max-h-[calc(100dvh_-_var(--veli-barra-movil-h)_-_24px)] overflow-y-auto rounded-t-hoja border border-b-0 border-borde bg-lienzo shadow-flotante pt-3 pb-[env(safe-area-inset-bottom)] flex flex-col outline-none veli-sheet-enter"
      >
        <div className="flex justify-center pb-2.5" aria-hidden="true">
          <span className="block h-1 w-10 rounded-full bg-borde" />
        </div>

        <div className="flex items-center justify-between gap-3 px-4 pb-3 border-b border-borde">
          <div className="min-w-0 flex-1">
            <h2
              id={tituloId}
              className="m-0 font-sans text-titulo-seccion text-tinta truncate"
            >
              {nombreEstudio}
            </h2>
            <p className="m-0 mt-0.5 text-leyenda text-tinta-2">
              Accesos del estudio
            </p>
          </div>
          {insignia && <InsigniaPlanEstudio insignia={insignia} className="shrink-0" />}
        </div>

        <nav aria-label="Más opciones" className="divide-y divide-borde">
          {accesos.map((acceso) => {
            const Icono = ICONO_ACCESO[acceso.key];
            return (
              <Link
                key={acceso.key}
                href={acceso.href}
                target={acceso.externo ? '_blank' : undefined}
                rel={acceso.externo ? 'noopener noreferrer' : undefined}
                onClick={() => onCerrar(false)}
                className="h-14 min-h-14 px-4 flex items-center justify-between gap-3 bg-lienzo hover:bg-bento text-tinta no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-tinta"
              >
                <span className="min-w-0 flex items-center gap-3">
                  <Icono size={18} strokeWidth={1.75} aria-hidden className="text-tinta-2 shrink-0" />
                  <span className="min-w-0 truncate text-cuerpo font-medium text-tinta">
                    {acceso.label}
                  </span>
                </span>
                <span className="inline-flex items-center gap-2 text-tinta-2 shrink-0">
                  <span className="text-leyenda text-tinta-2 truncate max-w-[140px]">
                    {acceso.descripcion}
                  </span>
                  {acceso.externo ? (
                    <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
                  ) : (
                    <ChevronRight size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
                  )}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-borde">
          <button
            type="button"
            onClick={cerrarSesion}
            disabled={cerrandoSesion}
            className="h-11 min-h-[44px] w-full shrink-0 rounded-control border border-borde-control bg-lienzo hover:bg-bento text-secundario font-semibold text-tinta inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:bg-neutro disabled:border-borde disabled:text-tinta-2 disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta"
          >
            <LogOut size={16} strokeWidth={1.75} aria-hidden />
            <span>{cerrandoSesion ? 'Cerrando sesión…' : 'Cerrar sesión'}</span>
          </button>
        </div>
      </div>
    </>
  );
}
