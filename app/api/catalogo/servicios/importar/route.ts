import { requireOrgAccess } from '@/lib/api/auth';
import { checkRateLimit, importarCatalogoLimiter } from '@/lib/api/rateLimit';
import {
  COLUMNAS_PLANTILLA_SERVICIOS,
  MAX_BYTES_SOLICITUD_CATALOGO,
  MAX_FILAS_IMPORTACION_SERVICIOS,
  analizarImportacionServicios,
  prepararServiciosImportados,
  validarSolicitudImportacionCatalogo,
} from '@/lib/catalogo/importarCsv';
import {
  insertarServiciosImportados,
  leerContextoEspecialidadesOrganizacion,
  leerServiciosExistentesOrganizacion,
} from '@/lib/catalogo/importarServidor';
import { rolesConPermiso } from '@/lib/organizations/rbac';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function respuestaError(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: NO_STORE_HEADERS });
}

// ── POST /api/catalogo/servicios/importar ──────────────────────────────────
// Importación de servicios desde CSV (#02 fase 2). El navegador envía solo
// los valores mapeados por columna; aquí se repite toda la validación
// (lineamiento sanitario, especialidad activa, categoría por especialidad) y
// la detección de duplicados por nombre contra los servicios activos del
// estudio, y se crean solo los nuevos con su primera tarifa (nunca se
// modifica uno existente ni su precio). Permiso `catalog:calibrate_costs`
// (owner/manager).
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
    campos: COLUMNAS_PLANTILLA_SERVICIOS,
    maxFilas: MAX_FILAS_IMPORTACION_SERVICIOS,
    nombrePlural: 'servicios',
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
  let ordenMaximo = 0;
  try {
    contexto = await leerContextoEspecialidadesOrganizacion(access.supabase, organizationId);
    ({ existentes, ordenMaximo } = await leerServiciosExistentesOrganizacion(
      access.supabase,
      organizationId,
      contexto
    ));
  } catch (err) {
    console.error('[api.catalogo.servicios.importar.existentes]', err);
    return respuestaError('No se pudieron revisar los servicios actuales del estudio', 500);
  }

  const analisis = analizarImportacionServicios({
    filas: solicitud.filas,
    existentes,
    contexto,
  });
  const preparados = prepararServiciosImportados(analisis.importables, {
    userId: access.user.id,
    organizationId,
    ordenInicial: ordenMaximo + 1,
  });

  try {
    const resultado = await insertarServiciosImportados(access.supabase, preparados);
    return Response.json(
      {
        ok: true,
        insertados: resultado.insertados,
        omitidosPorNombre: resultado.omitidosPorNombre,
        sinTarifa: resultado.sinTarifa,
        resumen: analisis.resumen,
      },
      { status: resultado.insertados > 0 ? 201 : 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[api.catalogo.servicios.importar.insertar]', err);
    return respuestaError('No se pudieron guardar los servicios. No se importó ninguno.', 500);
  }
}
