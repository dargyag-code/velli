// ══════════════════════════════════════════════════════════════════════════
// Motor CSV compartido (#02) · sin dependencias
//
// Lo usan el importador de clientes (Paso 3) y los de servicios e insumos
// (Paso 5). Lee el CSV clásico de Excel en español:
//   · BOM UTF-8 o, si el archivo no es UTF-8 válido, Windows-1252 (tildes y
//     eñes intactas);
//   · separador `,`, `;` o tabulación, detectado en la fila de encabezados;
//   · RFC 4180: comillas dobles escapadas y saltos de línea dentro de comillas.
// ══════════════════════════════════════════════════════════════════════════

export const BOM_UTF8 = '﻿';
/** Tope del archivo que lee el navegador. */
export const MAX_BYTES_ARCHIVO_CSV = 2 * 1024 * 1024;

// ── Lectura del archivo ────────────────────────────────────────────────────

export type CodificacionCsv = 'utf-8' | 'windows-1252';
export type DelimitadorCsv = ',' | ';' | '\t';

export function quitarBom(texto: string): string {
  return texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
}

/** Texto del archivo: UTF-8 si es válido; si no, Windows-1252 (CSV clásico de Excel). */
export function decodificarArchivoCsv(bytes: Uint8Array): {
  texto: string;
  codificacion: CodificacionCsv;
} {
  try {
    const texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { texto: quitarBom(texto), codificacion: 'utf-8' };
  } catch {
    const texto = new TextDecoder('windows-1252').decode(bytes);
    return { texto: quitarBom(texto), codificacion: 'windows-1252' };
  }
}

/** Separador según la fila de encabezados (fuera de comillas); `,` si no hay ninguno. */
export function detectarDelimitadorCsv(texto: string): DelimitadorCsv {
  const conteo: Record<DelimitadorCsv, number> = { ',': 0, ';': 0, '\t': 0 };
  let enComillas = false;
  let lineaConContenido = false;

  for (const caracter of quitarBom(texto)) {
    if (caracter === '"') {
      enComillas = !enComillas;
      lineaConContenido = true;
      continue;
    }
    if (enComillas) continue;
    if (caracter === '\n' || caracter === '\r') {
      if (lineaConContenido) break;
      continue;
    }
    if (caracter === ',' || caracter === ';' || caracter === '\t') {
      conteo[caracter] += 1;
    }
    if (caracter.trim() !== '') lineaConContenido = true;
  }

  if (conteo[';'] > 0 && conteo[';'] >= conteo[','] && conteo[';'] >= conteo['\t']) return ';';
  if (conteo['\t'] > conteo[',']) return '\t';
  return ',';
}

/**
 * Parser CSV (RFC 4180): comillas dobles escapadas, separadores y saltos de
 * línea dentro de comillas, finales CRLF, LF o CR. Omite filas vacías,
 * incluidas las de solo separadores (`;;;;`) que deja Excel.
 */
export function parsearCsv(
  texto: string,
  delimitador: DelimitadorCsv = detectarDelimitadorCsv(texto)
): { delimitador: DelimitadorCsv; filas: string[][] } {
  const fuente = quitarBom(texto);
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let enComillas = false;
  let i = 0;

  const cerrarFila = () => {
    fila.push(campo);
    campo = '';
    if (fila.some((valor) => valor.trim() !== '')) filas.push(fila);
    fila = [];
  };

  while (i < fuente.length) {
    const caracter = fuente[i];

    if (enComillas) {
      if (caracter === '"') {
        if (fuente[i + 1] === '"') {
          campo += '"';
          i += 2;
        } else {
          enComillas = false;
          i += 1;
        }
        continue;
      }
      campo += caracter;
      i += 1;
      continue;
    }

    if (caracter === '"' && campo.trim() === '') {
      campo = '';
      enComillas = true;
      i += 1;
      continue;
    }
    if (caracter === delimitador) {
      fila.push(campo);
      campo = '';
      i += 1;
      continue;
    }
    if (caracter === '\r' || caracter === '\n') {
      cerrarFila();
      i += caracter === '\r' && fuente[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    campo += caracter;
    i += 1;
  }

  if (campo !== '' || fila.length > 0) cerrarFila();
  return { delimitador, filas };
}

// ── Encabezados ────────────────────────────────────────────────────────────

/** Encabezado sin tildes, en minúscula y con espacios simples: "Teléfono_Celular" → "telefono celular". */
export function normalizarEncabezadoCsv(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// ── Mapeo genérico de columnas ─────────────────────────────────────────────

export type MapeoColumnasCsv<C extends string> = Partial<Record<C, number>>;
export type ValoresFilaCsv<C extends string> = Partial<Record<C, string>>;

/**
 * Mapeo automático por sinónimos ya normalizados (`normalizarEncabezadoCsv`):
 * primero coincidencias exactas y luego encabezados que contienen el sinónimo
 * como palabra ("Precio de venta" → `precio`). Cada columna alimenta un solo
 * campo; el usuario puede corregirlo en la vista previa.
 */
export function mapearColumnasPorSinonimos<C extends string>(
  encabezados: readonly string[],
  campos: readonly C[],
  sinonimos: Readonly<Record<C, readonly string[]>>
): MapeoColumnasCsv<C> {
  const normalizados = encabezados.map(normalizarEncabezadoCsv);
  const mapeo: MapeoColumnasCsv<C> = {};
  const usadas = new Set<number>();

  for (const pasada of ['exacta', 'contiene'] as const) {
    for (const campo of campos) {
      if (mapeo[campo] !== undefined) continue;
      const lista = sinonimos[campo];
      const indice = normalizados.findIndex((encabezado, i) => {
        if (usadas.has(i) || encabezado === '') return false;
        if (pasada === 'exacta') return lista.includes(encabezado);
        return lista.some(
          (sinonimo) => sinonimo.length >= 4 && ` ${encabezado} `.includes(` ${sinonimo} `)
        );
      });
      if (indice >= 0) {
        mapeo[campo] = indice;
        usadas.add(indice);
      }
    }
  }
  return mapeo;
}

/** Valores de cada fila de datos según el mapeo elegido. */
export function extraerValoresPorMapeo<C extends string>(
  filas: readonly (readonly string[])[],
  campos: readonly C[],
  mapeo: MapeoColumnasCsv<C>
): ValoresFilaCsv<C>[] {
  return filas.map((fila) => {
    const valores: ValoresFilaCsv<C> = {};
    for (const campo of campos) {
      const indice = mapeo[campo];
      if (indice === undefined || indice < 0) continue;
      const valor = fila[indice];
      if (typeof valor === 'string') valores[campo] = valor;
    }
    return valores;
  });
}

// ── Escritura ──────────────────────────────────────────────────────────────

/** Celda escapada (RFC 4180): entre comillas si trae `;`, `,`, comillas o saltos. */
export function celdaCsv(valor: string | number): string {
  const texto = String(valor);
  return /[;,"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/**
 * Archivo para descargar: BOM UTF-8 para que Excel en Windows respete tildes y
 * eñes, `;` como separador (Excel en español) y finales CRLF.
 */
export function generarArchivoCsv(filas: readonly (readonly (string | number)[])[]): string {
  return `${BOM_UTF8}${filas.map((fila) => fila.map(celdaCsv).join(';')).join('\r\n')}\r\n`;
}

// ── Números escritos a mano en Colombia ────────────────────────────────────

function limpiarNumeroCsv(valor: string | null | undefined): string {
  return String(valor ?? '')
    .trim()
    .replace(/^cop\s*/i, '')
    .replace(/\s*cop$/i, '')
    .replace(/\$/g, '')
    .replace(/\s+/g, '');
}

/**
 * Cantidad con decimales: "1.000" (mil, como se escribe en Colombia), "1,5",
 * "0.5", "1.000,5" o "1,000.5". `null` si no es un número reconocible.
 */
export function parsearNumeroCsv(valor: string | null | undefined): number | null {
  const texto = limpiarNumeroCsv(valor);
  if (texto === '') return null;
  let normalizado: string | null = null;
  if (/^\d+$/.test(texto)) normalizado = texto;
  else if (/^\d{1,3}(\.\d{3})+$/.test(texto)) normalizado = texto.replace(/\./g, '');
  else if (/^\d{1,3}(,\d{3})+$/.test(texto)) normalizado = texto.replace(/,/g, '');
  else if (/^\d+,\d{1,2}$/.test(texto)) normalizado = texto.replace(',', '.');
  else if (/^\d+\.\d{1,2}$/.test(texto)) normalizado = texto;
  else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(texto)) {
    normalizado = texto.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(texto)) normalizado = texto.replace(/,/g, '');
  if (normalizado === null) return null;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : null;
}

/** Monto en pesos: "$45.000", "45,000", "45000 COP" → 45000 (entero). */
export function parsearMontoCopCsv(valor: string | null | undefined): number | null {
  const numero = parsearNumeroCsv(valor);
  return numero === null ? null : Math.round(numero);
}

const UNIDAD_MINUTOS = '(?:m|min|mins|minuto|minutos)';
const UNIDAD_HORAS = '(?:h|hr|hrs|hora|horas)';
const PATRON_MINUTOS = new RegExp(`^(\\d{1,4})\\s*${UNIDAD_MINUTOS}?\\.?$`);
const PATRON_RELOJ = /^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?$/;
const PATRON_HORAS_Y_MINUTOS = new RegExp(
  `^(\\d{1,2})\\s*${UNIDAD_HORAS}\\.?\\s*(?:y\\s*)?([0-5]?\\d)\\s*${UNIDAD_MINUTOS}?\\.?$`
);
const PATRON_HORAS = new RegExp(`^(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*${UNIDAD_HORAS}\\.?$`);

/**
 * Minutos enteros escritos a mano: "60", "60 min", "90 minutos", "1 h",
 * "1,5 horas", "1h30", "1:30" o "1:30:00" (hora de Excel). `null` si no se
 * reconoce.
 */
export function parsearMinutosCsv(valor: string | null | undefined): number | null {
  const texto = String(valor ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!texto) return null;

  const minutos = PATRON_MINUTOS.exec(texto);
  if (minutos) return Number(minutos[1]);

  const reloj = PATRON_RELOJ.exec(texto);
  if (reloj) return Number(reloj[1]) * 60 + Number(reloj[2]);

  const horasYMinutos = PATRON_HORAS_Y_MINUTOS.exec(texto);
  if (horasYMinutos) return Number(horasYMinutos[1]) * 60 + Number(horasYMinutos[2]);

  const horas = PATRON_HORAS.exec(texto);
  if (horas) return Math.round(Number(horas[1].replace(',', '.')) * 60);

  return null;
}
