// ══════════════════════════════════════════════════════════════════════════
// Clases compartidas · Dirección «Aire» (DESIGN.md §4 y §5)
//
// Solo tokens reales de `app/globals.css`. Ningún estado usa opacidad: el
// deshabilitado es sólido (`bg-bento` + `text-tinta-2` + `border-borde`) y el
// foco lo pone la capa base (anillo de 2 px en tinta con 2 px de separación).
// ══════════════════════════════════════════════════════════════════════════

/** Deshabilitado sólido (§5.2): sin opacidad, con `aria-disabled` en el botón. */
export const CLASE_DESHABILITADO =
  'disabled:bg-bento disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed';

const BASE_CAMPO =
  'w-full px-3.5 rounded-control bg-lienzo border text-cuerpo text-tinta placeholder:text-tinta-2 transition-colors disabled:bg-bento disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed';

/** Campo de texto, número o select (§5.3): 48 px en móvil, 44 px en escritorio y 16 px. */
export const CLASE_CAMPO = `${BASE_CAMPO} h-12 sm:h-11 border-borde-control`;

/** Campo inválido: borde `error` + sombra interior de 1 px (se ven 2 px sin mover el layout). */
export const CLASE_CAMPO_INVALIDO = `${BASE_CAMPO} h-12 sm:h-11 border-error shadow-[inset_0_0_0_1px_var(--color-error)]`;

/** Área de texto con el mismo contrato del campo. */
export const CLASE_AREA_TEXTO = `${BASE_CAMPO} py-3 border-borde-control resize-y`;

/** Etiqueta visible encima del campo (§5.3): 14 px/500 en tinta. */
export const CLASE_ETIQUETA_CAMPO = 'block text-secundario text-tinta mb-1.5';

/** Ayuda bajo el campo: 14 px/500 en `tinta-2`. */
export const CLASE_AYUDA_CAMPO = 'm-0 mt-1.5 text-secundario text-tinta-2';

/** Mensaje de error del campo (acompaña `CircleAlert` de 16 px). */
export const CLASE_ERROR_CAMPO = 'm-0 mt-1.5 inline-flex items-center gap-1.5 text-secundario text-error';

const BASE_BOTON =
  'inline-flex items-center justify-center gap-2 min-h-[44px] h-11 rounded-control border cursor-pointer whitespace-nowrap transition-colors duration-150 no-underline';

/** Primario coral (§5.2): una sola acción principal por vista. */
export const CLASE_BOTON_PRIMARIO = `${BASE_BOTON} px-5 bg-coral-600 hover:bg-coral-700 border-coral-600 hover:border-coral-700 text-white text-boton ${CLASE_DESHABILITADO}`;

/** Secundario: blanco, `borde-control` y hover bento. */
export const CLASE_BOTON_SECUNDARIO = `${BASE_BOTON} px-4 bg-lienzo hover:bg-bento border-borde-control text-tinta text-boton font-medium ${CLASE_DESHABILITADO}`;

/** Secundario compacto (14 px/600) para barras densas y tarjetas de lista. */
export const CLASE_BOTON_SECUNDARIO_COMPACTO = `${BASE_BOTON} px-3.5 bg-lienzo hover:bg-bento border-borde-control text-tinta text-secundario font-semibold ${CLASE_DESHABILITADO}`;

/** Fantasma: transparente con hover neutro (barras de herramientas, con ícono). */
export const CLASE_BOTON_FANTASMA = `${BASE_BOTON} px-3.5 bg-transparent hover:bg-neutro border-transparent text-tinta text-secundario font-semibold ${CLASE_DESHABILITADO}`;

/** Destructivo en reposo: contorno `error` (eliminar, anular). */
export const CLASE_BOTON_DESTRUCTIVO = `${BASE_BOTON} px-4 bg-lienzo hover:bg-error-50 border-error text-error text-secundario font-semibold ${CLASE_DESHABILITADO}`;

/** Destructivo con relleno: SOLO dentro del diálogo de confirmación, donde no hay coral. */
export const CLASE_BOTON_DESTRUCTIVO_CONFIRMAR = `${BASE_BOTON} px-5 bg-error border-error text-white text-boton ${CLASE_DESHABILITADO}`;

// Botones de bloque: ancho completo, mínimo 48 px y texto que puede partirse
// en dos líneas (etiquetas largas en 390 px sin desbordar la tarjeta).
const BASE_BOTON_BLOQUE =
  'w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-control border text-center cursor-pointer transition-colors duration-150 no-underline';

/** Primario coral de ancho completo (cierre de un flujo: ticket, formulario). */
export const CLASE_BOTON_PRIMARIO_BLOQUE = `${BASE_BOTON_BLOQUE} bg-coral-600 hover:bg-coral-700 border-coral-600 hover:border-coral-700 text-white text-boton ${CLASE_DESHABILITADO}`;

/** Secundario de ancho completo. */
export const CLASE_BOTON_SECUNDARIO_BLOQUE = `${BASE_BOTON_BLOQUE} bg-lienzo hover:bg-bento border-borde-control text-tinta text-boton font-medium ${CLASE_DESHABILITADO}`;

/** Bloque bento (§5.4): uno por paso del formulario. */
export const CLASE_BENTO = 'bg-bento border border-borde rounded-bento p-4 lg:p-6';

/** Tarjeta interna blanca (§5.4). */
export const CLASE_TARJETA = 'bg-lienzo border border-borde rounded-tarjeta';

/** Título de bloque bento, hoja o sección. */
export const CLASE_TITULO_SECCION = 'm-0 text-titulo-seccion text-tinta';

/** Pista del control segmentado (§5.3): fondo neutro. */
export const CLASE_PISTA_SEGMENTADO = 'p-1 gap-1 rounded-control bg-neutro';

/** Segmento: activo blanco con `borde-control` y tinta 600; inactivo `tinta-2` 500. */
export function claseSegmento(activo: boolean): string {
  return `min-h-[44px] h-11 px-3 rounded-control border text-secundario cursor-pointer transition-colors duration-150 ${
    activo
      ? 'bg-lienzo border-borde-control text-tinta font-semibold'
      : 'bg-transparent border-transparent text-tinta-2 font-medium hover:text-tinta'
  }`;
}

/**
 * Chip de opción tocable (≥ 44 px): contorno `borde-control`; marcado en tinta,
 * como checkbox y radio (§5.3). El coral no entra: no es una acción.
 */
export function claseChipOpcion(activo: boolean): string {
  return `min-h-[44px] px-4 rounded-full border text-secundario cursor-pointer transition-colors duration-150 inline-flex items-center justify-center gap-1.5 ${
    activo
      ? 'bg-tinta border-tinta text-white font-semibold'
      : 'bg-lienzo border-borde-control text-tinta font-medium hover:bg-bento'
  }`;
}

/**
 * Chip compacto de barra densa (sin píldora negra): activo en neutro con
 * `borde-control` y texto tinta 600; inactivo blanco con `borde-control`.
 */
export function claseChipFiltroCompacto(activo: boolean): string {
  return `min-h-[44px] lg:min-h-[40px] h-10 px-3 rounded-full border text-etiqueta cursor-pointer transition-colors duration-150 inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
    activo
      ? 'bg-neutro border-borde-control text-tinta font-semibold'
      : 'bg-lienzo border-borde-control text-tinta-2 font-medium hover:bg-neutro hover:text-tinta'
  }`;
}

/** Pestaña con subrayado (§5.7 y §5.9): activa en tinta 600 con 2 px coral. */
export function clasePestanaSubrayada(activa: boolean): string {
  return `min-h-[44px] h-11 px-1 -mb-px border-b-2 text-secundario whitespace-nowrap cursor-pointer transition-colors duration-150 bg-transparent ${
    activa
      ? 'border-coral text-tinta font-semibold'
      : 'border-transparent text-tinta-2 font-medium hover:text-tinta'
  }`;
}

/** Interruptor (§5.3): apagado blanco con `borde-control`; encendido en tinta. */
export function clasePistaInterruptor(activo: boolean, deshabilitado = false): string {
  return `relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150 ${
    deshabilitado
      ? 'bg-bento border-borde'
      : activo
        ? 'bg-tinta border-tinta'
        : 'bg-lienzo border-borde-control'
  }`;
}

export function clasePerillaInterruptor(activo: boolean): string {
  return `block h-5 w-5 rounded-full transition-transform duration-150 ${
    activo ? 'translate-x-5 bg-lienzo' : 'translate-x-0 bg-borde-control'
  }`;
}

/** Aviso clínico u operativo (§5.8): tinte de aviso, texto de aviso e ícono `TriangleAlert`. */
export const CLASE_AVISO = 'rounded-tarjeta bg-aviso-50 text-aviso p-3.5 flex items-start gap-2.5 text-secundario';

/** Fondo del diálogo modal (igual que Agenda y el Drawer «Más»). */
export const CLASE_FONDO_DIALOGO = 'fixed inset-0 z-50 bg-tinta/40 flex items-end sm:items-center justify-center p-0 sm:p-4 veli-fade-enter';

/** Hoja del diálogo: inferior en móvil y tarjeta flotante desde 640 px. */
export const CLASE_HOJA_DIALOGO =
  'w-full bg-lienzo border border-borde rounded-t-hoja sm:rounded-tarjeta shadow-flotante pb-[env(safe-area-inset-bottom)]';
