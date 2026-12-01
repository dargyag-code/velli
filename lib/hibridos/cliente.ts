// ══════════════════════════════════════════════════════════════════════════
// Activar una especialidad o cambiar de giro (#24 + #12) · operaciones del
// navegador con la sesión del estudio (RLS: solo `owner`/`manager` escriben
// servicios e insumos). Archivar es `activo = false`: nada se borra y el
// historial de cobros, precios y compras queda intacto.
// ══════════════════════════════════════════════════════════════════════════

import type { SupabaseClient } from '@supabase/supabase-js';
import type { ItemCatalogoSeleccionado } from '@/components/catalogos/SelectorCatalogoColombia';
import {
  listarProductosSalon,
  listarServiciosSalon,
  type PlantillaPrecio,
  type ServicioSalon,
} from '@/lib/cotizador';
import {
  activarEspecialidad,
  cambiarDeGiro,
  type ContextoEspecialidades,
  type EspecialidadesGuardadas,
} from '@/lib/especialidades';
import type { VerticalSalon } from '@/lib/flags/verticales';
import { actualizarContextoOrganizacionCliente } from '@/lib/organizations';
import { createClient } from '@/lib/supabase/client';
import {
  insumosSemillaDeOtrasEspecialidades,
  nombresActivosTrasCambio,
  planificarCambioDeGiro,
  serviciosDeOtrasEspecialidades,
  type PlanCambioGiro,
} from './cambioGiro';
import { agregarServiciosCatalogo } from './menuCatalogo';

function cliente(): SupabaseClient {
  return createClient() as unknown as SupabaseClient;
}

/**
 * Servicios con cotizaciones cobradas o enviadas por cobrar: no se archivan
 * para no tocar su historial ni los cobros pendientes.
 */
async function leerServiciosConCobros(
  supabase: SupabaseClient,
  ids: readonly string[]
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await supabase
    .from('cotizaciones')
    .select('servicio_id')
    .in('estado', ['cobrada', 'enviada'])
    .in('servicio_id', [...ids]);
  if (error) throw error;
  return new Set(
    (data ?? [])
      .map((fila) => (fila as { servicio_id?: string | null }).servicio_id)
      .filter((id): id is string => typeof id === 'string')
  );
}

/**
 * Insumos que alguna cotización usó en su detalle de costo. Si no se puede
 * leer, el insumo cuenta como usado: ante la duda no se archiva.
 */
async function leerInsumosUsados(
  supabase: SupabaseClient,
  ids: readonly string[]
): Promise<Set<string>> {
  const usados = new Set<string>();
  await Promise.all(
    ids.map(async (id) => {
      const { count, error } = await supabase
        .from('cotizaciones')
        .select('id', { count: 'exact', head: true })
        .contains('costo_detalle', { items: [{ productoId: id }] });
      if (error || (count ?? 0) > 0) usados.add(id);
    })
  );
  return usados;
}

export interface DatosCambioGiro {
  plan: PlanCambioGiro;
  /** Todos los servicios del estudio (activos e inactivos). */
  servicios: ServicioSalon[];
}

/** Lee lo necesario para mostrar qué se archiva antes de cambiar de giro. */
export async function cargarPlanCambioDeGiro(params: {
  nueva: VerticalSalon;
  contexto: ContextoEspecialidades;
  supabase?: SupabaseClient;
}): Promise<DatosCambioGiro> {
  const supabase = params.supabase ?? cliente();
  const [servicios, insumos] = await Promise.all([
    listarServiciosSalon({ soloActivos: false, client: supabase }),
    listarProductosSalon({ soloActivos: false, client: supabase }),
  ]);
  const candidatos = serviciosDeOtrasEspecialidades(servicios, params.nueva, params.contexto);
  const semillas = insumosSemillaDeOtrasEspecialidades(insumos, params.nueva);
  const [serviciosConCobros, insumosUsados] = await Promise.all([
    leerServiciosConCobros(
      supabase,
      candidatos.map((s) => s.id)
    ),
    leerInsumosUsados(
      supabase,
      semillas.map((p) => p.id)
    ),
  ]);
  return {
    servicios,
    plan: planificarCambioDeGiro({
      nueva: params.nueva,
      contexto: params.contexto,
      servicios,
      serviciosConCobros,
      insumos,
      insumosUsados,
    }),
  };
}

export interface ResultadoEspecialidad {
  especialidades: EspecialidadesGuardadas;
  serviciosAgregados: ServicioSalon[];
  plantillas: Record<string, PlantillaPrecio>;
  serviciosArchivados: number;
  insumosArchivados: number;
}

async function guardarEspecialidades(
  supabase: SupabaseClient,
  organizationId: string,
  objetivo: EspecialidadesGuardadas
): Promise<EspecialidadesGuardadas> {
  const guardado = await actualizarContextoOrganizacionCliente(supabase, {
    organizationId,
    vertical: objetivo.vertical,
    verticalesActivas: objetivo.verticalesActivas,
  });
  // Si la base no guardó la lista (migración pendiente), se avisa en vez de
  // fingir que la especialidad quedó activa.
  const faltante = objetivo.verticalesActivas.find(
    (v) => !guardado.verticalesActivas.includes(v)
  );
  if (faltante) {
    throw new Error('ESPECIALIDADES_NO_GUARDADAS: no se pudieron guardar las especialidades');
  }
  return { vertical: guardado.vertical, verticalesActivas: guardado.verticalesActivas };
}

async function archivar(
  supabase: SupabaseClient,
  tabla: 'servicios_salon' | 'productos_salon',
  ids: readonly string[]
): Promise<number> {
  if (ids.length === 0) return 0;
  const { data, error } = await supabase
    .from(tabla)
    .update({ activo: false })
    .in('id', [...ids])
    .eq('activo', true)
    .select('id');
  if (error) throw error;
  return Array.isArray(data) ? data.length : 0;
}

/** Opción 3: solo suma la especialidad. */
export async function soloActivarEspecialidad(params: {
  organizationId: string;
  contexto: ContextoEspecialidades;
  nueva: VerticalSalon;
  supabase?: SupabaseClient;
}): Promise<ResultadoEspecialidad> {
  const supabase = params.supabase ?? cliente();
  const especialidades = await guardarEspecialidades(
    supabase,
    params.organizationId,
    activarEspecialidad(params.contexto, params.nueva)
  );
  return {
    especialidades,
    serviciosAgregados: [],
    plantillas: {},
    serviciosArchivados: 0,
    insumosArchivados: 0,
  };
}

/** Opción 1: suma la especialidad y agrega su menú recomendado sin tocar el actual. */
export async function activarConServiciosRecomendados(params: {
  organizationId: string;
  contexto: ContextoEspecialidades;
  nueva: VerticalSalon;
  items: readonly ItemCatalogoSeleccionado[];
  servicios: readonly ServicioSalon[];
  supabase?: SupabaseClient;
}): Promise<ResultadoEspecialidad> {
  const supabase = params.supabase ?? cliente();
  const especialidades = await guardarEspecialidades(
    supabase,
    params.organizationId,
    activarEspecialidad(params.contexto, params.nueva)
  );
  const { servicios, plantillas } = await agregarServiciosCatalogo(params.items, {
    ordenInicial: params.servicios.length,
    especialidadPorDefecto: params.nueva,
    nombresExistentes: params.servicios.filter((s) => s.activo).map((s) => s.nombre),
  });
  return {
    especialidades,
    serviciosAgregados: servicios,
    plantillas,
    serviciosArchivados: 0,
    insumosArchivados: 0,
  };
}

/**
 * Opción 2: la nueva especialidad queda como única; se archivan los servicios
 * previos sin cobros y los insumos semilla sin uso (#12) antes de cargar el
 * menú del nuevo giro.
 */
export async function ejecutarCambioDeGiro(params: {
  organizationId: string;
  datos: DatosCambioGiro;
  items: readonly ItemCatalogoSeleccionado[];
  supabase?: SupabaseClient;
}): Promise<ResultadoEspecialidad> {
  const supabase = params.supabase ?? cliente();
  const { plan, servicios } = params.datos;
  const especialidades = await guardarEspecialidades(
    supabase,
    params.organizationId,
    cambiarDeGiro(plan.nueva)
  );
  const serviciosArchivados = await archivar(
    supabase,
    'servicios_salon',
    plan.serviciosArchivar.map((s) => s.id)
  );
  const insumosArchivados = await archivar(
    supabase,
    'productos_salon',
    plan.insumosArchivar.map((p) => p.id)
  );
  const agregados = await agregarServiciosCatalogo(params.items, {
    ordenInicial: servicios.length,
    especialidadPorDefecto: plan.nueva,
    nombresExistentes: nombresActivosTrasCambio(servicios, plan),
  });
  return {
    especialidades,
    serviciosAgregados: agregados.servicios,
    plantillas: agregados.plantillas,
    serviciosArchivados,
    insumosArchivados,
  };
}
