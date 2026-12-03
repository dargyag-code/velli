'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CircleAlert, CircleCheck, ShieldCheck } from 'lucide-react';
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

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setHasSession(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        setHasSession(true);
      }
    });
    const t = setTimeout(() => {
      setHasSession((prev) => (prev === null ? false : prev));
    }, 2500);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(t);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) return setError('La contraseña debe tener al menos 6 caracteres');
    if (password !== password2) return setError('Las contraseñas no coinciden');

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (error) {
      console.error('[auth.updatePassword]', error);
      setError(friendlyAuthError(error.message));
      return;
    }

    await supabase.auth.signOut();
    setDone(true);
    setTimeout(() => {
      router.push('/auth/login');
      router.refresh();
    }, 1500);
  };

  return (
    <div className="min-h-screen w-full bg-lienzo text-tinta flex flex-col justify-between px-4 py-8 sm:px-8">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <VeliLogoMark size={28} />
        </div>

        <div className="my-auto py-8">
          {done ? (
            <div className={`${CLASE_BENTO} text-center space-y-4`}>
              <div className="flex justify-center">
                <ChipAire tono="exito" icono={CircleCheck}>
                  Clave actualizada
                </ChipAire>
              </div>
              <h1 className="m-0 text-titulo-seccion text-tinta">Contraseña actualizada</h1>
              <p className="m-0 text-cuerpo text-tinta-2">Redirigiendo al inicio de sesión…</p>
            </div>
          ) : hasSession === false ? (
            <div className={`${CLASE_BENTO} text-center space-y-5`}>
              <div className="flex justify-center">
                <ChipAire tono="aviso" icono={CircleAlert}>
                  Enlace vencido
                </ChipAire>
              </div>
              <div className="space-y-1.5">
                <h1 className="m-0 text-titulo-seccion text-tinta">
                  Este enlace ya no es válido
                </h1>
                <p className="m-0 text-cuerpo text-tinta-2">
                  Por seguridad, los enlaces de recuperación expiran tras usarse o después de unos minutos. Solicita uno nuevo.
                </p>
              </div>
              <Link href="/auth/recuperar" className={CLASE_BOTON_PRIMARIO_BLOQUE}>
                <span>Solicitar nuevo enlace</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="m-0 text-titulo-pagina text-tinta">
                  Define tu nueva contraseña
                </h1>
                <p className="m-0 text-cuerpo text-tinta-2">
                  Elige una clave privada de al menos 6 caracteres para proteger tu cuenta en Veli.
                </p>
              </div>

              <form
                onSubmit={handleSubmit}
                className={`${CLASE_BENTO} space-y-4`}
              >
                <div>
                  <label htmlFor="reset-password" className={CLASE_ETIQUETA_CAMPO}>
                    Nueva contraseña
                  </label>
                  <input
                    id="reset-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'reset-error' : undefined}
                    className={error ? CLASE_CAMPO_INVALIDO : CLASE_CAMPO}
                  />
                </div>

                <div>
                  <label htmlFor="reset-password2" className={CLASE_ETIQUETA_CAMPO}>
                    Confirmar nueva contraseña
                  </label>
                  <input
                    id="reset-password2"
                    type="password"
                    autoComplete="new-password"
                    value={password2}
                    onChange={(e) => setPassword2(e.target.value)}
                    placeholder="Repite tu nueva clave"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'reset-error' : undefined}
                    className={error ? CLASE_CAMPO_INVALIDO : CLASE_CAMPO}
                  />
                </div>

                {error && (
                  <div
                    id="reset-error"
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
                    disabled={loading || hasSession !== true}
                    aria-disabled={loading || hasSession !== true}
                    className={CLASE_BOTON_PRIMARIO_BLOQUE}
                  >
                    <span>
                      {loading
                        ? 'Guardando…'
                        : hasSession === null
                          ? 'Verificando enlace…'
                          : 'Guardar nueva contraseña'}
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                  {hasSession === null && (
                    <p className="m-0 text-leyenda text-tinta-2 text-center">
                      Validando tu sesión segura de recuperación…
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-borde flex items-center justify-between gap-2 text-secundario text-tinta-2">
                  <span>¿Deseas volver sin cambiar?</span>
                  <Link
                    className="font-semibold text-tinta underline underline-offset-[3px]"
                    href="/auth/login"
                  >
                    Ir al inicio de sesión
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
