import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ══════════════════════════════════════════════════════════════════════════
// BLINDAJE PRE-D2 (`fix/hardening-pre-d2`)
// Webhook de pagos en producción, rate limit con fallo cerrado, server-only,
// no-store, CSP sin restos de IA, dependencias, documentación y la migración
// `supabase/migration-pre-d2-hardening-seguridad.sql`.
// ══════════════════════════════════════════════════════════════════════════

const simulados = vi.hoisted(() => ({
  captureMessage: vi.fn(),
  captureException: vi.fn(),
  verifyWebhook: vi.fn(),
  parseWebhook: vi.fn(),
  getPaymentProvider: vi.fn(),
  rpc: vi.fn(),
  adminFrom: vi.fn(),
  createAdminClient: vi.fn(),
}));

vi.mock('@sentry/nextjs', () => ({
  captureMessage: simulados.captureMessage,
  captureException: simulados.captureException,
}));
vi.mock('@/lib/payments', () => ({ getPaymentProvider: simulados.getPaymentProvider }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: simulados.createAdminClient }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.7' }),
  cookies: async () => ({ getAll: () => [], set: () => undefined }),
}));

import { POST as webhookPagos } from '@/app/api/pagos/webhook/route';
import { POST as crearPedidoPublico } from '@/app/api/public/orders/route';
import { POST as crearCitaPublica } from '@/app/api/public/appointments/route';
import { POST as aceptarCotizacion } from '@/app/api/cotizaciones/[token]/aceptar/route';
import { POST as aceptarInvitacion } from '@/app/api/equipo/invitaciones/aceptar/route';
import { esProduccionVercel, pagosEnSandboxDentroDeProduccion } from '@/lib/api/entorno';
import {
  checkRateLimit,
  equipoMiembrosLimiter,
  estadoPagoLimiter,
} from '@/lib/api/rateLimit';
import { generateId } from '@/lib/utils';
import nextConfig from '@/next.config';

const ROOT = path.resolve(__dirname, '..');
const leer = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const sinComentariosSql = (sql: string) => sql.replace(/--[^\n]*/g, '');
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ORG_ID = '7c1f0a52-9a43-4f7e-8f55-1b2f0a3c4d5e';
const TOKEN_COTIZACION = '3f2b8c1d-4e5f-4a6b-9c7d-8e9f0a1b2c3d';

type LimitadorDePrueba = Parameters<typeof checkRateLimit>[0];

beforeEach(() => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  simulados.getPaymentProvider.mockReturnValue({
    verifyWebhook: simulados.verifyWebhook,
    parseWebhook: simulados.parseWebhook,
  });
  simulados.createAdminClient.mockReturnValue({ rpc: simulados.rpc, from: simulados.adminFrom });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

function solicitudWebhook(cuerpo: unknown = { type: 'SALE_APPROVED' }): Request {
  return new Request('http://localhost/api/pagos/webhook', {
    method: 'POST',
    headers: { 'x-bold-signature': 'firma-de-prueba' },
    body: JSON.stringify(cuerpo),
  });
}

// ── 1. Webhook de pagos ────────────────────────────────────────────────────

describe('Blindaje · webhook de pagos', () => {
  it('detecta el modo sandbox solo en producción de Vercel', () => {
    expect(esProduccionVercel({ VERCEL_ENV: 'production' })).toBe(true);
    expect(esProduccionVercel({ VERCEL_ENV: 'preview' })).toBe(false);
    expect(esProduccionVercel({})).toBe(false);
    expect(pagosEnSandboxDentroDeProduccion({ VERCEL_ENV: 'production', BOLD_SANDBOX: 'true' })).toBe(true);
    expect(pagosEnSandboxDentroDeProduccion({ VERCEL_ENV: 'production' })).toBe(false);
    expect(pagosEnSandboxDentroDeProduccion({ VERCEL_ENV: 'production', BOLD_SANDBOX: 'false' })).toBe(false);
    expect(pagosEnSandboxDentroDeProduccion({ VERCEL_ENV: 'preview', BOLD_SANDBOX: 'true' })).toBe(false);
  });

  it('en producción con BOLD_SANDBOX=true rechaza con 503 sin verificar la firma ni tocar la base', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('BOLD_SANDBOX', 'true');

    const res = await webhookPagos(solicitudWebhook());

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Pagos en modo de prueba: evento rechazado' });
    expect(simulados.getPaymentProvider).not.toHaveBeenCalled();
    expect(simulados.verifyWebhook).not.toHaveBeenCalled();
    expect(simulados.createAdminClient).not.toHaveBeenCalled();
    expect(simulados.captureMessage).toHaveBeenCalledWith(
      'pagos.webhook: modo sandbox activo en producción',
      expect.objectContaining({ level: 'error' })
    );
  });

  it('en Preview el modo sandbox sigue verificando la firma como siempre', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('BOLD_SANDBOX', 'true');
    simulados.verifyWebhook.mockReturnValue(false);

    const res = await webhookPagos(solicitudWebhook());

    expect(res.status).toBe(401);
    expect(simulados.verifyWebhook).toHaveBeenCalledTimes(1);
  });

  it('descarta un evento aprobado sin monto antes de llamar a la RPC', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    simulados.verifyWebhook.mockReturnValue(true);
    simulados.parseWebhook.mockReturnValue({
      tipo: 'approved',
      providerPaymentId: 'pay_1',
      referencia: 'velli_pro_x',
      montoCop: null,
      moneda: 'COP',
      metodo: 'CARD',
      crudo: {},
    });

    const res = await webhookPagos(solicitudWebhook());

    expect(res.status).toBe(400);
    expect(simulados.rpc).not.toHaveBeenCalled();
  });

  it('con amount_mismatch responde 2xx (sin reintentos de Bold) y lo deja en Sentry', async () => {
    simulados.verifyWebhook.mockReturnValue(true);
    simulados.parseWebhook.mockReturnValue({
      tipo: 'approved',
      providerPaymentId: 'pay_1',
      referencia: 'velli_pro_x',
      montoCop: 100,
      moneda: 'COP',
      metodo: 'CARD',
      crudo: {},
    });
    simulados.rpc.mockResolvedValue({ data: 'amount_mismatch', error: null });

    const res = await webhookPagos(solicitudWebhook());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, resultado: 'amount_mismatch' });
    expect(simulados.rpc).toHaveBeenCalledWith(
      'procesar_evento_pago',
      expect.objectContaining({ p_tipo: 'approved', p_reference: 'velli_pro_x', p_amount: 100 })
    );
    expect(simulados.captureMessage).toHaveBeenCalledWith(
      'pagos.webhook: monto del evento distinto al del cobro',
      expect.objectContaining({ extra: { referencia: 'velli_pro_x', montoEvento: 100 } })
    );
    // El pago no se aplicó: no se registra el evento de activación.
    expect(simulados.adminFrom).not.toHaveBeenCalled();
  });

  it('no toca el módulo congelado de Bold', () => {
    const webhook = leer('app/api/pagos/webhook/route.ts');
    expect(webhook).toContain("import { pagosEnSandboxDentroDeProduccion } from '@/lib/api/entorno';");
    expect(leer('lib/payments/bold.ts')).toContain("const candidatos = sandbox ? [secretKey, ''] : [secretKey];");
  });
});

// ── 2. Rate limit con fallo cerrado ────────────────────────────────────────

describe('Blindaje · rate limit con fallo cerrado en producción', () => {
  const limitadorQueFalla = { limit: async () => Promise.reject(new Error('DNS')) } as unknown as LimitadorDePrueba;
  const limitadorAgotado = {
    limit: async () => ({ success: false, remaining: 0, reset: 123 }),
  } as unknown as LimitadorDePrueba;

  it('sin Upstash en producción, las rutas con fallo cerrado reciben unavailable', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const resultado = await checkRateLimit(null, 'clave', { failClosedEnProduccion: true });
    expect(resultado).toMatchObject({ ok: false, unavailable: true });
  });

  it('si Upstash falla en producción, también se cierra', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const resultado = await checkRateLimit(limitadorQueFalla, 'clave', { failClosedEnProduccion: true });
    expect(resultado).toMatchObject({ ok: false, unavailable: true });
  });

  it('en Preview, en local o sin la opción se mantiene el fail-open', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(await checkRateLimit(null, 'clave', { failClosedEnProduccion: true })).toMatchObject({ ok: true });
    expect(await checkRateLimit(limitadorQueFalla, 'clave', { failClosedEnProduccion: true })).toMatchObject({ ok: true });
    vi.stubEnv('VERCEL_ENV', 'production');
    const sinOpcion = await checkRateLimit(null, 'clave');
    expect(sinOpcion.ok).toBe(true);
    expect(sinOpcion.unavailable).toBeUndefined();
  });

  it('un límite agotado sigue siendo 429 (ok false sin unavailable)', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const resultado = await checkRateLimit(limitadorAgotado, 'clave', { failClosedEnProduccion: true });
    expect(resultado).toEqual({ ok: false, remaining: 0, reset: 123 });
  });

  it('POST /api/public/orders responde 503 con Retry-After y no-store', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const res = await crearPedidoPublico(
      new Request('http://localhost/api/public/orders', { method: 'POST', body: '{}' })
    );
    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(simulados.createAdminClient).not.toHaveBeenCalled();
  });

  it('POST /api/public/appointments responde 503 antes de leer el cuerpo', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const res = await crearCitaPublica(
      new Request('http://localhost/api/public/appointments', { method: 'POST', body: 'no es json' })
    );
    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(simulados.createAdminClient).not.toHaveBeenCalled();
  });

  it('POST /api/cotizaciones/[token]/aceptar responde 503 con no-store', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const res = await aceptarCotizacion(new Request('http://localhost', { method: 'POST' }), {
      params: Promise.resolve({ token: TOKEN_COTIZACION }),
    });
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store, no-cache, must-revalidate');
    expect(simulados.createAdminClient).not.toHaveBeenCalled();
  });

  it('POST /api/equipo/invitaciones/aceptar responde 503 antes de leer la sesión', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const res = await aceptarInvitacion(
      new Request('http://localhost/api/equipo/invitaciones/aceptar', {
        method: 'POST',
        body: JSON.stringify({ token: 'a'.repeat(43) }),
      })
    );
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(simulados.createAdminClient).not.toHaveBeenCalled();
  });

  it('en Preview sin Upstash las rutas públicas siguen atendiendo (fail-open)', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    const res = await crearPedidoPublico(
      new Request('http://localhost/api/public/orders', { method: 'POST', body: 'no es json' })
    );
    expect(res.status).toBe(400);
  });

  it('solo las 4 rutas públicas de escritura piden fallo cerrado', () => {
    const conFalloCerrado = [
      'app/api/public/orders/route.ts',
      'app/api/public/appointments/route.ts',
      'app/api/cotizaciones/[token]/aceptar/route.ts',
      'app/api/equipo/invitaciones/aceptar/route.ts',
    ];
    for (const ruta of conFalloCerrado) {
      expect(leer(ruta), ruta).toContain('failClosedEnProduccion: true');
    }
    const appointments = leer('app/api/public/appointments/route.ts');
    // La lectura pública de disponibilidad (GET) conserva el fail-open.
    expect(appointments.match(/failClosedEnProduccion: true/g)).toHaveLength(1);
  });

  it('los limitadores nuevos existen y sin Upstash quedan deshabilitados', () => {
    expect(estadoPagoLimiter()).toBeNull();
    expect(equipoMiembrosLimiter()).toBeNull();
    const fuente = leer('lib/api/rateLimit.ts');
    expect(fuente).toContain("prefix: 'velli:rl:pagos_estado'");
    expect(fuente).toContain("prefix: 'velli:rl:equipo_miembros'");
  });
});

// ── 3. Límites nuevos en rutas autenticadas (rate limit simulado) ──────────

describe('Blindaje · rate limit en /pagos/estado, DELETE storage y /equipo/miembros', () => {
  const limiteAgotado = vi.fn(async () => ({ ok: false, remaining: 0, reset: 0 }));

  beforeEach(() => {
    vi.resetModules();
    vi.doMock('@/lib/api/rateLimit', () => ({
      checkRateLimit: limiteAgotado,
      estadoPagoLimiter: () => null,
      equipoMiembrosLimiter: () => null,
      validateLimiter: () => null,
    }));
  });

  afterEach(() => {
    vi.doUnmock('@/lib/api/rateLimit');
    vi.doUnmock('@/lib/api/auth');
    vi.doUnmock('@/lib/equipo/servidor');
    vi.resetModules();
  });

  it('GET /api/pagos/estado responde 429 antes de leer el pago o llamar a Bold', async () => {
    const from = vi.fn();
    vi.doMock('@/lib/api/auth', () => ({
      requireUser: async () => ({ user: { id: 'usuario-1' }, supabase: { from } }),
    }));
    const { GET } = await import('@/app/api/pagos/estado/route');

    const res = await GET(new Request('http://localhost/api/pagos/estado?ref=velli_pro_x'));

    expect(res.status).toBe(429);
    expect(limiteAgotado).toHaveBeenCalledWith(null, 'pagos_estado:usuario-1');
    expect(from).not.toHaveBeenCalled();
    expect(simulados.getPaymentProvider).not.toHaveBeenCalled();
  });

  it('DELETE /api/storage/vitrina responde 429 sin borrar nada', async () => {
    const remove = vi.fn();
    vi.doMock('@/lib/api/auth', () => ({
      requireOrgAccess: async () => ({
        user: { id: 'owner-1' },
        membership: { organizationId: ORG_ID, role: 'owner' },
        supabase: { storage: { from: () => ({ remove }) } },
      }),
    }));
    const { DELETE } = await import('@/app/api/storage/vitrina/route');

    const res = await DELETE(
      new Request('http://localhost/api/storage/vitrina', {
        method: 'DELETE',
        body: JSON.stringify({ organizationId: ORG_ID, path: `${ORG_ID}/products/foto.png` }),
      })
    );

    expect(res.status).toBe(429);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(limiteAgotado).toHaveBeenCalledWith(null, 'vitrina_delete:owner-1');
    expect(remove).not.toHaveBeenCalled();
  });

  it('GET /api/equipo/miembros responde 429 sin leer correos con service_role', async () => {
    const leerResumen = vi.fn();
    vi.doMock('@/lib/api/auth', () => ({
      requireOrgAccess: async () => ({
        user: { id: 'owner-1' },
        membership: { organizationId: ORG_ID, role: 'owner' },
        supabase: {},
      }),
    }));
    vi.doMock('@/lib/equipo/servidor', () => ({ leerResumenAccesoEquipo: leerResumen }));
    const { GET } = await import('@/app/api/equipo/miembros/route');

    const res = await GET();

    expect(res.status).toBe(429);
    expect(limiteAgotado).toHaveBeenCalledWith(null, 'equipo_miembros:owner-1');
    expect(leerResumen).not.toHaveBeenCalled();
  });
});

// ── 4. no-store en la aceptación pública de cotizaciones ───────────────────

describe('Blindaje · /api/cotizaciones/[token]/aceptar sin caché', () => {
  it('incluso un token inválido responde con no-store', async () => {
    const res = await aceptarCotizacion(new Request('http://localhost', { method: 'POST' }), {
      params: Promise.resolve({ token: 'no-es-un-uuid' }),
    });
    expect(res.status).toBe(400);
    expect(res.headers.get('Cache-Control')).toBe('no-store, no-cache, must-revalidate');
  });

  it('todas las respuestas pasan por el helper con no-store', () => {
    const fuente = leer('app/api/cotizaciones/[token]/aceptar/route.ts');
    expect(fuente.match(/Response\.json\(/g)).toHaveLength(1);
    expect(fuente).toContain("'Cache-Control': 'no-store, no-cache, must-revalidate'");
  });
});

// ── 5. server-only, CSP y residuos de IA ───────────────────────────────────

describe('Blindaje · aislamiento de servidor y restos de IA', () => {
  it('lib/supabase/admin.ts declara server-only antes que nada', () => {
    expect(leer('lib/supabase/admin.ts').startsWith("import 'server-only';\n")).toBe(true);
  });

  it('vitest resuelve server-only al mismo módulo vacío que Next usa en el servidor', async () => {
    const config = leer('vitest.config.mts');
    expect(config).toContain("'server-only': path.join(raiz, 'node_modules/next/dist/compiled/server-only/empty.js')");
    expect(existsSync(path.join(ROOT, 'node_modules/next/dist/compiled/server-only/empty.js'))).toBe(true);
    await expect(import('server-only')).resolves.toBeDefined();
  });

  it('ningún componente de cliente importa el cliente admin ni sus módulos de servidor', () => {
    const modulosServidor = ['@/lib/supabase/admin', '@/lib/equipo/servidor', '@/lib/vitrina/servidor'];
    const pendientes = ['app', 'components', 'lib'].map((d) => path.join(ROOT, d));
    const infractores: string[] = [];
    while (pendientes.length) {
      const actual = pendientes.pop()!;
      for (const nombre of readdirSync(actual)) {
        const ruta = path.join(actual, nombre);
        if (statSync(ruta).isDirectory()) {
          pendientes.push(ruta);
        } else if (/\.tsx?$/.test(nombre)) {
          const fuente = readFileSync(ruta, 'utf8');
          const esCliente = /^\s*['"]use client['"]/.test(fuente);
          if (esCliente && modulosServidor.some((m) => fuente.includes(`'${m}'`))) {
            infractores.push(path.relative(ROOT, ruta));
          }
        }
      }
    }
    expect(infractores).toEqual([]);
  });

  it('la CSP ya no permite Anthropic y Permissions-Policy no concede la cámara', async () => {
    const reglas = await nextConfig.headers!();
    const global = reglas.find((r) => r.source === '/(.*)');
    expect(global).toBeDefined();
    const csp = global!.headers.find((h) => h.key === 'Content-Security-Policy')!.value;
    const permisos = global!.headers.find((h) => h.key === 'Permissions-Policy')!.value;
    expect(csp).not.toContain('anthropic');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(permisos).toContain('camera=()');
    expect(permisos).not.toContain('camera=(self)');
    expect(leer('next.config.ts')).not.toMatch(/api\.anthropic\.com/);
  });

  it('.env.local.example sin llave de Anthropic y con el aviso del sandbox', () => {
    const ejemplo = leer('.env.local.example');
    expect(ejemplo).not.toMatch(/ANTHROPIC/);
    expect(ejemplo).toContain('Nunca en producción');
    expect(ejemplo).toMatch(/BOLD_SANDBOX=true/);
  });

  it('NEXT_PUBLIC_FEATURE_IA_FACIAL se conserva: el registro congelado lo documenta', () => {
    expect(leer('lib/flags/registro.ts')).toContain('NEXT_PUBLIC_FEATURE_IA_FACIAL, que sigue funcionando');
    expect(leer('lib/flags/index.ts')).toContain('NEXT_PUBLIC_FEATURE_IA_FACIAL');
  });
});

// ── 6. Higiene ligera ──────────────────────────────────────────────────────

describe('Blindaje · higiene ligera', () => {
  it('sin html2canvas, uuid ni @types/uuid como dependencias directas', () => {
    const pkg = JSON.parse(leer('package.json')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    for (const nombre of ['html2canvas', 'uuid', '@types/uuid']) {
      expect(pkg.dependencies[nombre], nombre).toBeUndefined();
      expect(pkg.devDependencies[nombre], nombre).toBeUndefined();
    }
    expect(leer('lib/utils.ts')).not.toMatch(/from 'uuid'/);
  });

  it('generateId devuelve UUID v4 con crypto.randomUUID', () => {
    const ids = new Set(Array.from({ length: 50 }, () => generateId()));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(UUID_V4);
  });

  it('generateId arma un UUID v4 con getRandomValues si randomUUID no existe', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: <T extends ArrayBufferView>(arreglo: T) => webcrypto.getRandomValues(arreglo as never) as T,
    });
    const a = generateId();
    const b = generateId();
    expect(a).toMatch(UUID_V4);
    expect(b).toMatch(UUID_V4);
    expect(a).not.toBe(b);
  });

  it('Seguridad legal formatea fechas en es-CO con la zona de Bogotá', () => {
    const fuente = leer('components/clienta/SeguridadLegal.tsx');
    expect(fuente).not.toContain("'es-ES'");
    expect(fuente.match(/toLocale(Date)?String\('es-CO'/g)).toHaveLength(2);
    expect(fuente.match(/timeZone: ZONA_HORARIA_NEGOCIO/g)).toHaveLength(2);
  });
});

// ── 7. Migración SQL de blindaje ───────────────────────────────────────────

describe('Blindaje · supabase/migration-pre-d2-hardening-seguridad.sql', () => {
  const sql = leer('supabase/migration-pre-d2-hardening-seguridad.sql');
  const ejecutable = sinComentariosSql(sql);

  it('es aditiva, idempotente y atómica', () => {
    expect(ejecutable).toMatch(/^\s*BEGIN;/m);
    expect(ejecutable).toMatch(/^\s*COMMIT;/m);
    expect(ejecutable).not.toMatch(/\bDROP\s+(TABLE|FUNCTION|SCHEMA|EXTENSION|INDEX|TRIGGER)\b/i);
    expect(ejecutable).not.toMatch(/\bTRUNCATE\b/i);
    expect(ejecutable).not.toMatch(/\bDROP\s+COLUMN\b/i);
    expect(ejecutable).not.toMatch(/\bDELETE\s+FROM\b/i);
    // Los únicos DROP son de la política SELECT de vitrina-media que se reemplaza.
    const drops = ejecutable.match(/DROP\s+POLICY\s+IF\s+EXISTS\s+\w+/gi) ?? [];
    expect(drops.map((d) => d.split(/\s+/).pop())).toEqual([
      'vitrina_media_select_public',
      'vitrina_media_select_admin',
    ]);
  });

  it('no mueve ni toca la extensión btree_gist', () => {
    expect(ejecutable).not.toMatch(/ALTER\s+EXTENSION|CREATE\s+EXTENSION|SET\s+SCHEMA/i);
    expect(ejecutable).toContain("d.deptype = 'e'");
  });

  it('procesar_evento_pago rechaza un monto distinto antes de aprobar o extender la suscripción', () => {
    const inicio = ejecutable.indexOf('CREATE OR REPLACE FUNCTION public.procesar_evento_pago(');
    const fin = ejecutable.indexOf('$$;', inicio);
    const funcion = ejecutable.slice(inicio, fin);
    const chequeo = funcion.search(
      /IF p_amount IS NOT NULL AND p_amount <> v_pay\.amount THEN\s+RETURN 'amount_mismatch';\s+END IF;/
    );
    expect(chequeo).toBeGreaterThan(funcion.indexOf("RETURN 'already_applied';"));
    expect(chequeo).toBeLessThan(funcion.indexOf("status              = 'approved'"));
    expect(chequeo).toBeLessThan(funcion.indexOf('INSERT INTO public.subscriptions'));
    expect(funcion).toMatch(
      /procesar_evento_pago\(\s+p_tipo text,\s+p_reference text,\s+p_provider_payment_id text,\s+p_amount integer,\s+p_metodo text,\s+p_raw jsonb\s+\)\s+RETURNS text/
    );
    expect(ejecutable).toContain(
      'REVOKE ALL ON FUNCTION public.procesar_evento_pago(text, text, text, integer, text, jsonb)\n  FROM PUBLIC, anon, authenticated;'
    );
  });

  it('el resto de procesar_evento_pago es idéntico a schema.sql', () => {
    const cuerpo = (texto: string, marcador: string) => {
      const i = texto.indexOf(marcador);
      const desde = texto.indexOf('$$', i) + 2;
      return sinComentariosSql(texto.slice(desde, texto.indexOf('$$;', desde)));
    };
    const normalizar = (s: string) =>
      s
        .replace(/IF p_amount IS NOT NULL AND p_amount <> v_pay\.amount THEN\s+RETURN 'amount_mismatch';\s+END IF;/, '')
        .replace(/\s+/g, ' ')
        .trim();
    const original = cuerpo(leer('supabase/schema.sql'), 'CREATE OR REPLACE FUNCTION "public"."procesar_evento_pago"');
    const nueva = cuerpo(sql, 'CREATE OR REPLACE FUNCTION public.procesar_evento_pago(');
    expect(normalizar(nueva)).toBe(normalizar(original));
  });

  it('las funciones internas o sin uso quedan solo para service_role', () => {
    const bloque = ejecutable.slice(ejecutable.indexOf("'handle_new_user'"), ejecutable.indexOf('-- ── 3.'));
    for (const fn of [
      'handle_new_user',
      'citas_guard_legal',
      'rls_auto_enable',
      'kb_auditar',
      'funnel_activacion',
      'ia_analisis_del_mes',
      'resumen_utilidad_neta_org',
      'agenda_disponibilidad_publica',
      'public_brand_settings',
      'salones_del_usuario',
    ]) {
      expect(bloque, fn).toContain(`'${fn}'`);
    }
    expect(bloque).toContain("format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_firma)");
    expect(bloque).toContain("format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_firma)");
  });

  it('vitrina_publica_por_slug pierde anon y authenticated; cotizacion_publica conserva anon documentada', () => {
    expect(ejecutable).toMatch(
      /p\.proname = 'vitrina_publica_por_slug'[\s\S]*?REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated/
    );
    expect(sql).toContain('EXCEPCIÓN DOCUMENTADA: `cotizacion_publica(p_token uuid)` CONSERVA');
    expect(ejecutable).toContain("p.proname <> 'cotizacion_publica'");
    // Ningún REVOKE explícito sobre cotizacion_publica.
    expect(ejecutable).not.toMatch(/'cotizacion_publica'\s*,|ARRAY\[[^\]]*'cotizacion_publica'/);
  });

  it('los helpers de RLS/Storage y las RPC de la app pierden anon y conservan authenticated', () => {
    const inicio = ejecutable.indexOf("'current_user_org_ids'");
    const bloque = ejecutable.slice(inicio, ejecutable.indexOf('END $$;', inicio));
    for (const fn of [
      'current_user_org_ids',
      'has_org_role',
      'can_manage_vitrina_media_object',
      'suscripcion_efectiva',
      'publicar_plantilla_precio',
      'crear_cotizacion_operativa_silla',
      'registrar_medicion_atencion',
      'vincular_pedido_vitrina',
    ]) {
      expect(bloque, fn).toContain(`'${fn}'`);
    }
    expect(bloque).toContain("format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_firma)");
    expect(bloque).toContain("format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_firma)");
  });

  it('el barrido solo quita anon y conserva authenticated cuando ya lo tenía', () => {
    const inicio = ejecutable.indexOf('AND p.prosecdef');
    const bloque = ejecutable.slice(inicio, ejecutable.indexOf('END $$;', inicio));
    expect(bloque).toContain("pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')");
    expect(bloque).toContain("v_authenticated := pg_catalog.has_function_privilege('authenticated', r.oid, 'EXECUTE');");
    expect(bloque).toMatch(/IF v_authenticated THEN\s+EXECUTE format\('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_firma\);/);
  });

  it('vitrina-media deja de permitir listado público y fotos queda con 5 MB', () => {
    expect(ejecutable).toMatch(
      /CREATE POLICY vitrina_media_select_admin ON storage\.objects\s+FOR SELECT TO authenticated\s+USING \(\s+bucket_id = 'vitrina-media'\s+AND public\.can_manage_vitrina_media_object\(name\)\s+\);/
    );
    expect(ejecutable).not.toMatch(/CREATE POLICY vitrina_media_select_public/);
    expect(ejecutable).toMatch(
      /UPDATE storage\.buckets\s+SET file_size_limit = 5242880\s+WHERE id = 'fotos'\s+AND \(file_size_limit IS NULL OR file_size_limit > 5242880\);/
    );
    // El bucket sigue público: no se toca su columna `public`.
    expect(ejecutable).not.toMatch(/SET\s+public\s*=/i);
  });

  it('trae las consultas de verificación, incluida la previa a aplicar', () => {
    for (const n of ['7.0 ANTES DE APLICAR', '7.1', '7.2', '7.3', '7.4', '7.5', '7.6', '7.7', '7.8']) {
      expect(sql, n).toContain(`-- ${n}`);
    }
  });

  it('el código nunca lista objetos de Storage (sustento de la política nueva)', () => {
    const pendientes = ['app', 'components', 'lib'].map((d) => path.join(ROOT, d));
    const conListado: string[] = [];
    while (pendientes.length) {
      const actual = pendientes.pop()!;
      for (const nombre of readdirSync(actual)) {
        const ruta = path.join(actual, nombre);
        if (statSync(ruta).isDirectory()) pendientes.push(ruta);
        else if (/\.tsx?$/.test(nombre) && /\.storage[\s\S]{0,200}?\.list\(/.test(readFileSync(ruta, 'utf8'))) {
          conListado.push(path.relative(ROOT, ruta));
        }
      }
    }
    expect(conListado).toEqual([]);
  });
});

// ── 8. Documentación ───────────────────────────────────────────────────────

describe('Blindaje · documentación al día', () => {
  it('AGENTS.md: /unirse, piso de 729 pruebas, build con webpack y reglas nuevas', () => {
    const agents = leer('AGENTS.md');
    expect(agents).toContain('`/unirse` y `/unirse/*`');
    expect(agents).toContain('**>= 729 tests en verde**');
    expect(agents).toContain('**729 tests pasando**');
    expect(agents).toContain('npx next build --webpack');
    expect(agents).toContain("import 'server-only'");
    expect(agents).toContain('failClosedEnProduccion: true');
    expect(agents).toMatch(/análisis fotográfico capilar con IA.*retirado/i);
  });

  it('README.md sin el análisis capilar con Claude Sonnet', () => {
    const readme = leer('README.md');
    expect(readme).not.toMatch(/Claude Sonnet|claves de IA|diagnóstico capilar con IA/);
    expect(readme).toContain('docs/AUDITORIA_INTEGRAL_POST_PASO5.md');
  });

  it('supabase/README.md sin referencias muertas y con las migraciones aplicadas', () => {
    const readme = leer('supabase/README.md');
    expect(readme).not.toContain('CONOCIMIENTO.md');
    expect(readme).not.toContain('kb:sql');
    expect(readme).toContain('| 13 | `migration-pre-d2-operacion-medicion.sql`');
    expect(readme).toContain('`migration-pre-d2-hardening-seguridad.sql`');
    expect(readme).toContain('**Borrador pendiente**');
  });

  it('el informe de auditoría incluye el cierre verificado de Vercel, Git y Security Advisor', () => {
    const informe = leer('docs/AUDITORIA_INTEGRAL_POST_PASO5.md');
    expect(informe).toContain('## Cierre verificado en producción');
    expect(informe).toContain('`BOLD_SANDBOX`');
    expect(informe).toContain('Security Advisor');
    expect(informe).toContain('100 %');
    expect(existsSync(path.join(ROOT, 'app', 'auditoria'))).toBe(false);
  });
});
