'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, LogOut, ShieldCheck, UserPlus } from 'lucide-react';
import { VeliLogoMark } from '@/components/v2/VelvetTopHeader';
import { createClient } from '@/lib/supabase/client';
import { friendlyAuthError } from '@/lib/errors';
import { LEGAL_VERSION } from '@/lib/legal';
import {
  ETIQUETA_ROL_INVITACION,
  formatearVencimiento,
  type CodigoErrorInvitacion,
  type InvitacionPublica,
} from '@/lib/equipo/invitaciones';
import { limpiarCacheOrganizacionHeader } from '@/lib/organizations/headerCache';

interface UnirseEquipoProps {
  token: string;
  invitacion: InvitacionPublica;
  limitado: boolean;
}

type ModoAcceso = 'registro' | 'ingreso';

const TEXTO_ESTADO_CERRADO: Record<Exclude<InvitacionPublica['estado'], 'pendiente'>, string> = {
  no_encontrada: 'Este enlace de invitación no es válido. Pide uno nuevo al estudio.',
  vencida: 'Esta invitación venció. Pide al estudio un enlace nuevo.',
  revocada: 'El estudio revocó esta invitación. Si aún te quieren en el equipo, pide un enlace nuevo.',
  aceptada: 'Esta invitación ya se aceptó. Inicia sesión para entrar al estudio.',
};

const CLASE_INPUT =
  'w-full min-h-[44px] px-3.5 rounded-lg bg-white border border-[#E4E4E7] text-sm text-[#111111] placeholder-[#71717A]';

/**
 * Pantalla pública `/unirse/<token>` (#05): la persona invitada crea su cuenta
 * o inicia sesión aquí mismo y acepta la invitación con el correo invitado.
 * Nunca muestra costos, comisiones ni datos del estudio más allá de su nombre.
 */
export default function UnirseEquipo({ token, invitacion, limitado }: UnirseEquipoProps) {
  const router = useRouter();
  // `undefined` mientras se lee la sesión; `null` sin sesión.
  const [correoSesion, setCorreoSesion] = useState<string | null | undefined>(undefined);
  const [modo, setModo] = useState<ModoAcceso>('registro');
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [clave2, setClave2] = useState('');
  const [aceptoLegal, setAceptoLegal] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codigoError, setCodigoError] = useState<CodigoErrorInvitacion | null>(null);
  const [confirmaCorreo, setConfirmaCorreo] = useState(false);
  const [unido, setUnido] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let vivo = true;
    // `getUser` espera a que el cliente termine de leer el enlace de
    // confirmación de correo (si la persona vuelve desde su bandeja).
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (vivo) setCorreoSesion(data.user?.email ?? null);
      })
      .catch(() => {
        if (vivo) setCorreoSesion(null);
      });
    const { data: suscripcion } = supabase.auth.onAuthStateChange((_evento, sesion) => {
      if (vivo) setCorreoSesion(sesion?.user?.email ?? null);
    });
    return () => {
      vivo = false;
      suscripcion.subscription.unsubscribe();
    };
  }, []);

  const aceptar = useCallback(async () => {
    setOcupado(true);
    setError(null);
    setCodigoError(null);
    try {
      const res = await fetch('/api/equipo/invitaciones/aceptar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
        cache: 'no-store',
      });
      const datos = (await res.json().catch(() => ({}))) as {
        error?: string;
        codigo?: CodigoErrorInvitacion;
        destino?: string;
      };
      if (!res.ok) {
        setError(datos.error ?? 'No se pudo aceptar la invitación.');
        setCodigoError(datos.codigo ?? null);
        setOcupado(false);
        return;
      }
      setUnido(true);
      limpiarCacheOrganizacionHeader();
      router.replace(datos.destino === '/agenda' ? '/agenda' : '/');
      router.refresh();
    } catch {
      setError('Sin conexión. Revisa tu internet e intenta de nuevo.');
      setOcupado(false);
    }
  }, [router, token]);

  const cerrarSesion = async () => {
    setOcupado(true);
    try {
      await createClient().auth.signOut();
    } finally {
      limpiarCacheOrganizacionHeader();
      setCorreoSesion(null);
      setError(null);
      setCodigoError(null);
      setOcupado(false);
    }
  };

  const registrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nombre.trim()) return setError('Escribe tu nombre');
    if (!correo.trim()) return setError('Escribe el correo invitado');
    if (clave.length < 6) return setError('La contraseña debe tener al menos 6 caracteres');
    if (clave !== clave2) return setError('Las contraseñas no coinciden');
    if (!aceptoLegal) return setError('Acepta los Términos y la Política de privacidad');

    setOcupado(true);
    const { data, error: errRegistro } = await createClient().auth.signUp({
      email: correo.trim().toLowerCase(),
      password: clave,
      options: {
        data: { nombre: nombre.trim(), legal_version: LEGAL_VERSION },
        emailRedirectTo: `${window.location.origin}/unirse/${token}`,
      },
    });
    if (errRegistro) {
      setError(friendlyAuthError(errRegistro.message));
      setOcupado(false);
      return;
    }
    if (data.session) {
      setCorreoSesion(data.session.user.email ?? null);
      await aceptar();
      return;
    }
    setConfirmaCorreo(true);
    setOcupado(false);
  };

  const ingresar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!correo.trim() || !clave) return setError('Escribe tu correo y tu contraseña');
    setOcupado(true);
    const { data, error: errIngreso } = await createClient().auth.signInWithPassword({
      email: correo.trim().toLowerCase(),
      password: clave,
    });
    if (errIngreso) {
      setError(friendlyAuthError(errIngreso.message));
      setOcupado(false);
      return;
    }
    setCorreoSesion(data.user?.email ?? null);
    await aceptar();
  };

  const nombreEstudio = invitacion.nombreEstudio ?? 'un estudio';
  const rol = invitacion.rol ? ETIQUETA_ROL_INVITACION[invitacion.rol] : null;

  return (
    <div className="min-h-screen w-full bg-[#FAFAFA] text-[#111111] flex flex-col justify-between px-4 py-8 sm:px-8">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <VeliLogoMark size={30} />
          <span className="px-2.5 py-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[11px] font-semibold text-[#52525B]">
            Invitación al equipo
          </span>
        </div>

        <div className="my-auto py-8 space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111111]">
              {invitacion.estado === 'pendiente'
                ? `Únete al equipo de ${nombreEstudio}`
                : 'Invitación no disponible'}
            </h1>
            {invitacion.estado === 'pendiente' && (
              <p className="m-0 text-sm text-[#52525B] leading-relaxed">
                Te invitaron con el rol <strong className="text-[#111111]">{rol}</strong>. Usa el
                correo <span className="font-mono text-[#111111]">{invitacion.correoEnmascarado}</span>
                {invitacion.expiresAt ? (
                  <>
                    {' '}· vence el{' '}
                    <span className="tabular-nums">{formatearVencimiento(invitacion.expiresAt)}</span>
                  </>
                ) : null}
                .
              </p>
            )}
          </div>

          {limitado ? (
            <div role="alert" className="p-4 rounded-xl bg-white border border-[#E4E4E7] text-sm text-[#52525B]">
              Demasiados intentos desde esta conexión. Espera unos minutos y vuelve a abrir el enlace.
            </div>
          ) : invitacion.estado !== 'pendiente' ? (
            <div className="p-5 rounded-xl bg-white border border-[#E4E4E7] space-y-4">
              <p className="m-0 text-sm text-[#52525B] leading-relaxed">
                {TEXTO_ESTADO_CERRADO[invitacion.estado]}
              </p>
              <Link
                href="/auth/login"
                className="w-full min-h-[44px] px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 no-underline"
              >
                <span>Ir a iniciar sesión</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          ) : unido ? (
            <div className="p-5 rounded-xl bg-white border border-[#E4E4E7] flex items-center gap-3">
              <CheckCircle2 size={20} className="text-[#15803D] shrink-0" />
              <span className="text-sm font-semibold text-[#111111]">
                Listo, ya eres parte del equipo. Abriendo tu espacio de trabajo…
              </span>
            </div>
          ) : confirmaCorreo ? (
            <div className="p-5 rounded-xl bg-white border border-[#E4E4E7] space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#15803D]">
                Confirma tu correo
              </span>
              <p className="m-0 text-sm text-[#52525B] leading-relaxed">
                Te enviamos un enlace de confirmación a{' '}
                <strong className="text-[#111111]">{correo.trim().toLowerCase()}</strong>. Ábrelo
                desde este mismo dispositivo: te traerá de vuelta aquí para unirte al equipo. Si te
                lleva a otra página, inicia sesión y vuelve a abrir esta invitación.
              </p>
            </div>
          ) : correoSesion === undefined ? (
            <div className="p-5 rounded-xl bg-white border border-[#E4E4E7]">
              <div className="skeleton-shimmer h-10 w-full rounded-lg" aria-hidden />
            </div>
          ) : correoSesion ? (
            <div className="p-5 rounded-xl bg-white border border-[#E4E4E7] space-y-4">
              <p className="m-0 text-sm text-[#52525B] leading-relaxed">
                Sesión iniciada como <strong className="text-[#111111]">{correoSesion}</strong>.
              </p>
              {error && <AvisoError texto={error} />}
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void aceptar()}
                className="w-full min-h-[44px] px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer border-0"
              >
                <UserPlus size={15} />
                <span>{ocupado ? 'Uniéndote al equipo…' : 'Aceptar invitación'}</span>
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void cerrarSesion()}
                className={`w-full min-h-[40px] px-4 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  codigoError === 'otro_correo' || codigoError === 'cuenta_con_otro_estudio'
                    ? 'text-[#111111]'
                    : 'text-[#52525B]'
                }`}
              >
                <LogOut size={14} />
                <span>Usar otra cuenta</span>
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
              <div className="grid grid-cols-2 p-1.5 gap-1.5 border-b border-[#E4E4E7]" role="tablist">
                {(
                  [
                    ['registro', 'Crear cuenta'],
                    ['ingreso', 'Ya tengo cuenta'],
                  ] as const
                ).map(([valor, etiqueta]) => (
                  <button
                    key={valor}
                    type="button"
                    role="tab"
                    aria-selected={modo === valor}
                    onClick={() => {
                      setModo(valor);
                      setError(null);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-bold border-0 cursor-pointer transition-colors ${
                      modo === valor
                        ? 'bg-[#111111] text-white'
                        : 'bg-transparent text-[#52525B] hover:bg-[#F4F4F5]'
                    }`}
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>

              <form
                onSubmit={modo === 'registro' ? registrar : ingresar}
                className="p-5 space-y-3.5"
              >
                {modo === 'registro' && (
                  <label className="block">
                    <span className="block text-xs font-semibold text-[#111111] mb-1.5">Tu nombre</span>
                    <input
                      type="text"
                      autoComplete="name"
                      maxLength={80}
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Nombre y apellido"
                      className={CLASE_INPUT}
                    />
                  </label>
                )}
                <label className="block">
                  <span className="block text-xs font-semibold text-[#111111] mb-1.5">
                    Correo invitado
                  </span>
                  <input
                    type="email"
                    autoComplete="email"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    placeholder={invitacion.correoEnmascarado ?? 'tu@correo.com'}
                    className={CLASE_INPUT}
                  />
                </label>
                <div className={modo === 'registro' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                  <label className="block">
                    <span className="block text-xs font-semibold text-[#111111] mb-1.5">Contraseña</span>
                    <input
                      type="password"
                      autoComplete={modo === 'registro' ? 'new-password' : 'current-password'}
                      value={clave}
                      onChange={(e) => setClave(e.target.value)}
                      placeholder={modo === 'registro' ? 'Mín. 6 caracteres' : '••••••••'}
                      className={CLASE_INPUT}
                    />
                  </label>
                  {modo === 'registro' && (
                    <label className="block">
                      <span className="block text-xs font-semibold text-[#111111] mb-1.5">
                        Confirmar contraseña
                      </span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={clave2}
                        onChange={(e) => setClave2(e.target.value)}
                        placeholder="Repite tu contraseña"
                        className={CLASE_INPUT}
                      />
                    </label>
                  )}
                </div>

                {modo === 'registro' && (
                  <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={aceptoLegal}
                      onChange={(e) => setAceptoLegal(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#111111] cursor-pointer shrink-0"
                    />
                    <span className="text-xs text-[#52525B] leading-relaxed">
                      He leído y acepto los{' '}
                      <Link
                        href="/legal/terminos"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#111111] font-semibold hover:underline"
                      >
                        Términos de uso
                      </Link>{' '}
                      y la{' '}
                      <Link
                        href="/legal/privacidad"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#111111] font-semibold hover:underline"
                      >
                        Política de privacidad
                      </Link>
                      .
                    </span>
                  </label>
                )}

                {error && <AvisoError texto={error} />}

                <button
                  type="submit"
                  disabled={ocupado || (modo === 'registro' && !aceptoLegal)}
                  className="w-full min-h-[44px] px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer border-0"
                >
                  <span>
                    {ocupado
                      ? 'Un momento…'
                      : modo === 'registro'
                        ? 'Crear cuenta y unirme'
                        : 'Entrar y unirme'}
                  </span>
                  <ArrowRight size={15} />
                </button>
              </form>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#71717A] pt-4 border-t border-[#E4E4E7]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={13} /> Solo verás la información que tu rol permite
          </span>
          <span className="text-[11px]">Veli · 2026</span>
        </div>
      </div>
    </div>
  );
}

function AvisoError({ texto }: { texto: string }) {
  return (
    <div
      role="alert"
      className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-[#DC2626] text-xs font-medium leading-relaxed"
    >
      {texto}
    </div>
  );
}
