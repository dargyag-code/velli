'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, ShieldCheck } from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BENTO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_CAMPO,
  CLASE_CAMPO_INVALIDO,
  CLASE_ETIQUETA_CAMPO,
} from '@/components/aire/clases';
import { VeliLogoMark } from '@/components/v2/VelvetTopHeader';
import { createClient } from '@/lib/supabase/client';
import { friendlyAuthError } from '@/lib/errors';

export default function RecuperarPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Ingresa el correo electrónico de tu cuenta');
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/auth/reset-password`
        : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo,
    });
    setLoading(false);

    if (error) {
      console.error('[auth.resetPassword]', error);
      setError(friendlyAuthError(error.message));
      return;
    }
    setSent(true);
  };

  return (
    <div className="min-h-screen w-full bg-lienzo text-tinta flex flex-col justify-between px-4 py-8 sm:px-8">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <VeliLogoMark size={28} />
        </div>

        <div className="my-auto py-8">
          {sent ? (
            <div className={`${CLASE_BENTO} text-center space-y-5`}>
              <div className="flex justify-center">
                <ChipAire tono="exito" icono={CircleCheck}>
                  Enlace enviado
                </ChipAire>
              </div>
              <div className="space-y-1.5">
                <h1 className="m-0 text-titulo-seccion text-tinta">
                  Revisa tu correo electrónico
                </h1>
                <p className="m-0 text-cuerpo text-tinta-2">
                  Enviamos a <strong className="font-semibold text-tinta">{email}</strong> un enlace seguro para definir tu nueva contraseña.
                </p>
              </div>
              <Link href="/auth/login" className={CLASE_BOTON_PRIMARIO_BLOQUE}>
                <ArrowLeft size={18} aria-hidden="true" />
                <span>Volver al inicio de sesión</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="m-0 text-titulo-pagina text-tinta">
                  Recuperar contraseña
                </h1>
                <p className="m-0 text-cuerpo text-tinta-2">
                  Te enviaremos un enlace seguro a tu correo para actualizar tu clave.
                </p>
              </div>

              <form
                onSubmit={handleSubmit}
                className={`${CLASE_BENTO} space-y-4`}
              >
                <div>
                  <label htmlFor="recuperar-email" className={CLASE_ETIQUETA_CAMPO}>
                    Correo electrónico registrado
                  </label>
                  <input
                    id="recuperar-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="hola@tuestudio.co"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'recuperar-error' : undefined}
                    className={error ? CLASE_CAMPO_INVALIDO : CLASE_CAMPO}
                  />
                </div>

                {error && (
                  <div
                    id="recuperar-error"
                    role="alert"
                    className="p-3.5 rounded-tarjeta bg-error-50 border border-error text-secundario text-error flex items-start gap-2.5"
                  >
                    <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  aria-disabled={loading}
                  className={CLASE_BOTON_PRIMARIO_BLOQUE}
                >
                  <span>{loading ? 'Enviando enlace…' : 'Enviar enlace de recuperación'}</span>
                  <ArrowRight size={18} aria-hidden="true" />
                </button>

                <div className="pt-3 border-t border-borde flex items-center justify-between gap-2 text-secundario text-tinta-2">
                  <span>¿Recordaste tu contraseña?</span>
                  <Link
                    className="font-semibold text-tinta underline underline-offset-[3px]"
                    href="/auth/login"
                  >
                    Volver a entrar
                  </Link>
                </div>
              </form>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 text-leyenda text-tinta-2 pt-4 border-t border-borde">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} aria-hidden="true" className="text-tinta shrink-0" />
            <span>Acceso seguro</span>
          </span>
          <span className="tabular-nums shrink-0">Veli · 2026</span>
        </div>
      </div>
    </div>
  );
}
