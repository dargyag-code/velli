import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  actualizarProductoSalon,
  calcularResumenLiquidacionEspecialistas,
  calcularTotalesNetosCotizacionConAjustes,
  corregirCobroCotizacion,
  reemplazarReglaComision,
  registrarPagoLiquidacionNomina,
  type Cotizacion,
  type LiquidacionNomina,
} from '@/lib/cotizador/db';
import {
  PRESETS_COLOR_PRIMARIO_VELI,
  VELVET_DEFAULT_PRIMARY_COLOR,
  esColorMarcaProhibido,
  esRutaRestringidaParaManager,
  esSlugOrganizacionValido,
  guardarBrandSettingsOrganizacion,
  mostrarAccesoPlanesPorRol,
  normalizarHexVelvet,
  normalizarSlugOrganizacion,
  resolverRedireccionPorRol,
  sincronizarIdentidadEstudioCliente,
  verificarDisponibilidadSlugOrganizacion,
} from '@/lib/organizations';
import { evaluarGuardarrailesCitaAppointments } from '@/lib/agenda/guardarrailesCapilares';
import { evaluarHairClinicalPack, VERTICALES } from '@/lib/flags';
import { CONSENTIMIENTO_VERSIONES } from '@/lib/legal';

const ROOT = path.resolve(__dirname, '..');
const UUID_ORG = '11111111-1111-4111-8111-111111111111';
const UUID_ESP_1 = '22222222-2222-4222-8222-222222222222';
const UUID_COT_1 = '33333333-3333-4333-8333-333333333333';
const UUID_COT_2 = '44444444-4444-4444-8444-444444444444';

function leerArchivo(relPath: string): string {
  return readFileSync(path.join(ROOT, relPath), 'utf8');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Ola C2 · 1. Migración SQL aditiva e idempotente (supabase/migration-ola-c2-blindaje.sql)', () => {
  const rutaSql = path.join(ROOT, 'supabase/migration-ola-c2-blindaje.sql');
  const sql = readFileSync(rutaSql, 'utf8');
  const sqlSinComentarios = sql.replace(/--.*$/gm, '');

  it('existe, es 100% aditiva e idempotente (sin DROP TABLE, TRUNCATE ni CREATE TABLE sin IF NOT EXISTS)', () => {
    expect(existsSync(rutaSql)).toBe(true);
    expect(sqlSinComentarios.match(/^CREATE TABLE (?!IF NOT EXISTS)/gm)).toBeNull();
    expect(sqlSinComentarios).not.toMatch(/\bDROP TABLE\b/i);
    expect(sqlSinComentarios).not.toMatch(/\bTRUNCATE\b/i);
    expect(sqlSinComentarios).not.toMatch(/\bDROP COLUMN\b/i);

    const policies = [...sql.matchAll(/CREATE POLICY (\w+)/g)].map((m) => m[1]);
    expect(policies.length).toBeGreaterThanOrEqual(9);
    for (const pol of policies) {
      expect(sql).toMatch(new RegExp(`DROP POLICY IF EXISTS ${pol}\\b`));
    }
  });

  it('congela cobros asentados en cotizaciones_ciclo y crea cotizacion_ajustes append-only con RLS (C6)', () => {
    expect(sql).toContain("IF OLD.estado = 'cobrada' AND (");
    expect(sql).toContain('NEW.precio_cobrado IS DISTINCT FROM OLD.precio_cobrado');
    expect(sql).toContain('NEW.costo_producto_estimado IS DISTINCT FROM OLD.costo_producto_estimado');
    expect(sql).toContain('NEW.comision_estimada IS DISTINCT FROM OLD.comision_estimada');
    expect(sql).toContain('NEW.estilista_id IS DISTINCT FROM OLD.estilista_id');
    expect(sql).toContain('COTIZACION_COBRADA_INMUTABLE');

    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS public\.cotizacion_ajustes\b/);
    expect(sql).toMatch(/ALTER TABLE public\.cotizacion_ajustes ENABLE ROW LEVEL SECURITY/);
    expect(sql).toContain('BEFORE UPDATE OR DELETE ON public.cotizacion_ajustes');
    expect(sql).toContain('REVOKE UPDATE, DELETE ON TABLE public.cotizacion_ajustes FROM authenticated');
  });

  it('crea liquidaciones_nomina, movimientos_compra_insumos, columnas member_id/telefono y versionado de comisiones (A12, M13, M14)', () => {
    expect(sql).toMatch(/ALTER TABLE public\.estilistas[\s\S]*?ADD COLUMN IF NOT EXISTS member_id uuid/);
    expect(sql).toMatch(/ALTER TABLE public\.estilistas[\s\S]*?ADD COLUMN IF NOT EXISTS telefono text/);

    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS public\.liquidaciones_nomina\b/);
    expect(sql).toMatch(/ALTER TABLE public\.liquidaciones_nomina ENABLE ROW LEVEL SECURITY/);
    expect(sql).toContain('REVOKE DELETE ON TABLE public.liquidaciones_nomina FROM authenticated');

    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS public\.movimientos_compra_insumos\b/);
    expect(sql).toMatch(/ALTER TABLE public\.movimientos_compra_insumos ENABLE ROW LEVEL SECURITY/);
    expect(sql).toContain('BEFORE UPDATE OR DELETE ON public.movimientos_compra_insumos');

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.comisiones_versionadas_guard()');
    expect(sql).toContain('COMISION_INMUTABLE');
  });

  it('restringe RLS de appointments por member_id = auth.uid() para specialist y resuelve suscripcion_efectiva por organización (A2, A7)', () => {
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.current_specialist_ids(p_org_id uuid)');
    expect(sql).toContain('e.member_id = (SELECT auth.uid())');
    expect(sql).toContain('CREATE POLICY appointments_select_rbac ON public.appointments');
    expect(sql).toContain('CREATE POLICY appointments_insert_rbac ON public.appointments');
    expect(sql).toContain('CREATE POLICY appointments_update_rbac ON public.appointments');
    expect(sql).toContain('specialist_id IN (SELECT public.current_specialist_ids(organization_id))');

    const bloqueSuscripcion = sql.slice(
      sql.indexOf('CREATE OR REPLACE FUNCTION public.suscripcion_efectiva'),
      sql.indexOf('REVOKE ALL ON FUNCTION public.suscripcion_efectiva')
    );
    expect(bloqueSuscripcion).toContain('FROM public.organization_members om');
    expect(bloqueSuscripcion).toContain("AND om.role = 'owner'");
  });

  it('reemplaza #3B0D1E por #111111 con triggers pausados, actualiza RPCs públicas y cambia Estilista → Especialista (A5)', () => {
    expect(sql).toContain("ALTER COLUMN primary_color SET DEFAULT '#111111'");
    expect(sql).toContain('ALTER TABLE public.brand_settings DISABLE TRIGGER USER;');
    expect(sql).toContain('ALTER TABLE public.brand_settings ENABLE TRIGGER USER;');
    expect(sql).toContain('ALTER TABLE public.profiles DISABLE TRIGGER USER;');
    expect(sql).toContain('ALTER TABLE public.profiles ENABLE TRIGGER USER;');

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.vitrina_publica_por_slug(p_slug text)');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.cotizacion_publica(p_token uuid)');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.handle_new_user()');
    expect(sql).toContain("'Especialista'");
    expect(sql).not.toContain("COALESCE(NEW.raw_user_meta_data->>'nombre', 'Estilista')");
  });
});

describe('Ola C2 · 2. Ajustes compensatorios, liquidación sin doble conteo e inmutabilidad (C6, A12, M13, M14)', () => {
  const cot1: Cotizacion = {
    id: UUID_COT_1,
    userId: UUID_ORG,
    estilistaId: UUID_ESP_1,
    estilistaNombre: 'Camila',
    servicioNombre: 'Manicura Rusa',
    variables: {},
    precioCalculado: 100_000,
    precioCotizado: 100_000,
    moneda: 'COP',
    vigenciaHasta: '2026-12-31',
    estado: 'cobrada',
    precioCobrado: 100_000,
    cobradoAt: '2026-11-26T14:00:00Z',
    costoProductoEstimado: 10_000,
    comisionEstimada: 36_000,
    comisionDetalle: {
      alcance: 'salon',
      tipo: 'porcentaje',
      valor: 40,
      base: 'precio_menos_producto',
      montoBaseCop: 90_000,
      comisionCop: 36_000,
    },
    conMarcaVelli: true,
    tokenPublico: '99999999-9999-4999-8999-999999999999',
    perfilExtendido: {},
    createdAt: '2026-11-26T13:00:00Z',
    updatedAt: '2026-11-26T14:00:00Z',
  };

  const cot2: Cotizacion = {
    ...cot1,
    id: UUID_COT_2,
    servicioNombre: 'Pedicura Spa',
    precioCotizado: 80_000,
    precioCobrado: 80_000,
    costoProductoEstimado: 8_000,
    comisionEstimada: 28_800,
    cobradoAt: '2026-11-28T15:00:00Z',
  };

  it('corregirCobroCotizacion registra evento compensatorio en cotizacion_ajustes sin mutar cotizaciones (C6)', async () => {
    const updateCotizacionesSpy = vi.fn();
    let ajusteInsertado: Record<string, unknown> | null = null;

    const fakeClient = {
      auth: { getUser: async () => ({ data: { user: { id: UUID_ORG } } }) },
      from: (tabla: string) => {
        if (tabla === 'cotizaciones') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: UUID_COT_1,
                    user_id: UUID_ORG,
                    organization_id: UUID_ORG,
                    estilista_id: UUID_ESP_1,
                    servicio_nombre: 'Manicura Rusa',
                    variables: {},
                    precio_calculado: 100_000,
                    precio_cotizado: 100_000,
                    vigencia_hasta: '2026-12-31',
                    estado: 'cobrada',
                    precio_cobrado: 100_000,
                    costo_producto_estimado: 10_000,
                    comision_estimada: 36_000,
                    comision_detalle: cot1.comisionDetalle,
                    con_marca_velli: true,
                    token_publico: cot1.tokenPublico,
                    perfil_extendido: {},
                    created_at: cot1.createdAt,
                    updated_at: cot1.updatedAt,
                  },
                  error: null,
                }),
              }),
            }),
            update: updateCotizacionesSpy,
          };
        }
        if (tabla === 'cotizacion_ajustes') {
          return {
            select: () => ({
              order: () => ({
                in: async () => ({ data: [], error: null }),
              }),
            }),
            insert: (payload: Record<string, unknown>) => {
              ajusteInsertado = payload;
              return {
                select: () => ({
                  single: async () => ({
                    data: {
                      id: 'aj-100',
                      organization_id: payload.organization_id,
                      cotizacion_id: payload.cotizacion_id,
                      tipo_ajuste: payload.tipo_ajuste,
                      monto_delta_cop: payload.monto_delta_cop,
                      comision_delta_cop: payload.comision_delta_cop,
                      motivo: payload.motivo,
                      created_by: payload.created_by,
                      created_at: '2026-11-28T16:00:00Z',
                    },
                    error: null,
                  }),
                }),
              };
            },
          };
        }
        throw new Error(`Tabla inesperada: ${tabla}`);
      },
    } as unknown as SupabaseClient;

    // De $100.000 cobrado ($36.000 comisión) a $80.000: delta cobro = -20.000; nueva comisión = (80k-10k)*40% = 28.000 -> delta = -8.000
    const ajuste = await corregirCobroCotizacion(UUID_COT_1, 80_000, {
      motivo: 'Cortesía aplicada tras revisión en recepción',
      client: fakeClient,
    });

    expect(updateCotizacionesSpy).not.toHaveBeenCalled();
    expect(ajusteInsertado).toMatchObject({
      organization_id: UUID_ORG,
      cotizacion_id: UUID_COT_1,
      tipo_ajuste: 'correccion_cobro',
      monto_delta_cop: -20_000,
      comision_delta_cop: -8_000,
    });

    const netos = calcularTotalesNetosCotizacionConAjustes(cot1, [ajuste]);
    expect(netos.precioCobradoNeto).toBe(80_000);
    expect(netos.comisionNeta).toBe(28_000);
    expect(netos.utilidadNeta).toBe(42_000); // 80.000 - 10.000 - 28.000
  });

  it('evita doble conteo de liquidaciones pagadas entre filtros de periodo y bloquea pagos duplicados (A12)', async () => {
    const liquidacionesRegistradas: LiquidacionNomina[] = [
      {
        id: 'liq-1',
        organizationId: UUID_ORG,
        estilistaId: UUID_ESP_1,
        periodoInicio: '2026-11-24',
        periodoFin: '2026-11-27',
        cotizacionesIds: [UUID_COT_1], // cot1 ya fue pagada en el corte semanal
        totalServiciosCop: 100_000,
        totalComisionCop: 36_000,
        estado: 'pagada',
        pagadoEn: '2026-11-27T19:00:00Z',
        createdAt: '2026-11-27T19:00:00Z',
      },
    ];

    // Al consultar "Este mes" o "30 días" entran cot1 y cot2: solo cot2 queda pendiente por pagar
    const resumenMes = calcularResumenLiquidacionEspecialistas({
      cotizacionesCobradasPeriodo: [cot1, cot2],
      estilistas: [{ id: UUID_ESP_1, nombre: 'Camila', telefono: '3001234567' }],
      ajustes: [],
      liquidaciones: liquidacionesRegistradas,
    });

    expect(resumenMes).toHaveLength(1);
    expect(resumenMes[0].serviciosCerrados).toBe(2);
    expect(resumenMes[0].serviciosPagados).toBe(1);
    expect(resumenMes[0].comisionYaPagada).toBe(36_000);
    expect(resumenMes[0].serviciosPendientes).toBe(1);
    expect(resumenMes[0].comisionPendientePagar).toBe(28_800);
    expect(resumenMes[0].cotizacionesPendientesIds).toEqual([UUID_COT_2]);

    // Si alguien intenta volver a registrar pago incluyendo UUID_COT_1, se rechaza con LIQUIDACION_DUPLICADA
    const fakeClientLiq = {
      auth: { getUser: async () => ({ data: { user: { id: UUID_ORG } } }) },
      from: (tabla: string) => {
        expect(tabla).toBe('liquidaciones_nomina');
        return {
          select: () => ({
            order: () => ({
              eq: () => ({
                eq: async () => ({
                  data: [
                    {
                      id: 'liq-1',
                      organization_id: UUID_ORG,
                      estilista_id: UUID_ESP_1,
                      periodo_inicio: '2026-11-24',
                      periodo_fin: '2026-11-27',
                      cotizaciones_ids: [UUID_COT_1],
                      total_servicios_cop: 100_000,
                      total_comision_cop: 36_000,
                      estado: 'pagada',
                      created_at: '2026-11-27T19:00:00Z',
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      },
    } as unknown as SupabaseClient;

    await expect(
      registrarPagoLiquidacionNomina(
        {
          organizationId: UUID_ORG,
          estilistaId: UUID_ESP_1,
          periodoInicio: '2026-11-01',
          periodoFin: '2026-11-28',
          cotizacionesIds: [UUID_COT_1, UUID_COT_2],
          totalServiciosCop: 180_000,
          totalComisionCop: 64_800,
        },
        fakeClientLiq
      )
    ).rejects.toThrow(/LIQUIDACION_DUPLICADA/);
  });

  it('reemplazarReglaComision cierra la regla anterior (activa=false) e inserta versión nueva (M13)', async () => {
    const pasos: string[] = [];
    let updateCerrada: Record<string, unknown> | null = null;
    let insertNueva: Record<string, unknown> | null = null;

    const fakeClient = {
      auth: { getUser: async () => ({ data: { user: { id: UUID_ORG } } }) },
      from: (tabla: string) => {
        expect(tabla).toBe('comisiones');
        return {
          update: (payload: Record<string, unknown>) => {
            pasos.push('close');
            updateCerrada = payload;
            return { eq: async () => ({ error: null }) };
          },
          insert: (payload: Record<string, unknown>) => {
            pasos.push('insert');
            insertNueva = payload;
            return {
              select: () => ({
                single: async () => ({
                  data: {
                    id: 'com-v2',
                    user_id: UUID_ORG,
                    estilista_id: UUID_ESP_1,
                    servicio_id: null,
                    tipo: payload.tipo,
                    valor: payload.valor,
                    base: payload.base,
                    activa: true,
                    vigente_desde: '2026-11-28T16:00:00Z',
                    vigente_hasta: null,
                    created_at: '2026-11-28T16:00:00Z',
                  },
                  error: null,
                }),
              }),
            };
          },
        };
      },
    } as unknown as SupabaseClient;

    const nueva = await reemplazarReglaComision(
      'com-v1',
      {
        estilistaId: UUID_ESP_1,
        servicioId: null,
        tipo: 'porcentaje',
        valor: 45,
        base: 'precio_menos_producto',
      },
      fakeClient
    );

    expect(pasos).toEqual(['close', 'insert']);
    expect(updateCerrada).toMatchObject({ activa: false });
    expect(typeof (updateCerrada as { vigente_hasta?: unknown } | null)?.vigente_hasta).toBe('string');
    expect(insertNueva).toMatchObject({ valor: 45, tipo: 'porcentaje' });
    expect(nueva.id).toBe('com-v2');
  });

  it('actualizarProductoSalon registra automáticamente cambios de precio_compra en movimientos_compra_insumos (M14)', async () => {
    let movimientoInsertado: Record<string, unknown> | null = null;

    const fakeClient = {
      auth: { getUser: async () => ({ data: { user: { id: UUID_ORG } } }) },
      from: (tabla: string) => {
        if (tabla === 'productos_salon') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: 'prod-1',
                    user_id: UUID_ORG,
                    organization_id: UUID_ORG,
                    precio_compra: 32_000,
                    presentacion_cantidad: 15,
                    unidad: 'ml',
                  },
                  error: null,
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: 'prod-1',
                      user_id: UUID_ORG,
                      organization_id: UUID_ORG,
                      nombre: 'Top Coat Cristal',
                      tipo: 'otro',
                      presentacion_cantidad: 15,
                      unidad: 'ml',
                      precio_compra: payload.precio_compra,
                      precio_actualizado_at: '2026-11-28T16:10:00Z',
                      activo: true,
                      perfil_extendido: {},
                      created_at: '2026-10-01T00:00:00Z',
                      updated_at: '2026-11-28T16:10:00Z',
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (tabla === 'movimientos_compra_insumos') {
          return {
            insert: async (payload: Record<string, unknown>) => {
              movimientoInsertado = payload;
              return { error: null };
            },
          };
        }
        throw new Error(`Tabla inesperada: ${tabla}`);
      },
    } as unknown as SupabaseClient;

    await actualizarProductoSalon('prod-1', { precioCompra: 38_500 }, fakeClient);

    expect(movimientoInsertado).toMatchObject({
      organization_id: UUID_ORG,
      producto_id: 'prod-1',
      precio_compra_anterior: 32_000,
      precio_compra_nuevo: 38_500,
      presentacion_cantidad: 15,
      unidad: 'ml',
      created_by: UUID_ORG,
    });
  });
});

describe('Ola C2 · 3. RBAC facturación exclusiva owner, aislamiento en Agenda y CRM multi-tenant (A2, A7, A14)', () => {
  it('restringe navegación y rutas de /planes exclusivamente a owner (bloqueando manager y specialist)', () => {
    expect(mostrarAccesoPlanesPorRol('owner')).toBe(true);
    expect(mostrarAccesoPlanesPorRol('manager')).toBe(false);
    expect(mostrarAccesoPlanesPorRol('specialist')).toBe(false);

    expect(esRutaRestringidaParaManager('/planes')).toBe(true);
    expect(esRutaRestringidaParaManager('/planes/confirmacion')).toBe(true);
    expect(esRutaRestringidaParaManager('/reportes')).toBe(false);

    expect(resolverRedireccionPorRol('/planes', 'manager')).toBe('/');
    expect(resolverRedireccionPorRol('/planes', 'specialist')).toBe('/agenda');
    expect(resolverRedireccionPorRol('/planes', 'owner')).toBeNull();

    const layoutPlanes = leerArchivo('app/planes/layout.tsx');
    expect(layoutPlanes).toContain('protegerRutaSoloOwnerEnServidor');
  });

  it('POST /api/pagos/checkout rechaza con 403 a manager y specialist y permite a owner (A7)', async () => {
    vi.resetModules();
    let rolSimulado: 'owner' | 'manager' | 'specialist' = 'manager';

    vi.doMock('@/lib/api/auth', () => ({
      requireUser: async () => ({
        user: { id: 'usr-test', email: 'equipo@estudio.co' },
        response: null,
      }),
    }));
    vi.doMock('@/lib/organizations/servidor', () => ({
      obtenerMembresiaActivaServidor: async () => ({
        id: 'mem-1',
        organizationId: UUID_ORG,
        userId: 'usr-test',
        role: rolSimulado,
        active: true,
        createdAt: '2026-11-01T00:00:00Z',
      }),
    }));
    vi.doMock('@/lib/api/rateLimit', () => ({
      checkoutLimiter: () => null,
      checkRateLimit: async () => ({ ok: true }),
    }));
    vi.doMock('@/lib/supabase/admin', () => ({
      createAdminClient: () => ({
        from: () => ({
          insert: () => ({
            select: () => ({
              single: async () => ({ data: { id: 'pay-ok' }, error: null }),
            }),
          }),
          update: () => ({ eq: async () => ({ error: null }) }),
        }),
      }),
    }));
    vi.doMock('@/lib/payments', () => ({
      getPaymentProvider: () => ({
        createCheckout: async () => ({
          url: 'https://checkout.bold.co/owner-ok',
          providerLinkId: 'lnk_ok',
        }),
      }),
    }));

    const { POST } = await import('@/app/api/pagos/checkout/route');

    rolSimulado = 'manager';
    const resManager = await POST(
      new Request('https://veli.co/api/pagos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: 'salon' }),
      })
    );
    expect(resManager.status).toBe(403);

    rolSimulado = 'specialist';
    const resSpec = await POST(
      new Request('https://veli.co/api/pagos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: 'salon' }),
      })
    );
    expect(resSpec.status).toBe(403);

    rolSimulado = 'owner';
    const resOwner = await POST(
      new Request('https://veli.co/api/pagos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: 'salon' }),
      })
    );
    expect(resOwner.status).toBe(200);
  });

  it('verifica aislamiento de Agenda para specialist y limpieza de user_id en lib/db.ts (A2 + A14)', () => {
    const agendaSrc = leerArchivo('app/agenda/page.tsx');
    expect(agendaSrc).toContain('miEspecialistaVinculada');
    expect(agendaSrc).toContain('specialistSinVinculo');
    expect(agendaSrc).toContain('Cuenta de especialista pendiente de vinculación');

    const dbSrc = leerArchivo('lib/db.ts');
    const bloqueUpdate = dbSrc.slice(
      dbSrc.indexOf('export async function updateClienta'),
      dbSrc.indexOf('export async function registrarContactoReactivacion')
    );
    expect(bloqueUpdate).not.toContain('.upsert(');
    expect(bloqueUpdate).toContain('.update(camposEditables)');
    expect(bloqueUpdate).toContain("query.eq('organization_id', orgCtx.id)");

    const bloqueClear = dbSrc.slice(dbSrc.indexOf('export async function clearAllData'));
    expect(bloqueClear).toContain("orgCtx.role !== 'owner'");
    expect(bloqueClear).toContain(".eq('organization_id', orgCtx.id)");
  });
});

describe('Ola C2 · 4. Marca definitiva, rechazo de #3B0D1E, slug único y eliminación de código legado (A5, A8, M9, A13)', () => {
  it('rechaza #3B0D1E (mayúsculas/minúsculas) y colores heredados devolviendo #111111 (A5)', () => {
    expect(esColorMarcaProhibido('#3B0D1E')).toBe(true);
    expect(esColorMarcaProhibido('#3b0d1e')).toBe(true);
    expect(esColorMarcaProhibido('#7C3AED')).toBe(true);
    expect(esColorMarcaProhibido('#FAF7F5')).toBe(true);
    expect(esColorMarcaProhibido('#111111')).toBe(false);

    expect(normalizarHexVelvet('#3B0D1E')).toBe('#111111');
    expect(normalizarHexVelvet(' #3b0d1e ')).toBe('#111111');
    expect(normalizarHexVelvet('#7c3aed')).toBe('#111111');
    expect(normalizarHexVelvet('#0f4c5c')).toBe('#0F4C5C');

    for (const preset of PRESETS_COLOR_PRIMARIO_VELI) {
      expect(esColorMarcaProhibido(preset.hex)).toBe(false);
      expect(normalizarHexVelvet(preset.hex)).toBe(preset.hex);
    }
    expect(VELVET_DEFAULT_PRIMARY_COLOR).toBe('#111111');
  });

  it('normaliza y valida unicidad de slug público y sincroniza organizations + brand_settings (A8, M9)', async () => {
    expect(normalizarSlugOrganizacion('  Estudio Bárbara & Co. Bogotá!  ')).toBe(
      'estudio-barbara-co-bogota'
    );
    expect(esSlugOrganizacionValido('estudio-barbara-co-bogota')).toBe(true);
    expect(esSlugOrganizacionValido('x')).toBe(false);

    const orgUpdates: Array<Record<string, unknown>> = [];
    const brandUpserts: Array<Record<string, unknown>> = [];

    const mockClientOcupado = {
      from: () => ({
        select: () => ({
          eq: () => ({
            limit: async () => ({ data: [{ id: 'otra-org' }], error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const ocupado = await verificarDisponibilidadSlugOrganizacion(
      mockClientOcupado,
      'estudio-norte',
      UUID_ORG
    );
    expect(ocupado.disponible).toBe(false);

    const mockClientLibre = {
      from: (tabla: string) => {
        if (tabla === 'organizations') {
          return {
            select: () => ({
              eq: () => ({
                limit: async () => ({ data: [{ id: UUID_ORG }], error: null }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              orgUpdates.push(payload);
              return {
                eq: () => ({
                  select: async () => ({
                    data: [{ id: UUID_ORG, slug: payload.slug ?? 'estudio-norte' }],
                    error: null,
                  }),
                }),
              };
            },
          };
        }
        if (tabla === 'brand_settings') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { organization_id: UUID_ORG }, error: null }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              brandUpserts.push(payload);
              return { eq: async () => ({ error: null }) };
            },
            upsert: async (payload: Record<string, unknown>) => {
              brandUpserts.push(payload);
              return { error: null };
            },
          };
        }
        throw new Error(`Tabla inesperada: ${tabla}`);
      },
    } as unknown as SupabaseClient;

    await sincronizarIdentidadEstudioCliente(mockClientLibre, {
      organizationId: UUID_ORG,
      displayName: 'Estudio Norte',
      city: 'Medellín',
      whatsappPhone: '3009998877',
      currentSlug: 'mi-salon-11111111',
      regenerarSlugSiPlaceholder: true,
    });

    expect(orgUpdates[0]).toMatchObject({
      name: 'Estudio Norte',
      city: 'Medellín',
      whatsapp_phone: '3009998877',
      slug: 'estudio-norte-11111111',
    });
    expect(brandUpserts[0]).toMatchObject({ display_name: 'Estudio Norte' });

    const marcaGuardada = await guardarBrandSettingsOrganizacion(mockClientLibre, {
      organizationId: UUID_ORG,
      displayName: 'Estudio Norte Oficial',
      primaryColor: '#3B0D1E', // debe sanitizarse automáticamente a #111111
      accentColor: '#F4F4F5',
      publicTagline: 'Cuidado integral y agenda online',
      legalFooter: 'Estudio Norte SAS',
      slug: 'estudio-norte-oficial',
      currentSlug: 'estudio-norte-11111111',
    });

    expect(marcaGuardada.brand.primaryColor).toBe('#111111');
    expect(marcaGuardada.slug).toBe('estudio-norte-oficial');
  });

  it('confirma eliminación física de EditorMarca.tsx, lib/agenda/citas.ts y lib/agenda/reglas.ts', () => {
    expect(existsSync(path.join(ROOT, 'components/marca/EditorMarca.tsx'))).toBe(false);
    expect(existsSync(path.join(ROOT, 'lib/agenda/citas.ts'))).toBe(false);
    expect(existsSync(path.join(ROOT, 'lib/agenda/reglas.ts'))).toBe(false);

    const configSrc = leerArchivo('app/configuracion/page.tsx');
    expect(configSrc).not.toContain('EditorMarca');
    expect(configSrc).toContain('/vitrina?pestana=marca');

    const panelMarcaSrc = leerArchivo('components/vitrina/PanelMarcaEnlaceVitrina.tsx');
    expect(panelMarcaSrc).toContain('guardarBrandSettingsOrganizacion');
  });
});

describe('Ola C2 · 5. Guardarraíles capilares en appointments aislados estrictamente por vertical (A13)', () => {
  const fechaCita = new Date('2026-12-10T15:00:00Z');

  it('activa parche 48 h, consentimiento químico de decoloración y sugerencia tipo 4 en hair_studio', () => {
    const packHair = evaluarHairClinicalPack({ vertical: 'hair_studio' });
    expect(packHair.packActivo).toBe(true);

    const evalDeco = evaluarGuardarrailesCitaAppointments({
      hairClinicalPackActivo: packHair.packActivo,
      servicioNombre: 'Balayage rubio frío',
      servicioCategoria: 'decoloracion',
      duracionActualMinutos: 90,
      fechaCita,
      cliente: {
        id: 'cli-1',
        nuevaEnColor: true,
        cambioMarcaQuimica: false,
        tipoCabelloPrincipal: '4b',
      },
      pruebas: [],
      consentimientos: [],
    });

    expect(evalDeco.aplicaPackCapilar).toBe(true);
    expect(evalDeco.sugerenciaDuracionTipo4Minutos).toBe(180);
    expect(evalDeco.alertaParche48h).toMatch(/48 horas/i);
    expect(evalDeco.bloqueoConsentimientoDecoloracion).toMatch(/consentimiento/i);
    expect(evalDeco.bloqueosConfirmacion.map((b) => b.codigo).sort()).toEqual([
      'consentimiento_quimico',
      'parche_sensibilidad',
    ]);

    // Con parche negativo aplicado hace 72 h y consentimiento vigente queda libre de bloqueos
    const evalCompleta = evaluarGuardarrailesCitaAppointments({
      hairClinicalPackActivo: packHair.packActivo,
      servicioNombre: 'Balayage rubio frío',
      servicioCategoria: 'decoloracion',
      duracionActualMinutos: 180,
      fechaCita,
      cliente: {
        id: 'cli-1',
        nuevaEnColor: true,
        cambioMarcaQuimica: false,
        tipoCabelloPrincipal: '4b',
      },
      pruebas: [
        {
          aplicadoAt: new Date(fechaCita.getTime() - 72 * 3600_000).toISOString(),
          resultado: 'negativo',
        },
      ],
      consentimientos: [
        {
          tipo: 'consentimiento_quimico',
          versionAceptada: CONSENTIMIENTO_VERSIONES.consentimiento_quimico,
          aceptado: true,
        },
      ],
    });
    expect(evalCompleta.bloqueosConfirmacion).toEqual([]);
    expect(evalCompleta.sugerenciaDuracionTipo4Minutos).toBeNull();
  });

  it('permanece 100% inactivo en nail_bar, barber_studio, spa_estetica y beauty_lounge', () => {
    for (const vertical of VERTICALES.filter((v) => v !== 'hair_studio')) {
      const pack = evaluarHairClinicalPack({ vertical });
      expect(pack.packActivo).toBe(false);

      const res = evaluarGuardarrailesCitaAppointments({
        hairClinicalPackActivo: pack.packActivo,
        servicioNombre: 'Platinado / Tinte de cejas y pestañas',
        servicioCategoria: 'decoloracion',
        duracionActualMinutos: 45,
        fechaCita,
        cliente: {
          id: 'cli-2',
          nuevaEnColor: true,
          cambioMarcaQuimica: true,
          tipoCabelloPrincipal: '4c',
        },
        pruebas: [],
        consentimientos: [],
      });

      expect(res.aplicaPackCapilar).toBe(false);
      expect(res.sugerenciaDuracionTipo4Minutos).toBeNull();
      expect(res.alertaParche48h).toBeNull();
      expect(res.bloqueoConsentimientoDecoloracion).toBeNull();
      expect(res.bloqueosConfirmacion).toEqual([]);
    }
  });
});
