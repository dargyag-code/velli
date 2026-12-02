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
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta';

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
  /**
   * Si la pantalla actual ya tiene su propia acción coral primaria (p. ej.
   * Agenda → «Nueva cita»), «Abrir atención» pasa a estilo secundario para
   * mantener una sola acción coral por vista (`DESIGN.md` §5.1).
   */
  accionPrimariaEnPagina?: boolean;
}

/**
 * Shell autenticado de Veli · Dirección «Aire» (DESIGN.md §5.1): sidebar de
 * escritorio (240px en bento con borde derecho de 1px, recogible a 72px),
 * cabecera blanca de 56px con «Mi vitrina ↗» y «Abrir atención», barra
 * inferior móvil de 56px + área segura y Drawer «Más» estilo menú de Notion.
 */
export default function VelvetTopHeader({
  nombreSalon: nombreProp,
  ciudadSalon: ciudadProp,
  rolOrganizacion: rolProp,
  verticalOrganizacion: verticalProp,
  verticalesActivasOrganizacion: verticalesProp,
  accionPrimariaEnPagina,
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

  // Regla de una sola acción coral por vista (`DESIGN.md` §5.1): en pantallas
  // con su propia acción primaria en coral (como Agenda → «Nueva cita» o el
  // espacio de Atención), el botón global de la cabecera pasa a secundario.
  const vistaConAccionCoralPropia =
    accionPrimariaEnPagina ?? (pathname === '/' || isTabActive('/agenda'));

  const claseItemSidebar = (activo: boolean) =>
    `group h-10 min-h-[40px] flex items-center rounded-control ${
      collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
    } text-secundario no-underline transition-colors ${FOCO_VISIBLE} ${
      activo
        ? 'bg-neutro text-tinta font-semibold'
        : 'text-tinta-2 hover:bg-neutro hover:text-tinta font-medium'
    }`;

  return (
    <>
      {/* ── SIDEBAR DE ESCRITORIO (240px / 72px recogido) ───────────────── */}
      <aside
        aria-label="Menú lateral"
        className={`hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col bg-bento border-r border-borde pt-5 pb-4 transition-[width] duration-150 ${
          collapsed ? 'w-[72px] px-3' : 'w-[240px] px-3.5'
        }`}
      >
        <div className="flex-1 min-h-0 overflow-y-auto v-noscroll flex flex-col gap-3">
          <Link
            href="/"
            className={`no-underline rounded-control ${FOCO_VISIBLE} ${
              collapsed ? 'self-center' : 'self-start px-1'
            }`}
          >
            {collapsed ? <VeliMarcaCompacta size={36} /> : <VeliWordmark size={26} />}
          </Link>

          {!collapsed && (
            <div className="rounded-tarjeta bg-lienzo border border-borde p-3 flex flex-col items-start gap-0.5">
              <span className="block w-full text-secundario font-semibold text-tinta truncate">
                {nombreEfectivo}
              </span>
              <span className="block w-full text-leyenda text-tinta-2 truncate">
                {ciudadEfectiva}
              </span>
              {mostrarPlanes && insigniaPlan && (
                <InsigniaPlanEstudio insignia={insigniaPlan} className="mt-1.5" />
              )}
            </div>
          )}

          <nav aria-label="Navegación principal" className="flex flex-col gap-3">
            {gruposNavegacion.map((grupo, indice) => (
              <div key={grupo.grupo} className="flex flex-col gap-1">
                {collapsed ? (
                  indice > 0 && <span aria-hidden="true" className="mx-auto my-1 h-px w-6 bg-borde" />
                ) : (
                  <span className="px-2.5 pt-1 pb-0.5 text-leyenda text-tinta-2">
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
                        size={18}
                        className={
                          active
                            ? 'text-coral shrink-0'
                            : 'text-tinta-2 group-hover:text-tinta shrink-0 transition-colors'
                        }
                      />
                      {!collapsed && <span className="truncate">{tab.label}</span>}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="pt-3 border-t border-borde flex flex-col gap-1.5">
          <Link
            href="/configuracion"
            title={collapsed ? etiquetaCuenta : undefined}
            aria-current={cuentaActiva ? 'page' : undefined}
            className={claseItemSidebar(cuentaActiva)}
          >
            <IconoCuenta
              size={18}
              className={
                cuentaActiva
                  ? 'text-coral shrink-0'
                  : 'text-tinta-2 group-hover:text-tinta shrink-0 transition-colors'
              }
            />
            {!collapsed && <span className="truncate">{etiquetaCuenta}</span>}
          </Link>

          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? 'Expandir menú' : 'Recoger menú'}
            aria-label={collapsed ? 'Expandir menú' : 'Recoger menú'}
            className={`h-9 rounded-control flex items-center ${
              collapsed ? 'justify-center' : 'gap-1.5 px-2.5'
            } bg-transparent border-0 text-leyenda text-tinta-2 hover:bg-neutro hover:text-tinta cursor-pointer transition-colors ${FOCO_VISIBLE}`}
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

      {/* ── CABECERA (56px escritorio y móvil · DESIGN.md §5.1) ────────── */}
      <header className="sticky top-0 z-30 h-14 bg-lienzo border-b border-borde px-4 lg:px-8 flex items-center justify-between lg:justify-end gap-3">
        <div className="lg:hidden flex items-center gap-2.5 min-w-0">
          <Link href="/" className={`no-underline shrink-0 rounded-control ${FOCO_VISIBLE}`}>
            <VeliWordmark size={23} />
          </Link>
          <span className="text-secundario text-tinta-2 truncate">{nombreEfectivo}</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {mostrarAccesoVitrinaTop && (
            <Link
              href={hrefVitrinaRapida}
              target={slugLocal ? '_blank' : undefined}
              rel={slugLocal ? 'noopener noreferrer' : undefined}
              className={`h-10 px-3.5 inline-flex items-center gap-1.5 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-secundario font-medium text-tinta no-underline transition-colors ${FOCO_VISIBLE}`}
            >
              <span>Mi vitrina</span>
              <ArrowUpRight size={15} aria-hidden />
            </Link>
          )}

          <Link
            href={pathname === '/' ? '/agenda' : '/'}
            className={`hidden lg:inline-flex h-10 px-4 items-center gap-2 rounded-control no-underline transition-colors ${FOCO_VISIBLE} ${
              vistaConAccionCoralPropia
                ? 'bg-lienzo hover:bg-bento border border-borde-control text-tinta text-secundario font-semibold'
                : 'bg-coral-600 hover:bg-coral-700 text-white text-boton'
            }`}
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

      {/* ── BARRA INFERIOR MÓVIL (56px + safe-area · 5 o 4 ranuras) ─────── */}
      <nav
        aria-label="Navegación móvil"
        className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-lienzo border-t border-borde px-1 pb-[env(safe-area-inset-bottom)] flex items-stretch"
      >
        {ranurasMovil.map((ranura) => {
          const Icon = iconoRanura(ranura.key);
          const activa = ranuraActiva(ranura.key, ranura.href);
          const clase = `flex-1 min-w-0 h-14 flex flex-col items-center justify-center gap-1 no-underline bg-transparent border-0 cursor-pointer transition-colors ${FOCO_VISIBLE} ${
            activa ? 'text-tinta font-semibold' : 'text-tinta-2 hover:text-tinta font-medium'
          }`;
          const contenido = (
            <>
              <Icon size={20} className={activa ? 'text-coral' : 'text-tinta-2'} />
              <span
                className={`text-[11px] leading-none truncate max-w-full px-0.5 ${
                  activa ? 'text-tinta font-semibold' : 'text-tinta-2'
                }`}
              >
                {ranura.label}
              </span>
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
