// ══════════════════════════════════════════════════════════════════════════
// Acceso a datos del importador de servicios e insumos (#02 fase 2), solo
// para el servidor.
//
// Recibe el cliente Supabase de la sesión del usuario (`requireOrgAccess`):
// la RLS de `servicios_salon`, `plantillas_precio` y `productos_salon` sigue
// aplicando (solo owner/manager escriben). Nunca usa `service_role`.
// ══════════════════════════════════════════════════════════════════════════

import type { SupabaseClient } from '@supabase/supabase-js';
import { especialidadDeServicio, type ContextoEspecialidades } from '@/lib/especialidades';
import { esVerticalSalon, normalizarVerticalSalon } from '@/lib/flags/verticales';
import type {
  FilaNuevoInsumoImportado,
  InsumoExistenteImportacion,
  ServicioExistenteImportacion,
  ServicioImportadoPreparado,
} from './importarCsv';

// Supabase entrega como máximo 1.000 filas por consulta.
const TAMANO_PAGINA = 1000;
const MAX_PAGINAS = 20;
/** Plantillas publicadas en paralelo: rápido sin saturar la base. */
const PUBLICACIONES_SIMULTANEAS = 5;

function esColumnaInexistente(error: { code?: string } | null): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204';
}

function esNombreRepetido(error: { code?: string } | null): boolean {
  return error?.code === '23505';
}

/** Filas del estudio, también las antiguas sin `organization_id` (patrón COALESCE). */
function filtroOrganizacion(organizationId: string): string {
  return `organization_id.eq.${organizationId},and(organization_id.is.null,user_id.eq.${organizationId})`;
}

/** Especialidad principal y activas del estudio (sin la columna del Paso 4, solo la principal). */
export async function leerContextoEspecialidadesOrganizacion(
  supabase: SupabaseClient,
  organizationId: string
): Promise<ContextoEspecialidades> {
  let { data, error } = await supabase
    .from('organizations')
    .select('vertical, verticales_activas')
    .eq('id', organizationId)
    .maybeSingle();
  if (error && esColumnaInexistente(error)) {
    ({ data, error } = await supabase
      .from('organizations')
      .select('vertical')
      .eq('id', organizationId)
      .maybeSingle());
  }
  if (error) throw error;
  const fila = (data ?? {}) as { vertical?: unknown; verticales_activas?: unknown };
  return {
    vertical: normalizarVerticalSalon(typeof fila.vertical === 'string' ? fila.vertical : null),
    verticalesActivas: Array.isArray(fila.verticales_activas)
      ? fila.verticales_activas.filter(esVerticalSalon)
      : null,
  };
}

/** Servicios del estudio con su especialidad, para detectar duplicados. */
export async function leerServiciosExistentesOrganizacion(
  supabase: SupabaseClient,
  organizationId: string,
  contexto: ContextoEspecialidades
): Promise<{ existentes: ServicioExistenteImportacion[]; ordenMaximo: number }> {
  const existentes: ServicioExistenteImportacion[] = [];
  let ordenMaximo = 0;
  let columnas = 'nombre, especialidad, activo, orden, perfil_extendido';

  for (let pagina = 0; pagina < MAX_PAGINAS; pagina += 1) {
    const desde = pagina * TAMANO_PAGINA;
    const consultar = (lista: string) =>
      supabase
        .from('servicios_salon')
        .select(lista)
        .or(filtroOrganizacion(organizationId))
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(desde, desde + TAMANO_PAGINA - 1);

    let { data, error } = await consultar(columnas);
    if (error && esColumnaInexistente(error)) {
      columnas = 'nombre, activo, orden, perfil_extendido';
      ({ data, error } = await consultar(columnas));
    }
    if (error) throw error;

    const filas = (data ?? []) as unknown as Array<Record<string, unknown>>;
    for (const fila of filas) {
      const perfil =
        fila.perfil_extendido && typeof fila.perfil_extendido === 'object'
          ? (fila.perfil_extendido as Record<string, unknown>)
          : null;
      existentes.push({
        nombre: String(fila.nombre ?? ''),
        especialidad: especialidadDeServicio(
          {
            especialidad: esVerticalSalon(fila.especialidad) ? fila.especialidad : null,
            perfilExtendido: perfil,
          },
          contexto
        ),
        activo: fila.activo !== false,
      });
      const orden = Number(fila.orden ?? 0);
      if (Number.isFinite(orden) && orden > ordenMaximo) ordenMaximo = orden;
    }
    if (filas.length < TAMANO_PAGINA) break;
  }
  return { existentes, ordenMaximo };
}

/** Insumos del estudio (activos y archivados) con su marca, para detectar duplicados. */
export async function leerInsumosExistentesOrganizacion(
  supabase: SupabaseClient,
  organizationId: string
): Promise<InsumoExistenteImportacion[]> {
  const existentes: InsumoExistenteImportacion[] = [];
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina += 1) {
    const desde = pagina * TAMANO_PAGINA;
    const { data, error } = await supabase
      .from('productos_salon')
      .select('nombre, marca, activo')
      .or(filtroOrganizacion(organizationId))
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(desde, desde + TAMANO_PAGINA - 1);
    if (error) throw error;
    const filas = (data ?? []) as Array<{ nombre?: unknown; marca?: unknown; activo?: unknown }>;
    for (const fila of filas) {
      existentes.push({
        nombre: String(fila.nombre ?? ''),
        marca: typeof fila.marca === 'string' ? fila.marca : null,
        activo: fila.activo !== false,
      });
    }
    if (filas.length < TAMANO_PAGINA) break;
  }
  return existentes;
}

/** Sin la columna `especialidad` (Paso 4 sin aplicar), la especialidad viaja en el perfil. */
function sinColumnaEspecialidad(fila: ServicioImportadoPreparado['servicio']): Record<string, unknown> {
  const { especialidad, ...resto } = fila;
  return { ...resto, perfil_extendido: { ...resto.perfil_extendido, especialidad } };
}

async function insertarServicios(
  supabase: SupabaseClient,
  filas: readonly Record<string, unknown>[]
): Promise<{ data: Array<{ id: string; nombre: string }> | null; error: { code?: string } | null }> {
  const { data, error } = await supabase.from('servicios_salon').insert([...filas]).select('id, nombre');
  return { data: (data as Array<{ id: string; nombre: string }> | null) ?? null, error };
}

export interface ResultadoInsercionServicios {
  insertados: number;
  /**
   * Rechazados por el índice único de la base (`uq_servicios_salon_nombre`):
   * otro servicio activo con el mismo nombre se creó entre la revisión y la
   * importación.
   */
  omitidosPorNombre: number;
  /** Servicios creados cuya tarifa no se pudo publicar: quedan para tarifar a mano. */
  sinTarifa: number;
}

/**
 * Inserta los servicios en una sola sentencia y publica su primera tarifa.
 * Si la base rechaza un nombre repetido, reintenta fila por fila para
 * importar los demás (nunca modifica un servicio existente).
 */
export async function insertarServiciosImportados(
  supabase: SupabaseClient,
  preparados: readonly ServicioImportadoPreparado[]
): Promise<ResultadoInsercionServicios> {
  if (preparados.length === 0) return { insertados: 0, omitidosPorNombre: 0, sinTarifa: 0 };

  let usarColumnaEspecialidad = true;
  const fila = (p: ServicioImportadoPreparado): Record<string, unknown> =>
    usarColumnaEspecialidad ? p.servicio : sinColumnaEspecialidad(p.servicio);

  let { data, error } = await insertarServicios(supabase, preparados.map(fila));
  if (error && esColumnaInexistente(error)) {
    usarColumnaEspecialidad = false;
    ({ data, error } = await insertarServicios(supabase, preparados.map(fila)));
  }

  const creados: Array<{ id: string; preparado: ServicioImportadoPreparado }> = [];
  let omitidosPorNombre = 0;

  if (!error && data) {
    const porNombre = new Map(data.map((d) => [d.nombre.trim().toLowerCase(), d.id]));
    for (const preparado of preparados) {
      const id = porNombre.get(preparado.servicio.nombre.trim().toLowerCase());
      if (id) creados.push({ id, preparado });
    }
  } else if (error && esNombreRepetido(error)) {
    for (const preparado of preparados) {
      const individual = await insertarServicios(supabase, [fila(preparado)]);
      if (individual.error) {
        if (esNombreRepetido(individual.error)) {
          omitidosPorNombre += 1;
          continue;
        }
        throw individual.error;
      }
      const id = individual.data?.[0]?.id;
      if (id) creados.push({ id, preparado });
    }
  } else if (error) {
    throw error;
  }

  let sinTarifa = 0;
  for (let i = 0; i < creados.length; i += PUBLICACIONES_SIMULTANEAS) {
    const tanda = creados.slice(i, i + PUBLICACIONES_SIMULTANEAS);
    const resultados = await Promise.all(
      tanda.map(({ id, preparado }) =>
        supabase.rpc('publicar_plantilla_precio', {
          p_servicio_id: id,
          p_precio_base: preparado.plantilla.precioBase,
          p_ajustes: {},
          p_consumo: preparado.plantilla.consumo,
          p_redondeo: 1000,
          p_vigencia_dias: 15,
        })
      )
    );
    for (const resultado of resultados) {
      if (resultado.error) {
        sinTarifa += 1;
        console.error('[catalogo.importar.servicios.tarifa]', resultado.error);
      }
    }
  }

  return { insertados: creados.length, omitidosPorNombre, sinTarifa };
}

/** Inserta los insumos nuevos en una sola sentencia: entran todos o ninguno. */
export async function insertarInsumosImportados(
  supabase: SupabaseClient,
  filas: readonly FilaNuevoInsumoImportado[]
): Promise<number> {
  if (filas.length === 0) return 0;
  const { data, error } = await supabase.from('productos_salon').insert([...filas]).select('id');
  if (error) throw error;
  return Array.isArray(data) ? data.length : filas.length;
}
