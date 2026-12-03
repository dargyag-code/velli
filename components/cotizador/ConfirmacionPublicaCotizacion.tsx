'use client';

import React, { useState } from 'react';
import { Check, CircleAlert, CircleCheck, MessageCircle, ShieldCheck } from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import { marcaSegura, type MarcaSegura } from '@/lib/organizations/marcaSegura';
import { COLOR_RESPALDO_VITRINA_PUBLICA, resolverColorAcentoVitrinaPublica } from '@/lib/vitrina/panel';
import { enlaceWhatsApp, numeroWhatsApp } from '@/lib/whatsapp';

interface ConfirmacionPublicaCotizacionProps {
  token: string;
  salon: string;
  salonWhatsapp?: string | null;
  servicio: string;
  precioFormateado: string;
  moneda: string;
  vigente: boolean;
  confirmadoInicial?: boolean;
  primaryColor?: string;
  marca?: MarcaSegura;
}

export async function enviarAceptacionCotizacionPublica(
  token: string,
  fetcher: typeof fetch = fetch
): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  try {
    const res = await fetcher(`/api/cotizaciones/${encodeURIComponent(token)}/aceptar`, {
      method: 'POST',
      keepalive: true,
    });
    if (!res.ok) {
      let detalle = '';
      try {
        const payload = (await res.json()) as { error?: string };
        detalle = (payload?.error ?? '').trim();
      } catch {
        // Ignorar cuerpo no JSON
      }
      if (res.status === 409) {
        return {
          ok: false,
          mensaje:
            detalle ||
            'Esta cotización ya no se encuentra vigente. Solicita una cotización actualizada al estudio.',
        };
      }
      if (res.status === 429) {
        return {
          ok: false,
          mensaje: 'Demasiados intentos seguidos. Espera un momento e inténtalo de nuevo.',
        };
      }
      return {
        ok: false,
        mensaje:
          detalle || 'No pudimos registrar tu confirmación en este momento. Intenta de nuevo.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      mensaje: 'Revisa tu conexión a internet e intenta confirmar nuevamente.',
    };
  }
}

export default function ConfirmacionPublicaCotizacion({
  token,
  salon,
  salonWhatsapp,
  servicio,
  precioFormateado,
  moneda,
  vigente,
  confirmadoInicial = false,
  primaryColor = COLOR_RESPALDO_VITRINA_PUBLICA,
  marca: marcaProp,
}: ConfirmacionPublicaCotizacionProps) {
  const [aceptoCondiciones, setAceptoCondiciones] = useState(confirmadoInicial);
  const [enviando, setEnviando] = useState(false);
  const [confirmado, setConfirmado] = useState(confirmadoInicial);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const marca = marcaProp ?? marcaSegura(resolverColorAcentoVitrinaPublica(primaryColor));
  const numeroSalonValido = numeroWhatsApp(salonWhatsapp);
  const deshabilitado = !aceptoCondiciones || enviando;

  const handleConfirmar = async () => {
    if (!aceptoCondiciones || !vigente || enviando || confirmado) return;
    setEnviando(true);
    setErrorMsg(null);

    const resultado = await enviarAceptacionCotizacionPublica(token);
    if (!resultado.ok) {
      setErrorMsg(resultado.mensaje);
      setEnviando(false);
      return;
    }

    setConfirmado(true);
    setEnviando(false);

    if (numeroSalonValido) {
      const mensaje = `Hola ${salon}, acepto las condiciones del procedimiento y confirmo mi cotización de *${servicio}* por *${precioFormateado} ${moneda}*.`;
      const url = enlaceWhatsApp(numeroSalonValido, mensaje);
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  if (!vigente && !confirmado) return null;

  return (
    <div
      className="bg-bento border border-borde rounded-bento p-4 space-y-4"
      style={
        {
          '--marca-estudio': marca.relleno,
          '--marca-estudio-texto': marca.texto,
          '--marca-estudio-trazo': marca.trazo,
        } as React.CSSProperties
      }
    >
      <div className="flex items-center gap-2">
        <ShieldCheck size={16} aria-hidden="true" className="text-tinta shrink-0" />
        <span className="text-secundario font-semibold text-tinta">
          Consentimiento informado
        </span>
      </div>

      <label
        className={`min-h-[48px] p-3.5 rounded-tarjeta border flex items-start gap-3 cursor-pointer select-none transition-colors ${
          aceptoCondiciones
            ? 'bg-lienzo border-tinta'
            : 'bg-lienzo border-borde-control hover:bg-neutro'
        }`}
      >
        <span className="relative flex items-center justify-center mt-0.5 shrink-0">
          <input
            type="checkbox"
            checked={aceptoCondiciones}
            disabled={confirmado}
            onChange={(e) => {
              setAceptoCondiciones(e.target.checked);
              if (errorMsg) setErrorMsg(null);
            }}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={`w-5 h-5 rounded-control border flex items-center justify-center transition-colors ${
              aceptoCondiciones
                ? 'bg-tinta border-tinta text-lienzo'
                : 'bg-lienzo border-borde-control text-transparent'
            }`}
          >
            <Check size={14} strokeWidth={2.6} />
          </span>
        </span>
        <span className="text-secundario text-tinta">
          He leído el alcance del servicio y acepto las condiciones de la valoración presencial y el procedimiento en {salon}.
        </span>
      </label>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-tarjeta bg-error-50 border border-error text-secundario text-error flex items-start gap-2.5"
        >
          <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {confirmado ? (
        <div className="space-y-2 text-center">
          <div className="flex justify-center">
            <ChipAire tono="exito" icono={CircleCheck}>
              Cotización y consentimiento confirmados
            </ChipAire>
          </div>
          <p className="m-0 text-secundario text-tinta-2">
            {numeroSalonValido
              ? 'Confirmación registrada y conversación abierta en WhatsApp'
              : 'El estudio ya recibió tu confirmación digital'}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={deshabilitado}
            aria-disabled={deshabilitado}
            onClick={handleConfirmar}
            className={`w-full min-h-[48px] px-5 py-3 rounded-control text-boton inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer bg-marca text-marca-texto ${
              marca.bordeVisible ? 'border border-marca-trazo' : 'border border-transparent'
            } disabled:bg-neutro disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed`}
          >
            {numeroSalonValido ? (
              <MessageCircle size={18} aria-hidden="true" />
            ) : (
              <CircleCheck size={18} aria-hidden="true" />
            )}
            <span>
              {enviando
                ? 'Guardando…'
                : numeroSalonValido
                  ? 'Confirmar cotización por WhatsApp'
                  : 'Confirmar cotización y consentimiento'}
            </span>
          </button>
          {!aceptoCondiciones && (
            <p className="m-0 text-leyenda text-tinta-2 text-center">
              Marca la casilla de consentimiento para habilitar la confirmación.
            </p>
          )}
        </div>
      )}

      {!confirmado && (
        <div className="flex items-center justify-center gap-1.5 text-leyenda text-tinta-2">
          <ShieldCheck size={14} aria-hidden="true" className="text-exito shrink-0" />
          <span>Tu confirmación quedará registrada de inmediato con el estudio.</span>
        </div>
      )}
    </div>
  );
}
