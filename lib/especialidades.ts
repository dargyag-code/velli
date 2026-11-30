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

export interface Especialidad {
  readonly id: VerticalSalon;
  readonly nombre: string;
  /** Categorías de servicio en el orden en que se ofrecen al crear un servicio. */
  readonly categoriasServicio: readonly CategoriaServicioEspecialidad[];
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
