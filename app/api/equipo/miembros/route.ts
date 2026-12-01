import { requireOrgAccess } from '@/lib/api/auth';
import { checkRateLimit, equipoMiembrosLimiter } from '@/lib/api/rateLimit';
import { leerResumenAccesoEquipo } from '@/lib/equipo/servidor';
import { respuestaError, respuestaJson } from '@/lib/equipo/respuestas';
import { rolesConPermiso } from '@/lib/organizations/rbac';

// ── GET /api/equipo/miembros ───────────────────────────────────────────────
// Equipo con acceso del estudio activo (#06): miembros con su correo real
// (`auth.users`), invitaciones abiertas y cupo de especialistas del plan.
// Solo `owner` y `manager` (`members:manage_specialists`). El correo y el
// nombre de cada cuenta se leen con `service_role` únicamente para los
// `user_id` que la RLS de la sesión ya devolvió como miembros. Rate limit por
// usuario, separado del de invitaciones.
export async function GET() {
  const access = await requireOrgAccess({
    allowedRoles: rolesConPermiso('members:manage_specialists'),
  });
  if (access.response) return access.response;

  const rl = await checkRateLimit(equipoMiembrosLimiter(), `equipo_miembros:${access.user.id}`);
  if (!rl.ok) {
    return respuestaError('Demasiadas consultas del equipo. Espera un momento.', 429);
  }

  try {
    const resumen = await leerResumenAccesoEquipo({
      supabase: access.supabase,
      organizationId: access.membership.organizationId,
      actorUserId: access.user.id,
      actorRole: access.membership.role,
    });
    return respuestaJson(resumen);
  } catch (err) {
    console.error('[api.equipo.miembros]', err);
    return respuestaError('No se pudo cargar el equipo del estudio', 500);
  }
}
