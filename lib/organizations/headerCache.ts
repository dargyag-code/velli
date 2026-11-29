import type { VerticalSalon } from '@/lib/flags/verticales';
import type { OrgRole } from './rbac';

export const HEADER_CACHE_CLEARED_EVENT = 'veli:org-cache-cleared';

let rolOrganizacionCacheado: OrgRole | null | undefined;
let slugOrganizacionCacheado: string | null | undefined;
let verticalOrganizacionCacheada: VerticalSalon | null | undefined;

export function actualizarCacheOrganizacionHeader(patch: {
  rol?: OrgRole | null;
  slug?: string | null;
  vertical?: VerticalSalon | null;
}) {
  if (patch.rol !== undefined) rolOrganizacionCacheado = patch.rol;
  if (patch.slug !== undefined) slugOrganizacionCacheado = patch.slug;
  if (patch.vertical !== undefined) verticalOrganizacionCacheada = patch.vertical;
}

export function limpiarCacheOrganizacionHeader() {
  rolOrganizacionCacheado = undefined;
  slugOrganizacionCacheado = undefined;
  verticalOrganizacionCacheada = undefined;
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(HEADER_CACHE_CLEARED_EVENT));
  }
}

export function leerCacheOrganizacionHeader() {
  return {
    rol: rolOrganizacionCacheado,
    slug: slugOrganizacionCacheado,
    vertical: verticalOrganizacionCacheada,
  };
}
