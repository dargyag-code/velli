import type { SupabaseClient } from '@supabase/supabase-js';
import {
  esVerticalSalon,
  normalizarVerticalSalon,
  normalizarVerticalesActivas,
  type VerticalSalon,
} from '@/lib/flags/verticales';
import { esOrgRole, type OrgRole, type OrganizationMemberRecord } from './rbac';
import {
  VELI_DEFAULT_ACCENT_COLOR,
  VELI_DEFAULT_PRIMARY_COLOR,
  esSlugOrganizacionValido,
  generarSlugOrganizacion,
  normalizarHexVelvet,
  normalizarSlugOrganizacion,
  resolverBrandSettings,
  type BrandSettingsResolved,
  type LegacySalonBrandFallback,
} from './brand';

export * from './rbac';
export * from './brand';
export * from './marcaSegura';
export * from './navegacion';

function esTablaInexistenteOrg(error: { code?: string } | null): boolean {
  return Boolean(
    error?.code === '42P01' || error?.code === 'PGRST205' || error?.code === 'PGRST202'
  );
}

/** Columna que aún no existe porque la migración del Paso 4 no se aplicó. */
function esColumnaInexistente(error: { code?: string } | null): boolean {
  return Boolean(error?.code === '42703' || error?.code === 'PGRST204');
}

/**
 * Especialidades activas guardadas (`organizations.verticales_activas` · #24).
 * Si la columna aún no existe o falla la lectura, el estudio trabaja solo su
 * especialidad principal.
 */
async function leerVerticalesActivasOrganizacion(
  supabase: SupabaseClient,
  organizationId: string,
  vertical: VerticalSalon
): Promise<VerticalSalon[]> {
  try {
    const { data, error } = await supabase
      .from('organizations')
      .select('verticales_activas')
      .eq('id', organizationId)
      .maybeSingle();
    if (error || !data) return [vertical];
    const lista = (data as { verticales_activas?: unknown }).verticales_activas;
    return normalizarVerticalesActivas(
      vertical,
      Array.isArray(lista) ? lista.filter((v): v is string => typeof v === 'string') : null
    );
  } catch {
    return [vertical];
  }
}

const PRIORIDAD_ROL_SQL: Record<OrgRole, number> = {
  owner: 1,
  manager: 2,
  specialist: 3,
};

/**
 * Replica exactamente el `ORDER BY` determinístico de las funciones SQL multi-tenant
 * (`CASE om.role WHEN 'owner' THEN 1 WHEN 'manager' THEN 2 ELSE 3 END, om.created_at ASC`).
 */
export function ordenarMembresiasPorJerarquiaSql<
  T extends { role?: unknown; created_at?: unknown; id?: unknown }
>(filas: readonly T[]): T[] {
  return [...filas].sort((a, b) => {
    const prioA = esOrgRole(a.role) ? PRIORIDAD_ROL_SQL[a.role] : 99;
    const prioB = esOrgRole(b.role) ? PRIORIDAD_ROL_SQL[b.role] : 99;
    if (prioA !== prioB) return prioA - prioB;

    const tsA = Date.parse(String(a.created_at ?? ''));
    const tsB = Date.parse(String(b.created_at ?? ''));
    if (Number.isFinite(tsA) && Number.isFinite(tsB) && tsA !== tsB) {
      return tsA - tsB;
    }
    const strCmp = String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''));
    if (strCmp !== 0) return strCmp;
    return String(a.id ?? '').localeCompare(String(b.id ?? ''));
  });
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

  const { data, error } = await query.order('created_at', { ascending: true }).limit(20);
  if (error) {
    if (esTablaInexistenteOrg(error)) return null;
    return null;
  }
  if (!Array.isArray(data) || data.length === 0) {
    return null;
  }

  const ordenadas = ordenarMembresiasPorJerarquiaSql(
    data.filter((r) => Boolean(r && typeof r === 'object' && esOrgRole((r as Record<string, unknown>).role))) as Array<
      Record<string, unknown>
    >
  );
  if (ordenadas.length === 0) {
    return null;
  }

  const row = ordenadas[0];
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
  /** Especialidades activas en orden canónico; siempre incluye `vertical` (#24). */
  verticalesActivas: VerticalSalon[];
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
  const vertical = normalizarVerticalSalon(typeof row.vertical === 'string' ? row.vertical : null);
  const verticalesActivas = await leerVerticalesActivasOrganizacion(supabase, resolvedId, vertical);

  return {
    id: resolvedId,
    organizationId: resolvedId,
    slug: typeof row.slug === 'string' ? row.slug : '',
    name: typeof row.name === 'string' ? row.name : '',
    vertical,
    verticalesActivas,
    featureFlags: normalizarFeatureFlagsOrganizacion(row.feature_flags),
    city: typeof row.city === 'string' ? row.city : null,
    whatsappPhone: typeof row.whatsapp_phone === 'string' ? row.whatsapp_phone : null,
    role: mem.role,
  };
}

/**
 * Actualiza el contexto operativo de la organización (`vertical`, `verticales_activas`,
 * `city`, `name`, `whatsapp_phone`) verificando que Supabase retorne al menos 1 fila
 * afectada. Lanza error explícito si falla la escritura o si RLS/membresía impide
 * afectar filas (0 filas actualizadas).
 */
export async function actualizarContextoOrganizacionCliente(
  supabase: SupabaseClient,
  params: {
    organizationId: string;
    vertical?: VerticalSalon;
    /** Especialidades activas (#24). Se guardan junto con `vertical` como principal. */
    verticalesActivas?: readonly VerticalSalon[];
    city?: string | null;
    name?: string;
    whatsappPhone?: string | null;
  }
): Promise<{
  id: string;
  vertical: VerticalSalon;
  verticalesActivas: VerticalSalon[];
  city: string | null;
}> {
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
  let verticalesEnviadas: VerticalSalon[] | null = null;
  if (params.verticalesActivas !== undefined) {
    const principal = params.vertical ?? params.verticalesActivas[0];
    verticalesEnviadas = normalizarVerticalesActivas(principal, params.verticalesActivas);
    patch.verticales_activas = verticalesEnviadas;
    if (params.vertical === undefined && principal) patch.vertical = principal;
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

  let { data, error } = await supabase
    .from('organizations')
    .update(patch)
    .eq('id', orgIdLimpio)
    .select('id, vertical, city');

  // Sin la columna `verticales_activas` (migración del Paso 4 pendiente) se
  // guarda al menos la especialidad principal.
  if (error && esColumnaInexistente(error) && 'verticales_activas' in patch) {
    const { verticales_activas: _omitida, ...patchSinLista } = patch;
    void _omitida;
    verticalesEnviadas = null;
    ({ data, error } = await supabase
      .from('organizations')
      .update(patchSinLista)
      .eq('id', orgIdLimpio)
      .select('id, vertical, city'));
  }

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
  const verticalGuardada = normalizarVerticalSalon(
    typeof row.vertical === 'string' ? row.vertical : (params.vertical ?? null)
  );
  return {
    id: String(row.id ?? orgIdLimpio),
    vertical: verticalGuardada,
    verticalesActivas: normalizarVerticalesActivas(verticalGuardada, verticalesEnviadas),
    city: typeof row.city === 'string' ? row.city : null,
  };
}

export interface MiembroOrganizacionConPerfil extends OrganizationMemberRecord {
  displayLabel: string;
}

const ETIQUETA_ROL_MIEMBRO: Record<OrgRole, string> = {
  owner: 'Titular',
  manager: 'Administración',
  specialist: 'Especialista',
};

/**
 * Etiquetas visibles de los miembros al vincular cuentas en Equipo: nombre y
 * rol, nunca fragmentos del identificador interno (#06; el correo llega con
 * las invitaciones, #05). Si dos etiquetas coinciden, se numeran para poder
 * distinguirlas.
 */
export function etiquetasMiembrosOrganizacion(
  miembros: ReadonlyArray<{ readonly nombre?: string | null; readonly role: OrgRole }>
): string[] {
  const base = miembros.map((miembro) => {
    const nombre = miembro.nombre?.trim();
    const rol = ETIQUETA_ROL_MIEMBRO[miembro.role];
    return nombre ? `${nombre} · ${rol}` : `${rol} · sin nombre en su perfil`;
  });
  const total = new Map<string, number>();
  for (const etiqueta of base) total.set(etiqueta, (total.get(etiqueta) ?? 0) + 1);
  const vistas = new Map<string, number>();
  return base.map((etiqueta) => {
    if ((total.get(etiqueta) ?? 0) < 2) return etiqueta;
    const numero = (vistas.get(etiqueta) ?? 0) + 1;
    vistas.set(etiqueta, numero);
    return `${etiqueta} (${numero})`;
  });
}

/**
 * Lista los miembros activos de una organización para vincular cuentas `specialist`
 * con filas operativas de `public.estilistas` (`estilistas.member_id = user_id` · A2).
 */
export async function listarMiembrosOrganizacionCliente(
  supabase: SupabaseClient,
  organizationId: string
): Promise<MiembroOrganizacionConPerfil[]> {
  if (!organizationId?.trim()) return [];

  const { data, error } = await supabase
    .from('organization_members')
    .select('id, organization_id, user_id, role, active, created_at')
    .eq('organization_id', organizationId.trim())
    .eq('active', true)
    .order('created_at', { ascending: true });

  if (error || !Array.isArray(data)) {
    return [];
  }

  const filas = data.filter((r) => Boolean(r && typeof r === 'object' && esOrgRole(r.role)));
  if (filas.length === 0) return [];

  const userIds = filas.map((r) => String(r.user_id)).filter(Boolean);
  const nombresPorUserId = new Map<string, string>();

  try {
    const { data: profs } = await supabase
      .from('profiles')
      .select('id, nombre')
      .in('id', userIds);
    for (const p of profs ?? []) {
      const pr = p as { id?: string; nombre?: string | null };
      if (pr.id && pr.nombre?.trim()) {
        nombresPorUserId.set(pr.id, pr.nombre.trim());
      }
    }
  } catch {
    // RLS de profiles puede limitar lectura cruzada; entonces se muestra solo el rol.
  }

  const etiquetas = etiquetasMiembrosOrganizacion(
    filas.map((row) => ({
      nombre: nombresPorUserId.get(String(row.user_id)) ?? null,
      role: row.role as OrgRole,
    }))
  );

  return filas.map((row, indice) => ({
    id: String(row.id),
    organizationId: String(row.organization_id),
    userId: String(row.user_id),
    role: row.role as OrgRole,
    active: Boolean(row.active),
    createdAt: String(row.created_at ?? ''),
    displayLabel: etiquetas[indice],
  }));
}

export interface ResultadoDisponibilidadSlug {
  valido: boolean;
  disponible: boolean;
  slugNormalizado: string;
  motivo?: string;
}

export async function verificarDisponibilidadSlugOrganizacion(
  supabase: SupabaseClient,
  slugInput: string,
  excludeOrganizationId?: string,
  opciones?: {
    fetcher?: typeof fetch;
    usarEndpointServidor?: boolean;
  }
): Promise<ResultadoDisponibilidadSlug> {
  const slugNormalizado = normalizarSlugOrganizacion(slugInput);
  if (!esSlugOrganizacionValido(slugNormalizado)) {
    return {
      valido: false,
      disponible: false,
      slugNormalizado,
      motivo: 'Usa al menos 2 caracteres con letras minúsculas, números y guiones.',
    };
  }

  const fetchImpl =
    opciones?.fetcher ??
    (opciones?.usarEndpointServidor !== false &&
    typeof window !== 'undefined' &&
    typeof window.fetch === 'function'
      ? window.fetch.bind(window)
      : null);

  if (fetchImpl) {
    try {
      const qs = new URLSearchParams({ slug: slugNormalizado });
      if (excludeOrganizationId?.trim()) {
        qs.set('excludeOrgId', excludeOrganizationId.trim());
      }
      const res = await fetchImpl(`/api/organizations/slug-disponible?${qs.toString()}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (res.ok) {
        const payload = (await res.json()) as {
          valido?: boolean;
          disponible?: boolean;
          slugNormalizado?: string;
        };
        const disponible = Boolean(payload.disponible);
        const normalizado = payload.slugNormalizado || slugNormalizado;
        return {
          valido: payload.valido !== false,
          disponible,
          slugNormalizado: normalizado,
          ...(disponible
            ? {}
            : { motivo: 'Este enlace público ya está en uso por otro estudio.' }),
        };
      }
    } catch {
      // Fallback al cliente Supabase si el endpoint no está disponible (ej. entorno aislado de test)
    }
  }

  const { data, error } = await supabase
    .from('organizations')
    .select('id')
    .eq('slug', slugNormalizado)
    .limit(2);

  if (error) {
    if (esTablaInexistenteOrg(error)) {
      return { valido: true, disponible: true, slugNormalizado };
    }
    throw error;
  }

  const conflicto = (data ?? []).some(
    (r) => String((r as { id?: string }).id ?? '') !== (excludeOrganizationId ?? '')
  );

  if (conflicto) {
    return {
      valido: true,
      disponible: false,
      slugNormalizado,
      motivo: 'Este enlace público ya está en uso por otro estudio.',
    };
  }

  return { valido: true, disponible: true, slugNormalizado };
}

/**
 * Sincroniza `organizations` (`name`, `city`, `whatsapp_phone`, y `slug` si seguía en
 * placeholder inicial) y `brand_settings` (`display_name`) al guardar en `/onboarding` o
 * `/configuracion` (A8).
 */
export async function sincronizarIdentidadEstudioCliente(
  supabase: SupabaseClient,
  params: {
    organizationId: string;
    displayName?: string | null;
    city?: string | null;
    whatsappPhone?: string | null;
    vertical?: VerticalSalon;
    currentSlug?: string | null;
    regenerarSlugSiPlaceholder?: boolean;
  }
): Promise<{ slugActualizado?: string }> {
  const orgId = params.organizationId?.trim();
  if (!orgId) return {};

  const nombreLimpio = params.displayName?.trim().slice(0, 120) || undefined;
  let slugNuevo: string | undefined;

  if (
    params.regenerarSlugSiPlaceholder &&
    nombreLimpio &&
    params.currentSlug &&
    /^(mi-salon|mi-estudio|salon)-[a-z0-9]{8}$/i.test(params.currentSlug.trim())
  ) {
    const candidato = generarSlugOrganizacion(nombreLimpio, orgId);
    const disp = await verificarDisponibilidadSlugOrganizacion(supabase, candidato, orgId).catch(
      () => null
    );
    if (disp?.valido && disp.disponible) {
      slugNuevo = disp.slugNormalizado;
    }
  }

  const orgPatch: Record<string, unknown> = {};
  if (nombreLimpio) orgPatch.name = nombreLimpio;
  if (params.city !== undefined) orgPatch.city = params.city?.trim() || null;
  if (params.whatsappPhone !== undefined) {
    orgPatch.whatsapp_phone = params.whatsappPhone?.trim() || null;
  }
  if (params.vertical !== undefined && esVerticalSalon(params.vertical)) {
    orgPatch.vertical = params.vertical;
  }
  if (slugNuevo) {
    orgPatch.slug = slugNuevo;
  }

  if (Object.keys(orgPatch).length > 0) {
    const { data, error } = await supabase
      .from('organizations')
      .update(orgPatch)
      .eq('id', orgId)
      .select('id, slug');
    if (error && !esTablaInexistenteOrg(error)) {
      throw error;
    }
    if (Array.isArray(data) && data[0] && typeof (data[0] as { slug?: unknown }).slug === 'string') {
      slugNuevo = (data[0] as { slug: string }).slug;
    }
  }

  if (nombreLimpio) {
    const { data: brandExistente } = await supabase
      .from('brand_settings')
      .select('organization_id')
      .eq('organization_id', orgId)
      .maybeSingle();

    if (brandExistente) {
      const { error: errUpd } = await supabase
        .from('brand_settings')
        .update({ display_name: nombreLimpio })
        .eq('organization_id', orgId);
      if (errUpd && !esTablaInexistenteOrg(errUpd)) throw errUpd;
    } else {
      const { error: errIns } = await supabase.from('brand_settings').insert({
        organization_id: orgId,
        display_name: nombreLimpio,
        primary_color: VELI_DEFAULT_PRIMARY_COLOR,
        accent_color: VELI_DEFAULT_ACCENT_COLOR,
      });
      if (errIns && !esTablaInexistenteOrg(errIns)) throw errIns;
    }
  }

  return { slugActualizado: slugNuevo };
}

/**
 * Guarda la identidad de marca completa de la organización (`brand_settings` + `organizations.slug` / `name` · M9).
 */
export async function guardarBrandSettingsOrganizacion(
  supabase: SupabaseClient,
  params: {
    organizationId: string;
    displayName: string;
    logoUrl?: string | null;
    primaryColor?: string | null;
    accentColor?: string | null;
    publicTagline?: string | null;
    legalFooter?: string | null;
    slug?: string | null;
    currentSlug?: string | null;
  }
): Promise<{ brand: BrandSettingsResolved; slug: string | null }> {
  const orgId = params.organizationId.trim();
  if (!orgId) {
    throw new Error('ORG_ID_REQUERIDO: Se requiere organizationId para guardar la marca.');
  }

  const displayName = params.displayName.trim().slice(0, 120) || 'Mi Estudio';
  const primaryColor = normalizarHexVelvet(params.primaryColor, VELI_DEFAULT_PRIMARY_COLOR);
  const accentColor = normalizarHexVelvet(params.accentColor, VELI_DEFAULT_ACCENT_COLOR);
  const logoUrl = params.logoUrl?.trim() || null;
  const publicTagline = params.publicTagline?.trim().slice(0, 180) || null;
  const legalFooter = params.legalFooter?.trim().slice(0, 280) || null;

  let slugFinal: string | null = params.currentSlug?.trim() || null;
  if (typeof params.slug === 'string' && params.slug.trim()) {
    const checkSlug = await verificarDisponibilidadSlugOrganizacion(supabase, params.slug, orgId);
    if (!checkSlug.valido || !checkSlug.disponible) {
      throw new Error(checkSlug.motivo ?? 'El enlace público elegido no está disponible.');
    }
    slugFinal = checkSlug.slugNormalizado;
  }

  const orgPatch: Record<string, unknown> = { name: displayName };
  if (slugFinal && slugFinal !== params.currentSlug) {
    orgPatch.slug = slugFinal;
  }

  const { error: orgErr } = await supabase
    .from('organizations')
    .update(orgPatch)
    .eq('id', orgId);
  if (orgErr && !esTablaInexistenteOrg(orgErr)) {
    throw orgErr;
  }

  const { error: brandErr } = await supabase.from('brand_settings').upsert(
    {
      organization_id: orgId,
      display_name: displayName,
      logo_url: logoUrl,
      primary_color: primaryColor,
      accent_color: accentColor,
      public_tagline: publicTagline,
      legal_footer: legalFooter,
    },
    { onConflict: 'organization_id' }
  );

  if (brandErr && !esTablaInexistenteOrg(brandErr)) {
    throw brandErr;
  }

  return {
    brand: resolverBrandSettings({
      organizationId: orgId,
      displayName,
      logoUrl,
      primaryColor,
      accentColor,
      publicTagline,
      legalFooter,
    }),
    slug: slugFinal,
  };
}
