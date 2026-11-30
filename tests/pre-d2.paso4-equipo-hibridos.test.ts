import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ETIQUETA_ROL_INVITACION,
  VIGENCIA_INVITACION_DIAS,
  calcularVencimientoInvitacion,
  codigoErrorDesdeSql,
  construirEnlacesInvitacion,
  construirMensajeInvitacion,
  enmascararCorreo,
  esCorreoValido,
  esHashTokenValido,
  esTokenInvitacionValido,
  estadoInvitacion,
  generarTokenInvitacion,
  hashTokenInvitacion,
  resolverOrigenEnlace,
  validarAceptacionInvitacion,
} from '@/lib/equipo/invitaciones';
import {
  contarReservasInvitaciones,
  describirCupoEspecialistas,
  evaluarCupoEspecialistas,
  invitacionSumaEspecialista,
  puedeSumarEspecialista,
  topeEspecialistasPlan,
  validarRolInvitacion,
} from '@/lib/equipo/cupos';
import {
  aceptarInvitacionServidor,
  etiquetaMiembroEquipo,
  leerInvitacionPublica,
  restaurarEstudioPropioSiQuedaSinAcceso,
} from '@/lib/equipo/servidor';
import { featuresEfectivas } from '@/lib/subscription/features';
import { featuresEfectivas as featuresDesdeEstado } from '@/lib/subscription/estado';
import { PLANES } from '@/lib/subscription/plans';
import { CATALOGO_MAESTRO_COLOMBIA } from '@/lib/catalogos/catalogoMaestroColombia';

// ── Simulación de sesión, límites de frecuencia y service_role ──────────────
// Las rutas se prueban sin cookies, sin red y sin Upstash.
const simulados = vi.hoisted(() => ({
  requireOrgAccess: vi.fn(),
  requireUser: vi.fn(),
  checkRateLimit: vi.fn(async () => ({ ok: true, remaining: 9, reset: 0 })),
  admin: { actual: null as unknown },
}));
vi.mock('@/lib/api/auth', () => ({
  requireOrgAccess: simulados.requireOrgAccess,
  requireUser: simulados.requireUser,
}));
vi.mock('@/lib/api/rateLimit', () => ({
  checkRateLimit: simulados.checkRateLimit,
  invitacionesEquipoLimiter: () => null,
  invitacionPublicaLimiter: () => null,
}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => simulados.admin.actual,
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.7' }),
}));

import { POST as crearInvitacion } from '@/app/api/equipo/invitaciones/route';
import { POST as aceptarInvitacion } from '@/app/api/equipo/invitaciones/aceptar/route';
import { POST as revocarInvitacion } from '@/app/api/equipo/invitaciones/[id]/revocar/route';
import { POST as revocarAcceso } from '@/app/api/equipo/miembros/[id]/revocar/route';
import { GET as listarEquipo } from '@/app/api/equipo/miembros/route';

const RAIZ = process.cwd();

function leer(rutaRelativa: string): string {
  return readFileSync(path.join(RAIZ, rutaRelativa), 'utf8');
}

function sha256(texto: string): string {
  return createHash('sha256').update(texto).digest('hex');
}

// ── Supabase falso encadenable ──────────────────────────────────────────────

type Operacion = 'select' | 'insert' | 'update';

interface ConsultaFalsa {
  tabla: string;
  operacion: Operacion;
  columnas?: string;
  valores?: unknown;
  filtros: Array<[string, string, unknown]>;
}

type ResultadoFalso = { data: unknown; error: unknown };
type Resolutor = (consulta: ConsultaFalsa) => ResultadoFalso;

interface ConstructorFalso extends PromiseLike<ResultadoFalso> {
  select(columnas?: string): ConstructorFalso;
  insert(valores: unknown): ConstructorFalso;
  update(valores: unknown): ConstructorFalso;
  eq(columna: string, valor: unknown): ConstructorFalso;
  is(columna: string, valor: unknown): ConstructorFalso;
  in(columna: string, valores: unknown): ConstructorFalso;
  order(columna: string, opciones?: unknown): ConstructorFalso;
  limit(n: number): ConstructorFalso;
  single(): ConstructorFalso;
  maybeSingle(): ConstructorFalso;
}

function crearSupabaseFalso(params: {
  resolver: Resolutor;
  rpc?: (fn: string, args: Record<string, unknown>) => ResultadoFalso;
  correos?: Record<string, string>;
}) {
  const consultas: ConsultaFalsa[] = [];
  const rpc = vi.fn(async (fn: string, args: Record<string, unknown> = {}) =>
    params.rpc ? params.rpc(fn, args) : { data: null, error: null }
  );
  const cliente = {
    from(tabla: string): ConstructorFalso {
      const consulta: ConsultaFalsa = { tabla, operacion: 'select', filtros: [] };
      const constructor: ConstructorFalso = {
        select(columnas) {
          if (consulta.operacion === 'select') consulta.columnas = columnas;
          return constructor;
        },
        insert(valores) {
          consulta.operacion = 'insert';
          consulta.valores = valores;
          return constructor;
        },
        update(valores) {
          consulta.operacion = 'update';
          consulta.valores = valores;
          return constructor;
        },
        eq(columna, valor) {
          consulta.filtros.push(['eq', columna, valor]);
          return constructor;
        },
        is(columna, valor) {
          consulta.filtros.push(['is', columna, valor]);
          return constructor;
        },
        in(columna, valores) {
          consulta.filtros.push(['in', columna, valores]);
          return constructor;
        },
        order() {
          return constructor;
        },
        limit() {
          return constructor;
        },
        single() {
          return constructor;
        },
        maybeSingle() {
          return constructor;
        },
        then(resolver, rechazar) {
          consultas.push(consulta);
          return Promise.resolve(params.resolver(consulta)).then(resolver, rechazar);
        },
      };
      return constructor;
    },
    rpc,
    auth: {
      admin: {
        getUserById: vi.fn(async (id: string) => ({
          data: { user: params.correos?.[id] ? { id, email: params.correos[id] } : null },
          error: null,
        })),
      },
    },
  };
  return { cliente: cliente as unknown as SupabaseClient, consultas, rpc };
}

function filtro(consulta: ConsultaFalsa, columna: string): unknown {
  return consulta.filtros.find(([, c]) => c === columna)?.[2];
}

const ORG = '11111111-1111-4111-8111-111111111111';
const OWNER = '22222222-2222-4222-8222-222222222222';
const MANAGER = '33333333-3333-4333-8333-333333333333';
const INVITADA = '44444444-4444-4444-8444-444444444444';
const EST_ACTIVA = '55555555-5555-4555-8555-555555555555';
const EST_INACTIVA = '66666666-6666-4666-8666-666666666666';
const INV_ID = '77777777-7777-4777-8777-777777777777';

beforeEach(() => {
  simulados.requireOrgAccess.mockReset();
  simulados.requireUser.mockReset();
  simulados.checkRateLimit.mockClear();
  simulados.admin.actual = null;
});

afterEach(() => {
  vi.useRealTimers();
});

// ══════════════════════════════════════════════════════════════════════════
// BLOQUE 2 · #05 Invitaciones: token, hash, vigencia y revocación
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 4 · #05: token de invitación y hash', () => {
  it('genera tokens de 256 bits en base64url, distintos cada vez', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generarTokenInvitacion()));
    expect(tokens.size).toBe(50);
    for (const token of tokens) {
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(esTokenInvitacionValido(token)).toBe(true);
    }
  });

  it('rechaza tokens con otro formato antes de consultar la base', () => {
    for (const malo of ['', 'corto', 'x'.repeat(44), `${'a'.repeat(42)}=`, null, 42, '../etc/passwd']) {
      expect(esTokenInvitacionValido(malo)).toBe(false);
    }
  });

  it('guarda solo el SHA-256 en hex: estable, de 64 caracteres y distinto por token', async () => {
    const token = generarTokenInvitacion();
    const hash = await hashTokenInvitacion(token);
    expect(hash).toBe(sha256(token));
    expect(esHashTokenValido(hash)).toBe(true);
    expect(await hashTokenInvitacion(token)).toBe(hash);
    expect(await hashTokenInvitacion(generarTokenInvitacion())).not.toBe(hash);
    expect(hash).not.toContain(token);
  });
});

describe('Paso 4 · #05: vigencia, revocación y aceptación', () => {
  const ahora = new Date('2026-12-01T15:00:00Z');

  it('vence a los 7 días', () => {
    expect(VIGENCIA_INVITACION_DIAS).toBe(7);
    expect(calcularVencimientoInvitacion(ahora).toISOString()).toBe('2026-12-08T15:00:00.000Z');
  });

  it('calcula el estado: aceptada y revocada mandan sobre la fecha', () => {
    const vigente = { expiresAt: '2026-12-05T00:00:00Z' };
    expect(estadoInvitacion(vigente, ahora)).toBe('pendiente');
    expect(estadoInvitacion({ expiresAt: '2026-12-01T15:00:00Z' }, ahora)).toBe('vencida');
    expect(estadoInvitacion({ expiresAt: 'no-es-fecha' }, ahora)).toBe('vencida');
    expect(estadoInvitacion({ ...vigente, revokedAt: '2026-11-30T00:00:00Z' }, ahora)).toBe('revocada');
    expect(
      estadoInvitacion({ expiresAt: '2026-11-01T00:00:00Z', acceptedAt: '2026-10-30T00:00:00Z' }, ahora)
    ).toBe('aceptada');
  });

  it('valida la aceptación con el mismo orden que aceptar_invitacion_equipo()', () => {
    const base = { email: 'ana@correo.co', expiresAt: '2026-12-05T00:00:00Z' };
    const validar = (invitacion: Parameters<typeof validarAceptacionInvitacion>[0]['invitacion'], correo = 'ana@correo.co') =>
      validarAceptacionInvitacion({ invitacion, userId: INVITADA, correoCuenta: correo, ahora });

    expect(validar(null)).toMatchObject({ ok: false, codigo: 'no_encontrada' });
    expect(validar({ ...base, revokedAt: '2026-11-30T00:00:00Z' })).toMatchObject({
      ok: false,
      codigo: 'revocada',
    });
    expect(validar({ ...base, expiresAt: '2026-11-30T00:00:00Z' })).toMatchObject({
      ok: false,
      codigo: 'vencida',
    });
    expect(validar(base, 'otra@correo.co')).toMatchObject({ ok: false, codigo: 'otro_correo' });
    // El correo se compara sin importar mayúsculas ni espacios.
    expect(validar(base, '  ANA@Correo.CO ')).toEqual({ ok: true, yaAceptada: false });
    // Ya aceptada: con la misma cuenta no es error; con otra, sí.
    expect(validar({ ...base, acceptedAt: '2026-11-30T00:00:00Z', acceptedBy: INVITADA })).toEqual({
      ok: true,
      yaAceptada: true,
    });
    expect(validar({ ...base, acceptedAt: '2026-11-30T00:00:00Z', acceptedBy: OWNER })).toMatchObject({
      ok: false,
      codigo: 'usada',
    });
  });

  it('traduce cada RAISE EXCEPTION de la migración a un código de la app', () => {
    expect(codigoErrorDesdeSql('TOPE_ESPECIALISTAS: tu plan permite 2 especialistas activos')).toBe(
      'tope_especialistas'
    );
    expect(codigoErrorDesdeSql('PLAN_SIN_ADMINISTRADORES: el rol…')).toBe('plan_sin_administradores');
    expect(codigoErrorDesdeSql('INVITACION_VENCIDA: la invitación venció')).toBe('vencida');
    expect(codigoErrorDesdeSql('INVITACION_REVOCADA: …')).toBe('revocada');
    expect(codigoErrorDesdeSql('INVITACION_USADA: …')).toBe('usada');
    expect(codigoErrorDesdeSql('INVITACION_OTRO_CORREO: …')).toBe('otro_correo');
    expect(codigoErrorDesdeSql('CUENTA_CON_OTRO_ESTUDIO: …')).toBe('cuenta_con_otro_estudio');
    expect(codigoErrorDesdeSql('ESPECIALISTA_CON_OTRA_CUENTA: …')).toBe('especialista_con_otra_cuenta');
    expect(codigoErrorDesdeSql('algo inesperado')).toBe('desconocido');
    expect(codigoErrorDesdeSql(null)).toBe('desconocido');
  });

  it('oculta el correo en la pantalla pública y valida su formato', () => {
    expect(enmascararCorreo('Ana.Perez@Gmail.com')).toBe('an***@gmail.com');
    expect(enmascararCorreo('jo@estudio.co')).toBe('j***@estudio.co');
    expect(enmascararCorreo('sin-arroba')).toBe('***');
    expect(esCorreoValido('  ana@correo.co ')).toBe(true);
    expect(esCorreoValido('ana@correo')).toBe(false);
    expect(esCorreoValido('ana correo@x.co')).toBe(false);
  });
});

describe('Paso 4 · #05: enlace, WhatsApp y correo prearmados', () => {
  it('usa el origen del despliegue solo si es la app, un Preview de Vercel o localhost', () => {
    const app = 'https://velli-three.vercel.app';
    expect(resolverOrigenEnlace('https://velli-three.vercel.app/api/x', app)).toBe(app);
    expect(resolverOrigenEnlace('https://velli-git-feat-abc.vercel.app/api/x', app)).toBe(
      'https://velli-git-feat-abc.vercel.app'
    );
    expect(resolverOrigenEnlace('http://localhost:3000/api/x', app)).toBe('http://localhost:3000');
    expect(resolverOrigenEnlace('https://atacante.com/api/x', app)).toBe(app);
    expect(resolverOrigenEnlace('http://velli-git-x.vercel.app/api/x', app)).toBe(app);
    expect(resolverOrigenEnlace(null, `${app}/`)).toBe(app);
  });

  it('arma un mensaje limpio con estudio, rol neutro, enlace y fecha en hora de Bogotá', () => {
    const mensaje = construirMensajeInvitacion({
      nombreEstudio: 'Estudio Norte',
      nombreInvitado: 'Camila Rojas',
      rol: 'specialist',
      enlace: 'https://velli-three.vercel.app/unirse/abc',
      // 8 dic 02:00 UTC = 7 dic 21:00 en Bogotá.
      venceEn: '2026-12-08T02:00:00Z',
    });
    expect(mensaje).toContain('Hola, Camila.');
    expect(mensaje).toContain('equipo de Estudio Norte en Veli con el rol Especialista');
    expect(mensaje).toContain('https://velli-three.vercel.app/unirse/abc');
    expect(mensaje).toMatch(/vence el 07 dic\.? 2026/);
    expect(mensaje).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    expect(ETIQUETA_ROL_INVITACION.manager).toBe('Administración');
  });

  it('WhatsApp va directo al número del especialista si lo hay; si no, deja elegir el chat', () => {
    const base = {
      origen: 'https://velli-three.vercel.app/',
      token: 'T'.repeat(43),
      correo: 'Ana@Correo.co',
      nombreEstudio: 'Estudio Norte',
      rol: 'specialist' as const,
      venceEn: '2026-12-08T15:00:00Z',
    };
    const conNumero = construirEnlacesInvitacion({ ...base, telefono: '300 123 4567' });
    expect(conNumero.enlace).toBe(`https://velli-three.vercel.app/unirse/${'T'.repeat(43)}`);
    expect(conNumero.urlWhatsApp).toMatch(/^https:\/\/wa\.me\/573001234567\?text=/);
    expect(decodeURIComponent(conNumero.urlWhatsApp.split('?text=')[1])).toBe(conNumero.mensaje);
    expect(conNumero.urlCorreo.startsWith('mailto:ana%40correo.co?subject=')).toBe(true);

    const sinNumero = construirEnlacesInvitacion({ ...base, telefono: null });
    expect(sinNumero.urlWhatsApp).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// BLOQUE 2 · Topes por plan (soft cap) y rol Administración
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 4 · #05: tope de especialistas activos por plan (soft cap)', () => {
  it('Estudio 2, Salón 6, Corporativo sin límite; la prueba se comporta como Corporativo', () => {
    expect(topeEspecialistasPlan(PLANES.basico.features)).toBe(2);
    expect(topeEspecialistasPlan(PLANES.pro.features)).toBe(6);
    expect(topeEspecialistasPlan(PLANES.pro_ia.features)).toBeNull();
    expect(topeEspecialistasPlan(featuresEfectivas({ estado: 'trialing', plan: null }))).toBeNull();
    expect(topeEspecialistasPlan(featuresEfectivas({ estado: 'expired', plan: 'pro' }))).toBe(2);
    expect(topeEspecialistasPlan(featuresEfectivas({ estado: 'past_due', plan: 'pro' }))).toBe(6);
    expect(topeEspecialistasPlan(featuresEfectivas(null))).toBe(2);
  });

  it('bloquea sumar al llegar al tope y marca exceso sin dejar de operar', () => {
    const estudio = evaluarCupoEspecialistas({ tope: 2, activos: 1 });
    expect(estudio).toMatchObject({ disponibles: 1, lleno: false, excedido: false });
    expect(puedeSumarEspecialista(estudio)).toBe(true);

    const lleno = evaluarCupoEspecialistas({ tope: 2, activos: 2 });
    expect(lleno).toMatchObject({ disponibles: 0, lleno: true, excedido: false });
    expect(puedeSumarEspecialista(lleno)).toBe(false);

    // Grandfathering: 4 activos en Estudio siguen operando; solo no suman más.
    const excedido = evaluarCupoEspecialistas({ tope: 2, activos: 4 });
    expect(excedido).toMatchObject({ lleno: true, excedido: true, disponibles: 0 });

    const salon = evaluarCupoEspecialistas({ tope: 6, activos: 4, reservados: 2 });
    expect(salon).toMatchObject({ comprometidos: 6, lleno: true, excedido: false });

    const firma = evaluarCupoEspecialistas({ tope: null, activos: 40, reservados: 10 });
    expect(firma).toMatchObject({ tope: null, disponibles: null, lleno: false, excedido: false });
    expect(describirCupoEspecialistas(firma)).toBe('40 especialistas activos · sin límite en tu plan');
    expect(describirCupoEspecialistas(evaluarCupoEspecialistas({ tope: 6, activos: 2 }))).toBe(
      '2 de 6 especialistas activos'
    );
  });

  it('solo las invitaciones que crean o reactivan un especialista reservan lugar', () => {
    expect(invitacionSumaEspecialista({ rol: 'specialist', especialista: null })).toBe(true);
    expect(invitacionSumaEspecialista({ rol: 'specialist', especialista: { activo: true } })).toBe(false);
    expect(invitacionSumaEspecialista({ rol: 'specialist', especialista: { activo: false } })).toBe(true);
    expect(invitacionSumaEspecialista({ rol: 'manager', especialista: null })).toBe(false);
    expect(invitacionSumaEspecialista({ rol: 'manager', especialista: { activo: false } })).toBe(true);

    const ahora = new Date('2026-12-01T00:00:00Z');
    const vigente = '2026-12-05T00:00:00Z';
    const activos = new Set([EST_ACTIVA]);
    const reservas = contarReservasInvitaciones(
      [
        { role: 'specialist', estilistaId: null, expiresAt: vigente },
        { role: 'specialist', estilistaId: EST_ACTIVA, expiresAt: vigente },
        { role: 'specialist', estilistaId: EST_INACTIVA, expiresAt: vigente },
        { role: 'manager', estilistaId: null, expiresAt: vigente },
        { role: 'specialist', estilistaId: null, expiresAt: '2026-11-30T00:00:00Z' },
        { role: 'specialist', estilistaId: null, expiresAt: vigente, revokedAt: vigente },
        { role: 'specialist', estilistaId: null, expiresAt: vigente, acceptedAt: vigente },
      ],
      activos,
      ahora
    );
    expect(reservas).toBe(2);
  });

  it('Administración solo desde plan Salón, y solo la invita la cuenta titular', () => {
    expect(PLANES.basico.features.rolAdministrador).toBe(false);
    expect(PLANES.pro.features.rolAdministrador).toBe(true);
    expect(PLANES.pro_ia.features.rolAdministrador).toBe(true);
    expect(featuresEfectivas({ estado: 'trialing', plan: null }).rolAdministrador).toBe(true);
    expect(featuresEfectivas({ estado: 'expired', plan: 'pro_ia' }).rolAdministrador).toBe(false);
    // `estado.ts` sigue exponiendo la misma regla para el navegador.
    expect(featuresDesdeEstado).toBe(featuresEfectivas);

    const owner = { role: 'owner' as const, active: true };
    const manager = { role: 'manager' as const, active: true };
    const estudio = PLANES.basico.features;
    const salon = PLANES.pro.features;

    expect(validarRolInvitacion({ actor: owner, rol: 'manager', features: estudio })).toEqual({
      ok: false,
      motivo: 'plan_sin_administradores',
    });
    expect(validarRolInvitacion({ actor: owner, rol: 'manager', features: salon })).toEqual({ ok: true });
    expect(validarRolInvitacion({ actor: owner, rol: 'specialist', features: estudio })).toEqual({ ok: true });
    expect(validarRolInvitacion({ actor: manager, rol: 'manager', features: salon })).toEqual({
      ok: false,
      motivo: 'rol_no_permitido',
    });
    expect(validarRolInvitacion({ actor: manager, rol: 'specialist', features: salon })).toEqual({ ok: true });
    expect(
      validarRolInvitacion({ actor: { role: 'specialist', active: true }, rol: 'specialist', features: salon })
    ).toEqual({ ok: false, motivo: 'rol_no_permitido' });
  });
});

// ══════════════════════════════════════════════════════════════════════════
// BLOQUE 2 · #06 Equipo con correo real
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 4 · #06: miembros con su correo real', () => {
  it('etiqueta con nombre, correo y rol; sin nombre, el correo identifica la cuenta', () => {
    expect(etiquetaMiembroEquipo({ nombre: 'Camila', email: 'cami@correo.co', role: 'specialist' })).toBe(
      'Camila · cami@correo.co · Especialista'
    );
    expect(etiquetaMiembroEquipo({ nombre: null, email: 'admin@correo.co', role: 'manager' })).toBe(
      'admin@correo.co · Administración'
    );
    expect(etiquetaMiembroEquipo({ nombre: null, email: null, role: 'owner' })).not.toContain(
      'sin nombre en su perfil'
    );
  });

  it('GET /api/equipo/miembros devuelve correos de auth.users, invitaciones y cupo (solo owner/manager)', async () => {
    const { cliente: sesion } = crearSupabaseFalso({
      resolver: (c) => {
        if (c.tabla === 'estilistas') {
          return {
            data: [
              { id: EST_ACTIVA, activo: true, member_id: INVITADA, nombre: 'Camila', telefono: null },
              { id: EST_INACTIVA, activo: false, member_id: null, nombre: 'Luisa', telefono: null },
            ],
            error: null,
          };
        }
        if (c.tabla === 'organization_members') {
          return {
            data: [
              { id: 'm-owner', user_id: OWNER, role: 'owner', active: true, created_at: '2026-01-01' },
              { id: 'm-cami', user_id: INVITADA, role: 'specialist', active: true, created_at: '2026-02-01' },
            ],
            error: null,
          };
        }
        if (c.tabla === 'organization_invitations') {
          return {
            data: [
              {
                id: INV_ID,
                email: 'nueva@correo.co',
                role: 'specialist',
                estilista_id: null,
                expires_at: '2999-01-01T00:00:00Z',
                accepted_at: null,
                revoked_at: null,
                created_at: '2026-11-30T00:00:00Z',
              },
            ],
            error: null,
          };
        }
        return { data: [], error: null };
      },
      rpc: () => ({ data: [{ estado: 'active', plan: 'basico' }], error: null }),
    });
    const { cliente: admin } = crearSupabaseFalso({
      resolver: (c) =>
        c.tabla === 'profiles'
          ? { data: [{ id: OWNER, nombre: 'Vanessa' }], error: null }
          : { data: [], error: null },
      correos: { [OWNER]: 'Titular@Estudio.co', [INVITADA]: 'cami@correo.co' },
    });
    simulados.admin.actual = admin;
    simulados.requireOrgAccess.mockResolvedValue({
      user: { id: OWNER },
      supabase: sesion,
      membership: { id: 'm-owner', organizationId: ORG, userId: OWNER, role: 'owner', active: true },
    });

    const res = await listarEquipo();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    const cuerpo = await res.json();
    expect(cuerpo.miembros.map((m: { etiqueta: string }) => m.etiqueta)).toEqual([
      'Vanessa · titular@estudio.co · Titular',
      'cami@correo.co · Especialista',
    ]);
    expect(cuerpo.miembros[1].estilistaId).toBe(EST_ACTIVA);
    expect(JSON.stringify(cuerpo)).not.toContain('sin nombre en su perfil');
    expect(JSON.stringify(cuerpo)).not.toMatch(/token_hash|tokenHash/);
    // Plan Estudio: 1 activo + 1 invitación que crea especialista = tope 2 lleno.
    expect(cuerpo.cupo).toMatchObject({ tope: 2, activos: 1, reservados: 1, lleno: true });
    expect(cuerpo.permiteAdministradores).toBe(false);
    expect(cuerpo.gestionaAdministradores).toBe(true);

    expect(simulados.requireOrgAccess).toHaveBeenCalledWith({ allowedRoles: ['owner', 'manager'] });
  });
});

// ══════════════════════════════════════════════════════════════════════════
// BLOQUE 2 · Rutas de invitación
// ══════════════════════════════════════════════════════════════════════════

function solicitudJson(cuerpo: unknown, url = 'https://velli-three.vercel.app/api/equipo/invitaciones') {
  return new Request(url, { method: 'POST', body: JSON.stringify(cuerpo) });
}

function sesionEquipo(params: {
  plan?: string;
  estado?: string;
  estilistas?: Array<Record<string, unknown>>;
  miembros?: Array<Record<string, unknown>>;
  invitaciones?: Array<Record<string, unknown>>;
}) {
  return crearSupabaseFalso({
    resolver: (c) => {
      if (c.tabla === 'estilistas') return { data: params.estilistas ?? [], error: null };
      if (c.tabla === 'organization_members') return { data: params.miembros ?? [], error: null };
      if (c.tabla === 'organization_invitations') {
        if (c.operacion === 'insert') {
          const valores = c.valores as Record<string, unknown>;
          return {
            data: { id: INV_ID, ...valores, created_at: '2026-12-01T15:00:00Z' },
            error: null,
          };
        }
        if (c.operacion === 'update') return { data: [{ id: INV_ID }], error: null };
        return { data: params.invitaciones ?? [], error: null };
      }
      if (c.tabla === 'brand_settings') return { data: { display_name: 'Estudio Norte' }, error: null };
      if (c.tabla === 'organizations') return { data: { name: 'Estudio Norte SAS' }, error: null };
      return { data: null, error: null };
    },
    rpc: () => ({ data: [{ estado: params.estado ?? 'active', plan: params.plan ?? 'pro' }], error: null }),
  });
}

function accesoComo(rol: 'owner' | 'manager', supabase: SupabaseClient) {
  simulados.requireOrgAccess.mockResolvedValue({
    user: { id: rol === 'owner' ? OWNER : MANAGER },
    supabase,
    membership: {
      id: 'm-actor',
      organizationId: ORG,
      userId: rol === 'owner' ? OWNER : MANAGER,
      role: rol,
      active: true,
    },
  });
}

describe('Paso 4 · #05: POST /api/equipo/invitaciones', () => {
  beforeEach(() => {
    const { cliente: admin } = crearSupabaseFalso({ resolver: () => ({ data: [], error: null }) });
    simulados.admin.actual = admin;
  });

  it('valida correo y rol antes de tocar la sesión', async () => {
    expect((await crearInvitacion(solicitudJson({ email: 'malo', role: 'specialist' }))).status).toBe(400);
    expect((await crearInvitacion(solicitudJson({ email: 'a@b.co', role: 'owner' }))).status).toBe(400);
    expect(simulados.requireOrgAccess).not.toHaveBeenCalled();
  });

  it('guarda solo el hash: el enlace devuelto lleva el token cuyo SHA-256 se insertó', async () => {
    const { cliente, consultas } = sesionEquipo({
      estilistas: [{ id: EST_ACTIVA, activo: true, member_id: null, nombre: 'Camila Rojas', telefono: '3001234567' }],
    });
    accesoComo('owner', cliente);

    const res = await crearInvitacion(
      solicitudJson(
        { email: ' Cami@Correo.co ', role: 'specialist', estilistaId: EST_ACTIVA },
        'https://velli-git-paso4.vercel.app/api/equipo/invitaciones'
      )
    );
    expect(res.status).toBe(201);
    const cuerpo = await res.json();

    const insert = consultas.find((c) => c.tabla === 'organization_invitations' && c.operacion === 'insert');
    const valores = insert?.valores as Record<string, unknown>;
    const token = String(cuerpo.enlaces.enlace).split('/unirse/')[1];
    expect(esTokenInvitacionValido(token)).toBe(true);
    expect(valores.token_hash).toBe(sha256(token));
    expect(JSON.stringify(valores)).not.toContain(token);
    expect(valores).toMatchObject({
      organization_id: ORG,
      email: 'cami@correo.co',
      role: 'specialist',
      estilista_id: EST_ACTIVA,
      invited_by: OWNER,
    });
    expect(cuerpo.enlaces.enlace.startsWith('https://velli-git-paso4.vercel.app/unirse/')).toBe(true);
    expect(cuerpo.enlaces.urlWhatsApp).toMatch(/^https:\/\/wa\.me\/573001234567\?text=/);
    expect(decodeURIComponent(cuerpo.enlaces.urlWhatsApp)).toContain('Estudio Norte');
    expect(JSON.stringify(cuerpo.invitacion)).not.toMatch(/token_hash/);
  });

  it('reinvitar revoca la invitación abierta del mismo correo antes de crear la nueva', async () => {
    const { cliente, consultas } = sesionEquipo({
      invitaciones: [
        {
          id: INV_ID,
          email: 'cami@correo.co',
          role: 'specialist',
          estilista_id: null,
          expires_at: '2999-01-01T00:00:00Z',
          accepted_at: null,
          revoked_at: null,
          created_at: '2026-11-30T00:00:00Z',
        },
      ],
    });
    accesoComo('owner', cliente);
    const res = await crearInvitacion(solicitudJson({ email: 'cami@correo.co', role: 'specialist' }));
    expect(res.status).toBe(201);
    const update = consultas.find((c) => c.tabla === 'organization_invitations' && c.operacion === 'update');
    expect(filtro(update!, 'id')).toEqual([INV_ID]);
    expect(update?.valores).toMatchObject({ revoked_by: OWNER });
    const indiceUpdate = consultas.indexOf(update!);
    const indiceInsert = consultas.findIndex(
      (c) => c.tabla === 'organization_invitations' && c.operacion === 'insert'
    );
    expect(indiceUpdate).toBeLessThan(indiceInsert);
  });

  it('bloquea invitar un especialista nuevo con el plan Estudio lleno (2/2)', async () => {
    const { cliente, consultas } = sesionEquipo({
      plan: 'basico',
      estilistas: [
        { id: EST_ACTIVA, activo: true, member_id: null, nombre: 'Uno', telefono: null },
        { id: 'e2', activo: true, member_id: null, nombre: 'Dos', telefono: null },
      ],
    });
    accesoComo('owner', cliente);
    const res = await crearInvitacion(solicitudJson({ email: 'tres@correo.co', role: 'specialist' }));
    expect(res.status).toBe(409);
    expect((await res.json()).codigo).toBe('tope_especialistas');
    expect(consultas.some((c) => c.operacion === 'insert')).toBe(false);
  });

  it('con el plan lleno sí deja dar acceso a un especialista que ya está activo (no suma lugar)', async () => {
    const { cliente } = sesionEquipo({
      plan: 'basico',
      estilistas: [
        { id: EST_ACTIVA, activo: true, member_id: null, nombre: 'Uno', telefono: null },
        { id: 'e2', activo: true, member_id: null, nombre: 'Dos', telefono: null },
      ],
    });
    accesoComo('owner', cliente);
    const res = await crearInvitacion(
      solicitudJson({ email: 'uno@correo.co', role: 'specialist', estilistaId: EST_ACTIVA })
    );
    expect(res.status).toBe(201);
  });

  it('Administración: 403 en plan Estudio y 403 si quien invita es manager', async () => {
    const estudio = sesionEquipo({ plan: 'basico' });
    accesoComo('owner', estudio.cliente);
    const enEstudio = await crearInvitacion(solicitudJson({ email: 'admin@correo.co', role: 'manager' }));
    expect(enEstudio.status).toBe(403);
    expect((await enEstudio.json()).codigo).toBe('plan_sin_administradores');

    const salon = sesionEquipo({ plan: 'pro' });
    accesoComo('manager', salon.cliente);
    const porManager = await crearInvitacion(solicitudJson({ email: 'admin@correo.co', role: 'manager' }));
    expect(porManager.status).toBe(403);
    expect((await porManager.json()).codigo).toBe('rol_no_permitido');

    const salonOwner = sesionEquipo({ plan: 'pro' });
    accesoComo('owner', salonOwner.cliente);
    expect(
      (await crearInvitacion(solicitudJson({ email: 'admin@correo.co', role: 'manager' }))).status
    ).toBe(201);
  });

  it('no invita a una cuenta que ya tiene acceso al estudio', async () => {
    const { cliente } = sesionEquipo({
      miembros: [{ id: 'm1', user_id: INVITADA, role: 'specialist', active: true, created_at: '2026-01-01' }],
    });
    accesoComo('owner', cliente);
    const { cliente: admin } = crearSupabaseFalso({
      resolver: () => ({ data: [], error: null }),
      correos: { [INVITADA]: 'cami@correo.co' },
    });
    simulados.admin.actual = admin;
    const res = await crearInvitacion(solicitudJson({ email: 'CAMI@correo.co', role: 'specialist' }));
    expect(res.status).toBe(409);
    expect((await res.json()).codigo).toBe('ya_es_miembro');
  });
});

describe('Paso 4 · #05: aceptar, revocar invitación y revocar acceso', () => {
  it('acepta con la identidad de la sesión (no del cuerpo) y el hash del token', async () => {
    const token = generarTokenInvitacion();
    const { cliente: admin, rpc } = crearSupabaseFalso({
      resolver: () => ({ data: null, error: null }),
      rpc: () => ({
        data: [
          {
            organizacion_id: ORG,
            rol: 'specialist',
            especialista_id: EST_ACTIVA,
            estudio_propio_liberado: true,
            ya_aceptada: false,
          },
        ],
        error: null,
      }),
    });
    simulados.admin.actual = admin;
    simulados.requireUser.mockResolvedValue({
      user: { id: INVITADA, email: 'Cami@Correo.co', user_metadata: { nombre: 'Camila Rojas' } },
      supabase: {},
    });

    const res = await aceptarInvitacion(
      solicitudJson({ token, userId: OWNER, email: 'otra@correo.co' }, 'https://x.vercel.app/api')
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, role: 'specialist', destino: '/agenda' });
    expect(rpc).toHaveBeenCalledWith('aceptar_invitacion_equipo', {
      p_token_hash: sha256(token),
      p_user_id: INVITADA,
      p_email: 'cami@correo.co',
      p_nombre: 'Camila Rojas',
    });
  });

  it('traduce el rechazo de la base (tope, vencida, otro correo) a mensajes claros', async () => {
    const casos: Array<[string, number, string]> = [
      ['TOPE_ESPECIALISTAS: tu plan permite 2', 409, 'tope_especialistas'],
      ['INVITACION_VENCIDA: venció', 410, 'vencida'],
      ['INVITACION_OTRO_CORREO: otro', 403, 'otro_correo'],
      ['CUENTA_CON_OTRO_ESTUDIO: opera otro', 409, 'cuenta_con_otro_estudio'],
    ];
    simulados.requireUser.mockResolvedValue({ user: { id: INVITADA, email: 'cami@correo.co' }, supabase: {} });
    for (const [mensaje, status, codigo] of casos) {
      const { cliente: admin } = crearSupabaseFalso({
        resolver: () => ({ data: null, error: null }),
        rpc: () => ({ data: null, error: { message: mensaje } }),
      });
      simulados.admin.actual = admin;
      const res = await aceptarInvitacion(solicitudJson({ token: generarTokenInvitacion() }));
      expect(res.status).toBe(status);
      expect((await res.json()).codigo).toBe(codigo);
    }
  });

  it('rechaza tokens mal formados sin consultar la base', async () => {
    const { cliente: admin, rpc } = crearSupabaseFalso({ resolver: () => ({ data: null, error: null }) });
    simulados.admin.actual = admin;
    const res = await aceptarInvitacion(solicitudJson({ token: 'nope' }));
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
    expect(simulados.requireUser).not.toHaveBeenCalled();
  });

  it('aceptarInvitacionServidor devuelve el vínculo con la ficha de especialista (member_id)', async () => {
    const { cliente: admin } = crearSupabaseFalso({
      resolver: () => ({ data: null, error: null }),
      rpc: () => ({
        data: [
          {
            organizacion_id: ORG,
            rol: 'specialist',
            especialista_id: EST_INACTIVA,
            estudio_propio_liberado: false,
            ya_aceptada: false,
          },
        ],
        error: null,
      }),
    });
    const resultado = await aceptarInvitacionServidor({
      tokenHash: 'a'.repeat(64),
      userId: INVITADA,
      email: 'cami@correo.co',
      nombre: null,
      admin,
    });
    expect(resultado).toEqual({
      ok: true,
      resultado: {
        organizationId: ORG,
        role: 'specialist',
        estilistaId: EST_INACTIVA,
        estudioPropioLiberado: false,
        yaAceptada: false,
      },
    });
  });

  it('revocar una invitación la cierra sin borrarla', async () => {
    const { cliente, consultas } = sesionEquipo({});
    accesoComo('manager', cliente);
    const res = await revocarInvitacion(new Request('https://x/api', { method: 'POST' }), {
      params: Promise.resolve({ id: INV_ID }),
    });
    expect(res.status).toBe(200);
    const update = consultas.find((c) => c.operacion === 'update');
    expect(update?.tabla).toBe('organization_invitations');
    expect(update?.valores).toMatchObject({ revoked_by: MANAGER });
    expect(filtro(update!, 'organization_id')).toBe(ORG);
    expect(consultas.some((c) => (c.operacion as string) === 'delete')).toBe(false);
  });

  it('revocar acceso desactiva la membresía y desvincula la ficha sin borrarla ni desactivarla', async () => {
    const { cliente, consultas } = crearSupabaseFalso({
      resolver: (c) => {
        if (c.tabla === 'organization_members' && c.operacion === 'select') {
          return { data: { id: 'm-cami', user_id: INVITADA, role: 'specialist', active: true }, error: null };
        }
        if (c.operacion === 'update') return { data: [{ id: 'm-cami' }], error: null };
        return { data: null, error: null };
      },
    });
    accesoComo('owner', cliente);
    const { cliente: admin } = crearSupabaseFalso({
      resolver: () => ({ data: [], error: null }),
    });
    simulados.admin.actual = admin;

    const res = await revocarAcceso(new Request('https://x/api', { method: 'POST' }), {
      params: Promise.resolve({ id: '88888888-8888-4888-8888-888888888888' }),
    });
    expect(res.status).toBe(200);
    const membresia = consultas.find((c) => c.tabla === 'organization_members' && c.operacion === 'update');
    expect(membresia?.valores).toEqual({ active: false });
    const ficha = consultas.find((c) => c.tabla === 'estilistas' && c.operacion === 'update');
    expect(ficha?.valores).toEqual({ member_id: null });
    expect(filtro(ficha!, 'member_id')).toBe(INVITADA);
    expect(JSON.stringify(ficha?.valores)).not.toContain('activo');
  });

  it('no revoca la cuenta titular, la propia ni (siendo manager) a Administración', async () => {
    const casos: Array<{ actor: 'owner' | 'manager'; fila: Record<string, unknown>; status: number }> = [
      { actor: 'owner', fila: { id: 'x', user_id: MANAGER, role: 'owner', active: true }, status: 403 },
      { actor: 'owner', fila: { id: 'x', user_id: OWNER, role: 'owner', active: true }, status: 400 },
      { actor: 'manager', fila: { id: 'x', user_id: INVITADA, role: 'manager', active: true }, status: 403 },
    ];
    for (const caso of casos) {
      const { cliente, consultas } = crearSupabaseFalso({
        resolver: () => ({ data: caso.fila, error: null }),
      });
      accesoComo(caso.actor, cliente);
      const res = await revocarAcceso(new Request('https://x/api', { method: 'POST' }), {
        params: Promise.resolve({ id: '88888888-8888-4888-8888-888888888888' }),
      });
      expect(res.status).toBe(caso.status);
      expect(consultas.some((c) => c.operacion === 'update')).toBe(false);
    }
  });

  it('si la persona queda sin estudio, recupera el suyo; si sigue en otro, no', async () => {
    const sinOtro = crearSupabaseFalso({
      resolver: (c) =>
        c.operacion === 'update' ? { data: [{ id: 'propia' }], error: null } : { data: [], error: null },
    });
    expect(await restaurarEstudioPropioSiQuedaSinAcceso(INVITADA, sinOtro.cliente)).toBe(true);
    const update = sinOtro.consultas.find((c) => c.operacion === 'update');
    expect(update?.valores).toEqual({ active: true });
    expect(filtro(update!, 'organization_id')).toBe(INVITADA);
    expect(filtro(update!, 'role')).toBe('owner');

    const conOtro = crearSupabaseFalso({ resolver: () => ({ data: [{ id: 'otra' }], error: null }) });
    expect(await restaurarEstudioPropioSiQuedaSinAcceso(INVITADA, conOtro.cliente)).toBe(false);
    expect(conOtro.consultas.some((c) => c.operacion === 'update')).toBe(false);
  });

  it('la vista pública solo expone estudio, rol, correo oculto y vigencia', async () => {
    const { cliente: admin, consultas } = crearSupabaseFalso({
      resolver: (c) => {
        if (c.tabla === 'organization_invitations') {
          return {
            data: {
              organization_id: ORG,
              email: 'camila@correo.co',
              role: 'manager',
              expires_at: '2999-01-01T00:00:00Z',
              accepted_at: null,
              revoked_at: null,
            },
            error: null,
          };
        }
        if (c.tabla === 'brand_settings') return { data: { display_name: 'Estudio Norte' }, error: null };
        return { data: { name: 'Org' }, error: null };
      },
    });
    const vista = await leerInvitacionPublica('b'.repeat(64), admin);
    expect(vista).toEqual({
      estado: 'pendiente',
      nombreEstudio: 'Estudio Norte',
      rol: 'manager',
      correoEnmascarado: 'ca***@correo.co',
      expiresAt: '2999-01-01T00:00:00Z',
    });
    const consulta = consultas.find((c) => c.tabla === 'organization_invitations');
    expect(consulta?.columnas).not.toMatch(/token_hash|invited_by|\*/);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// BLOQUE 1 · Migración SQL aditiva e idempotente
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 4 · migración supabase/migration-pre-d2-equipo-hibridos.sql', () => {
  const sql = leer('supabase/migration-pre-d2-equipo-hibridos.sql');
  const sinComentarios = sql.replace(/--.*$/gm, '');

  it('es aditiva e idempotente: sin DROP TABLE, TRUNCATE, ni borrar o renombrar columnas', () => {
    expect(sinComentarios).not.toMatch(/\bDROP\s+TABLE\b/i);
    expect(sinComentarios).not.toMatch(/\bTRUNCATE\b/i);
    expect(sinComentarios).not.toMatch(/\bDROP\s+COLUMN\b/i);
    expect(sinComentarios).not.toMatch(/\bRENAME\b/i);
    expect(sinComentarios).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(sinComentarios).toMatch(/CREATE TABLE IF NOT EXISTS public\.organization_invitations/);
    expect(sinComentarios).toMatch(/ADD COLUMN IF NOT EXISTS verticales_activas text\[\]/);
    expect(sinComentarios).toMatch(/ADD COLUMN IF NOT EXISTS especialidad text/);
    // Cada backfill pausa y reactiva los triggers de su tabla.
    for (const tabla of ['organizations', 'servicios_salon']) {
      expect(sinComentarios).toContain(`ALTER TABLE public.${tabla} DISABLE TRIGGER USER;`);
      expect(sinComentarios).toContain(`ALTER TABLE public.${tabla} ENABLE TRIGGER USER;`);
    }
  });

  it('invitaciones: organization_id NOT NULL indexado, solo hash único, rol acotado y RLS real', () => {
    expect(sinComentarios).toMatch(
      /organization_id uuid NOT NULL REFERENCES public\.organizations\(id\) ON DELETE CASCADE/
    );
    expect(sinComentarios).toMatch(/idx_organization_invitations_organization_id/);
    expect(sinComentarios).toMatch(/token_hash text NOT NULL CHECK \(token_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/);
    expect(sinComentarios).toMatch(/UNIQUE \(token_hash\)/);
    expect(sinComentarios).toMatch(/role text NOT NULL CHECK \(role IN \('specialist', 'manager'\)\)/);
    expect(sinComentarios).toMatch(/estilista_id uuid REFERENCES public\.estilistas\(id\) ON DELETE SET NULL/);
    expect(sinComentarios).not.toMatch(/\btoken\s+text\b/);
    expect(sinComentarios).toContain('ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;');
    for (const politica of ['select_admin', 'insert_admin', 'update_admin']) {
      expect(sinComentarios).toContain(`CREATE POLICY organization_invitations_${politica}`);
    }
    expect(sinComentarios).not.toMatch(/organization_invitations\s+FOR DELETE/);
    expect(sinComentarios).toMatch(/REVOKE ALL ON TABLE public\.organization_invitations FROM anon;/);
  });

  it('aceptación y plan: funciones SECURITY DEFINER solo para service_role', () => {
    for (const funcion of [
      'plan_efectivo_organizacion(uuid)',
      'tope_especialistas_organizacion(uuid)',
      'organizacion_permite_administradores(uuid)',
      'estudio_propio_en_uso(uuid, uuid)',
      'aceptar_invitacion_equipo(text, uuid, text, text)',
    ]) {
      expect(sinComentarios).toContain(
        `REVOKE ALL ON FUNCTION public.${funcion} FROM PUBLIC, anon, authenticated;`
      );
      expect(sinComentarios).toContain(`GRANT EXECUTE ON FUNCTION public.${funcion} TO service_role;`);
    }
    expect(sinComentarios).toMatch(/RAISE EXCEPTION 'TOPE_ESPECIALISTAS:/);
    expect(sinComentarios).toMatch(/BEFORE INSERT OR UPDATE OF activo ON public\.estilistas/);
    expect(sinComentarios).toMatch(/WHEN 'pro' THEN 6\s+ELSE 2/);
    expect(sinComentarios).toMatch(/'trialing', 'pro', 'pro_ia'/);
  });

  it('el mapa catálogo → especialidad del backfill coincide con el catálogo maestro', () => {
    const pares = Array.from(sinComentarios.matchAll(/\('([a-z0-9-]+)', '(hair_studio|nail_bar|barber_studio|spa_estetica|beauty_lounge)'\)/g)).map(
      (m) => [m[1], m[2]] as const
    );
    const mapaSql = new Map(pares);
    expect(mapaSql.size).toBe(CATALOGO_MAESTRO_COLOMBIA.length);
    for (const proc of CATALOGO_MAESTRO_COLOMBIA) {
      expect(mapaSql.get(proc.id), proc.id).toBe(proc.vertical);
    }
    // Las 11 cejas y pestañas con id `nail-*` son de beauty_lounge desde el Paso 1.
    expect(pares.filter(([id, v]) => id.startsWith('nail-') && v === 'beauty_lounge')).toHaveLength(11);
  });

  it('deja las consultas de verificación como comentarios de solo lectura', () => {
    expect(sql).toMatch(/CONSULTAS DE VERIFICACIÓN \(solo lectura\)/);
    const inicio = sql.lastIndexOf('\n', sql.indexOf('CONSULTAS DE VERIFICACIÓN')) + 1;
    const verificacion = sql.slice(inicio);
    for (const linea of verificacion.split('\n').filter((l) => l.trim())) {
      expect(linea.trim().startsWith('--'), linea).toBe(true);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════════
// Rutas públicas y Base Neutra
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 4 · /unirse/[token] pública, sin caché ni indexación', () => {
  it('proxy, next.config y el service worker tratan /unirse como ruta por token', () => {
    expect(leer('proxy.ts')).toMatch(/path\s*===\s*'\/unirse'\s*\|\|\s*path\.startsWith\('\/unirse\/'\)/);
    const nextConfig = leer('next.config.ts');
    const bloque = nextConfig.slice(nextConfig.indexOf("source: '/unirse/:path*'"));
    expect(bloque).toMatch(/no-store/);
    expect(bloque).toMatch(/noindex, nofollow/);
    expect(leer('public/sw.js')).toMatch(/url\.pathname\.startsWith\('\/unirse\/'\)\) return;/);
    const pagina = leer('app/unirse/[token]/page.tsx');
    expect(pagina).toContain("export const dynamic = 'force-dynamic'");
    expect(pagina).toMatch(/robots: \{ index: false, follow: false/);
  });

  it('ningún componente cliente importa service_role', () => {
    for (const archivo of [
      'components/equipo/UnirseEquipo.tsx',
      'components/equipo/ModalInvitacionEquipo.tsx',
      'components/equipo/PanelAccesoEquipo.tsx',
      'lib/equipo/cliente.ts',
      'lib/equipo/invitaciones.ts',
      'lib/equipo/cupos.ts',
    ]) {
      const fuente = leer(archivo);
      expect(fuente, archivo).not.toMatch(/supabase\/admin|createAdminClient/);
      expect(fuente, archivo).not.toMatch(/from '@\/lib\/equipo\/servidor'/);
    }
  });

  it('Equipo y comisiones: «Cuenta de acceso», Dar acceso, invitar al crear y panel de accesos', () => {
    const precios = leer('app/configuracion/precios/page.tsx');
    expect(precios).toContain('Cuenta de acceso');
    expect(precios).toContain('Invitar por correo al guardar…');
    expect(precios).toContain("'Dar acceso'");
    expect(precios).toContain('<PanelAccesoEquipo');
    expect(precios).toContain('<ModalInvitacionEquipo');
    // El selector buscable sigue en los 3 lugares de siempre (#13, #18).
    expect(precios.match(/<SelectorBuscable/g)).toHaveLength(3);

    const panel = leer('components/equipo/PanelAccesoEquipo.tsx');
    expect(panel).toContain('Revocar invitación');
    expect(panel).toContain('Revocar acceso');
    expect(panel).toContain('Invitaciones pendientes');
    const modal = leer('components/equipo/ModalInvitacionEquipo.tsx');
    expect(modal).toContain('Copiar enlace');
    expect(modal).toContain('Enviar por WhatsApp');
    for (const archivo of [
      'components/equipo/PanelAccesoEquipo.tsx',
      'components/equipo/ModalInvitacionEquipo.tsx',
      'components/equipo/UnirseEquipo.tsx',
    ]) {
      const fuente = leer(archivo);
      expect(fuente, archivo).not.toMatch(/shadow-(?:xl|2xl)|#7C3AED|#3B0D1E|Fraunces|Comfortaa/i);
      expect(fuente, archivo).not.toMatch(/\bsilla\b/i);
    }
  });
});
