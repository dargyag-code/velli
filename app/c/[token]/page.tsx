// ══════════════════════════════════════════════════════════════════════════
// Página pública de cotización `/c/[token]` · Veli · Dirección «Aire»
// Conectada dinámicamente a `brand_settings.primary_color` pasada por
// `marcaSegura` con respaldo preset Tinta (`COLOR_RESPALDO_VITRINA_PUBLICA`).
// Privacidad estricta: jamás expone variables capilares, fórmulas ni costos.
// ══════════════════════════════════════════════════════════════════════════

import React, { cache } from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { unstable_noStore as noStore } from 'next/cache';
import { CircleAlert, CircleCheck, Clock, Sparkles, UserCheck } from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import ConfirmacionPublicaCotizacion from '@/components/cotizador/ConfirmacionPublicaCotizacion';
import { checkRateLimit, cotizacionPublicaLimiter } from '@/lib/api/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { marcaSegura } from '@/lib/organizations/marcaSegura';
import { tieneMarcaBlancaPlan } from '@/lib/subscription/plans';
import { APP_HOST, APP_URL } from '@/lib/sitio';
import { COLOR_RESPALDO_VITRINA_PUBLICA, resolverColorAcentoVitrinaPublica } from '@/lib/vitrina/panel';
import {
  TEXTO_LEGAL_COTIZACION_PUBLICA,
  construirMetadataCotizacion,
  esUuidValido,
  extraerIpDesdeHeaders,
  formatearFechaVigencia,
  formatearPrecioCop,
  obtenerCotizacionPublica,
  obtenerPasosIncluidosPublicos,
  type CotizacionPublica,
} from '@/lib/cotizador';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface ResultadoCargaCotizacionPublica {
  estado: 'ok' | 'no_encontrada' | 'rate_limited';
  cotizacion: CotizacionPublica | null;
  salonWhatsapp: string | null;
  estilistaNombre: string | null;
  confirmado: boolean;
  esPlanProIA: boolean;
  brandPrimaryColor: string;
  brandLogoUrl: string | null;
  brandLegalFooter: string | null;
}

const cargarEnPeticion = cache(async (token: string): Promise<ResultadoCargaCotizacionPublica> => {
  noStore();

  const vacio: ResultadoCargaCotizacionPublica = {
    estado: 'no_encontrada',
    cotizacion: null,
    salonWhatsapp: null,
    estilistaNombre: null,
    confirmado: false,
    esPlanProIA: false,
    brandPrimaryColor: COLOR_RESPALDO_VITRINA_PUBLICA,
    brandLogoUrl: null,
    brandLegalFooter: null,
  };

  if (!esUuidValido(token)) {
    return vacio;
  }

  const hdrs = await headers();
  const ip = extraerIpDesdeHeaders(hdrs);
  const rl = await checkRateLimit(cotizacionPublicaLimiter(), `ip:${ip}`);
  if (!rl.ok) {
    return { ...vacio, estado: 'rate_limited' };
  }

  try {
    const cotizacion = await obtenerCotizacionPublica(token);
    if (!cotizacion) {
      return vacio;
    }

    let salonWhatsapp: string | null = null;
    let estilistaNombre: string | null = null;
    let confirmado = false;
    let esPlanProIA = !cotizacion.conMarcaVelli;
    let brandPrimaryColor = resolverColorAcentoVitrinaPublica(cotizacion.colorSalon);
    let brandLogoUrl: string | null = null;
    let brandLegalFooter: string | null;
    brandLegalFooter = null;

    try {
      const admin = createAdminClient();
      const { data: cotRow } = await admin
        .from('cotizaciones')
        .select('user_id, organization_id, estilista_nombre, perfil_extendido, estado')
        .eq('token_publico', token.trim())
        .maybeSingle();

      const fila = cotRow as {
        user_id?: string;
        organization_id?: string | null;
        estilista_nombre?: string | null;
        perfil_extendido?: Record<string, unknown> | null;
        estado?: string | null;
      } | null;

      if (fila) {
        estilistaNombre = (fila.estilista_nombre ?? '').trim() || null;
        confirmado =
          fila.perfil_extendido?.['consentimientoAceptado'] === true ||
          fila.estado === 'cobrada';

        const orgIdEfectivo = fila.organization_id || fila.user_id || null;
        if (orgIdEfectivo) {
          const [{ data: orgRow }, { data: profRow }, { data: subRow }, { data: brandRow }] =
            await Promise.all([
              admin
                .from('organizations')
                .select('whatsapp_phone, plan')
                .eq('id', orgIdEfectivo)
                .maybeSingle(),
              admin
                .from('profiles')
                .select('telefono')
                .eq('id', fila.user_id ?? orgIdEfectivo)
                .maybeSingle(),
              admin
                .from('subscriptions')
                .select('plan, status')
                .eq('user_id', orgIdEfectivo)
                .maybeSingle(),
              admin
                .from('brand_settings')
                .select('primary_color, logo_url, legal_footer')
                .eq('organization_id', orgIdEfectivo)
                .maybeSingle(),
            ]);

          const org = orgRow as { whatsapp_phone?: string | null; plan?: string | null } | null;
          salonWhatsapp =
            (org?.whatsapp_phone ?? '').trim() ||
            ((profRow as { telefono?: string | null } | null)?.telefono ?? '').trim() ||
            null;
          const sub = subRow as { plan?: string | null; status?: string | null } | null;
          if (tieneMarcaBlancaPlan(org?.plan) || tieneMarcaBlancaPlan(sub?.plan)) {
            esPlanProIA = true;
          }
          const bs = brandRow as {
            primary_color?: string | null;
            logo_url?: string | null;
            legal_footer?: string | null;
          } | null;
          if (bs?.primary_color) {
            brandPrimaryColor = resolverColorAcentoVitrinaPublica(bs.primary_color);
          }
          if (bs?.logo_url && /^https?:\/\//i.test(bs.logo_url.trim())) {
            brandLogoUrl = bs.logo_url.trim();
          }
          if (bs?.legal_footer?.trim()) {
            brandLegalFooter = bs.legal_footer.trim();
          }
        }
      }
    } catch {
      salonWhatsapp = null;
    }

    return {
      estado: 'ok',
      cotizacion,
      salonWhatsapp,
      estilistaNombre,
      confirmado,
      esPlanProIA,
      brandPrimaryColor,
      brandLogoUrl,
      brandLegalFooter,
    };
  } catch (err) {
    console.error('[cotizacion-publica]', err);
    return vacio;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const { cotizacion } = await cargarEnPeticion(token);
  return construirMetadataCotizacion(cotizacion);
}

export default async function CotizacionPublicaPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const {
    estado,
    cotizacion,
    salonWhatsapp,
    estilistaNombre,
    confirmado,
    esPlanProIA,
    brandPrimaryColor,
    brandLogoUrl,
    brandLegalFooter,
  } = await cargarEnPeticion(token);

  if (estado === 'rate_limited') {
    return (
      <main className="min-h-screen bg-lienzo text-tinta flex items-center justify-center p-4">
        <section className="w-full max-w-md mx-auto bg-lienzo rounded-tarjeta border border-borde p-6 text-center space-y-2">
          <h1 className="m-0 text-titulo-seccion text-tinta">
            Demasiadas consultas
          </h1>
          <p className="m-0 text-secundario text-tinta-2">
            Por favor espera unos minutos antes de volver a abrir este comprobante.
          </p>
        </section>
      </main>
    );
  }

  if (!cotizacion) {
    return (
      <main className="min-h-screen bg-lienzo text-tinta flex items-center justify-center p-4">
        <section className="w-full max-w-md mx-auto bg-lienzo rounded-tarjeta border border-borde p-6 text-center space-y-2">
          <h1 className="m-0 text-titulo-seccion text-tinta">
            Cotización no disponible
          </h1>
          <p className="m-0 text-secundario text-tinta-2">
            Este enlace no existe o la cotización fue anulada. Solicita una cotización actualizada en el estudio.
          </p>
        </section>
      </main>
    );
  }

  const marca = marcaSegura(resolverColorAcentoVitrinaPublica(brandPrimaryColor));
  const precioFormateado = formatearPrecioCop(cotizacion.precio);
  const fechaFormateada = formatearFechaVigencia(cotizacion.vigenciaHasta);
  const pasosIncluidos = obtenerPasosIncluidosPublicos(cotizacion.servicio);
  const codigoReferencia = token.trim().slice(0, 8).toUpperCase();
  const mostrarMarcaVeli = cotizacion.conMarcaVelli && !esPlanProIA;
  const inicialesEstudio =
    cotizacion.salon
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'ST';

  return (
    <main
      className="min-h-screen bg-lienzo text-tinta py-6"
      style={
        {
          '--marca-estudio': marca.relleno,
          '--marca-estudio-texto': marca.texto,
          '--marca-estudio-trazo': marca.trazo,
        } as React.CSSProperties
      }
    >
      <article className="max-w-md mx-auto px-4">
        <div className="bg-lienzo rounded-bento border border-borde overflow-hidden">
          <div className="h-1.5 w-full bg-marca" />

          <header className="p-6 border-b border-borde space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {brandLogoUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={brandLogoUrl}
                    alt={cotizacion.salon}
                    className="w-11 h-11 rounded-control object-cover border border-borde bg-lienzo shrink-0"
                  />
                ) : (
                  <div
                    className={`w-11 h-11 rounded-control bg-marca text-marca-texto text-secundario font-semibold flex items-center justify-center shrink-0 ${
                      marca.bordeVisible ? 'border border-marca-trazo' : ''
                    }`}
                  >
                    {inicialesEstudio}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="m-0 text-leyenda text-tinta-2">
                    Cotización de servicio
                  </p>
                  <h1 className="m-0 text-titulo-seccion text-tinta truncate mt-0.5">
                    {cotizacion.salon}
                  </h1>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-control bg-neutro text-tinta font-mono text-codigo tabular-nums shrink-0">
                #{codigoReferencia}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {confirmado ? (
                <ChipAire tono="exito" icono={CircleCheck}>
                  Confirmada
                </ChipAire>
              ) : cotizacion.vigente ? (
                <ChipAire tono="info" icono={Clock} className="tabular-nums">
                  Válida hasta el {fechaFormateada}
                </ChipAire>
              ) : (
                <ChipAire tono="aviso" icono={CircleAlert} className="tabular-nums">
                  Vencida el {fechaFormateada}
                </ChipAire>
              )}
            </div>

            <div className="pt-3 border-t border-borde flex items-end justify-between gap-3">
              <div>
                <span className="text-leyenda text-tinta-2 block">
                  Total cotizado ({cotizacion.moneda})
                </span>
                <div className="text-titulo-pagina text-tinta tabular-nums mt-0.5">
                  {precioFormateado}{' '}
                  <span className="text-secundario text-tinta-2">
                    {cotizacion.moneda}
                  </span>
                </div>
              </div>
              <span className="text-leyenda text-tinta-2 tabular-nums">
                Hasta {fechaFormateada}
              </span>
            </div>
          </header>

          <div className="p-6 space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ChipAire tono="neutro-tinta" icono={Sparkles}>
                  Servicio personalizado
                </ChipAire>

                <div className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-bento border border-borde text-etiqueta text-tinta">
                  <UserCheck size={14} aria-hidden="true" className="text-tinta-2 shrink-0" />
                  <span>{estilistaNombre || 'Especialista del estudio'}</span>
                </div>
              </div>

              <h2 className="m-0 text-subtitulo text-tinta">
                {cotizacion.servicio}
              </h2>

              <p className="m-0 text-secundario text-tinta-2">
                Valor calculado de forma transparente según la valoración personalizada en el estudio.
              </p>
            </div>

            <div>
              <h3 className="m-0 text-etiqueta text-tinta-2 mb-3">
                Qué incluye el procedimiento
              </h3>
              <ul className="space-y-2.5 pl-0 list-none m-0">
                {pasosIncluidos.map((paso, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-secundario text-tinta"
                  >
                    <CircleCheck size={16} aria-hidden="true" className="text-exito shrink-0 mt-0.5" />
                    <span>{paso}</span>
                  </li>
                ))}
              </ul>
            </div>

            <ConfirmacionPublicaCotizacion
              token={token}
              salon={cotizacion.salon}
              salonWhatsapp={salonWhatsapp}
              servicio={cotizacion.servicio}
              precioFormateado={precioFormateado}
              moneda={cotizacion.moneda}
              vigente={cotizacion.vigente}
              confirmadoInicial={confirmado}
              primaryColor={brandPrimaryColor}
              marca={marca}
            />

            <p className="m-0 text-leyenda text-tinta-2 border-t border-borde pt-4">
              {brandLegalFooter || TEXTO_LEGAL_COTIZACION_PUBLICA}
            </p>

            {mostrarMarcaVeli && (
              <div className="pt-2 border-t border-borde text-center">
                <a
                  href={APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-leyenda text-tinta-2 hover:text-tinta underline underline-offset-[3px]"
                >
                  Reservas con Veli · {APP_HOST}
                </a>
              </div>
            )}
          </div>
        </div>
      </article>
    </main>
  );
}
