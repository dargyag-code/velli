// ══════════════════════════════════════════════════════════════════════════
// Importador de clientes en CSV (#02) · 0 SQL y sin dependencias nuevas
//
// El navegador lee el archivo y arma la vista previa; el servidor
// (`POST /api/clientas/importar`) repite TODA la validación y la detección de
// duplicados antes de insertar. Ambos usan estas mismas funciones puras.
//
// Reglas:
//   · Delimitador `,` o `;` (Excel en español guarda con `;`), comillas
//     escapadas (`""`), saltos de línea dentro de comillas y BOM UTF-8. Si el
//     archivo no es UTF-8 válido se lee como Windows-1252 (el "CSV" clásico
//     de Excel en Windows), para no dañar tildes ni eñes.
//   · WhatsApp normalizado con `numeroWhatsApp` (+57 para celulares y fijos
//     de Colombia). Duplicados por WhatsApp dentro del archivo y contra los
//     clientes de la organización; por correo solo si la fila no trae WhatsApp.
//   · Nunca se modifica un cliente existente: los duplicados no se importan.
//   · `fecha_nacimiento` calcula la edad y deja "Cumpleaños: DD/MM" al final
//     de las notas: `clientas` no tiene columna de fecha de nacimiento (0 SQL).
//   · Las notas van al campo que la app muestra como notas del cliente
//     (`medicamentos`, "Preferencias y notas del servicio"); la columna
//     `clientas.notas` no se muestra en ninguna pantalla.
//   · Consentimiento pendiente: el importador no registra firmas. Las firmas
//     viven en `consentimientos_clienta` y cada cliente las firma en su
//     primera visita.
// ══════════════════════════════════════════════════════════════════════════

import { numeroWhatsApp } from '@/lib/whatsapp';

export const BOM_UTF8 = '﻿';
export const MAX_FILAS_IMPORTACION = 1000;
export const MAX_BYTES_ARCHIVO_CSV = 2 * 1024 * 1024;
/** Tope del cuerpo JSON que acepta el endpoint (1.000 filas caben con holgura). */
export const MAX_BYTES_SOLICITUD_IMPORTACION = 1024 * 1024;
export const MAX_LARGO_NOTAS = 500;
const MAX_LARGO_NOMBRE = 120;
const MAX_LARGO_CORREO = 254;
const MAX_LARGO_VALOR = 1000;
const EDAD_MAXIMA = 120;

/** Los clientes importados no traen firmas: su consentimiento queda pendiente. */
export const CONSENTIMIENTO_CLIENTES_IMPORTADOS = 'pendiente' as const;

// ── Campos y plantilla ─────────────────────────────────────────────────────

export type CampoImportacion =
  | 'nombre'
  | 'apellido'
  | 'whatsapp'
  | 'correo'
  | 'fecha_nacimiento'
  | 'edad'
  | 'notas';

export interface DefinicionCampoImportacion {
  campo: CampoImportacion;
  etiqueta: string;
  ayuda: string;
  obligatorio: boolean;
}

export const CAMPOS_IMPORTACION: readonly DefinicionCampoImportacion[] = [
  { campo: 'nombre', etiqueta: 'Nombre', ayuda: 'Obligatorio', obligatorio: true },
  { campo: 'apellido', etiqueta: 'Apellido', ayuda: 'Se une al nombre', obligatorio: false },
  {
    campo: 'whatsapp',
    etiqueta: 'WhatsApp',
    ayuda: 'Celular de Colombia o número con indicativo',
    obligatorio: false,
  },
  { campo: 'correo', etiqueta: 'Correo', ayuda: 'Opcional', obligatorio: false },
  {
    campo: 'fecha_nacimiento',
    etiqueta: 'Fecha de nacimiento',
    ayuda: 'DD/MM/AAAA',
    obligatorio: false,
  },
  { campo: 'edad', etiqueta: 'Edad', ayuda: 'Si no hay fecha de nacimiento', obligatorio: false },
  {
    campo: 'notas',
    etiqueta: 'Notas',
    ayuda: 'Preferencias y notas del servicio',
    obligatorio: false,
  },
];

const CAMPOS_VALIDOS: ReadonlySet<string> = new Set(CAMPOS_IMPORTACION.map((c) => c.campo));

export const COLUMNAS_PLANTILLA_CLIENTES = [
  'nombre',
  'whatsapp',
  'correo',
  'fecha_nacimiento',
  'notas',
] as const;

/**
 * Plantilla descargable: BOM UTF-8 para que Excel en Windows abra bien las
 * tildes y eñes, y `;` como separador, que es el de Excel en español.
 */
export function generarPlantillaCsvClientes(): string {
  return `${BOM_UTF8}${COLUMNAS_PLANTILLA_CLIENTES.join(';')}\r\n`;
}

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

// ── Mapeo de columnas ──────────────────────────────────────────────────────

export type MapeoColumnasImportacion = Partial<Record<CampoImportacion, number>>;
export type ValoresFilaImportacion = Partial<Record<CampoImportacion, string>>;

/** Encabezado sin tildes, en minúscula y con espacios simples: "Teléfono_Celular" → "telefono celular". */
export function normalizarEncabezadoCsv(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const SINONIMOS_CAMPO: Record<CampoImportacion, readonly string[]> = {
  nombre: [
    'nombre',
    'nombres',
    'nombre completo',
    'nombre cliente',
    'nombre del cliente',
    'cliente',
    'name',
    'full name',
    'first name',
  ],
  apellido: ['apellido', 'apellidos', 'last name', 'surname'],
  whatsapp: [
    'whatsapp',
    'whats app',
    'wa',
    'telefono',
    'tel',
    'celular',
    'cel',
    'movil',
    'numero',
    'numero celular',
    'numero de telefono',
    'phone',
    'mobile',
  ],
  correo: ['correo', 'correo electronico', 'email', 'e mail', 'mail'],
  fecha_nacimiento: [
    'fecha nacimiento',
    'fecha de nacimiento',
    'nacimiento',
    'cumpleanos',
    'cumple',
    'fecha cumpleanos',
    'birthday',
    'birthdate',
    'date of birth',
  ],
  edad: ['edad', 'age'],
  notas: [
    'notas',
    'nota',
    'observaciones',
    'observacion',
    'comentarios',
    'comentario',
    'preferencias',
    'notes',
  ],
};

/**
 * Mapeo automático por nombre de columna: primero coincidencias exactas y
 * luego encabezados que contienen el sinónimo como palabra ("Teléfono
 * celular"). Cada columna se usa una sola vez; el usuario puede corregirlo.
 */
export function mapearColumnasAutomatico(encabezados: readonly string[]): MapeoColumnasImportacion {
  const normalizados = encabezados.map(normalizarEncabezadoCsv);
  const mapeo: MapeoColumnasImportacion = {};
  const usadas = new Set<number>();

  for (const pasada of ['exacta', 'contiene'] as const) {
    for (const { campo } of CAMPOS_IMPORTACION) {
      if (mapeo[campo] !== undefined) continue;
      const sinonimos = SINONIMOS_CAMPO[campo];
      const indice = normalizados.findIndex((encabezado, i) => {
        if (usadas.has(i) || encabezado === '') return false;
        if (pasada === 'exacta') return sinonimos.includes(encabezado);
        return sinonimos.some(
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

/** Valores de cada fila de datos (sin el encabezado) según el mapeo elegido. */
export function extraerValoresFilas(
  filas: readonly (readonly string[])[],
  mapeo: MapeoColumnasImportacion
): ValoresFilaImportacion[] {
  return filas.map((fila) => {
    const valores: ValoresFilaImportacion = {};
    for (const { campo } of CAMPOS_IMPORTACION) {
      const indice = mapeo[campo];
      if (indice === undefined || indice < 0) continue;
      const valor = fila[indice];
      if (typeof valor === 'string') valores[campo] = valor;
    }
    return valores;
  });
}

// ── Normalización de valores ───────────────────────────────────────────────

function limpiarTexto(valor: string | null | undefined): string {
  return String(valor ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LARGO_VALOR);
}

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

/** WhatsApp en dígitos con indicativo (`573001234567`) o `null` si no es válido. */
export function normalizarWhatsappImportacion(valor: string | null | undefined): string | null {
  return numeroWhatsApp(valor);
}

/** Forma en que se guarda el WhatsApp importado: `+57 300 123 4567`. */
export function formatearWhatsappCliente(digitos: string): string {
  const colombia = /^57(3\d{9}|60\d{8})$/.exec(digitos);
  if (colombia) {
    const local = colombia[1];
    return `+57 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return `+${digitos}`;
}

const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizarCorreoImportacion(valor: string | null | undefined): string | null {
  const correo = limpiarTexto(valor).toLowerCase();
  if (!correo || correo.length > MAX_LARGO_CORREO || !PATRON_CORREO.test(correo)) return null;
  return correo;
}

/** Años cumplidos en `hoyYmd` por alguien nacido en `nacimientoYmd`. */
export function calcularEdadEnFecha(nacimientoYmd: string, hoyYmd: string): number {
  const [y, m, d] = nacimientoYmd.split('-').map(Number);
  const [hy, hm, hd] = hoyYmd.split('-').map(Number);
  let edad = hy - y;
  if (hm < m || (hm === m && hd < d)) edad -= 1;
  return edad;
}

/**
 * Fecha de nacimiento a `YYYY-MM-DD`. Acepta `DD/MM/AAAA` (también con `-`
 * o `.`, y año de 2 dígitos) y `AAAA-MM-DD`; ignora una hora al final. Las
 * fechas imposibles, futuras o de más de 120 años devuelven `null`.
 */
export function parsearFechaNacimiento(valor: string | null | undefined, hoyYmd: string): string | null {
  const limpio = limpiarTexto(valor).split(' ')[0] ?? '';
  if (!limpio) return null;

  let anio: number;
  let mes: number;
  let dia: number;

  const anioPrimero = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(limpio);
  const diaPrimero = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(limpio);
  if (anioPrimero) {
    anio = Number(anioPrimero[1]);
    mes = Number(anioPrimero[2]);
    dia = Number(anioPrimero[3]);
  } else if (diaPrimero) {
    dia = Number(diaPrimero[1]);
    mes = Number(diaPrimero[2]);
    anio = Number(diaPrimero[3]);
    if (diaPrimero[3].length === 2) {
      const anioHoy = Number(hoyYmd.slice(0, 4));
      const siglo = Math.floor(anioHoy / 100) * 100;
      anio = siglo + anio > anioHoy ? siglo - 100 + anio : siglo + anio;
    }
  } else {
    return null;
  }

  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }

  const ymd = `${anio}-${dosDigitos(mes)}-${dosDigitos(dia)}`;
  if (ymd > hoyYmd || calcularEdadEnFecha(ymd, hoyYmd) > EDAD_MAXIMA) return null;
  return ymd;
}

/** "Cumpleaños: DD/MM" a partir de `YYYY-MM-DD`. */
export function textoCumpleanos(nacimientoYmd: string): string {
  return `Cumpleaños: ${nacimientoYmd.slice(8, 10)}/${nacimientoYmd.slice(5, 7)}`;
}

/** Edad escrita en el archivo ("35", "35 años", "35.0"); `null` si no es válida. */
export function parsearEdad(valor: string | null | undefined): number | null {
  const coincidencia = /^(\d{1,3})(?:[.,]0+)?(?:\s*a(?:ñ|n)os?)?$/i.exec(limpiarTexto(valor));
  if (!coincidencia) return null;
  const edad = Number(coincidencia[1]);
  return edad <= EDAD_MAXIMA ? edad : null;
}

// ── Análisis de la importación ─────────────────────────────────────────────

export interface ClienteImportable {
  nombre: string;
  /** WhatsApp con indicativo, p. ej. `+57 300 123 4567`. */
  telefono: string | null;
  email: string | null;
  /** 0 = sin dato, igual que el formulario de cliente nuevo. */
  edad: number;
  /** Notas del archivo con "Cumpleaños: DD/MM" al final cuando hay fecha. */
  notas: string | null;
}

export type EstadoFilaImportacion = 'valida' | 'advertencia' | 'duplicada' | 'error';

export interface FilaImportacionAnalizada {
  /** Fila del archivo: el encabezado es la 1. */
  numeroFila: number;
  estado: EstadoFilaImportacion;
  mensajes: string[];
  cliente: ClienteImportable | null;
}

export interface ResumenImportacion {
  total: number;
  validas: number;
  advertencias: number;
  duplicadas: number;
  errores: number;
  /** Filas que se insertan: válidas + con advertencia. */
  importables: number;
}

export interface AnalisisImportacion {
  filas: FilaImportacionAnalizada[];
  clientes: ClienteImportable[];
  resumen: ResumenImportacion;
}

export interface ContactoExistente {
  telefono?: string | null;
  email?: string | null;
}

export function analizarImportacionClientes(params: {
  filas: readonly ValoresFilaImportacion[];
  existentes: readonly ContactoExistente[];
  /** "Hoy" en Bogotá (`YYYY-MM-DD`) para calcular edades. */
  hoyYmd: string;
  primeraFila?: number;
}): AnalisisImportacion {
  const telefonosExistentes = new Set<string>();
  const correosExistentes = new Set<string>();
  for (const existente of params.existentes) {
    const telefono = numeroWhatsApp(existente.telefono);
    if (telefono) telefonosExistentes.add(telefono);
    const correo = normalizarCorreoImportacion(existente.email);
    if (correo) correosExistentes.add(correo);
  }

  const telefonosArchivo = new Map<string, number>();
  const correosArchivo = new Map<string, number>();
  const primeraFila = params.primeraFila ?? 2;
  const filas: FilaImportacionAnalizada[] = [];
  const clientes: ClienteImportable[] = [];

  params.filas.forEach((valores, indice) => {
    const numeroFila = primeraFila + indice;
    const errores: string[] = [];
    const advertencias: string[] = [];

    const nombre = [limpiarTexto(valores.nombre), limpiarTexto(valores.apellido)]
      .filter(Boolean)
      .join(' ');
    if (nombre.length < 2) errores.push('Falta el nombre');
    else if (nombre.length > MAX_LARGO_NOMBRE) {
      errores.push(`El nombre supera ${MAX_LARGO_NOMBRE} caracteres`);
    }

    const whatsappEscrito = limpiarTexto(valores.whatsapp);
    const whatsapp = whatsappEscrito ? normalizarWhatsappImportacion(whatsappEscrito) : null;
    if (whatsappEscrito && !whatsapp) errores.push(`WhatsApp no válido: ${whatsappEscrito}`);

    const correoEscrito = limpiarTexto(valores.correo);
    const email = correoEscrito ? normalizarCorreoImportacion(correoEscrito) : null;
    if (correoEscrito && !email) advertencias.push(`Correo no válido, se omite: ${correoEscrito}`);

    let edad = 0;
    let cumpleanos: string | null = null;
    const fechaEscrita = limpiarTexto(valores.fecha_nacimiento);
    const nacimiento = fechaEscrita ? parsearFechaNacimiento(fechaEscrita, params.hoyYmd) : null;
    if (nacimiento) {
      edad = calcularEdadEnFecha(nacimiento, params.hoyYmd);
      cumpleanos = textoCumpleanos(nacimiento);
    } else {
      if (fechaEscrita) {
        advertencias.push(`Fecha de nacimiento no válida, se omite: ${fechaEscrita}`);
      }
      const edadEscrita = limpiarTexto(valores.edad);
      if (edadEscrita) {
        const edadLeida = parsearEdad(edadEscrita);
        if (edadLeida === null) advertencias.push(`Edad no válida, se omite: ${edadEscrita}`);
        else edad = edadLeida;
      }
    }

    let notas = limpiarTexto(valores.notas);
    if (notas.length > MAX_LARGO_NOTAS) {
      notas = notas.slice(0, MAX_LARGO_NOTAS).trim();
      advertencias.push(`Notas recortadas a ${MAX_LARGO_NOTAS} caracteres`);
    }
    const notasFinales = [notas, cumpleanos].filter(Boolean).join(' · ') || null;

    if (errores.length > 0) {
      filas.push({ numeroFila, estado: 'error', mensajes: errores, cliente: null });
      return;
    }

    let duplicado: string | null = null;
    if (whatsapp) {
      const filaPrevia = telefonosArchivo.get(whatsapp);
      if (telefonosExistentes.has(whatsapp)) duplicado = 'Ya hay un cliente con este WhatsApp';
      else if (filaPrevia !== undefined) duplicado = `WhatsApp repetido en la fila ${filaPrevia}`;
      else if (email && correosExistentes.has(email)) {
        advertencias.push('El correo ya está registrado en otro cliente');
      }
    } else {
      advertencias.push(
        email ? 'Sin WhatsApp' : 'Sin WhatsApp ni correo: no se pudo comprobar si ya existe'
      );
      const filaPrevia = email ? correosArchivo.get(email) : undefined;
      if (email && correosExistentes.has(email)) duplicado = 'Ya hay un cliente con este correo';
      else if (filaPrevia !== undefined) duplicado = `Correo repetido en la fila ${filaPrevia}`;
    }

    if (duplicado) {
      filas.push({ numeroFila, estado: 'duplicada', mensajes: [duplicado], cliente: null });
      return;
    }

    if (whatsapp) telefonosArchivo.set(whatsapp, numeroFila);
    if (email && !correosArchivo.has(email)) correosArchivo.set(email, numeroFila);

    const cliente: ClienteImportable = {
      nombre,
      telefono: whatsapp ? formatearWhatsappCliente(whatsapp) : null,
      email,
      edad,
      notas: notasFinales,
    };
    clientes.push(cliente);
    filas.push({
      numeroFila,
      estado: advertencias.length > 0 ? 'advertencia' : 'valida',
      mensajes: advertencias,
      cliente,
    });
  });

  const contar = (estado: EstadoFilaImportacion) => filas.filter((f) => f.estado === estado).length;
  const resumen: ResumenImportacion = {
    total: filas.length,
    validas: contar('valida'),
    advertencias: contar('advertencia'),
    duplicadas: contar('duplicada'),
    errores: contar('error'),
    importables: clientes.length,
  };

  return { filas, clientes, resumen };
}

// ── Servidor: solicitud y filas a insertar ─────────────────────────────────

const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SolicitudImportacionValidada =
  | { ok: true; organizationId: string; filas: ValoresFilaImportacion[] }
  | { ok: false; error: string };

/**
 * Valida el cuerpo de `POST /api/clientas/importar`: organización en formato
 * UUID y de 1 a 1.000 filas. De cada fila solo se toman los campos conocidos
 * con valor de texto; cualquier otra clave (ids, organización, firmas) se ignora.
 */
export function validarSolicitudImportacion(cuerpo: unknown): SolicitudImportacionValidada {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    return { ok: false, error: 'Solicitud inválida' };
  }
  const datos = cuerpo as { organizationId?: unknown; filas?: unknown };
  const organizationId = typeof datos.organizationId === 'string' ? datos.organizationId.trim() : '';
  if (!PATRON_UUID.test(organizationId)) {
    return { ok: false, error: 'Organización inválida' };
  }
  if (!Array.isArray(datos.filas) || datos.filas.length === 0) {
    return { ok: false, error: 'El archivo no trae clientes para importar' };
  }
  if (datos.filas.length > MAX_FILAS_IMPORTACION) {
    return {
      ok: false,
      error: `El máximo es ${MAX_FILAS_IMPORTACION.toLocaleString('es-CO')} clientes por importación`,
    };
  }

  const filas: ValoresFilaImportacion[] = [];
  for (const fila of datos.filas) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila)) {
      return { ok: false, error: 'Fila inválida en la solicitud' };
    }
    const valores: ValoresFilaImportacion = {};
    for (const [clave, valor] of Object.entries(fila as Record<string, unknown>)) {
      if (CAMPOS_VALIDOS.has(clave) && typeof valor === 'string') {
        valores[clave as CampoImportacion] = valor.slice(0, MAX_LARGO_VALOR);
      }
    }
    filas.push(valores);
  }
  return { ok: true, organizationId, filas };
}

export interface FilaNuevaClienteImportado {
  user_id: string;
  organization_id: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  edad: number;
  /** Campo que la app muestra como "Preferencias y notas del servicio". */
  medicamentos: string | null;
  total_visitas: number;
}

/**
 * Filas para `clientas`: solo clientes nuevos, con la organización y el
 * usuario que vienen de la sesión validada (nunca del archivo). Sin firmas
 * de consentimiento: quedan pendientes.
 */
export function construirFilasNuevosClientes(
  clientes: readonly ClienteImportable[],
  contexto: { userId: string; organizationId: string }
): FilaNuevaClienteImportado[] {
  return clientes.map((cliente) => ({
    user_id: contexto.userId,
    organization_id: contexto.organizationId,
    nombre: cliente.nombre,
    telefono: cliente.telefono,
    email: cliente.email,
    edad: cliente.edad,
    medicamentos: cliente.notas,
    total_visitas: 0,
  }));
}
