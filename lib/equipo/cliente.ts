// ══════════════════════════════════════════════════════════════════════════
// Equipo con acceso · llamadas del navegador a `/api/equipo/*` (#05, #06).
// Los tipos viajan sin token ni hash: el enlace de una invitación solo llega
// una vez, en la respuesta de `crearInvitacionEquipo`.
// ══════════════════════════════════════════════════════════════════════════

import type { CupoEspecialistas } from './cupos';
import type { CodigoErrorInvitacion, EnlacesInvitacion, RolInvitacion } from './invitaciones';
import type { InvitacionEquipo, MiembroEquipo, ResumenAccesoEquipo } from './servidor';

export type { CupoEspecialistas, InvitacionEquipo, MiembroEquipo, ResumenAccesoEquipo };

export class ErrorEquipo extends Error {
  readonly codigo: string | null;
  readonly status: number;
  constructor(mensaje: string, status: number, codigo: string | null) {
    super(mensaje);
    this.name = 'ErrorEquipo';
    this.status = status;
    this.codigo = codigo;
  }
}

async function solicitar<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const datos = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ErrorEquipo(
      typeof datos.error === 'string' ? datos.error : 'No se pudo completar la acción',
      res.status,
      typeof datos.codigo === 'string' ? datos.codigo : null
    );
  }
  return datos as T;
}

/** Miembros con correo, invitaciones abiertas y cupo del plan (owner/manager). */
export function obtenerResumenEquipo(): Promise<ResumenAccesoEquipo> {
  return solicitar<ResumenAccesoEquipo>('/api/equipo/miembros');
}

export interface InvitacionCreada {
  invitacion: InvitacionEquipo;
  enlaces: EnlacesInvitacion;
}

export function crearInvitacionEquipo(params: {
  email: string;
  role: RolInvitacion;
  estilistaId?: string | null;
}): Promise<InvitacionCreada> {
  return solicitar<InvitacionCreada>('/api/equipo/invitaciones', {
    method: 'POST',
    body: JSON.stringify({
      email: params.email,
      role: params.role,
      estilistaId: params.estilistaId ?? null,
    }),
  });
}

export function revocarInvitacionEquipo(id: string): Promise<{ ok: true }> {
  return solicitar<{ ok: true }>(`/api/equipo/invitaciones/${encodeURIComponent(id)}/revocar`, {
    method: 'POST',
  });
}

export function revocarAccesoMiembro(
  id: string
): Promise<{ ok: true; estudioPropioRecuperado: boolean }> {
  return solicitar(`/api/equipo/miembros/${encodeURIComponent(id)}/revocar`, { method: 'POST' });
}

export type { CodigoErrorInvitacion };
