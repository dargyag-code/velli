// ══════════════════════════════════════════════════════════════════════════
// Finanzas (/reportes) · Veli · Estudio Pop
//
// Presentación de los mismos datos de siempre: pestañas, evolución de los
// ingresos por tramos en hora Bogotá, top de ventas y liquidaciones del
// periodo. Nada de aquí recalcula cobros, comisiones ni costos: reparte o
// agrupa lo que ya calcula la página, y la suma de los tramos es siempre el
// total del periodo.
// ══════════════════════════════════════════════════════════════════════════

import { fechaISODesdeValor, fechaISOEnZonaNegocio, sumarDiasISO } from '@/lib/utils';
import {
  MESES_CORTOS,
  estaEnPeriodoReportes,
  fechaInicioPeriodoReportes,
  type PeriodoReportes,
} from './periodos';

// ── Pestañas ───────────────────────────────────────────────────────────────

export type PestanaFinanzas = 'resumen' | 'servicios' | 'equipo' | 'insumos';

export const PESTANAS_FINANZAS: ReadonlyArray<{ key: PestanaFinanzas; label: string }> = [
  { key: 'resumen', label: 'Resumen' },
  { key: 'servicios', label: 'Servicios y tienda' },
  { key: 'equipo', label: 'Equipo y nómina' },
  { key: 'insumos', label: 'Insumos y rentabilidad' },
];

/** Pestaña pedida en `?pestana=`; cualquier otro valor abre el Resumen. */
export function resolverPestanaFinanzas(valor: string | null | undefined): PestanaFinanzas {
  return PESTANAS_FINANZAS.find((p) => p.key === valor)?.key ?? 'resumen';
}

// ── Evolución de ingresos ──────────────────────────────────────────────────

export interface MovimientoIngreso {
  /** Instante ISO o fecha `YYYY-MM-DD` con la que el cobro entró al periodo. */
  fechaIso: string;
  montoCop: number;
}

export interface TramoEvolucionIngresos {
  clave: string;
  etiqueta: string;
  /** Primer y último día del tramo (`YYYY-MM-DD`, Bogotá). */
  desde: string;
  hasta: string;
  totalCop: number;
}

export interface EvolucionIngresos {
  tramos: TramoEvolucionIngresos[];
  totalCop: number;
  /** Tramo con más ingresos (se destaca en Cobalto); `null` sin ingresos. */
  indicePico: number | null;
  /** Tope del eje: múltiplo redondo por encima del pico. */
  escalaCop: number;
}

const DIAS_SEMANA_CORTOS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] as const;

function ultimoDiaDelMes(fecha: string): string {
  const [anio, mes] = fecha.split('-').map(Number);
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${fecha.slice(0, 7)}-${String(dias).padStart(2, '0')}`;
}

function sumarMeses(mesIso: string, meses: number): string {
  const [anio, mes] = mesIso.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1 + meses, 1));
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`;
}

function tramo(desde: string, hasta: string, etiqueta: string): TramoEvolucionIngresos {
  return { clave: desde, etiqueta, desde, hasta, totalCop: 0 };
}

function etiquetaDias(desde: string, hasta: string): string {
  return desde === hasta ? desde.slice(8) : `${desde.slice(8)}–${hasta.slice(8)}`;
}

/**
 * Tramos del periodo:
 *   · "Esta semana": un tramo por día, de lunes a domingo.
 *   · "Este mes": tramos de 5 días (01–05 … 26–fin de mes).
 *   · "30 días": 6 tramos de 5 días que terminan hoy.
 *   · "Todo": un tramo por mes (de 6 a 12 meses; lo anterior se suma al primero).
 */
function tramosDelPeriodo(
  periodo: PeriodoReportes,
  ahora: Date,
  fechasMovimientos: readonly string[]
): TramoEvolucionIngresos[] {
  const hoy = fechaISOEnZonaNegocio(ahora);

  if (periodo === 'semana') {
    const lunes = fechaInicioPeriodoReportes('semana', ahora) ?? hoy;
    return DIAS_SEMANA_CORTOS.map((dia, i) => {
      const fecha = sumarDiasISO(lunes, i);
      return tramo(fecha, fecha, `${dia} ${fecha.slice(8)}`);
    });
  }

  if (periodo === 'mes_actual') {
    const primero = fechaInicioPeriodoReportes('mes_actual', ahora) ?? hoy;
    const ultimo = ultimoDiaDelMes(primero);
    return [0, 5, 10, 15, 20, 25].map((offset, i) => {
      const desde = sumarDiasISO(primero, offset);
      const hasta = i === 5 ? ultimo : sumarDiasISO(desde, 4);
      return tramo(desde, hasta, etiquetaDias(desde, hasta));
    });
  }

  if (periodo === 'treinta_dias') {
    const primero = fechaInicioPeriodoReportes('treinta_dias', ahora) ?? sumarDiasISO(hoy, -29);
    return [0, 1, 2, 3, 4, 5].map((i) => {
      const desde = sumarDiasISO(primero, i * 5);
      const hasta = sumarDiasISO(desde, 4);
      return tramo(desde, hasta, etiquetaDias(desde, hasta));
    });
  }

  // "Todo": meses, del más antiguo con movimientos (mínimo 6, máximo 12).
  const mesActual = hoy.slice(0, 7);
  const masAntiguo = fechasMovimientos.reduce<string | null>(
    (min, f) => (f && (!min || f < min) ? f : min),
    null
  );
  const tope = sumarMeses(mesActual, -11);
  const minimo = sumarMeses(mesActual, -5);
  let primerMes = masAntiguo ? masAntiguo.slice(0, 7) : minimo;
  if (primerMes < tope) primerMes = tope;
  if (primerMes > minimo) primerMes = minimo;
  const anioActual = mesActual.slice(0, 4);
  const tramos: TramoEvolucionIngresos[] = [];
  for (let mes = primerMes; mes <= mesActual; mes = sumarMeses(mes, 1)) {
    const nombre = MESES_CORTOS[Number(mes.slice(5, 7)) - 1];
    const etiqueta = mes.slice(0, 4) === anioActual ? nombre : `${nombre} ${mes.slice(2, 4)}`;
    tramos.push(tramo(`${mes}-01`, ultimoDiaDelMes(`${mes}-01`), etiqueta));
  }
  if (masAntiguo && masAntiguo.slice(0, 7) < primerMes) {
    tramos[0].etiqueta = `≤ ${tramos[0].etiqueta}`;
  }
  return tramos;
}

/** Tope del eje: el pico redondeado hacia arriba al medio orden de magnitud. */
export function escalaGraficaCop(maximo: number): number {
  if (!Number.isFinite(maximo) || maximo <= 0) return 0;
  const paso = 10 ** Math.floor(Math.log10(maximo)) / 2;
  return Math.ceil(maximo / paso) * paso;
}

/**
 * Reparte los ingresos del periodo (servicios cobrados y ventas de tienda) en
 * tramos de días o meses en hora Bogotá. Cada movimiento cae en un solo
 * tramo, así que la suma de los tramos es el total del periodo.
 */
export function construirEvolucionIngresos(
  periodo: PeriodoReportes,
  movimientos: readonly MovimientoIngreso[],
  ahora: Date = new Date()
): EvolucionIngresos {
  const fechas = movimientos.map((m) => fechaISODesdeValor(m.fechaIso));
  const tramos = tramosDelPeriodo(periodo, ahora, fechas);
  let totalCop = 0;

  movimientos.forEach((movimiento, i) => {
    const monto = Number.isFinite(movimiento.montoCop) ? movimiento.montoCop : 0;
    if (monto === 0) return;
    totalCop += monto;
    const fecha = fechas[i];
    // Fecha ilegible o posterior al último tramo: al último; anterior: al primero.
    let destino = tramos.length - 1;
    if (fecha && fecha < tramos[0].desde) destino = 0;
    else if (fecha) {
      const encontrado = tramos.findIndex((t) => fecha >= t.desde && fecha <= t.hasta);
      if (encontrado >= 0) destino = encontrado;
    }
    tramos[destino].totalCop += monto;
  });

  const maximo = tramos.reduce((max, t) => Math.max(max, t.totalCop), 0);
  return {
    tramos,
    totalCop,
    indicePico: maximo > 0 ? tramos.findIndex((t) => t.totalCop === maximo) : null,
    escalaCop: escalaGraficaCop(maximo),
  };
}

/**
 * Monto corto para ejes y mosaicos compactos en móvil (`DESIGN.md` §3.3):
 * `"$950"`, `"$350 mil"`, `"$1,4 M"`, `"−$350 mil"` (signo menos real U+2212 `−`).
 */
export function formatearCopCompacto(valor: number): string {
  const v = Math.round(Number.isFinite(valor) ? valor : 0);
  const signo = v < 0 ? '\u2212' : '';
  const absoluto = Math.abs(v);
  if (absoluto < 1_000) return `${signo}$${absoluto}`;
  if (absoluto < 1_000_000) {
    return `${signo}$${(Math.round(absoluto / 100) / 10).toLocaleString('es-CO')} mil`;
  }
  return `${signo}$${(Math.round(absoluto / 100_000) / 10).toLocaleString('es-CO')} M`;
}

/**
 * Formatea un monto COP completo garantizando el signo menos tipográfico real
 * U+2212 (`−`) en valores negativos (`DESIGN.md` §3.3).
 */
export function formatearCopConMenosReal(valor: number): string {
  const v = Math.round(Number.isFinite(valor) ? valor : 0);
  const signo = v < 0 ? '\u2212' : '';
  return `${signo}$${Math.abs(v).toLocaleString('es-CO')}`;
}

/**
 * Si una cifra COP formateada supera 11 caracteres en un mosaico móvil de 2
 * columnas, debe compactarse (`$12,5 M`, `$840 mil`) con el valor completo
 * accesible (`DESIGN.md` §3.3).
 */
export function debeCompactarCifraMovil(textoFormateado: string): boolean {
  return textoFormateado.trim().length > 11;
}

export interface DeltaFormateadoFinanzas {
  texto: string;
  claseColor: 'text-exito' | 'text-error' | 'text-tinta-2';
}

/**
 * Formatea un delta porcentual con `↑` / `↓` (nunca `▲` / `▼`) y color según el
 * significado del negocio (`subirEsBueno = false` para costos/gastos).
 */
export function formatearDeltaFinanzas(
  deltaPct: number | null,
  subirEsBueno = true
): DeltaFormateadoFinanzas | null {
  if (deltaPct === null || !Number.isFinite(deltaPct)) return null;
  const redondeado = Math.round(deltaPct * 10) / 10;
  if (redondeado === 0) {
    return { texto: '0 %', claseColor: 'text-tinta-2' };
  }
  const sube = redondeado > 0;
  const flecha = sube ? '↑' : '↓';
  const magnitud = Math.abs(redondeado).toLocaleString('es-CO');
  const esPositivoNegocio = subirEsBueno ? sube : !sube;
  return {
    texto: `${flecha} ${magnitud} %`,
    claseColor: esPositivoNegocio ? 'text-exito' : 'text-error',
  };
}

export interface GeometriaSparkline {
  puntosPolyline: string;
  ultimoX: number;
  ultimoY: number;
}

/**
 * Normaliza una serie numérica a coordenadas SVG para sparkline de 12 puntos
 * (`DESIGN.md` §5.7): trazo en `stroke-borde-control` y punto final en `fill-serie-1`.
 */
export function construirGeometriaSparkline(
  valores: readonly number[],
  ancho = 96,
  alto = 28
): GeometriaSparkline {
  const serie =
    valores.length >= 2
      ? valores.slice(-12)
      : valores.length === 1
        ? [valores[0], valores[0]]
        : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  const padX = 4;
  const padY = 4;
  const wUtil = Math.max(1, ancho - padX * 2);
  const hUtil = Math.max(1, alto - padY * 2);
  const min = Math.min(...serie);
  const max = Math.max(...serie);
  const rango = max - min;

  const coords = serie.map((v, idx) => {
    const x = padX + (idx / Math.max(1, serie.length - 1)) * wUtil;
    const y =
      rango === 0
        ? padY + hUtil / 2
        : padY + hUtil - ((v - min) / rango) * hUtil;
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    };
  });

  const ultimo = coords[coords.length - 1];
  return {
    puntosPolyline: coords.map((c) => `${c.x},${c.y}`).join(' '),
    ultimoX: ultimo.x,
    ultimoY: ultimo.y,
  };
}

// ── Top de ventas ──────────────────────────────────────────────────────────

export interface ItemTopVentas {
  clave: string;
  nombre: string;
  tipo: 'servicio' | 'tienda';
  totalCop: number;
}

/**
 * Servicios (facturado del periodo) y productos de tienda juntos, de mayor a
 * menor. Lo que no facturó nada no entra.
 */
export function construirTopVentas(
  servicios: readonly { servicioNombre: string; totalFacturado: number }[],
  productos: readonly { nombre: string; totalCop: number }[],
  maximo = 5
): ItemTopVentas[] {
  const items: ItemTopVentas[] = [
    ...servicios.map((s) => ({
      clave: `servicio:${s.servicioNombre.toLowerCase()}`,
      nombre: s.servicioNombre,
      tipo: 'servicio' as const,
      totalCop: s.totalFacturado,
    })),
    ...productos.map((p) => ({
      clave: `tienda:${p.nombre.toLowerCase()}`,
      nombre: p.nombre,
      tipo: 'tienda' as const,
      totalCop: p.totalCop,
    })),
  ];
  return items
    .filter((item) => item.totalCop > 0)
    .sort(
      (a, b) =>
        b.totalCop - a.totalCop ||
        (a.tipo === b.tipo ? 0 : a.tipo === 'servicio' ? -1 : 1) ||
        a.nombre.localeCompare(b.nombre, 'es')
    )
    .slice(0, maximo);
}

// ── Equipo y nómina ────────────────────────────────────────────────────────

/** Iniciales para el avatar: "Keila" → "K", "Especialista principal" → "EP". */
export function inicialesNombre(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return '?';
  return palabras
    .slice(0, 2)
    .map((p) => p.charAt(0).toLocaleUpperCase('es-CO'))
    .join('');
}

export interface LiquidacionAnterior {
  id: string;
  fechaIso: string;
  especialista: string;
  totalComisionCop: number;
  estado: 'pendiente' | 'pagada';
}

/**
 * Liquidaciones registradas dentro del periodo, de la más reciente a la más
 * antigua. Las anuladas no cuentan, igual que al separar lo pagado de lo
 * pendiente en la nómina.
 */
export function liquidacionesDelPeriodo(
  liquidaciones: readonly {
    id: string;
    estilistaId: string;
    estado: 'pendiente' | 'pagada' | 'anulada';
    totalComisionCop: number;
    pagadoEn?: string | null;
    createdAt: string;
  }[],
  estilistas: readonly { id: string; nombre: string }[],
  inicio: Date | null
): { registros: LiquidacionAnterior[]; totalCop: number } {
  const nombres = new Map(estilistas.map((e) => [e.id, e.nombre]));
  const registros: LiquidacionAnterior[] = [];
  for (const liq of liquidaciones) {
    if (liq.estado === 'anulada') continue;
    const fechaIso = liq.pagadoEn || liq.createdAt;
    if (!estaEnPeriodoReportes(fechaIso, inicio)) continue;
    registros.push({
      id: liq.id,
      fechaIso,
      especialista: nombres.get(liq.estilistaId)?.trim() || 'Especialista',
      totalComisionCop: Math.max(0, Math.round(liq.totalComisionCop)),
      estado: liq.estado,
    });
  }
  registros.sort((a, b) => b.fechaIso.localeCompare(a.fechaIso));
  return { registros, totalCop: registros.reduce((suma, r) => suma + r.totalComisionCop, 0) };
}

/** "27 nov 2026" en hora Bogotá. */
export function formatearFechaCorta(valor: string): string {
  const fecha = fechaISODesdeValor(valor);
  if (!fecha) return '';
  const [anio, mes, dia] = fecha.split('-');
  return `${dia} ${MESES_CORTOS[Number(mes) - 1] ?? mes} ${anio}`;
}
