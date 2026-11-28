import { useMemo } from 'react';
import {
  evaluarVerticalPacks,
  parsearPacksEntorno,
  type EvaluacionVerticalPacks,
  type OverridesVerticalPacks,
  type VerticalSalon,
} from './verticales';
import {
  obtenerEtiquetaWorkspacePorVertical,
  type EtiquetaWorkspaceVertical,
} from '@/lib/organizations/navegacion';

export interface OrigenOrganizacionPacks {
  vertical?: VerticalSalon | string | null;
  featureFlags?: OverridesVerticalPacks | Record<string, unknown> | null;
}

export interface VerticalPacksResueltos extends EvaluacionVerticalPacks {
  etiquetaWorkspace: EtiquetaWorkspaceVertical;
}

export function resolverPacksOrganizacion(
  org?: OrigenOrganizacionPacks | null
): VerticalPacksResueltos {
  const evaluacion = evaluarVerticalPacks({
    vertical: org?.vertical,
    entornoPackOverrides: parsearPacksEntorno(process.env.NEXT_PUBLIC_VELLI_FLAGS),
    salonPackOverrides: org?.featureFlags ?? null,
  });

  return {
    ...evaluacion,
    etiquetaWorkspace: obtenerEtiquetaWorkspacePorVertical(evaluacion.verticalEfectiva),
  };
}

export function useVerticalPacks(
  org?: OrigenOrganizacionPacks | null
): VerticalPacksResueltos {
  const verticalKey = org?.vertical ?? null;
  const flagsRef = org?.featureFlags ?? null;

  return useMemo(
    () =>
      resolverPacksOrganizacion({
        vertical: verticalKey,
        featureFlags: flagsRef,
      }),
    [verticalKey, flagsRef]
  );
}
