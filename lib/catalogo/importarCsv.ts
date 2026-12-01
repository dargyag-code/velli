// ══════════════════════════════════════════════════════════════════════════
// Importador de servicios e insumos en CSV (#02 fase 2) · 0 SQL y sin dependencias
//
// Reutiliza el motor CSV del Paso 3 (`lib/csv/motor.ts`: BOM UTF-8,
// Windows-1252, `,` / `;`). El navegador arma la vista previa con estas
// funciones puras y el servidor (`POST /api/catalogo/{servicios,insumos}/
// importar`, solo owner/manager) repite TODA la validación y la detección de
// duplicados antes de insertar.
//
// Mismas reglas que el alta manual de /configuracion/precios:
//   · Lineamiento sanitario preventivo de Colombia en el nombre
//     (`validarTerminosRestringidosColombia`): un CSV no es un atajo para dar
//     de alta sustancias prohibidas.
//   · Servicios: duplicado si ya hay uno activo con el mismo nombre, sea cual
//     sea su especialidad (como el alta manual y el índice único
//     `uq_servicios_salon_nombre`). La especialidad debe estar activa en el
//     estudio; vacía = la principal. Duración en bloques de 15 min (agenda).
//   · Categoría por especialidad (#24): `categoria` es un enum genérico cuyo
//     sentido cambia por especialidad ("peinado" es pedicura en uñas), así que
//     se lee con las etiquetas de la especialidad del servicio y, vacía, se
//     deduce del nombre.
//   · Insumos: duplicado si ya hay uno activo con el mismo nombre y la misma
//     marca (o sin marca en alguno de los dos). Presentación en g, ml o und.;
//     litros y kilos se convierten. En peluquería el tipo vacío se deduce del
//     nombre para que la fórmula de color encuentre tintes y oxidantes.
//   · Nunca se modifica un servicio ni un insumo existente: los duplicados no
//     se importan, así no se tocan precios ni costos históricos.
// ══════════════════════════════════════════════════════════════════════════

import { inferirCategoriaServicio, normalizarDuracionServicioMinutos } from '@/lib/cotizador/db';
import type { CategoriaServicioDB, TipoProductoSalon } from '@/lib/cotizador/db';
import { FACTORES_CONSUMO_DEFECTO } from '@/lib/cotizador/costo';
import { validarTerminosRestringidosColombia } from '@/lib/catalogos/referenciasMercadoColombia';
import {
  ESPECIALIDADES,
  especialidadesActivas,
  etiquetaCategoriaServicio,
  nombreCategoriaServicio,
  nombreEspecialidad,
  type ContextoEspecialidades,
} from '@/lib/especialidades';
import { normalizarVerticalSalon, VERTICALES, type VerticalSalon } from '@/lib/flags/verticales';
import {
  generarArchivoCsv,
  normalizarEncabezadoCsv,
  parsearMinutosCsv,
  parsearMontoCopCsv,
  parsearNumeroCsv,
  type ValoresFilaCsv,
} from '@/lib/csv/motor';
import { etiquetaTipoInsumo, usaTiposQuimicaCapilar } from './tiposInsumo';

export const MAX_FILAS_IMPORTACION_SERVICIOS = 300;
export const MAX_FILAS_IMPORTACION_INSUMOS = 500;
/** Tope del cuerpo JSON de los endpoints (500 filas caben con holgura). */
export const MAX_BYTES_SOLICITUD_CATALOGO = 1024 * 1024;
export const PRECIO_MAXIMO_IMPORTACION_COP = 50_000_000;
export const PRESENTACION_MAXIMA_IMPORTACION = 1_000_000;
/** Largo máximo de cada valor que viaja al servidor. */
export const MAX_LARGO_VALOR_CATALOGO = 300;
const MAX_LARGO_NOMBRE_SERVICIO = 80;
const MAX_LARGO_NOMBRE_INSUMO = 120;
const MAX_LARGO_MARCA = 80;
const DURACION_MAXIMA_MIN = 720;

// ── Campos y plantillas ────────────────────────────────────────────────────

export type CampoImportacionServicio =
  | 'nombre'
  | 'especialidad'
  | 'categoria'
  | 'precio_cop'
  | 'duracion_min'
  | 'costo_insumos_cop';

export type CampoImportacionInsumo =
  | 'nombre'
  | 'marca'
  | 'tipo'
  | 'unidad'
  | 'presentacion'
  | 'costo_envase_cop';

export interface DefinicionCampoCatalogo<C extends string> {
  campo: C;
  etiqueta: string;
  ayuda: string;
  obligatorio: boolean;
}

export const CAMPOS_IMPORTACION_SERVICIOS: readonly DefinicionCampoCatalogo<CampoImportacionServicio>[] = [
  { campo: 'nombre', etiqueta: 'Nombre del servicio', ayuda: 'Obligatorio', obligatorio: true },
  {
    campo: 'especialidad',
    etiqueta: 'Especialidad',
    ayuda: 'Vacía: la principal',
    obligatorio: false,
  },
  {
    campo: 'categoria',
    etiqueta: 'Categoría',
    ayuda: 'Vacía: se deduce del nombre',
    obligatorio: false,
  },
  { campo: 'precio_cop', etiqueta: 'Precio (COP)', ayuda: 'Obligatorio', obligatorio: true },
  { campo: 'duracion_min', etiqueta: 'Duración (min)', ayuda: 'Bloques de 15 min', obligatorio: false },
  {
    campo: 'costo_insumos_cop',
    etiqueta: 'Costo de insumos (COP)',
    ayuda: 'Costo fijo por servicio',
    obligatorio: false,
  },
];

export const CAMPOS_IMPORTACION_INSUMOS: readonly DefinicionCampoCatalogo<CampoImportacionInsumo>[] = [
  { campo: 'nombre', etiqueta: 'Nombre del insumo', ayuda: 'Obligatorio', obligatorio: true },
  { campo: 'marca', etiqueta: 'Marca', ayuda: 'Opcional', obligatorio: false },
  { campo: 'tipo', etiqueta: 'Tipo', ayuda: 'Opcional', obligatorio: false },
  // Opcional: la unidad también puede venir en la presentación ("1.000 ml").
  { campo: 'unidad', etiqueta: 'Unidad', ayuda: 'g, ml o und.', obligatorio: false },
  {
    campo: 'presentacion',
    etiqueta: 'Presentación',
    ayuda: 'Contenido del envase',
    obligatorio: true,
  },
  {
    campo: 'costo_envase_cop',
    etiqueta: 'Costo del envase (COP)',
    ayuda: 'Obligatorio',
    obligatorio: true,
  },
];

export const COLUMNAS_PLANTILLA_SERVICIOS: readonly CampoImportacionServicio[] =
  CAMPOS_IMPORTACION_SERVICIOS.map((c) => c.campo);
export const COLUMNAS_PLANTILLA_INSUMOS: readonly CampoImportacionInsumo[] =
  CAMPOS_IMPORTACION_INSUMOS.map((c) => c.campo);

/** Sinónimos ya normalizados (`normalizarEncabezadoCsv`) para el mapeo automático. */
export const SINONIMOS_SERVICIO: Readonly<Record<CampoImportacionServicio, readonly string[]>> = {
  nombre: ['nombre', 'servicio', 'nombre servicio', 'nombre del servicio', 'procedimiento'],
  especialidad: ['especialidad', 'vertical', 'area', 'linea'],
  categoria: ['categoria', 'familia', 'grupo', 'tipo de servicio'],
  precio_cop: ['precio cop', 'precio', 'tarifa', 'valor', 'precio base', 'precio venta'],
  duracion_min: ['duracion min', 'duracion', 'minutos', 'tiempo', 'duracion minutos'],
  costo_insumos_cop: [
    'costo insumos cop',
    'costo insumos',
    'costo de insumos',
    'insumos',
    'costo materiales',
    'materiales',
  ],
};

export const SINONIMOS_INSUMO: Readonly<Record<CampoImportacionInsumo, readonly string[]>> = {
  nombre: ['nombre', 'insumo', 'producto', 'nombre insumo', 'nombre del insumo', 'articulo'],
  marca: ['marca', 'fabricante', 'laboratorio'],
  tipo: ['tipo', 'categoria', 'clase'],
  unidad: ['unidad', 'unidad de medida', 'medida', 'um'],
  presentacion: ['presentacion', 'contenido', 'cantidad', 'tamano', 'contenido envase'],
  costo_envase_cop: [
    'costo envase cop',
    'costo envase',
    'costo del envase',
    'costo cop',
    'costo',
    'precio',
    'precio compra',
    'precio de compra',
    'valor compra',
  ],
};

/** Plantilla descargable: BOM UTF-8 y `;`, como el importador de clientes. */
export function generarPlantillaCsvServicios(): string {
  return generarArchivoCsv([COLUMNAS_PLANTILLA_SERVICIOS]);
}

export function generarPlantillaCsvInsumos(): string {
  return generarArchivoCsv([COLUMNAS_PLANTILLA_INSUMOS]);
}

// ── Resultado del análisis ─────────────────────────────────────────────────

export type EstadoFilaCatalogo = 'valida' | 'advertencia' | 'duplicada' | 'error';

export interface FilaCatalogoAnalizada<T> {
  /** Fila del archivo: el encabezado es la 1. */
  numeroFila: number;
  estado: EstadoFilaCatalogo;
  mensajes: string[];
  valor: T | null;
}

export interface ResumenImportacionCatalogo {
  total: number;
  validas: number;
  advertencias: number;
  duplicadas: number;
  errores: number;
  /** Filas que se insertan: válidas + con advertencia. */
  importables: number;
}

export interface AnalisisImportacionCatalogo<T> {
  filas: FilaCatalogoAnalizada<T>[];
  importables: T[];
  resumen: ResumenImportacionCatalogo;
}

function limpiarTexto(valor: string | null | undefined): string {
  return String(valor ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LARGO_VALOR_CATALOGO);
}

/** Clave de duplicados: sin tildes, mayúsculas ni signos ("Corte  Fade" = "corte-fade"). */
export function claveNombreCatalogo(nombre: string): string {
  return normalizarEncabezadoCsv(nombre);
}

/** Error del lineamiento sanitario preventivo, o `null` si el texto está permitido. */
function errorLineamientoSanitario(texto: string): string | null {
  const validacion = validarTerminosRestringidosColombia(texto);
  return validacion.permitido
    ? null
    : `Bloqueado por lineamiento sanitario preventivo: ${validacion.orientacionPreventiva}`;
}

function resumir<T>(filas: readonly FilaCatalogoAnalizada<T>[]): ResumenImportacionCatalogo {
  const resumen: ResumenImportacionCatalogo = {
    total: filas.length,
    validas: 0,
    advertencias: 0,
    duplicadas: 0,
    errores: 0,
    importables: 0,
  };
  for (const fila of filas) {
    if (fila.estado === 'valida') resumen.validas += 1;
    else if (fila.estado === 'advertencia') resumen.advertencias += 1;
    else if (fila.estado === 'duplicada') resumen.duplicadas += 1;
    else resumen.errores += 1;
  }
  resumen.importables = resumen.validas + resumen.advertencias;
  return resumen;
}

function cerrarFila<T>(
  numeroFila: number,
  errores: string[],
  advertencias: string[],
  valor: T
): FilaCatalogoAnalizada<T> {
  if (errores.length > 0) {
    return { numeroFila, estado: 'error', mensajes: [...errores, ...advertencias], valor: null };
  }
  return {
    numeroFila,
    estado: advertencias.length > 0 ? 'advertencia' : 'valida',
    mensajes: advertencias,
    valor,
  };
}

function filaDuplicada<T>(numeroFila: number, mensaje: string): FilaCatalogoAnalizada<T> {
  return { numeroFila, estado: 'duplicada', mensajes: [mensaje], valor: null };
}

/** Error del nombre (vacío, largo, sin letras ni números o bloqueado), o `null`. */
function errorNombre(nombre: string, maximo: number, textoSanitario: string, falta: string): string | null {
  if (!nombre) return falta;
  if (nombre.length > maximo) return `El nombre supera ${maximo} caracteres.`;
  if (!claveNombreCatalogo(nombre)) return 'El nombre debe tener letras o números.';
  return errorLineamientoSanitario(textoSanitario);
}

// ── Palabras de una etiqueta ───────────────────────────────────────────────

const PALABRAS_VACIAS: ReadonlySet<string> = new Set([
  'a',
  'al',
  'con',
  'de',
  'del',
  'el',
  'en',
  'la',
  'las',
  'lo',
  'los',
  'o',
  'para',
  'por',
  'sin',
  'un',
  'una',
  'y',
]);

/** Palabras con significado de un texto normalizado ("Diseño de cejas" → diseno, cejas). */
function palabrasSignificativas(texto: string): string[] {
  return normalizarEncabezadoCsv(texto)
    .split(' ')
    .filter((palabra) => palabra.length >= 3 && !PALABRAS_VACIAS.has(palabra));
}

/** Raíz de 5 letras: "pestañas" y "pestaña" comparten "pesta". */
function raiz(palabra: string): string {
  return palabra.slice(0, 5);
}

/** Primera palabra del texto (en su orden) que coincide con la raíz de alguna opción. */
function opcionPorRaices<V>(
  texto: string,
  opciones: readonly { valor: V; raices: readonly string[] }[]
): V | null {
  for (const palabra of palabrasSignificativas(texto)) {
    const encontrada = opciones.find((opcion) =>
      opcion.raices.some((r) => palabra.startsWith(r) || r.startsWith(palabra))
    );
    if (encontrada) return encontrada.valor;
  }
  return null;
}

// ── Especialidad y categoría de un servicio ────────────────────────────────

const ALIAS_ESPECIALIDAD: Readonly<Record<VerticalSalon, readonly string[]>> = {
  hair_studio: ['peluqueria', 'peluqueria y color', 'cabello', 'color y peluqueria'],
  nail_bar: ['unas', 'unas y manicura', 'manicura', 'manicure', 'nails'],
  barber_studio: ['barberia', 'barber'],
  spa_estetica: ['spa', 'estetica', 'spa y estetica'],
  beauty_lounge: [
    'cejas',
    'pestanas',
    'maquillaje',
    'cejas y pestanas',
    'cejas pestanas y maquillaje',
  ],
};

/** Especialidad escrita en el archivo: su id ("nail_bar"), su nombre o un alias ("Uñas"). */
export function resolverEspecialidadImportada(texto: string | null | undefined): VerticalSalon | null {
  const clave = normalizarEncabezadoCsv(String(texto ?? ''));
  if (!clave) return null;
  for (const vertical of VERTICALES) {
    if (
      clave === normalizarEncabezadoCsv(vertical) ||
      clave === normalizarEncabezadoCsv(ESPECIALIDADES[vertical].nombre) ||
      ALIAS_ESPECIALIDAD[vertical].includes(clave)
    ) {
      return vertical;
    }
  }
  return null;
}

const VALORES_CATEGORIA_DB: readonly CategoriaServicioDB[] = [
  'color',
  'decoloracion',
  'tratamiento',
  'corte',
  'alisado',
  'rizos',
  'peinado',
  'cuero_cabelludo',
  'extensiones',
  'otro',
];

/** Textos que no nombran una categoría: se tratan como columna vacía. */
const CATEGORIAS_GENERICAS: ReadonlySet<string> = new Set([
  'otro',
  'otros',
  'otra',
  'otras',
  'general',
  'varios',
  'sin categoria',
  'ninguna',
  'na',
  'n a',
]);

/** Raíces de las etiquetas de cada categoría de la especialidad, en su orden. */
function raicesCategorias(
  especialidad: VerticalSalon
): Array<{ valor: CategoriaServicioDB; raices: string[] }> {
  return ESPECIALIDADES[especialidad].categoriasServicio.map((item) => ({
    valor: item.valor,
    raices: palabrasSignificativas(item.etiqueta).map(raiz),
  }));
}

/**
 * Categoría deducida del nombre del servicio dentro de su especialidad.
 * Peluquería usa la misma inferencia del alta manual; las demás buscan las
 * palabras de sus propias etiquetas ("Lifting de pestañas" → Pestañas /
 * lifting) y, sin coincidencia, toman la primera categoría de la especialidad,
 * la que el formulario propone al elegirla.
 */
export function inferirCategoriaPorNombre(
  nombre: string,
  especialidad: VerticalSalon
): CategoriaServicioDB {
  if (especialidad === 'hair_studio') return inferirCategoriaServicio(nombre).categoria;
  return (
    opcionPorRaices(nombre, raicesCategorias(especialidad)) ??
    ESPECIALIDADES[especialidad].categoriasServicio[0]?.valor ??
    'otro'
  );
}

/**
 * Categoría de la base para el texto del archivo, dentro de la especialidad
 * del servicio:
 *   1. Las etiquetas de esa especialidad ("Pedicura" en uñas → `peinado`).
 *   2. Vacía o genérica ("Otro", "General"): se deduce del nombre.
 *   3. Los valores de la base que esa especialidad no nombra, con su nombre
 *      neutro ("Color" en uñas → `color`). Nunca toma el nombre que una
 *      categoría tiene en otra especialidad: "Peinado" en uñas no es Pedicura.
 *   4. Si no existe en la especialidad, se deduce del nombre y se avisa.
 */
export function resolverCategoriaImportada(
  texto: string | null | undefined,
  especialidad: VerticalSalon,
  nombreServicio: string
): { categoria: CategoriaServicioDB; reconocida: boolean } {
  const textoLimpio = String(texto ?? '');
  const clave = normalizarEncabezadoCsv(textoLimpio);

  if (clave) {
    const porEtiqueta = opcionPorRaices(textoLimpio, raicesCategorias(especialidad));
    if (porEtiqueta) return { categoria: porEtiqueta, reconocida: true };
  }
  if (!clave || CATEGORIAS_GENERICAS.has(clave)) {
    return { categoria: inferirCategoriaPorNombre(nombreServicio, especialidad), reconocida: true };
  }
  for (const valor of VALORES_CATEGORIA_DB) {
    if (etiquetaCategoriaServicio(especialidad, valor) !== null) continue;
    if (
      clave === normalizarEncabezadoCsv(valor) ||
      clave === normalizarEncabezadoCsv(nombreCategoriaServicio(especialidad, valor))
    ) {
      return { categoria: valor, reconocida: true };
    }
  }
  return { categoria: inferirCategoriaPorNombre(nombreServicio, especialidad), reconocida: false };
}

/** Minutos del archivo en bloques de 15 (como la agenda); `null` fuera de 1 a 720. */
export function normalizarDuracionImportada(minutos: number | null): number | null {
  if (minutos === null || !Number.isInteger(minutos) || minutos <= 0 || minutos > DURACION_MAXIMA_MIN) {
    return null;
  }
  return normalizarDuracionServicioMinutos(minutos);
}

// ── Servicios ──────────────────────────────────────────────────────────────

export interface ServicioImportable {
  nombre: string;
  especialidad: VerticalSalon;
  categoria: CategoriaServicioDB;
  precioCop: number;
  duracionMin: number | null;
  costoInsumosCop: number;
}

export interface ServicioExistenteImportacion {
  nombre: string;
  especialidad: VerticalSalon;
  activo: boolean;
}

export function analizarImportacionServicios(params: {
  filas: readonly ValoresFilaCsv<CampoImportacionServicio>[];
  existentes: readonly ServicioExistenteImportacion[];
  contexto: ContextoEspecialidades;
}): AnalisisImportacionCatalogo<ServicioImportable> {
  const principal = normalizarVerticalSalon(params.contexto.vertical);
  const activas = especialidadesActivas(params.contexto);
  const esHibrido = activas.length > 1;

  // Nombre → especialidad del servicio activo que ya lo usa.
  const activosPorNombre = new Map<string, VerticalSalon>();
  const archivados = new Set<string>();
  for (const existente of params.existentes) {
    const clave = claveNombreCatalogo(existente.nombre);
    if (!clave) continue;
    if (!existente.activo) archivados.add(clave);
    else if (!activosPorNombre.has(clave)) activosPorNombre.set(clave, existente.especialidad);
  }
  const vistos = new Map<string, number>();
  const filas: FilaCatalogoAnalizada<ServicioImportable>[] = [];

  params.filas.forEach((valores, indice) => {
    const numeroFila = indice + 2;
    const errores: string[] = [];
    const advertencias: string[] = [];

    const nombre = limpiarTexto(valores.nombre);
    const problemaNombre = errorNombre(
      nombre,
      MAX_LARGO_NOMBRE_SERVICIO,
      nombre,
      'Falta el nombre del servicio.'
    );
    if (problemaNombre) errores.push(problemaNombre);

    const textoEspecialidad = limpiarTexto(valores.especialidad);
    let especialidad: VerticalSalon = principal;
    if (textoEspecialidad) {
      const resuelta = resolverEspecialidadImportada(textoEspecialidad);
      if (!resuelta) {
        errores.push(`Especialidad «${textoEspecialidad}» no reconocida.`);
      } else if (!activas.includes(resuelta)) {
        errores.push(
          `${nombreEspecialidad(resuelta)} no está activa en tu estudio: actívala en Configuración o cambia la fila.`
        );
      } else {
        especialidad = resuelta;
      }
    } else if (esHibrido) {
      advertencias.push(`Sin especialidad: queda en ${nombreEspecialidad(principal)}.`);
    }

    const textoCategoria = limpiarTexto(valores.categoria);
    const { categoria, reconocida } = resolverCategoriaImportada(textoCategoria, especialidad, nombre);
    if (!reconocida) {
      advertencias.push(
        `Categoría «${textoCategoria}» no existe en ${nombreEspecialidad(especialidad)}: queda como «${nombreCategoriaServicio(especialidad, categoria)}».`
      );
    }

    const textoPrecio = limpiarTexto(valores.precio_cop);
    const precioCop = parsearMontoCopCsv(textoPrecio);
    if (!textoPrecio) errores.push('Falta el precio.');
    else if (precioCop === null || precioCop <= 0) errores.push(`Precio «${textoPrecio}» inválido.`);
    else if (precioCop > PRECIO_MAXIMO_IMPORTACION_COP) errores.push('El precio supera $50.000.000.');

    const textoDuracion = limpiarTexto(valores.duracion_min);
    let duracionMin: number | null = null;
    if (textoDuracion) {
      const minutos = parsearMinutosCsv(textoDuracion);
      const enBloques = normalizarDuracionImportada(minutos);
      if (enBloques === null) {
        advertencias.push(
          `Duración «${textoDuracion}» no válida (de 15 a ${DURACION_MAXIMA_MIN} min): queda sin duración.`
        );
      } else {
        duracionMin = enBloques;
        if (enBloques !== minutos) {
          advertencias.push(`Duración ajustada a ${enBloques} min: la agenda usa bloques de 15 min.`);
        }
      }
    }

    const textoCosto = limpiarTexto(valores.costo_insumos_cop);
    let costoInsumosCop = 0;
    if (textoCosto) {
      const costo = parsearMontoCopCsv(textoCosto);
      if (costo === null || costo < 0 || costo > PRECIO_MAXIMO_IMPORTACION_COP) {
        errores.push(`Costo de insumos «${textoCosto}» inválido.`);
      } else {
        costoInsumosCop = costo;
        if (precioCop !== null && precioCop > 0 && costo >= precioCop) {
          advertencias.push('El costo de insumos iguala o supera el precio: el servicio no deja utilidad.');
        }
      }
    }

    if (errores.length === 0) {
      const clave = claveNombreCatalogo(nombre);
      const especialidadExistente = activosPorNombre.get(clave);
      if (especialidadExistente) {
        filas.push(
          filaDuplicada(
            numeroFila,
            esHibrido
              ? `Ya existe en tu catálogo (${nombreEspecialidad(especialidadExistente)}): no se modifica.`
              : 'Ya existe en tu catálogo: no se modifica.'
          )
        );
        return;
      }
      const filaPrevia = vistos.get(clave);
      if (filaPrevia !== undefined) {
        filas.push(filaDuplicada(numeroFila, `Se repite en el archivo (fila ${filaPrevia}).`));
        return;
      }
      vistos.set(clave, numeroFila);
      if (archivados.has(clave)) {
        advertencias.push('Había un servicio archivado con este nombre: se crea uno nuevo activo.');
      }
    }

    filas.push(
      cerrarFila(numeroFila, errores, advertencias, {
        nombre,
        especialidad,
        categoria,
        precioCop: precioCop ?? 0,
        duracionMin,
        costoInsumosCop,
      })
    );
  });

  return {
    filas,
    importables: filas.flatMap((f) => (f.valor ? [f.valor] : [])),
    resumen: resumir(filas),
  };
}

// ── Insumos: unidad y presentación ─────────────────────────────────────────

export type UnidadImportada = 'g' | 'ml' | 'unidad';

const ALIAS_UNIDAD: Readonly<Record<UnidadImportada, readonly string[]>> = {
  g: ['g', 'gr', 'grs', 'gramo', 'gramos'],
  ml: ['ml', 'mililitro', 'mililitros', 'cc'],
  unidad: ['und', 'unid', 'ud', 'uds', 'unidad', 'unidades', 'u', 'un', 'pieza', 'piezas', 'par', 'pares'],
};

/** Litros y kilos: se guardan en ml y g. */
const ALIAS_UNIDAD_MAYOR: Readonly<Record<'ml' | 'g', readonly string[]>> = {
  ml: ['l', 'lt', 'lts', 'litro', 'litros'],
  g: ['kg', 'kgs', 'kilo', 'kilos', 'kilogramo', 'kilogramos'],
};

interface UnidadLeida {
  unidad: UnidadImportada;
  /** 1 en g, ml y und.; 1.000 para litros y kilos. */
  factor: number;
}

function leerUnidad(texto: string | null | undefined): UnidadLeida | null {
  const clave = normalizarEncabezadoCsv(String(texto ?? ''));
  if (!clave) return null;
  for (const unidad of ['g', 'ml', 'unidad'] as const) {
    if (ALIAS_UNIDAD[unidad].includes(clave)) return { unidad, factor: 1 };
  }
  for (const unidad of ['ml', 'g'] as const) {
    if (ALIAS_UNIDAD_MAYOR[unidad].includes(clave)) return { unidad, factor: 1000 };
  }
  return null;
}

/** "g", "gramos", "ml", "cc", "L", "kg", "und.", "unidades" → unidad de la base. */
export function resolverUnidadImportada(texto: string | null | undefined): UnidadImportada | null {
  return leerUnidad(texto)?.unidad ?? null;
}

export interface PresentacionImportada {
  /** Contenido en la unidad de la base (1 L → 1.000 ml); `null` si no es un número. */
  cantidad: number | null;
  /** Unidad escrita junto al número, ya en g, ml o und.; `null` si no trae o no se reconoce. */
  unidad: UnidadImportada | null;
  /** Lo que venía después del número ("ml", "litros"), o `null`. */
  unidadEscrita: string | null;
  /** `true` si venía en litros o kilos y se convirtió. */
  convertida: boolean;
}

/** "1000 ml", "1.000ml" o "1 L" → contenido y unidad escrita junto a la presentación. */
export function separarPresentacionImportada(texto: string | null | undefined): PresentacionImportada {
  const limpio = limpiarTexto(texto);
  const coincidencia = limpio.match(/^([\d.,]+)\s*([a-zA-Z]+)\.?$/);
  if (!coincidencia) {
    return { cantidad: parsearNumeroCsv(limpio), unidad: null, unidadEscrita: null, convertida: false };
  }
  const numero = parsearNumeroCsv(coincidencia[1]);
  const leida = leerUnidad(coincidencia[2]);
  return {
    cantidad: numero === null ? null : numero * (leida?.factor ?? 1),
    unidad: leida?.unidad ?? null,
    unidadEscrita: coincidencia[2],
    convertida: (leida?.factor ?? 1) !== 1,
  };
}

// ── Insumos: tipo ──────────────────────────────────────────────────────────

const ALIAS_TIPO_QUIMICA: Readonly<Record<Exclude<TipoProductoSalon, 'otro'>, readonly string[]>> = {
  tinte: ['tinte', 'tintes', 'color', 'coloracion', 'colorante'],
  oxidante: ['oxidante', 'oxidantes', 'oxidante revelador', 'peroxido', 'revelador', 'agua oxigenada'],
  decolorante: ['decolorante', 'decolorantes', 'polvo decolorante', 'aclarante'],
  matizador: ['matizador', 'matizadores', 'matizador toner', 'matiz', 'toner', 'tonalizador'],
  tratamiento: [
    'tratamiento',
    'tratamientos',
    'tratamiento plex',
    'plex',
    'mascarilla',
    'ampolla',
    'keratina',
    'reconstructor',
  ],
};

const ALIAS_TIPO_OPERATIVO: Readonly<Record<'tratamiento' | 'otro' | 'oxidante' | 'tinte', readonly string[]>> =
  {
    tratamiento: ['insumo principal', 'principal', 'insumo'],
    otro: ['kit', 'kits', 'desechable', 'desechables', 'kit desechables', 'otro', 'otros', 'otro insumo'],
    oxidante: ['preparador', 'preparadores', 'solucion', 'preparador solucion'],
    tinte: ['gel', 'geles', 'pigmento', 'pigmentos', 'gel pigmento'],
  };

/**
 * Raíces para deducir el tipo químico desde el nombre ("Oxidante 20 vol",
 * "Polvo decolorante"). Gana la primera palabra del nombre que coincida.
 */
const RAICES_TIPO_QUIMICA: ReadonlyArray<{ valor: TipoProductoSalon; raices: readonly string[] }> = [
  { valor: 'decolorante', raices: ['decolor', 'aclarant'] },
  { valor: 'oxidante', raices: ['oxidant', 'revelad', 'peroxid', 'oxigenad', 'develop'] },
  { valor: 'matizador', raices: ['matiz', 'toner', 'tonaliz'] },
  { valor: 'tinte', raices: ['tinte', 'colorac', 'colorant'] },
  {
    valor: 'tratamiento',
    raices: ['tratamient', 'mascarill', 'ampoll', 'keratin', 'plex', 'reconstruct', 'hidratant', 'nutritiv'],
  },
];

function tipoPorAlias<T extends TipoProductoSalon>(
  clave: string,
  alias: Readonly<Record<T, readonly string[]>>
): T | null {
  for (const [tipo, lista] of Object.entries(alias) as Array<[T, readonly string[]]>) {
    if (lista.includes(clave)) return tipo;
  }
  return null;
}

/** Tipo químico deducido del nombre del insumo, o `null` si no se reconoce. */
export function inferirTipoInsumoPorNombre(nombre: string): TipoProductoSalon | null {
  for (const palabra of palabrasSignificativas(nombre)) {
    const encontrado = RAICES_TIPO_QUIMICA.find((opcion) =>
      opcion.raices.some((r) => palabra.startsWith(r))
    );
    if (encontrado) return encontrado.valor;
  }
  return null;
}

/**
 * Tipo de la base para el texto del archivo. Con peluquería se leen los tipos
 * químicos y, vacío, se deduce del nombre (si no, «Otro insumo»). Sin
 * peluquería se leen los nombres operativos del formulario («Gel / pigmento»)
 * y, vacío, queda como «Insumo principal», el valor del alta manual.
 */
export function resolverTipoInsumoImportado(
  texto: string | null | undefined,
  opciones: { quimicaCapilar: boolean; nombre?: string }
): { tipo: TipoProductoSalon; reconocido: boolean } {
  const clave = normalizarEncabezadoCsv(String(texto ?? ''));
  const porNombre = () => (opciones.nombre ? inferirTipoInsumoPorNombre(opciones.nombre) : null);

  if (opciones.quimicaCapilar) {
    const otro = ALIAS_TIPO_OPERATIVO.otro.includes(clave);
    if (!clave) return { tipo: porNombre() ?? 'otro', reconocido: true };
    if (otro) return { tipo: 'otro', reconocido: true };
    const tipo = tipoPorAlias(clave, ALIAS_TIPO_QUIMICA);
    return tipo ? { tipo, reconocido: true } : { tipo: porNombre() ?? 'otro', reconocido: false };
  }

  if (!clave) return { tipo: 'tratamiento', reconocido: true };
  const tipo = tipoPorAlias(clave, ALIAS_TIPO_OPERATIVO) ?? tipoPorAlias(clave, ALIAS_TIPO_QUIMICA);
  return tipo ? { tipo, reconocido: true } : { tipo: 'tratamiento', reconocido: false };
}

// ── Insumos: análisis ──────────────────────────────────────────────────────

export interface InsumoImportable {
  nombre: string;
  marca: string | null;
  tipo: TipoProductoSalon;
  unidad: UnidadImportada;
  presentacionCantidad: number;
  precioCompraCop: number;
}

export interface InsumoExistenteImportacion {
  nombre: string;
  marca?: string | null;
  activo: boolean;
}

interface MarcaRegistrada {
  /** Marca normalizada; '' = sin marca. */
  clave: string;
  texto: string | null;
  fila?: number;
}

/** Misma marca, o sin marca en alguno de los dos: es el mismo insumo. */
function marcaCoincidente(
  registradas: readonly MarcaRegistrada[] | undefined,
  marca: string
): MarcaRegistrada | null {
  return registradas?.find((r) => r.clave === marca || r.clave === '' || marca === '') ?? null;
}

function registrarMarca(
  mapa: Map<string, MarcaRegistrada[]>,
  nombre: string,
  marca: MarcaRegistrada
): void {
  const lista = mapa.get(nombre);
  if (lista) lista.push(marca);
  else mapa.set(nombre, [marca]);
}

function textoCantidad(cantidad: number): string {
  return cantidad.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

export function analizarImportacionInsumos(params: {
  filas: readonly ValoresFilaCsv<CampoImportacionInsumo>[];
  existentes: readonly InsumoExistenteImportacion[];
  contexto: ContextoEspecialidades;
}): AnalisisImportacionCatalogo<InsumoImportable> {
  const quimicaCapilar = usaTiposQuimicaCapilar(params.contexto);
  const activos = new Map<string, MarcaRegistrada[]>();
  const archivados = new Map<string, MarcaRegistrada[]>();
  for (const existente of params.existentes) {
    const clave = claveNombreCatalogo(existente.nombre);
    if (!clave) continue;
    const marca = limpiarTexto(existente.marca);
    registrarMarca(existente.activo ? activos : archivados, clave, {
      clave: normalizarEncabezadoCsv(marca),
      texto: marca || null,
    });
  }
  const vistos = new Map<string, MarcaRegistrada[]>();
  const filas: FilaCatalogoAnalizada<InsumoImportable>[] = [];

  params.filas.forEach((valores, indice) => {
    const numeroFila = indice + 2;
    const errores: string[] = [];
    const advertencias: string[] = [];

    const nombre = limpiarTexto(valores.nombre);
    const marcaTexto = limpiarTexto(valores.marca);
    const marca = marcaTexto ? marcaTexto.slice(0, MAX_LARGO_MARCA).trim() : null;
    const problemaNombre = errorNombre(
      nombre,
      MAX_LARGO_NOMBRE_INSUMO,
      `${nombre} ${marca ?? ''}`,
      'Falta el nombre del insumo.'
    );
    if (problemaNombre) errores.push(problemaNombre);

    const textoTipo = limpiarTexto(valores.tipo);
    const { tipo, reconocido } = resolverTipoInsumoImportado(textoTipo, { quimicaCapilar, nombre });
    if (!reconocido) {
      advertencias.push(
        `Tipo «${textoTipo}» no reconocido: queda como «${etiquetaTipoInsumo(tipo, params.contexto)}».`
      );
    }

    const textoUnidad = limpiarTexto(valores.unidad);
    const unidadColumna = leerUnidad(textoUnidad);
    const textoPresentacion = limpiarTexto(valores.presentacion);
    const presentacion = separarPresentacionImportada(textoPresentacion);

    let unidad: UnidadImportada | null = presentacion.unidad ?? unidadColumna?.unidad ?? null;
    if (textoUnidad && !unidadColumna) {
      errores.push(`Unidad «${textoUnidad}» no reconocida: usa g, ml o und.`);
      unidad = null;
    } else if (presentacion.unidadEscrita && !presentacion.unidad) {
      errores.push(`Unidad «${presentacion.unidadEscrita}» de la presentación no reconocida: usa g, ml o und.`);
      unidad = null;
    } else if (!unidad) {
      errores.push('Falta la unidad: g, ml o und.');
    } else if (unidadColumna && presentacion.unidad && unidadColumna.unidad !== presentacion.unidad) {
      errores.push('La unidad no coincide con la de la presentación.');
    }

    let presentacionCantidad = 0;
    // Sin unidad propia, la presentación usa la de la columna (1 con "L" = 1.000 ml).
    const factorColumna = presentacion.unidadEscrita ? 1 : (unidadColumna?.factor ?? 1);
    const cantidad = presentacion.cantidad === null ? null : presentacion.cantidad * factorColumna;
    if (!textoPresentacion) errores.push('Falta la presentación (contenido del envase).');
    else if (cantidad === null || cantidad <= 0 || cantidad > PRESENTACION_MAXIMA_IMPORTACION) {
      errores.push(`Presentación «${textoPresentacion}» inválida.`);
    } else {
      presentacionCantidad = Math.round(cantidad * 100) / 100;
      if ((presentacion.convertida || factorColumna !== 1) && unidad) {
        advertencias.push(
          `Presentación convertida a ${textoCantidad(presentacionCantidad)} ${unidad === 'unidad' ? 'und.' : unidad}.`
        );
      }
    }

    const textoCosto = limpiarTexto(valores.costo_envase_cop);
    const costo = parsearMontoCopCsv(textoCosto);
    let precioCompraCop = 0;
    if (!textoCosto) errores.push('Falta el costo del envase.');
    else if (costo === null || costo < 0 || costo > PRECIO_MAXIMO_IMPORTACION_COP) {
      errores.push(`Costo «${textoCosto}» inválido.`);
    } else {
      precioCompraCop = costo;
      if (costo === 0) advertencias.push('Costo en $0: este insumo no suma costo a los servicios.');
    }

    if (errores.length === 0) {
      const clave = claveNombreCatalogo(nombre);
      const claveMarca = normalizarEncabezadoCsv(marca ?? '');
      const existente = marcaCoincidente(activos.get(clave), claveMarca);
      if (existente) {
        filas.push(
          filaDuplicada(
            numeroFila,
            existente.texto
              ? `Ya existe en tus insumos (${existente.texto}): no se modifica.`
              : 'Ya existe en tus insumos: no se modifica.'
          )
        );
        return;
      }
      const previa = marcaCoincidente(vistos.get(clave), claveMarca);
      if (previa) {
        filas.push(filaDuplicada(numeroFila, `Se repite en el archivo (fila ${previa.fila}).`));
        return;
      }
      registrarMarca(vistos, clave, { clave: claveMarca, texto: marca, fila: numeroFila });
      if (marcaCoincidente(archivados.get(clave), claveMarca)) {
        advertencias.push('Había un insumo archivado con este nombre: se crea uno nuevo activo.');
      }
    }

    filas.push(
      cerrarFila(numeroFila, errores, advertencias, {
        nombre,
        marca,
        tipo,
        unidad: unidad ?? 'unidad',
        presentacionCantidad,
        precioCompraCop,
      })
    );
  });

  return {
    filas,
    importables: filas.flatMap((f) => (f.valor ? [f.valor] : [])),
    resumen: resumir(filas),
  };
}

// ── Servidor: solicitud y filas a insertar ─────────────────────────────────

const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SolicitudImportacionCatalogo<C extends string> =
  | { ok: true; organizationId: string; filas: ValoresFilaCsv<C>[] }
  | { ok: false; error: string };

/**
 * Valida el cuerpo de los endpoints de importación: organización en formato
 * UUID y de 1 al máximo de filas. De cada fila solo se toman los campos
 * conocidos con valor de texto; cualquier otra clave (ids, organización,
 * costos calculados) se ignora.
 */
export function validarSolicitudImportacionCatalogo<C extends string>(
  cuerpo: unknown,
  opciones: { campos: readonly C[]; maxFilas: number; nombrePlural: string }
): SolicitudImportacionCatalogo<C> {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    return { ok: false, error: 'Solicitud inválida' };
  }
  const datos = cuerpo as { organizationId?: unknown; filas?: unknown };
  const organizationId = typeof datos.organizationId === 'string' ? datos.organizationId.trim() : '';
  if (!PATRON_UUID.test(organizationId)) return { ok: false, error: 'Organización inválida' };
  if (!Array.isArray(datos.filas) || datos.filas.length === 0) {
    return { ok: false, error: `El archivo no trae ${opciones.nombrePlural} para importar` };
  }
  if (datos.filas.length > opciones.maxFilas) {
    return {
      ok: false,
      error: `El máximo es ${opciones.maxFilas.toLocaleString('es-CO')} ${opciones.nombrePlural} por importación`,
    };
  }

  const validos = new Set<string>(opciones.campos);
  const filas: ValoresFilaCsv<C>[] = [];
  for (const fila of datos.filas) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila)) {
      return { ok: false, error: 'Fila inválida en la solicitud' };
    }
    const valores: ValoresFilaCsv<C> = {};
    for (const [clave, valor] of Object.entries(fila as Record<string, unknown>)) {
      if (validos.has(clave) && typeof valor === 'string') {
        valores[clave as C] = valor.slice(0, MAX_LARGO_VALOR_CATALOGO);
      }
    }
    filas.push(valores);
  }
  return { ok: true, organizationId: organizationId.toLowerCase(), filas };
}

/** Valores que viajan al servidor: solo los campos mapeados, recortados. */
export function recortarFilasCatalogo<C extends string>(
  filas: readonly ValoresFilaCsv<C>[]
): ValoresFilaCsv<C>[] {
  return filas.map((fila) => {
    const recortada: ValoresFilaCsv<C> = {};
    for (const [clave, valor] of Object.entries(fila) as Array<[C, string | undefined]>) {
      if (typeof valor === 'string') recortada[clave] = valor.slice(0, MAX_LARGO_VALOR_CATALOGO);
    }
    return recortada;
  });
}

/** Marca de origen en `perfil_extendido`: deja rastro de lo que entró por CSV. */
export const ORIGEN_IMPORTACION_CSV = 'importacion_csv' as const;

export interface ServicioImportadoPreparado {
  /** Fila para `servicios_salon`: usuario y organización salen de la sesión. */
  servicio: {
    user_id: string;
    organization_id: string;
    nombre: string;
    categoria: CategoriaServicioDB;
    especialidad: VerticalSalon;
    usa_formula_color: false;
    duracion_minutos: number | null;
    orden: number;
    activo: true;
    perfil_extendido: Record<string, unknown>;
  };
  /** Primera plantilla (`publicar_plantilla_precio`): precio e insumos fijos del archivo. */
  plantilla: {
    precioBase: number;
    consumo: Record<string, unknown>;
  };
}

/**
 * Servicios nuevos con su primera tarifa. El costo de insumos del archivo
 * queda como costo fijo por servicio (`por_servicio_fijo`): sin fórmula
 * química, así el ticket descuenta exactamente ese valor. Es el mismo
 * `consumo` que publica el alta manual al guardar un servicio.
 */
export function prepararServiciosImportados(
  servicios: readonly ServicioImportable[],
  contexto: { userId: string; organizationId: string; ordenInicial: number }
): ServicioImportadoPreparado[] {
  return servicios.map((servicio, indice) => ({
    servicio: {
      user_id: contexto.userId,
      organization_id: contexto.organizationId,
      nombre: servicio.nombre,
      categoria: servicio.categoria,
      especialidad: servicio.especialidad,
      usa_formula_color: false,
      duracion_minutos: servicio.duracionMin,
      orden: contexto.ordenInicial + indice,
      activo: true,
      perfil_extendido: {
        costTrackingMode: 'por_servicio_fijo',
        unidadBase: 'unidad',
        origen: ORIGEN_IMPORTACION_CSV,
      },
    },
    plantilla: {
      precioBase: servicio.precioCop,
      consumo: {
        usaFormulaColor: false,
        gramosTinteBase: 0,
        unidadBase: 'unidad',
        factores: FACTORES_CONSUMO_DEFECTO,
        proporcionOxidante: 0,
        insumosFijos: servicio.costoInsumosCop,
      },
    },
  }));
}

export interface FilaNuevoInsumoImportado {
  user_id: string;
  organization_id: string;
  nombre: string;
  marca: string | null;
  tipo: TipoProductoSalon;
  presentacion_cantidad: number;
  unidad: UnidadImportada;
  precio_compra: number;
  activo: true;
  perfil_extendido: { origen: typeof ORIGEN_IMPORTACION_CSV };
}

/** Filas para `productos_salon`: usuario y organización salen de la sesión, nunca del archivo. */
export function construirFilasInsumosImportados(
  insumos: readonly InsumoImportable[],
  contexto: { userId: string; organizationId: string }
): FilaNuevoInsumoImportado[] {
  return insumos.map((insumo) => ({
    user_id: contexto.userId,
    organization_id: contexto.organizationId,
    nombre: insumo.nombre,
    marca: insumo.marca,
    tipo: insumo.tipo,
    presentacion_cantidad: insumo.presentacionCantidad,
    unidad: insumo.unidad,
    precio_compra: insumo.precioCompraCop,
    activo: true,
    perfil_extendido: { origen: ORIGEN_IMPORTACION_CSV },
  }));
}
