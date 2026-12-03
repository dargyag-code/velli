import { createAdminClient } from '@/lib/supabase/admin';
import {
  CATALOGO_MAESTRO_COLOMBIA,
  normalizarTextoBusqueda,
} from '@/lib/catalogos/catalogoMaestroColombia';
import { normalizarVerticalSalon, type VerticalSalon } from '@/lib/flags/verticales';
import { tieneMarcaBlancaPlan } from '@/lib/subscription/plans';
import {
  esSlugVitrinaValido,
  sanitizarPayloadVitrinaPublica,
  sanitizarVariantesProducto,
} from './motor';
import { esServicioVisibleEnVitrina, esVitrinaPublicaVisible } from './panel';
import type { PublicServiceItem, PublicStorefrontData } from './tipos';

export interface VitrinaConContactoServidor {
  storefront: PublicStorefrontData;
  whatsappPhone: string | null;
}

function enriquecerServicioPublico(
  srv: PublicServiceItem,
  vertical: VerticalSalon,
  perfilExtendido?: Record<string, unknown> | null
): PublicServiceItem {
  const procId =
    typeof perfilExtendido?.['marketProcedureId'] === 'string'
      ? perfilExtendido['marketProcedureId']
      : null;
  const matchCatalogo = procId
    ? CATALOGO_MAESTRO_COLOMBIA.find((p) => p.id === procId)
    : CATALOGO_MAESTRO_COLOMBIA.find(
        (p) =>
          p.vertical === vertical &&
          normalizarTextoBusqueda(p.nombre) === normalizarTextoBusqueda(srv.name)
      );

  const esPrecioDesde =
    typeof perfilExtendido?.['esPrecioDesde'] === 'boolean'
      ? Boolean(perfilExtendido['esPrecioDesde'])
      : Boolean(matchCatalogo?.es_precio_desde ?? false);

  const categoriaVitrina =
    typeof perfilExtendido?.['categoriaVitrina'] === 'string' &&
    perfilExtendido['categoriaVitrina'].trim()
      ? perfilExtendido['categoriaVitrina'].trim()
      : matchCatalogo?.categoria ?? srv.category;

  return {
    ...srv,
    category: categoriaVitrina,
    priceCop: srv.priceCop > 0 ? Math.round(srv.priceCop) : 0,
    esPrecioDesde,
  };
}

/**
 * Carga la vitrina pública de una organización exclusivamente en el servidor.
 * Selecciona únicamente columnas públicas permitidas (nunca `productos_salon`,
 * ni costos químicos, ni fórmulas, ni comisiones) y jamás inventa precios de respaldo ($120.000).
 */
export async function cargarVitrinaServidorPorSlug(
  slug: string
): Promise<VitrinaConContactoServidor | null> {
  if (!esSlugVitrinaValido(slug)) return null;
  const slugLimpio = slug.trim().toLowerCase();

  const admin = createAdminClient();

  const { data: orgRow, error: orgErr } = await admin
    .from('organizations')
    .select('id, slug, name, city, vertical, plan, whatsapp_phone, feature_flags')
    .eq('slug', slugLimpio)
    .maybeSingle();

  if (orgErr || !orgRow) return null;

  const org = orgRow as {
    id: string;
    slug: string;
    name: string;
    city: string | null;
    vertical: string | null;
    plan: string | null;
    whatsapp_phone: string | null;
    feature_flags?: Record<string, unknown> | null;
  };
  if (!esVitrinaPublicaVisible(org.feature_flags ?? null)) {
    return null;
  }
  const verticalEfectiva = normalizarVerticalSalon(org.vertical ?? undefined);

  // Intenta primero la RPC dedicada `vitrina_publica_por_slug`
  const { data: rpcData, error: rpcErr } = await admin.rpc('vitrina_publica_por_slug', {
    p_slug: slugLimpio,
  });

  if (!rpcErr && rpcData) {
    const sanitizado = sanitizarPayloadVitrinaPublica(rpcData);
    if (sanitizado) {
      const perfilesMap = new Map<string, Record<string, unknown>>();
      if (sanitizado.services.length > 0) {
        const ids = sanitizado.services.map((s) => s.id);
        const { data: metaRows } = await admin
          .from('servicios_salon')
          .select('id, perfil_extendido')
          .in('id', ids);
        for (const r of metaRows ?? []) {
          const row = r as { id?: string; perfil_extendido?: Record<string, unknown> | null };
          if (row.id && row.perfil_extendido && typeof row.perfil_extendido === 'object') {
            perfilesMap.set(row.id, row.perfil_extendido);
          }
        }
      }

      const serviciosReales = sanitizado.services
        .filter((s) => esServicioVisibleEnVitrina(perfilesMap.get(s.id) ?? null))
        .map((s) =>
          enriquecerServicioPublico(s, verticalEfectiva, perfilesMap.get(s.id) ?? null)
        );

      return {
        storefront: {
          ...sanitizado,
          organization: {
            ...sanitizado.organization,
            conMarcaVelli: !tieneMarcaBlancaPlan(org.plan),
          },
          services: serviciosReales,
        },
        whatsappPhone: org.whatsapp_phone?.trim() || null,
      };
    }
  }

  // Respaldo con proyección explícita de columnas públicas si la RPC aún no está desplegada
  const [brandRes, srvRes, prodRes] = await Promise.all([
    admin
      .from('brand_settings')
      .select(
        'organization_id, display_name, logo_url, primary_color, accent_color, public_tagline, legal_footer'
      )
      .eq('organization_id', org.id)
      .maybeSingle(),
    admin
      .from('servicios_salon')
      .select('id, nombre, categoria, duracion_minutos, orden, perfil_extendido')
      .or(`organization_id.eq.${org.id},user_id.eq.${org.id}`)
      .eq('activo', true)
      .order('orden', { ascending: true }),
    admin
      .from('catalog_products')
      .select(
        'id, name, slug, category, description, price_cop, variants_json, image_url, in_stock, sort_order'
      )
      .eq('organization_id', org.id)
      .eq('active', true)
      .order('sort_order', { ascending: true }),
  ]);

  const brandRow = brandRes.error ? null : brandRes.data;
  const srvRows = !srvRes.error && Array.isArray(srvRes.data) ? srvRes.data : [];
  const prodRows = !prodRes.error && Array.isArray(prodRes.data) ? prodRes.data : [];

  const serviceIds = (srvRows ?? []).map((r) => String((r as { id: unknown }).id));
  const preciosMap = new Map<string, number>();

  if (serviceIds.length > 0) {
    const { data: plantRows } = await admin
      .from('plantillas_precio')
      .select('servicio_id, precio_base')
      .in('servicio_id', serviceIds)
      .is('vigente_hasta', null);

    for (const row of plantRows ?? []) {
      const r = row as { servicio_id?: string; precio_base?: number };
      if (r.servicio_id && typeof r.precio_base === 'number') {
        preciosMap.set(r.servicio_id, r.precio_base);
      }
    }
  }

  const brand = (brandRow ?? {}) as Record<string, unknown>;
  const rawEnvelope = {
    organization: {
      id: org.id,
      slug: org.slug,
      name: org.name,
      city: org.city,
      vertical: org.vertical,
      conMarcaVelli: !tieneMarcaBlancaPlan(org.plan),
    },
    brand: {
      displayName: brand.display_name ?? org.name,
      logoUrl: brand.logo_url ?? null,
      primaryColor: brand.primary_color ?? null,
      accentColor: brand.accent_color ?? null,
      publicTagline: brand.public_tagline ?? null,
      legalFooter: brand.legal_footer ?? null,
    },
    services: (srvRows ?? [])
      .filter((s) => {
        const sr = s as Record<string, unknown>;
        const perfilExt =
          sr.perfil_extendido && typeof sr.perfil_extendido === 'object'
            ? (sr.perfil_extendido as Record<string, unknown>)
            : null;
        return esServicioVisibleEnVitrina(perfilExt);
      })
      .map((s) => {
      const sr = s as Record<string, unknown>;
      const id = String(sr.id);
      const name = String(sr.nombre ?? '');
      const category = String(sr.categoria ?? 'otro');
      const plantPrecio = preciosMap.get(id);
      const perfilExt =
        sr.perfil_extendido && typeof sr.perfil_extendido === 'object'
          ? (sr.perfil_extendido as Record<string, unknown>)
          : null;
      return enriquecerServicioPublico(
        {
          id,
          name,
          category,
          durationMinutes: typeof sr.duracion_minutos === 'number' ? sr.duracion_minutos : null,
          priceCop: plantPrecio && plantPrecio > 0 ? plantPrecio : 0,
          sortOrder: typeof sr.orden === 'number' ? sr.orden : 0,
        },
        verticalEfectiva,
        perfilExt
      );
    }),
    products: (prodRows ?? []).map((p) => {
      const pr = p as Record<string, unknown>;
      return {
        id: pr.id,
        name: pr.name,
        slug: pr.slug,
        category: pr.category,
        description: pr.description,
        priceCop: pr.price_cop,
        variants: sanitizarVariantesProducto(pr.variants_json),
        imageUrl: pr.image_url,
        inStock: pr.in_stock,
        sortOrder: pr.sort_order,
      };
    }),
  };

  const storefront = sanitizarPayloadVitrinaPublica(rawEnvelope);
  if (!storefront) return null;

  return {
    storefront,
    whatsappPhone: org.whatsapp_phone?.trim() || null,
  };
}
