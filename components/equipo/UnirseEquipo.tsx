'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CircleAlert, CircleCheck, LogOut, ShieldCheck, UserPlus } from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BENTO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_BOTON_SECUNDARIO_BLOQUE,
  CLASE_CAMPO,
  CLASE_ETIQUETA_CAMPO,
  CLASE_PISTA_SEGMENTADO,
  claseSegmento,
} from '@/components/aire/clases';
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
    <div className="min-h-screen w-full bg-lienzo text-tinta flex flex-col justify-between px-4 py-8 sm:px-8">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-3">
          <VeliLogoMark size={28} />
          <ChipAire tono="neutro-tinta" icono={UserPlus}>
            Invitación al equipo
          </ChipAire>
        </div>

        <div className="my-auto py-8 space-y-5">
          <div className="space-y-1.5">
            <h1 className="m-0 text-titulo-pagina text-tinta">
              {invitacion.estado === 'pendiente'
                ? `Únete al equipo de ${nombreEstudio}`
                : 'Invitación no disponible'}
            </h1>
            {invitacion.estado === 'pendiente' && (
              <p className="m-0 text-cuerpo text-tinta-2">
                Te invitaron con el rol <strong className="font-semibold text-tinta">{rol}</strong>. Usa el
                correo <span className="font-mono text-codigo text-tinta">{invitacion.correoEnmascarado}</span>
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
            <div role="alert" className={`${CLASE_BENTO} text-cuerpo text-tinta-2`}>
              Demasiados intentos desde esta conexión. Espera unos minutos y vuelve a abrir el enlace.
            </div>
          ) : invitacion.estado !== 'pendiente' ? (
            <div className={`${CLASE_BENTO} space-y-4`}>
              <p className="m-0 text-cuerpo text-tinta-2">
                {TEXTO_ESTADO_CERRADO[invitacion.estado]}
              </p>
              <Link href="/auth/login" className={CLASE_BOTON_PRIMARIO_BLOQUE}>
                <span>Ir a iniciar sesión</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          ) : unido ? (
            <div className={`${CLASE_BENTO} flex items-center gap-3`}>
              <CircleCheck size={20} aria-hidden="true" className="text-exito shrink-0" />
              <span className="text-cuerpo font-medium text-tinta">
                Listo, ya eres parte del equipo. Abriendo tu espacio de trabajo…
              </span>
            </div>
          ) : confirmaCorreo ? (
            <div className={`${CLASE_BENTO} space-y-2.5`}>
              <ChipAire tono="exito" icono={CircleCheck}>
                Confirma tu correo
              </ChipAire>
              <p className="m-0 text-cuerpo text-tinta-2">
                Te enviamos un enlace de confirmación a{' '}
                <strong className="font-semibold text-tinta">{correo.trim().toLowerCase()}</strong>. Ábrelo
                desde este mismo dispositivo: te traerá de vuelta aquí para unirte al equipo. Si te
                lleva a otra página, inicia sesión y vuelve a abrir esta invitación.
              </p>
            </div>
          ) : correoSesion === undefined ? (
            <div className={CLASE_BENTO}>
              <div className="skeleton-shimmer h-11 w-full rounded-control" aria-hidden />
            </div>
          ) : correoSesion ? (
            <div className={`${CLASE_BENTO} space-y-4`}>
              <p className="m-0 text-cuerpo text-tinta-2">
                Sesión iniciada como <strong className="font-semibold text-tinta">{correoSesion}</strong>.
              </p>
              {error && <AvisoError texto={error} />}
              <button
                type="button"
                disabled={ocupado}
                aria-disabled={ocupado}
                onClick={() => void aceptar()}
                className={CLASE_BOTON_PRIMARIO_BLOQUE}
              >
                <UserPlus size={18} aria-hidden="true" />
                <span>{ocupado ? 'Guardando…' : 'Aceptar invitación'}</span>
              </button>
              <button
                type="button"
                disabled={ocupado}
                aria-disabled={ocupado}
                onClick={() => void cerrarSesion()}
                className={`${CLASE_BOTON_SECUNDARIO_BLOQUE} ${
                  codigoError === 'otro_correo' || codigoError === 'cuenta_con_otro_estudio'
                    ? 'font-semibold'
                    : ''
                }`}
              >
                <LogOut size={16} aria-hidden="true" />
                <span>Usar otra cuenta</span>
              </button>
            </div>
          ) : (
            <div className={`${CLASE_BENTO} space-y-4`}>
              <div className={`grid grid-cols-2 ${CLASE_PISTA_SEGMENTADO}`} role="tablist">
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
                    className={claseSegmento(modo === valor)}
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>

              <form
                onSubmit={modo === 'registro' ? registrar : ingresar}
                className="space-y-4"
              >
                {modo === 'registro' && (
                  <label className="block">
                    <span className={CLASE_ETIQUETA_CAMPO}>Tu nombre</span>
                    <input
                      type="text"
                      autoComplete="name"
                      maxLength={80}
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Nombre y apellido"
                      className={CLASE_CAMPO}
                    />
                  </label>
                )}
                <label className="block">
                  <span className={CLASE_ETIQUETA_CAMPO}>
                    Correo invitado
                  </span>
                  <input
                    type="email"
                    autoComplete="email"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    placeholder={invitacion.correoEnmascarado ?? 'tu@correo.com'}
                    className={CLASE_CAMPO}
                  />
                </label>
                <div className={modo === 'registro' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                  <label className="block">
                    <span className={CLASE_ETIQUETA_CAMPO}>Contraseña</span>
                    <input
                      type="password"
                      autoComplete={modo === 'registro' ? 'new-password' : 'current-password'}
                      value={clave}
                      onChange={(e) => setClave(e.target.value)}
                      placeholder={modo === 'registro' ? 'Mín. 6 caracteres' : '••••••••'}
                      className={CLASE_CAMPO}
                    />
                  </label>
                  {modo === 'registro' && (
                    <label className="block">
                      <span className={CLASE_ETIQUETA_CAMPO}>
                        Confirmar contraseña
                      </span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={clave2}
                        onChange={(e) => setClave2(e.target.value)}
                        placeholder="Repite tu contraseña"
                        className={CLASE_CAMPO}
                      />
                    </label>
                  )}
                </div>

                {modo === 'registro' && (
                  <label className="min-h-[44px] flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={aceptoLegal}
                      onChange={(e) => setAceptoLegal(e.target.checked)}
                      className="mt-0.5 w-5 h-5 accent-tinta cursor-pointer shrink-0"
                    />
                    <span className="text-secundario text-tinta-2">
                      He leído y acepto los{' '}
                      <Link
                        href="/legal/terminos"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-tinta underline underline-offset-[3px]"
                      >
                        Términos de uso
                      </Link>{' '}
                      y la{' '}
                      <Link
                        href="/legal/privacidad"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-tinta underline underline-offset-[3px]"
                      >
                        Política de privacidad
                      </Link>
                      .
                    </span>
                  </label>
                )}

                {error && <AvisoError texto={error} />}

                <div className="space-y-1.5">
                  <button
                    type="submit"
                    disabled={ocupado || (modo === 'registro' && !aceptoLegal)}
                    aria-disabled={ocupado || (modo === 'registro' && !aceptoLegal)}
                    className={CLASE_BOTON_PRIMARIO_BLOQUE}
                  >
                    <span>
                      {ocupado
                        ? 'Guardando…'
                        : modo === 'registro'
                          ? 'Crear cuenta y unirme'
                          : 'Entrar y unirme'}
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                  {modo === 'registro' && !aceptoLegal && (
                    <p className="m-0 text-leyenda text-tinta-2 text-center">
                      Acepta los términos legales para continuar.
                    </p>
                  )}
                </div>
              </form>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 text-leyenda text-tinta-2 pt-4 border-t border-borde">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} aria-hidden="true" className="text-tinta shrink-0" />
            <span>Solo verás la información que tu rol permite</span>
          </span>
          <span className="tabular-nums shrink-0">Veli · 2026</span>
        </div>
      </div>
    </div>
  );
}

function AvisoError({ texto }: { texto: string }) {
  return (
    <div
      role="alert"
      className="p-3.5 rounded-tarjeta bg-error-50 border border-error text-secundario text-error flex items-start gap-2.5"
    >
      <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
      <span>{texto}</span>
    </div>
  );
}
