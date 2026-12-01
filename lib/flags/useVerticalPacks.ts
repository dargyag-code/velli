// ══════════════════════════════════════════════════════════════════════════
// useVerticalPacks · solo para componentes cliente.
//
// Lee la caché de sesión del navegador con `useSyncExternalStore`, así que no
// se re-exporta desde `@/lib/flags` (ese barril lo importan rutas de
// servidor). Las páginas lo importan desde `@/lib/flags/useVerticalPacks`.
// ══════════════════════════════════════════════════════════════════════════

import { useMemo, useSyncExternalStore } from 'react';
import {
  leerVerticalCacheOrganizacionHeader,
  leerVerticalesActivasCacheOrganizacionHeader,
  suscribirCacheOrganizacionHeader,
} from '@/lib/organizations/headerCache';
import {
  resolverPacksVerticalConocida,
  resolverVerticalConocida,
  type OrigenOrganizacionPacks,
  type VerticalPacksResueltos,
} from './packsOrganizacion';

export {
  resolverPacksEnCarga,
  resolverPacksOrganizacion,
  resolverPacksVerticalConocida,
  resolverVerticalConocida,
} from './packsOrganizacion';
export type { OrigenOrganizacionPacks, VerticalPacksResueltos } from './packsOrganizacion';

// En el servidor la caché nunca cuenta: es memoria compartida entre peticiones
// y el HTML inicial debe coincidir con la primera pintura del navegador.
const sinCacheEnServidor = () => undefined;

/**
 * Packs de la especialidad del estudio. Pasa `undefined` mientras la página
 * aún carga la organización: entonces usa la caché de sesión (navegación entre
 * pestañas) y, si tampoco hay caché, devuelve `cargandoVertical: true`.
 */
export function useVerticalPacks(
  org?: OrigenOrganizacionPacks | null
): VerticalPacksResueltos {
  const verticalEnCache = useSyncExternalStore(
    suscribirCacheOrganizacionHeader,
    leerVerticalCacheOrganizacionHeader,
    sinCacheEnServidor
  );
  const verticalesEnCache = useSyncExternalStore(
    suscribirCacheOrganizacionHeader,
    leerVerticalesActivasCacheOrganizacionHeader,
    sinCacheEnServidor
  );
  const verticalKey = resolverVerticalConocida(org, verticalEnCache);
  const flagsRef = org?.featureFlags ?? null;
  // Especialidades activas (#24): las de la página y, mientras tanto, las de
  // la caché de sesión si son de la misma principal. Se comparan por texto
  // para no recalcular en vano.
  const verticalPagina = org === null ? null : org?.vertical;
  const cacheCoincide =
    verticalPagina === undefined || verticalPagina === null || verticalPagina === verticalEnCache;
  const listaKey = (
    org?.verticalesActivas ??
    (cacheCoincide ? verticalesEnCache : null) ??
    []
  ).join(',');

  return useMemo(
    () =>
      resolverPacksVerticalConocida(
        verticalKey,
        flagsRef,
        listaKey ? listaKey.split(',') : null
      ),
    [verticalKey, flagsRef, listaKey]
  );
}
