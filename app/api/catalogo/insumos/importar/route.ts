import { requireOrgAccess } from '@/lib/api/auth';
import { checkRateLimit, importarCatalogoLimiter } from '@/lib/api/rateLimit';
import {
  COLUMNAS_PLANTILLA_INSUMOS,
  MAX_BYTES_SOLICITUD_CATALOGO,
  MAX_FILAS_IMPORTACION_INSUMOS,
  analizarImportacionInsumos,
  construirFilasInsumosImportados,
  validarSolicitudImportacionCatalogo,
} from '@/lib/catalogo/importarCsv';
import {
  insertarInsumosImportados,
  leerContextoEspecialidadesOrganizacion,
  leerInsumosExistentesOrganizacion,
} from '@/lib/catalogo/importarServidor';
import { rolesConPermiso } from '@/lib/organizations/rbac';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function respuestaError(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: NO_STORE_HEADERS });
}

// ── POST /api/catalogo/insumos/importar ────────────────────────────────────
// Importación de insumos desde CSV (#02 fase 2). Se repite toda la validación
// y la detección de duplicados (nombre y marca) contra los insumos activos del
// estudio, y se insertan solo los nuevos en una sola sentencia (nunca se
// modifica uno existente ni su costo). Permiso `catalog:calibrate_costs`
// (owner/manager): los costos de compra son privados del estudio.
export async function POST(req: Request) {
  let texto: string;
  try {
    texto = await req.text();
  } catch {
    return respuestaError('Solicitud inválida', 400);
  }
  if (texto.length > MAX_BYTES_SOLICITUD_CATALOGO) {
    return respuestaError('El archivo es demasiado grande para una sola importación', 413);
  }

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return respuestaError('JSON inválido', 400);
  }

  const solicitud = validarSolicitudImportacionCatalogo(cuerpo, {
    campos: COLUMNAS_PLANTILLA_INSUMOS,
    maxFilas: MAX_FILAS_IMPORTACION_INSUMOS,
    nombrePlural: 'insumos',
  });
  if (!solicitud.ok) return respuestaError(solicitud.error, 400);

  const access = await requireOrgAccess({
    organizationId: solicitud.organizationId,
    allowedRoles: rolesConPermiso('catalog:calibrate_costs'),
  });
  if (access.response) return access.response;

  const rl = await checkRateLimit(importarCatalogoLimiter(), `importar_catalogo:${access.user.id}`);
  if (!rl.ok) {
    return respuestaError('Hiciste varias importaciones seguidas. Espera un momento.', 429);
  }

  const organizationId = access.membership.organizationId;

  let contexto;
  let existentes;
  try {
    [contexto, existentes] = await Promise.all([
      leerContextoEspecialidadesOrganizacion(access.supabase, organizationId),
      leerInsumosExistentesOrganizacion(access.supabase, organizationId),
    ]);
  } catch (err) {
    console.error('[api.catalogo.insumos.importar.existentes]', err);
    return respuestaError('No se pudieron revisar los insumos actuales del estudio', 500);
  }

  const analisis = analizarImportacionInsumos({ filas: solicitud.filas, existentes, contexto });
  const filas = construirFilasInsumosImportados(analisis.importables, {
    userId: access.user.id,
    organizationId,
  });

  let insertados = 0;
  try {
    insertados = await insertarInsumosImportados(access.supabase, filas);
  } catch (err) {
    console.error('[api.catalogo.insumos.importar.insertar]', err);
    return respuestaError('No se pudieron guardar los insumos. No se importó ninguno.', 500);
  }

  return Response.json(
    { ok: true, insertados, resumen: analisis.resumen },
    { status: insertados > 0 ? 201 : 200, headers: NO_STORE_HEADERS }
  );
}
