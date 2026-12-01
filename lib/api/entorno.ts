// ── Entorno de despliegue (Vercel) ─────────────────────────────────────────
// Vercel define `VERCEL_ENV` en cada despliegue: `production`, `preview` o
// `development`. En local y en las pruebas no existe. Los blindajes que
// podrían frenar a quien prueba (rate limit con fallo cerrado, rechazo del
// modo sandbox de pagos) solo se activan en `production`.

type VariablesEntorno = Record<string, string | undefined>;

export function esProduccionVercel(entorno: VariablesEntorno = process.env): boolean {
  return entorno.VERCEL_ENV === 'production';
}

/**
 * Bold en modo sandbox también acepta firmas hechas con llave vacía
 * (`lib/payments/bold.ts`, módulo congelado), que cualquiera puede calcular.
 * En producción ese modo nunca es válido: el webhook se rechaza antes de
 * verificar la firma. Lee la misma variable que `bold.ts`.
 */
export function pagosEnSandboxDentroDeProduccion(
  entorno: VariablesEntorno = process.env
): boolean {
  return esProduccionVercel(entorno) && entorno.BOLD_SANDBOX === 'true';
}
