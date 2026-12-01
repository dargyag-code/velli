import { headers } from 'next/headers';
import { checkRateLimit, cotizacionPublicaLimiter } from '@/lib/api/rateLimit';
import { CONSENTIMIENTO_VERSIONES } from '@/lib/legal';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  esUuidValido,
  extraerIpDesdeHeaders,
  requiereConsentimientoQuimicoCotizacion,
} from '@/lib/cotizador';
import { todayISO } from '@/lib/utils';
import { especialidadDeServicio } from '@/lib/especialidades';
import type { SupabaseClient } from '@supabase/supabase-js';

// Ruta por token público: ninguna respuesta se guarda en caché (AGENTS.md §3).
const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function responder(
  cuerpo: Record<string, unknown>,
  status = 200,
  cabecerasExtra?: Record<string, string>
): Response {
  return Response.json(cuerpo, {
    status,
    headers: { ...NO_STORE_HEADERS, ...cabecerasExtra },
  });
}

/**
 * Datos del servicio para decidir el consentimiento químico. Pide también su
 * especialidad (#24); si la base aún no tiene esa columna, la lee sin ella.
 */
async function leerServicioParaConsentimiento(
  admin: SupabaseClient,
  servicioId: string
): Promise<Record<string, unknown> | null> {
  const consulta = (columnas: string) =>
    admin.from('servicios_salon').select(columnas).eq('id', servicioId).maybeSingle();
  const conEspecialidad = await consulta('categoria, usa_formula_color, perfil_extendido, especialidad');
  const codigo = (conEspecialidad.error as { code?: string } | null)?.code;
  if (codigo === '42703' || codigo === 'PGRST204') {
    const sinEspecialidad = await consulta('categoria, usa_formula_color, perfil_extendido');
    return (sinEspecialidad.data as Record<string, unknown> | null) ?? null;
  }
  return (conEspecialidad.data as Record<string, unknown> | null) ?? null;
}

// ── POST /api/cotizaciones/[token]/aceptar ─────────────────────────────────
// Registra la aceptación digital de condiciones desde `/c/[token]` dentro de
// `cotizaciones.perfil_extendido` (ignorando cualquier payload del cliente) y,
// únicamente cuando el servicio cotizado requiere química capilar real,
// sincroniza `consentimiento_quimico` en `public.consentimientos_clienta`.

export async function POST(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;

  if (!esUuidValido(token)) {
    return responder({ error: 'Token inválido' }, 400);
  }

  const hdrs = await headers();
  const ip = extraerIpDesdeHeaders(hdrs);
  const rl = await checkRateLimit(cotizacionPublicaLimiter(), `aceptar:${ip}`, {
    failClosedEnProduccion: true,
  });
  if (rl.unavailable) {
    return responder(
      { error: 'No pudimos registrar la aceptación en este momento. Intenta de nuevo en unos minutos.' },
      503,
      { 'Retry-After': '60' }
    );
  }
  if (!rl.ok) {
    return responder({ error: 'Demasiados intentos. Espera un momento.' }, 429);
  }

  try {
    const admin = createAdminClient();
    const { data: fila, error: selectErr } = await admin
      .from('cotizaciones')
      .select(
        'id, user_id, organization_id, clienta_id, servicio_id, servicio_nombre, formula, estado, vigencia_hasta, perfil_extendido'
      )
      .eq('token_publico', token.trim())
      .maybeSingle();

    if (selectErr || !fila) {
      return responder({ error: 'Cotización no encontrada' }, 404);
    }

    const row = fila as {
      id: string;
      user_id: string;
      organization_id?: string | null;
      clienta_id: string | null;
      servicio_id?: string | null;
      servicio_nombre?: string | null;
      formula?: Record<string, unknown> | null;
      estado: string;
      vigencia_hasta: string;
      perfil_extendido: Record<string, unknown> | null;
    };

    if (row.estado !== 'enviada') {
      return responder({ error: 'Esta cotización ya no admite modificaciones de aceptación' }, 409);
    }

    const hoy = todayISO();
    if (row.vigencia_hasta && row.vigencia_hasta < hoy) {
      return responder({ error: 'Cotización vencida' }, 409);
    }

    const actual = row.perfil_extendido ?? {};
    const ahoraIso = new Date().toISOString();
    const aceptadoAt =
      typeof actual['consentimientoAceptadoAt'] === 'string' && actual['consentimientoAceptadoAt']
        ? actual['consentimientoAceptadoAt']
        : ahoraIso;

    const { error: updateErr } = await admin
      .from('cotizaciones')
      .update({
        perfil_extendido: {
          ...actual,
          consentimientoAceptado: true,
          consentimientoAceptadoAt: aceptadoAt,
          consentimientoCanal: 'link_publico_whatsapp',
        },
      })
      .eq('id', row.id)
      .eq('estado', 'enviada');

    if (updateErr) {
      console.error('[cotizacion.aceptar]', updateErr);
      return responder({ error: 'No se pudo registrar la aceptación' }, 500);
    }

    // Sincronizar `consentimiento_quimico` SOLO si la cotización corresponde a un servicio químico real
    if (row.clienta_id) {
      try {
        const orgIdEfectivo = row.organization_id || row.user_id;

        const [srvRow, { data: orgRow }] = await Promise.all([
          row.servicio_id
            ? leerServicioParaConsentimiento(admin, row.servicio_id)
            : Promise.resolve(null),
          orgIdEfectivo
            ? admin
                .from('organizations')
                .select('vertical')
                .eq('id', orgIdEfectivo)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        ]);

        const srvTyped = srvRow as {
          categoria?: string | null;
          usa_formula_color?: boolean | null;
          perfil_extendido?: Record<string, unknown> | null;
          especialidad?: string | null;
        } | null;
        const orgTyped = orgRow as { vertical?: string | null } | null;

        const gramosFormula =
          typeof row.formula?.['gramosTinte'] === 'number'
            ? (row.formula['gramosTinte'] as number)
            : null;
        const costTrackingMode =
          typeof srvTyped?.perfil_extendido?.['costTrackingMode'] === 'string'
            ? (srvTyped.perfil_extendido['costTrackingMode'] as string)
            : null;

        const aplicaConsentimientoQuimico = requiereConsentimientoQuimicoCotizacion({
          servicioNombre: row.servicio_nombre,
          servicioCategoria: srvTyped?.categoria ?? null,
          usaFormulaColor: srvTyped?.usa_formula_color ?? null,
          costTrackingMode,
          gramosFormula,
          // En un salón híbrido manda la especialidad del servicio (#24).
          verticalOrganizacion: srvTyped
            ? especialidadDeServicio(
                {
                  especialidad: srvTyped.especialidad ?? null,
                  perfilExtendido: srvTyped.perfil_extendido ?? null,
                },
                { vertical: orgTyped?.vertical ?? null }
              )
            : (orgTyped?.vertical ?? null),
        });

        if (aplicaConsentimientoQuimico) {
          const versionQuimico = CONSENTIMIENTO_VERSIONES.consentimiento_quimico;
          const { data: existente } = await admin
            .from('consentimientos_clienta')
            .select('id')
            .eq('clienta_id', row.clienta_id)
            .eq('tipo', 'consentimiento_quimico')
            .eq('version_aceptada', versionQuimico)
            .eq('aceptado', true)
            .limit(1)
            .maybeSingle();

          if (!existente) {
            const { data: clientaRow } = await admin
              .from('clientas')
              .select('nombre, user_id, organization_id')
              .eq('id', row.clienta_id)
              .or(`organization_id.eq.${orgIdEfectivo},user_id.eq.${orgIdEfectivo}`)
              .maybeSingle();

            const clientaTyped = clientaRow as {
              nombre?: string | null;
              user_id?: string;
              organization_id?: string | null;
            } | null;

            if (clientaTyped) {
              const nombreBase = (clientaTyped.nombre ?? '').trim();
              const nombreFirmante =
                nombreBase.length >= 5
                  ? `${nombreBase} (Aceptación digital)`
                  : `${nombreBase || 'Cliente'} · Aceptación digital`;

              const { error: consErr } = await admin.from('consentimientos_clienta').insert({
                user_id: clientaTyped.user_id || row.user_id,
                organization_id: clientaTyped.organization_id || orgIdEfectivo,
                clienta_id: row.clienta_id,
                tipo: 'consentimiento_quimico',
                version_aceptada: versionQuimico,
                nombre_firmante: nombreFirmante,
                aceptado: true,
                firmado_at: aceptadoAt,
              });

              if (consErr && consErr.code !== '42P01') {
                console.warn('[cotizacion.aceptar.consentimiento_clienta]', consErr);
              }
            }
          }
        }
      } catch (syncErr) {
        console.warn('[cotizacion.aceptar.sync]', syncErr);
      }
    }

    return responder({ ok: true, aceptadoAt });
  } catch (err) {
    console.error('[cotizacion.aceptar.unexpected]', err);
    return responder({ error: 'Servicio temporalmente no disponible' }, 500);
  }
}
