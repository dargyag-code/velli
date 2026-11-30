import { requireOrgAccess } from '@/lib/api/auth';
import { checkRateLimit, importarClientesLimiter } from '@/lib/api/rateLimit';
import {
  CONSENTIMIENTO_CLIENTES_IMPORTADOS,
  MAX_BYTES_SOLICITUD_IMPORTACION,
  analizarImportacionClientes,
  construirFilasNuevosClientes,
  validarSolicitudImportacion,
  type ContactoExistente,
} from '@/lib/clientas/importarCsv';
import {
  insertarClientesImportados,
  leerContactosClientesOrganizacion,
} from '@/lib/clientas/importarServidor';
import { rolesConPermiso } from '@/lib/organizations/rbac';
import { todayISO } from '@/lib/utils';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function respuestaError(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: NO_STORE_HEADERS });
}

// ── POST /api/clientas/importar ────────────────────────────────────────────
// Importación masiva de clientes desde CSV (#02). El navegador solo envía los
// valores ya mapeados por columna; aquí se repite toda la validación y la
// detección de duplicados contra los clientes de la organización, y se
// insertan solo los clientes nuevos (nunca se modifica uno existente).
// Permiso `clients:import` (owner / manager): la RLS de `clientas` deja
// insertar a cualquier miembro, así que la regla se aplica en este handler.
export async function POST(req: Request) {
  let texto: string;
  try {
    texto = await req.text();
  } catch {
    return respuestaError('Solicitud inválida', 400);
  }
  if (texto.length > MAX_BYTES_SOLICITUD_IMPORTACION) {
    return respuestaError('El archivo es demasiado grande para una sola importación', 413);
  }

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return respuestaError('JSON inválido', 400);
  }

  const solicitud = validarSolicitudImportacion(cuerpo);
  if (!solicitud.ok) {
    return respuestaError(solicitud.error, 400);
  }

  const access = await requireOrgAccess({
    organizationId: solicitud.organizationId,
    allowedRoles: rolesConPermiso('clients:import'),
  });
  if (access.response) {
    return access.response;
  }

  const rl = await checkRateLimit(importarClientesLimiter(), `importar_clientes:${access.user.id}`);
  if (!rl.ok) {
    return respuestaError('Hiciste varias importaciones seguidas. Espera un momento.', 429);
  }

  const organizationId = access.membership.organizationId;

  let existentes: ContactoExistente[];
  try {
    existentes = await leerContactosClientesOrganizacion(access.supabase, organizationId);
  } catch (err) {
    console.error('[api.clientas.importar.existentes]', err);
    return respuestaError('No se pudieron revisar los clientes actuales del estudio', 500);
  }

  const analisis = analizarImportacionClientes({
    filas: solicitud.filas,
    existentes,
    hoyYmd: todayISO(),
  });

  const filas = construirFilasNuevosClientes(analisis.clientes, {
    userId: access.user.id,
    organizationId,
  });

  let insertados = 0;
  try {
    insertados = await insertarClientesImportados(access.supabase, filas);
  } catch (err) {
    console.error('[api.clientas.importar.insertar]', err);
    return respuestaError('No se pudieron guardar los clientes. No se importó ninguno.', 500);
  }

  return Response.json(
    {
      ok: true,
      insertados,
      resumen: analisis.resumen,
      consentimiento: CONSENTIMIENTO_CLIENTES_IMPORTADOS,
    },
    { status: insertados > 0 ? 201 : 200, headers: NO_STORE_HEADERS }
  );
}
