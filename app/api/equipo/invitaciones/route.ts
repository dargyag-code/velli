import { requireOrgAccess } from '@/lib/api/auth';
import { checkRateLimit, invitacionesEquipoLimiter } from '@/lib/api/rateLimit';
import {
  contarReservasInvitaciones,
  evaluarCupoEspecialistas,
  invitacionSumaEspecialista,
  topeEspecialistasPlan,
  validarRolInvitacion,
} from '@/lib/equipo/cupos';
import {
  calcularVencimientoInvitacion,
  construirEnlacesInvitacion,
  esCorreoValido,
  esRolInvitacion,
  generarTokenInvitacion,
  hashTokenInvitacion,
  mensajeErrorInvitacion,
  normalizarCorreo,
  resolverOrigenEnlace,
} from '@/lib/equipo/invitaciones';
import { leerCuerpoJson, respuestaError, respuestaJson } from '@/lib/equipo/respuestas';
import {
  leerEstilistasOrganizacion,
  leerFeaturesSesion,
  listarInvitacionesAbiertas,
  listarMiembrosConCorreo,
} from '@/lib/equipo/servidor';
import { rolesConPermiso } from '@/lib/organizations/rbac';
import { APP_URL } from '@/lib/sitio';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── POST /api/equipo/invitaciones ──────────────────────────────────────────
// Crea una invitación de equipo (#05) y devuelve el enlace `/unirse/<token>`
// una sola vez (en la base queda solo el hash). Reglas en servidor:
// - `owner` invita Especialista o Administración; `manager`, solo Especialista.
// - Administración exige plan Salón o Corporativo.
// - Tope de especialistas activos del plan (soft cap) cuando la invitación
//   creará o reactivará un especialista.
// - Reinvitar el mismo correo o especialista revoca la invitación abierta.
export async function POST(req: Request) {
  const cuerpo = await leerCuerpoJson(req);
  if (!cuerpo) return respuestaError('Solicitud inválida', 400);

  const correo = normalizarCorreo(typeof cuerpo.email === 'string' ? cuerpo.email : '');
  if (!esCorreoValido(correo)) {
    return respuestaError('Escribe un correo válido para la invitación', 400);
  }
  const rol = cuerpo.role;
  if (!esRolInvitacion(rol)) {
    return respuestaError('Elige el rol: Especialista o Administración', 400);
  }
  const estilistaId =
    typeof cuerpo.estilistaId === 'string' && cuerpo.estilistaId.trim()
      ? cuerpo.estilistaId.trim()
      : null;
  if (estilistaId && !UUID_REGEX.test(estilistaId)) {
    return respuestaError('Especialista inválido', 400);
  }

  const access = await requireOrgAccess({
    allowedRoles: rolesConPermiso('members:manage_specialists'),
  });
  if (access.response) return access.response;

  const rl = await checkRateLimit(invitacionesEquipoLimiter(), `invitar:${access.user.id}`);
  if (!rl.ok) {
    return respuestaError('Enviaste varias invitaciones seguidas. Espera un momento.', 429);
  }

  const { supabase, membership, user } = access;
  const organizationId = membership.organizationId;

  try {
    const features = await leerFeaturesSesion(supabase);
    const permiso = validarRolInvitacion({ actor: membership, rol, features });
    if (!permiso.ok) {
      return permiso.motivo === 'plan_sin_administradores'
        ? respuestaError(mensajeErrorInvitacion('plan_sin_administradores'), 403, 'plan_sin_administradores')
        : respuestaError('Tu rol solo puede invitar especialistas', 403, 'rol_no_permitido');
    }

    const estilistas = await leerEstilistasOrganizacion(supabase, organizationId);
    const especialista = estilistaId ? estilistas.find((e) => e.id === estilistaId) ?? null : null;
    if (estilistaId && !especialista) {
      return respuestaError('Ese especialista no pertenece a tu estudio', 404);
    }

    const [miembros, abiertas] = await Promise.all([
      listarMiembrosConCorreo({
        supabase,
        organizationId,
        actorUserId: user.id,
        estilistas,
      }),
      listarInvitacionesAbiertas(supabase, organizationId),
    ]);

    if (miembros.some((m) => m.email === correo)) {
      return respuestaError('Esa cuenta ya tiene acceso al estudio', 409, 'ya_es_miembro');
    }
    if (
      especialista?.activo &&
      especialista.memberId &&
      miembros.some((m) => m.userId === especialista.memberId)
    ) {
      return respuestaError(
        'Ese especialista ya tiene una cuenta con acceso. Revoca ese acceso antes de invitar otra.',
        409,
        'especialista_con_otra_cuenta'
      );
    }

    // Las invitaciones que esta reemplaza no reservan lugar.
    const reemplazadas = abiertas.filter(
      (inv) => inv.email === correo || (estilistaId !== null && inv.estilistaId === estilistaId)
    );
    const idsReemplazadas = new Set(reemplazadas.map((inv) => inv.id));
    const activos = new Set(estilistas.filter((e) => e.activo).map((e) => e.id));
    const cupo = evaluarCupoEspecialistas({
      tope: topeEspecialistasPlan(features),
      activos: activos.size,
      reservados: contarReservasInvitaciones(
        abiertas.filter((inv) => !idsReemplazadas.has(inv.id)),
        activos
      ),
    });
    if (invitacionSumaEspecialista({ rol, especialista }) && cupo.lleno) {
      return respuestaError(mensajeErrorInvitacion('tope_especialistas'), 409, 'tope_especialistas');
    }

    if (reemplazadas.length > 0) {
      const { error: errRevocar } = await supabase
        .from('organization_invitations')
        .update({ revoked_at: new Date().toISOString(), revoked_by: user.id })
        .in('id', [...idsReemplazadas])
        .eq('organization_id', organizationId)
        .is('accepted_at', null)
        .is('revoked_at', null);
      if (errRevocar) throw errRevocar;
    }

    const token = generarTokenInvitacion();
    const tokenHash = await hashTokenInvitacion(token);
    const vence = calcularVencimientoInvitacion();

    const { data: creada, error: errCrear } = await supabase
      .from('organization_invitations')
      .insert({
        organization_id: organizationId,
        email: correo,
        role: rol,
        estilista_id: estilistaId,
        token_hash: tokenHash,
        invited_by: user.id,
        expires_at: vence.toISOString(),
      })
      .select('id, email, role, estilista_id, expires_at, created_at')
      .single();

    if (errCrear || !creada) {
      const codigo = (errCrear as { code?: string } | null)?.code;
      const mensaje = (errCrear as { message?: string } | null)?.message ?? '';
      if (codigo === '23505') {
        return respuestaError('Ya hay una invitación abierta para ese correo', 409, 'invitacion_abierta');
      }
      if (mensaje.includes('PLAN_SIN_ADMINISTRADORES')) {
        return respuestaError(mensajeErrorInvitacion('plan_sin_administradores'), 403, 'plan_sin_administradores');
      }
      if (codigo === '42501') {
        return respuestaError('Tu rol no puede crear esta invitación', 403, 'rol_no_permitido');
      }
      throw errCrear ?? new Error('Invitación sin respuesta');
    }

    const nombreEstudio = await leerNombreEstudio(supabase, organizationId);
    const enlaces = construirEnlacesInvitacion({
      origen: resolverOrigenEnlace(req.url, APP_URL),
      token,
      correo,
      telefono: especialista?.telefono ?? null,
      nombreEstudio,
      nombreInvitado: especialista?.nombre ?? null,
      rol,
      venceEn: vence,
    });

    const fila = creada as Record<string, unknown>;
    return respuestaJson(
      {
        invitacion: {
          id: String(fila.id),
          email: String(fila.email),
          role: rol,
          estilistaId: typeof fila.estilista_id === 'string' ? fila.estilista_id : null,
          expiresAt: String(fila.expires_at),
          createdAt: String(fila.created_at),
          estado: 'pendiente',
        },
        enlaces,
      },
      201
    );
  } catch (err) {
    console.error('[api.equipo.invitaciones.crear]', err);
    return respuestaError('No se pudo crear la invitación', 500);
  }
}

async function leerNombreEstudio(
  supabase: Parameters<typeof leerEstilistasOrganizacion>[0],
  organizationId: string
): Promise<string> {
  const [{ data: marca }, { data: org }] = await Promise.all([
    supabase
      .from('brand_settings')
      .select('display_name')
      .eq('organization_id', organizationId)
      .maybeSingle(),
    supabase.from('organizations').select('name').eq('id', organizationId).maybeSingle(),
  ]);
  return (
    (marca as { display_name?: string | null } | null)?.display_name?.trim() ||
    (org as { name?: string | null } | null)?.name?.trim() ||
    'tu estudio'
  );
}
