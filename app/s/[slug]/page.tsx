import { cache } from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { unstable_noStore as noStore } from 'next/cache';
import { checkRateLimit, vitrinaPublicaLimiter } from '@/lib/api/rateLimit';
import { extraerIpDesdeHeaders } from '@/lib/cotizador/whatsapp';
import { APP_HOST } from '@/lib/sitio';
import { marcaSegura } from '@/lib/organizations/marcaSegura';
import VitrinaPublicaClient from '@/components/vitrina/VitrinaPublicaClient';
import { construirMetadataVitrinaPublica } from '@/lib/vitrina/metadata';
import { esSlugVitrinaValido } from '@/lib/vitrina/motor';
import { resolverColorAcentoVitrinaPublica } from '@/lib/vitrina/panel';
import { cargarVitrinaServidorPorSlug } from '@/lib/vitrina/servidor';
import type { PublicStorefrontData } from '@/lib/vitrina/tipos';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface EstadoCargaVitrina {
  estado: 'ok' | 'no_encontrada' | 'rate_limited';
  storefront: PublicStorefrontData | null;
}

const cargarVitrinaEnPeticion = cache(async (slug: string): Promise<EstadoCargaVitrina> => {
  noStore();

  if (!esSlugVitrinaValido(slug)) {
    return { estado: 'no_encontrada', storefront: null };
  }

  try {
    const hdrs = await headers();
    const ip = extraerIpDesdeHeaders(hdrs);
    const rl = await checkRateLimit(vitrinaPublicaLimiter(), `vitrina:${ip}`);
    if (!rl.ok) {
      return { estado: 'rate_limited', storefront: null };
    }
  } catch (rlErr) {
    console.warn('[vitrina-publica] Rate limit degradado por fallo de red:', rlErr);
  }

  try {
    const res = await cargarVitrinaServidorPorSlug(slug);
    if (!res) {
      return { estado: 'no_encontrada', storefront: null };
    }
    return { estado: 'ok', storefront: res.storefront };
  } catch (err) {
    console.error('[vitrina-publica]', err);
    return { estado: 'no_encontrada', storefront: null };
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    const { slug } = await params;
    const { storefront } = await cargarVitrinaEnPeticion(slug);
    return construirMetadataVitrinaPublica(storefront);
  } catch (err) {
    console.error('[vitrina-publica:metadata]', err);
    return {
      title: 'Vitrina digital · Veli',
      robots: { index: false, follow: false },
    };
  }
}

export default async function StorefrontPublicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { estado, storefront } = await cargarVitrinaEnPeticion(slug);

  if (estado === 'rate_limited') {
    return (
      <main className="min-h-screen bg-lienzo text-tinta flex items-center justify-center p-4">
        <section className="w-full max-w-md mx-auto bg-lienzo rounded-tarjeta border border-borde p-6 text-center space-y-2">
          <h1 className="m-0 text-titulo-seccion text-tinta">
            Demasiadas consultas
          </h1>
          <p className="m-0 text-secundario text-tinta-2">
            Por favor espera unos minutos antes de volver a abrir esta vitrina.
          </p>
        </section>
      </main>
    );
  }

  if (!storefront) {
    return (
      <main className="min-h-screen bg-lienzo text-tinta flex items-center justify-center p-4">
        <section className="w-full max-w-md mx-auto bg-lienzo rounded-tarjeta border border-borde p-6 text-center space-y-2">
          <h1 className="m-0 text-titulo-seccion text-tinta">
            Página pública no encontrada
          </h1>
          <p className="m-0 text-secundario text-tinta-2">
            Verifica que el enlace compartido por el estudio esté bien escrito o solicita uno actualizado.
          </p>
        </section>
      </main>
    );
  }

  const m = marcaSegura(
    resolverColorAcentoVitrinaPublica(storefront.brand.primaryColor ?? '#191919')
  );

  return <VitrinaPublicaClient data={storefront} appHost={APP_HOST} marca={m} />;
}
