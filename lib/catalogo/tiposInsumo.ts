// ══════════════════════════════════════════════════════════════════════════
// Tipos de insumo según las especialidades del estudio (#24, #02 fase 2)
//
// `productos_salon.tipo` es un enum de química capilar. Con peluquería entre
// las especialidades activas, la fórmula de color de Atención busca tintes,
// decolorantes y oxidantes por su tipo; sin peluquería, los mismos valores
// solo agrupan insumos y se muestran con nombres operativos. El alta manual
// de /configuracion/precios y el importador CSV usan esta misma lista.
// ══════════════════════════════════════════════════════════════════════════

import type { TipoProductoSalon } from '@/lib/cotizador/db';
import { tieneEspecialidad, type ContextoEspecialidades } from '@/lib/especialidades';

export interface OpcionTipoInsumo {
  valor: TipoProductoSalon;
  etiqueta: string;
}

const TIPOS_QUIMICA_CAPILAR: readonly OpcionTipoInsumo[] = [
  { valor: 'tinte', etiqueta: 'Tinte' },
  { valor: 'oxidante', etiqueta: 'Oxidante / revelador' },
  { valor: 'decolorante', etiqueta: 'Decolorante' },
  { valor: 'matizador', etiqueta: 'Matizador / toner' },
  { valor: 'tratamiento', etiqueta: 'Tratamiento / plex' },
  { valor: 'otro', etiqueta: 'Otro insumo' },
];

const TIPOS_OPERATIVOS: readonly OpcionTipoInsumo[] = [
  { valor: 'tratamiento', etiqueta: 'Insumo principal' },
  { valor: 'otro', etiqueta: 'Kit / desechables' },
  { valor: 'oxidante', etiqueta: 'Preparador / solución' },
  { valor: 'tinte', etiqueta: 'Gel / pigmento' },
];

/** Nombres para los tipos químicos que la lista operativa no ofrece. */
const ETIQUETA_TIPO_NEUTRA: Readonly<Record<TipoProductoSalon, string>> = {
  tinte: 'Tinte',
  oxidante: 'Oxidante',
  decolorante: 'Decolorante',
  matizador: 'Matizador',
  tratamiento: 'Tratamiento',
  otro: 'Otro insumo',
};

/** Un salón híbrido con peluquería conserva los tipos químicos (#24). */
export function usaTiposQuimicaCapilar(contexto: ContextoEspecialidades | null | undefined): boolean {
  return tieneEspecialidad(contexto, 'hair_studio');
}

export function tiposInsumoPorContexto(
  contexto: ContextoEspecialidades | null | undefined
): readonly OpcionTipoInsumo[] {
  return usaTiposQuimicaCapilar(contexto) ? TIPOS_QUIMICA_CAPILAR : TIPOS_OPERATIVOS;
}

export function etiquetaTipoInsumo(
  tipo: TipoProductoSalon,
  contexto: ContextoEspecialidades | null | undefined
): string {
  return (
    tiposInsumoPorContexto(contexto).find((opcion) => opcion.valor === tipo)?.etiqueta ??
    ETIQUETA_TIPO_NEUTRA[tipo]
  );
}
