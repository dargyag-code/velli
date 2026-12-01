// ══════════════════════════════════════════════════════════════════════════
// Activar una especialidad o cambiar de giro (#24 + #12) · funciones puras.
//
// «Cambiar de giro y reemplazar menú» archiva (nunca borra):
// - los servicios activos de otras especialidades que NO tienen cobros
//   (los que sí tienen cobros siguen activos para no tocar ese historial), y
// - los insumos semilla de la especialidad que se deja que siguen sin uso:
//   precio nunca revisado por el estudio y sin cotizaciones que los usen.
// Todo lo archivado se reactiva desde Servicios y tarifas.
// ══════════════════════════════════════════════════════════════════════════

import {
  especialidadDeServicio,
  type ContextoEspecialidades,
  type ServicioConEspecialidad,
} from '@/lib/especialidades';
import type { VerticalSalon } from '@/lib/flags/verticales';
import { especialidadInsumoSemilla } from '@/lib/semilla-financiera';

export type OpcionActivarEspecialidad = 'agregar_recomendados' | 'cambiar_giro' | 'solo_activar';

export const OPCIONES_ACTIVAR_ESPECIALIDAD: readonly OpcionActivarEspecialidad[] = [
  'agregar_recomendados',
  'cambiar_giro',
  'solo_activar',
] as const;

export interface ServicioPlanGiro extends ServicioConEspecialidad {
  readonly id: string;
  readonly nombre: string;
  readonly activo: boolean;
}

export interface InsumoPlanGiro {
  readonly id: string;
  readonly nombre: string;
  readonly activo: boolean;
  readonly perfilExtendido?: Record<string, unknown> | null;
  readonly precioActualizadoAt: string;
  readonly createdAt: string;
}

export interface PlanCambioGiro {
  readonly nueva: VerticalSalon;
  /** Servicios de otras especialidades sin cobros: se archivan. */
  readonly serviciosArchivar: ServicioPlanGiro[];
  /** Servicios de otras especialidades con cobros: siguen activos. */
  readonly serviciosConCobros: ServicioPlanGiro[];
  /** Insumos semilla de la especialidad anterior sin uso: se archivan (#12). */
  readonly insumosArchivar: InsumoPlanGiro[];
  /** Insumos semilla con uso o precio revisado: siguen activos. */
  readonly insumosConUso: InsumoPlanGiro[];
}

/**
 * Insumo semilla que el estudio nunca usó: conserva el precio sembrado (igual
 * que «Costos de insumos verificados» de Reportes) y ninguna cotización lo usa.
 */
export function esInsumoSemillaSinUso(
  insumo: InsumoPlanGiro,
  insumosUsados: ReadonlySet<string>
): boolean {
  return (
    especialidadInsumoSemilla(insumo.perfilExtendido) !== null &&
    insumo.precioActualizadoAt === insumo.createdAt &&
    !insumosUsados.has(insumo.id)
  );
}

/** Servicios activos que pertenecen a otra especialidad distinta de `nueva`. */
export function serviciosDeOtrasEspecialidades<T extends ServicioPlanGiro>(
  servicios: readonly T[],
  nueva: VerticalSalon,
  contexto: ContextoEspecialidades | null | undefined
): T[] {
  return servicios.filter((s) => s.activo && especialidadDeServicio(s, contexto) !== nueva);
}

/** Insumos semilla activos de una especialidad distinta de `nueva`. */
export function insumosSemillaDeOtrasEspecialidades<T extends InsumoPlanGiro>(
  insumos: readonly T[],
  nueva: VerticalSalon
): T[] {
  return insumos.filter((p) => {
    if (!p.activo) return false;
    const especialidad = especialidadInsumoSemilla(p.perfilExtendido);
    return especialidad !== null && especialidad !== nueva;
  });
}

/** Qué archiva y qué conserva «Cambiar de giro y reemplazar menú». */
export function planificarCambioDeGiro(params: {
  nueva: VerticalSalon;
  contexto: ContextoEspecialidades | null | undefined;
  servicios: readonly ServicioPlanGiro[];
  serviciosConCobros: ReadonlySet<string>;
  insumos: readonly InsumoPlanGiro[];
  insumosUsados: ReadonlySet<string>;
}): PlanCambioGiro {
  const previos = serviciosDeOtrasEspecialidades(params.servicios, params.nueva, params.contexto);
  const semillas = insumosSemillaDeOtrasEspecialidades(params.insumos, params.nueva);
  return {
    nueva: params.nueva,
    serviciosArchivar: previos.filter((s) => !params.serviciosConCobros.has(s.id)),
    serviciosConCobros: previos.filter((s) => params.serviciosConCobros.has(s.id)),
    insumosArchivar: semillas.filter((p) => esInsumoSemillaSinUso(p, params.insumosUsados)),
    insumosConUso: semillas.filter((p) => !esInsumoSemillaSinUso(p, params.insumosUsados)),
  };
}

/** Nombres de los servicios que siguen activos después del cambio de giro. */
export function nombresActivosTrasCambio(
  servicios: readonly ServicioPlanGiro[],
  plan: Pick<PlanCambioGiro, 'serviciosArchivar'>
): string[] {
  const archivados = new Set(plan.serviciosArchivar.map((s) => s.id));
  return servicios.filter((s) => s.activo && !archivados.has(s.id)).map((s) => s.nombre);
}
