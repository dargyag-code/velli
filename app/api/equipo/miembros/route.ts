import { requireOrgAccess } from '@/lib/api/auth';
import { leerResumenAccesoEquipo } from '@/lib/equipo/servidor';
import { respuestaError, respuestaJson } from '@/lib/equipo/respuestas';
import { rolesConPermiso } from '@/lib/organizations/rbac';

// ── GET /api/equipo/miembros ───────────────────────────────────────────────
// Equipo con acceso del estudio activo (#06): miembros con su correo real
// (`auth.users`), invitaciones abiertas y cupo de especialistas del plan.
// Solo `owner` y `manager` (`members:manage_specialists`). El correo y el
// nombre de cada cuenta se leen con `service_role` únicamente para los
// `user_id` que la RLS de la sesión ya devolvió como miembros.
export async function GET() {
  const access = await requireOrgAccess({
    allowedRoles: rolesConPermiso('members:manage_specialists'),
  });
  if (access.response) return access.response;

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
