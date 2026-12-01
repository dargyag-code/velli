// ══════════════════════════════════════════════════════════════════════════
// Invitación al equipo `/unirse/<token>` · Base Neutra Veli (#05).
// Pública (proxy.ts) y sin caché ni indexación (next.config.ts y metadata).
// Solo muestra nombre del estudio, rol, correo oculto y vigencia: el token se
// valida por su hash en servidor y nunca expone costos ni datos internos.
// ══════════════════════════════════════════════════════════════════════════

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import UnirseEquipo from '@/components/equipo/UnirseEquipo';
import { checkRateLimit, invitacionPublicaLimiter } from '@/lib/api/rateLimit';
import { extraerIpDesdeHeaders } from '@/lib/cotizador/whatsapp';
import { esTokenInvitacionValido, hashTokenInvitacion } from '@/lib/equipo/invitaciones';
import {
  INVITACION_PUBLICA_NO_ENCONTRADA,
  leerInvitacionPublica,
  type InvitacionPublica,
} from '@/lib/equipo/servidor';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Invitación al equipo · Veli',
  robots: { index: false, follow: false, nocache: true },
};

export default async function UnirsePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  let invitacion: InvitacionPublica = INVITACION_PUBLICA_NO_ENCONTRADA;
  let limitado = false;

  if (esTokenInvitacionValido(token)) {
    const ip = extraerIpDesdeHeaders(await headers());
    const rl = await checkRateLimit(invitacionPublicaLimiter(), `ver:${ip}`);
    if (!rl.ok) {
      limitado = true;
    } else {
      try {
        invitacion = await leerInvitacionPublica(await hashTokenInvitacion(token));
      } catch (err) {
        console.error('[unirse.invitacion]', err);
      }
    }
  }

  return (
    <UnirseEquipo
      token={esTokenInvitacionValido(token) ? token : ''}
      invitacion={invitacion}
      limitado={limitado}
    />
  );
}
