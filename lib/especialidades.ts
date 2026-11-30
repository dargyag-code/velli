// ══════════════════════════════════════════════════════════════════════════
// Especialidades del estudio · tabla canónica única
//
// Nombre visible de cada una de las 5 especialidades y las categorías de
// servicio con las que trabaja. Configuración, Atención, el importador del
// catálogo y las guías de medición leen de aquí: ningún otro archivo escribe
// estos nombres.
//
// `tieneEspecialidad` es la consulta única de "¿el estudio trabaja X?". Hoy
// lee `organizations.vertical` (una sola especialidad). Para los salones
// híbridos (#24) basta con pasarle también `verticalesActivas`: quien la
// llama no cambia.
// ══════════════════════════════════════════════════════════════════════════

import type { CategoriaServicioDB } from '@/lib/cotizador/db';
import {
  VERTICALES,
  esVerticalSalon,
  normalizarVerticalSalon,
  type VerticalSalon,
} from '@/lib/flags/verticales';

export interface CategoriaServicioEspecialidad {
  readonly valor: CategoriaServicioDB;
  readonly etiqueta: string;
}

export interface EjemplosEspecialidad {
  /** Placeholder del nombre al crear un servicio. */
  readonly servicio: string;
  /** Placeholder del nombre al agregar un insumo. */
  readonly insumo: string;
  /** Placeholder de la marca comercial del insumo. */
  readonly marca: string;
}

export interface Especialidad {
  readonly id: VerticalSalon;
  readonly nombre: string;
  /** Categorías de servicio en el orden en que se ofrecen al crear un servicio. */
  readonly categoriasServicio: readonly CategoriaServicioEspecialidad[];
  /** Ejemplos propios de la especialidad: nunca mezclan las de otra (#17). */
  readonly ejemplos: EjemplosEspecialidad;
  /**
   * Ofrece servicios que piden consentimiento químico o prueba de parche
   * (tintes, alisados, camuflaje de canas, lifting, laminado). Coincide con
   * `allow_with_chemical_or_patch_consent` del catálogo maestro.
   */
  readonly consentimientoQuimico: boolean;
}

export const ESPECIALIDADES: Readonly<Record<VerticalSalon, Especialidad>> = {
  hair_studio: {
    id: 'hair_studio',
    nombre: 'Peluquería y color',
    categoriasServicio: [
      { valor: 'corte', etiqueta: 'Corte' },
      { valor: 'tratamiento', etiqueta: 'Tratamiento' },
      { valor: 'color', etiqueta: 'Color / tinte' },
      { valor: 'decoloracion', etiqueta: 'Decoloración / mechas' },
      { valor: 'alisado', etiqueta: 'Alisado / queratina' },
      { valor: 'rizos', etiqueta: 'Rizos / definición' },
      { valor: 'peinado', etiqueta: 'Peinado / cepillado' },
      { valor: 'otro', etiqueta: 'Otro' },
    ],
    ejemplos: {
      servicio: 'Ej. Balayage de alta precisión, Hidratación profunda…',
      insumo: 'Ej. Tubo de tinte 60 g, Oxidante 20 vol',
      marca: 'Ej. Wella, Schwarzkopf, Alfaparf',
    },
    consentimientoQuimico: true,
  },
  nail_bar: {
    id: 'nail_bar',
    nombre: 'Uñas y manicura',
    categoriasServicio: [
      { valor: 'otro', etiqueta: 'Manicura / semipermanente' },
      { valor: 'tratamiento', etiqueta: 'Sistemas (acrílico / gel)' },
      { valor: 'peinado', etiqueta: 'Pedicura / spa de pies' },
      { valor: 'corte', etiqueta: 'Retiro / mantenimiento' },
    ],
    ejemplos: {
      servicio: 'Ej. Manicura rusa, Uñas esculpidas en gel…',
      insumo: 'Ej. Base rubber 15 ml, Gel constructor, Limas desechables…',
      marca: 'Ej. Masglo, OPI, Organic Nails',
    },
    consentimientoQuimico: false,
  },
  barber_studio: {
    id: 'barber_studio',
    nombre: 'Barbería',
    categoriasServicio: [
      { valor: 'corte', etiqueta: 'Corte / fade' },
      { valor: 'otro', etiqueta: 'Barba y afeitado' },
      { valor: 'tratamiento', etiqueta: 'Ritual / hidratación' },
      { valor: 'peinado', etiqueta: 'Cejas / diseño' },
      { valor: 'color', etiqueta: 'Camuflaje / color' },
    ],
    ejemplos: {
      servicio: 'Ej. Corte fade, Perfilado de barba…',
      insumo: 'Ej. Cuchillas, Aceite para barba, Toallas desechables…',
      marca: 'Ej. Wahl, Andis, Reuzel',
    },
    consentimientoQuimico: true,
  },
  spa_estetica: {
    id: 'spa_estetica',
    nombre: 'Spa y estética',
    categoriasServicio: [
      { valor: 'tratamiento', etiqueta: 'Limpieza / facial' },
      { valor: 'otro', etiqueta: 'Masaje / corporal' },
      { valor: 'peinado', etiqueta: 'Depilación' },
      { valor: 'corte', etiqueta: 'Protocolo en cabina' },
    ],
    ejemplos: {
      servicio: 'Ej. Limpieza facial profunda, Masaje relajante…',
      insumo: 'Ej. Mascarilla hidratante, Cera tibia, Kit desechable…',
      marca: 'Ej. Germaine de Capuccini, Dermalogica, Bioderma',
    },
    consentimientoQuimico: false,
  },
  beauty_lounge: {
    id: 'beauty_lounge',
    nombre: 'Cejas, pestañas y maquillaje',
    categoriasServicio: [
      { valor: 'peinado', etiqueta: 'Cejas / laminado' },
      { valor: 'tratamiento', etiqueta: 'Pestañas / lifting' },
      { valor: 'otro', etiqueta: 'Maquillaje social / novia' },
      { valor: 'corte', etiqueta: 'Ondas / peinado' },
    ],
    ejemplos: {
      servicio: 'Ej. Lifting de pestañas, Laminado de cejas…',
      insumo: 'Ej. Kit de lifting, Pegamento para pestañas, Henna…',
      marca: 'Ej. Iconsign, Bronsun, Thuya',
    },
    consentimientoQuimico: true,
  },
};

/** Las 5 especialidades en el orden de presentación. */
export const LISTA_ESPECIALIDADES: readonly Especialidad[] = VERTICALES.map(
  (vertical) => ESPECIALIDADES[vertical]
);

/** Etiqueta genérica que no describe nada por sí sola. */
const ETIQUETA_CATEGORIA_GENERICA = 'Otro';

/** Nombre visible de una especialidad. Sin valor reconocido: Peluquería y color. */
export function nombreEspecialidad(vertical?: VerticalSalon | string | null): string {
  return ESPECIALIDADES[normalizarVerticalSalon(vertical)].nombre;
}

/**
 * Etiqueta de la categoría de un servicio dentro de su especialidad, por
 * ejemplo "Pedicura / spa de pies". Devuelve `null` si la categoría no
 * pertenece a esa especialidad o si su etiqueta es la genérica ("Otro").
 */
export function etiquetaCategoriaServicio(
  vertical: VerticalSalon | string | null | undefined,
  categoria: CategoriaServicioDB | string | null | undefined
): string | null {
  if (!categoria) return null;
  const encontrada = ESPECIALIDADES[normalizarVerticalSalon(vertical)].categoriasServicio.find(
    (item) => item.valor === categoria
  );
  if (!encontrada || encontrada.etiqueta === ETIQUETA_CATEGORIA_GENERICA) return null;
  return encontrada.etiqueta;
}

export interface ContextoEspecialidades {
  /** Especialidad guardada en `organizations.vertical`. Sin valor: `hair_studio`. */
  readonly vertical?: VerticalSalon | string | null;
  /** Especialidades activas de un salón híbrido (#24, `verticales_activas`). */
  readonly verticalesActivas?: ReadonlyArray<VerticalSalon | string> | null;
}

function limpiarVertical(valor: unknown): VerticalSalon | null {
  const limpio = typeof valor === 'string' ? valor.trim().toLowerCase() : '';
  return esVerticalSalon(limpio) ? limpio : null;
}

/** Especialidades con las que trabaja el estudio, en el orden canónico. */
export function especialidadesActivas(
  contexto?: ContextoEspecialidades | null
): VerticalSalon[] {
  const declaradas = new Set<VerticalSalon>();
  for (const valor of contexto?.verticalesActivas ?? []) {
    const vertical = limpiarVertical(valor);
    if (vertical) declaradas.add(vertical);
  }
  if (declaradas.size === 0) {
    return [normalizarVerticalSalon(contexto?.vertical)];
  }
  const principal = limpiarVertical(contexto?.vertical);
  if (principal) declaradas.add(principal);
  return VERTICALES.filter((vertical) => declaradas.has(vertical));
}

/** ¿El estudio trabaja esta especialidad? */
export function tieneEspecialidad(
  contexto: ContextoEspecialidades | null | undefined,
  especialidad: VerticalSalon
): boolean {
  return especialidadesActivas(contexto).includes(especialidad);
}

/**
 * Nombre neutro de cada categoría de la base, para cuando la especialidad del
 * estudio no la describe (por ejemplo, un servicio de color importado en uñas).
 */
const ETIQUETA_CATEGORIA_NEUTRA: Readonly<Record<CategoriaServicioDB, string>> = {
  corte: 'Corte',
  color: 'Color',
  decoloracion: 'Decoloración',
  alisado: 'Alisado',
  tratamiento: 'Tratamiento',
  rizos: 'Rizos',
  peinado: 'Peinado',
  cuero_cabelludo: 'Cuero cabelludo',
  extensiones: 'Extensiones',
  otro: 'Otros',
};

function esCategoriaServicioDB(valor: string): valor is CategoriaServicioDB {
  return Object.prototype.hasOwnProperty.call(ETIQUETA_CATEGORIA_NEUTRA, valor);
}

/**
 * Nombre con el que se filtra o se muestra la categoría de un servicio del
 * estudio: el de su especialidad ("Pedicura / spa de pies" en uñas) o, si la
 * especialidad no la describe, uno neutro. Nunca toma el nombre que esa misma
 * categoría tiene en otra especialidad ("Peinado y diseño" en uñas).
 */
export function nombreCategoriaServicio(
  vertical: VerticalSalon | string | null | undefined,
  categoria: CategoriaServicioDB | string | null | undefined
): string {
  const valor = categoria || 'otro';
  const propia = etiquetaCategoriaServicio(vertical, valor);
  if (propia) return propia;
  return esCategoriaServicioDB(valor) ? ETIQUETA_CATEGORIA_NEUTRA[valor] : ETIQUETA_CATEGORIA_NEUTRA.otro;
}

export interface CategoriaServicioPresente {
  /** Valor de `servicios_salon.categoria`. */
  readonly id: string;
  readonly etiqueta: string;
  /** Servicios del estudio en esa categoría. */
  readonly conteo: number;
}

/**
 * Categorías que de verdad usan los servicios del estudio, con su conteo, en
 * el orden de la especialidad (las que ella no describe van al final). Sirve
 * para pintar filtros sin inventar categorías que el estudio no tiene.
 */
export function categoriasServicioPresentes(
  vertical: VerticalSalon | string | null | undefined,
  servicios: ReadonlyArray<{ readonly categoria?: CategoriaServicioDB | string | null }>
): CategoriaServicioPresente[] {
  const conteos = new Map<string, number>();
  for (const servicio of servicios) {
    const categoria = servicio.categoria || 'otro';
    conteos.set(categoria, (conteos.get(categoria) ?? 0) + 1);
  }

  const orden: readonly string[] = ESPECIALIDADES[
    normalizarVerticalSalon(vertical)
  ].categoriasServicio.map((item) => item.valor);
  const posicion = (categoria: string) => {
    const indice = orden.indexOf(categoria);
    return indice === -1 ? orden.length : indice;
  };

  return Array.from(conteos.entries())
    .map(([id, conteo]) => ({ id, conteo, etiqueta: nombreCategoriaServicio(vertical, id) }))
    .sort(
      (a, b) => posicion(a.id) - posicion(b.id) || a.etiqueta.localeCompare(b.etiqueta, 'es')
    );
}

/**
 * ¿El estudio ofrece servicios que piden consentimiento químico o prueba de
 * parche? Configuración solo muestra ese consentimiento cuando aplica.
 */
export function requiereConsentimientoQuimico(
  contexto?: ContextoEspecialidades | null
): boolean {
  return especialidadesActivas(contexto).some(
    (vertical) => ESPECIALIDADES[vertical].consentimientoQuimico
  );
}
