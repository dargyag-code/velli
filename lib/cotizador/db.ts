// ══════════════════════════════════════════════════════════════════════════
// Capa de acceso a datos del cotizador (docs/velli-bi/02-diseno-cotizador.md §1 y §4).
// Espeja el esquema de `supabase/borradores/velli-bi-cotizador.sql`.
//
// Si las tablas aún no existen en el entorno (código 42P01 / PGRST205), las
// lecturas devuelven arreglos vacíos o `null` sin tumbar la interfaz.
// ══════════════════════════════════════════════════════════════════════════

import { createClient as createSupabaseAnonClient, type SupabaseClient } from '@supabase/supabase-js';
import { createClient as createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { AjustesPlantilla } from './precio';
import type { VariablesCotizacion } from './variables';
import type { CostoDetalleInmutable } from './costo';
import type { BaseComision, ComisionDetalleInmutable, ReglaComision, TipoComision } from './comision';
import { projectQuoteForRole } from '@/lib/organizations/rbac';
import {
  CATALOGO_QUIMICO_SEMILLA,
  esModoSinBasculaServicio,
  obtenerSemillaServicio,
} from '@/lib/semilla-financiera';
import { REGLA_COMISION_SALUDABLE_DEFECTO } from '@/lib/comision';
import {
  calcularCostoProducto,
  calcularPrecioUnitarioProducto,
  type ConsumoPlantillaInput,
  type ProductoSalonCostoInput,
} from './costo';
import { calcularComisionYMargen } from './comision';
import { esVerticalSalon, type VerticalSalon } from '@/lib/flags/verticales';
import { tieneEspecialidad, type ContextoEspecialidades } from '@/lib/especialidades';
import { fechaISODesdeValor } from '@/lib/utils';

// ── Tipos de dominio (camelCase) ───────────────────────────────────────────

export type CategoriaServicioDB =
  | 'color'
  | 'decoloracion'
  | 'tratamiento'
  | 'corte'
  | 'alisado'
  | 'rizos'
  | 'peinado'
  | 'cuero_cabelludo'
  | 'extensiones'
  | 'otro';

export type TipoProductoSalon =
  | 'tinte'
  | 'oxidante'
  | 'decolorante'
  | 'matizador'
  | 'tratamiento'
  | 'otro';

export type EstadoCotizacion = 'borrador' | 'enviada' | 'cobrada' | 'anulada';

export interface EstilistaSalon {
  id: string;
  userId: string;
  organizationId?: string;
  memberId?: string | null;
  telefono?: string | null;
  nombre: string;
  activo: boolean;
  perfilExtendido: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ServicioSalon {
  id: string;
  userId: string;
  nombre: string;
  categoria: CategoriaServicioDB;
  /**
   * Especialidad del servicio (`servicios_salon.especialidad` · #24). Sin
   * valor, rige la principal del estudio (`especialidadDeServicio`).
   */
  especialidad?: VerticalSalon | null;
  usaFormulaColor: boolean;
  duracionMinutos?: number;
  activo: boolean;
  orden: number;
  perfilExtendido: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface PlantillaPrecio {
  id: string;
  userId: string;
  servicioId: string;
  version: number;
  vigenteDesde: string;
  vigenteHasta?: string;
  precioBase: number;
  ajustes: AjustesPlantilla;
  consumo: Record<string, unknown>;
  redondeo: number;
  vigenciaDias: number;
  perfilExtendido: Record<string, unknown>;
  createdAt: string;
}

export interface ProductoSalon {
  id: string;
  userId: string;
  marcaId?: string;
  marca?: string;
  nombre: string;
  tipo: TipoProductoSalon;
  presentacionCantidad: number;
  unidad: 'g' | 'ml' | 'unidad';
  precioCompra: number;
  precioActualizadoAt: string;
  activo: boolean;
  perfilExtendido: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ComisionSalon extends ReglaComision {
  id: string;
  userId: string;
  organizationId?: string;
  activa?: boolean;
  vigenteDesde: string;
  createdAt: string;
}

export type TipoAjusteCotizacion =
  | 'correccion_cobro'
  | 'descuento_posterior'
  | 'cargo_adicional'
  | 'reverso_parcial'
  | 'ajuste_comision';

export interface CotizacionAjuste {
  id: string;
  organizationId: string;
  cotizacionId: string;
  tipoAjuste: TipoAjusteCotizacion;
  montoDeltaCop: number;
  comisionDeltaCop: number;
  motivo: string;
  createdBy?: string | null;
  createdAt: string;
}

export interface MovimientoCompraInsumo {
  id: string;
  organizationId: string;
  productoId: string;
  precioCompraAnterior: number;
  precioCompraNuevo: number;
  presentacionCantidad: number;
  unidad: 'g' | 'ml' | 'unidad';
  createdBy?: string | null;
  createdAt: string;
}

export type EstadoLiquidacionNomina = 'pendiente' | 'pagada' | 'anulada';

export interface LiquidacionNomina {
  id: string;
  organizationId: string;
  estilistaId: string;
  periodoInicio: string;
  periodoFin: string;
  cotizacionesIds: string[];
  totalServiciosCop: number;
  totalComisionCop: number;
  estado: EstadoLiquidacionNomina;
  pagadoEn?: string | null;
  pagadoPor?: string | null;
  notas?: string | null;
  createdAt: string;
}

export interface Cotizacion {
  id: string;
  userId: string;
  clientaId?: string;
  consultaId?: string;
  estilistaId?: string;
  servicioId?: string;
  plantillaId?: string;
  servicioColorId?: string;
  servicioNombre: string;
  estilistaNombre?: string;
  plantillaVersion?: number;
  variables: VariablesCotizacion;
  precioCalculado: number;
  precioCotizado: number;
  ajusteManualMotivo?: string;
  moneda: 'COP';
  vigenciaHasta: string;
  estado: EstadoCotizacion;
  enviadaAt?: string;
  precioCobrado?: number;
  cobradoAt?: string;
  diferenciaCobro?: number;
  formula?: Record<string, unknown>;
  costoProductoEstimado?: number;
  costoDetalle?: CostoDetalleInmutable;
  comisionEstimada?: number;
  comisionDetalle?: ComisionDetalleInmutable;
  conMarcaVelli: boolean;
  tokenPublico: string;
  perfilExtendido: Record<string, unknown>;
  /** Minutos reales de la atención, si se midieron (#26). */
  duracionRealMin?: number;
  createdAt: string;
  updatedAt: string;
}

/** Lo único que devuelve la RPC `cotizacion_publica(p_token)` hacia afuera (§4). */
export interface CotizacionPublica {
  salon: string;
  colorSalon?: string;
  servicio: string;
  precio: number;
  moneda: string;
  vigenciaHasta: string;
  vigente: boolean;
  conMarcaVelli: boolean;
}

// ── Validación de UUID y helpers ───────────────────────────────────────────

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valida que un string tenga formato UUID antes de consultar la base de datos. */
export function esUuidValido(valor: string | null | undefined): valor is string {
  if (typeof valor !== 'string') return false;
  return UUID_REGEX.test(valor.trim());
}

function esTablaInexistente(error: { code?: string } | null): boolean {
  if (!error?.code) return false;
  return error.code === '42P01' || error.code === 'PGRST205' || error.code === 'PGRST202';
}

/** Columna que aún no existe en la base (migración del Paso 4 pendiente). */
function esColumnaInexistente(error: { code?: string } | null): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204';
}

/**
 * Sin la columna `servicios_salon.especialidad`, la especialidad viaja en
 * `perfil_extendido.especialidad` (la migración la copia a la columna).
 */
function filaServicioSinColumnaEspecialidad(
  fila: Record<string, unknown>
): Record<string, unknown> {
  const { especialidad, ...resto } = fila;
  if (!esVerticalSalon(especialidad)) return resto;
  const perfil =
    resto.perfil_extendido && typeof resto.perfil_extendido === 'object'
      ? (resto.perfil_extendido as Record<string, unknown>)
      : {};
  return { ...resto, perfil_extendido: { ...perfil, especialidad } };
}

function obtenerClienteAutenticado(client?: SupabaseClient): SupabaseClient {
  return client ?? (createBrowserSupabaseClient() as unknown as SupabaseClient);
}

function obtenerClienteAnonimo(client?: SupabaseClient): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('Variables NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY no configuradas');
  }
  return createSupabaseAnonClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function requerirUserId(supabase: SupabaseClient): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('No autenticado');
  return user.id;
}

// ── Mappers snake_case ⇄ camelCase ─────────────────────────────────────────

/** Nombre del especialista que se crea con un estudio nuevo. */
export const NOMBRE_ESPECIALISTA_SEMILLA = 'Especialista principal';

/**
 * Nombre visible de un especialista. Los estudios creados antes del Paso 2
 * guardaron la semilla como "Especialista Principal": se muestra con la misma
 * mayúscula inicial que el resto de la interfaz (#06). La liquidación agrupa
 * por id o por nombre en minúsculas, así que no cambia ningún corte.
 */
export function normalizarNombreEspecialista(nombre: string): string {
  const limpio = nombre.trim();
  return limpio.toLowerCase() === NOMBRE_ESPECIALISTA_SEMILLA.toLowerCase()
    ? NOMBRE_ESPECIALISTA_SEMILLA
    : limpio;
}

function rowToEstilista(r: Record<string, unknown>): EstilistaSalon {
  const pe = (r.perfil_extendido as Record<string, unknown>) ?? {};
  const memberIdRaw =
    typeof r.member_id === 'string' && r.member_id.trim()
      ? r.member_id.trim()
      : typeof pe.memberId === 'string' && pe.memberId.trim()
        ? pe.memberId.trim()
        : null;
  const telefonoRaw =
    typeof r.telefono === 'string' && r.telefono.trim()
      ? r.telefono.trim()
      : typeof pe.telefono === 'string' && pe.telefono.trim()
        ? pe.telefono.trim()
        : null;

  return {
    id: String(r.id),
    userId: String(r.user_id),
    organizationId: r.organization_id ? String(r.organization_id) : undefined,
    memberId: memberIdRaw,
    telefono: telefonoRaw,
    nombre: normalizarNombreEspecialista(String(r.nombre ?? '')),
    activo: Boolean(r.activo),
    perfilExtendido: pe,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToServicioSalon(r: Record<string, unknown>): ServicioSalon {
  const pe = (r.perfil_extendido as Record<string, unknown>) ?? {};
  const especialidad = esVerticalSalon(r.especialidad)
    ? r.especialidad
    : esVerticalSalon(pe.especialidad)
      ? pe.especialidad
      : null;
  return {
    id: String(r.id),
    userId: String(r.user_id),
    nombre: String(r.nombre),
    categoria: (r.categoria as CategoriaServicioDB) ?? 'otro',
    especialidad,
    usaFormulaColor: Boolean(r.usa_formula_color),
    duracionMinutos: typeof r.duracion_minutos === 'number' ? r.duracion_minutos : undefined,
    activo: Boolean(r.activo),
    orden: typeof r.orden === 'number' ? r.orden : 0,
    perfilExtendido: (r.perfil_extendido as Record<string, unknown>) ?? {},
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToPlantilla(r: Record<string, unknown>): PlantillaPrecio {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    servicioId: String(r.servicio_id),
    version: Number(r.version),
    vigenteDesde: String(r.vigente_desde),
    vigenteHasta: r.vigente_hasta ? String(r.vigente_hasta) : undefined,
    precioBase: Number(r.precio_base),
    ajustes: (r.ajustes as AjustesPlantilla) ?? {},
    consumo: (r.consumo as Record<string, unknown>) ?? {},
    redondeo: Number(r.redondeo ?? 1000),
    vigenciaDias: Number(r.vigencia_dias ?? 15),
    perfilExtendido: (r.perfil_extendido as Record<string, unknown>) ?? {},
    createdAt: String(r.created_at),
  };
}

function rowToProducto(r: Record<string, unknown>): ProductoSalon {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    marcaId: r.marca_id ? String(r.marca_id) : undefined,
    marca: r.marca ? String(r.marca) : undefined,
    nombre: String(r.nombre),
    tipo: (r.tipo as TipoProductoSalon) ?? 'otro',
    presentacionCantidad: Number(r.presentacion_cantidad),
    unidad: (r.unidad as 'g' | 'ml' | 'unidad') ?? 'g',
    precioCompra: Number(r.precio_compra),
    precioActualizadoAt: String(r.precio_actualizado_at),
    activo: Boolean(r.activo),
    perfilExtendido: (r.perfil_extendido as Record<string, unknown>) ?? {},
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToComision(r: Record<string, unknown>): ComisionSalon {
  const vigenteHasta = r.vigente_hasta ? String(r.vigente_hasta) : null;
  return {
    id: String(r.id),
    userId: String(r.user_id),
    organizationId: r.organization_id ? String(r.organization_id) : undefined,
    estilistaId: r.estilista_id ? String(r.estilista_id) : null,
    servicioId: r.servicio_id ? String(r.servicio_id) : null,
    tipo: (r.tipo as TipoComision) ?? 'porcentaje',
    valor: Number(r.valor),
    base: (r.base as BaseComision) ?? 'precio',
    activa: typeof r.activa === 'boolean' ? r.activa : vigenteHasta === null,
    vigenteDesde: String(r.vigente_desde),
    vigenteHasta,
    createdAt: String(r.created_at),
  };
}

function rowToCotizacionAjuste(r: Record<string, unknown>): CotizacionAjuste {
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    cotizacionId: String(r.cotizacion_id),
    tipoAjuste: (r.tipo_ajuste as TipoAjusteCotizacion) ?? 'correccion_cobro',
    montoDeltaCop: Math.round(Number(r.monto_delta_cop ?? 0)),
    comisionDeltaCop: Math.round(Number(r.comision_delta_cop ?? 0)),
    motivo: String(r.motivo ?? ''),
    createdBy: r.created_by ? String(r.created_by) : null,
    createdAt: String(r.created_at ?? ''),
  };
}

function rowToMovimientoCompraInsumo(r: Record<string, unknown>): MovimientoCompraInsumo {
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    productoId: String(r.producto_id),
    precioCompraAnterior: Math.max(0, Math.round(Number(r.precio_compra_anterior ?? 0))),
    precioCompraNuevo: Math.max(0, Math.round(Number(r.precio_compra_nuevo ?? 0))),
    presentacionCantidad: Number(r.presentacion_cantidad ?? 1),
    unidad: (r.unidad as 'g' | 'ml' | 'unidad') ?? 'unidad',
    createdBy: r.created_by ? String(r.created_by) : null,
    createdAt: String(r.created_at ?? ''),
  };
}

function rowToLiquidacionNomina(r: Record<string, unknown>): LiquidacionNomina {
  const rawIds = Array.isArray(r.cotizaciones_ids) ? r.cotizaciones_ids : [];
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    estilistaId: String(r.estilista_id),
    periodoInicio: String(r.periodo_inicio ?? ''),
    periodoFin: String(r.periodo_fin ?? ''),
    cotizacionesIds: rawIds.map((x) => String(x)).filter(Boolean),
    totalServiciosCop: Math.max(0, Math.round(Number(r.total_servicios_cop ?? 0))),
    totalComisionCop: Math.max(0, Math.round(Number(r.total_comision_cop ?? 0))),
    estado: (r.estado as EstadoLiquidacionNomina) ?? 'pagada',
    pagadoEn: r.pagado_en ? String(r.pagado_en) : null,
    pagadoPor: r.pagado_por ? String(r.pagado_por) : null,
    notas: typeof r.notas === 'string' ? r.notas : null,
    createdAt: String(r.created_at ?? ''),
  };
}

function rowToCotizacion(r: Record<string, unknown>): Cotizacion {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    clientaId: r.clienta_id ? String(r.clienta_id) : undefined,
    consultaId: r.consulta_id ? String(r.consulta_id) : undefined,
    estilistaId: r.estilista_id ? String(r.estilista_id) : undefined,
    servicioId: r.servicio_id ? String(r.servicio_id) : undefined,
    plantillaId: r.plantilla_id ? String(r.plantilla_id) : undefined,
    servicioColorId: r.servicio_color_id ? String(r.servicio_color_id) : undefined,
    servicioNombre: String(r.servicio_nombre),
    estilistaNombre: r.estilista_nombre ? String(r.estilista_nombre) : undefined,
    plantillaVersion: typeof r.plantilla_version === 'number' ? r.plantilla_version : undefined,
    variables: (r.variables as VariablesCotizacion) ?? {},
    precioCalculado: Number(r.precio_calculado),
    precioCotizado: Number(r.precio_cotizado),
    ajusteManualMotivo: r.ajuste_manual_motivo ? String(r.ajuste_manual_motivo) : undefined,
    moneda: 'COP',
    vigenciaHasta: String(r.vigencia_hasta),
    estado: (r.estado as EstadoCotizacion) ?? 'borrador',
    enviadaAt: r.enviada_at ? String(r.enviada_at) : undefined,
    precioCobrado: typeof r.precio_cobrado === 'number' ? r.precio_cobrado : undefined,
    cobradoAt: r.cobrado_at ? String(r.cobrado_at) : undefined,
    diferenciaCobro: typeof r.diferencia_cobro === 'number' ? r.diferencia_cobro : undefined,
    formula: (r.formula as Record<string, unknown>) ?? undefined,
    costoProductoEstimado:
      typeof r.costo_producto_estimado === 'number' ? r.costo_producto_estimado : undefined,
    costoDetalle: (r.costo_detalle as CostoDetalleInmutable) ?? undefined,
    comisionEstimada: typeof r.comision_estimada === 'number' ? r.comision_estimada : undefined,
    comisionDetalle: (r.comision_detalle as ComisionDetalleInmutable) ?? undefined,
    conMarcaVelli: r.con_marca_velli !== false,
    tokenPublico: String(r.token_publico),
    perfilExtendido: (r.perfil_extendido as Record<string, unknown>) ?? {},
    duracionRealMin:
      typeof r.duracion_real_min === 'number' && r.duracion_real_min > 0
        ? r.duracion_real_min
        : undefined,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

// ── 1. Estilistas ──────────────────────────────────────────────────────────

export async function listarEstilistas(opciones?: {
  soloActivas?: boolean;
  client?: SupabaseClient;
}): Promise<EstilistaSalon[]> {
  const supabase = obtenerClienteAutenticado(opciones?.client);
  let query = supabase.from('estilistas').select('*').order('nombre', { ascending: true });
  if (opciones?.soloActivas !== false) {
    query = query.eq('activo', true);
  }
  const { data, error } = await query;
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToEstilista(r as Record<string, unknown>));
}

export async function crearEstilista(
  input: {
    nombre: string;
    activo?: boolean;
    memberId?: string | null;
    telefono?: string | null;
    perfilExtendido?: Record<string, unknown>;
  },
  client?: SupabaseClient
): Promise<EstilistaSalon> {
  const supabase = obtenerClienteAutenticado(client);
  const userId = await requerirUserId(supabase);
  const insertObj: Record<string, unknown> = {
    user_id: userId,
    nombre: input.nombre.trim(),
    activo: input.activo ?? true,
    perfil_extendido: input.perfilExtendido ?? {},
  };
  if (input.memberId !== undefined) {
    insertObj.member_id = input.memberId?.trim() || null;
  }
  if (input.telefono !== undefined) {
    insertObj.telefono = input.telefono?.trim() || null;
  }

  const { data, error } = await supabase
    .from('estilistas')
    .insert(insertObj)
    .select('*')
    .single();
  if (error) throw error;
  return rowToEstilista(data as Record<string, unknown>);
}

export async function actualizarEstilista(
  id: string,
  patch: {
    nombre?: string;
    activo?: boolean;
    memberId?: string | null;
    telefono?: string | null;
    perfilExtendido?: Record<string, unknown>;
  },
  client?: SupabaseClient
): Promise<EstilistaSalon> {
  const supabase = obtenerClienteAutenticado(client);
  const updateObj: Record<string, unknown> = {};
  if (patch.nombre !== undefined) updateObj.nombre = patch.nombre.trim();
  if (patch.activo !== undefined) updateObj.activo = patch.activo;
  if (patch.memberId !== undefined) {
    updateObj.member_id = patch.memberId?.trim() || null;
  }
  if (patch.telefono !== undefined) {
    updateObj.telefono = patch.telefono?.trim() || null;
  }
  if (patch.perfilExtendido !== undefined) updateObj.perfil_extendido = patch.perfilExtendido;

  const { data, error } = await supabase
    .from('estilistas')
    .update(updateObj)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return rowToEstilista(data as Record<string, unknown>);
}

// ── 2. Servicios del salón (y semilla desde onboarding) ────────────────────

/** Infiere la categoría y si usa fórmula de color capilar a partir del nombre del servicio. */
export function inferirCategoriaServicio(nombre: string): {
  categoria: CategoriaServicioDB;
  usaFormulaColor: boolean;
} {
  const n = nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Procedimientos de uñas, barbería, spa, estética, cejas, pestañas o maquillaje nunca usan mezcla capilar
  if (
    n.includes('manicura') ||
    n.includes('pedicura') ||
    n.includes('una') ||
    n.includes('acrilic') ||
    n.includes('polygel') ||
    n.includes('esmalte') ||
    n.includes('semipermanente') ||
    n.includes('rubber') ||
    n.includes('barba') ||
    n.includes('fade') ||
    n.includes('afeitado') ||
    n.includes('facial') ||
    n.includes('corporal') ||
    n.includes('masaje') ||
    n.includes('depilac') ||
    n.includes('ceja') ||
    n.includes('pestana') ||
    n.includes('lifting') ||
    n.includes('laminado') ||
    n.includes('maquillaje') ||
    n.includes('novia')
  ) {
    if (n.includes('corte') || n.includes('fade')) {
      return { categoria: 'corte', usaFormulaColor: false };
    }
    return { categoria: 'otro', usaFormulaColor: false };
  }

  if (n.includes('decolor') || n.includes('balayage') || n.includes('iluminac') || n.includes('babylight')) {
    return { categoria: 'decoloracion', usaFormulaColor: true };
  }
  if (n.includes('color') || n.includes('tinte') || n.includes('mecha') || n.includes('matiz') || n.includes('cana')) {
    return { categoria: 'color', usaFormulaColor: true };
  }
  if (n.includes('corte')) return { categoria: 'corte', usaFormulaColor: false };
  if (n.includes('keratina') || n.includes('alisado') || n.includes('aminoacido')) {
    return { categoria: 'alisado', usaFormulaColor: false };
  }
  if (n.includes('tratamiento') || n.includes('hidratac') || n.includes('nutric') || n.includes('reconstruc')) {
    return { categoria: 'tratamiento', usaFormulaColor: false };
  }
  if (n.includes('rizo') || n.includes('definic') || n.includes('afro')) {
    return { categoria: 'rizos', usaFormulaColor: false };
  }
  if (n.includes('peinado') || n.includes('brushing') || n.includes('cepillado')) {
    return { categoria: 'peinado', usaFormulaColor: false };
  }
  if (n.includes('cuero cabelludo') || n.includes('detox') || n.includes('tricolog')) {
    return { categoria: 'cuero_cabelludo', usaFormulaColor: false };
  }
  if (n.includes('extension')) return { categoria: 'extensiones', usaFormulaColor: false };
  return { categoria: 'otro', usaFormulaColor: false };
}

/** Duraciones operativas recomendadas en múltiplos de 15 minutos para Agenda. */
export const DURACIONES_SERVICIO_MINUTOS = [
  15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360,
] as const;

export function esDuracionServicioValida(minutos: unknown): minutos is number {
  return (
    typeof minutos === 'number' &&
    Number.isInteger(minutos) &&
    minutos >= 15 &&
    minutos <= 720 &&
    minutos % 15 === 0
  );
}

export function normalizarDuracionServicioMinutos(minutos: unknown, fallback = 60): number {
  const num = typeof minutos === 'number' ? minutos : Number(minutos);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  const redondeado = Math.round(num / 15) * 15;
  return Math.max(15, Math.min(720, redondeado));
}

export async function listarServiciosSalon(opciones?: {
  soloActivos?: boolean;
  client?: SupabaseClient;
}): Promise<ServicioSalon[]> {
  const supabase = obtenerClienteAutenticado(opciones?.client);
  let query = supabase
    .from('servicios_salon')
    .select('*')
    .order('orden', { ascending: true })
    .order('nombre', { ascending: true });
  if (opciones?.soloActivos !== false) {
    query = query.eq('activo', true);
  }
  const { data, error } = await query;
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToServicioSalon(r as Record<string, unknown>));
}

export async function crearServicioSalon(
  input: {
    nombre: string;
    categoria?: CategoriaServicioDB;
    /** Especialidad del servicio (#24). Sin valor, la base usa la principal. */
    especialidad?: VerticalSalon | null;
    usaFormulaColor?: boolean;
    duracionMinutos?: number | null;
    orden?: number;
    activo?: boolean;
    perfilExtendido?: Record<string, unknown>;
  },
  client?: SupabaseClient
): Promise<ServicioSalon> {
  const supabase = obtenerClienteAutenticado(client);
  const userId = await requerirUserId(supabase);
  const inferido = inferirCategoriaServicio(input.nombre);

  const fila: Record<string, unknown> = {
    user_id: userId,
    nombre: input.nombre.trim(),
    categoria: input.categoria ?? inferido.categoria,
    usa_formula_color: input.usaFormulaColor ?? inferido.usaFormulaColor,
    duracion_minutos: input.duracionMinutos ?? null,
    orden: input.orden ?? 0,
    activo: input.activo ?? true,
    ...(input.perfilExtendido ? { perfil_extendido: input.perfilExtendido } : {}),
    ...(esVerticalSalon(input.especialidad) ? { especialidad: input.especialidad } : {}),
  };

  let { data, error } = await supabase.from('servicios_salon').insert(fila).select('*').single();
  if (error && esColumnaInexistente(error) && 'especialidad' in fila) {
    ({ data, error } = await supabase
      .from('servicios_salon')
      .insert(filaServicioSinColumnaEspecialidad(fila))
      .select('*')
      .single());
  }
  if (error) throw error;
  return rowToServicioSalon(data as Record<string, unknown>);
}

export async function actualizarServicioSalon(
  id: string,
  patch: {
    nombre?: string;
    categoria?: CategoriaServicioDB;
    /** Especialidad del servicio en un salón híbrido (#24). */
    especialidad?: VerticalSalon;
    usaFormulaColor?: boolean;
    duracionMinutos?: number | null;
    orden?: number;
    activo?: boolean;
    perfilExtendido?: Record<string, unknown>;
  },
  client?: SupabaseClient
): Promise<ServicioSalon> {
  const supabase = obtenerClienteAutenticado(client);
  const updateObj: Record<string, unknown> = {};
  if (patch.nombre !== undefined) updateObj.nombre = patch.nombre.trim();
  if (patch.categoria !== undefined) updateObj.categoria = patch.categoria;
  if (patch.usaFormulaColor !== undefined) updateObj.usa_formula_color = patch.usaFormulaColor;
  if (patch.duracionMinutos !== undefined) updateObj.duracion_minutos = patch.duracionMinutos;
  if (patch.orden !== undefined) updateObj.orden = patch.orden;
  if (patch.activo !== undefined) updateObj.activo = patch.activo;
  if (patch.perfilExtendido !== undefined) updateObj.perfil_extendido = patch.perfilExtendido;
  if (patch.especialidad !== undefined && esVerticalSalon(patch.especialidad)) {
    updateObj.especialidad = patch.especialidad;
  }

  let { data, error } = await supabase
    .from('servicios_salon')
    .update(updateObj)
    .eq('id', id)
    .select('*')
    .single();
  if (error && esColumnaInexistente(error) && 'especialidad' in updateObj) {
    // Sin la columna, la especialidad se guarda en `perfil_extendido` sin
    // pisar lo que ya tenía el servicio.
    const { data: actual } = await supabase
      .from('servicios_salon')
      .select('perfil_extendido')
      .eq('id', id)
      .maybeSingle();
    const perfilActual =
      ((actual as { perfil_extendido?: Record<string, unknown> } | null)?.perfil_extendido ?? {});
    const { especialidad, ...resto } = updateObj;
    ({ data, error } = await supabase
      .from('servicios_salon')
      .update({
        ...resto,
        perfil_extendido: {
          ...perfilActual,
          ...((resto.perfil_extendido as Record<string, unknown> | undefined) ?? {}),
          especialidad,
        },
      })
      .eq('id', id)
      .select('*')
      .single());
  }
  if (error) throw error;
  return rowToServicioSalon(data as Record<string, unknown>);
}

/**
 * Siembra `servicios_salon` con los servicios de `profiles.servicios` (paso 3
 * del onboarding) si el salón aún no tiene servicios creados.
 */
export async function sembrarServiciosDesdeOnboarding(
  nombresSemilla?: readonly string[],
  client?: SupabaseClient
): Promise<ServicioSalon[]> {
  const supabase = obtenerClienteAutenticado(client);
  const existentes = await listarServiciosSalon({ soloActivos: false, client: supabase });
  if (existentes.length > 0) return existentes;

  const userId = await requerirUserId(supabase);
  let nombres = nombresSemilla ? [...nombresSemilla] : [];

  if (nombres.length === 0) {
    const { data: perfil } = await supabase
      .from('profiles')
      .select('servicios')
      .eq('id', userId)
      .maybeSingle();
    const servs = (perfil as { servicios?: unknown } | null)?.servicios;
    if (Array.isArray(servs)) {
      nombres = servs.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
    }
  }

  const limpios = Array.from(new Set(nombres.map((n) => n.trim()).filter(Boolean)));
  if (limpios.length === 0) return [];

  const { CATALOGO_MAESTRO_COLOMBIA, normalizarTextoBusqueda } = await import(
    '@/lib/catalogos/catalogoMaestroColombia'
  );
  const mapaCatalogo = new Map(
    CATALOGO_MAESTRO_COLOMBIA.map((p) => [normalizarTextoBusqueda(p.nombre), p])
  );

  const filas = limpios.map((nombre, idx) => {
    const matchCatalogo = mapaCatalogo.get(normalizarTextoBusqueda(nombre));
    const inf = inferirCategoriaServicio(nombre);
    const esSinBascula = matchCatalogo
      ? matchCatalogo.cost_tracking_mode === 'sin_bascula_mezcla'
      : inf.usaFormulaColor;

    return {
      user_id: userId,
      nombre,
      categoria: inf.categoria,
      // Especialidad del procedimiento del catálogo; sin coincidencia, la
      // base usa la principal del estudio (#24).
      especialidad: matchCatalogo?.vertical ?? null,
      usa_formula_color: esSinBascula,
      ...(matchCatalogo ? { duracion_minutos: matchCatalogo.duracion_min } : {}),
      orden: idx,
      activo: true,
      perfil_extendido: matchCatalogo
        ? {
            marketProcedureId: matchCatalogo.id,
            costTrackingMode: matchCatalogo.cost_tracking_mode,
            unidadBase: matchCatalogo.unidad_base,
            esPrecioDesde: matchCatalogo.es_precio_desde,
            cicloRetornoDias: matchCatalogo.ciclo_retorno_dias,
          }
        : {
            costTrackingMode: esSinBascula ? 'sin_bascula_mezcla' : 'por_servicio_fijo',
          },
    };
  });

  let { data, error } = await supabase.from('servicios_salon').insert(filas).select('*');
  if (error && esColumnaInexistente(error)) {
    ({ data, error } = await supabase
      .from('servicios_salon')
      .insert(filas.map((fila) => filaServicioSinColumnaEspecialidad(fila)))
      .select('*'));
  }
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToServicioSalon(r as Record<string, unknown>));
}

// ── 3. Plantillas de precio (versionadas e inmutables) ─────────────────────

export async function obtenerPlantillaVigente(
  servicioId: string,
  client?: SupabaseClient
): Promise<PlantillaPrecio | null> {
  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase
    .from('plantillas_precio')
    .select('*')
    .eq('servicio_id', servicioId)
    .is('vigente_hasta', null)
    .maybeSingle();
  if (error) {
    if (esTablaInexistente(error)) return null;
    throw error;
  }
  return data ? rowToPlantilla(data as Record<string, unknown>) : null;
}

export async function listarPlantillasVigentes(
  client?: SupabaseClient
): Promise<PlantillaPrecio[]> {
  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase
    .from('plantillas_precio')
    .select('*')
    .is('vigente_hasta', null);
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToPlantilla(r as Record<string, unknown>));
}

/**
 * Publica una nueva versión de plantilla llamando a la RPC
 * `publicar_plantilla_precio` (cierra la anterior y crea la siguiente en una
 * sola transacción).
 */
export async function publicarPlantillaPrecio(
  input: {
    servicioId: string;
    precioBase: number;
    ajustes?: AjustesPlantilla;
    consumo?: Record<string, unknown>;
    redondeo?: number;
    vigenciaDias?: number;
  },
  client?: SupabaseClient
): Promise<string> {
  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase.rpc('publicar_plantilla_precio', {
    p_servicio_id: input.servicioId,
    p_precio_base: Math.round(input.precioBase),
    p_ajustes: input.ajustes ?? {},
    p_consumo: input.consumo ?? {},
    p_redondeo: input.redondeo ?? 1000,
    p_vigencia_dias: input.vigenciaDias ?? 15,
  });
  if (error) throw error;
  return String(data);
}

// ── 4. Productos del salón ─────────────────────────────────────────────────

export async function listarProductosSalon(opciones?: {
  soloActivos?: boolean;
  client?: SupabaseClient;
}): Promise<ProductoSalon[]> {
  const supabase = obtenerClienteAutenticado(opciones?.client);
  let query = supabase.from('productos_salon').select('*').order('nombre', { ascending: true });
  if (opciones?.soloActivos !== false) {
    query = query.eq('activo', true);
  }
  const { data, error } = await query;
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToProducto(r as Record<string, unknown>));
}

export async function crearProductoSalon(
  input: {
    nombre: string;
    marcaId?: string | null;
    marca?: string | null;
    tipo: TipoProductoSalon;
    presentacionCantidad: number;
    unidad: 'g' | 'ml' | 'unidad';
    precioCompra: number;
    activo?: boolean;
  },
  client?: SupabaseClient
): Promise<ProductoSalon> {
  const supabase = obtenerClienteAutenticado(client);
  const userId = await requerirUserId(supabase);
  const { data, error } = await supabase
    .from('productos_salon')
    .insert({
      user_id: userId,
      nombre: input.nombre.trim(),
      marca_id: input.marcaId ?? null,
      marca: input.marca ?? null,
      tipo: input.tipo,
      presentacion_cantidad: input.presentacionCantidad,
      unidad: input.unidad,
      precio_compra: Math.round(input.precioCompra),
      activo: input.activo ?? true,
    })
    .select('*')
    .single();
  if (error) throw error;
  return rowToProducto(data as Record<string, unknown>);
}

export async function actualizarProductoSalon(
  id: string,
  patch: {
    nombre?: string;
    marcaId?: string | null;
    marca?: string | null;
    tipo?: TipoProductoSalon;
    presentacionCantidad?: number;
    unidad?: 'g' | 'ml' | 'unidad';
    precioCompra?: number;
    activo?: boolean;
  },
  client?: SupabaseClient
): Promise<ProductoSalon> {
  const supabase = obtenerClienteAutenticado(client);

  let previo: {
    organizationId?: string;
    userId: string;
    precioCompra: number;
    presentacionCantidad: number;
    unidad: 'g' | 'ml' | 'unidad';
  } | null = null;

  if (patch.precioCompra !== undefined) {
    try {
      const tabla = supabase.from('productos_salon') as unknown as {
        select?: (cols: string) => {
          eq: (col: string, val: string) => {
            maybeSingle: () => Promise<{ data: Record<string, unknown> | null }>;
          };
        };
      };
      if (typeof tabla.select === 'function') {
        const { data: filaPrevia } = await tabla
          .select('id, user_id, organization_id, precio_compra, presentacion_cantidad, unidad')
          .eq('id', id)
          .maybeSingle();
        if (filaPrevia) {
          previo = {
            organizationId: filaPrevia.organization_id
              ? String(filaPrevia.organization_id)
              : undefined,
            userId: String(filaPrevia.user_id ?? ''),
            precioCompra: Math.round(Number(filaPrevia.precio_compra ?? 0)),
            presentacionCantidad: Number(filaPrevia.presentacion_cantidad ?? 1),
            unidad: (filaPrevia.unidad as 'g' | 'ml' | 'unidad') ?? 'unidad',
          };
        }
      }
    } catch {
      previo = null;
    }
  }

  const updateObj: Record<string, unknown> = {};
  if (patch.nombre !== undefined) updateObj.nombre = patch.nombre.trim();
  if (patch.marcaId !== undefined) updateObj.marca_id = patch.marcaId;
  if (patch.marca !== undefined) updateObj.marca = patch.marca;
  if (patch.tipo !== undefined) updateObj.tipo = patch.tipo;
  if (patch.presentacionCantidad !== undefined) {
    updateObj.presentacion_cantidad = patch.presentacionCantidad;
  }
  if (patch.unidad !== undefined) updateObj.unidad = patch.unidad;
  if (patch.precioCompra !== undefined) {
    updateObj.precio_compra = Math.round(patch.precioCompra);
    updateObj.precio_actualizado_at = new Date().toISOString();
  }
  if (patch.activo !== undefined) updateObj.activo = patch.activo;

  const { data, error } = await supabase
    .from('productos_salon')
    .update(updateObj)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;

  const actualizado = rowToProducto(data as Record<string, unknown>);

  // Registro inmutable append-only de cambio de costo de compra de insumo (M14)
  if (
    previo &&
    patch.precioCompra !== undefined &&
    Math.round(patch.precioCompra) !== previo.precioCompra
  ) {
    const orgIdEfectivo =
      previo.organizationId ||
      ((data as Record<string, unknown>).organization_id
        ? String((data as Record<string, unknown>).organization_id)
        : previo.userId || actualizado.userId);
    let actorId: string | null = null;
    try {
      actorId = await requerirUserId(supabase);
    } catch {
      actorId = null;
    }

    if (orgIdEfectivo) {
      try {
        const { error: movErr } = await supabase.from('movimientos_compra_insumos').insert({
          organization_id: orgIdEfectivo,
          producto_id: actualizado.id,
          precio_compra_anterior: previo.precioCompra,
          precio_compra_nuevo: actualizado.precioCompra,
          presentacion_cantidad: actualizado.presentacionCantidad,
          unidad: actualizado.unidad,
          created_by: actorId,
        });
        if (movErr && !esTablaInexistente(movErr)) {
          throw movErr;
        }
      } catch (movCatchErr) {
        if (
          movCatchErr &&
          typeof movCatchErr === 'object' &&
          'code' in movCatchErr &&
          !esTablaInexistente(movCatchErr as { code?: string })
        ) {
          throw movCatchErr;
        }
      }
    }
  }

  return actualizado;
}

export async function listarMovimientosCompraInsumos(opciones?: {
  productoId?: string;
  organizationId?: string;
  client?: SupabaseClient;
}): Promise<MovimientoCompraInsumo[]> {
  const supabase = obtenerClienteAutenticado(opciones?.client);
  let query = supabase
    .from('movimientos_compra_insumos')
    .select('*')
    .order('created_at', { ascending: false });

  if (opciones?.productoId) {
    query = query.eq('producto_id', opciones.productoId);
  }
  if (opciones?.organizationId) {
    query = query.eq('organization_id', opciones.organizationId);
  }

  const { data, error } = await query;
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToMovimientoCompraInsumo(r as Record<string, unknown>));
}

// ── 5. Comisiones ──────────────────────────────────────────────────────────

export async function listarComisionesVigentes(
  client?: SupabaseClient
): Promise<ComisionSalon[]> {
  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase
    .from('comisiones')
    .select('*')
    .is('vigente_hasta', null)
    .order('created_at', { ascending: false });
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToComision(r as Record<string, unknown>));
}

export async function crearReglaComision(
  input: {
    estilistaId?: string | null;
    servicioId?: string | null;
    tipo: TipoComision;
    valor: number;
    base?: BaseComision;
  },
  client?: SupabaseClient
): Promise<ComisionSalon> {
  const supabase = obtenerClienteAutenticado(client);
  const userId = await requerirUserId(supabase);
  const { data, error } = await supabase
    .from('comisiones')
    .insert({
      user_id: userId,
      estilista_id: input.estilistaId ?? null,
      servicio_id: input.servicioId ?? null,
      tipo: input.tipo,
      valor: input.valor,
      base: input.base ?? 'precio',
    })
    .select('*')
    .single();
  if (error) throw error;
  return rowToComision(data as Record<string, unknown>);
}

let sembrandoBaseFinancieraLock: Promise<{
  productos: ProductoSalon[];
  estilistas: EstilistaSalon[];
  comisiones: ComisionSalon[];
}> | null = null;

/**
 * Siembra la base operativa inicial de un estudio recién creado respetando sus especialidades:
 * - Solo si `hair_studio` está entre las especialidades activas (#24) y `productos_salon` está
 *   completamente vacío (`0` filas), siembra el catálogo químico inicial
 *   (`CATALOGO_QUIMICO_SEMILLA`). Sin peluquería (`barber_studio`, `nail_bar`, `spa_estetica`,
 *   `beauty_lounge`) NO siembra decolorante, tinte, matizante, peróxido ni alisado capilar, y
 *   jamás reinyecta insumos borrados por el negocio.
 * - Si `estilistas` está vacío, crea `Especialista principal`.
 * - Si `comisiones` está vacío, crea 1 regla general saludable (`40%` sobre `precio_menos_producto`).
 */
export async function sembrarBaseFinancieraSalon(
  vertical: VerticalSalon | ContextoEspecialidades,
  client?: SupabaseClient
): Promise<{
  productos: ProductoSalon[];
  estilistas: EstilistaSalon[];
  comisiones: ComisionSalon[];
}> {
  const ejecutar = async () => {
    const contexto: ContextoEspecialidades =
      typeof vertical === 'string' ? { vertical } : vertical;
    const trabajaPeluqueria = tieneEspecialidad(contexto, 'hair_studio');
    const supabase = obtenerClienteAutenticado(client);
    const userId = await requerirUserId(supabase);

    let [prodsTodos, estsTodas, comsVigentes] = await Promise.all([
      listarProductosSalon({ soloActivos: false, client: supabase }),
      listarEstilistas({ soloActivas: false, client: supabase }),
      listarComisionesVigentes(supabase),
    ]);

    const mapTipoProducto = (
      cat: (typeof CATALOGO_QUIMICO_SEMILLA)[number]['categoria'],
      codigo: string
    ): TipoProductoSalon => {
      if (cat === 'decolorante') return 'decolorante';
      if (cat === 'tinte') return codigo.startsWith('MAT-') ? 'matizador' : 'tinte';
      if (cat === 'peroxido') return 'oxidante';
      if (cat === 'tratamiento' || cat === 'alisado') return 'tratamiento';
      return 'otro';
    };

    if (trabajaPeluqueria && prodsTodos.length === 0) {
      const filasSemilla = CATALOGO_QUIMICO_SEMILLA.map((item) => ({
        user_id: userId,
        nombre: item.nombre,
        tipo: mapTipoProducto(item.categoria, item.codigo),
        presentacion_cantidad: item.presentacionCantidad,
        unidad: item.unidadMedida === 'kit' ? 'unidad' : item.unidadMedida,
        precio_compra: item.costoEnvaseCop,
        activo: true,
        perfil_extendido: {
          codigo: item.codigo,
          proporcionPeroxido: item.proporcionPeroxido,
          unidadFisica: item.unidadFisica,
          gramosPorUnidadFisica: item.gramosPorUnidadFisica,
        },
      }));

      const { data, error } = await supabase
        .from('productos_salon')
        .insert(filasSemilla)
        .select('*');
      if (!error && data) {
        prodsTodos = data.map((r) => rowToProducto(r as Record<string, unknown>));
      } else if (error && !esTablaInexistente(error)) {
        throw error;
      }
    }

    if (estsTodas.length === 0) {
      try {
        const creada = await crearEstilista(
          { nombre: NOMBRE_ESPECIALISTA_SEMILLA, activo: true },
          supabase
        );
        estsTodas = [creada];
      } catch (err) {
        if (!esTablaInexistente(err as { code?: string })) throw err;
      }
    }

    if (comsVigentes.length === 0) {
      try {
        const regla = await crearReglaComision(
          {
            estilistaId: null,
            servicioId: null,
            tipo: 'porcentaje',
            valor: 40,
            base: 'precio_menos_producto',
          },
          supabase
        );
        comsVigentes = [regla];
      } catch (err) {
        if (!esTablaInexistente(err as { code?: string })) throw err;
      }
    }

    return {
      productos: prodsTodos.filter((p) => p.activo),
      estilistas: estsTodas.filter((e) => e.activo),
      comisiones: comsVigentes,
    };
  };

  if (client) return ejecutar();
  if (!sembrandoBaseFinancieraLock) {
    sembrandoBaseFinancieraLock = ejecutar().finally(() => {
      sembrandoBaseFinancieraLock = null;
    });
  }
  return sembrandoBaseFinancieraLock;
}

// ── 6. Cotizaciones y lectura pública ──────────────────────────────────────

export async function cerrarReglaComision(
  id: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = obtenerClienteAutenticado(client);
  const ahoraIso = new Date().toISOString();
  const { error } = await supabase
    .from('comisiones')
    .update({ vigente_hasta: ahoraIso, activa: false })
    .eq('id', id);
  if (error) {
    if (error.code === '42703' || error.code === 'PGRST204') {
      const { error: fallbackErr } = await supabase
        .from('comisiones')
        .update({ vigente_hasta: ahoraIso })
        .eq('id', id);
      if (fallbackErr) throw fallbackErr;
      return;
    }
    throw error;
  }
}

/**
 * Versiona una regla de comisión sin sobrescribir la historia (M13):
 * cierra la regla vigente (`vigente_hasta = now()`, `activa = false`) e inserta
 * una nueva fila activa con los nuevos parámetros.
 */
export async function reemplazarReglaComision(
  reglaAnteriorId: string,
  nuevaRegla: {
    estilistaId?: string | null;
    servicioId?: string | null;
    tipo: TipoComision;
    valor: number;
    base?: BaseComision;
  },
  client?: SupabaseClient
): Promise<ComisionSalon> {
  const supabase = obtenerClienteAutenticado(client);
  await cerrarReglaComision(reglaAnteriorId, supabase);
  return crearReglaComision(nuevaRegla, supabase);
}

export interface CrearCotizacionInput {
  clientaId?: string | null;
  consultaId?: string | null;
  estilistaId?: string | null;
  servicioId?: string | null;
  plantillaId?: string | null;
  servicioColorId?: string | null;
  servicioNombre: string;
  estilistaNombre?: string | null;
  plantillaVersion?: number | null;
  variables?: VariablesCotizacion;
  precioCalculado: number;
  precioCotizado: number;
  ajusteManualMotivo?: string | null;
  vigenciaHasta: string;
  estado?: 'borrador' | 'enviada';
  formula?: Record<string, unknown> | null;
  costoProductoEstimado?: number | null;
  costoDetalle?: CostoDetalleInmutable | null;
  comisionEstimada?: number | null;
  comisionDetalle?: ComisionDetalleInmutable | null;
  conMarcaVelli?: boolean;
  perfilExtendido?: Record<string, unknown> | null;
  appointmentId?: string | null;
}

export async function crearCotizacion(
  input: CrearCotizacionInput,
  client?: SupabaseClient
): Promise<Cotizacion> {
  const precioCalc = Math.round(input.precioCalculado);
  const precioCot = Math.round(input.precioCotizado);
  const motivo = input.ajusteManualMotivo?.trim() ?? '';

  if (precioCot !== precioCalc && motivo.length < 3) {
    throw new Error(
      'MOTIVO_REQUERIDO: Cuando el precio cotizado difiere del calculado por la plantilla, debes indicar un motivo (mínimo 3 caracteres).'
    );
  }

  const supabase = obtenerClienteAutenticado(client);
  const userId = await requerirUserId(supabase);

  const { data, error } = await supabase
    .from('cotizaciones')
    .insert({
      user_id: userId,
      clienta_id: input.clientaId ?? null,
      consulta_id: input.consultaId ?? null,
      estilista_id: input.estilistaId ?? null,
      servicio_id: input.servicioId ?? null,
      plantilla_id: input.plantillaId ?? null,
      servicio_color_id: input.servicioColorId ?? null,
      servicio_nombre: input.servicioNombre.trim(),
      estilista_nombre: input.estilistaNombre?.trim() || null,
      plantilla_version: input.plantillaVersion ?? null,
      variables: input.variables ?? {},
      precio_calculado: precioCalc,
      precio_cotizado: precioCot,
      ajuste_manual_motivo: motivo || null,
      vigencia_hasta: input.vigenciaHasta,
      estado: input.estado ?? 'enviada',
      formula: input.formula ?? null,
      costo_producto_estimado:
        input.costoProductoEstimado != null ? Math.round(input.costoProductoEstimado) : null,
      costo_detalle: input.costoDetalle ?? null,
      comision_estimada:
        input.comisionEstimada != null ? Math.round(input.comisionEstimada) : null,
      comision_detalle: input.comisionDetalle ?? null,
      con_marca_velli: input.conMarcaVelli ?? true,
      ...(input.perfilExtendido ? { perfil_extendido: input.perfilExtendido } : {}),
    })
    .select('*')
    .single();
  if (error) throw error;
  return rowToCotizacion(data as Record<string, unknown>);
}

export async function enviarCotizacion(
  cotizacionId: string,
  client?: SupabaseClient
): Promise<Cotizacion> {
  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase
    .from('cotizaciones')
    .update({ estado: 'enviada' })
    .eq('id', cotizacionId)
    .select('*')
    .single();
  if (error) throw error;
  return rowToCotizacion(data as Record<string, unknown>);
}

/** Lista las cotizaciones del salón filtradas por estado (para Dashboard Ejecutivo BI). */
export async function listarCotizacionesSalon(opciones?: {
  estados?: readonly EstadoCotizacion[];
  client?: SupabaseClient;
}): Promise<Cotizacion[]> {
  const supabase = obtenerClienteAutenticado(opciones?.client);
  let query = supabase.from('cotizaciones').select('*').order('created_at', { ascending: false });
  if (opciones?.estados && opciones.estados.length > 0) {
    query = query.in('estado', [...opciones.estados]);
  }
  const { data, error } = await query;
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToCotizacion(r as Record<string, unknown>));
}

/** Lista las cotizaciones en estado `'enviada'` («Por cobrar», §2.2). */
export async function listarCotizacionesPorCobrar(
  client?: SupabaseClient
): Promise<Cotizacion[]> {
  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase
    .from('cotizaciones')
    .select('*')
    .eq('estado', 'enviada')
    .order('created_at', { ascending: false });
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToCotizacion(r as Record<string, unknown>));
}

export async function listarCotizacionesPorClienta(
  clientaId: string,
  client?: SupabaseClient
): Promise<Cotizacion[]> {
  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase
    .from('cotizaciones')
    .select('*')
    .eq('clienta_id', clientaId)
    .order('created_at', { ascending: false });
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToCotizacion(r as Record<string, unknown>));
}

/**
 * Confirma lo cobrado en 1 toque (§2.2):
 * - Si no se pasa `precioCobrado`, cobra exactamente `precioCotizado`.
 * - Permite cambiar quién atendió al momento de cobrar (`estilistaId`).
 */
export async function confirmarCobroCotizacion(
  cotizacionId: string,
  opciones: {
    precioCobrado: number;
    estilistaId?: string | null;
    estilistaNombre?: string | null;
    costoProductoEstimado?: number | null;
    costoDetalle?: CostoDetalleInmutable | null;
    comisionEstimada?: number | null;
    comisionDetalle?: ComisionDetalleInmutable | null;
  },
  client?: SupabaseClient
): Promise<Cotizacion> {
  const supabase = obtenerClienteAutenticado(client);
  const patch: Record<string, unknown> = {
    estado: 'cobrada',
    precio_cobrado: Math.max(0, Math.round(opciones.precioCobrado)),
    cobrado_at: new Date().toISOString(),
  };
  if (opciones.estilistaId !== undefined) patch.estilista_id = opciones.estilistaId;
  if (opciones.estilistaNombre !== undefined) patch.estilista_nombre = opciones.estilistaNombre;
  if (opciones.costoProductoEstimado !== undefined) {
    patch.costo_producto_estimado =
      opciones.costoProductoEstimado != null ? Math.round(opciones.costoProductoEstimado) : null;
  }
  if (opciones.costoDetalle !== undefined) patch.costo_detalle = opciones.costoDetalle;
  if (opciones.comisionEstimada !== undefined) {
    patch.comision_estimada =
      opciones.comisionEstimada != null ? Math.round(opciones.comisionEstimada) : null;
  }
  if (opciones.comisionDetalle !== undefined) patch.comision_detalle = opciones.comisionDetalle;

  const { data, error } = await supabase
    .from('cotizaciones')
    .update(patch)
    .eq('id', cotizacionId)
    .select('*')
    .single();
  if (error) throw error;
  return rowToCotizacion(data as Record<string, unknown>);
}

export const registrarCobroCotizacion = confirmarCobroCotizacion;

const STORAGE_PUENTE_COTIZACION_CITA = 'velli_cotizacion_appointment_map_v1';

export function vincularCotizacionACitaLocal(cotizacionId: string, appointmentId: string): void {
  if (typeof window === 'undefined') return;
  if (!esUuidValido(cotizacionId) || !esUuidValido(appointmentId)) return;
  try {
    const raw = window.localStorage.getItem(STORAGE_PUENTE_COTIZACION_CITA);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[cotizacionId] = appointmentId.trim();
    window.localStorage.setItem(STORAGE_PUENTE_COTIZACION_CITA, JSON.stringify(map));
  } catch {
    // localStorage no disponible
  }
}

export function limpiarVinculoCotizacionCitaLocal(cotizacionId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(STORAGE_PUENTE_COTIZACION_CITA);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, string>;
    if (!(cotizacionId in map)) return;
    delete map[cotizacionId];
    window.localStorage.setItem(STORAGE_PUENTE_COTIZACION_CITA, JSON.stringify(map));
  } catch {
    // localStorage no disponible
  }
}

export function obtenerAppointmentIdDeCotizacion(
  cot: Pick<Cotizacion, 'id' | 'formula' | 'perfilExtendido'> & {
    variables?: VariablesCotizacion | Record<string, unknown> | null;
  }
): string | null {
  const desdePerfil = cot.perfilExtendido?.['appointmentId'];
  if (typeof desdePerfil === 'string' && esUuidValido(desdePerfil)) return desdePerfil.trim();

  const desdeFormula = cot.formula?.['appointmentId'];
  if (typeof desdeFormula === 'string' && esUuidValido(desdeFormula)) return desdeFormula.trim();

  const varsRecord = cot.variables as Record<string, unknown> | null | undefined;
  const desdeVariablesPriv = varsRecord?.['__appointmentId'] ?? varsRecord?.['appointmentId'];
  if (typeof desdeVariablesPriv === 'string' && esUuidValido(desdeVariablesPriv)) {
    return desdeVariablesPriv.trim();
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_PUENTE_COTIZACION_CITA);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, string>;
        const local = map[cot.id];
        if (esUuidValido(local)) return local.trim();
      }
    } catch {
      // localStorage no disponible
    }
  }
  return null;
}

export interface InstantaneaCobroResuelta {
  usaSinBascula: boolean;
  costoProductoEstimado: number;
  costoDetalle: CostoDetalleInmutable;
  comisionEstimada: number;
  comisionDetalle: ComisionDetalleInmutable;
}

/**
 * Resuelve el costo y la comisión al cerrar una cotización en Por Cobrar:
 * - Preserva SIEMPRE `costoProductoEstimado` y `costoDetalle` ya congelados al cotizar (A10).
 * - Preserva `comisionEstimada` y `comisionDetalle` cuando no cambiaron ni el monto cobrado
 *   ni el especialista asignado.
 * - Solo calcula costos cuando la cotización no traía costo previo (ej. creada por `specialist`),
 *   aplicando el mismo criterio de `costTrackingMode` de Silla y el 40% saludable por defecto.
 */
export function resolverInstantaneaCobroCotizacion(params: {
  cotizacion: Pick<
    Cotizacion,
    | 'id'
    | 'servicioId'
    | 'servicioNombre'
    | 'precioCotizado'
    | 'estilistaId'
    | 'variables'
    | 'formula'
    | 'perfilExtendido'
    | 'costoProductoEstimado'
    | 'costoDetalle'
    | 'comisionEstimada'
    | 'comisionDetalle'
  >;
  precioCobrado: number;
  estilistaFinalId: string | null;
  servicio?: ServicioSalon | null;
  plantilla?: PlantillaPrecio | null;
  productos?: readonly ProductoSalon[];
  reglasComision?: readonly ReglaComision[];
  vertical?: VerticalSalon;
}): InstantaneaCobroResuelta {
  const {
    cotizacion: cot,
    precioCobrado,
    estilistaFinalId,
    servicio: srv,
    plantilla: plant,
    productos = [],
    reglasComision = [],
    vertical = 'hair_studio',
  } = params;

  const gramosGuardados =
    typeof cot.formula?.['gramosTinte'] === 'number' && cot.formula['gramosTinte'] > 0
      ? (cot.formula['gramosTinte'] as number)
      : null;

  const usaSinBascula =
    gramosGuardados !== null ||
    Boolean(cot.costoDetalle && cot.costoDetalle.gramosTinte > 0) ||
    esModoSinBasculaServicio(
      srv ?? {
        nombre: cot.servicioNombre,
        perfilExtendido: cot.perfilExtendido ?? null,
      },
      plant ?? null,
      vertical
    );

  let costoProductoEstimado: number;
  let costoDetalle: CostoDetalleInmutable;

  if (typeof cot.costoProductoEstimado === 'number' && cot.costoProductoEstimado >= 0) {
    costoProductoEstimado = Math.round(cot.costoProductoEstimado);
    costoDetalle =
      cot.costoDetalle ??
      calcularCostoProducto({
        variables: {},
        consumo: {
          usaFormulaColor: false,
          gramosTinteBase: 0,
          proporcionOxidante: 0,
          insumosFijos: costoProductoEstimado,
        },
      }).detalle;
  } else if (!usaSinBascula) {
    const consumoPlantilla = (plant?.consumo ?? {}) as ConsumoPlantillaInput;
    const insumosFijos = Math.max(0, Math.round(consumoPlantilla.insumosFijos ?? 0));
    const resCosto = calcularCostoProducto({
      variables: {},
      consumo: {
        usaFormulaColor: false,
        gramosTinteBase: 0,
        proporcionOxidante: 0,
        insumosFijos,
      },
    });
    costoProductoEstimado = resCosto.costoTotal;
    costoDetalle = resCosto.detalle;
  } else {
    const semilla = obtenerSemillaServicio({
      nombre: srv?.nombre ?? cot.servicioNombre,
      categoria: srv?.categoria,
      perfilExtendido: srv?.perfilExtendido ?? cot.perfilExtendido ?? null,
    });
    const prodPrincipalReal = productos.find((p) => {
      if (semilla.slug === 'balayage') return p.tipo === 'decolorante';
      if (semilla.slug === 'tinte-global') {
        return p.tipo === 'tinte' && !p.nombre.toLowerCase().includes('estándar');
      }
      if (semilla.slug === 'alisado-organico') {
        return p.unidad === 'ml' && p.tipo === 'tratamiento';
      }
      if (semilla.slug === 'hidratacion') {
        return p.unidad === 'g' && p.tipo === 'tratamiento';
      }
      return p.unidad === 'g';
    });
    const prodOxidanteReal = productos.find(
      (p) => p.tipo === 'oxidante' && p.unidad === 'ml'
    );
    const productoTinteUsado: ProductoSalonCostoInput = prodPrincipalReal
      ? {
          ...prodPrincipalReal,
          precioUnitario:
            calcularPrecioUnitarioProducto(prodPrincipalReal) || semilla.costoGramoBaseCop,
        }
      : {
          nombre: semilla.nombre || cot.servicioNombre,
          precioUnitario: semilla.costoGramoBaseCop,
        };
    const productoOxidanteUsado: ProductoSalonCostoInput =
      semilla.ratioPeroxido > 0
        ? prodOxidanteReal ?? {
            nombre: 'Loción Activadora / Peróxido',
            precioUnitario: semilla.costoMlPeroxidoCop,
          }
        : { nombre: 'Sin peróxido', precioUnitario: 0 };

    const consumoPlantilla = (plant?.consumo ?? {}) as ConsumoPlantillaInput;
    const gramosBase =
      typeof consumoPlantilla.gramosTinteBase === 'number'
        ? consumoPlantilla.gramosTinteBase
        : semilla.gramosBase;
    const proporcionOx =
      typeof consumoPlantilla.proporcionOxidante === 'number'
        ? consumoPlantilla.proporcionOxidante
        : semilla.ratioPeroxido;
    const insumosFijos =
      typeof consumoPlantilla.insumosFijos === 'number'
        ? Math.max(0, consumoPlantilla.insumosFijos)
        : semilla.insumosFijosCop;

    const resCosto = calcularCostoProducto({
      variables: cot.variables,
      consumo: {
        ...consumoPlantilla,
        usaFormulaColor: true,
        gramosTinteBase: gramosBase,
        proporcionOxidante: proporcionOx,
        insumosFijos,
      },
      formulaFinal:
        gramosGuardados !== null
          ? {
              componentes: [{ descripcion: cot.servicioNombre, gramos: gramosGuardados }],
              proporcion: proporcionOx,
            }
          : null,
      aplicarFactoresAFormula: gramosGuardados === null,
      productoTinte: productoTinteUsado,
      productoOxidante: productoOxidanteUsado,
    });
    costoProductoEstimado = resCosto.costoTotal;
    costoDetalle = resCosto.detalle;
  }

  const reglasEfectivas: readonly ReglaComision[] =
    reglasComision.length > 0 ? reglasComision : [REGLA_COMISION_SALUDABLE_DEFECTO];

  const mismoMonto = Math.round(precioCobrado) === Math.round(cot.precioCotizado);
  const mismoEspecialista = (estilistaFinalId ?? null) === (cot.estilistaId ?? null);

  let comisionEstimada: number;
  let comisionDetalle: ComisionDetalleInmutable;

  if (
    mismoMonto &&
    mismoEspecialista &&
    typeof cot.comisionEstimada === 'number' &&
    cot.comisionEstimada >= 0 &&
    cot.comisionDetalle
  ) {
    comisionEstimada = Math.round(cot.comisionEstimada);
    comisionDetalle = cot.comisionDetalle;
  } else {
    const resComision = calcularComisionYMargen({
      precio: Math.max(0, Math.round(precioCobrado)),
      costoProducto: costoProductoEstimado,
      reglas: reglasEfectivas,
      estilistaId: estilistaFinalId,
      servicioId: cot.servicioId ?? null,
      redondeo: plant?.redondeo ?? 1000,
    });
    comisionEstimada = resComision.comision;
    comisionDetalle = resComision.detalle;
  }

  return {
    usaSinBascula,
    costoProductoEstimado,
    costoDetalle,
    comisionEstimada,
    comisionDetalle,
  };
}

/**
 * Ejecuta el cierre operativo completo de una cotización (A1 + A10):
 * 1. Marca la cotización como `'cobrada'` preservando costos/comisión.
 * 2. Si está vinculada a una cita (`appointmentId`), marca la cita `'completed'` en `appointments`.
 * 3. Actualiza `clientas.ultima_visita` y `total_visitas` cuando hay `clientaId` (sin duplicar si el trigger de cita ya lo aplicó).
 */
export async function ejecutarCierreOperativoCobro(
  cot: Pick<Cotizacion, 'id' | 'clientaId' | 'formula' | 'perfilExtendido'> & {
    variables?: VariablesCotizacion | Record<string, unknown> | null;
  },
  opciones: {
    precioCobrado: number;
    estilistaId?: string | null;
    estilistaNombre?: string | null;
    costoProductoEstimado?: number | null;
    costoDetalle?: CostoDetalleInmutable | null;
    comisionEstimada?: number | null;
    comisionDetalle?: ComisionDetalleInmutable | null;
    appointmentId?: string | null;
  },
  client?: SupabaseClient
): Promise<{
  cotizacion: Cotizacion;
  appointmentCompleted: boolean;
  clientaVisitaActualizada: boolean;
}> {
  const supabase = obtenerClienteAutenticado(client);
  const cotizacionCobrada = await confirmarCobroCotizacion(
    cot.id,
    {
      precioCobrado: opciones.precioCobrado,
      estilistaId: opciones.estilistaId,
      estilistaNombre: opciones.estilistaNombre,
      costoProductoEstimado: opciones.costoProductoEstimado,
      costoDetalle: opciones.costoDetalle,
      comisionEstimada: opciones.comisionEstimada,
      comisionDetalle: opciones.comisionDetalle,
    },
    supabase
  );

  const appointmentIdEfectivo = esUuidValido(opciones.appointmentId)
    ? opciones.appointmentId.trim()
    : obtenerAppointmentIdDeCotizacion(cot);

  const clientaIdEfectiva = cotizacionCobrada.clientaId ?? cot.clientaId ?? null;
  let appointmentCompleted = false;
  let triggerCitaActualizoClienta = false;

  if (appointmentIdEfectivo) {
    try {
      const { data: citaPrevia } = await supabase
        .from('appointments')
        .select('id, status, clienta_id')
        .eq('id', appointmentIdEfectivo)
        .maybeSingle();

      const filaCita = citaPrevia as {
        id?: string;
        status?: string;
        clienta_id?: string | null;
      } | null;

      if (filaCita && filaCita.status !== 'completed') {
        const patchCita: Record<string, unknown> = { status: 'completed' };
        if (!filaCita.clienta_id && esUuidValido(clientaIdEfectiva)) {
          patchCita.clienta_id = clientaIdEfectiva;
        }
        const { error: errUpdateCita } = await supabase
          .from('appointments')
          .update(patchCita)
          .eq('id', appointmentIdEfectivo);

        if (!errUpdateCita) {
          appointmentCompleted = true;
          const clientaAsociadaEnCita = filaCita.clienta_id || patchCita.clienta_id;
          if (clientaAsociadaEnCita && clientaAsociadaEnCita === clientaIdEfectiva) {
            triggerCitaActualizoClienta = true;
          }
        }
      } else if (filaCita?.status === 'completed') {
        appointmentCompleted = true;
      }
    } catch {
      // No interrumpir cierre financiero si la tabla appointments no está accesible
    }
  }

  let clientaVisitaActualizada = triggerCitaActualizoClienta;
  if (esUuidValido(clientaIdEfectiva) && !triggerCitaActualizoClienta) {
    try {
      const { data: cliRow } = await supabase
        .from('clientas')
        .select('id, ultima_visita, total_visitas')
        .eq('id', clientaIdEfectiva)
        .maybeSingle();

      if (cliRow) {
        const filaCli = cliRow as {
          id: string;
          ultima_visita?: string | null;
          total_visitas?: number | null;
        };
        const ahoraIso = cotizacionCobrada.cobradoAt || new Date().toISOString();
        const previaIso = filaCli.ultima_visita ?? null;
        const ultimaVisitaNueva =
          previaIso && new Date(previaIso).getTime() > new Date(ahoraIso).getTime()
            ? previaIso
            : ahoraIso;
        const totalVisitasNuevo = Math.max(0, Number(filaCli.total_visitas ?? 0)) + 1;

        const { error: errCli } = await supabase
          .from('clientas')
          .update({
            ultima_visita: ultimaVisitaNueva,
            total_visitas: totalVisitasNuevo,
          })
          .eq('id', clientaIdEfectiva);

        if (!errCli) {
          clientaVisitaActualizada = true;
        }
      }
    } catch {
      // Continuar sin revertir cobro ya asentado
    }
  }

  limpiarVinculoCotizacionCitaLocal(cot.id);

  return {
    cotizacion: cotizacionCobrada,
    appointmentCompleted,
    clientaVisitaActualizada,
  };
}

function rowOperativaToCotizacion(
  r: Record<string, unknown>,
  organizationId: string
): Cotizacion {
  const varsRaw = (r.variables as Record<string, unknown> | null | undefined) ?? {};
  const appointmentIdEnVars =
    typeof varsRaw['__appointmentId'] === 'string' && esUuidValido(varsRaw['__appointmentId'])
      ? varsRaw['__appointmentId'].trim()
      : typeof varsRaw['appointmentId'] === 'string' && esUuidValido(varsRaw['appointmentId'])
        ? varsRaw['appointmentId'].trim()
        : null;

  const base: Cotizacion = {
    id: String(r.id),
    userId: String(r.organization_id ?? organizationId),
    clientaId: r.clienta_id ? String(r.clienta_id) : undefined,
    estilistaId: r.estilista_id ? String(r.estilista_id) : undefined,
    servicioId: r.servicio_id ? String(r.servicio_id) : undefined,
    servicioNombre: String(r.servicio_nombre ?? 'Servicio'),
    estilistaNombre: r.estilista_nombre ? String(r.estilista_nombre) : undefined,
    variables: (r.variables as VariablesCotizacion) ?? {},
    precioCalculado: Number(r.precio_cotizado ?? 0),
    precioCotizado: Number(r.precio_cotizado ?? 0),
    moneda: 'COP',
    vigenciaHasta: String(r.vigencia_hasta ?? ''),
    estado: (r.estado as EstadoCotizacion) ?? 'enviada',
    conMarcaVelli: true,
    tokenPublico: String(r.token_publico ?? ''),
    perfilExtendido: appointmentIdEnVars ? { appointmentId: appointmentIdEnVars } : {},
    createdAt: String(r.created_at ?? ''),
    updatedAt: String(r.created_at ?? ''),
  };

  return projectQuoteForRole(base, {
    organizationId,
    role: 'specialist',
    active: true,
  }) as Cotizacion;
}

/**
 * Proyección operativa en Silla para rol `specialist`: consume exclusivamente
 * la RPC `cotizaciones_operativas_silla(p_org_id)` y redacta cualquier campo de
 * costos químicos, fórmulas, comisiones o utilidad neta.
 */
export async function listarCotizacionesOperativasSilla(
  organizationId: string,
  opciones?: {
    soloPorCobrar?: boolean;
    clientaId?: string;
    client?: SupabaseClient;
  }
): Promise<Cotizacion[]> {
  if (!esUuidValido(organizationId)) return [];
  const supabase = obtenerClienteAutenticado(opciones?.client);
  const { data, error } = await supabase.rpc('cotizaciones_operativas_silla', {
    p_org_id: organizationId,
  });

  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }

  const filas = Array.isArray(data) ? data : [];
  let lista = filas.map((r) =>
    rowOperativaToCotizacion(r as Record<string, unknown>, organizationId)
  );

  if (opciones?.soloPorCobrar !== false) {
    lista = lista.filter((c) => c.estado === 'enviada');
  }
  if (opciones?.clientaId) {
    lista = lista.filter((c) => c.clientaId === opciones.clientaId);
  }
  return lista;
}

/**
 * Crea una cotización operativa en Silla para `specialist` vía RPC
 * `crear_cotizacion_operativa_silla` sin exponer costos internos ni requerir
 * permisos de lectura sobre la tabla cruda `public.cotizaciones`.
 */
export async function crearCotizacionOperativaSilla(
  organizationId: string,
  input: CrearCotizacionInput,
  client?: SupabaseClient
): Promise<Cotizacion> {
  const precioCalc = Math.round(input.precioCalculado);
  const precioCot = Math.round(input.precioCotizado);
  const motivo = input.ajusteManualMotivo?.trim() ?? '';

  if (precioCot !== precioCalc && motivo.length < 3) {
    throw new Error(
      'MOTIVO_REQUERIDO: Cuando el precio cotizado difiere del calculado por la plantilla, debes indicar un motivo (mínimo 3 caracteres).'
    );
  }

  const rawAppointmentId =
    input.appointmentId ??
    (typeof input.perfilExtendido?.['appointmentId'] === 'string'
      ? input.perfilExtendido['appointmentId']
      : typeof input.formula?.['appointmentId'] === 'string'
        ? input.formula['appointmentId']
        : null);
  const appointmentIdSeguro =
    typeof rawAppointmentId === 'string' && esUuidValido(rawAppointmentId)
      ? rawAppointmentId.trim()
      : null;

  const variablesPayload: Record<string, unknown> = {
    ...(input.variables ?? {}),
    ...(appointmentIdSeguro ? { __appointmentId: appointmentIdSeguro } : {}),
  };

  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase.rpc('crear_cotizacion_operativa_silla', {
    p_org_id: organizationId,
    p_clienta_id: input.clientaId ?? null,
    p_consulta_id: input.consultaId ?? null,
    p_estilista_id: input.estilistaId ?? null,
    p_estilista_nombre: input.estilistaNombre?.trim() || null,
    p_servicio_id: input.servicioId ?? null,
    p_plantilla_id: input.plantillaId ?? null,
    p_plantilla_version: input.plantillaVersion ?? null,
    p_servicio_nombre: input.servicioNombre.trim(),
    p_variables: variablesPayload,
    p_precio_calculado: precioCalc,
    p_precio_cotizado: precioCot,
    p_ajuste_manual_motivo: motivo || null,
    p_vigencia_hasta: input.vigenciaHasta,
    p_con_marca_velli: input.conMarcaVelli ?? true,
  });

  if (error) throw error;
  const fila = Array.isArray(data) ? data[0] : data;
  if (!fila || typeof fila !== 'object') {
    throw new Error('No se pudo crear la cotización operativa');
  }
  const proyectada = rowOperativaToCotizacion(fila as Record<string, unknown>, organizationId);
  if (appointmentIdSeguro && !proyectada.perfilExtendido?.['appointmentId']) {
    return {
      ...proyectada,
      perfilExtendido: { ...(proyectada.perfilExtendido ?? {}), appointmentId: appointmentIdSeguro },
    };
  }
  return proyectada;
}

export interface TotalesNetosCotizacionAjustada {
  precioCobradoNeto: number;
  costoInsumos: number;
  comisionNeta: number;
  utilidadNeta: number;
  deltaCobro: number;
  deltaComision: number;
  cantidadAjustes: number;
}

/**
 * Calcula los montos netos efectivos de una cotización cobrada sumando sus eventos
 * compensatorios (`cotizacion_ajustes`) sin alterar el registro histórico original (C6).
 */
export function calcularTotalesNetosCotizacionConAjustes(
  cot: Pick<
    Cotizacion,
    'id' | 'precioCotizado' | 'precioCobrado' | 'costoProductoEstimado' | 'comisionEstimada'
  >,
  ajustes: readonly Pick<
    CotizacionAjuste,
    'cotizacionId' | 'montoDeltaCop' | 'comisionDeltaCop'
  >[]
): TotalesNetosCotizacionAjustada {
  let deltaCobro = 0;
  let deltaComision = 0;
  let cantidadAjustes = 0;

  for (const aj of ajustes) {
    if (aj.cotizacionId !== cot.id) continue;
    deltaCobro += Math.round(aj.montoDeltaCop);
    deltaComision += Math.round(aj.comisionDeltaCop);
    cantidadAjustes += 1;
  }

  const cobroOriginal = Math.round(cot.precioCobrado ?? cot.precioCotizado);
  const comisionOriginal = Math.round(cot.comisionEstimada ?? 0);
  const costoInsumos = Math.max(0, Math.round(cot.costoProductoEstimado ?? 0));

  const precioCobradoNeto = Math.max(0, cobroOriginal + deltaCobro);
  const comisionNeta = Math.max(0, comisionOriginal + deltaComision);
  const utilidadNeta = precioCobradoNeto - costoInsumos - comisionNeta;

  return {
    precioCobradoNeto,
    costoInsumos,
    comisionNeta,
    utilidadNeta,
    deltaCobro,
    deltaComision,
    cantidadAjustes,
  };
}

export async function listarAjustesCotizaciones(opciones?: {
  organizationId?: string;
  cotizacionIds?: string[];
  client?: SupabaseClient;
}): Promise<CotizacionAjuste[]> {
  const supabase = obtenerClienteAutenticado(opciones?.client);
  let query = supabase
    .from('cotizacion_ajustes')
    .select('*')
    .order('created_at', { ascending: true });

  if (opciones?.organizationId) {
    query = query.eq('organization_id', opciones.organizationId);
  }
  if (opciones?.cotizacionIds && opciones.cotizacionIds.length > 0) {
    query = query.in('cotizacion_id', opciones.cotizacionIds);
  }

  const { data, error } = await query;
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToCotizacionAjuste(r as Record<string, unknown>));
}

export async function registrarAjusteCotizacion(
  input: {
    organizationId?: string;
    cotizacionId: string;
    tipoAjuste?: TipoAjusteCotizacion;
    montoDeltaCop: number;
    comisionDeltaCop?: number;
    motivo: string;
  },
  client?: SupabaseClient
): Promise<CotizacionAjuste> {
  const motivoLimpio = input.motivo.trim();
  if (motivoLimpio.length < 3) {
    throw new Error('MOTIVO_REQUERIDO: El motivo del ajuste debe tener al menos 3 caracteres.');
  }

  const supabase = obtenerClienteAutenticado(client);
  let actorId: string | null = null;
  try {
    actorId = await requerirUserId(supabase);
  } catch {
    actorId = null;
  }

  const payload: Record<string, unknown> = {
    cotizacion_id: input.cotizacionId,
    tipo_ajuste: input.tipoAjuste ?? 'correccion_cobro',
    monto_delta_cop: Math.round(input.montoDeltaCop),
    comision_delta_cop: Math.round(input.comisionDeltaCop ?? 0),
    motivo: motivoLimpio,
  };
  if (input.organizationId) {
    payload.organization_id = input.organizationId;
  }
  if (actorId) {
    payload.created_by = actorId;
  }

  const { data, error } = await supabase
    .from('cotizacion_ajustes')
    .insert(payload)
    .select('*')
    .single();
  if (error) throw error;
  return rowToCotizacionAjuste(data as Record<string, unknown>);
}

/**
 * Registra una corrección de cobro sobre una cotización ya cobrada como un evento
 * compensatorio append-only en `cotizacion_ajustes` (C6 · jamás ejecuta UPDATE en `cotizaciones`).
 */
export async function corregirCobroCotizacion(
  cotizacionId: string,
  nuevoPrecioCobrado: number,
  opcionesOClient?:
    | SupabaseClient
    | {
        motivo?: string;
        tipoAjuste?: TipoAjusteCotizacion;
        reglasComision?: readonly ReglaComision[];
        client?: SupabaseClient;
      },
  maybeClient?: SupabaseClient
): Promise<CotizacionAjuste> {
  const esOpciones =
    Boolean(opcionesOClient) &&
    typeof opcionesOClient === 'object' &&
    !('from' in opcionesOClient);

  const opciones = esOpciones
    ? (opcionesOClient as {
        motivo?: string;
        tipoAjuste?: TipoAjusteCotizacion;
        reglasComision?: readonly ReglaComision[];
        client?: SupabaseClient;
      })
    : {};

  const supabase = obtenerClienteAutenticado(
    maybeClient ?? (esOpciones ? opciones.client : (opcionesOClient as SupabaseClient | undefined))
  );

  const { data: cotRow, error: cotErr } = await supabase
    .from('cotizaciones')
    .select('*')
    .eq('id', cotizacionId)
    .single();

  if (cotErr || !cotRow) {
    throw cotErr ?? new Error('COTIZACION_NO_ENCONTRADA: No se encontró la cotización cobrada');
  }

  const filaRaw = cotRow as Record<string, unknown>;
  const cot = rowToCotizacion(filaRaw);
  const orgId = filaRaw.organization_id ? String(filaRaw.organization_id) : cot.userId;

  const ajustesPrevios = await listarAjustesCotizaciones({
    cotizacionIds: [cotizacionId],
    client: supabase,
  }).catch(() => [] as CotizacionAjuste[]);

  const netosPrevios = calcularTotalesNetosCotizacionConAjustes(cot, ajustesPrevios);
  const nuevoCobroRedondeado = Math.max(0, Math.round(nuevoPrecioCobrado));
  const montoDeltaCop = nuevoCobroRedondeado - netosPrevios.precioCobradoNeto;

  let reglasEfectivas: readonly ReglaComision[];
  if (cot.comisionDetalle) {
    reglasEfectivas = [
      {
        id: cot.comisionDetalle.reglaId,
        estilistaId: cot.estilistaId ?? null,
        servicioId: cot.servicioId ?? null,
        tipo: cot.comisionDetalle.tipo,
        valor: cot.comisionDetalle.valor,
        base: cot.comisionDetalle.base,
      },
    ];
  } else if (opciones.reglasComision && opciones.reglasComision.length > 0) {
    reglasEfectivas = opciones.reglasComision;
  } else {
    const reglasDb = await listarComisionesVigentes(supabase).catch(() => [] as ComisionSalon[]);
    reglasEfectivas = reglasDb.length > 0 ? reglasDb : [REGLA_COMISION_SALUDABLE_DEFECTO];
  }

  const comisionObjetivo = calcularComisionYMargen({
    precio: nuevoCobroRedondeado,
    costoProducto: netosPrevios.costoInsumos,
    reglas: reglasEfectivas,
    estilistaId: cot.estilistaId ?? null,
    servicioId: cot.servicioId ?? null,
  }).comision;

  const comisionDeltaCop = comisionObjetivo - netosPrevios.comisionNeta;
  const motivoFinal =
    opciones.motivo?.trim() || 'Corrección compensatoria de valor cobrado';

  return registrarAjusteCotizacion(
    {
      organizationId: orgId,
      cotizacionId,
      tipoAjuste: opciones.tipoAjuste ?? 'correccion_cobro',
      montoDeltaCop,
      comisionDeltaCop,
      motivo: motivoFinal,
    },
    supabase
  );
}

// ── 7. Libro de liquidaciones de nómina (`liquidaciones_nomina` · A12) ─────

export function extraerCotizacionesYaLiquidadas(
  liquidaciones: readonly Pick<LiquidacionNomina, 'estado' | 'cotizacionesIds'>[]
): Set<string> {
  const pagadas = new Set<string>();
  for (const liq of liquidaciones) {
    if (liq.estado === 'anulada') continue;
    for (const id of liq.cotizacionesIds) {
      if (id) pagadas.add(id);
    }
  }
  return pagadas;
}

export async function listarLiquidacionesNomina(opciones?: {
  organizationId?: string;
  estilistaId?: string;
  client?: SupabaseClient;
}): Promise<LiquidacionNomina[]> {
  const supabase = obtenerClienteAutenticado(opciones?.client);
  let query = supabase
    .from('liquidaciones_nomina')
    .select('*')
    .order('created_at', { ascending: false });

  if (opciones?.organizationId) {
    query = query.eq('organization_id', opciones.organizationId);
  }
  if (opciones?.estilistaId) {
    query = query.eq('estilista_id', opciones.estilistaId);
  }

  const { data, error } = await query;
  if (error) {
    if (esTablaInexistente(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => rowToLiquidacionNomina(r as Record<string, unknown>));
}

export async function registrarPagoLiquidacionNomina(
  input: {
    organizationId: string;
    estilistaId: string;
    periodoInicio: string;
    periodoFin: string;
    cotizacionesIds: string[];
    totalServiciosCop: number;
    totalComisionCop: number;
    notas?: string | null;
  },
  client?: SupabaseClient
): Promise<LiquidacionNomina> {
  const idsUnicos = Array.from(new Set(input.cotizacionesIds.map((x) => x.trim()).filter(Boolean)));
  if (idsUnicos.length === 0) {
    throw new Error('LIQUIDACION_VACIA: No hay servicios pendientes por liquidar.');
  }

  const supabase = obtenerClienteAutenticado(client);
  const existentes = await listarLiquidacionesNomina({
    organizationId: input.organizationId,
    estilistaId: input.estilistaId,
    client: supabase,
  });
  const yaPagadas = extraerCotizacionesYaLiquidadas(existentes);
  const solapadas = idsUnicos.filter((id) => yaPagadas.has(id));
  if (solapadas.length > 0) {
    throw new Error(
      'LIQUIDACION_DUPLICADA: Uno o más servicios seleccionados ya fueron liquidados previamente.'
    );
  }

  let actorId: string | null = null;
  try {
    actorId = await requerirUserId(supabase);
  } catch {
    actorId = null;
  }

  const ahoraIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('liquidaciones_nomina')
    .insert({
      organization_id: input.organizationId,
      estilista_id: input.estilistaId,
      periodo_inicio: input.periodoInicio,
      periodo_fin: input.periodoFin,
      cotizaciones_ids: idsUnicos,
      total_servicios_cop: Math.max(0, Math.round(input.totalServiciosCop)),
      total_comision_cop: Math.max(0, Math.round(input.totalComisionCop)),
      estado: 'pagada',
      pagado_en: ahoraIso,
      ...(actorId ? { pagado_por: actorId } : {}),
      notas: input.notas?.trim() || null,
    })
    .select('*')
    .single();

  if (error) throw error;
  return rowToLiquidacionNomina(data as Record<string, unknown>);
}

export async function anularCotizacion(
  cotizacionId: string,
  client?: SupabaseClient
): Promise<Cotizacion> {
  const supabase = obtenerClienteAutenticado(client);
  const { data, error } = await supabase
    .from('cotizaciones')
    .update({ estado: 'anulada' })
    .eq('id', cotizacionId)
    .select('*')
    .single();
  if (error) throw error;
  return rowToCotizacion(data as Record<string, unknown>);
}

export interface ResumenLiquidacionEspecialista {
  clave: string;
  estilistaId: string | null;
  nombre: string;
  telefono: string | null;
  serviciosCerrados: number;
  serviciosPendientes: number;
  serviciosPagados: number;
  totalFacturado: number;
  totalFacturadoPendiente: number;
  quimicaUtilizada: number;
  comisionTotalPeriodo: number;
  comisionPendientePagar: number;
  comisionYaPagada: number;
  utilidadSalon: number;
  margenPct: number;
  cotizacionesPendientesIds: string[];
  rangoPendienteInicioYmd: string | null;
  rangoPendienteFinYmd: string | null;
}

/**
 * Agrupa la productividad y nómina de especialistas aplicando ajustes compensatorios (`C6`)
 * y cruzando contra `liquidaciones_nomina` (`A12`) para separar lo ya pagado de lo pendiente
 * sin doble conteo al cambiar entre filtros de periodo ("Esta semana", "Este mes", "30 días").
 */
export function calcularResumenLiquidacionEspecialistas(params: {
  cotizacionesCobradasPeriodo: readonly Cotizacion[];
  estilistas: readonly Pick<EstilistaSalon, 'id' | 'nombre' | 'telefono'>[];
  ajustes?: readonly Pick<CotizacionAjuste, 'cotizacionId' | 'montoDeltaCop' | 'comisionDeltaCop'>[];
  liquidaciones?: readonly Pick<LiquidacionNomina, 'estado' | 'cotizacionesIds'>[];
}): ResumenLiquidacionEspecialista[] {
  const {
    cotizacionesCobradasPeriodo,
    estilistas,
    ajustes = [],
    liquidaciones = [],
  } = params;

  const estPorId = new Map<string, Pick<EstilistaSalon, 'id' | 'nombre' | 'telefono'>>();
  for (const e of estilistas) {
    estPorId.set(e.id, e);
  }

  const yaLiquidadas = extraerCotizacionesYaLiquidadas(liquidaciones);

  interface Acumulador {
    clave: string;
    estilistaId: string | null;
    nombre: string;
    telefono: string | null;
    serviciosCerrados: number;
    serviciosPendientes: number;
    serviciosPagados: number;
    totalFacturado: number;
    totalFacturadoPendiente: number;
    quimicaUtilizada: number;
    comisionTotalPeriodo: number;
    comisionPendientePagar: number;
    comisionYaPagada: number;
    utilidadSalon: number;
    cotizacionesPendientesIds: string[];
    fechasPendientesYmd: string[];
  }

  const grupos = new Map<string, Acumulador>();

  for (const c of cotizacionesCobradasPeriodo) {
    const estMeta = c.estilistaId ? estPorId.get(c.estilistaId) : undefined;
    const nombreResuelto =
      estMeta?.nombre || c.estilistaNombre?.trim() || 'Titular del estudio';
    const clave = c.estilistaId || `nombre:${nombreResuelto.toLowerCase()}`;

    const netos = calcularTotalesNetosCotizacionConAjustes(c, ajustes);
    const fueLiquidada = yaLiquidadas.has(c.id);

    const actual: Acumulador = grupos.get(clave) ?? {
      clave,
      estilistaId: c.estilistaId ?? null,
      nombre: nombreResuelto,
      telefono: estMeta?.telefono ?? null,
      serviciosCerrados: 0,
      serviciosPendientes: 0,
      serviciosPagados: 0,
      totalFacturado: 0,
      totalFacturadoPendiente: 0,
      quimicaUtilizada: 0,
      comisionTotalPeriodo: 0,
      comisionPendientePagar: 0,
      comisionYaPagada: 0,
      utilidadSalon: 0,
      cotizacionesPendientesIds: [],
      fechasPendientesYmd: [],
    };

    actual.serviciosCerrados += 1;
    actual.totalFacturado += netos.precioCobradoNeto;
    actual.quimicaUtilizada += netos.costoInsumos;
    actual.comisionTotalPeriodo += netos.comisionNeta;
    actual.utilidadSalon += netos.utilidadNeta;

    if (fueLiquidada) {
      actual.serviciosPagados += 1;
      actual.comisionYaPagada += netos.comisionNeta;
    } else {
      actual.serviciosPendientes += 1;
      actual.totalFacturadoPendiente += netos.precioCobradoNeto;
      actual.comisionPendientePagar += netos.comisionNeta;
      actual.cotizacionesPendientesIds.push(c.id);
      const fechaBase = fechaISODesdeValor(c.cobradoAt || c.createdAt);
      if (/^\d{4}-\d{2}-\d{2}$/.test(fechaBase)) {
        actual.fechasPendientesYmd.push(fechaBase);
      }
    }

    grupos.set(clave, actual);
  }

  return Array.from(grupos.values())
    .map((g) => {
      const ordenadas = [...g.fechasPendientesYmd].sort();
      return {
        clave: g.clave,
        estilistaId: g.estilistaId,
        nombre: g.nombre,
        telefono: g.telefono,
        serviciosCerrados: g.serviciosCerrados,
        serviciosPendientes: g.serviciosPendientes,
        serviciosPagados: g.serviciosPagados,
        totalFacturado: g.totalFacturado,
        totalFacturadoPendiente: g.totalFacturadoPendiente,
        quimicaUtilizada: g.quimicaUtilizada,
        comisionTotalPeriodo: g.comisionTotalPeriodo,
        comisionPendientePagar: g.comisionPendientePagar,
        comisionYaPagada: g.comisionYaPagada,
        utilidadSalon: g.utilidadSalon,
        margenPct:
          g.totalFacturado > 0
            ? Math.round((g.utilidadSalon / g.totalFacturado) * 100)
            : 0,
        cotizacionesPendientesIds: g.cotizacionesPendientesIds,
        rangoPendienteInicioYmd: ordenadas[0] ?? null,
        rangoPendienteFinYmd: ordenadas[ordenadas.length - 1] ?? null,
      };
    })
    .sort((a, b) => b.totalFacturado - a.totalFacturado);
}

/**
 * Puerta pública única (`/c/[token]`): valida formato UUID y consulta la RPC
 * `cotizacion_publica(p_token)` con la llave anónima (§4 de 02-diseno-cotizador.md).
 */
export async function obtenerCotizacionPublica(
  token: string | null | undefined,
  client?: Pick<SupabaseClient, 'rpc'>
): Promise<CotizacionPublica | null> {
  if (!esUuidValido(token)) return null;

  const supabase = client ?? obtenerClienteAnonimo();
  const { data, error } = await supabase.rpc('cotizacion_publica', {
    p_token: token.trim(),
  });

  if (error) {
    if (esTablaInexistente(error)) return null;
    throw error;
  }

  const fila = Array.isArray(data) ? data[0] : data;
  if (!fila || typeof fila !== 'object') return null;

  const r = fila as Record<string, unknown>;
  if (typeof r.servicio !== 'string' || typeof r.precio !== 'number') return null;

  return {
    salon: typeof r.salon === 'string' && r.salon.trim() ? r.salon.trim() : 'Tu salón',
    colorSalon: typeof r.color_salon === 'string' && r.color_salon.trim() ? r.color_salon.trim() : undefined,
    servicio: r.servicio,
    precio: r.precio,
    moneda: typeof r.moneda === 'string' ? r.moneda : 'COP',
    vigenciaHasta: String(r.vigencia_hasta),
    vigente: Boolean(r.vigente),
    conMarcaVelli: r.con_marca_velli !== false,
  };
}
