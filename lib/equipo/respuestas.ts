// Respuestas JSON de las rutas de equipo: nunca se cachean (llevan correos y
// enlaces de invitación).

export const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
} as const;

export function respuestaJson(cuerpo: unknown, status = 200): Response {
  return Response.json(cuerpo, { status, headers: NO_STORE_HEADERS });
}

export function respuestaError(error: string, status: number, codigo?: string): Response {
  return Response.json(codigo ? { error, codigo } : { error }, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

/** Lee un cuerpo JSON pequeño; `null` si no es un objeto válido o pesa demasiado. */
export async function leerCuerpoJson(
  req: Request,
  maxBytes = 4_096
): Promise<Record<string, unknown> | null> {
  let texto: string;
  try {
    texto = await req.text();
  } catch {
    return null;
  }
  if (texto.length > maxBytes) return null;
  try {
    const cuerpo: unknown = JSON.parse(texto || '{}');
    return cuerpo && typeof cuerpo === 'object' && !Array.isArray(cuerpo)
      ? (cuerpo as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
