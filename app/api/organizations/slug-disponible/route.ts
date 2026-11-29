import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/auth';
import { checkRateLimit, validateLimiter } from '@/lib/api/rateLimit';
import {
  esSlugOrganizacionValido,
  normalizarSlugOrganizacion,
} from '@/lib/organizations/brand';
import { createAdminClient } from '@/lib/supabase/admin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const auth = await requireUser();
  if (auth.response) {
    return auth.response;
  }

  const rl = await checkRateLimit(validateLimiter(), `slug-check:${auth.user.id}`);
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Demasiadas consultas seguidas. Intenta de nuevo en un momento.' },
      { status: 429, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawSlug = searchParams.get('slug') ?? '';
  const rawExcludeOrgId = (searchParams.get('excludeOrgId') ?? '').trim();

  const slugNormalizado = normalizarSlugOrganizacion(rawSlug);
  if (!esSlugOrganizacionValido(slugNormalizado)) {
    return NextResponse.json(
      {
        valido: false,
        disponible: false,
        slugNormalizado,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const admin = createAdminClient();

    let excludeOrgIdAutorizado: string | null = null;
    if (UUID_REGEX.test(rawExcludeOrgId)) {
      const { data: ownMembership } = await auth.supabase
        .from('organization_members')
        .select('organization_id')
        .eq('user_id', auth.user.id)
        .eq('organization_id', rawExcludeOrgId)
        .eq('active', true)
        .limit(1);

      if (Array.isArray(ownMembership) && ownMembership.length > 0) {
        excludeOrgIdAutorizado = rawExcludeOrgId;
      }
    }

    const { data, error } = await admin
      .from('organizations')
      .select('id')
      .eq('slug', slugNormalizado)
      .limit(2);

    if (error) {
      return NextResponse.json(
        { error: 'No se pudo verificar la disponibilidad del enlace.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const conflicto = (data ?? []).some(
      (row) => String((row as { id?: string }).id ?? '') !== (excludeOrgIdAutorizado ?? '')
    );

    return NextResponse.json(
      {
        valido: true,
        disponible: !conflicto,
        slugNormalizado,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'No se pudo verificar la disponibilidad del enlace.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
