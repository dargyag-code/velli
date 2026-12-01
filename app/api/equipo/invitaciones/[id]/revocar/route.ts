import { requireOrgAccess } from '@/lib/api/auth';
import { checkRateLimit, invitacionesEquipoLimiter } from '@/lib/api/rateLimit';
import { respuestaError, respuestaJson } from '@/lib/equipo/respuestas';
import { rolesConPermiso } from '@/lib/organizations/rbac';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── POST /api/equipo/invitaciones/[id]/revocar ─────────────────────────────
// Revoca una invitación abierta: el enlace deja de servir. No se borra (queda
// el historial con quién y cuándo la revocó). La RLS de
// `organization_invitations` deja a `manager` revocar solo especialistas.
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) return respuestaError('Invitación inválida', 400);

  const access = await requireOrgAccess({
    allowedRoles: rolesConPermiso('members:manage_specialists'),
  });
  if (access.response) return access.response;

  const rl = await checkRateLimit(invitacionesEquipoLimiter(), `invitar:${access.user.id}`);
  if (!rl.ok) {
    return respuestaError('Hiciste varios cambios seguidos. Espera un momento.', 429);
  }

  const { data, error } = await access.supabase
    .from('organization_invitations')
    .update({ revoked_at: new Date().toISOString(), revoked_by: access.user.id })
    .eq('id', id)
    .eq('organization_id', access.membership.organizationId)
    .is('accepted_at', null)
    .is('revoked_at', null)
    .select('id');

  if (error) {
    console.error('[api.equipo.invitaciones.revocar]', error);
    return respuestaError('No se pudo revocar la invitación', 500);
  }
  if (!Array.isArray(data) || data.length === 0) {
    return respuestaError(
      'La invitación ya no está abierta o tu rol no puede revocarla',
      409,
      'invitacion_cerrada'
    );
  }
  return respuestaJson({ ok: true, id });
}
