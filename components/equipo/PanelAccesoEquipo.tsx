'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarX,
  CircleAlert,
  Clock,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserPlus,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_AVISO,
  CLASE_BOTON_DESTRUCTIVO,
  CLASE_BOTON_DESTRUCTIVO_CONFIRMAR,
  CLASE_BOTON_FANTASMA,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
} from '@/components/aire/clases';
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

/** Ícono del chip de rol (DESIGN.md §5.5: todo chip lleva ícono). */
const ICONO_ROL: Record<MiembroEquipo['role'], LucideIcon> = {
  owner: KeyRound,
  manager: ShieldCheck,
  specialist: UserCheck,
};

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
    <section className="bg-lienzo rounded-tarjeta border border-borde p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-control bg-neutro flex items-center justify-center shrink-0">
            <KeyRound size={18} aria-hidden="true" className="text-tinta" />
          </div>
          <div className="min-w-0">
            <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
              Accesos al estudio
            </h2>
            {cupo && (
              <p className="m-0 text-secundario text-tinta-2 tabular-nums">{describirCupoEspecialistas(cupo)}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onInvitar({ especialista: null })}
          className={CLASE_BOTON_SECUNDARIO_COMPACTO}
        >
          <UserPlus size={16} aria-hidden="true" />
          <span>Invitar una cuenta</span>
        </button>
      </div>

      {cupo?.lleno && (
        <div role="status" className={CLASE_AVISO}>
          <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
          <p className="m-0">
          {cupo.excedido
            ? 'Tu equipo supera el tope de especialistas activos de tu plan. Sigue operando y liquidando normalmente; para sumar a alguien, desactiva un especialista o cambia de plan.'
            : 'Llegaste al tope de especialistas activos de tu plan. Para sumar a alguien, desactiva un especialista o cambia de plan.'}
          {esTitular && (
            <>
              {' '}
              <Link href="/planes" className="font-semibold text-aviso underline underline-offset-2">
                Ver planes
              </Link>
            </>
          )}
          </p>
        </div>
      )}

      {error && !resumen ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-tarjeta bg-error-50 border border-error"
        >
          <span className="inline-flex items-start gap-2 text-secundario text-error">
            <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => void onActualizar()}
            className={CLASE_BOTON_SECUNDARIO_COMPACTO}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Reintentar</span>
          </button>
        </div>
      ) : !resumen && cargando ? (
        <div className="skeleton-shimmer h-14 w-full rounded-control" aria-hidden />
      ) : resumen ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <h3 className="m-0 text-secundario font-semibold text-tinta">Cuentas con acceso</h3>
            {resumen.miembros.map((m) => {
              const especialista = m.estilistaId
                ? especialistaPorId.get(m.estilistaId)?.nombre
                : undefined;
              const enConfirmacion = confirmando === m.id;
              return (
                <div
                  key={m.id}
                  className="min-h-16 p-3 rounded-tarjeta bg-lienzo border border-borde flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-secundario font-semibold text-tinta truncate">
                        {m.nombre ?? m.email ?? 'Cuenta sin nombre'}
                      </span>
                      <ChipAire tono="neutro" icono={ICONO_ROL[m.role]}>
                        {ETIQUETA_ROL_CUENTA[m.role]}
                      </ChipAire>
                      {m.esTuCuenta && (
                        <ChipAire tono="neutro-tinta" icono={UserRound}>
                          Tu cuenta
                        </ChipAire>
                      )}
                    </div>
                    <div className="text-secundario text-tinta-2 mt-0.5 truncate">
                      {m.nombre && m.email ? m.email : null}
                      {especialista ? `${m.nombre && m.email ? ' · ' : ''}Ficha: ${especialista}` : null}
                    </div>
                  </div>

                  {!m.esTuCuenta && puedeGestionar(m.role) && (
                    enConfirmacion ? (
                      // Confirmación en línea: el único lugar con relleno de error.
                      <div
                        role="alertdialog"
                        aria-label={`Revocar el acceso de ${m.nombre ?? m.email ?? 'esta cuenta'}`}
                        className="basis-full sm:basis-auto flex flex-wrap items-center justify-end gap-2"
                      >
                        <span className="text-secundario text-tinta">¿Revocar el acceso?</span>
                        <button
                          type="button"
                          disabled={procesando === m.id}
                          onClick={() => setConfirmando(null)}
                          className={CLASE_BOTON_FANTASMA}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={procesando === m.id}
                          onClick={() => void revocarAcceso(m)}
                          className={CLASE_BOTON_DESTRUCTIVO_CONFIRMAR}
                        >
                          <ShieldOff size={16} aria-hidden="true" />
                          <span>{procesando === m.id ? 'Revocando…' : 'Sí, revocar'}</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmando(m.id)}
                        className={CLASE_BOTON_DESTRUCTIVO}
                      >
                        <ShieldOff size={16} aria-hidden="true" />
                        <span>Revocar acceso</span>
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <h3 className="m-0 text-secundario font-semibold text-tinta">Invitaciones pendientes</h3>
            {resumen.invitaciones.length === 0 ? (
              <p className="m-0 text-secundario text-tinta-2">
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
                    className="min-h-16 p-3 rounded-tarjeta bg-lienzo border border-borde flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-secundario font-semibold text-tinta truncate">{inv.email}</span>
                        <ChipAire tono="neutro" icono={ICONO_ROL[inv.role]}>
                          {ETIQUETA_ROL_INVITACION[inv.role]}
                        </ChipAire>
                        {/* Vencer es un estado, no un error: neutro con ícono. */}
                        {vencida ? (
                          <ChipAire tono="neutro" icono={CalendarX}>
                            Vencida
                          </ChipAire>
                        ) : (
                          <ChipAire tono="aviso" icono={Clock}>
                            Pendiente
                          </ChipAire>
                        )}
                      </div>
                      <div className="text-secundario text-tinta-2 mt-0.5 tabular-nums">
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
                          className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                        >
                          <RefreshCw size={16} aria-hidden="true" />
                          <span>Nuevo enlace</span>
                        </button>
                        <button
                          type="button"
                          disabled={procesando === inv.id}
                          onClick={() => void revocarInvitacion(inv)}
                          className={CLASE_BOTON_DESTRUCTIVO}
                        >
                          <X size={16} aria-hidden="true" />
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
