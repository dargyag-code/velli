// ══════════════════════════════════════════════════════════════════════════
// Medición granular de insumos y tiempo real por atención (#26)
//
// Modo opcional de Atención: el flujo rápido (descuento estimado en 1 clic)
// sigue igual. Con «+ Detallar insumos / tiempo» se eligen los insumos reales
// de `productos_salon` con su cantidad en g, ml o und. y, si se quiere, los
// minutos reales de la atención.
//
// Estas funciones puras calculan el costo exactamente como la RPC
// `registrar_medicion_atencion` (migración del Paso 5):
//   · costo unitario = round(precio_compra / presentación, 4)
//   · cantidad       = round(cantidad, 2), mayor que 0 y hasta 100.000
//   · costo de línea = round(cantidad × costo unitario) en COP enteros
// El navegador solo muestra la vista previa: el costo que queda guardado lo
// calcula la base con los precios de compra vigentes (snapshot inmutable).
// ══════════════════════════════════════════════════════════════════════════

import type { CostoDetalleInmutable } from '@/lib/cotizador/costo';

export type UnidadInsumo = 'g' | 'ml' | 'unidad';

export const MAX_INSUMOS_MEDIDOS = 40;
export const MAX_CANTIDAD_INSUMO = 100_000;
export const MAX_DURACION_REAL_MIN = 1_440;

/** Insumo que se puede medir. Sin `precioCompra` (vista de especialista) no hay costos. */
export interface InsumoMedible {
  id: string;
  nombre: string;
  marca?: string | null;
  tipo?: string | null;
  unidad: UnidadInsumo;
  presentacionCantidad: number;
  precioCompra?: number | null;
}

/** Fila que se edita en el ticket: la cantidad llega como texto ("12,5"). */
export interface LineaConsumoBorrador {
  clave: string;
  productoId: string;
  cantidadTexto: string;
}

export interface ItemConsumoMedido {
  productoId: string;
  nombre: string;
  unidad: UnidadInsumo;
  cantidad: number;
  /** COP por g, ml o unidad, con 4 decimales; `null` sin precio visible. */
  costoUnitario: number | null;
  costoTotalCop: number | null;
}

export interface ConsumoMedido {
  items: ItemConsumoMedido[];
  /** Suma en COP; `null` si algún insumo no trae precio (vista de especialista). */
  costoTotalCop: number | null;
  /** Filas con insumo o cantidad inválidos: no se guardan. */
  lineasInvalidas: number;
}

function redondear(valor: number, decimales: number): number {
  const factor = 10 ** decimales;
  return Math.round((valor + Number.EPSILON) * factor) / factor;
}

/** División entera exacta de enteros positivos seguros (sin errores de coma flotante). */
function divisionEntera(dividendo: number, divisor: number): number {
  return (dividendo - (dividendo % divisor)) / divisor;
}

export function etiquetaUnidadInsumo(unidad: UnidadInsumo): string {
  return unidad === 'unidad' ? 'und.' : unidad;
}

/** Insumos activos de `productos_salon` (vista owner/manager, con precio de compra). */
export function insumosMediblesDesdeProductos(
  productos: readonly {
    id: string;
    nombre: string;
    marca?: string | null;
    tipo?: string | null;
    unidad: UnidadInsumo;
    presentacionCantidad: number;
    precioCompra: number;
    activo?: boolean;
  }[]
): InsumoMedible[] {
  return productos
    .filter((p) => p.activo !== false && p.presentacionCantidad > 0 && !p.id.startsWith('local-'))
    .map((p) => ({
      id: p.id,
      nombre: p.nombre,
      marca: p.marca ?? null,
      tipo: p.tipo ?? null,
      unidad: p.unidad,
      presentacionCantidad: p.presentacionCantidad,
      precioCompra: p.precioCompra,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/**
 * Cantidad escrita a mano: admite coma o punto decimal ("12,5" o "12.5") con
 * hasta 2 decimales, como guarda la base. `null` si no es un número mayor
 * que 0, trae más decimales o pasa del tope.
 */
export function normalizarCantidadConsumo(valor: string | number | null | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(texto)) return null;
  const cantidad = Number(texto);
  if (!Number.isFinite(cantidad) || cantidad <= 0 || cantidad > MAX_CANTIDAD_INSUMO) return null;
  return cantidad;
}

/** Minutos reales enteros entre 1 y 1.440; vacío o inválido → `null`. */
export function normalizarDuracionReal(valor: string | number | null | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim();
  if (!/^\d{1,4}$/.test(texto)) return null;
  const minutos = Number(texto);
  return minutos >= 1 && minutos <= MAX_DURACION_REAL_MIN ? minutos : null;
}

/**
 * COP por g, ml o unidad con 4 decimales, como el snapshot de la base:
 * `round(precio_compra / presentacion_cantidad, 4)`, mitad hacia arriba.
 */
export function costoUnitarioSnapshot(
  insumo: Pick<InsumoMedible, 'precioCompra' | 'presentacionCantidad'>
): number | null {
  if (typeof insumo.precioCompra !== 'number' || !Number.isFinite(insumo.precioCompra)) return null;
  const presentacionCentesimas = Math.round(insumo.presentacionCantidad * 100);
  if (!(presentacionCentesimas > 0)) return null;
  const precio = Math.max(0, Math.round(insumo.precioCompra));
  // round(a / b) = floor((2a + b) / 2b), con a en diezmilésimas de COP.
  const dividendo = 2 * precio * 1_000_000 + presentacionCentesimas;
  if (!Number.isSafeInteger(dividendo)) return redondear(precio / insumo.presentacionCantidad, 4);
  return divisionEntera(dividendo, 2 * presentacionCentesimas) / 10_000;
}

/** `round(cantidad × costo unitario)` en COP enteros, mitad hacia arriba. */
export function costoLineaConsumo(cantidad: number, costoUnitario: number): number {
  const centesimas = Math.round(cantidad * 100);
  const diezmilesimas = Math.round(costoUnitario * 10_000);
  const producto = centesimas * diezmilesimas;
  if (!Number.isSafeInteger(producto + 500_000)) return Math.round(cantidad * costoUnitario);
  return divisionEntera(producto + 500_000, 1_000_000);
}

/**
 * Consumo medido de una atención: cada fila válida con su costo. Las filas
 * sin insumo o con cantidad inválida se cuentan aparte y no se guardan.
 */
export function calcularConsumoMedido(
  lineas: readonly Pick<LineaConsumoBorrador, 'productoId' | 'cantidadTexto'>[],
  insumos: readonly InsumoMedible[]
): ConsumoMedido {
  const porId = new Map(insumos.map((insumo) => [insumo.id, insumo]));
  const items: ItemConsumoMedido[] = [];
  let lineasInvalidas = 0;
  let costoTotal = 0;
  let costoCompleto = true;

  for (const linea of lineas) {
    const insumo = porId.get(linea.productoId);
    const cantidad = normalizarCantidadConsumo(linea.cantidadTexto);
    if (!insumo || cantidad === null) {
      if (linea.productoId || linea.cantidadTexto.trim()) lineasInvalidas += 1;
      continue;
    }
    const costoUnitario = costoUnitarioSnapshot(insumo);
    const costoTotalCop = costoUnitario === null ? null : costoLineaConsumo(cantidad, costoUnitario);
    if (costoTotalCop === null) costoCompleto = false;
    else costoTotal += costoTotalCop;
    items.push({
      productoId: insumo.id,
      nombre: insumo.nombre,
      unidad: insumo.unidad,
      cantidad,
      costoUnitario,
      costoTotalCop,
    });
  }

  return {
    items,
    costoTotalCop: items.length > 0 && costoCompleto ? costoTotal : items.length === 0 ? 0 : null,
    lineasInvalidas,
  };
}

/**
 * Detalle inmutable del costo de la cotización cuando se detallaron insumos:
 * reemplaza al estimado y queda como `fuente: 'medida'`.
 */
export function construirCostoDetalleMedido(
  consumo: Pick<ConsumoMedido, 'items'>
): CostoDetalleInmutable {
  const items = consumo.items.map((item) => ({
    tipo: 'insumo_medido' as const,
    productoId: item.productoId,
    descripcion: item.nombre,
    cantidad: item.cantidad,
    unidad: item.unidad,
    precioUnitarioCop: item.costoUnitario ?? 0,
    subtotalCop: item.costoTotalCop ?? 0,
  }));
  const total = items.reduce((suma, item) => suma + item.subtotalCop, 0);
  return {
    fuente: 'medida',
    gramosBase: 0,
    factores: { largo: 1, densidad: 1, canas: 1, total: 1 },
    gramosTinte: 0,
    proporcionOxidante: 0,
    mlOxidante: 0,
    mlOxidanteRedondeado: 0,
    costoTinte: 0,
    costoOxidante: 0,
    insumosFijos: total,
    items,
  };
}

export interface SolicitudMedicionAtencion {
  p_cotizacion_id: string;
  p_duracion_real_min: number | null;
  p_consumos: Array<{ producto_id: string; cantidad: number }>;
}

/**
 * Parámetros de `registrar_medicion_atencion`. Solo viajan ids y cantidades:
 * el costo lo calcula la base. `null` si no hay nada que registrar.
 */
export function construirSolicitudMedicion(params: {
  cotizacionId: string;
  consumo: Pick<ConsumoMedido, 'items'>;
  duracionRealMin: number | null;
}): SolicitudMedicionAtencion | null {
  const consumos = params.consumo.items
    .slice(0, MAX_INSUMOS_MEDIDOS)
    .map((item) => ({ producto_id: item.productoId, cantidad: redondear(item.cantidad, 2) }));
  if (consumos.length === 0 && params.duracionRealMin === null) return null;
  return {
    p_cotizacion_id: params.cotizacionId,
    p_duracion_real_min: params.duracionRealMin,
    p_consumos: consumos,
  };
}

// ── Cobro: el consumo medido manda sobre el estimado ───────────────────────

/** Consumo ya guardado en `cotizacion_consumos_insumos` para una atención. */
export interface ConsumoRegistrado {
  cotizacionId: string;
  items: ItemConsumoMedido[];
  costoTotalCop: number;
}

/**
 * Al cobrar, una cotización sin costo congelado (las que abre un
 * especialista) toma el costo de su consumo medido, así la comisión y la
 * utilidad salen del consumo real. Si la cotización ya trae su costo
 * (owner/manager lo congela al cotizar), no se toca (A10).
 */
export function aplicarConsumoMedidoACotizacion<
  T extends { costoProductoEstimado?: number; costoDetalle?: CostoDetalleInmutable },
>(cotizacion: T, consumo: ConsumoRegistrado | null | undefined): T {
  if (!consumo || consumo.items.length === 0) return cotizacion;
  if (typeof cotizacion.costoProductoEstimado === 'number' && cotizacion.costoProductoEstimado >= 0) {
    return cotizacion;
  }
  return {
    ...cotizacion,
    costoProductoEstimado: consumo.costoTotalCop,
    costoDetalle: construirCostoDetalleMedido(consumo),
  };
}

// ── Reportes: duración estimada vs. real ───────────────────────────────────

export interface DuracionServicioComparada {
  servicioId: string;
  nombre: string;
  atenciones: number;
  promedioEstimadoMin: number;
  promedioRealMin: number;
  diferenciaMin: number;
}

export interface ResumenDuracionReal {
  /** Atenciones cobradas con minutos reales y duración estimada del servicio. */
  atencionesMedidas: number;
  promedioEstimadoMin: number;
  promedioRealMin: number;
  /** Real − estimado: positivo si las atenciones toman más de lo previsto. */
  diferenciaMin: number;
  diferenciaPct: number;
  /** Servicios con mayor desvío absoluto, de mayor a menor. */
  servicios: DuracionServicioComparada[];
}

/**
 * Promedio de duración estimada (la del servicio) frente a la real medida en
 * las atenciones cobradas. Solo cuenta atenciones que tengan las dos.
 */
export function resumirDuracionEstimadaVsReal(
  cotizaciones: readonly {
    estado: string;
    servicioId?: string;
    servicioNombre: string;
    duracionRealMin?: number;
  }[],
  servicios: readonly { id: string; nombre: string; duracionMinutos?: number | null }[],
  maxServicios = 3
): ResumenDuracionReal {
  const duracionPorServicio = new Map(
    servicios
      .filter((s) => typeof s.duracionMinutos === 'number' && s.duracionMinutos > 0)
      .map((s) => [s.id, { nombre: s.nombre, minutos: s.duracionMinutos as number }])
  );
  const grupos = new Map<string, { nombre: string; estimado: number; real: number; n: number }>();
  let estimadoTotal = 0;
  let realTotal = 0;
  let atenciones = 0;

  for (const cot of cotizaciones) {
    if (cot.estado !== 'cobrada' || !cot.servicioId) continue;
    const real = cot.duracionRealMin;
    if (typeof real !== 'number' || real <= 0) continue;
    const estimado = duracionPorServicio.get(cot.servicioId);
    if (!estimado) continue;
    atenciones += 1;
    estimadoTotal += estimado.minutos;
    realTotal += real;
    const grupo = grupos.get(cot.servicioId) ?? {
      nombre: estimado.nombre || cot.servicioNombre,
      estimado: 0,
      real: 0,
      n: 0,
    };
    grupo.estimado += estimado.minutos;
    grupo.real += real;
    grupo.n += 1;
    grupos.set(cot.servicioId, grupo);
  }

  if (atenciones === 0) {
    return {
      atencionesMedidas: 0,
      promedioEstimadoMin: 0,
      promedioRealMin: 0,
      diferenciaMin: 0,
      diferenciaPct: 0,
      servicios: [],
    };
  }

  const promedioEstimadoMin = Math.round(estimadoTotal / atenciones);
  const promedioRealMin = Math.round(realTotal / atenciones);
  const diferenciaExacta = realTotal / atenciones - estimadoTotal / atenciones;

  const serviciosComparados = [...grupos.entries()]
    .map(([servicioId, g]) => ({
      servicioId,
      nombre: g.nombre,
      atenciones: g.n,
      promedioEstimadoMin: Math.round(g.estimado / g.n),
      promedioRealMin: Math.round(g.real / g.n),
      diferenciaMin: Math.round(g.real / g.n - g.estimado / g.n),
    }))
    .sort(
      (a, b) =>
        Math.abs(b.diferenciaMin) - Math.abs(a.diferenciaMin) || a.nombre.localeCompare(b.nombre, 'es')
    )
    .slice(0, Math.max(0, maxServicios));

  return {
    atencionesMedidas: atenciones,
    promedioEstimadoMin,
    promedioRealMin,
    diferenciaMin: Math.round(diferenciaExacta),
    diferenciaPct: Math.round((diferenciaExacta / (estimadoTotal / atenciones)) * 100),
    servicios: serviciosComparados,
  };
}
