// ══════════════════════════════════════════════════════════════════════════
// Equipo con acceso (#05, #06) · acceso a datos SOLO de servidor.
//
// - Lo que el estudio administra (miembros, invitaciones, especialistas) se
//   lee y escribe con el cliente de la sesión: la RLS de Postgres sigue siendo
//   la barrera (`owner`/`manager`).
// - `service_role` (`createAdminClient`) se usa solo para lo que la sesión no
//   puede leer por diseño: el correo en `auth.users`, el nombre del perfil de
//   otra cuenta, la vista pública de una invitación por token y la aceptación
//   atómica (`aceptar_invitacion_equipo`). Siempre con columnas explícitas.
// Nunca importar desde un componente cliente.
// ══════════════════════════════════════════════════════════════════════════

import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { esOrgRole, type OrgRole } from '@/lib/organizations/rbac';
import { featuresEfectivas } from '@/lib/subscription/features';
import type { EstadoSuscripcion } from '@/lib/subscription/estado';
import { resolverPlanId, type PlanFeatures } from '@/lib/subscription/plans';
import {
  contarReservasInvitaciones,
  evaluarCupoEspecialistas,
  topeEspecialistasPlan,
  type CupoEspecialistas,
} from './cupos';
import {
  ETIQUETA_ROL_INVITACION,
  codigoErrorDesdeSql,
  enmascararCorreo,
  esRolInvitacion,
  estadoInvitacion,
  normalizarCorreo,
  type CodigoErrorInvitacion,
  type EstadoInvitacion,
  type InvitacionPublica,
  type RolInvitacion,
} from './invitaciones';

export type { InvitacionPublica } from './invitaciones';

// ── Tipos que viajan al navegador (sin token ni hash) ───────────────────────

export interface MiembroEquipo {
  /** `organization_members.id`. */
  id: string;
  userId: string;
  role: OrgRole;
  /** Correo real de la cuenta (`auth.users.email`), o `null` si no se pudo leer. */
  email: string | null;
  nombre: string | null;
  /** Texto para selectores: nombre o correo, y rol. */
  etiqueta: string;
  /** Fila de `estilistas` vinculada (`member_id`), si la hay. */
  estilistaId: string | null;
  esTuCuenta: boolean;
}

export interface InvitacionEquipo {
  id: string;
  email: string;
  role: RolInvitacion;
  estilistaId: string | null;
  expiresAt: string;
  createdAt: string;
  estado: EstadoInvitacion;
}

export interface ResumenAccesoEquipo {
  miembros: MiembroEquipo[];
  invitaciones: InvitacionEquipo[];
  cupo: CupoEspecialistas;
  permiteAdministradores: boolean;
  /** Puede invitar o revocar a Administración (solo `owner`). */
  gestionaAdministradores: boolean;
}

function esTablaInexistente(error: { code?: string } | null): boolean {
  return Boolean(
    error?.code === '42P01' || error?.code === 'PGRST205' || error?.code === 'PGRST202'
  );
}

const ETIQUETA_ROL_MIEMBRO: Record<OrgRole, string> = {
  owner: 'Titular',
  manager: ETIQUETA_ROL_INVITACION.manager,
  specialist: ETIQUETA_ROL_INVITACION.specialist,
};

/**
 * Etiqueta de una cuenta del equipo (#06): "Nombre · correo · Rol". Si el
 * perfil no tiene nombre, el correo la identifica; nunca fragmentos del id.
 */
export function etiquetaMiembroEquipo(miembro: {
  nombre?: string | null;
  email?: string | null;
  role: OrgRole;
}): string {
  const partes = [miembro.nombre?.trim(), miembro.email?.trim()].filter(
    (p): p is string => Boolean(p)
  );
  const rol = ETIQUETA_ROL_MIEMBRO[miembro.role];
  return partes.length > 0 ? `${partes.join(' · ')} · ${rol}` : `${rol} · cuenta sin correo visible`;
}

// ── Plan efectivo ───────────────────────────────────────────────────────────

/** Estado de `suscripcion_efectiva()` de la sesión (owner/manager del estudio activo). */
export async function leerFeaturesSesion(supabase: SupabaseClient): Promise<PlanFeatures> {
  const { data, error } = await supabase.rpc('suscripcion_efectiva');
  if (error) {
    console.warn('[equipo.suscripcion] no se pudo leer el plan efectivo:', error.message);
    return featuresEfectivas(null);
  }
  const fila = (Array.isArray(data) ? data[0] : data) as
    | { estado?: string | null; plan?: string | null }
    | null
    | undefined;
  if (!fila?.estado) return featuresEfectivas(null);
  return featuresEfectivas({
    estado: fila.estado as EstadoSuscripcion,
    plan: resolverPlanId(fila.plan),
  });
}

// ── Lecturas del estudio ────────────────────────────────────────────────────

interface FilaEstilista {
  id: string;
  activo: boolean;
  memberId: string | null;
  nombre: string;
  telefono: string | null;
}

async function leerEstilistasOrganizacion(
  supabase: SupabaseClient,
  organizationId: string
): Promise<FilaEstilista[]> {
  const { data, error } = await supabase
    .from('estilistas')
    .select('id, activo, member_id, nombre, telefono')
    .eq('organization_id', organizationId);
  if (error) throw error;
  return (data ?? []).map((r) => {
    const fila = r as Record<string, unknown>;
    return {
      id: String(fila.id),
      activo: Boolean(fila.activo),
      memberId: typeof fila.member_id === 'string' ? fila.member_id : null,
      nombre: String(fila.nombre ?? ''),
      telefono: typeof fila.telefono === 'string' ? fila.telefono : null,
    };
  });
}

async function leerCorreosCuentas(
  admin: SupabaseClient,
  userIds: readonly string[]
): Promise<Map<string, string>> {
  const correos = new Map<string, string>();
  await Promise.all(
    userIds.map(async (userId) => {
      try {
        const { data } = await admin.auth.admin.getUserById(userId);
        const email = data?.user?.email;
        if (email) correos.set(userId, normalizarCorreo(email));
      } catch {
        // Cuenta borrada o sin correo: la etiqueta usa el nombre.
      }
    })
  );
  return correos;
}

async function leerNombresPerfiles(
  admin: SupabaseClient,
  userIds: readonly string[]
): Promise<Map<string, string>> {
  const nombres = new Map<string, string>();
  if (userIds.length === 0) return nombres;
  const { data } = await admin.from('profiles').select('id, nombre').in('id', [...userIds]);
  for (const fila of data ?? []) {
    const perfil = fila as { id?: string; nombre?: string | null };
    if (perfil.id && perfil.nombre?.trim()) nombres.set(perfil.id, perfil.nombre.trim());
  }
  return nombres;
}

/**
 * Miembros activos con su correo real (#06). La lista sale de la sesión
 * (RLS de `organization_members`); el correo y el nombre, de `service_role`
 * solo para esos `user_id`.
 */
export async function listarMiembrosConCorreo(params: {
  supabase: SupabaseClient;
  organizationId: string;
  actorUserId: string;
  admin?: SupabaseClient;
  estilistas?: FilaEstilista[];
}): Promise<MiembroEquipo[]> {
  const { data, error } = await params.supabase
    .from('organization_members')
    .select('id, user_id, role, active, created_at')
    .eq('organization_id', params.organizationId)
    .eq('active', true)
    .order('created_at', { ascending: true });
  if (error) throw error;

  const filas = (data ?? []).filter((r) => esOrgRole((r as { role?: unknown }).role)) as Array<{
    id: string;
    user_id: string;
    role: OrgRole;
  }>;
  if (filas.length === 0) return [];

  const admin = params.admin ?? createAdminClient();
  const userIds = filas.map((f) => String(f.user_id));
  const [correos, nombres, estilistas] = await Promise.all([
    leerCorreosCuentas(admin, userIds),
    leerNombresPerfiles(admin, userIds),
    params.estilistas
      ? Promise.resolve(params.estilistas)
      : leerEstilistasOrganizacion(params.supabase, params.organizationId),
  ]);

  return filas.map((fila) => {
    const userId = String(fila.user_id);
    const email = correos.get(userId) ?? null;
    const nombre = nombres.get(userId) ?? null;
    const estilista =
      estilistas.find((e) => e.activo && e.memberId === userId) ??
      estilistas.find((e) => e.memberId === userId) ??
      null;
    return {
      id: String(fila.id),
      userId,
      role: fila.role,
      email,
      nombre,
      etiqueta: etiquetaMiembroEquipo({ nombre, email, role: fila.role }),
      estilistaId: estilista?.id ?? null,
      esTuCuenta: userId === params.actorUserId,
    };
  });
}

function filaAInvitacion(r: Record<string, unknown>, ahora: Date): InvitacionEquipo | null {
  if (!esRolInvitacion(r.role)) return null;
  const expiresAt = String(r.expires_at ?? '');
  return {
    id: String(r.id),
    email: String(r.email ?? ''),
    role: r.role,
    estilistaId: typeof r.estilista_id === 'string' ? r.estilista_id : null,
    expiresAt,
    createdAt: String(r.created_at ?? ''),
    estado: estadoInvitacion(
      {
        expiresAt,
        acceptedAt: (r.accepted_at as string | null) ?? null,
        revokedAt: (r.revoked_at as string | null) ?? null,
      },
      ahora
    ),
  };
}

/** Invitaciones abiertas (pendientes o vencidas sin cerrar), sin token ni hash. */
export async function listarInvitacionesAbiertas(
  supabase: SupabaseClient,
  organizationId: string,
  ahora: Date = new Date()
): Promise<InvitacionEquipo[]> {
  const { data, error } = await supabase
    .from('organization_invitations')
    .select('id, email, role, estilista_id, expires_at, accepted_at, revoked_at, created_at')
    .eq('organization_id', organizationId)
    .is('accepted_at', null)
    .is('revoked_at', null)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    // Antes de aplicar la migración del Paso 4 la tabla no existe: sin invitaciones.
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? [])
    .map((r) => filaAInvitacion(r as Record<string, unknown>, ahora))
    .filter((i): i is InvitacionEquipo => i !== null);
}

/** Panel completo de acceso del equipo para `/configuracion/precios`. */
export async function leerResumenAccesoEquipo(params: {
  supabase: SupabaseClient;
  organizationId: string;
  actorUserId: string;
  actorRole: OrgRole;
  admin?: SupabaseClient;
  ahora?: Date;
}): Promise<ResumenAccesoEquipo> {
  const ahora = params.ahora ?? new Date();
  const estilistas = await leerEstilistasOrganizacion(params.supabase, params.organizationId);
  const [miembros, invitaciones, features] = await Promise.all([
    listarMiembrosConCorreo({ ...params, estilistas }),
    listarInvitacionesAbiertas(params.supabase, params.organizationId, ahora),
    leerFeaturesSesion(params.supabase),
  ]);

  const activos = new Set(estilistas.filter((e) => e.activo).map((e) => e.id));
  const cupo = evaluarCupoEspecialistas({
    tope: topeEspecialistasPlan(features),
    activos: activos.size,
    reservados: contarReservasInvitaciones(invitaciones, activos, ahora),
  });

  return {
    miembros,
    invitaciones,
    cupo,
    permiteAdministradores: features.rolAdministrador,
    gestionaAdministradores: params.actorRole === 'owner',
  };
}

export { leerEstilistasOrganizacion };
export type { FilaEstilista };

// ── Vista pública por token (`/unirse/<token>`) ─────────────────────────────

export const INVITACION_PUBLICA_NO_ENCONTRADA: InvitacionPublica = {
  estado: 'no_encontrada',
  nombreEstudio: null,
  rol: null,
  correoEnmascarado: null,
  expiresAt: null,
};

/**
 * Lo único que ve quien abre el enlace: nombre del estudio, rol, correo
 * oculto y vigencia. Nunca costos, comisiones ni datos de otras cuentas.
 */
export async function leerInvitacionPublica(
  tokenHash: string,
  admin: SupabaseClient = createAdminClient(),
  ahora: Date = new Date()
): Promise<InvitacionPublica> {
  const { data, error } = await admin
    .from('organization_invitations')
    .select('organization_id, email, role, expires_at, accepted_at, revoked_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();
  if (error || !data) return INVITACION_PUBLICA_NO_ENCONTRADA;

  const fila = data as Record<string, unknown>;
  const organizationId = String(fila.organization_id ?? '');
  const [{ data: org }, { data: marca }] = await Promise.all([
    admin.from('organizations').select('name').eq('id', organizationId).maybeSingle(),
    admin
      .from('brand_settings')
      .select('display_name')
      .eq('organization_id', organizationId)
      .maybeSingle(),
  ]);
  const nombreMarca = (marca as { display_name?: string | null } | null)?.display_name?.trim();
  const nombreOrg = (org as { name?: string | null } | null)?.name?.trim();

  const expiresAt = String(fila.expires_at ?? '');
  return {
    estado: estadoInvitacion(
      {
        expiresAt,
        acceptedAt: (fila.accepted_at as string | null) ?? null,
        revokedAt: (fila.revoked_at as string | null) ?? null,
      },
      ahora
    ),
    nombreEstudio: nombreMarca || nombreOrg || null,
    rol: esRolInvitacion(fila.role) ? fila.role : null,
    correoEnmascarado: enmascararCorreo(String(fila.email ?? '')),
    expiresAt: expiresAt || null,
  };
}

// ── Aceptación atómica ──────────────────────────────────────────────────────

export interface ResultadoAceptacion {
  organizationId: string;
  role: RolInvitacion;
  estilistaId: string | null;
  estudioPropioLiberado: boolean;
  yaAceptada: boolean;
}

export type RespuestaAceptacion =
  | { ok: true; resultado: ResultadoAceptacion }
  | { ok: false; codigo: CodigoErrorInvitacion };

/** Llama a `aceptar_invitacion_equipo()` (una transacción; solo `service_role`). */
export async function aceptarInvitacionServidor(params: {
  tokenHash: string;
  userId: string;
  email: string;
  nombre: string | null;
  admin?: SupabaseClient;
}): Promise<RespuestaAceptacion> {
  const admin = params.admin ?? createAdminClient();
  const { data, error } = await admin.rpc('aceptar_invitacion_equipo', {
    p_token_hash: params.tokenHash,
    p_user_id: params.userId,
    p_email: normalizarCorreo(params.email),
    p_nombre: params.nombre,
  });
  if (error) {
    return { ok: false, codigo: codigoErrorDesdeSql(error.message) };
  }
  const fila = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!fila || !esRolInvitacion(fila.rol)) {
    return { ok: false, codigo: 'desconocido' };
  }
  return {
    ok: true,
    resultado: {
      organizationId: String(fila.organizacion_id),
      role: fila.rol,
      estilistaId: typeof fila.especialista_id === 'string' ? fila.especialista_id : null,
      estudioPropioLiberado: Boolean(fila.estudio_propio_liberado),
      yaAceptada: Boolean(fila.ya_aceptada),
    },
  };
}

// ── Revocar acceso ──────────────────────────────────────────────────────────

/**
 * Si la persona ya no queda activa en ningún estudio, recupera el estudio
 * propio que se desactivó al aceptar la invitación (si existía).
 */
export async function restaurarEstudioPropioSiQuedaSinAcceso(
  userId: string,
  admin: SupabaseClient = createAdminClient()
): Promise<boolean> {
  const { data: activas } = await admin
    .from('organization_members')
    .select('id')
    .eq('user_id', userId)
    .eq('active', true)
    .limit(1);
  if (Array.isArray(activas) && activas.length > 0) return false;

  const { data, error } = await admin
    .from('organization_members')
    .update({ active: true })
    .eq('organization_id', userId)
    .eq('user_id', userId)
    .eq('role', 'owner')
    .eq('active', false)
    .select('id');
  return !error && Array.isArray(data) && data.length > 0;
}
