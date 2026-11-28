import type { SupabaseClient } from '@supabase/supabase-js';
import {
  esVerticalSalon,
  normalizarVerticalSalon,
  type VerticalSalon,
} from '@/lib/flags/verticales';
import { esOrgRole, type OrgRole, type OrganizationMemberRecord } from './rbac';
import {
  resolverBrandSettings,
  type BrandSettingsResolved,
  type LegacySalonBrandFallback,
} from './brand';

export * from './rbac';
export * from './brand';
export * from './navegacion';

function esTablaInexistenteOrg(error: { code?: string } | null): boolean {
  return Boolean(
    error?.code === '42P01' || error?.code === 'PGRST205' || error?.code === 'PGRST202'
  );
}

export async function obtenerMembresiaActiva(
  supabase: SupabaseClient,
  userId: string,
  organizationId?: string
): Promise<OrganizationMemberRecord | null> {
  let query = supabase
    .from('organization_members')
    .select('id, organization_id, user_id, role, active, created_at')
    .eq('user_id', userId)
    .eq('active', true);

  if (organizationId) {
    query = query.eq('organization_id', organizationId);
  }

  const { data, error } = await query.order('created_at', { ascending: true }).limit(1);
  if (error) {
    if (esTablaInexistenteOrg(error)) return null;
    return null;
  }
  if (!Array.isArray(data) || data.length === 0) {
    return null;
  }

  const row = data[0] as Record<string, unknown>;
  if (!esOrgRole(row.role)) return null;

  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    userId: String(row.user_id),
    role: row.role,
    active: Boolean(row.active),
    createdAt: String(row.created_at),
  };
}

export async function obtenerBrandSettingsOrganizacion(
  supabase: SupabaseClient,
  organizationId: string,
  fallback?: LegacySalonBrandFallback | null
): Promise<BrandSettingsResolved> {
  const { data, error } = await supabase
    .from('brand_settings')
    .select(
      'organization_id, display_name, logo_url, primary_color, accent_color, custom_domain, public_tagline, legal_footer'
    )
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (error || !data) {
    return resolverBrandSettings({ organizationId }, fallback);
  }

  const row = data as Record<string, unknown>;
  return resolverBrandSettings(
    {
      organizationId: String(row.organization_id ?? organizationId),
      displayName: typeof row.display_name === 'string' ? row.display_name : null,
      logoUrl: typeof row.logo_url === 'string' ? row.logo_url : null,
      primaryColor: typeof row.primary_color === 'string' ? row.primary_color : null,
      accentColor: typeof row.accent_color === 'string' ? row.accent_color : null,
      customDomain: typeof row.custom_domain === 'string' ? row.custom_domain : null,
      publicTagline: typeof row.public_tagline === 'string' ? row.public_tagline : null,
      legalFooter: typeof row.legal_footer === 'string' ? row.legal_footer : null,
    },
    fallback
  );
}

export async function actualizarLogoBrandSettings(
  supabase: SupabaseClient,
  params: {
    organizationId: string;
    displayName: string;
    logoUrl: string | null;
  }
): Promise<void> {
  const nombreLimpio = params.displayName.trim().slice(0, 120) || 'Mi Estudio';
  const { error } = await supabase.from('brand_settings').upsert(
    {
      organization_id: params.organizationId,
      display_name: nombreLimpio,
      logo_url: params.logoUrl?.trim() || null,
    },
    { onConflict: 'organization_id' }
  );
  if (error && !esTablaInexistenteOrg(error)) {
    throw error;
  }
}

export interface ContextoOrganizacionCliente {
  id: string;
  organizationId: string;
  slug: string;
  name: string;
  vertical: VerticalSalon;
  featureFlags: Record<string, unknown>;
  city: string | null;
  whatsappPhone: string | null;
  role: OrgRole;
}

export function normalizarFeatureFlagsOrganizacion(valor: unknown): Record<string, unknown> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    return {};
  }
  return { ...(valor as Record<string, unknown>) };
}

/**
 * Fuente única de verdad en cliente para la organización activa:
 * selecciona siempre `id, slug, name, vertical, city, whatsapp_phone, feature_flags`
 * junto con el rol activo en `organization_members`.
 */
export async function obtenerContextoOrganizacionActivaCliente(
  supabase: SupabaseClient
): Promise<ContextoOrganizacionCliente | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const mem = await obtenerMembresiaActiva(supabase, user.id);
  if (!mem) return null;

  const { data, error } = await supabase
    .from('organizations')
    .select('id, slug, name, vertical, city, whatsapp_phone, feature_flags')
    .eq('id', mem.organizationId)
    .maybeSingle();

  if (error) {
    if (esTablaInexistenteOrg(error)) return null;
    throw error;
  }
  if (!data) return null;

  const row = data as Record<string, unknown>;
  const resolvedId = String(row.id ?? mem.organizationId);

  return {
    id: resolvedId,
    organizationId: resolvedId,
    slug: typeof row.slug === 'string' ? row.slug : '',
    name: typeof row.name === 'string' ? row.name : '',
    vertical: normalizarVerticalSalon(typeof row.vertical === 'string' ? row.vertical : null),
    featureFlags: normalizarFeatureFlagsOrganizacion(row.feature_flags),
    city: typeof row.city === 'string' ? row.city : null,
    whatsappPhone: typeof row.whatsapp_phone === 'string' ? row.whatsapp_phone : null,
    role: mem.role,
  };
}

/**
 * Actualiza el contexto operativo de la organización (`vertical`, `city`, `name`, `whatsapp_phone`)
 * verificando que Supabase retorne al menos 1 fila afectada. Lanza error explícito si falla
 * la escritura o si RLS/membresía impide afectar filas (0 filas actualizadas).
 */
export async function actualizarContextoOrganizacionCliente(
  supabase: SupabaseClient,
  params: {
    organizationId: string;
    vertical?: VerticalSalon;
    city?: string | null;
    name?: string;
    whatsappPhone?: string | null;
  }
): Promise<{ id: string; vertical: VerticalSalon; city: string | null }> {
  const orgIdLimpio = params.organizationId?.trim();
  if (!orgIdLimpio) {
    throw new Error('ORG_ID_REQUERIDO: Se requiere organizationId para actualizar la organización.');
  }

  const patch: Record<string, unknown> = {};
  if (params.vertical !== undefined) {
    if (!esVerticalSalon(params.vertical)) {
      throw new Error(`VERTICAL_INVALIDA: Vertical no reconocida (${String(params.vertical)}).`);
    }
    patch.vertical = params.vertical;
  }
  if (params.city !== undefined) {
    patch.city = params.city?.trim() || null;
  }
  if (params.name !== undefined && params.name.trim()) {
    patch.name = params.name.trim();
  }
  if (params.whatsappPhone !== undefined) {
    patch.whatsapp_phone = params.whatsappPhone?.trim() || null;
  }

  if (Object.keys(patch).length === 0) {
    throw new Error('ORG_PATCH_VACIO: No se enviaron campos para actualizar.');
  }

  const { data, error } = await supabase
    .from('organizations')
    .update(patch)
    .eq('id', orgIdLimpio)
    .select('id, vertical, city');

  if (error) {
    throw new Error(
      `ORG_UPDATE_ERROR: No se pudo guardar el contexto del estudio (${error.code ?? 'ERR'}: ${error.message})`
    );
  }

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(
      'ORG_UPDATE_ZERO_ROWS: La actualización afectó 0 filas. Verifica permisos de titular de la organización.'
    );
  }

  const row = data[0] as Record<string, unknown>;
  return {
    id: String(row.id ?? orgIdLimpio),
    vertical: normalizarVerticalSalon(
      typeof row.vertical === 'string' ? row.vertical : (params.vertical ?? null)
    ),
    city: typeof row.city === 'string' ? row.city : null,
  };
}
