'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { KeyRound, RefreshCw, ShieldOff, UserPlus, X } from 'lucide-react';
import { showToast } from '@/lib/toast';
import { describirCupoEspecialistas } from '@/lib/equipo/cupos';
import { ETIQUETA_ROL_INVITACION, formatearVencimiento } from '@/lib/equipo/invitaciones';
import {
  ErrorEquipo,
  obtenerResumenEquipo,
  revocarAccesoMiembro,
  revocarInvitacionEquipo,
  type InvitacionEquipo,
  type MiembroEquipo,
  type ResumenAccesoEquipo,
} from '@/lib/equipo/cliente';
import type { EspecialistaInvitable, SolicitudInvitacion } from './ModalInvitacionEquipo';

/** Resumen del equipo con acceso (#05, #06) y recarga bajo demanda. */
export function useResumenEquipo(habilitado: boolean) {
  const [resumen, setResumen] = useState<ResumenAccesoEquipo | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    if (!habilitado) return;
    setCargando(true);
    try {
      setResumen(await obtenerResumenEquipo());
      setError(null);
    } catch (err) {
      setError(err instanceof ErrorEquipo ? err.message : 'No se pudo cargar el equipo.');
    } finally {
      setCargando(false);
    }
  }, [habilitado]);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  return { resumen, cargando, error, recargar };
}

const ETIQUETA_ROL_CUENTA: Record<MiembroEquipo['role'], string> = {
  owner: 'Titular',
  manager: ETIQUETA_ROL_INVITACION.manager,
  specialist: ETIQUETA_ROL_INVITACION.specialist,
};

interface PanelAccesoEquipoProps {
  resumen: ResumenAccesoEquipo | null;
  cargando: boolean;
  error: string | null;
  /** Fichas de especialista del estudio, para mostrar a quién se vincula cada cuenta. */
  especialistas: ReadonlyArray<EspecialistaInvitable>;
  esTitular: boolean;
  onInvitar: (solicitud: SolicitudInvitacion) => void;
  onActualizar: () => void | Promise<void>;
}

/**
 * Accesos al estudio: cuentas activas con su correo real, invitaciones
 * pendientes y cupo de especialistas del plan. Revocar acceso desactiva la
 * membresía sin borrar la fila del especialista ni su historial de nómina.
 */
export default function PanelAccesoEquipo({
  resumen,
  cargando,
  error,
  especialistas,
  esTitular,
  onInvitar,
  onActualizar,
}: PanelAccesoEquipoProps) {
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [procesando, setProcesando] = useState<string | null>(null);
  const especialistaPorId = new Map(especialistas.map((e) => [e.id, e]));

  const revocarAcceso = async (miembro: MiembroEquipo) => {
    setProcesando(miembro.id);
    try {
      await revocarAccesoMiembro(miembro.id);
      showToast('Acceso revocado. Su ficha y su historial siguen en el estudio.', 'success');
      setConfirmando(null);
      await onActualizar();
    } catch (err) {
      showToast(err instanceof ErrorEquipo ? err.message : 'No se pudo revocar el acceso', 'error');
    } finally {
      setProcesando(null);
    }
  };

  const revocarInvitacion = async (invitacion: InvitacionEquipo) => {
    setProcesando(invitacion.id);
    try {
      await revocarInvitacionEquipo(invitacion.id);
      showToast('Invitación revocada: el enlace ya no sirve', 'success');
      await onActualizar();
    } catch (err) {
      showToast(err instanceof ErrorEquipo ? err.message : 'No se pudo revocar la invitación', 'error');
    } finally {
      setProcesando(null);
    }
  };

  const cupo = resumen?.cupo ?? null;
  const puedeGestionar = (rol: MiembroEquipo['role']) =>
    rol !== 'owner' && (rol === 'specialist' || Boolean(resumen?.gestionaAdministradores));

  return (
    <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center shrink-0">
            <KeyRound size={17} className="text-[#111111]" />
          </div>
          <div className="min-w-0">
            <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
              Accesos al estudio
            </h2>
            {cupo && (
              <p className="m-0 text-xs text-[#52525B] tabular-nums">{describirCupoEspecialistas(cupo)}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onInvitar({ especialista: null })}
          className="min-h-[40px] px-3.5 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border-none"
        >
          <UserPlus size={14} />
          <span>Invitar una cuenta</span>
        </button>
      </div>

      {cupo?.lleno && (
        <div
          role="status"
          className="p-3 rounded-lg bg-[#FFFBEB] border border-[#B45309]/30 text-[#B45309] text-xs font-medium leading-relaxed"
        >
          {cupo.excedido
            ? 'Tu equipo supera el tope de especialistas activos de tu plan. Sigue operando y liquidando normalmente; para sumar a alguien, desactiva un especialista o cambia de plan.'
            : 'Llegaste al tope de especialistas activos de tu plan. Para sumar a alguien, desactiva un especialista o cambia de plan.'}
          {esTitular && (
            <>
              {' '}
              <Link href="/planes" className="font-bold text-[#B45309] underline underline-offset-2">
                Ver planes
              </Link>
            </>
          )}
        </div>
      )}

      {error && !resumen ? (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7]">
          <span className="text-xs text-[#52525B]">{error}</span>
          <button
            type="button"
            onClick={() => void onActualizar()}
            className="min-h-[36px] px-3 rounded-lg bg-white border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw size={13} />
            <span>Reintentar</span>
          </button>
        </div>
      ) : !resumen && cargando ? (
        <div className="skeleton-shimmer h-14 w-full rounded-lg" aria-hidden />
      ) : resumen ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
              Cuentas con acceso
            </span>
            {resumen.miembros.map((m) => {
              const especialista = m.estilistaId
                ? especialistaPorId.get(m.estilistaId)?.nombre
                : undefined;
              const enConfirmacion = confirmando === m.id;
              return (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-[#111111] truncate">
                        {m.nombre ?? m.email ?? 'Cuenta sin nombre'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E4E4E7] text-[10px] font-semibold text-[#52525B]">
                        {ETIQUETA_ROL_CUENTA[m.role]}
                      </span>
                      {m.esTuCuenta && (
                        <span className="px-2 py-0.5 rounded-md bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] font-semibold text-[#111111]">
                          Tu cuenta
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#71717A] mt-0.5 truncate">
                      {m.nombre && m.email ? m.email : null}
                      {especialista ? `${m.nombre && m.email ? ' · ' : ''}Ficha: ${especialista}` : null}
                    </div>
                  </div>

                  {!m.esTuCuenta && puedeGestionar(m.role) && (
                    <div className="flex items-center gap-1.5">
                      {enConfirmacion ? (
                        <>
                          <button
                            type="button"
                            disabled={procesando === m.id}
                            onClick={() => void revocarAcceso(m)}
                            className="min-h-[36px] px-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer border-none disabled:opacity-60"
                          >
                            <ShieldOff size={13} />
                            <span>{procesando === m.id ? 'Revocando…' : 'Sí, revocar'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={procesando === m.id}
                            onClick={() => setConfirmando(null)}
                            className="min-h-[36px] px-2.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-bold text-[#52525B] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmando(m.id)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#52525B] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldOff size={13} />
                          <span>Revocar acceso</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
              Invitaciones pendientes
            </span>
            {resumen.invitaciones.length === 0 ? (
              <p className="m-0 text-xs text-[#71717A]">
                No hay invitaciones abiertas. Usa «Dar acceso» en un especialista o «Invitar una cuenta».
              </p>
            ) : (
              resumen.invitaciones.map((inv) => {
                const ficha = inv.estilistaId ? especialistaPorId.get(inv.estilistaId) ?? null : null;
                const especialista = ficha?.nombre;
                const vencida = inv.estado === 'vencida';
                const gestionable = inv.role === 'specialist' || resumen.gestionaAdministradores;
                return (
                  <div
                    key={inv.id}
                    className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-[#111111] truncate">{inv.email}</span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#E4E4E7] text-[10px] font-semibold text-[#52525B]">
                          {ETIQUETA_ROL_INVITACION[inv.role]}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            vencida
                              ? 'bg-[#FEF2F2] border-[#DC2626]/30 text-[#DC2626]'
                              : 'bg-[#FFFBEB] border-[#B45309]/30 text-[#B45309]'
                          }`}
                        >
                          {vencida ? 'Vencida' : 'Pendiente'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#71717A] mt-0.5 tabular-nums">
                        {vencida ? 'Venció el ' : 'Vence el '}
                        {formatearVencimiento(inv.expiresAt)}
                        {especialista ? ` · Ficha: ${especialista}` : ''}
                      </div>
                    </div>
                    {gestionable && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={procesando === inv.id}
                          onClick={() =>
                            onInvitar({ especialista: ficha, correo: inv.email, rol: inv.role })
                          }
                          className="min-h-[36px] px-2.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw size={13} />
                          <span>Nuevo enlace</span>
                        </button>
                        <button
                          type="button"
                          disabled={procesando === inv.id}
                          onClick={() => void revocarInvitacion(inv)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#52525B] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <X size={13} />
                          <span>{procesando === inv.id ? 'Revocando…' : 'Revocar invitación'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
