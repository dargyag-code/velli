// ══════════════════════════════════════════════════════════════════════════
// Invitaciones de equipo (#05) · funciones puras, servidor y navegador.
//
// - El enlace es `/unirse/<token>`: 32 bytes aleatorios en base64url. En la
//   base solo se guarda el SHA-256 (hex) del token, así que el enlace se
//   muestra una vez al crearlo y para reenviarlo se genera uno nuevo.
// - Estas reglas espejan `organization_invitations_guard()` y
//   `aceptar_invitacion_equipo()` (supabase/migration-pre-d2-equipo-hibridos.sql):
//   la barrera real es Postgres; aquí se validan antes para dar mensajes claros.
// ══════════════════════════════════════════════════════════════════════════

import { formatDate } from '@/lib/utils';
import { enlaceWhatsApp } from '@/lib/whatsapp';
import type { OrgRole } from '@/lib/organizations/rbac';

export type RolInvitacion = Extract<OrgRole, 'specialist' | 'manager'>;

export const ROLES_INVITACION: readonly RolInvitacion[] = ['specialist', 'manager'] as const;

/** Nombre visible del rol, neutro en género (AGENTS.md §2). */
export const ETIQUETA_ROL_INVITACION: Readonly<Record<RolInvitacion, string>> = {
  specialist: 'Especialista',
  manager: 'Administración',
};

export const VIGENCIA_INVITACION_DIAS = 7;

const MS_POR_DIA = 86_400_000;

export function esRolInvitacion(valor: unknown): valor is RolInvitacion {
  return typeof valor === 'string' && (ROLES_INVITACION as readonly string[]).includes(valor);
}

// ── Token y hash ───────────────────────────────────────────────────────────

const BYTES_TOKEN = 32;
const PATRON_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const PATRON_HASH = /^[0-9a-f]{64}$/;

function webCrypto(): Crypto {
  const c = globalThis.crypto;
  if (!c?.getRandomValues || !c.subtle) {
    throw new Error('CRYPTO_NO_DISPONIBLE: el entorno no tiene Web Crypto');
  }
  return c;
}

function aBase64Url(bytes: Uint8Array): string {
  let binario = '';
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Token del enlace `/unirse/<token>`: 256 bits aleatorios en base64url (43 caracteres). */
export function generarTokenInvitacion(): string {
  const bytes = new Uint8Array(BYTES_TOKEN);
  webCrypto().getRandomValues(bytes);
  return aBase64Url(bytes);
}

export function esTokenInvitacionValido(token: unknown): token is string {
  return typeof token === 'string' && PATRON_TOKEN.test(token);
}

export function esHashTokenValido(hash: unknown): hash is string {
  return typeof hash === 'string' && PATRON_HASH.test(hash);
}

/** SHA-256 en hex (64 caracteres en minúscula): lo único que se guarda en la base. */
export async function hashTokenInvitacion(token: string): Promise<string> {
  const datos = new TextEncoder().encode(token);
  const digest = await webCrypto().subtle.digest('SHA-256', datos);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ── Correo ─────────────────────────────────────────────────────────────────

export function normalizarCorreo(correo: string | null | undefined): string {
  return (correo ?? '').trim().toLowerCase();
}

/** Mismo criterio que el CHECK de `organization_invitations.email`. */
export function esCorreoValido(correo: string | null | undefined): boolean {
  const limpio = normalizarCorreo(correo);
  return limpio.length >= 3 && limpio.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio);
}

/**
 * Correo parcialmente oculto para la pantalla pública `/unirse`: quien abre el
 * enlace confirma a qué cuenta va dirigido sin exponerlo completo.
 */
export function enmascararCorreo(correo: string): string {
  const limpio = normalizarCorreo(correo);
  const arroba = limpio.lastIndexOf('@');
  if (arroba <= 0) return '***';
  const usuario = limpio.slice(0, arroba);
  const dominio = limpio.slice(arroba + 1);
  const visible = usuario.length <= 2 ? usuario.slice(0, 1) : usuario.slice(0, 2);
  return `${visible}***@${dominio}`;
}

// ── Vigencia y estado ─────────────────────────────────────────────────────

export function calcularVencimientoInvitacion(
  ahora: Date = new Date(),
  dias: number = VIGENCIA_INVITACION_DIAS
): Date {
  return new Date(ahora.getTime() + dias * MS_POR_DIA);
}

export type EstadoInvitacion = 'pendiente' | 'vencida' | 'aceptada' | 'revocada';

export interface InvitacionEstadoInput {
  readonly expiresAt: string | Date;
  readonly acceptedAt?: string | Date | null;
  readonly revokedAt?: string | Date | null;
}

function aMs(valor: string | Date): number {
  return valor instanceof Date ? valor.getTime() : Date.parse(valor);
}

/** Estado visible: aceptada y revocada mandan sobre la fecha de vencimiento. */
export function estadoInvitacion(
  invitacion: InvitacionEstadoInput,
  ahora: Date = new Date()
): EstadoInvitacion {
  if (invitacion.acceptedAt) return 'aceptada';
  if (invitacion.revokedAt) return 'revocada';
  const vence = aMs(invitacion.expiresAt);
  if (!Number.isFinite(vence) || vence <= ahora.getTime()) return 'vencida';
  return 'pendiente';
}

/** Lo único que ve quien abre `/unirse/<token>` (sin token, hash ni costos). */
export interface InvitacionPublica {
  estado: EstadoInvitacion | 'no_encontrada';
  nombreEstudio: string | null;
  rol: RolInvitacion | null;
  /** Correo invitado parcialmente oculto. */
  correoEnmascarado: string | null;
  expiresAt: string | null;
}

export type CodigoErrorInvitacion =
  | 'no_encontrada'
  | 'vencida'
  | 'revocada'
  | 'usada'
  | 'otro_correo'
  | 'propio_estudio'
  | 'cuenta_con_otro_estudio'
  | 'plan_sin_administradores'
  | 'tope_especialistas'
  | 'especialista_no_encontrado'
  | 'especialista_con_otra_cuenta'
  | 'desconocido';

export type ResultadoValidacionAceptacion =
  | { ok: true; yaAceptada: boolean }
  | { ok: false; codigo: CodigoErrorInvitacion; mensaje: string };

export interface InvitacionParaAceptar extends InvitacionEstadoInput {
  readonly email: string;
  readonly acceptedBy?: string | null;
}

/**
 * Validación previa a `aceptar_invitacion_equipo()`: misma regla y orden que
 * la función SQL. Repetir la aceptación con la misma cuenta no es un error.
 */
export function validarAceptacionInvitacion(params: {
  invitacion: InvitacionParaAceptar | null | undefined;
  userId: string;
  correoCuenta: string | null | undefined;
  ahora?: Date;
}): ResultadoValidacionAceptacion {
  const { invitacion, userId } = params;
  if (!invitacion) return errorInvitacion('no_encontrada');
  if (invitacion.acceptedAt) {
    return invitacion.acceptedBy === userId
      ? { ok: true, yaAceptada: true }
      : errorInvitacion('usada');
  }
  const estado = estadoInvitacion(invitacion, params.ahora);
  if (estado === 'revocada') return errorInvitacion('revocada');
  if (estado === 'vencida') return errorInvitacion('vencida');
  const correo = normalizarCorreo(params.correoCuenta);
  if (!correo || correo !== normalizarCorreo(invitacion.email)) {
    return errorInvitacion('otro_correo');
  }
  return { ok: true, yaAceptada: false };
}

// ── Origen del enlace ───────────────────────────────────────────────────────

/**
 * Origen público del enlace `/unirse/<token>`: el del despliegue que atiende la
 * solicitud (así una invitación creada en Vercel Preview abre en ese mismo
 * Preview), solo si es el dominio de la app, un `*.vercel.app` o `localhost`.
 * Cualquier otro host cae en `APP_URL`.
 */
export function resolverOrigenEnlace(urlSolicitud: string | null | undefined, appUrl: string): string {
  const respaldo = appUrl.replace(/\/+$/, '');
  if (!urlSolicitud) return respaldo;
  try {
    const url = new URL(urlSolicitud);
    const host = url.hostname.toLowerCase();
    const hostApp = new URL(respaldo).hostname.toLowerCase();
    const esLocal = host === 'localhost' || host === '127.0.0.1';
    const permitido = host === hostApp || host.endsWith('.vercel.app') || esLocal;
    if (!permitido) return respaldo;
    if (url.protocol !== 'https:' && !(esLocal && url.protocol === 'http:')) return respaldo;
    return url.origin;
  } catch {
    return respaldo;
  }
}

// ── Mensajes ───────────────────────────────────────────────────────────────

/** Fecha de vencimiento en hora de Bogotá, p. ej. "07 dic 2026". */
export function formatearVencimiento(valor: string | Date): string {
  return formatDate(valor instanceof Date ? valor.toISOString() : valor);
}

const MENSAJES_ERROR: Readonly<Record<CodigoErrorInvitacion, string>> = {
  no_encontrada: 'Este enlace de invitación no es válido. Pide uno nuevo al estudio.',
  vencida: 'Esta invitación venció. Pide al estudio un enlace nuevo.',
  revocada: 'El estudio revocó esta invitación. Pide un enlace nuevo si aún te quieren en el equipo.',
  usada: 'Esta invitación ya se aceptó con otra cuenta.',
  otro_correo:
    'Esta invitación es para otro correo. Inicia sesión o crea tu cuenta con el correo invitado.',
  propio_estudio: 'Ya eres titular de este estudio.',
  cuenta_con_otro_estudio:
    'Esta cuenta ya opera otro estudio en Veli. Pide la invitación para otro correo.',
  plan_sin_administradores: 'El rol de Administración está disponible desde el plan Salón.',
  tope_especialistas:
    'El estudio llegó al tope de especialistas activos de su plan. Desactiva uno o cambia de plan para sumar más.',
  especialista_no_encontrado: 'El especialista de esta invitación ya no existe en el estudio.',
  especialista_con_otra_cuenta: 'Ese especialista ya tiene otra cuenta vinculada.',
  desconocido: 'No se pudo completar la invitación. Intenta de nuevo en un momento.',
};

export function errorInvitacion(codigo: CodigoErrorInvitacion): {
  ok: false;
  codigo: CodigoErrorInvitacion;
  mensaje: string;
} {
  return { ok: false, codigo, mensaje: MENSAJES_ERROR[codigo] };
}

export function mensajeErrorInvitacion(codigo: CodigoErrorInvitacion): string {
  return MENSAJES_ERROR[codigo];
}

const CODIGOS_SQL: ReadonlyArray<readonly [string, CodigoErrorInvitacion]> = [
  ['INVITACION_NO_ENCONTRADA', 'no_encontrada'],
  ['INVITACION_VENCIDA', 'vencida'],
  ['INVITACION_REVOCADA', 'revocada'],
  ['INVITACION_USADA', 'usada'],
  ['INVITACION_CERRADA', 'usada'],
  ['INVITACION_OTRO_CORREO', 'otro_correo'],
  ['INVITACION_PROPIO_ESTUDIO', 'propio_estudio'],
  ['CUENTA_CON_OTRO_ESTUDIO', 'cuenta_con_otro_estudio'],
  ['PLAN_SIN_ADMINISTRADORES', 'plan_sin_administradores'],
  ['TOPE_ESPECIALISTAS', 'tope_especialistas'],
  ['ESPECIALISTA_NO_ENCONTRADO', 'especialista_no_encontrado'],
  ['ESPECIALISTA_CON_OTRA_CUENTA', 'especialista_con_otra_cuenta'],
];

/** Traduce el prefijo de un `RAISE EXCEPTION` de la migración a un código de la app. */
export function codigoErrorDesdeSql(mensaje: string | null | undefined): CodigoErrorInvitacion {
  const texto = (mensaje ?? '').toUpperCase();
  for (const [prefijo, codigo] of CODIGOS_SQL) {
    if (texto.includes(prefijo)) return codigo;
  }
  return 'desconocido';
}

/** Mensaje prearmado y limpio para WhatsApp (sin emojis ni datos internos). */
export function construirMensajeInvitacion(params: {
  nombreEstudio: string;
  nombreInvitado?: string | null;
  rol: RolInvitacion;
  enlace: string;
  venceEn: string | Date;
}): string {
  const saludo = params.nombreInvitado?.trim()
    ? `Hola, ${params.nombreInvitado.trim().split(/\s+/)[0]}.`
    : 'Hola.';
  const estudio = params.nombreEstudio.trim() || 'nuestro estudio';
  const rol = ETIQUETA_ROL_INVITACION[params.rol];
  return [
    `${saludo} Te invito a unirte al equipo de ${estudio} en Veli con el rol ${rol}.`,
    `Crea tu cuenta o inicia sesión con el correo invitado desde este enlace: ${params.enlace}`,
    `El enlace vence el ${formatearVencimiento(params.venceEn)}.`,
  ].join('\n\n');
}

export interface EnlacesInvitacion {
  enlace: string;
  mensaje: string;
  urlWhatsApp: string;
  urlCorreo: string;
}

/** Enlace público, WhatsApp (al número del especialista si lo hay) y correo. */
export function construirEnlacesInvitacion(params: {
  origen: string;
  token: string;
  correo: string;
  telefono?: string | null;
  nombreEstudio: string;
  nombreInvitado?: string | null;
  rol: RolInvitacion;
  venceEn: string | Date;
}): EnlacesInvitacion {
  const enlace = `${params.origen.replace(/\/+$/, '')}/unirse/${params.token}`;
  const mensaje = construirMensajeInvitacion({
    nombreEstudio: params.nombreEstudio,
    nombreInvitado: params.nombreInvitado,
    rol: params.rol,
    enlace,
    venceEn: params.venceEn,
  });
  const asunto = `Invitación al equipo de ${params.nombreEstudio.trim() || 'tu estudio'} en Veli`;
  return {
    enlace,
    mensaje,
    urlWhatsApp: enlaceWhatsApp(params.telefono ?? null, mensaje),
    urlCorreo: `mailto:${encodeURIComponent(normalizarCorreo(params.correo))}?subject=${encodeURIComponent(
      asunto
    )}&body=${encodeURIComponent(mensaje)}`,
  };
}
