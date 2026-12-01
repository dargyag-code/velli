import { requireOrgAccess } from '@/lib/api/auth';
import { checkRateLimit, invitacionesEquipoLimiter } from '@/lib/api/rateLimit';
import { respuestaError, respuestaJson } from '@/lib/equipo/respuestas';
import { restaurarEstudioPropioSiQuedaSinAcceso } from '@/lib/equipo/servidor';
import { canAssignMemberRole, esOrgRole, rolesConPermiso } from '@/lib/organizations/rbac';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── POST /api/equipo/miembros/[id]/revocar ─────────────────────────────────
// Revoca el acceso de una cuenta del equipo: su membresía queda inactiva y se
// desvincula de su fila de especialista. NO borra la fila en `estilistas` ni
// cambia su estado (sigue en nómina si estaba activa), ni toca su historial de
// cobros, citas o liquidaciones. La cuenta titular no se revoca y `manager`
// solo revoca especialistas (misma regla que la RLS de `organization_members`).
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) return respuestaError('Miembro inválido', 400);

  const access = await requireOrgAccess({
    allowedRoles: rolesConPermiso('members:manage_specialists'),
  });
  if (access.response) return access.response;

  const rl = await checkRateLimit(invitacionesEquipoLimiter(), `invitar:${access.user.id}`);
  if (!rl.ok) {
    return respuestaError('Hiciste varios cambios seguidos. Espera un momento.', 429);
  }

  const { supabase, membership, user } = access;
  const organizationId = membership.organizationId;

  const { data: fila, error: errLeer } = await supabase
    .from('organization_members')
    .select('id, user_id, role, active')
    .eq('id', id)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (errLeer) {
    console.error('[api.equipo.miembros.revocar.leer]', errLeer);
    return respuestaError('No se pudo revisar la cuenta', 500);
  }

  const miembro = fila as { id: string; user_id: string; role: unknown; active: boolean } | null;
  if (!miembro || !esOrgRole(miembro.role)) {
    return respuestaError('Esa cuenta no pertenece a tu estudio', 404);
  }
  if (!miembro.active) {
    return respuestaError('Esa cuenta ya no tiene acceso', 409, 'acceso_revocado');
  }
  if (miembro.user_id === user.id) {
    return respuestaError('No puedes revocar tu propio acceso', 400, 'propia_cuenta');
  }
  if (miembro.role === 'owner') {
    return respuestaError('El acceso de la cuenta titular no se revoca', 403, 'cuenta_titular');
  }
  if (!canAssignMemberRole(membership, miembro.role, organizationId)) {
    return respuestaError('Tu rol solo puede revocar el acceso de especialistas', 403, 'rol_no_permitido');
  }

  const { data: actualizada, error: errRevocar } = await supabase
    .from('organization_members')
    .update({ active: false })
    .eq('id', miembro.id)
    .eq('organization_id', organizationId)
    .eq('active', true)
    .select('id');
  if (errRevocar || !Array.isArray(actualizada) || actualizada.length === 0) {
    console.error('[api.equipo.miembros.revocar]', errRevocar);
    return respuestaError('No se pudo revocar el acceso', 500);
  }

  // La fila de especialista sigue (nómina e historial); solo pierde el vínculo.
  const { error: errDesvincular } = await supabase
    .from('estilistas')
    .update({ member_id: null })
    .eq('organization_id', organizationId)
    .eq('member_id', miembro.user_id);
  if (errDesvincular) {
    console.error('[api.equipo.miembros.revocar.desvincular]', errDesvincular);
  }

  let estudioPropioRecuperado = false;
  try {
    estudioPropioRecuperado = await restaurarEstudioPropioSiQuedaSinAcceso(miembro.user_id);
  } catch (err) {
    console.error('[api.equipo.miembros.revocar.estudioPropio]', err);
  }

  return respuestaJson({ ok: true, id: miembro.id, estudioPropioRecuperado });
}
