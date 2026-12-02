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

/** Grupos del sidebar de escritorio (Veli · Estudio Pop). */
export type GrupoNavegacion = 'operacion' | 'gestion';

export const ETIQUETAS_GRUPO_NAVEGACION: Record<GrupoNavegacion, string> = {
  operacion: 'Operación',
  gestion: 'Gestión',
};

export interface MainNavTabItem {
  key: 'workspace' | 'agenda' | 'clientas' | 'vitrina' | 'reportes' | 'calibracion';
  href: string;
  label: string;
  shortLabel: string;
  grupo: GrupoNavegacion;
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

// Orden del sidebar (Figma): Operación (Atención, Agenda, Clientes) y Gestión
// (Vitrina y pedidos, Finanzas, Catálogo y equipo). Las rutas no cambian:
// «Finanzas» es /reportes y «Catálogo y equipo» es /configuracion/precios.
export const MAIN_NAV_TABS: readonly MainNavTabItem[] = [
  {
    key: 'workspace',
    href: '/',
    label: ETIQUETA_WORKSPACE_EN_CARGA.label,
    shortLabel: ETIQUETA_WORKSPACE_EN_CARGA.shortLabel,
    grupo: 'operacion',
    allowedRoles: ['owner', 'manager', 'specialist'],
  },
  {
    key: 'agenda',
    href: '/agenda',
    label: 'Agenda',
    shortLabel: 'Agenda',
    grupo: 'operacion',
    allowedRoles: ['owner', 'manager', 'specialist'],
  },
  {
    key: 'clientas',
    href: '/clientas',
    label: 'Clientes',
    shortLabel: 'Clientes',
    grupo: 'operacion',
    allowedRoles: ['owner', 'manager', 'specialist'],
  },
  {
    key: 'vitrina',
    href: '/vitrina',
    label: 'Vitrina y pedidos',
    shortLabel: 'Vitrina',
    grupo: 'gestion',
    allowedRoles: ['owner', 'manager'],
  },
  {
    key: 'reportes',
    href: '/reportes',
    label: 'Finanzas',
    shortLabel: 'Finanzas',
    grupo: 'gestion',
    allowedRoles: ['owner', 'manager'],
  },
  {
    key: 'calibracion',
    href: '/configuracion/precios',
    label: 'Catálogo y equipo',
    shortLabel: 'Catálogo',
    grupo: 'gestion',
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

function tabPorClave(key: MainNavTabItem['key']): MainNavTabItem {
  const tab = MAIN_NAV_TABS.find((t) => t.key === key);
  if (!tab) throw new Error(`Pestaña desconocida: ${key}`);
  return tab;
}

export interface GrupoTabsNavegacion {
  grupo: GrupoNavegacion;
  etiqueta: string;
  tabs: readonly MainNavTabItem[];
}

/**
 * Agrupa las pestañas visibles para el sidebar de escritorio en el orden
 * Operación → Gestión. Un grupo sin pestañas (Gestión para `specialist`) no
 * aparece.
 */
export function agruparTabsNavegacion(
  tabs: readonly MainNavTabItem[]
): readonly GrupoTabsNavegacion[] {
  const orden: readonly GrupoNavegacion[] = ['operacion', 'gestion'];
  return orden
    .map((grupo) => ({
      grupo,
      etiqueta: ETIQUETAS_GRUPO_NAVEGACION[grupo],
      tabs: tabs.filter((tab) => tab.grupo === grupo),
    }))
    .filter((g) => g.tabs.length > 0);
}

/**
 * Acceso a `/configuracion` al pie del sidebar y en la barra móvil: el
 * especialista solo administra su cuenta, por eso lo ve como «Cuenta».
 */
export function obtenerEtiquetaAccesoCuenta(
  role: OrgRole | null | undefined
): 'Cuenta' | 'Configuración' {
  return role === 'specialist' ? 'Cuenta' : 'Configuración';
}

export type ClaveRanuraBarraMovil = 'workspace' | 'agenda' | 'clientas' | 'reportes' | 'cuenta' | 'mas';

export interface RanuraBarraMovil {
  key: ClaveRanuraBarraMovil;
  label: string;
  /** Ruta del enlace; `null` en «Más», que abre el Drawer en lugar de navegar. */
  href: string | null;
}

/**
 * Barra inferior móvil (390px): 5 ranuras para `owner`/`manager` (Atención,
 * Agenda, Clientes, Finanzas y Más) y 4 para `specialist` (Atención, Agenda,
 * Clientes y Cuenta). La ranura de trabajo dice «Atención» en todas las
 * especialidades; el ícono es el que cambia según la especialidad.
 */
export function obtenerRanurasBarraMovil(
  role: OrgRole | null | undefined
): readonly RanuraBarraMovil[] {
  const operacion: RanuraBarraMovil[] = [
    { key: 'workspace', label: ETIQUETA_WORKSPACE_EN_CARGA.shortLabel, href: tabPorClave('workspace').href },
    { key: 'agenda', label: tabPorClave('agenda').shortLabel, href: tabPorClave('agenda').href },
    { key: 'clientas', label: tabPorClave('clientas').shortLabel, href: tabPorClave('clientas').href },
  ];
  if (role === 'specialist') {
    return [...operacion, { key: 'cuenta', label: obtenerEtiquetaAccesoCuenta(role), href: '/configuracion' }];
  }
  return [
    ...operacion,
    { key: 'reportes', label: tabPorClave('reportes').shortLabel, href: tabPorClave('reportes').href },
    { key: 'mas', label: 'Más', href: null },
  ];
}

/**
 * Rutas que en móvil se abren desde el Drawer «Más» (Planes se abre desde
 * Configuración). Estando en ellas, la ranura «Más» queda resaltada.
 */
export const RUTAS_DRAWER_MAS = ['/vitrina', '/configuracion', '/planes'] as const;

export function esRutaDelDrawerMas(pathname: string): boolean {
  const limpio = pathname.trim() || '/';
  return RUTAS_DRAWER_MAS.some((ruta) => limpio === ruta || limpio.startsWith(`${ruta}/`));
}

export type TonoAccesoDrawer = 'cielo' | 'mantequilla' | 'menta' | 'rosa';

export interface AccesoDrawerMas {
  key: 'vitrina' | 'calibracion' | 'configuracion' | 'vitrinaPublica';
  label: string;
  descripcion: string;
  href: string;
  tono: TonoAccesoDrawer;
  /** Abre la página pública en otra pestaña. */
  externo: boolean;
}

/**
 * Grilla Bento 2×2 del Drawer «Más» (solo `owner`/`manager`). «Ver mi
 * vitrina» abre la página pública del estudio en otra pestaña (la interfaz
 * añade la flecha ↗); sin enlace público todavía, lleva a Vitrina y pedidos
 * para configurarlo.
 */
export function obtenerAccesosDrawerMas(
  slugPublico?: string | null
): readonly AccesoDrawerMas[] {
  const slug = slugPublico?.trim() || null;
  return [
    {
      key: 'vitrina',
      label: tabPorClave('vitrina').label,
      descripcion: 'Pedidos y productos',
      href: '/vitrina',
      tono: 'cielo',
      externo: false,
    },
    {
      key: 'calibracion',
      label: tabPorClave('calibracion').label,
      descripcion: 'Servicios y comisiones',
      href: '/configuracion/precios',
      tono: 'mantequilla',
      externo: false,
    },
    {
      key: 'configuracion',
      label: 'Configuración',
      descripcion: 'Tu cuenta y preferencias',
      href: '/configuracion',
      tono: 'menta',
      externo: false,
    },
    {
      key: 'vitrinaPublica',
      label: 'Ver mi vitrina',
      descripcion: 'Tu página pública',
      href: slug ? `/s/${encodeURIComponent(slug)}` : '/vitrina',
      tono: 'rosa',
      externo: Boolean(slug),
    },
  ];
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
