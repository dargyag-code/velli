'use client';

import React, { useEffect, useState } from 'react';
import { Check, CircleAlert, Copy, Mail, MessageCircle, Send, TriangleAlert } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import {
  CLASE_AVISO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_BOTON_SECUNDARIO,
  CLASE_CAMPO,
  CLASE_DESHABILITADO,
  CLASE_ETIQUETA_CAMPO,
  claseSegmento,
} from '@/components/aire/clases';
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
          <p className="m-0 text-secundario text-tinta-2">
            Envía este enlace a <strong className="text-tinta">{resultado.invitacion.email}</strong>{' '}
            ({ETIQUETA_ROL_INVITACION[resultado.invitacion.role]}). Vence el{' '}
            <span className="tabular-nums">{formatearVencimiento(resultado.invitacion.expiresAt)}</span>.
            Solo se muestra ahora: si lo pierdes, genera uno nuevo.
          </p>
          <input
            readOnly
            value={resultado.enlaces.enlace}
            aria-label="Enlace de invitación"
            onFocus={(e) => e.currentTarget.select()}
            className={CLASE_CAMPO}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void copiar()}
              className={CLASE_BOTON_SECUNDARIO}
            >
              {copiado ? (
                <Check size={18} aria-hidden="true" />
              ) : (
                <Copy size={18} aria-hidden="true" />
              )}
              <span>{copiado ? 'Enlace copiado' : 'Copiar enlace'}</span>
            </button>
            <a
              href={resultado.enlaces.urlWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              className={CLASE_BOTON_SECUNDARIO}
            >
              <MessageCircle size={18} aria-hidden="true" />
              <span>Enviar por WhatsApp</span>
            </a>
          </div>
          <a
            href={resultado.enlaces.urlCorreo}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-secundario font-semibold text-tinta underline underline-offset-4"
          >
            <Mail size={16} aria-hidden="true" />
            <span>Enviar por correo</span>
          </a>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <label className="block">
            <span className={CLASE_ETIQUETA_CAMPO}>Correo de la cuenta</span>
            <input
              type="email"
              autoComplete="off"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              placeholder="correo@ejemplo.com"
              className={CLASE_CAMPO}
            />
          </label>

          <div>
            <span className={CLASE_ETIQUETA_CAMPO}>Rol</span>
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-control bg-neutro"
              role="radiogroup"
              aria-label="Rol de la cuenta"
            >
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
                    className={`${claseSegmento(activo)} ${CLASE_DESHABILITADO}`}
                  >
                    {ETIQUETA_ROL_INVITACION[opcion]}
                  </button>
                );
              })}
            </div>
            <p className="m-0 mt-1.5 text-secundario text-tinta-2">
              {rol === 'specialist'
                ? 'Especialista: ve su agenda, atiende y cotiza a sus clientes, sin costos, comisiones ni reportes del estudio.'
                : 'Administración: gestiona agenda, servicios, insumos, equipo y reportes; no cambia el plan.'}
              {motivoSinAdministracion ? ` ${motivoSinAdministracion}` : ''}
            </p>
          </div>

          {especialista ? (
            <p className="m-0 text-secundario text-tinta-2">
              Al aceptar, la cuenta queda vinculada a <strong className="text-tinta">{especialista.nombre}</strong>
              {especialista.activo ? '.' : ', que se reactivará en tu equipo.'}
            </p>
          ) : rol === 'specialist' ? (
            <p className="m-0 text-secundario text-tinta-2">
              Al aceptar, se crea su ficha de especialista con el nombre de su cuenta.
            </p>
          ) : null}

          {bloqueadoPorCupo && (
            <div role="status" className={CLASE_AVISO}>
              <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
              <p className="m-0">{mensajeErrorInvitacion('tope_especialistas')}</p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-tarjeta bg-error-50 border border-error text-error text-secundario flex items-start gap-2.5"
            >
              <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
              <p className="m-0 font-semibold">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={enviando || bloqueadoPorCupo}
            aria-disabled={enviando || bloqueadoPorCupo}
            className={CLASE_BOTON_PRIMARIO_BLOQUE}
          >
            <Send size={18} aria-hidden="true" />
            <span>{enviando ? 'Generando enlace…' : 'Generar enlace de invitación'}</span>
          </button>
        </form>
      )}
    </Modal>
  );
}
