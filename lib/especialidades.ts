// ══════════════════════════════════════════════════════════════════════════
// Especialidades del estudio · tabla canónica única
//
// Nombre visible de cada una de las 5 especialidades y las categorías de
// servicio con las que trabaja. Configuración, Atención, el importador del
// catálogo y las guías de medición leen de aquí: ningún otro archivo escribe
// estos nombres.
//
// `tieneEspecialidad` es la consulta única de "¿el estudio trabaja X?": lee
// `organizations.verticales_activas` (salones híbridos · #24) y, sin lista,
// la `vertical` principal. Cada servicio guarda además su propia especialidad
// (`servicios_salon.especialidad`): `categoria` es un enum genérico cuyo
// sentido cambia por especialidad (`peinado` = pedicura en uñas).
// ══════════════════════════════════════════════════════════════════════════

import type { CategoriaServicioDB } from '@/lib/cotizador/db';
import {
  VERTICALES,
  esVerticalSalon,
  normalizarVerticalSalon,
  normalizarVerticalesActivas,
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
  return normalizarVerticalesActivas(contexto?.vertical, contexto?.verticalesActivas);
}

/** Dos o más especialidades activas: salón híbrido (#24). */
export function esSalonHibrido(contexto?: ContextoEspecialidades | null): boolean {
  return especialidadesActivas(contexto).length > 1;
}

export interface EspecialidadesGuardadas {
  /** Especialidad principal (`organizations.vertical`). */
  readonly vertical: VerticalSalon;
  /** Especialidades activas en orden canónico (`organizations.verticales_activas`). */
  readonly verticalesActivas: VerticalSalon[];
}

/** Suma una especialidad sin tocar la principal ni las demás. */
export function activarEspecialidad(
  contexto: ContextoEspecialidades | null | undefined,
  nueva: VerticalSalon
): EspecialidadesGuardadas {
  const vertical = normalizarVerticalSalon(contexto?.vertical);
  return {
    vertical,
    verticalesActivas: normalizarVerticalesActivas(vertical, [
      ...especialidadesActivas(contexto),
      nueva,
    ]),
  };
}

/**
 * Quita una especialidad; siempre queda al menos una activa (`null` si era
 * la única). Si se quita la principal, pasa a serlo la primera que queda.
 */
export function desactivarEspecialidad(
  contexto: ContextoEspecialidades | null | undefined,
  quitar: VerticalSalon
): EspecialidadesGuardadas | null {
  const activas = especialidadesActivas(contexto);
  const restantes = activas.filter((v) => v !== quitar);
  if (restantes.length === 0 || restantes.length === activas.length) return null;
  const principalActual = normalizarVerticalSalon(contexto?.vertical);
  const vertical = restantes.includes(principalActual) ? principalActual : restantes[0];
  return { vertical, verticalesActivas: normalizarVerticalesActivas(vertical, restantes) };
}

/**
 * ¿Aplican la ficha capilar (largo, densidad, canas), los guardarraíles
 * químicos y los recargos capilares al servicio elegido? En un estudio con
 * peluquería, solo a sus servicios de peluquería: al tocar uñas, barbería,
 * spa o cejas desaparecen (#24). Si el pack capilar se encendió por flag en
 * un estudio sin peluquería (piloto), aplica a todos sus servicios.
 */
export function aplicaFichaCapilar(params: {
  packCapilarActivo: boolean;
  especialidadServicio: VerticalSalon;
  contexto: ContextoEspecialidades | null | undefined;
}): boolean {
  if (!params.packCapilarActivo) return false;
  return (
    params.especialidadServicio === 'hair_studio' ||
    !tieneEspecialidad(params.contexto, 'hair_studio')
  );
}

/**
 * ¿Se muestra la dosificación química del servicio? En un salón híbrido,
 * solo en sus servicios de peluquería (#24); con una sola especialidad rige
 * el modo de seguimiento de costo del propio servicio.
 */
export function permiteDosificacionQuimica(params: {
  especialidadServicio: VerticalSalon;
  contexto: ContextoEspecialidades | null | undefined;
}): boolean {
  return !esSalonHibrido(params.contexto) || params.especialidadServicio === 'hair_studio';
}

/** Cambio de giro: la nueva especialidad queda como única y principal. */
export function cambiarDeGiro(nueva: VerticalSalon): EspecialidadesGuardadas {
  return { vertical: nueva, verticalesActivas: [nueva] };
}

export interface ServicioConEspecialidad {
  readonly especialidad?: VerticalSalon | string | null;
  readonly perfilExtendido?: Record<string, unknown> | null;
}

/**
 * Especialidad de un servicio: la suya (`servicios_salon.especialidad` o, si
 * la base aún no tiene la columna, `perfil_extendido.especialidad`) y, si no
 * la tiene, la principal del estudio.
 */
export function especialidadDeServicio(
  servicio: ServicioConEspecialidad | null | undefined,
  contexto?: ContextoEspecialidades | null
): VerticalSalon {
  return (
    limpiarVertical(servicio?.especialidad) ??
    limpiarVertical(servicio?.perfilExtendido?.['especialidad']) ??
    normalizarVerticalSalon(contexto?.vertical)
  );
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
  /**
   * Clave del filtro: `servicios_salon.categoria` en la especialidad principal
   * y `especialidad:categoria` en las demás (salón híbrido · #24).
   */
  readonly id: string;
  readonly etiqueta: string;
  /** Servicios del estudio en esa categoría. */
  readonly conteo: number;
}

type ServicioCategorizable = ServicioConEspecialidad & {
  readonly categoria?: CategoriaServicioDB | string | null;
};

/**
 * Clave de la categoría de un servicio para filtrar. En la especialidad
 * principal es la categoría tal cual; en otra especialidad del mismo salón
 * se antepone la especialidad, para que `peinado` de uñas (pedicura) no se
 * mezcle con `peinado` de cejas o de peluquería.
 */
export function claveCategoriaServicio(
  servicio: ServicioCategorizable,
  vertical: VerticalSalon | string | null | undefined
): string {
  const categoria = servicio.categoria || 'otro';
  const principal = normalizarVerticalSalon(vertical);
  const propia = especialidadDeServicio(servicio, { vertical: principal });
  return propia === principal ? categoria : `${propia}:${categoria}`;
}

/**
 * Categorías que de verdad usan los servicios del estudio, con su conteo, en
 * el orden de la especialidad principal (las que ella no describe van al
 * final) y después las de otras especialidades del salón. Sirve para pintar
 * filtros sin inventar categorías que el estudio no tiene.
 */
export function categoriasServicioPresentes(
  vertical: VerticalSalon | string | null | undefined,
  servicios: ReadonlyArray<ServicioCategorizable>
): CategoriaServicioPresente[] {
  const principal = normalizarVerticalSalon(vertical);
  const grupos = new Map<
    string,
    { especialidad: VerticalSalon; categoria: string; conteo: number }
  >();
  for (const servicio of servicios) {
    const categoria = servicio.categoria || 'otro';
    const especialidad = especialidadDeServicio(servicio, { vertical: principal });
    const id = claveCategoriaServicio(servicio, principal);
    const grupo = grupos.get(id);
    if (grupo) grupo.conteo += 1;
    else grupos.set(id, { especialidad, categoria, conteo: 1 });
  }

  const posicion = (especialidad: VerticalSalon, categoria: string) => {
    const orden: readonly string[] = ESPECIALIDADES[especialidad].categoriasServicio.map(
      (item) => item.valor
    );
    const indice = orden.indexOf(categoria);
    const enEspecialidad = indice === -1 ? orden.length : indice;
    const bloque = especialidad === principal ? -1 : VERTICALES.indexOf(especialidad);
    return (bloque + 1) * 100 + enEspecialidad;
  };

  const lista = Array.from(grupos.entries()).map(([id, grupo]) => ({
    id,
    conteo: grupo.conteo,
    etiqueta: nombreCategoriaServicio(grupo.especialidad, grupo.categoria),
    orden: posicion(grupo.especialidad, grupo.categoria),
    especialidad: grupo.especialidad,
  }));

  // Si dos especialidades dan el mismo nombre (p. ej. uno neutro), se aclara
  // con el nombre de la especialidad que no es la principal.
  const repetidas = new Map<string, number>();
  for (const item of lista) repetidas.set(item.etiqueta, (repetidas.get(item.etiqueta) ?? 0) + 1);

  return lista
    .sort((a, b) => a.orden - b.orden || a.etiqueta.localeCompare(b.etiqueta, 'es'))
    .map(({ id, conteo, etiqueta, especialidad }) => ({
      id,
      conteo,
      etiqueta:
        (repetidas.get(etiqueta) ?? 0) > 1 && especialidad !== principal
          ? `${etiqueta} · ${ESPECIALIDADES[especialidad].nombre}`
          : etiqueta,
    }));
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
