'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CircleAlert, CircleCheck, ShieldCheck, Sparkles } from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BENTO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_CAMPO,
  CLASE_ETIQUETA_CAMPO,
} from '@/components/aire/clases';
import { VeliLogoMark } from '@/components/v2/VelvetTopHeader';
import { createClient } from '@/lib/supabase/client';
import { friendlyAuthError } from '@/lib/errors';
import { LEGAL_VERSION } from '@/lib/legal';

export default function RegistroPage() {
  const router = useRouter();
  const [nombre, setNombre] = useState('');
  const [nombreSalon, setNombreSalon] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [autoLogged, setAutoLogged] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!nombre.trim()) return setError('Ingresa tu nombre');
    if (!email.trim()) return setError('Ingresa tu correo electrónico');
    if (password.length < 6) return setError('La contraseña debe tener al menos 6 caracteres');
    if (password !== password2) return setError('Las contraseñas no coinciden');
    if (!acceptedLegal) return setError('Debes aceptar los Términos y la Política de Privacidad');

    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          nombre: nombre.trim(),
          nombre_salon: nombreSalon.trim() || null,
          legal_version: LEGAL_VERSION,
        },
      },
    });
    setLoading(false);

    if (error) {
      console.error('[auth.signUp]', error);
      setError(friendlyAuthError(error.message));
      return;
    }

    if (data.session) {
      setAutoLogged(true);
    } else {
      setSuccess(true);
    }
  };

  const goOnboarding = () => {
    router.push('/onboarding');
    router.refresh();
  };

  return (
    <div className="min-h-screen w-full bg-lienzo text-tinta flex flex-col justify-between px-4 py-8 sm:px-8">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-3">
          <VeliLogoMark size={28} />
          <ChipAire tono="neutro-tinta" icono={Sparkles}>
            Prueba gratuita
          </ChipAire>
        </div>

        <div className="my-auto py-8">
          {autoLogged ? (
            <div className={`${CLASE_BENTO} text-center space-y-5`}>
              <div className="flex justify-center">
                <ChipAire tono="exito" icono={CircleCheck}>
                  Cuenta activada
                </ChipAire>
              </div>
              <div className="space-y-1.5">
                <h1 className="m-0 text-titulo-seccion text-tinta">
                  Hola, {nombre.trim().split(' ')[0] || 'Especialista'}
                </h1>
                <p className="m-0 text-cuerpo text-tinta-2">
                  Configura tu estudio en 3 pasos rápidos para dejar listos tus servicios, insumos de referencia y canal de WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={goOnboarding}
                className={CLASE_BOTON_PRIMARIO_BLOQUE}
              >
                <span>Configurar mi estudio</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          ) : success ? (
            <div className={`${CLASE_BENTO} text-center space-y-5`}>
              <div className="flex justify-center">
                <ChipAire tono="exito" icono={CircleCheck}>
                  Verifica tu correo
                </ChipAire>
              </div>
              <div className="space-y-1.5">
                <h1 className="m-0 text-titulo-seccion text-tinta">
                  Tu cuenta en Veli fue creada
                </h1>
                <p className="m-0 text-cuerpo text-tinta-2">
                  Enviamos un enlace de confirmación a <strong className="font-semibold text-tinta">{email}</strong>. Confírmalo en tu bandeja para ingresar.
                </p>
              </div>
              <Link href="/auth/login" className={CLASE_BOTON_PRIMARIO_BLOQUE}>
                <span>Ir a iniciar sesión</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="m-0 text-titulo-pagina text-tinta">
                  Activa tu estudio en Veli
                </h1>
                <p className="m-0 text-cuerpo text-tinta-2">
                  Cotiza tus servicios, controla insumos y liquida comisiones desde el primer día.
                </p>
              </div>

              <form
                onSubmit={handleSignup}
                className={`${CLASE_BENTO} space-y-4`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="registro-nombre" className={CLASE_ETIQUETA_CAMPO}>
                      Tu nombre *
                    </label>
                    <input
                      id="registro-nombre"
                      type="text"
                      autoComplete="name"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Mateo Rojas"
                      className={CLASE_CAMPO}
                    />
                  </div>

                  <div>
                    <label htmlFor="registro-estudio" className={CLASE_ETIQUETA_CAMPO}>
                      Nombre del estudio
                    </label>
                    <input
                      id="registro-estudio"
                      type="text"
                      autoComplete="organization"
                      value={nombreSalon}
                      onChange={(e) => setNombreSalon(e.target.value)}
                      placeholder="Estudio Norte"
                      className={CLASE_CAMPO}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="registro-email" className={CLASE_ETIQUETA_CAMPO}>
                    Correo electrónico *
                  </label>
                  <input
                    id="registro-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="hola@tuestudio.co"
                    className={CLASE_CAMPO}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="registro-password" className={CLASE_ETIQUETA_CAMPO}>
                      Contraseña *
                    </label>
                    <input
                      id="registro-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mín. 6 caracteres"
                      className={CLASE_CAMPO}
                    />
                  </div>

                  <div>
                    <label htmlFor="registro-password2" className={CLASE_ETIQUETA_CAMPO}>
                      Confirmar clave *
                    </label>
                    <input
                      id="registro-password2"
                      type="password"
                      autoComplete="new-password"
                      value={password2}
                      onChange={(e) => setPassword2(e.target.value)}
                      placeholder="Repite tu clave"
                      className={CLASE_CAMPO}
                    />
                  </div>
                </div>

                <label className="min-h-[44px] flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={acceptedLegal}
                    onChange={(e) => setAcceptedLegal(e.target.checked)}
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

                {error && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-tarjeta bg-error-50 border border-error text-secundario text-error flex items-start gap-2.5"
                  >
                    <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <button
                    type="submit"
                    disabled={loading || !acceptedLegal}
                    aria-disabled={loading || !acceptedLegal}
                    className={CLASE_BOTON_PRIMARIO_BLOQUE}
                  >
                    <span>{loading ? 'Guardando…' : 'Crear cuenta en Veli'}</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                  {!acceptedLegal && (
                    <p className="m-0 text-leyenda text-tinta-2 text-center">
                      Acepta los términos legales para habilitar el registro.
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-borde flex items-center justify-between gap-2 text-secundario text-tinta-2">
                  <span>¿Ya tienes cuenta en Veli?</span>
                  <Link
                    className="font-semibold text-tinta underline underline-offset-[3px]"
                    href="/auth/login"
                  >
                    Inicia sesión
                  </Link>
                </div>
              </form>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 text-leyenda text-tinta-2 pt-4 border-t border-borde">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} aria-hidden="true" className="text-tinta shrink-0" />
            <span>Información privada y exclusiva de tu negocio</span>
          </span>
          <span className="tabular-nums shrink-0">Veli · 2026</span>
        </div>
      </div>
    </div>
  );
}
