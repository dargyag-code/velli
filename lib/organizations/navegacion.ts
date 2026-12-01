// ══════════════════════════════════════════════════════════════════════════
// Navegación y guardias de rutas por rol (`owner` | `manager` | `specialist`)
// y etiqueta operativa del Workspace adaptada a la vertical del estudio.
// ══════════════════════════════════════════════════════════════════════════

import { ESPECIALIDADES } from '@/lib/especialidades';
import {
  normalizarVerticalSalon,
  normalizarVerticalesActivas,
  type VerticalSalon,
} from '@/lib/flags/verticales';
import type { OrgRole } from './rbac';

export interface MainNavTabItem {
  key: 'workspace' | 'agenda' | 'clientas' | 'vitrina' | 'reportes' | 'calibracion';
  href: string;
  label: string;
  shortLabel: string;
  allowedRoles: readonly OrgRole[];
}

export interface EtiquetaWorkspaceVertical {
  shortLabel: 'Silla' | 'Mesa' | 'Cabina' | 'Estación' | 'Atención';
  label: string;
  accionAbrir: string;
  enMinuscula: 'silla' | 'mesa' | 'cabina' | 'estación' | 'atención';
  nombreGiro: string;
}

/**
 * Etiqueta neutra mientras la especialidad del estudio todavía no se conoce
 * (primera carga): ni "silla" ni ninguna otra estación (#01).
 */
export const ETIQUETA_WORKSPACE_EN_CARGA: EtiquetaWorkspaceVertical = {
  shortLabel: 'Atención',
  label: 'Atención',
  accionAbrir: 'Ir a atención',
  enMinuscula: 'atención',
  nombreGiro: 'Tu estudio',
};

/**
 * Salón híbrido (2 o más especialidades activas · #24): "Atención" a secas,
 * sin silla, mesa, cabina ni estación, con ícono neutro.
 */
export const ETIQUETA_WORKSPACE_HIBRIDO: EtiquetaWorkspaceVertical = {
  shortLabel: 'Atención',
  label: 'Atención',
  accionAbrir: 'Abrir atención',
  enMinuscula: 'atención',
  nombreGiro: 'Varias especialidades',
};

const ETIQUETAS_WORKSPACE_POR_VERTICAL: Record<VerticalSalon, EtiquetaWorkspaceVertical> = {
  hair_studio: {
    shortLabel: 'Silla',
    label: 'Atención en silla',
    accionAbrir: 'Abrir silla',
    enMinuscula: 'silla',
    nombreGiro: ESPECIALIDADES.hair_studio.nombre,
  },
  barber_studio: {
    shortLabel: 'Silla',
    label: 'Atención en silla',
    accionAbrir: 'Abrir silla',
    enMinuscula: 'silla',
    nombreGiro: ESPECIALIDADES.barber_studio.nombre,
  },
  nail_bar: {
    shortLabel: 'Mesa',
    label: 'Atención en mesa',
    accionAbrir: 'Abrir mesa',
    enMinuscula: 'mesa',
    nombreGiro: ESPECIALIDADES.nail_bar.nombre,
  },
  spa_estetica: {
    shortLabel: 'Cabina',
    label: 'Atención en cabina',
    accionAbrir: 'Abrir cabina',
    enMinuscula: 'cabina',
    nombreGiro: ESPECIALIDADES.spa_estetica.nombre,
  },
  beauty_lounge: {
    shortLabel: 'Estación',
    label: 'Atención en estación',
    accionAbrir: 'Abrir estación',
    enMinuscula: 'estación',
    nombreGiro: ESPECIALIDADES.beauty_lounge.nombre,
  },
};

export function obtenerEtiquetaWorkspacePorVertical(
  vertical?: VerticalSalon | string | null
): EtiquetaWorkspaceVertical {
  const v = normalizarVerticalSalon(vertical);
  return ETIQUETAS_WORKSPACE_POR_VERTICAL[v];
}

/**
 * Etiqueta del Workspace según las especialidades activas: con una sola, la
 * de su estación (*Atención en mesa*…); con dos o más, "Atención" neutra.
 */
export function obtenerEtiquetaWorkspace(
  vertical?: VerticalSalon | string | null,
  verticalesActivas?: ReadonlyArray<VerticalSalon | string> | null
): EtiquetaWorkspaceVertical {
  return normalizarVerticalesActivas(vertical, verticalesActivas).length > 1
    ? ETIQUETA_WORKSPACE_HIBRIDO
    : obtenerEtiquetaWorkspacePorVertical(vertical);
}

export const MAIN_NAV_TABS: readonly MainNavTabItem[] = [
  {
    key: 'workspace',
    href: '/',
    label: ETIQUETA_WORKSPACE_EN_CARGA.label,
    shortLabel: ETIQUETA_WORKSPACE_EN_CARGA.shortLabel,
    allowedRoles: ['owner', 'manager', 'specialist'],
  },
  {
    key: 'agenda',
    href: '/agenda',
    label: 'Agenda',
    shortLabel: 'Agenda',
    allowedRoles: ['owner', 'manager', 'specialist'],
  },
  {
    key: 'clientas',
    href: '/clientas',
    label: 'Clientes',
    shortLabel: 'Clientes',
    allowedRoles: ['owner', 'manager', 'specialist'],
  },
  {
    key: 'vitrina',
    href: '/vitrina',
    label: 'Vitrina y pedidos',
    shortLabel: 'Vitrina',
    allowedRoles: ['owner', 'manager'],
  },
  {
    key: 'reportes',
    href: '/reportes',
    label: 'Reportes y nómina',
    shortLabel: 'Reportes',
    allowedRoles: ['owner', 'manager'],
  },
  {
    key: 'calibracion',
    href: '/configuracion/precios',
    label: 'Servicios y tarifas',
    shortLabel: 'Tarifas',
    allowedRoles: ['owner', 'manager'],
  },
] as const;

export const SPECIALIST_RESTRICTED_PREFIXES = [
  '/reportes',
  '/configuracion/precios',
  '/planes',
  '/vitrina',
] as const;

export const MANAGER_RESTRICTED_PREFIXES = ['/planes'] as const;

export const SPECIALIST_FALLBACK_ROUTE = '/agenda' as const;
export const MANAGER_BILLING_FALLBACK_ROUTE = '/' as const;

/**
 * Devuelve las pestañas visibles en `VelvetTopHeader` según el rol activo y
 * adapta la etiqueta del Workspace a la vertical de la organización. Sin
 * vertical (`undefined`, aún no se conoce) la etiqueta queda neutra; `null`
 * es una cuenta sin organización y usa la vertical por defecto.
 */
export function obtenerTabsNavegacionPorRol(
  role: OrgRole | null | undefined,
  vertical?: VerticalSalon | string | null,
  verticalesActivas?: ReadonlyArray<VerticalSalon | string> | null
): readonly MainNavTabItem[] {
  const base =
    role === 'specialist'
      ? MAIN_NAV_TABS.filter((tab) => tab.allowedRoles.includes('specialist'))
      : MAIN_NAV_TABS;

  if (vertical === undefined) return base;
  const ws = obtenerEtiquetaWorkspace(vertical, verticalesActivas);

  return base.map((tab) =>
    tab.key === 'workspace'
      ? {
          ...tab,
          label: ws.label,
          shortLabel: ws.shortLabel,
        }
      : tab
  );
}

/**
 * Facturación y cambio de plan (`/planes`) es exclusivo del titular `owner` (`rbac.ts` · A7).
 */
export function mostrarAccesoPlanesPorRol(role: OrgRole | null | undefined): boolean {
  if (!role) return true;
  return role === 'owner';
}

export function mostrarAdministracionVitrinaPorRol(
  role: OrgRole | null | undefined
): boolean {
  if (!role) return true;
  return role === 'owner' || role === 'manager';
}

export function esRutaRestringidaParaSpecialist(pathname: string): boolean {
  const clean = pathname.trim() || '/';
  return SPECIALIST_RESTRICTED_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`)
  );
}

export function esRutaRestringidaParaManager(pathname: string): boolean {
  const clean = pathname.trim() || '/';
  return MANAGER_RESTRICTED_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`)
  );
}

export function resolverRedireccionPorRol(
  pathname: string,
  role: OrgRole | null | undefined
): string | null {
  if (role === 'specialist' && esRutaRestringidaParaSpecialist(pathname)) {
    return SPECIALIST_FALLBACK_ROUTE;
  }
  if (role === 'manager' && esRutaRestringidaParaManager(pathname)) {
    return MANAGER_BILLING_FALLBACK_ROUTE;
  }
  return null;
}
