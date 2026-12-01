import { headers } from 'next/headers';
import { requireUser } from '@/lib/api/auth';
import { checkRateLimit, invitacionPublicaLimiter } from '@/lib/api/rateLimit';
import { extraerIpDesdeHeaders } from '@/lib/cotizador/whatsapp';
import {
  esTokenInvitacionValido,
  hashTokenInvitacion,
  mensajeErrorInvitacion,
  normalizarCorreo,
  type CodigoErrorInvitacion,
} from '@/lib/equipo/invitaciones';
import { leerCuerpoJson, respuestaError, respuestaJson } from '@/lib/equipo/respuestas';
import { aceptarInvitacionServidor } from '@/lib/equipo/servidor';
import { SPECIALIST_FALLBACK_ROUTE } from '@/lib/organizations/navegacion';

const ESTADO_HTTP_POR_CODIGO: Partial<Record<CodigoErrorInvitacion, number>> = {
  no_encontrada: 404,
  vencida: 410,
  revocada: 410,
  usada: 409,
  otro_correo: 403,
  propio_estudio: 409,
  cuenta_con_otro_estudio: 409,
  plan_sin_administradores: 403,
  tope_especialistas: 409,
  especialista_no_encontrado: 409,
  especialista_con_otra_cuenta: 409,
};

// ── POST /api/equipo/invitaciones/aceptar ──────────────────────────────────
// La persona invitada, con su sesión iniciada en `/unirse/<token>`, acepta la
// invitación. La identidad (id y correo) sale de la sesión verificada por el
// servidor, nunca del cuerpo. `aceptar_invitacion_equipo()` hace todo en una
// transacción: membresía, vínculo `estilistas.member_id`, tope del plan y, si
// la cuenta solo tenía su estudio vacío del registro, lo desactiva.
export async function POST(req: Request) {
  const cuerpo = await leerCuerpoJson(req);
  const token = cuerpo?.token;
  if (!esTokenInvitacionValido(token)) {
    return respuestaError(mensajeErrorInvitacion('no_encontrada'), 400, 'no_encontrada');
  }

  const hdrs = await headers();
  const rlIp = await checkRateLimit(
    invitacionPublicaLimiter(),
    `aceptar:${extraerIpDesdeHeaders(hdrs)}`,
    { failClosedEnProduccion: true }
  );
  if (rlIp.unavailable) {
    return respuestaError(
      'No pudimos aceptar la invitación en este momento. Intenta de nuevo en unos minutos.',
      503
    );
  }
  if (!rlIp.ok) {
    return respuestaError('Demasiados intentos. Espera un momento.', 429);
  }

  const auth = await requireUser();
  if (auth.response) return auth.response;

  const correo = normalizarCorreo(auth.user.email);
  if (!correo) {
    return respuestaError(mensajeErrorInvitacion('otro_correo'), 403, 'otro_correo');
  }

  const nombreMeta = auth.user.user_metadata?.['nombre'];
  const nombre = typeof nombreMeta === 'string' && nombreMeta.trim() ? nombreMeta.trim() : null;

  try {
    const resultado = await aceptarInvitacionServidor({
      tokenHash: await hashTokenInvitacion(token),
      userId: auth.user.id,
      email: correo,
      nombre,
    });

    if (!resultado.ok) {
      return respuestaError(
        mensajeErrorInvitacion(resultado.codigo),
        ESTADO_HTTP_POR_CODIGO[resultado.codigo] ?? 500,
        resultado.codigo
      );
    }

    return respuestaJson({
      ok: true,
      role: resultado.resultado.role,
      yaAceptada: resultado.resultado.yaAceptada,
      destino: resultado.resultado.role === 'specialist' ? SPECIALIST_FALLBACK_ROUTE : '/',
    });
  } catch (err) {
    console.error('[api.equipo.invitaciones.aceptar]', err);
    return respuestaError(mensajeErrorInvitacion('desconocido'), 500, 'desconocido');
  }
}
