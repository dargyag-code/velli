// ══════════════════════════════════════════════════════════════════════════
// Menú desde el catálogo maestro · alta de servicios con su especialidad (#24).
//
// Lo usan el onboarding, «Importar desde catálogo» en Servicios y tarifas y el
// modal guiado al activar una especialidad: cada servicio nace con la
// especialidad de su procedimiento y su plantilla de precio, sin tocar los
// servicios ni las tarifas que el estudio ya tiene.
// ══════════════════════════════════════════════════════════════════════════

import {
  mapearCategoriaCatalogoADb,
  type ItemCatalogoSeleccionado,
} from '@/components/catalogos/SelectorCatalogoColombia';
import {
  CATALOGO_MAESTRO_COLOMBIA,
  normalizarTextoBusqueda,
  obtenerPackPopularPorVertical,
} from '@/lib/catalogos/catalogoMaestroColombia';
import {
  calcularPrecioContextualColombia,
  type CodigoCiudadColombia,
  type SegmentoMercadoColombia,
} from '@/lib/catalogos/referenciasMercadoColombia';
import {
  FACTORES_CONSUMO_DEFECTO,
  crearServicioSalon,
  obtenerPlantillaVigente,
  publicarPlantillaPrecio,
  type PlantillaPrecio,
  type ServicioSalon,
} from '@/lib/cotizador';
import { esVerticalSalon, type VerticalSalon } from '@/lib/flags/verticales';
import { AJUSTES_VELVET_STUDIO_DEFECTO, obtenerSemillaServicio } from '@/lib/semilla-financiera';

const ESPECIALIDAD_POR_PROCEDIMIENTO: ReadonlyMap<string, VerticalSalon> = new Map(
  CATALOGO_MAESTRO_COLOMBIA.map((proc) => [proc.id, proc.vertical])
);

/**
 * Especialidad de un ítem elegido en el catálogo: la del procedimiento (los
 * 11 de cejas y pestañas con id `nail-*` son de beauty_lounge) o, si es un
 * servicio escrito a mano, la que se estaba explorando.
 */
export function especialidadItemCatalogo(
  item: Pick<ItemCatalogoSeleccionado, 'id' | 'especialidad' | 'esPersonalizado'>,
  porDefecto: VerticalSalon
): VerticalSalon {
  if (esVerticalSalon(item.especialidad)) return item.especialidad;
  if (!item.esPersonalizado) {
    const delCatalogo = ESPECIALIDAD_POR_PROCEDIMIENTO.get(item.id);
    if (delCatalogo) return delCatalogo;
  }
  return porDefecto;
}

/** Proporción de oxidante por gramo: decoloración 1:1,5 · color 1:1 · ml y resto 0. */
export function proporcionOxidanteCatalogo(
  item: Pick<ItemCatalogoSeleccionado, 'unidadBase' | 'categoriaDb'>
): number {
  if (item.unidadBase === 'ml') return 0;
  if (item.categoriaDb === 'decoloracion') return 1.5;
  if (item.categoriaDb === 'color') return 1.0;
  return 0;
}

/** Pack popular de una especialidad, con precios de la ciudad y sin repetir el menú actual. */
export function construirPackRecomendado(params: {
  especialidad: VerticalSalon;
  cityCode: CodigoCiudadColombia;
  segmento: SegmentoMercadoColombia;
  nombresExistentes?: readonly string[];
}): ItemCatalogoSeleccionado[] {
  const existentes = new Set((params.nombresExistentes ?? []).map(normalizarTextoBusqueda));
  return obtenerPackPopularPorVertical(params.especialidad)
    .filter((proc) => proc.veli_guardrail_action !== 'restrict_require_reps_health_license')
    .filter((proc) => !existentes.has(normalizarTextoBusqueda(proc.nombre)))
    .map((proc) => {
      const ref = calcularPrecioContextualColombia({
        procedimiento: proc,
        cityCode: params.cityCode,
        segmento: params.segmento,
      });
      return {
        id: proc.id,
        nombre: proc.nombre,
        especialidad: proc.vertical,
        categoriaDb: mapearCategoriaCatalogoADb(proc),
        categoriaVitrina: proc.categoria,
        precioBaseCop: ref.precioSugeridoCop,
        duracionMin: proc.duracion_min,
        usaSinBascula: proc.usa_sin_bascula,
        gramosBase: proc.gramos_base_sugeridos,
        unidadBase: proc.unidad_base,
        esPrecioDesde: proc.es_precio_desde,
        cicloRetornoDias: proc.ciclo_retorno_dias,
        costTrackingMode: proc.cost_tracking_mode,
      };
    });
}

/** Crea el servicio de un ítem del catálogo con su especialidad (#24). */
export async function crearServicioCatalogo(
  item: ItemCatalogoSeleccionado,
  params: { orden: number; especialidad: VerticalSalon }
): Promise<ServicioSalon> {
  const esSinBascula = item.costTrackingMode === 'sin_bascula_mezcla';
  return crearServicioSalon({
    nombre: item.nombre,
    categoria: item.categoriaDb,
    especialidad: params.especialidad,
    usaFormulaColor: esSinBascula,
    duracionMinutos: item.duracionMin,
    orden: params.orden,
    activo: true,
    perfilExtendido: {
      marketProcedureId: item.esPersonalizado ? null : item.id,
      costTrackingMode: item.costTrackingMode,
      unidadBase: item.unidadBase,
      esPrecioDesde: item.esPrecioDesde,
      cicloRetornoDias: item.cicloRetornoDias,
      categoriaVitrina: item.categoriaVitrina ?? null,
    },
  });
}

/**
 * Publica la primera plantilla de precio de un servicio del catálogo. Los
 * recargos capilares por largo y densidad solo aplican a peluquería.
 */
export async function publicarPlantillaCatalogo(
  servicio: ServicioSalon,
  item: ItemCatalogoSeleccionado,
  especialidad: VerticalSalon
): Promise<void> {
  const precioBase = Math.max(5000, Math.round(item.precioBaseCop));
  if (item.costTrackingMode !== 'sin_bascula_mezcla') {
    await publicarPlantillaPrecio({
      servicioId: servicio.id,
      precioBase,
      ajustes: {},
      consumo: {
        usaFormulaColor: false,
        gramosTinteBase: 0,
        unidadBase: item.unidadBase ?? 'unidad',
        factores: FACTORES_CONSUMO_DEFECTO,
        proporcionOxidante: 0,
        insumosFijos: 0,
      },
      redondeo: 1000,
      vigenciaDias: 15,
    });
    return;
  }

  const semilla = obtenerSemillaServicio(servicio);
  await publicarPlantillaPrecio({
    servicioId: servicio.id,
    precioBase,
    ajustes: especialidad === 'hair_studio' ? AJUSTES_VELVET_STUDIO_DEFECTO : {},
    consumo: {
      usaFormulaColor: true,
      gramosTinteBase: item.gramosBase && item.gramosBase > 0 ? item.gramosBase : semilla.gramosBase,
      unidadBase: item.unidadBase ?? 'g',
      factores: FACTORES_CONSUMO_DEFECTO,
      proporcionOxidante: proporcionOxidanteCatalogo(item),
      insumosFijos: semilla.insumosFijosCop,
    },
    redondeo: 1000,
    vigenciaDias: 15,
  });
}

/**
 * Agrega al menú los ítems que aún no existen (por nombre, sin tildes ni
 * mayúsculas), cada uno con su especialidad y su plantilla de precio.
 */
export async function agregarServiciosCatalogo(
  items: readonly ItemCatalogoSeleccionado[],
  params: {
    ordenInicial: number;
    especialidadPorDefecto: VerticalSalon;
    nombresExistentes?: readonly string[];
  }
): Promise<{ servicios: ServicioSalon[]; plantillas: Record<string, PlantillaPrecio> }> {
  const existentes = new Set((params.nombresExistentes ?? []).map(normalizarTextoBusqueda));
  const servicios: ServicioSalon[] = [];
  const plantillas: Record<string, PlantillaPrecio> = {};
  let orden = params.ordenInicial;

  for (const item of items) {
    const clave = normalizarTextoBusqueda(item.nombre);
    if (existentes.has(clave)) continue;
    existentes.add(clave);
    const especialidad = especialidadItemCatalogo(item, params.especialidadPorDefecto);
    const creado = await crearServicioCatalogo(item, { orden, especialidad });
    orden += 1;
    await publicarPlantillaCatalogo(creado, item, especialidad);
    const vigente = await obtenerPlantillaVigente(creado.id);
    if (vigente) plantillas[creado.id] = vigente;
    servicios.push(creado);
  }

  return { servicios, plantillas };
}
