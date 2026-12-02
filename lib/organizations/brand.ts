// ══════════════════════════════════════════════════════════════════════════
// Brand Settings · Veli · Dirección «Aire» (`public.brand_settings`)
//
// Parametriza identidad pública por organización (nombre comercial, logotipo,
// color primario/acento, dominio personalizado, tagline, pie legal y slug)
// con los 8 presets calibrados (>= 7:1, DESIGN.md §2.5), sugerencia por
// vertical sin sesgo de género y rechazo de colores heredados prohibidos.
// ══════════════════════════════════════════════════════════════════════════

import { esVerticalSalon, type VerticalSalon } from '@/lib/flags/verticales';

export const VELVET_DEFAULT_PRIMARY_COLOR = '#111111';
export const VELVET_DEFAULT_ACCENT_COLOR = '#F4F4F5';
export const VELI_DEFAULT_PRIMARY_COLOR = VELVET_DEFAULT_PRIMARY_COLOR;
export const VELI_DEFAULT_ACCENT_COLOR = VELVET_DEFAULT_ACCENT_COLOR;
export const COLOR_MARCA_POR_DEFECTO_AIRE = '#191919';

const HEX_6_REGEX = /^#[0-9A-Fa-f]{6}$/;
const SLUG_ORG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DOMINIO_SEGURO_REGEX =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;

// Colores heredados o prohibidos por el sistema de diseño Veli (`AGENTS.md` §2)
export const COLORES_MARCA_PROHIBIDOS = new Set([
  '#000000',
  '#2D5A27',
  '#3B0D1E',
  '#FAF7F5',
  '#7C3AED',
  '#6E4F5D',
]);

export type PresetColorMarcaId =
  | 'tinta'
  | 'cacao'
  | 'cobalto'
  | 'bosque'
  | 'chicle'
  | 'oro'
  | 'cielo'
  | 'salvia';

export interface PresetColorMarcaVeli {
  readonly id: PresetColorMarcaId;
  readonly hex: string;
  readonly label: string;
}

export const PRESETS_COLOR_PRIMARIO_VELI: ReadonlyArray<PresetColorMarcaVeli> = [
  { id: 'tinta', hex: '#191919', label: 'Tinta' },
  { id: 'cacao', hex: '#4A3428', label: 'Cacao' },
  { id: 'cobalto', hex: '#2348D1', label: 'Cobalto' },
  { id: 'bosque', hex: '#1F4D3A', label: 'Bosque' },
  { id: 'chicle', hex: '#EF86AC', label: 'Chicle' },
  { id: 'oro', hex: '#E9B949', label: 'Oro' },
  { id: 'cielo', hex: '#8EC3E6', label: 'Cielo' },
  { id: 'salvia', hex: '#A9C2A1', label: 'Salvia' },
] as const;

export const SUGERENCIAS_PRESETS_POR_VERTICAL: Readonly<
  Record<
    VerticalSalon,
    readonly [
      PresetColorMarcaId,
      PresetColorMarcaId,
      PresetColorMarcaId,
      PresetColorMarcaId,
    ]
  >
> = {
  hair_studio: ['bosque', 'chicle', 'cielo', 'tinta'],
  barber_studio: ['tinta', 'cobalto', 'oro', 'cacao'],
  nail_bar: ['cobalto', 'chicle', 'salvia', 'tinta'],
  spa_estetica: ['salvia', 'bosque', 'cielo', 'cacao'],
  beauty_lounge: ['cacao', 'oro', 'chicle', 'tinta'],
} as const;

/**
 * Devuelve los 8 presets de marca ordenando primero los 4 sugeridos según el
 * contexto visual de la vertical (sin sesgo de género, DESIGN.md §2.5) y el
 * resto en orden canónico.
 */
export function obtenerPresetsColorPorVertical(
  vertical?: VerticalSalon | string | null
): PresetColorMarcaVeli[] {
  if (!esVerticalSalon(vertical)) {
    return [...PRESETS_COLOR_PRIMARIO_VELI];
  }
  const porId = new Map(PRESETS_COLOR_PRIMARIO_VELI.map((p) => [p.id, p]));
  const primerosIds = SUGERENCIAS_PRESETS_POR_VERTICAL[vertical];
  const vistos = new Set<PresetColorMarcaId>(primerosIds);
  const primeros = primerosIds
    .map((id) => porId.get(id))
    .filter((p): p is PresetColorMarcaVeli => Boolean(p));
  const resto = PRESETS_COLOR_PRIMARIO_VELI.filter((p) => !vistos.has(p.id));
  return [...primeros, ...resto];
}

export const PRESETS_COLOR_ACENTO_VELI: ReadonlyArray<{
  hex: string;
  label: string;
}> = [
  { hex: '#F4F4F5', label: 'Neutro sutil' },
  { hex: '#FAFAFA', label: 'Lienzo blanco' },
  { hex: '#E4E4E7', label: 'Gris borde' },
  { hex: '#E2E8F0', label: 'Bruma fría' },
  { hex: '#E7E5E4', label: 'Arena neutra' },
] as const;

export interface BrandSettingsInput {
  organizationId: string;
  displayName?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  customDomain?: string | null;
  publicTagline?: string | null;
  legalFooter?: string | null;
}

export interface BrandSettingsResolved {
  organizationId: string;
  displayName: string;
  logoUrl: string | null;
  primaryColor: string;
  accentColor: string;
  customDomain: string | null;
  publicTagline: string | null;
  legalFooter: string | null;
}

export type PublicBrandProjection = Omit<BrandSettingsResolved, 'customDomain'>;

export interface LegacySalonBrandFallback {
  organizationId?: string;
  nombreSalon?: string | null;
  logoUrl?: string | null;
  colorPrimario?: string | null;
}

export function esColorMarcaProhibido(color: string | null | undefined): boolean {
  if (typeof color !== 'string') return false;
  return COLORES_MARCA_PROHIBIDOS.has(color.trim().toUpperCase());
}

export function normalizarHexVelvet(
  color: string | null | undefined,
  fallback: string = VELVET_DEFAULT_PRIMARY_COLOR
): string {
  const fallbackSeguro =
    typeof fallback === 'string' &&
    HEX_6_REGEX.test(fallback.trim()) &&
    !COLORES_MARCA_PROHIBIDOS.has(fallback.trim().toUpperCase())
      ? fallback.trim().toUpperCase()
      : VELVET_DEFAULT_PRIMARY_COLOR;

  if (typeof color !== 'string') return fallbackSeguro;
  const limpio = color.trim().toUpperCase();
  if (!HEX_6_REGEX.test(limpio)) return fallbackSeguro;
  if (COLORES_MARCA_PROHIBIDOS.has(limpio)) return fallbackSeguro;
  return limpio;
}

export function normalizarDominioPersonalizado(
  dominio: string | null | undefined
): string | null {
  if (typeof dominio !== 'string') return null;
  const limpio = dominio
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!limpio || !DOMINIO_SEGURO_REGEX.test(limpio)) return null;
  return limpio;
}

function limpiarTextoOpcional(
  valor: string | null | undefined,
  maxLen: number
): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  if (!limpio) return null;
  return limpio.slice(0, maxLen);
}

/**
 * Resuelve `brand_settings` combinando la fila de la organización con los
 * valores de respaldo del salón (`profiles`) y los defaults de Velvet Studio.
 */
export function resolverBrandSettings(
  brand?: Partial<BrandSettingsInput> | null,
  fallback?: LegacySalonBrandFallback | null
): BrandSettingsResolved {
  const organizationId =
    brand?.organizationId?.trim() || fallback?.organizationId?.trim() || '';

  const displayName =
    limpiarTextoOpcional(brand?.displayName, 120) ??
    limpiarTextoOpcional(fallback?.nombreSalon, 120) ??
    'Mi estudio';

  const logoUrl =
    limpiarTextoOpcional(brand?.logoUrl, 1024) ??
    limpiarTextoOpcional(fallback?.logoUrl, 1024);

  const primaryColor = normalizarHexVelvet(
    brand?.primaryColor ?? fallback?.colorPrimario,
    VELVET_DEFAULT_PRIMARY_COLOR
  );

  const accentColor = normalizarHexVelvet(
    brand?.accentColor,
    VELVET_DEFAULT_ACCENT_COLOR
  );

  return {
    organizationId,
    displayName,
    logoUrl,
    primaryColor,
    accentColor,
    customDomain: normalizarDominioPersonalizado(brand?.customDomain),
    publicTagline: limpiarTextoOpcional(brand?.publicTagline, 180),
    legalFooter: limpiarTextoOpcional(brand?.legalFooter, 280),
  };
}

/** Proyección estricta de marca para vistas públicas (`/c/[token]`, etc.). */
export function proyectarBrandPublico(
  resolved: BrandSettingsResolved
): PublicBrandProjection {
  return {
    organizationId: resolved.organizationId,
    displayName: resolved.displayName,
    logoUrl: resolved.logoUrl,
    primaryColor: resolved.primaryColor,
    accentColor: resolved.accentColor,
    publicTagline: resolved.publicTagline,
    legalFooter: resolved.legalFooter,
  };
}

/** Genera un slug limpio y estable (espejo de `slugify_organization_name` en SQL). */
export function generarSlugOrganizacion(
  nombre: string | null | undefined,
  sufijoUuid?: string | null
): string {
  const base = (nombre ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const raiz = base || 'salon';
  if (!sufijoUuid) return raiz.slice(0, 80);

  const suffix = sufijoUuid.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 8);
  return suffix ? `${raiz.slice(0, 80)}-${suffix}` : raiz.slice(0, 80);
}

/** Normaliza un slug editable por el usuario a kebab-case limpio (`2..96` caracteres). */
export function normalizarSlugOrganizacion(input: string | null | undefined): string {
  return (input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96)
    .replace(/-+$/g, '');
}

/** Valida formato de slug público de organización (`organizations_slug_format_check`). */
export function esSlugOrganizacionValido(slug: unknown): slug is string {
  if (typeof slug !== 'string') return false;
  const limpio = slug.trim().toLowerCase();
  return limpio.length >= 2 && limpio.length <= 96 && SLUG_ORG_REGEX.test(limpio);
}
