import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { esProduccionVercel } from './entorno';

// ── Lazy init de Redis ─────────────────────────────────────────────────────
// `undefined` = aún no consultado. `null` = env vars faltan, deshabilitado.
let _redis: Redis | null | undefined;

function getRedis(): Redis | null {
  if (_redis !== undefined) return _redis;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token || (!url.startsWith('https://') && !url.startsWith('http://'))) {
    _redis = null;
    return null;
  }
  try {
    new URL(url);
    _redis = new Redis({ url, token, retry: false });
    return _redis;
  } catch {
    _redis = null;
    return null;
  }
}

// ── Limiters (lazy, cacheados) ─────────────────────────────────────────────
let _analyzeLimiter: Ratelimit | null | undefined;
let _validateLimiter: Ratelimit | null | undefined;

export function analyzeLimiter(): Ratelimit | null {
  if (_analyzeLimiter !== undefined) return _analyzeLimiter;
  const redis = getRedis();
  if (!redis) {
    _analyzeLimiter = null;
    return null;
  }
  _analyzeLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, '1 h'),
    prefix: 'velli:rl:analyze',
    analytics: false,
  });
  return _analyzeLimiter;
}

export function validateLimiter(): Ratelimit | null {
  if (_validateLimiter !== undefined) return _validateLimiter;
  const redis = getRedis();
  if (!redis) {
    _validateLimiter = null;
    return null;
  }
  _validateLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(60, '1 h'),
    prefix: 'velli:rl:validate',
    analytics: false,
  });
  return _validateLimiter;
}

let _checkoutLimiter: Ratelimit | null | undefined;

export function checkoutLimiter(): Ratelimit | null {
  if (_checkoutLimiter !== undefined) return _checkoutLimiter;
  const redis = getRedis();
  if (!redis) {
    _checkoutLimiter = null;
    return null;
  }
  _checkoutLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, '1 h'),
    prefix: 'velli:rl:checkout',
    analytics: false,
  });
  return _checkoutLimiter;
}

let _cotizacionPublicaLimiter: Ratelimit | null | undefined;

/**
 * Límite por IP para la ruta pública `/c/[token]` (§4 de 02-diseno-cotizador.md),
 * para impedir el recorrido por fuerza bruta de tokens.
 */
export function cotizacionPublicaLimiter(): Ratelimit | null {
  if (_cotizacionPublicaLimiter !== undefined) return _cotizacionPublicaLimiter;
  const redis = getRedis();
  if (!redis) {
    _cotizacionPublicaLimiter = null;
    return null;
  }
  _cotizacionPublicaLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(60, '1 h'),
    prefix: 'velli:rl:cotizacion_publica',
    analytics: false,
  });
  return _cotizacionPublicaLimiter;
}

let _vitrinaPublicaLimiter: Ratelimit | null | undefined;

/** Límite por IP para lecturas de la vitrina pública `/s/[slug]`. */
export function vitrinaPublicaLimiter(): Ratelimit | null {
  if (_vitrinaPublicaLimiter !== undefined) return _vitrinaPublicaLimiter;
  const redis = getRedis();
  if (!redis) {
    _vitrinaPublicaLimiter = null;
    return null;
  }
  _vitrinaPublicaLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(120, '1 h'),
    prefix: 'velli:rl:vitrina_publica',
    analytics: false,
  });
  return _vitrinaPublicaLimiter;
}

let _publicOrderLimiter: Ratelimit | null | undefined;

/** Límite por IP para creación de pedidos en `POST /api/public/orders`. */
export function publicOrderLimiter(): Ratelimit | null {
  if (_publicOrderLimiter !== undefined) return _publicOrderLimiter;
  const redis = getRedis();
  if (!redis) {
    _publicOrderLimiter = null;
    return null;
  }
  _publicOrderLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, '1 h'),
    prefix: 'velli:rl:public_order',
    analytics: false,
  });
  return _publicOrderLimiter;
}

let _importarClientesLimiter: Ratelimit | null | undefined;

/** Límite por usuario para `POST /api/clientas/importar` (importación masiva por CSV). */
export function importarClientesLimiter(): Ratelimit | null {
  if (_importarClientesLimiter !== undefined) return _importarClientesLimiter;
  const redis = getRedis();
  if (!redis) {
    _importarClientesLimiter = null;
    return null;
  }
  _importarClientesLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, '1 h'),
    prefix: 'velli:rl:importar_clientes',
    analytics: false,
  });
  return _importarClientesLimiter;
}

let _importarCatalogoLimiter: Ratelimit | null | undefined;

/**
 * Límite por usuario para `POST /api/catalogo/{servicios,insumos}/importar`
 * (importación de servicios e insumos por CSV, #02 fase 2).
 */
export function importarCatalogoLimiter(): Ratelimit | null {
  if (_importarCatalogoLimiter !== undefined) return _importarCatalogoLimiter;
  const redis = getRedis();
  if (!redis) {
    _importarCatalogoLimiter = null;
    return null;
  }
  _importarCatalogoLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, '1 h'),
    prefix: 'velli:rl:importar_catalogo',
    analytics: false,
  });
  return _importarCatalogoLimiter;
}

let _invitacionesEquipoLimiter: Ratelimit | null | undefined;

/** Límite por usuario para crear, reenviar y revocar invitaciones de equipo (#05). */
export function invitacionesEquipoLimiter(): Ratelimit | null {
  if (_invitacionesEquipoLimiter !== undefined) return _invitacionesEquipoLimiter;
  const redis = getRedis();
  if (!redis) {
    _invitacionesEquipoLimiter = null;
    return null;
  }
  _invitacionesEquipoLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(30, '1 h'),
    prefix: 'velli:rl:invitaciones_equipo',
    analytics: false,
  });
  return _invitacionesEquipoLimiter;
}

let _invitacionPublicaLimiter: Ratelimit | null | undefined;

/**
 * Límite por IP para la pantalla pública `/unirse/<token>` y para aceptar una
 * invitación: frena el recorrido de tokens por fuerza bruta.
 */
export function invitacionPublicaLimiter(): Ratelimit | null {
  if (_invitacionPublicaLimiter !== undefined) return _invitacionPublicaLimiter;
  const redis = getRedis();
  if (!redis) {
    _invitacionPublicaLimiter = null;
    return null;
  }
  _invitacionPublicaLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(40, '1 h'),
    prefix: 'velli:rl:invitacion_publica',
    analytics: false,
  });
  return _invitacionPublicaLimiter;
}

let _estadoPagoLimiter: Ratelimit | null | undefined;

/**
 * Límite por usuario para `GET /api/pagos/estado`: mientras el pago sigue
 * pendiente, cada consulta llama a la API de Bold. La pantalla de confirmación
 * consulta como máximo 10 veces por visita (cada 3 s).
 */
export function estadoPagoLimiter(): Ratelimit | null {
  if (_estadoPagoLimiter !== undefined) return _estadoPagoLimiter;
  const redis = getRedis();
  if (!redis) {
    _estadoPagoLimiter = null;
    return null;
  }
  _estadoPagoLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(120, '1 h'),
    prefix: 'velli:rl:pagos_estado',
    analytics: false,
  });
  return _estadoPagoLimiter;
}

let _equipoMiembrosLimiter: Ratelimit | null | undefined;

/**
 * Límite por usuario para `GET /api/equipo/miembros`, que lee correos con
 * `service_role`. Va aparte del de invitaciones para que abrir la pantalla de
 * equipo no consuma el cupo de invitar.
 */
export function equipoMiembrosLimiter(): Ratelimit | null {
  if (_equipoMiembrosLimiter !== undefined) return _equipoMiembrosLimiter;
  const redis = getRedis();
  if (!redis) {
    _equipoMiembrosLimiter = null;
    return null;
  }
  _equipoMiembrosLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(120, '1 h'),
    prefix: 'velli:rl:equipo_miembros',
    analytics: false,
  });
  return _equipoMiembrosLimiter;
}

let _vitrinaVisibilidadLimiter: Ratelimit | null | undefined;

/** Límite por usuario para alternar `vitrina_publica_visible` en `/api/vitrina/visibilidad`. */
export function vitrinaVisibilidadLimiter(): Ratelimit | null {
  if (_vitrinaVisibilidadLimiter !== undefined) return _vitrinaVisibilidadLimiter;
  const redis = getRedis();
  if (!redis) {
    _vitrinaVisibilidadLimiter = null;
    return null;
  }
  _vitrinaVisibilidadLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(60, '1 h'),
    prefix: 'velli:rl:vitrina_visibilidad',
    analytics: false,
  });
  return _vitrinaVisibilidadLimiter;
}

// ── checkRateLimit ─────────────────────────────────────────────────────────
export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  reset: number;
  /**
   * `true` cuando no se pudo consultar el límite y la ruta pidió fallo cerrado
   * en producción. La ruta responde 503 (servicio no disponible), nunca 429.
   */
  unavailable?: boolean;
}

export interface CheckRateLimitOptions {
  /**
   * Rutas públicas de escritura (pedidos y citas de la vitrina, aceptar
   * cotización y aceptar invitación). En producción (`VERCEL_ENV ===
   * 'production'`), si Upstash no está configurado o no responde, se rechaza
   * la solicitud en lugar de dejar pasar tráfico sin límite. En preview y en
   * local se mantiene el modo fail-open.
   */
  failClosedEnProduccion?: boolean;
}

let _warned = false;
let _errorWarned = false;
let _cerradoWarned = false;

function rechazoPorLimitadorNoDisponible(causa: string, err?: unknown): RateLimitResult {
  if (!_cerradoWarned) {
    console.error(
      `[rateLimit] ${causa}: rutas públicas de escritura en modo fail-closed (503) en producción`,
      err ?? ''
    );
    _cerradoWarned = true;
  }
  return { ok: false, remaining: 0, reset: Date.now(), unavailable: true };
}

export async function checkRateLimit(
  limiter: Ratelimit | null,
  userId: string,
  options: CheckRateLimitOptions = {}
): Promise<RateLimitResult> {
  const failClosed = options.failClosedEnProduccion === true && esProduccionVercel();

  if (!limiter) {
    if (failClosed) {
      return rechazoPorLimitadorNoDisponible('UPSTASH_REDIS_REST_URL no configurada');
    }
    if (!_warned) {
      console.warn(
        '[rateLimit] UPSTASH_REDIS_REST_URL no configurada — rate limit deshabilitado en este proceso'
      );
      _warned = true;
    }
    return { ok: true, remaining: Number.MAX_SAFE_INTEGER, reset: Date.now() };
  }

  try {
    const { success, remaining, reset } = await limiter.limit(userId);
    return { ok: success, remaining, reset };
  } catch (err) {
    if (failClosed) {
      return rechazoPorLimitadorNoDisponible('Fallo de red o DNS consultando Upstash', err);
    }
    if (!_errorWarned) {
      console.warn(
        '[rateLimit] Fallo de red o DNS consultando Upstash — degradando en modo fail-open:',
        err
      );
      _errorWarned = true;
    }
    return { ok: true, remaining: Number.MAX_SAFE_INTEGER, reset: Date.now() };
  }
}
