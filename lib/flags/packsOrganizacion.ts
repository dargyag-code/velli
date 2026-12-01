// ══════════════════════════════════════════════════════════════════════════
// Packs de la organización · funciones puras (servidor y cliente).
//
// El hook `useVerticalPacks` vive aparte (`./useVerticalPacks`) porque lee la
// caché de sesión del navegador con `useSyncExternalStore`: el barril
// `@/lib/flags` lo importan rutas de servidor y solo puede exportar esto.
// ══════════════════════════════════════════════════════════════════════════

import {
  VERTICAL_POR_DEFECTO,
  evaluarVerticalPacks,
  parsearPacksEntorno,
  type EvaluacionVerticalPacks,
  type OverridesVerticalPacks,
  type VerticalSalon,
} from './verticales';
import {
  ETIQUETA_WORKSPACE_EN_CARGA,
  obtenerEtiquetaWorkspace,
  type EtiquetaWorkspaceVertical,
} from '@/lib/organizations/navegacion';

export interface OrigenOrganizacionPacks {
  /** `undefined` mientras la página aún no ha leído la organización. */
  vertical?: VerticalSalon | string | null;
  /** Especialidades activas del salón (#24); sin lista, solo la principal. */
  verticalesActivas?: ReadonlyArray<VerticalSalon | string> | null;
  featureFlags?: OverridesVerticalPacks | Record<string, unknown> | null;
}

export interface VerticalPacksResueltos extends EvaluacionVerticalPacks {
  etiquetaWorkspace: EtiquetaWorkspaceVertical;
  /**
   * `true` mientras ni la página ni la caché de sesión conocen la especialidad
   * del estudio. En ese estado los packs quedan apagados, la etiqueta del
   * Workspace es neutra y `verticalEfectiva` es solo un valor de relleno: no
   * debe pintarse nada propio de una especialidad (#01).
   */
  cargandoVertical: boolean;
}

export function resolverPacksOrganizacion(
  org?: OrigenOrganizacionPacks | null
): VerticalPacksResueltos {
  const evaluacion = evaluarVerticalPacks({
    vertical: org?.vertical,
    verticalesActivas: org?.verticalesActivas ?? null,
    entornoPackOverrides: parsearPacksEntorno(process.env.NEXT_PUBLIC_VELLI_FLAGS),
    salonPackOverrides: org?.featureFlags ?? null,
  });

  return {
    ...evaluacion,
    etiquetaWorkspace: obtenerEtiquetaWorkspace(
      evaluacion.verticalEfectiva,
      evaluacion.verticalesActivas
    ),
    cargandoVertical: false,
  };
}

/** Packs mientras la especialidad aún no se conoce: todo apagado y etiqueta neutra. */
export function resolverPacksEnCarga(): VerticalPacksResueltos {
  return {
    verticalEfectiva: VERTICAL_POR_DEFECTO,
    verticalesActivas: [VERTICAL_POR_DEFECTO],
    esHibrido: false,
    packs: { hair_clinical_pack: false },
    hairClinical: {
      packActivo: false,
      verticalEfectiva: VERTICAL_POR_DEFECTO,
      diagnosticoCapilar: false,
      colorimetria: false,
      reglasColorimetria: [],
      visagismo: false,
    },
    etiquetaWorkspace: ETIQUETA_WORKSPACE_EN_CARGA,
    cargandoVertical: true,
  };
}

/**
 * Especialidad que ya se conoce para pintar la página: primero la que leyó la
 * página y, mientras tanto, la de la caché de sesión.
 * - `undefined`: nadie la conoce todavía (primera carga de la pestaña).
 * - `null`: la cuenta no tiene organización; rige la vertical por defecto.
 */
export function resolverVerticalConocida(
  org: OrigenOrganizacionPacks | null | undefined,
  verticalEnCache: VerticalSalon | null | undefined
): VerticalSalon | string | null | undefined {
  const deLaPagina = org === null ? null : org?.vertical;
  if (deLaPagina !== undefined && deLaPagina !== null) return deLaPagina;
  if (verticalEnCache !== undefined) return verticalEnCache;
  return deLaPagina;
}

/** Packs para una especialidad conocida o, si aún no se conoce, el estado de carga. */
export function resolverPacksVerticalConocida(
  vertical: VerticalSalon | string | null | undefined,
  featureFlags?: OrigenOrganizacionPacks['featureFlags'],
  verticalesActivas?: OrigenOrganizacionPacks['verticalesActivas']
): VerticalPacksResueltos {
  if (vertical === undefined) return resolverPacksEnCarga();
  return resolverPacksOrganizacion({
    vertical,
    verticalesActivas: verticalesActivas ?? null,
    featureFlags: featureFlags ?? null,
  });
}
