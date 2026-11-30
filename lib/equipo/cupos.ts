// ══════════════════════════════════════════════════════════════════════════
// Tope de especialistas por plan · soft cap (#05) · funciones puras.
//
// `maxEspecialistas` cuenta especialistas activos (`estilistas.activo = true`),
// con o sin cuenta de acceso. Estudio 2 · Salón 6 · Corporativo sin límite; la
// prueba gratuita se comporta como Corporativo (`featuresEfectivas`).
//
// Soft cap: un estudio que ya supera el tope sigue operando y liquidando a su
// equipo actual. Solo se bloquea crear, reactivar o invitar especialistas
// nuevos. Espejo de `estilistas_tope_plan()` en la migración del Paso 4.
// ══════════════════════════════════════════════════════════════════════════

import type { PlanFeatures } from '@/lib/subscription/plans';
import { canAssignMemberRole, type MemberContext } from '@/lib/organizations/rbac';
import type { RolInvitacion } from './invitaciones';

export interface CupoEspecialistas {
  /** `null` = sin límite. */
  readonly tope: number | null;
  readonly activos: number;
  /** Invitaciones abiertas que, al aceptarse, sumarán un especialista activo. */
  readonly reservados: number;
  /** `activos + reservados`. */
  readonly comprometidos: number;
  /** Lugares libres para sumar especialistas (`null` = sin límite). */
  readonly disponibles: number | null;
  /** No se puede crear, reactivar ni invitar a nadie que sume un especialista. */
  readonly lleno: boolean;
  /** El estudio ya tiene más activos que su tope (siguen operando). */
  readonly excedido: boolean;
}

function enteroNoNegativo(valor: number): number {
  return Number.isFinite(valor) ? Math.max(0, Math.floor(valor)) : 0;
}

export function evaluarCupoEspecialistas(params: {
  tope: number | null | undefined;
  activos: number;
  reservados?: number;
}): CupoEspecialistas {
  const activos = enteroNoNegativo(params.activos);
  const reservados = enteroNoNegativo(params.reservados ?? 0);
  const comprometidos = activos + reservados;
  const tope =
    typeof params.tope === 'number' && Number.isFinite(params.tope)
      ? enteroNoNegativo(params.tope)
      : null;

  if (tope === null) {
    return { tope: null, activos, reservados, comprometidos, disponibles: null, lleno: false, excedido: false };
  }

  return {
    tope,
    activos,
    reservados,
    comprometidos,
    disponibles: Math.max(0, tope - comprometidos),
    lleno: comprometidos >= tope,
    excedido: activos > tope,
  };
}

/** Tope del plan efectivo del estudio (`null` = sin límite). */
export function topeEspecialistasPlan(features: Pick<PlanFeatures, 'maxEspecialistas'>): number | null {
  return features.maxEspecialistas ?? null;
}

/**
 * ¿Crear o reactivar un especialista cabe en el plan? Desactivar, editar el
 * nombre o vincular una cuenta nunca se bloquean.
 */
export function puedeSumarEspecialista(cupo: CupoEspecialistas): boolean {
  return !cupo.lleno;
}

/**
 * ¿Aceptar esta invitación dejará un especialista activo más? Un especialista
 * nuevo o una fila inactiva suman; vincular una cuenta a una fila ya activa,
 * no. Administración sin fila de especialista no ocupa lugar.
 */
export function invitacionSumaEspecialista(params: {
  rol: RolInvitacion;
  especialista?: { readonly activo: boolean } | null;
}): boolean {
  if (params.especialista) return !params.especialista.activo;
  return params.rol === 'specialist';
}

export interface InvitacionReservaInput {
  readonly role: RolInvitacion;
  readonly estilistaId?: string | null;
  readonly expiresAt: string;
  readonly acceptedAt?: string | null;
  readonly revokedAt?: string | null;
}

/** Invitaciones abiertas y vigentes que reservan un lugar de especialista. */
export function contarReservasInvitaciones(
  invitaciones: ReadonlyArray<InvitacionReservaInput>,
  especialistasActivos: ReadonlySet<string>,
  ahora: Date = new Date()
): number {
  return invitaciones.filter((inv) => {
    if (inv.acceptedAt || inv.revokedAt) return false;
    const vence = Date.parse(inv.expiresAt);
    if (!Number.isFinite(vence) || vence <= ahora.getTime()) return false;
    return invitacionSumaEspecialista({
      rol: inv.role,
      especialista: inv.estilistaId
        ? { activo: especialistasActivos.has(inv.estilistaId) }
        : null,
    });
  }).length;
}

export type MotivoRolNoPermitido = 'rol_no_permitido' | 'plan_sin_administradores';

/**
 * ¿Quien invita puede dar este rol con el plan actual? `owner` da cualquier
 * rol; `manager` solo Especialista (RLS de `organization_members`). El rol
 * Administración exige plan Salón o Corporativo (o la prueba gratuita).
 */
export function validarRolInvitacion(params: {
  actor: MemberContext | null | undefined;
  rol: RolInvitacion;
  features: Pick<PlanFeatures, 'rolAdministrador'>;
}): { ok: true } | { ok: false; motivo: MotivoRolNoPermitido } {
  if (!canAssignMemberRole(params.actor, params.rol)) {
    return { ok: false, motivo: 'rol_no_permitido' };
  }
  if (params.rol === 'manager' && !params.features.rolAdministrador) {
    return { ok: false, motivo: 'plan_sin_administradores' };
  }
  return { ok: true };
}

/** Texto corto del cupo para la sección Equipo, p. ej. "2 de 6 especialistas activos". */
export function describirCupoEspecialistas(cupo: CupoEspecialistas): string {
  if (cupo.tope === null) {
    return `${cupo.activos} ${cupo.activos === 1 ? 'especialista activo' : 'especialistas activos'} · sin límite en tu plan`;
  }
  return `${cupo.activos} de ${cupo.tope} especialistas activos`;
}
