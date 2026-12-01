'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  BarChart3,
  Calendar,
  ChevronLeft,
  CircleUserRound,
  Flower2,
  Gem,
  LayoutGrid,
  MoreHorizontal,
  PanelLeftOpen,
  Scissors,
  Settings,
  SlidersHorizontal,
  Store,
  Users,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import {
  normalizarVerticalSalon,
  normalizarVerticalesActivas,
  type VerticalSalon,
} from '@/lib/flags/verticales';
import {
  agruparTabsNavegacion,
  esRutaDelDrawerMas,
  mostrarAccesoPlanesPorRol,
  obtenerAccesosDrawerMas,
  obtenerEtiquetaAccesoCuenta,
  obtenerRanurasBarraMovil,
  obtenerTabsNavegacionPorRol,
  type ClaveRanuraBarraMovil,
  type MainNavTabItem,
  type OrgRole,
} from '@/lib/organizations';
import { getProfile } from '@/lib/profile';
import { getSuscripcionEfectiva, type SuscripcionEfectiva } from '@/lib/subscription/estado';
import { insigniaPlanSidebar } from '@/lib/subscription/plans';
import { obtenerOrganizacionActivaPanel } from '@/lib/vitrina';
import SubscriptionBanner from '@/components/subscription/SubscriptionBanner';
import DrawerMas from '@/components/v2/DrawerMas';
import InsigniaPlanEstudio from '@/components/v2/InsigniaPlanEstudio';
import { VeliMarcaCompacta, VeliWordmark } from '@/components/v2/VeliWordmark';

import {
  HEADER_CACHE_CLEARED_EVENT,
  actualizarCacheOrganizacionHeader,
  leerCacheOrganizacionHeader,
  limpiarCacheOrganizacionHeader,
} from '@/lib/organizations/headerCache';

export {
  actualizarCacheOrganizacionHeader,
  leerCacheOrganizacionHeader,
  limpiarCacheOrganizacionHeader,
};

// El logo vive en VeliWordmark.tsx; se reexporta aquí porque login, páginas
// legales, Unirse y Configuración lo importan desde este módulo.
export { VeliLogoMark } from '@/components/v2/VeliWordmark';

export type NombreIconoWorkspaceVertical = 'Scissors' | 'Gem' | 'Flower2' | 'Wand2';

export function obtenerNombreIconoWorkspacePorVertical(
  vertical?: VerticalSalon | string | null
): NombreIconoWorkspaceVertical {
  const v = normalizarVerticalSalon(vertical);
  if (v === 'nail_bar') return 'Gem';
  if (v === 'spa_estetica') return 'Flower2';
  if (v === 'beauty_lounge') return 'Wand2';
  return 'Scissors';
}

export function obtenerIconoWorkspacePorVertical(
  vertical?: VerticalSalon | string | null
): React.ComponentType<{ size?: number; className?: string }> {
  const nombre = obtenerNombreIconoWorkspacePorVertical(vertical);
  if (nombre === 'Gem') return Gem;
  if (nombre === 'Flower2') return Flower2;
  if (nombre === 'Wand2') return Wand2;
  return Scissors;
}

const TAB_ICONS: Record<MainNavTabItem['key'], LucideIcon> = {
  workspace: Scissors,
  agenda: Calendar,
  clientas: Users,
  vitrina: Store,
  reportes: BarChart3,
  calibracion: SlidersHorizontal,
};

const ICONOS_RANURA: Record<Exclude<ClaveRanuraBarraMovil, 'workspace'>, LucideIcon> = {
  agenda: Calendar,
  clientas: Users,
  reportes: BarChart3,
  cuenta: CircleUserRound,
  mas: MoreHorizontal,
};

const FOCO_VISIBLE =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export interface VelvetTopHeaderProps {
  nombreSalon?: string;
  ciudadSalon?: string;
  /**
   * Rol y vertical que ya leyó la página. `null` o `undefined` significan "aún
   * no lo sé": la cabecera usa la caché de sesión o los lee por su cuenta, y
   * mientras tanto no pinta etiquetas de ninguna especialidad (#01).
   */
  rolOrganizacion?: OrgRole | null;
  verticalOrganizacion?: VerticalSalon | null;
  /**
   * Especialidades activas del salón (#24). Con dos o más, la pestaña de
   * trabajo se llama "Atención" a secas y usa un ícono neutro.
   */
  verticalesActivasOrganizacion?: readonly VerticalSalon[] | null;
}

/**
 * Shell autenticado de Veli · Estudio Pop: sidebar de escritorio (240px,
 * recogible a 72px), cabecera con «Mi vitrina ↗» y «Abrir atención», barra
 * inferior móvil por rol y Drawer «Más».
 */
export default function VelvetTopHeader({
  nombreSalon: nombreProp,
  ciudadSalon: ciudadProp,
  rolOrganizacion: rolProp,
  verticalOrganizacion: verticalProp,
  verticalesActivasOrganizacion: verticalesProp,
}: VelvetTopHeaderProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [nombreLocal, setNombreLocal] = useState('Mi estudio');
  const [ciudadLocal, setCiudadLocal] = useState('Colombia');
  const [subLocal, setSubLocal] = useState<SuscripcionEfectiva | null>(null);
  const cacheInicial = leerCacheOrganizacionHeader();
  const [slugLocal, setSlugLocal] = useState<string | null>(
    cacheInicial.slug ?? null
  );
  const [rolLocal, setRolLocal] = useState<OrgRole | null | undefined>(
    rolProp ?? cacheInicial.rol
  );
  const [verticalLocal, setVerticalLocal] = useState<VerticalSalon | null | undefined>(
    verticalProp ?? cacheInicial.vertical
  );
  const [verticalesLocal, setVerticalesLocal] = useState<readonly VerticalSalon[] | null | undefined>(
    verticalesProp ?? cacheInicial.verticalesActivas
  );

  // Drawer «Más»: se guarda la ruta en la que se abrió; al navegar a otra
  // ruta queda cerrado sin necesidad de un efecto.
  const [drawerAbiertoEn, setDrawerAbiertoEn] = useState<string | null>(null);
  const masAbierto = drawerAbiertoEn !== null && drawerAbiertoEn === pathname;
  const botonMasRef = useRef<HTMLButtonElement>(null);
  const idDrawerMas = useId();
  const cerrarMas = useCallback((devolverFoco: boolean) => {
    setDrawerAbiertoEn(null);
    if (devolverFoco) botonMasRef.current?.focus();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleCleared = () => {
      setNombreLocal('Mi estudio');
      setCiudadLocal('Colombia');
      setSubLocal(null);
      setSlugLocal(null);
      setRolLocal(rolProp ?? undefined);
      setVerticalLocal(verticalProp ?? undefined);
      setVerticalesLocal(verticalesProp ?? undefined);
    };
    window.addEventListener(HEADER_CACHE_CLEARED_EVENT, handleCleared);
    return () => window.removeEventListener(HEADER_CACHE_CLEARED_EVENT, handleCleared);
  }, [rolProp, verticalProp, verticalesProp]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('veli.sidebar.collapsed');
      if (saved === '1') setCollapsed(true);
    } catch {
      // Ignorar restricciones de almacenamiento privado
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.add('veli-has-sidebar');
    document.documentElement.style.setProperty(
      '--veli-sidebar-w',
      collapsed ? '72px' : '240px'
    );
    return () => {
      document.body.classList.remove('veli-has-sidebar');
    };
  }, [collapsed]);

  // Solo un valor real de la página entra a la caché: un `null` mientras la
  // página carga no debe pisar la especialidad ya conocida (#01).
  useEffect(() => {
    if (rolProp) {
      actualizarCacheOrganizacionHeader({ rol: rolProp });
      setRolLocal(rolProp);
    }
  }, [rolProp]);

  useEffect(() => {
    if (verticalProp) {
      actualizarCacheOrganizacionHeader({ vertical: verticalProp });
      setVerticalLocal(verticalProp);
    }
  }, [verticalProp]);

  const verticalesPropKey = verticalesProp?.join(',') ?? '';
  useEffect(() => {
    if (verticalesPropKey) {
      const lista = verticalesPropKey.split(',') as VerticalSalon[];
      actualizarCacheOrganizacionHeader({ verticalesActivas: lista });
      setVerticalesLocal(lista);
    }
  }, [verticalesPropKey]);

  useEffect(() => {
    const cacheActual = leerCacheOrganizacionHeader();
    const necesitaPerfil = nombreProp === undefined || ciudadProp === undefined;
    const necesitaSub = true;
    const necesitaOrg =
      (!rolProp && cacheActual.rol === undefined) ||
      (!verticalProp && cacheActual.vertical === undefined) ||
      (!verticalesProp && cacheActual.verticalesActivas === undefined) ||
      cacheActual.slug === undefined;
    if (!necesitaPerfil && !necesitaSub && !necesitaOrg) return;

    let cancelado = false;
    Promise.all([
      necesitaPerfil ? getProfile().catch(() => null) : Promise.resolve(null),
      necesitaSub ? getSuscripcionEfectiva().catch(() => null) : Promise.resolve(null),
      necesitaOrg ? obtenerOrganizacionActivaPanel().catch(() => null) : Promise.resolve(null),
    ]).then(([prof, sub, org]) => {
      if (cancelado) return;
      if (org) {
        const verticalesOrg = org.verticalesActivas ?? [org.vertical];
        actualizarCacheOrganizacionHeader({
          rol: org.role,
          slug: org.slug || null,
          vertical: org.vertical,
          verticalesActivas: verticalesOrg,
        });
        setRolLocal(org.role);
        setSlugLocal(org.slug || null);
        setVerticalLocal(org.vertical);
        setVerticalesLocal(verticalesOrg);
        if (org.name?.trim()) setNombreLocal(org.name.trim());
        if (org.city?.trim()) setCiudadLocal(org.city.trim());
      } else if (necesitaOrg) {
        actualizarCacheOrganizacionHeader({
          rol: null,
          slug: null,
          vertical: null,
          verticalesActivas: null,
        });
        setRolLocal(null);
        setVerticalLocal(null);
        setVerticalesLocal(null);
      }
      if (prof) {
        if (!org?.name?.trim()) {
          if (prof.nombreSalon?.trim()) setNombreLocal(prof.nombreSalon.trim());
          else if (prof.nombre?.trim()) setNombreLocal(prof.nombre.trim());
        }
        if (!org?.city?.trim() && prof.ciudad?.trim()) setCiudadLocal(prof.ciudad.trim());
      }
      if (sub) setSubLocal(sub);
    });
    return () => {
      cancelado = true;
    };
  }, [nombreProp, ciudadProp, rolProp, verticalProp, verticalesProp]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('veli.sidebar.collapsed', next ? '1' : '0');
      } catch {
        // Ignorar
      }
      return next;
    });
  };

  const nombreEfectivo = nombreProp ?? nombreLocal;
  const ciudadEfectiva = ciudadProp ?? ciudadLocal;
  const rolEfectivo = rolProp ?? rolLocal;
  const verticalEfectiva = verticalProp ?? verticalLocal;
  // Las especialidades activas solo cuentan si son de la misma principal.
  const verticalesCandidatas = verticalesProp ?? verticalesLocal;
  const verticalesEfectivas =
    verticalesCandidatas && verticalEfectiva && verticalesCandidatas.includes(verticalEfectiva)
      ? verticalesCandidatas
      : null;
  // Sin especialidad conocida todavía: etiqueta e ícono neutros, nunca "silla".
  const verticalPendiente = verticalEfectiva === undefined;
  const esHibrido =
    !verticalPendiente &&
    normalizarVerticalesActivas(verticalEfectiva, verticalesEfectivas).length > 1;
  // Salón híbrido (#24): ícono neutro, igual que mientras carga.
  const WorkspaceVerticalIcon =
    verticalPendiente || esHibrido ? LayoutGrid : obtenerIconoWorkspacePorVertical(verticalEfectiva);
  const tabsVisibles = obtenerTabsNavegacionPorRol(
    rolEfectivo,
    verticalEfectiva,
    verticalesEfectivas
  );
  const gruposNavegacion = agruparTabsNavegacion(tabsVisibles);
  const ranurasMovil = obtenerRanurasBarraMovil(rolEfectivo);
  const mostrarPlanes = mostrarAccesoPlanesPorRol(rolEfectivo);
  const insigniaPlan = insigniaPlanSidebar(subLocal);
  const insigniaVisible = mostrarPlanes && insigniaPlan ? insigniaPlan : null;
  const etiquetaCuenta = obtenerEtiquetaAccesoCuenta(rolEfectivo);
  const IconoCuenta = rolEfectivo === 'specialist' ? CircleUserRound : Settings;

  const isTabActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };
  // Configuración absorbe Planes: el pie queda activo en ambas rutas.
  const cuentaActiva = pathname === '/configuracion' || isTabActive('/planes');

  const hrefVitrinaRapida = slugLocal ? `/s/${slugLocal}` : '/vitrina';
  const mostrarAccesoVitrinaTop =
    Boolean(slugLocal) || rolEfectivo !== 'specialist';
  const mostrarBannerSuscripcion =
    !pathname.startsWith('/planes') &&
    mostrarPlanes &&
    (rolEfectivo === 'owner' || rolEfectivo === 'manager' || rolEfectivo === null);

  const iconoRanura = (key: ClaveRanuraBarraMovil): React.ComponentType<{ size?: number; className?: string }> =>
    key === 'workspace' ? WorkspaceVerticalIcon : ICONOS_RANURA[key];

  const ranuraActiva = (key: ClaveRanuraBarraMovil, href: string | null): boolean => {
    // Con el Drawer abierto solo «Más» queda resaltado.
    if (masAbierto) return key === 'mas';
    if (key === 'mas') return esRutaDelDrawerMas(pathname);
    if (key === 'cuenta') return isTabActive('/configuracion') || isTabActive('/planes');
    return href ? isTabActive(href) : false;
  };

  const claseItemSidebar = (activo: boolean) =>
    `h-11 flex items-center ${
      collapsed ? 'justify-center px-0' : 'gap-3 pl-3 pr-2'
    } text-[13px] font-medium leading-[1.4] no-underline transition-colors ${FOCO_VISIBLE} ${
      activo
        ? 'rounded-control bg-cielo text-cielo-ink'
        : 'rounded-[8px] text-ink hover:bg-canvas'
    }`;

  return (
    <>
      {/* ── SIDEBAR DE ESCRITORIO (240px / 72px recogido) ───────────────── */}
      <aside
        aria-label="Menú lateral"
        className={`hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col bg-surface border-r-[1.5px] border-border pt-7 pb-6 transition-[width] duration-150 ${
          collapsed ? 'w-[72px] px-3' : 'w-[240px] px-4'
        }`}
      >
        <div className="flex-1 min-h-0 overflow-y-auto v-noscroll flex flex-col gap-2">
          <Link
            href="/"
            className={`no-underline mb-2 rounded-[8px] ${FOCO_VISIBLE} ${
              collapsed ? 'self-center' : 'self-start px-1'
            }`}
          >
            {collapsed ? <VeliMarcaCompacta size={36} /> : <VeliWordmark size={32} />}
          </Link>

          {!collapsed && (
            <div className="rounded-[8px] bg-canvas p-3 flex flex-col items-start gap-1">
              <span className="block w-full text-sm font-semibold leading-[1.4] text-ink truncate">
                {nombreEfectivo}
              </span>
              <span className="block w-full text-xs font-medium leading-[1.4] text-ink-muted truncate">
                {ciudadEfectiva}
              </span>
              {mostrarPlanes && insigniaPlan && (
                <InsigniaPlanEstudio insignia={insigniaPlan} className="mt-1" />
              )}
            </div>
          )}

          <nav aria-label="Navegación principal" className="flex flex-col gap-2">
            {gruposNavegacion.map((grupo, indice) => (
              <div key={grupo.grupo} className="flex flex-col gap-2">
                {collapsed ? (
                  indice > 0 && <span aria-hidden="true" className="mx-auto my-1 h-px w-6 bg-border" />
                ) : (
                  <span className="px-1 pt-2 text-[10px] font-semibold leading-[1.4] text-ink-muted">
                    {grupo.etiqueta}
                  </span>
                )}
                {grupo.tabs.map((tab) => {
                  const Icon = tab.key === 'workspace' ? WorkspaceVerticalIcon : TAB_ICONS[tab.key];
                  const active = isTabActive(tab.href);
                  return (
                    <Link
                      key={tab.key}
                      href={tab.href}
                      title={collapsed ? tab.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={claseItemSidebar(active)}
                    >
                      <Icon
                        size={20}
                        className={active ? 'text-cielo-ink shrink-0' : 'text-ink-muted shrink-0'}
                      />
                      {!collapsed && <span className="truncate">{tab.label}</span>}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="pt-3 flex flex-col gap-2">
          <Link
            href="/configuracion"
            title={collapsed ? etiquetaCuenta : undefined}
            aria-current={cuentaActiva ? 'page' : undefined}
            className={claseItemSidebar(cuentaActiva)}
          >
            <IconoCuenta
              size={20}
              className={cuentaActiva ? 'text-cielo-ink shrink-0' : 'text-ink-muted shrink-0'}
            />
            {!collapsed && <span className="truncate">{etiquetaCuenta}</span>}
          </Link>

          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? 'Expandir menú' : 'Recoger menú'}
            aria-label={collapsed ? 'Expandir menú' : 'Recoger menú'}
            className={`h-8 rounded-[8px] flex items-center ${
              collapsed ? 'justify-center' : 'gap-1 px-1'
            } bg-transparent border-0 text-[11px] font-medium text-ink-muted hover:text-ink cursor-pointer transition-colors ${FOCO_VISIBLE}`}
          >
            {collapsed ? (
              <PanelLeftOpen size={16} aria-hidden />
            ) : (
              <>
                <span>Recoger menú</span>
                <ChevronLeft size={14} aria-hidden />
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ── CABECERA (72px escritorio · 64px móvil) ────────────────────── */}
      <header className="sticky top-0 z-30 h-16 lg:h-[72px] bg-surface border-b-[1.5px] border-border px-4 lg:px-8 flex items-center justify-between lg:justify-end gap-3 lg:gap-6">
        <div className="lg:hidden flex items-center gap-3 min-w-0">
          <Link href="/" className={`no-underline shrink-0 rounded-[8px] ${FOCO_VISIBLE}`}>
            <VeliWordmark size={26} />
          </Link>
          <span className="text-[13px] font-medium text-ink-muted truncate">{nombreEfectivo}</span>
        </div>

        <div className="flex items-center gap-4 lg:gap-6 shrink-0">
          {mostrarAccesoVitrinaTop && (
            <Link
              href={hrefVitrinaRapida}
              target={slugLocal ? '_blank' : undefined}
              rel={slugLocal ? 'noopener noreferrer' : undefined}
              className={`inline-flex items-center gap-1 rounded-[8px] text-[13px] font-semibold text-ink no-underline transition-colors hover:text-primary ${FOCO_VISIBLE}`}
            >
              <span>Mi vitrina</span>
              <ArrowUpRight size={15} aria-hidden />
            </Link>
          )}

          <Link
            href={pathname === '/' ? '/agenda' : '/'}
            className={`tactil hidden lg:inline-flex h-10 px-5 items-center gap-2 rounded-full bg-primary border-primary-lip text-primary-fg text-[13px] font-bold no-underline hover:bg-primary-hover ${FOCO_VISIBLE}`}
          >
            {pathname === '/' ? (
              <>
                <Calendar size={16} aria-hidden />
                <span>Agenda</span>
              </>
            ) : (
              <>
                <WorkspaceVerticalIcon size={16} />
                <span>Abrir atención</span>
              </>
            )}
          </Link>
        </div>
      </header>

      {mostrarBannerSuscripcion && <SubscriptionBanner suscripcion={subLocal} />}

      {/* ── DRAWER «MÁS» (bottom sheet móvil) ───────────────────────────── */}
      {masAbierto && (
        <DrawerMas
          id={idDrawerMas}
          nombreEstudio={nombreEfectivo}
          insignia={insigniaVisible}
          accesos={obtenerAccesosDrawerMas(slugLocal)}
          onCerrar={cerrarMas}
        />
      )}

      {/* ── BARRA INFERIOR MÓVIL (5 ranuras · 4 para especialistas) ─────── */}
      <nav
        aria-label="Navegación móvil"
        className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-surface border-t-[1.5px] border-border px-2 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))] flex items-start gap-1"
      >
        {ranurasMovil.map((ranura) => {
          const Icon = iconoRanura(ranura.key);
          const activa = ranuraActiva(ranura.key, ranura.href);
          const clase = `flex-1 min-w-0 h-[54px] rounded-control flex flex-col items-center justify-center gap-1 no-underline border-0 cursor-pointer transition-colors ${FOCO_VISIBLE} ${
            activa ? 'bg-cielo text-cielo-ink font-semibold' : 'bg-transparent text-ink-muted font-medium'
          }`;
          const contenido = (
            <>
              <Icon size={22} />
              <span className="text-[11px] leading-none truncate max-w-full px-0.5">{ranura.label}</span>
            </>
          );
          if (ranura.href === null) {
            return (
              <button
                key={ranura.key}
                ref={botonMasRef}
                type="button"
                data-ranura={ranura.key}
                aria-haspopup="dialog"
                aria-expanded={masAbierto}
                aria-controls={masAbierto ? idDrawerMas : undefined}
                onClick={() => (masAbierto ? cerrarMas(false) : setDrawerAbiertoEn(pathname))}
                className={clase}
              >
                {contenido}
              </button>
            );
          }
          return (
            <Link
              key={ranura.key}
              href={ranura.href}
              data-ranura={ranura.key}
              aria-current={activa ? 'page' : undefined}
              className={clase}
            >
              {contenido}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
