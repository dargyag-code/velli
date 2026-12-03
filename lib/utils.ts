/**
 * UUID v4 con la API nativa (`crypto.randomUUID`), sin dependencia externa.
 * En un contexto no seguro (la app abierta por `http://` en la red local)
 * el navegador no expone `randomUUID`; ahí se arma el mismo formato v4 con
 * `crypto.getRandomValues`, que sí está disponible.
 */
export function generateId(): string {
  const cripto = globalThis.crypto;
  if (typeof cripto.randomUUID === 'function') return cripto.randomUUID();
  const bytes = cripto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // versión 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function formatDate(dateStr: string): string {
  return formatearFechaNegocio(dateStr, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateShort(dateStr: string): string {
  return formatearFechaNegocio(dateStr, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Cantidad con la palabra en singular o plural: "1 cliente", "2 clientes",
 * "1.250 clientes". Evita los "(s)" y los "1 clientes" en la interfaz.
 */
export function contarConPlural(cantidad: number, singular: string, plural: string): string {
  return `${cantidad.toLocaleString('es-CO')} ${cantidad === 1 ? singular : plural}`;
}

export function getInitials(nombre: string): string {
  return nombre
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
}

export function getRizoColor(tipo: string): string {
  if (['1A', '1B', '1C'].includes(tipo)) return 'bg-serie-7';
  if (['2A', '2B', '2C'].includes(tipo)) return 'bg-serie-1';
  if (['3A', '3B', '3C'].includes(tipo)) return 'bg-serie-8';
  if (['4A', '4B', '4C'].includes(tipo)) return 'bg-serie-2';
  return 'bg-eje';
}

export function getRizoColorHex(tipo: string): string {
  if (['1A', '1B', '1C'].includes(tipo)) return '#369DD1';
  if (['2A', '2B', '2C'].includes(tipo)) return '#1D63DC';
  if (['3A', '3B', '3C'].includes(tipo)) return '#0F7B58';
  if (['4A', '4B', '4C'].includes(tipo)) return '#C26D00';
  return '#61605B';
}

export function getRizoLabel(tipo: string): string {
  const labels: Record<string, string> = {
    '1A': 'Liso 1A',
    '1B': 'Liso 1B',
    '1C': 'Liso 1C',
    '2A': 'Ondulado 2A',
    '2B': 'Ondulado 2B',
    '2C': 'Ondulado 2C',
    '3A': 'Rizado 3A',
    '3B': 'Rizado 3B',
    '3C': 'Rizado 3C',
    '4A': 'Afro 4A',
    '4B': 'Afro 4B',
    '4C': 'Afro 4C',
  };
  return labels[tipo] || tipo;
}

export function getTratamientoColor(tratamiento: string): string {
  const t = tratamiento.toLowerCase();
  if (t.includes('hidratac')) return 'bg-info-50 text-info border-info';
  if (t.includes('nutrici')) return 'bg-exito-50 text-exito border-exito';
  if (t.includes('reconstru') || t.includes('proteína') || t.includes('proteina')) {
    return 'bg-aviso-50 text-aviso border-aviso';
  }
  if (t.includes('repolariz')) return 'bg-neutro text-tinta border-borde-control';
  if (t.includes('mantenimiento')) return 'bg-neutro text-tinta-2 border-borde';
  return 'bg-neutro text-tinta-2 border-borde';
}

export function getTratamientoBg(tratamiento: string): string {
  const t = tratamiento.toLowerCase();
  if (t.includes('hidratac')) return '#ECF3FF';
  if (t.includes('nutrici')) return '#E1F9ED';
  if (t.includes('reconstru') || t.includes('proteína') || t.includes('proteina')) return '#FFF1E5';
  if (t.includes('repolariz')) return '#EFEEEA';
  if (t.includes('mantenimiento')) return '#EFEEEA';
  return '#EFEEEA';
}

export function getTratamientoTextColor(tratamiento: string): string {
  const t = tratamiento.toLowerCase();
  if (t.includes('hidratac')) return '#174DAA';
  if (t.includes('nutrici')) return '#005E42';
  if (t.includes('reconstru') || t.includes('proteína') || t.includes('proteina')) return '#7D4401';
  if (t.includes('repolariz')) return '#191919';
  if (t.includes('mantenimiento')) return '#61605B';
  return '#61605B';
}

export function getTratamientoBorderColor(tratamiento: string): string {
  const t = tratamiento.toLowerCase();
  if (t.includes('hidratac')) return '#174DAA';
  if (t.includes('nutrici')) return '#005E42';
  if (t.includes('reconstru') || t.includes('proteína') || t.includes('proteina')) return '#7D4401';
  if (t.includes('repolariz')) return '#86857F';
  return '#86857F';
}

export function nowISO(): string {
  return new Date().toISOString();
}

// ══════════════════════════════════════════════════════════════════════════
// Fechas del negocio · America/Bogota
//
// `toISOString().slice(0, 10)` devuelve la fecha UTC: en Bogotá (UTC−5) ya es
// "mañana" desde las 7 p. m. Toda fecha calendario de la app ("hoy",
// vigencias, periodos, registros) sale de estas funciones.
// ══════════════════════════════════════════════════════════════════════════

export const ZONA_HORARIA_NEGOCIO = 'America/Bogota';

/** Colombia no usa horario de verano: UTC−5 fijo todo el año. */
const DESFASE_BOGOTA = '-05:00';
const DESFASE_BOGOTA_MS = -5 * 60 * 60 * 1000;
const MS_POR_DIA = 86_400_000;

const PATRON_FECHA_CALENDARIO = /^(\d{4})-(\d{2})-(\d{2})$/;

type PartesFecha = Partial<Record<Intl.DateTimeFormatPartTypes, string>>;

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

function fechaDesdePartesUtc(fecha: Date): string {
  return `${fecha.getUTCFullYear()}-${dosDigitos(fecha.getUTCMonth() + 1)}-${dosDigitos(fecha.getUTCDate())}`;
}

function partesEnZonaNegocio(instante: Date, opciones: Intl.DateTimeFormatOptions): PartesFecha {
  const resultado: PartesFecha = {};
  try {
    const partes = new Intl.DateTimeFormat('en-CA', {
      ...opciones,
      timeZone: ZONA_HORARIA_NEGOCIO,
    }).formatToParts(instante);
    for (const parte of partes) resultado[parte.type] = parte.value;
  } catch {
    // Motor sin datos de zonas horarias: se usa el desfase fijo de Bogotá.
  }
  return resultado;
}

function exigirInstanteValido(instante: Date): void {
  if (Number.isNaN(instante.getTime())) {
    throw new RangeError('Fecha inválida');
  }
}

/** Fecha calendario `YYYY-MM-DD` de un instante, en la zona del negocio. */
export function fechaISOEnZonaNegocio(instante: Date = new Date()): string {
  exigirInstanteValido(instante);
  const { year, month, day } = partesEnZonaNegocio(instante, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  if (year && month && day) return `${year}-${month}-${day}`;
  return fechaDesdePartesUtc(new Date(instante.getTime() + DESFASE_BOGOTA_MS));
}

/** Hora `HH:mm` de un instante, en la zona del negocio. */
export function horaEnZonaNegocio(instante: Date = new Date()): string {
  exigirInstanteValido(instante);
  const { hour, minute } = partesEnZonaNegocio(instante, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  if (hour && minute) return `${hour}:${minute}`;
  const desplazado = new Date(instante.getTime() + DESFASE_BOGOTA_MS);
  return `${dosDigitos(desplazado.getUTCHours())}:${dosDigitos(desplazado.getUTCMinutes())}`;
}

/** Instante que corresponde a una fecha y una hora escritas en la zona del negocio. */
export function instanteDesdeFechaHoraNegocio(fecha: string, hora: string): Date {
  const horaCompleta = /^\d{2}:\d{2}$/.test(hora) ? `${hora}:00` : hora;
  return new Date(`${fecha}T${horaCompleta}${DESFASE_BOGOTA}`);
}

/**
 * Fecha calendario de un valor que llega como `YYYY-MM-DD` o como instante ISO
 * (por ejemplo `created_at`). Devuelve `''` si viene vacío o no es una fecha.
 */
export function fechaISODesdeValor(valor: string | null | undefined): string {
  if (!valor) return '';
  if (PATRON_FECHA_CALENDARIO.test(valor)) return valor;
  const instante = new Date(valor);
  return Number.isNaN(instante.getTime()) ? '' : fechaISOEnZonaNegocio(instante);
}

function partesFechaCalendario(valor: string): [number, number, number] {
  const coincidencia = PATRON_FECHA_CALENDARIO.exec(fechaISODesdeValor(valor));
  if (!coincidencia) {
    throw new RangeError('Fecha inválida');
  }
  return [Number(coincidencia[1]), Number(coincidencia[2]), Number(coincidencia[3])];
}

/** "Hoy" en la zona del negocio, como `YYYY-MM-DD`. */
export function todayISO(): string {
  return fechaISOEnZonaNegocio(new Date());
}

/** Suma días calendario a una fecha (resta si `dias` es negativo). */
export function sumarDiasISO(fecha: string, dias: number): string {
  const [y, m, d] = partesFechaCalendario(fecha);
  return fechaDesdePartesUtc(new Date(Date.UTC(y, m - 1, d + dias)));
}

/** Días calendario de `desde` a `hasta` (negativo si `hasta` es anterior). */
export function diasEntreFechasISO(desde: string, hasta: string): number {
  const [y1, m1, d1] = partesFechaCalendario(desde);
  const [y2, m2, d2] = partesFechaCalendario(hasta);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / MS_POR_DIA);
}

export function addWeeks(dateStr: string, weeks: number): string {
  return sumarDiasISO(dateStr, weeks * 7);
}

/**
 * Pinta una fecha calendario tal cual, sin moverla por la zona del
 * dispositivo, y un instante en la hora del negocio.
 */
function formatearFechaNegocio(valor: string, opciones: Intl.DateTimeFormatOptions): string {
  if (!valor) return '';
  const calendario = PATRON_FECHA_CALENDARIO.exec(valor);
  if (calendario) {
    const mediodiaUtc = Date.UTC(
      Number(calendario[1]),
      Number(calendario[2]) - 1,
      Number(calendario[3]),
      12
    );
    return new Date(mediodiaUtc).toLocaleDateString('es-ES', { ...opciones, timeZone: 'UTC' });
  }
  return new Date(valor).toLocaleDateString('es-ES', {
    ...opciones,
    timeZone: ZONA_HORARIA_NEGOCIO,
  });
}
