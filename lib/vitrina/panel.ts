// ══════════════════════════════════════════════════════════════════════════
// Motor puro de «Vitrina y pedidos» · Veli · Estudio Pop (Ola D2 · Bloque 2)
//
// Centraliza sin efectos secundarios:
// - Las 3 pestañas del módulo (`pedidos`, `catalogo`, `marca`) y su URL.
// - Clasificación y filtrado de pedidos/solicitudes respetando hora Bogotá
//   y cero doble conteo (`puente.ts`).
// - Catálogo público unificado (servicios por especialidad híbrida + tienda)
//   y visibilidad por ítem en `/s/[slug]`.
// - Visibilidad global de la vitrina y color de respaldo Tinta `#191919`.
// ══════════════════════════════════════════════════════════════════════════

import { formatearFechaBogotaYmd, formatearHoraBogotaHm } from '@/lib/agenda/disponibilidad';
import { normalizarTextoBusqueda } from '@/lib/catalogos/catalogoMaestroColombia';
import type { PlantillaPrecio, ServicioSalon } from '@/lib/cotizador';
import {
  ESPECIALIDADES,
  especialidadDeServicio,
  especialidadesActivas,
  nombreCategoriaServicio,
  type ContextoEspecialidades,
} from '@/lib/especialidades';
import { VERTICALES, type VerticalSalon } from '@/lib/flags/verticales';
import { normalizarHexVelvet, VELVET_DEFAULT_PRIMARY_COLOR } from '@/lib/organizations/brand';
import type { OpcionFiltro } from '@/components/v2/FilterBar';
import {
  pedidoTieneServicios,
  textoFechaCitaPedido,
  type PuentePedido,
  type VinculoCitaPedido,
} from './puente';
import type { CatalogProduct, PublicOrder } from './tipos';

export type PestanaVitrina = 'pedidos' | 'catalogo' | 'marca';

export const PESTANAS_VITRINA: ReadonlyArray<{
  readonly key: PestanaVitrina;
  readonly label: string;
}> = [
  { key: 'pedidos', label: 'Pedidos y solicitudes' },
  { key: 'catalogo', label: 'Catálogo público' },
  { key: 'marca', label: 'Marca y enlace' },
] as const;

export function resolverPestanaVitrina(valor?: string | null): PestanaVitrina {
  const limpio = (valor ?? '').trim().toLowerCase();
  if (limpio === 'catalogo' || limpio === 'productos') return 'catalogo';
  if (limpio === 'marca' || limpio === 'tu-marca') return 'marca';
  return 'pedidos';
}

/** Color de respaldo por defecto de la vitrina pública cuando el estudio aún no elige color (Tinta `#191919`, DESIGN.md §2.5). */
export const COLOR_RESPALDO_VITRINA_PUBLICA = '#191919';

/**
 * Resuelve el color de marca para `/s/[slug]` y la vista previa en vivo:
 * si el estudio aún no eligió un color propio (vacío o el default `#111111`),
 * usa Tinta `#191919`; si eligió uno válido, lo conserva normalizado.
 */
export function resolverColorAcentoVitrinaPublica(
  colorRaw?: string | null
): string {
  const limpio = (colorRaw ?? '').trim().toUpperCase();
  if (!limpio || limpio === VELVET_DEFAULT_PRIMARY_COLOR) {
    return COLOR_RESPALDO_VITRINA_PUBLICA;
  }
  return normalizarHexVelvet(limpio, COLOR_RESPALDO_VITRINA_PUBLICA);
}

/** ¿La vitrina pública `/s/[slug]` está visible para clientes? Por defecto `true`. */
export function esVitrinaPublicaVisible(
  featureFlags?: Record<string, unknown> | null
): boolean {
  if (!featureFlags || typeof featureFlags !== 'object') return true;
  return featureFlags['vitrina_publica_visible'] !== false;
}

/** ¿Un servicio activo del estudio está visible en el menú público `/s/[slug]`? Por defecto `true`. */
export function esServicioVisibleEnVitrina(
  perfilExtendido?: Record<string, unknown> | null
): boolean {
  if (!perfilExtendido || typeof perfilExtendido !== 'object') return true;
  return perfilExtendido['visibleEnVitrina'] !== false;
}

/** Devuelve una copia inmutable de `perfilExtendido` actualizando solo `visibleEnVitrina`. */
export function construirPerfilVisibilidadServicio(
  perfilActual: Record<string, unknown> | null | undefined,
  visible: boolean
): Record<string, unknown> {
  return {
    ...(perfilActual && typeof perfilActual === 'object' ? perfilActual : {}),
    visibleEnVitrina: Boolean(visible),
  };
}

// ── Fecha en hora Bogotá ───────────────────────────────────────────────────

const MESES_CORTOS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

/** Formatea un ISO timestamp en hora de Bogotá: `"01 dic 2026 · 09:10 · Bogotá"`. */
export function formatearFechaHoraBogotaPedido(iso: string | null | undefined): string {
  if (!iso) return 'Fecha sin registrar';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return 'Fecha sin registrar';

  const [anio, mesStr, dia] = formatearFechaBogotaYmd(fecha).split('-');
  const indiceMes = Number(mesStr) - 1;
  const mes = MESES_CORTOS_ES[indiceMes] ?? mesStr;
  const hora = formatearHoraBogotaHm(fecha);
  return `${dia} ${mes} ${anio} · ${hora} · Bogotá`;
}

// ── Pestaña 1 · Pedidos y solicitudes ──────────────────────────────────────

export type FiltroEstadoPedidoVitrina = 'todos' | 'pendientes' | 'en_curso' | 'completados';
export type FiltroTipoPedidoVitrina = 'todos' | 'servicio' | 'tienda';
export type TonoEstadoPedidoVitrina = 'mantequilla' | 'cielo' | 'menta' | 'carmesi';

export interface BadgeConversionPedidoVitrina {
  readonly etiqueta: string;
  readonly href: string;
  readonly nota: string;
}

export interface ClasificacionPedidoVitrina {
  readonly grupoFiltro: Exclude<FiltroEstadoPedidoVitrina, 'todos'> | 'cancelados';
  readonly etiquetaEstado:
    | 'Pendiente'
    | 'En curso'
    | 'Agendado'
    | 'Completado'
    | 'Cobrado'
    | 'Cancelado';
  readonly tonoEstado: TonoEstadoPedidoVitrina;
  readonly esSolicitudServicio: boolean;
  readonly etiquetaTipo: 'Solicitud de servicio' | 'Pedido de tienda';
  readonly badgeConversion: BadgeConversionPedidoVitrina | null;
}

export function clasificarPedidoVitrina(
  pedido: Pick<PublicOrder, 'orderType' | 'items' | 'status'>,
  puente?: PuentePedido | null,
  cita?: VinculoCitaPedido | null
): ClasificacionPedidoVitrina {
  const esSolicitudServicio =
    pedido.orderType === 'service_inquiry' || pedidoTieneServicios(pedido);
  const etiquetaTipo =
    pedido.orderType === 'service_inquiry' ? 'Solicitud de servicio' : 'Pedido de tienda';

  if (pedido.status === 'cancelled') {
    return {
      grupoFiltro: 'cancelados',
      etiquetaEstado: 'Cancelado',
      tonoEstado: 'carmesi',
      esSolicitudServicio,
      etiquetaTipo,
      badgeConversion: null,
    };
  }

  if (puente?.estado === 'cobrado_en_atencion') {
    return {
      grupoFiltro: 'completados',
      etiquetaEstado: 'Cobrado',
      tonoEstado: 'menta',
      esSolicitudServicio,
      etiquetaTipo,
      badgeConversion: {
        etiqueta: 'Cobrado en atención',
        href: '/reportes?pestana=servicios',
        nota: 'Cobro vinculado en Atención. Sin doble conteo.',
      },
    };
  }

  if (puente?.estado === 'agendado') {
    const fechaCita = textoFechaCitaPedido(cita?.startsAt);
    return {
      grupoFiltro: 'en_curso',
      etiquetaEstado: 'Agendado',
      tonoEstado: 'menta',
      esSolicitudServicio,
      etiquetaTipo,
      badgeConversion: {
        etiqueta: 'Agendado · ver cita ↗',
        href: '/agenda',
        nota: fechaCita
          ? `Este servicio ya tiene una cita vinculada (${fechaCita}).`
          : 'Este servicio ya tiene una cita vinculada.',
      },
    };
  }

  if (puente?.estado === 'cita_atendida') {
    return {
      grupoFiltro: 'completados',
      etiquetaEstado: 'Completado',
      tonoEstado: 'menta',
      esSolicitudServicio,
      etiquetaTipo,
      badgeConversion: {
        etiqueta: 'Agendado · ver cita ↗',
        href: '/agenda',
        nota: 'La cita vinculada ya se completó.',
      },
    };
  }

  if (puente?.estado === 'en_atencion') {
    return {
      grupoFiltro: 'en_curso',
      etiquetaEstado: 'En curso',
      tonoEstado: 'cielo',
      esSolicitudServicio,
      etiquetaTipo,
      badgeConversion: {
        etiqueta: 'En atención · por cobrar ↗',
        href: '/?tab=cierre',
        nota: 'Atención abierta en Por cobrar. Sin doble conteo.',
      },
    };
  }

  if (pedido.status === 'completed') {
    return {
      grupoFiltro: 'completados',
      etiquetaEstado: 'Completado',
      tonoEstado: 'menta',
      esSolicitudServicio,
      etiquetaTipo,
      badgeConversion: null,
    };
  }

  if (pedido.status === 'confirmed') {
    return {
      grupoFiltro: 'en_curso',
      etiquetaEstado: 'En curso',
      tonoEstado: 'cielo',
      esSolicitudServicio,
      etiquetaTipo,
      badgeConversion: null,
    };
  }

  return {
    grupoFiltro: 'pendientes',
    etiquetaEstado: 'Pendiente',
    tonoEstado: 'mantequilla',
    esSolicitudServicio,
    etiquetaTipo,
    badgeConversion: null,
  };
}

export function construirChipsEstadoPedidos(
  pedidos: readonly PublicOrder[],
  puentes: ReadonlyMap<string, { puente: PuentePedido; cita: VinculoCitaPedido | null }>
): OpcionFiltro<FiltroEstadoPedidoVitrina>[] {
  let pendientes = 0;
  let enCurso = 0;
  let completados = 0;

  for (const p of pedidos) {
    const info = puentes.get(p.id);
    const clasificacion = clasificarPedidoVitrina(p, info?.puente ?? null, info?.cita ?? null);
    if (clasificacion.grupoFiltro === 'pendientes') pendientes += 1;
    else if (clasificacion.grupoFiltro === 'en_curso') enCurso += 1;
    else if (clasificacion.grupoFiltro === 'completados') completados += 1;
  }

  return [
    { id: 'todos', etiqueta: 'Todos', conteo: pedidos.length },
    { id: 'pendientes', etiqueta: 'Pendientes', conteo: pendientes },
    { id: 'en_curso', etiqueta: 'En curso', conteo: enCurso },
    { id: 'completados', etiqueta: 'Completados', conteo: completados },
  ];
}

export function filtrarPedidosVitrina(
  pedidos: readonly PublicOrder[],
  puentes: ReadonlyMap<string, { puente: PuentePedido; cita: VinculoCitaPedido | null }>,
  filtros: {
    readonly busqueda: string;
    readonly estado: FiltroEstadoPedidoVitrina;
    readonly tipo: FiltroTipoPedidoVitrina;
  }
): PublicOrder[] {
  const termino = normalizarTextoBusqueda(filtros.busqueda);

  return pedidos.filter((pedido) => {
    const info = puentes.get(pedido.id);
    const clasificacion = clasificarPedidoVitrina(
      pedido,
      info?.puente ?? null,
      info?.cita ?? null
    );

    if (filtros.tipo === 'servicio' && !clasificacion.esSolicitudServicio) return false;
    if (filtros.tipo === 'tienda' && pedido.orderType !== 'product_cart') return false;

    if (filtros.estado !== 'todos' && clasificacion.grupoFiltro !== filtros.estado) {
      return false;
    }

    if (!termino) return true;

    const coincideCabecera =
      normalizarTextoBusqueda(pedido.orderCode).includes(termino) ||
      normalizarTextoBusqueda(pedido.customerName).includes(termino) ||
      normalizarTextoBusqueda(pedido.customerPhone).includes(termino) ||
      (pedido.notes ? normalizarTextoBusqueda(pedido.notes).includes(termino) : false);

    if (coincideCabecera) return true;

    return pedido.items.some(
      (it) =>
        normalizarTextoBusqueda(it.name).includes(termino) ||
        (it.variantLabel ? normalizarTextoBusqueda(it.variantLabel).includes(termino) : false)
    );
  });
}

// ── Pestaña 2 · Catálogo público ───────────────────────────────────────────

export type FiltroEspecialidadCatalogo = 'todas' | VerticalSalon | 'productos';

export const ETIQUETA_CORTA_ESPECIALIDAD: Readonly<Record<VerticalSalon, string>> = {
  hair_studio: 'Cabello',
  nail_bar: 'Uñas',
  barber_studio: ESPECIALIDADES.barber_studio.nombre,
  spa_estetica: 'Spa',
  beauty_lounge: 'Cejas',
};

export interface ItemCatalogoPublicoVitrina {
  readonly key: string;
  readonly id: string;
  readonly tipo: 'servicio' | 'producto';
  readonly nombre: string;
  readonly subtitulo: string | null;
  readonly especialidad: VerticalSalon | 'productos';
  readonly etiquetaChip: string;
  readonly precioCop: number;
  readonly duracionMinutos: number | null;
  readonly visibleEnVitrina: boolean;
  readonly servicio?: ServicioSalon;
  readonly producto?: CatalogProduct;
}

export function construirItemsCatalogoPublico(params: {
  servicios: readonly ServicioSalon[];
  plantillas: readonly PlantillaPrecio[];
  productos: readonly CatalogProduct[];
  contextoEspecialidades?: ContextoEspecialidades | null;
}): ItemCatalogoPublicoVitrina[] {
  const precioPorServicio = new Map<string, number>();
  for (const pl of params.plantillas) {
    if (!pl.vigenteHasta && typeof pl.precioBase === 'number' && pl.precioBase >= 0) {
      precioPorServicio.set(pl.servicioId, Math.round(pl.precioBase));
    }
  }

  const itemsServicios: ItemCatalogoPublicoVitrina[] = params.servicios
    .filter((s) => s.activo !== false)
    .map((srv) => {
      const esp = especialidadDeServicio(srv, params.contextoEspecialidades);
      const subtitulo = nombreCategoriaServicio(esp, srv.categoria);
      return {
        key: `srv:${srv.id}`,
        id: srv.id,
        tipo: 'servicio',
        nombre: srv.nombre,
        subtitulo,
        especialidad: esp,
        etiquetaChip: ETIQUETA_CORTA_ESPECIALIDAD[esp],
        precioCop: precioPorServicio.get(srv.id) ?? 0,
        duracionMinutos:
          typeof srv.duracionMinutos === 'number' && srv.duracionMinutos > 0
            ? Math.round(srv.duracionMinutos)
            : null,
        visibleEnVitrina: esServicioVisibleEnVitrina(srv.perfilExtendido),
        servicio: srv,
      };
    });

  const itemsProductos: ItemCatalogoPublicoVitrina[] = params.productos.map((prod) => ({
    key: `prod:${prod.id}`,
    id: prod.id,
    tipo: 'producto',
    nombre: prod.name,
    subtitulo: prod.inStock ? prod.category : `${prod.category} · Agotado`,
    especialidad: 'productos',
    etiquetaChip: 'Productos',
    precioCop: prod.priceCop,
    duracionMinutos: null,
    visibleEnVitrina: prod.active,
    producto: prod,
  }));

  return [...itemsServicios, ...itemsProductos];
}

export function construirFiltrosEspecialidadCatalogo(
  items: readonly ItemCatalogoPublicoVitrina[],
  contextoEspecialidades?: ContextoEspecialidades | null
): OpcionFiltro<FiltroEspecialidadCatalogo>[] {
  const activas = new Set<VerticalSalon>(especialidadesActivas(contextoEspecialidades));
  const conteoPorEspecialidad = new Map<VerticalSalon, number>();
  let conteoProductos = 0;

  for (const item of items) {
    if (item.especialidad === 'productos') {
      conteoProductos += 1;
    } else {
      activas.add(item.especialidad);
      conteoPorEspecialidad.set(
        item.especialidad,
        (conteoPorEspecialidad.get(item.especialidad) ?? 0) + 1
      );
    }
  }

  const filtros: OpcionFiltro<FiltroEspecialidadCatalogo>[] = [
    { id: 'todas', etiqueta: 'Todas', conteo: items.length },
  ];

  for (const vertical of VERTICALES) {
    if (!activas.has(vertical)) continue;
    filtros.push({
      id: vertical,
      etiqueta: ETIQUETA_CORTA_ESPECIALIDAD[vertical],
      conteo: conteoPorEspecialidad.get(vertical) ?? 0,
    });
  }

  filtros.push({
    id: 'productos',
    etiqueta: 'Productos',
    conteo: conteoProductos,
  });

  return filtros;
}

export function filtrarItemsCatalogoPublico(
  items: readonly ItemCatalogoPublicoVitrina[],
  filtros: {
    readonly busqueda: string;
    readonly especialidad: FiltroEspecialidadCatalogo;
  }
): ItemCatalogoPublicoVitrina[] {
  const termino = normalizarTextoBusqueda(filtros.busqueda);

  return items.filter((item) => {
    if (filtros.especialidad !== 'todas' && item.especialidad !== filtros.especialidad) {
      return false;
    }
    if (!termino) return true;
    return (
      normalizarTextoBusqueda(item.nombre).includes(termino) ||
      (item.subtitulo ? normalizarTextoBusqueda(item.subtitulo).includes(termino) : false) ||
      normalizarTextoBusqueda(item.etiquetaChip).includes(termino)
    );
  });
}
