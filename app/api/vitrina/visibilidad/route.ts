import { requireOrgAccess } from '@/lib/api/auth';
import { checkRateLimit, vitrinaVisibilidadLimiter } from '@/lib/api/rateLimit';
import { normalizarFeatureFlagsOrganizacion } from '@/lib/organizations';
import { createAdminClient } from '@/lib/supabase/admin';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function PATCH(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      { error: 'Cuerpo JSON inválido' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json(
      { error: 'Solicitud inválida' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { organizationId, visible } = body as {
    organizationId?: unknown;
    visible?: unknown;
  };

  if (typeof visible !== 'boolean') {
    return Response.json(
      { error: 'El estado de visibilidad debe ser booleano' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const orgIdSolicitada =
    typeof organizationId === 'string' && organizationId.trim()
      ? organizationId.trim()
      : undefined;

  const auth = await requireOrgAccess({
    organizationId: orgIdSolicitada,
    allowedRoles: ['owner', 'manager'],
  });
  if (auth.response) {
    return auth.response;
  }

  const rl = await checkRateLimit(vitrinaVisibilidadLimiter(), auth.user.id);
  if (!rl.ok) {
    return Response.json(
      { error: 'Demasiados cambios seguidos. Intenta de nuevo en unos minutos.' },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  const orgId = auth.membership.organizationId;
  const admin = createAdminClient();

  const { data: orgRow, error: readErr } = await admin
    .from('organizations')
    .select('id, feature_flags')
    .eq('id', orgId)
    .maybeSingle();

  if (readErr || !orgRow) {
    return Response.json(
      { error: 'No se pudo consultar la organización activa' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const flagsActuales = normalizarFeatureFlagsOrganizacion(
    (orgRow as { feature_flags?: unknown }).feature_flags
  );
  const flagsSiguientes: Record<string, unknown> = {
    ...flagsActuales,
    vitrina_publica_visible: visible,
  };

  const { error: updErr } = await admin
    .from('organizations')
    .update({ feature_flags: flagsSiguientes })
    .eq('id', orgId);

  if (updErr) {
    return Response.json(
      { error: 'No se pudo guardar la visibilidad de tu vitrina' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return Response.json(
    { ok: true, visible },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
