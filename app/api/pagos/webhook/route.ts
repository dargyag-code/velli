import * as Sentry from '@sentry/nextjs';
import { pagosEnSandboxDentroDeProduccion } from '@/lib/api/entorno';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPaymentProvider } from '@/lib/payments';

// ── POST /api/pagos/webhook ────────────────────────────────────────────────
// Endpoint público que recibe los eventos de pago del proveedor (Bold).
// Seguridad: firma HMAC verificada timing-safe ANTES de parsear nada; sin
// firma válida no se toca la DB. Idempotencia: vive en la RPC
// procesar_evento_pago (reintentos del proveedor = no-op).
// Regla de respuesta: 2xx para todo evento entendido (aunque se ignore),
// para que el proveedor no reintente eternamente; 5xx solo en fallas
// transitorias nuestras (DB caída) donde SÍ queremos el reintento.
//
// Blindaje pre-D2:
// - En producción nunca se procesa un evento en modo sandbox: Bold firma esos
//   eventos con llave vacía y cualquiera podría reproducir la firma. Se
//   rechaza con 503 (configuración nuestra) antes de leer el cuerpo.
// - Un evento `approved` sin monto se descarta: la RPC compara el monto con
//   `payments.amount` y solo la reconciliación de `/api/pagos/estado`, que
//   consulta a Bold con la llave privada, llega sin monto.

export async function POST(req: Request) {
  if (pagosEnSandboxDentroDeProduccion()) {
    console.error('[pagos.webhook] BOLD_SANDBOX=true en producción: evento rechazado sin procesar');
    Sentry.captureMessage('pagos.webhook: modo sandbox activo en producción', {
      level: 'error',
      tags: { area: 'pagos', endpoint: 'webhook', etapa: 'configuracion' },
    });
    return Response.json(
      { error: 'Pagos en modo de prueba: evento rechazado' },
      { status: 503 }
    );
  }

  const rawBody = await req.text();
  const firma = req.headers.get('x-bold-signature');

  const provider = getPaymentProvider();
  if (!provider.verifyWebhook(rawBody, firma)) {
    console.warn('[pagos.webhook] firma inválida — evento descartado');
    return Response.json({ error: 'Firma inválida' }, { status: 401 });
  }

  const evento = provider.parseWebhook(rawBody);
  if (!evento) {
    return Response.json({ error: 'Payload inválido' }, { status: 400 });
  }

  if (evento.tipo === 'ignored') {
    return Response.json({ ok: true, resultado: 'ignored' });
  }

  if (!evento.referencia) {
    // Pago hecho fuera de nuestros links (sin metadata.reference). Se loguea
    // para auditoría manual, pero no hay fila contra la cual aplicarlo.
    console.warn('[pagos.webhook] evento sin referencia:', evento.providerPaymentId);
    return Response.json({ ok: true, resultado: 'sin_referencia' });
  }

  if (evento.tipo === 'approved' && evento.montoCop === null) {
    // Sin monto no se puede comparar con el cobro: no se aprueba nada.
    console.warn('[pagos.webhook] evento aprobado sin monto, descartado:', evento.referencia);
    Sentry.captureMessage('pagos.webhook: evento aprobado sin monto', {
      level: 'warning',
      tags: { area: 'pagos', endpoint: 'webhook', etapa: 'monto' },
      extra: { referencia: evento.referencia },
    });
    return Response.json({ error: 'Evento aprobado sin monto' }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc('procesar_evento_pago', {
      p_tipo: evento.tipo,
      p_reference: evento.referencia,
      p_provider_payment_id: evento.providerPaymentId,
      p_amount: evento.montoCop,
      p_metodo: evento.metodo,
      p_raw: evento.crudo,
    });

    if (error) {
      console.error('[pagos.webhook] procesar_evento_pago falló:', error);
      Sentry.captureException(error, {
        tags: { area: 'pagos', endpoint: 'webhook', etapa: 'rpc' },
      });
      return Response.json({ error: 'Error procesando el evento' }, { status: 500 });
    }

    if (data === 'unknown_reference') {
      console.warn('[pagos.webhook] referencia desconocida:', evento.referencia);
    }

    if (data === 'amount_mismatch') {
      // La RPC no aplicó nada: el total del evento no coincide con el cobro.
      // 2xx para que Bold no reintente; queda en Sentry para revisión manual.
      console.error('[pagos.webhook] monto distinto al del cobro, pago sin aplicar:', evento.referencia);
      Sentry.captureMessage('pagos.webhook: monto del evento distinto al del cobro', {
        level: 'error',
        tags: { area: 'pagos', endpoint: 'webhook', etapa: 'monto' },
        extra: { referencia: evento.referencia, montoEvento: evento.montoCop },
      });
    }

    // Funnel beta: primer pago aplicado de la cuenta. Best-effort (el UNIQUE
    // en DB dedupe los siguientes); jamás afecta la respuesta al proveedor.
    if (data === 'applied') {
      const { data: pago } = await admin
        .from('payments')
        .select('user_id')
        .eq('reference', evento.referencia)
        .maybeSingle();
      if (pago?.user_id) {
        await admin
          .from('eventos_activacion')
          .upsert(
            { user_id: pago.user_id, evento: 'pago' },
            { onConflict: 'user_id,evento', ignoreDuplicates: true }
          );
      }
    }

    return Response.json({ ok: true, resultado: data });
  } catch (e) {
    console.error('[pagos.webhook] error inesperado:', e);
    Sentry.captureException(e, { tags: { area: 'pagos', endpoint: 'webhook' } });
    return Response.json({ error: 'Error interno' }, { status: 500 });
  }
}
