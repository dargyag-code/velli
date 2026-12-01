import type { VerticalSalon } from '@/lib/flags/verticales';
import type { OrgRole } from './rbac';

// ══════════════════════════════════════════════════════════════════════════
// Caché de sesión de la organización activa (rol, slug y especialidad).
//
// Vive en memoria del navegador mientras dura la pestaña: sobrevive a la
// navegación entre páginas, así que la especialidad se conoce desde el primer
// render al cambiar de pestaña (#01). Convención:
//   - `undefined`: todavía nadie la leyó.
//   - `null`: se leyó y la cuenta no tiene organización.
// Solo se escribe desde efectos y manejadores del navegador, nunca al
// renderizar: en el servidor este módulo es compartido entre peticiones.
// ══════════════════════════════════════════════════════════════════════════

export const HEADER_CACHE_CLEARED_EVENT = 'veli:org-cache-cleared';

let rolOrganizacionCacheado: OrgRole | null | undefined;
let slugOrganizacionCacheado: string | null | undefined;
let verticalOrganizacionCacheada: VerticalSalon | null | undefined;
// Especialidades activas (#24): misma convención `undefined` / `null`.
let verticalesActivasCacheadas: readonly VerticalSalon[] | null | undefined;

const oyentes = new Set<() => void>();

function avisarOyentes() {
  for (const oyente of Array.from(oyentes)) oyente();
}

function mismasVerticales(
  a: readonly VerticalSalon[] | null | undefined,
  b: readonly VerticalSalon[] | null | undefined
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function actualizarCacheOrganizacionHeader(patch: {
  rol?: OrgRole | null;
  slug?: string | null;
  vertical?: VerticalSalon | null;
  verticalesActivas?: readonly VerticalSalon[] | null;
}) {
  let cambio = false;
  if (patch.rol !== undefined && patch.rol !== rolOrganizacionCacheado) {
    rolOrganizacionCacheado = patch.rol;
    cambio = true;
  }
  if (patch.slug !== undefined && patch.slug !== slugOrganizacionCacheado) {
    slugOrganizacionCacheado = patch.slug;
    cambio = true;
  }
  if (patch.vertical !== undefined && patch.vertical !== verticalOrganizacionCacheada) {
    verticalOrganizacionCacheada = patch.vertical;
    cambio = true;
  }
  if (
    patch.verticalesActivas !== undefined &&
    !mismasVerticales(patch.verticalesActivas, verticalesActivasCacheadas)
  ) {
    verticalesActivasCacheadas = patch.verticalesActivas
      ? Object.freeze([...patch.verticalesActivas])
      : patch.verticalesActivas;
    cambio = true;
  }
  if (cambio) avisarOyentes();
}

export function limpiarCacheOrganizacionHeader() {
  rolOrganizacionCacheado = undefined;
  slugOrganizacionCacheado = undefined;
  verticalOrganizacionCacheada = undefined;
  verticalesActivasCacheadas = undefined;
  avisarOyentes();
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(HEADER_CACHE_CLEARED_EVENT));
  }
}

export function leerCacheOrganizacionHeader() {
  return {
    rol: rolOrganizacionCacheado,
    slug: slugOrganizacionCacheado,
    vertical: verticalOrganizacionCacheada,
    verticalesActivas: verticalesActivasCacheadas,
  };
}

/** Especialidad en caché: `undefined` mientras ninguna página la ha leído. */
export function leerVerticalCacheOrganizacionHeader(): VerticalSalon | null | undefined {
  return verticalOrganizacionCacheada;
}

/** Especialidades activas en caché (#24); misma referencia mientras no cambien. */
export function leerVerticalesActivasCacheOrganizacionHeader():
  | readonly VerticalSalon[]
  | null
  | undefined {
  return verticalesActivasCacheadas;
}

/**
 * Avisa cada cambio de la caché. Pensada para `useSyncExternalStore`: así una
 * página que aún carga se entera en cuanto la cabecera resuelve la especialidad.
 */
export function suscribirCacheOrganizacionHeader(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}
