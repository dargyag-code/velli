'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CircleAlert, ShieldCheck } from 'lucide-react';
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

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Ingresa tu correo y contraseña');
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setLoading(false);
    if (error) {
      console.error('[auth.login]', error);
      setError(friendlyAuthError(error.message));
      return;
    }
    router.push('/');
    router.refresh();
  };

  return (
    <div className="min-h-screen w-full bg-lienzo text-tinta flex flex-col justify-between px-4 py-8 sm:px-8">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <VeliLogoMark size={28} />
        </div>

        <div className="my-auto py-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="m-0 text-titulo-pagina text-tinta">
              Inicia sesión en Veli
            </h1>
            <p className="m-0 text-cuerpo text-tinta-2">
              Agenda en línea, cotizaciones claras y control real de ganancias por servicio.
            </p>
          </div>

          <form
            onSubmit={handleLogin}
            className={`${CLASE_BENTO} space-y-4`}
          >
            <div>
              <label htmlFor="login-email" className={CLASE_ETIQUETA_CAMPO}>
                Correo electrónico
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hola@tuestudio.co"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
                className={error ? CLASE_CAMPO_INVALIDO : CLASE_CAMPO}
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="login-password" className="text-secundario text-tinta">
                  Contraseña
                </label>
                <Link
                  className="text-secundario text-tinta underline underline-offset-[3px]"
                  href="/auth/recuperar"
                >
                  ¿Olvidaste tu clave?
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
                className={error ? CLASE_CAMPO_INVALIDO : CLASE_CAMPO}
              />
            </div>

            {error && (
              <div
                id="login-error"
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
              <span>{loading ? 'Guardando…' : 'Entrar al estudio'}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>

            <div className="pt-3 border-t border-borde flex items-center justify-between gap-2 text-secundario text-tinta-2">
              <span>¿Aún no tienes cuenta?</span>
              <Link
                className="font-semibold text-tinta underline underline-offset-[3px]"
                href="/auth/registro"
              >
                Crear cuenta
              </Link>
            </div>
          </form>
        </div>

        <div className="flex items-center justify-between gap-3 text-leyenda text-tinta-2 pt-4 border-t border-borde">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} aria-hidden="true" className="text-tinta shrink-0" />
            <span>Tus datos están protegidos y separados por negocio</span>
          </span>
          <span className="tabular-nums shrink-0">Veli · 2026</span>
        </div>
      </div>
    </div>
  );
}
