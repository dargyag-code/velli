'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Mail, MessageCircle, Send } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { showToast } from '@/lib/toast';
import {
  ETIQUETA_ROL_INVITACION,
  ROLES_INVITACION,
  esCorreoValido,
  formatearVencimiento,
  mensajeErrorInvitacion,
  normalizarCorreo,
  type RolInvitacion,
} from '@/lib/equipo/invitaciones';
import { invitacionSumaEspecialista } from '@/lib/equipo/cupos';
import { crearInvitacionEquipo, ErrorEquipo, type InvitacionCreada } from '@/lib/equipo/cliente';

export interface EspecialistaInvitable {
  id: string;
  nombre: string;
  telefono?: string | null;
  activo: boolean;
}

export interface SolicitudInvitacion {
  especialista: EspecialistaInvitable | null;
  correo?: string;
  rol?: RolInvitacion;
}

interface ModalInvitacionEquipoProps {
  solicitud: SolicitudInvitacion | null;
  onCerrar: () => void;
  /** El plan permite el rol Administración (Salón, Corporativo o prueba). */
  permiteAdministradores: boolean;
  /** Quien invita es la cuenta titular (`owner`): solo ella invita a Administración. */
  gestionaAdministradores: boolean;
  /** El cupo de especialistas activos del plan está completo. */
  cupoLleno: boolean;
  onInvitado: () => void;
}

/**
 * Dar acceso / Invitar (#05): correo y rol → enlace único `/unirse/<token>`
 * con Copiar enlace, Enviar por WhatsApp (mensaje prearmado) y por correo.
 * El enlace se muestra una sola vez: si se pierde, se genera uno nuevo.
 */
export default function ModalInvitacionEquipo({
  solicitud,
  onCerrar,
  permiteAdministradores,
  gestionaAdministradores,
  cupoLleno,
  onInvitado,
}: ModalInvitacionEquipoProps) {
  const [correo, setCorreo] = useState('');
  const [rol, setRol] = useState<RolInvitacion>('specialist');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<InvitacionCreada | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!solicitud) return;
    setCorreo(solicitud.correo ?? '');
    setRol(solicitud.rol ?? 'specialist');
    setError(null);
    setResultado(null);
    setCopiado(false);
  }, [solicitud]);

  const especialista = solicitud?.especialista ?? null;
  const administracionDisponible = permiteAdministradores && gestionaAdministradores;
  const motivoSinAdministracion = !gestionaAdministradores
    ? 'Solo la cuenta titular invita a Administración.'
    : !permiteAdministradores
      ? mensajeErrorInvitacion('plan_sin_administradores')
      : null;
  const ocupaLugar = invitacionSumaEspecialista({ rol, especialista });
  const bloqueadoPorCupo = ocupaLugar && cupoLleno;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = normalizarCorreo(correo);
    if (!esCorreoValido(limpio)) {
      setError('Escribe un correo válido.');
      return;
    }
    if (bloqueadoPorCupo) {
      setError(mensajeErrorInvitacion('tope_especialistas'));
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const creada = await crearInvitacionEquipo({
        email: limpio,
        role: rol,
        estilistaId: especialista?.id ?? null,
      });
      setResultado(creada);
      onInvitado();
    } catch (err) {
      setError(err instanceof ErrorEquipo ? err.message : 'No se pudo crear la invitación.');
    } finally {
      setEnviando(false);
    }
  };

  const copiar = async () => {
    if (!resultado) return;
    try {
      await navigator.clipboard.writeText(resultado.enlaces.enlace);
      setCopiado(true);
      showToast('Enlace copiado', 'success');
    } catch {
      showToast('No se pudo copiar: selecciona el enlace y cópialo a mano', 'error');
    }
  };

  const titulo = resultado
    ? 'Invitación lista'
    : especialista
      ? `Dar acceso a ${especialista.nombre}`
      : 'Invitar una cuenta al equipo';

  return (
    <Modal open={Boolean(solicitud)} onClose={onCerrar} title={titulo} size="md">
      {resultado ? (
        <div className="space-y-4">
          <p className="m-0 text-sm text-[#52525B] leading-relaxed">
            Envía este enlace a <strong className="text-[#111111]">{resultado.invitacion.email}</strong>{' '}
            ({ETIQUETA_ROL_INVITACION[resultado.invitacion.role]}). Vence el{' '}
            <span className="tabular-nums">{formatearVencimiento(resultado.invitacion.expiresAt)}</span>.
            Solo se muestra ahora: si lo pierdes, genera uno nuevo.
          </p>
          <input
            readOnly
            value={resultado.enlaces.enlace}
            aria-label="Enlace de invitación"
            onFocus={(e) => e.currentTarget.select()}
            className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] font-mono text-xs text-[#111111]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void copiar()}
              className="min-h-[44px] px-4 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiado ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiado ? 'Enlace copiado' : 'Copiar enlace'}</span>
            </button>
            <a
              href={resultado.enlaces.urlWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 no-underline"
            >
              <MessageCircle size={14} />
              <span>Enviar por WhatsApp</span>
            </a>
          </div>
          <a
            href={resultado.enlaces.urlCorreo}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] hover:text-[#111111] underline underline-offset-4"
          >
            <Mail size={13} />
            <span>Enviar por correo</span>
          </a>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <label className="block">
            <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
              Correo de la cuenta
            </span>
            <input
              type="email"
              autoComplete="off"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="w-full min-h-[46px] px-4 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm text-[#111111] placeholder-[#71717A]"
            />
          </label>

          <div>
            <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
              Rol
            </span>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Rol de la cuenta">
              {ROLES_INVITACION.map((opcion) => {
                const deshabilitado = opcion === 'manager' && !administracionDisponible;
                const activo = rol === opcion;
                return (
                  <button
                    key={opcion}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    disabled={deshabilitado}
                    onClick={() => setRol(opcion)}
                    className={`min-h-[44px] px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      activo
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-[#F4F4F5]'
                    }`}
                  >
                    {ETIQUETA_ROL_INVITACION[opcion]}
                  </button>
                );
              })}
            </div>
            <p className="m-0 mt-1.5 text-[11px] text-[#71717A] leading-relaxed">
              {rol === 'specialist'
                ? 'Especialista: ve su agenda, atiende y cotiza a sus clientes, sin costos, comisiones ni reportes del estudio.'
                : 'Administración: gestiona agenda, servicios, insumos, equipo y reportes; no cambia el plan.'}
              {motivoSinAdministracion ? ` ${motivoSinAdministracion}` : ''}
            </p>
          </div>

          {especialista ? (
            <p className="m-0 text-xs text-[#52525B] leading-relaxed">
              Al aceptar, la cuenta queda vinculada a <strong className="text-[#111111]">{especialista.nombre}</strong>
              {especialista.activo ? '.' : ', que se reactivará en tu equipo.'}
            </p>
          ) : rol === 'specialist' ? (
            <p className="m-0 text-xs text-[#52525B] leading-relaxed">
              Al aceptar, se crea su ficha de especialista con el nombre de su cuenta.
            </p>
          ) : null}

          {bloqueadoPorCupo && (
            <div
              role="status"
              className="p-3 rounded-lg bg-[#FFFBEB] border border-[#B45309]/30 text-[#B45309] text-xs font-medium leading-relaxed"
            >
              {mensajeErrorInvitacion('tope_especialistas')}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-[#DC2626] text-xs font-medium leading-relaxed"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={enviando || bloqueadoPorCupo}
            className="w-full min-h-[46px] px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer border-none"
          >
            <Send size={14} />
            <span>{enviando ? 'Generando enlace…' : 'Generar enlace de invitación'}</span>
          </button>
        </form>
      )}
    </Modal>
  );
}
