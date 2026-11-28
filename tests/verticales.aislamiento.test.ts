import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';

const mockCheckRateLimit = vi.fn();
const mockFromAdmin = vi.fn();

vi.mock('next/headers', () => ({
  headers: async () => ({
    get: (name: string) => (name === 'x-forwarded-for' ? '190.25.10.9' : null),
  }),
}));

vi.mock('@/lib/api/rateLimit', () => ({
  cotizacionPublicaLimiter: () => null,
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (...args: unknown[]) => mockFromAdmin(...args),
  }),
}));

import {
  VERTICALES,
  evaluarVerticalPacks,
  hairClinicalPackActivo,
  resolverPacksOrganizacion,
  type VerticalSalon,
} from '@/lib/flags';
import {
  actualizarContextoOrganizacionCliente,
  obtenerContextoOrganizacionActivaCliente,
  obtenerEtiquetaWorkspacePorVertical,
  obtenerTabsNavegacionPorRol,
} from '@/lib/organizations';
import { obtenerOrganizacionActivaPanel } from '@/lib/vitrina/cliente';
import {
  AJUSTES_VELVET_STUDIO_DEFECTO,
  SERVICIO_NEUTRO_SIN_QUIMICA,
  cotizarServicioPorVertical,
  esModoSinBasculaServicio,
  normalizarAjustesVelvetStudio,
  obtenerSemillaServicio,
} from '@/lib/semilla-financiera';
import {
  TEXTO_LEGAL_COTIZACION_PUBLICA,
  armarMensajeWhatsAppCotizacion,
  inferirCategoriaServicio,
  obtenerPasosIncluidosPublicos,
  requiereConsentimientoQuimicoCotizacion,
  sembrarBaseFinancieraSalon,
  sembrarServiciosDesdeOnboarding,
} from '@/lib/cotizador';
import { obtenerPackPopularPorVertical } from '@/lib/catalogos/catalogoMaestroColombia';
import { calcularMadurezDatosNegocio } from '@/lib/datos/madurezDatos';
import { armarEnlaceReactivacionWhatsApp, TRAMOS_REACTIVACION } from '@/lib/clientas/reactivacion';
import { POST as postAceptarCotizacion } from '@/app/api/cotizaciones/[token]/aceptar/route';
import { PLANES } from '@/lib/subscription/plans';

const ROOT = path.resolve(__dirname, '..');

const VERTICALES_NO_CAPILARES: readonly VerticalSalon[] = [
  'barber_studio',
  'nail_bar',
  'spa_estetica',
  'beauty_lounge',
] as const;

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

// ══════════════════════════════════════════════════════════════════════════
// 1. ELIMINACIÓN COMPLETA DEL ANÁLISIS FOTOGRÁFICO CON IA (BLOQUE 1)
// ══════════════════════════════════════════════════════════════════════════

describe('Ola B · Bloque 1: Retiro total del módulo de análisis fotográfico con IA', () => {
  const ARCHIVOS_IA_ELIMINADOS = [
    'components/wizard/CameraCapture.tsx',
    'app/api/analyze-hair/route.ts',
    'app/api/analyze-hair',
    'app/api/validate-hair-photo/route.ts',
    'app/api/validate-hair-photo',
    'lib/captureQuality.ts',
    'lib/hairAnalysis.ts',
    'lib/ia/uso.ts',
    'lib/ia',
    'lib/kb/promptsServidor.ts',
    'tests/ia.uso.test.ts',
    'tests/ia.sin-respaldo.test.ts',
    'tests/prompts.sync.test.ts',
  ] as const;

  it.each(ARCHIVOS_IA_ELIMINADOS)(
    'confirma eliminación física de %s',
    (relPath) => {
      expect(existsSync(path.join(ROOT, relPath))).toBe(false);
    }
  );

  const ARCHIVOS_LIMPIOS_SIN_CAMARA_IA = [
    'app/page.tsx',
    'app/planes/page.tsx',
    'lib/subscription/plans.ts',
    'components/v2/VelvetTopHeader.tsx',
    'app/clientas/[id]/page.tsx',
  ] as const;

  it.each(ARCHIVOS_LIMPIOS_SIN_CAMARA_IA)(
    'verifica ausencia de referencias a cámara/diagnóstico IA en %s',
    (relPath) => {
      const src = readFileSync(path.join(ROOT, relPath), 'utf8');
      expect(src).not.toMatch(/CameraCapture|analyze-hair|validate-hair-photo|hairAnalysis|captureQuality/);
      expect(src).not.toMatch(/Diagnóstico fotográfico con IA|Asistente visual IA|ia_analisis_del_mes/i);
      expect(src).not.toContain('lib/color/reglas.ts');
    }
  );

  it('mantiene desactivado diagnosticoIA en todos los planes y documenta el retiro en AGENTS.md', () => {
    for (const plan of Object.values(PLANES)) {
      expect(plan.features.diagnosticoIA).toBe(false);
      expect(plan.features.topeAnalisisIAMensual).toBe(0);
    }
    const agents = readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
    expect(agents).toMatch(/análisis fotográfico capilar con IA.*retirado/i);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 2. MATRIZ 5 VERTICALES × PACKS, NAVEGACIÓN Y FUENTE ÚNICA DE ORGANIZACIÓN
// ══════════════════════════════════════════════════════════════════════════

describe('Ola B · Bloque 2: Matriz 5 verticales × packs, navegación y persistencia verificada', () => {
  const EXPECTATIVAS_VERTICAL: ReadonlyArray<{
    vertical: VerticalSalon;
    packDefault: boolean;
    shortLabel: 'Silla' | 'Mesa' | 'Cabina' | 'Estación';
    accionAbrir: string;
  }> = [
    { vertical: 'hair_studio', packDefault: true, shortLabel: 'Silla', accionAbrir: 'Abrir silla' },
    { vertical: 'barber_studio', packDefault: false, shortLabel: 'Silla', accionAbrir: 'Abrir silla' },
    { vertical: 'nail_bar', packDefault: false, shortLabel: 'Mesa', accionAbrir: 'Abrir mesa' },
    { vertical: 'spa_estetica', packDefault: false, shortLabel: 'Cabina', accionAbrir: 'Abrir cabina' },
    { vertical: 'beauty_lounge', packDefault: false, shortLabel: 'Estación', accionAbrir: 'Abrir estación' },
  ];

  it.each(EXPECTATIVAS_VERTICAL)(
    'evalúa hair_clinical_pack=$packDefault y workspace="$shortLabel" para $vertical',
    ({ vertical, packDefault, shortLabel, accionAbrir }) => {
      vi.stubEnv('NEXT_PUBLIC_VELLI_FLAGS', '');
      const packDirecto = hairClinicalPackActivo({ vertical });
      const packOrg = resolverPacksOrganizacion({ vertical, featureFlags: {} });
      const evalPacks = evaluarVerticalPacks({ vertical });

      expect(packDirecto.packActivo).toBe(packDefault);
      expect(packOrg.hairClinical.packActivo).toBe(packDefault);
      expect(evalPacks.packs.hair_clinical_pack).toBe(packDefault);
      expect(packOrg.etiquetaWorkspace.shortLabel).toBe(shortLabel);
      expect(packOrg.etiquetaWorkspace.accionAbrir).toBe(accionAbrir);
      expect(obtenerEtiquetaWorkspacePorVertical(vertical).shortLabel).toBe(shortLabel);
    }
  );

  it.each(VERTICALES)(
    'respeta override explícito de feature_flags por encima del default en %s',
    (vertical) => {
      const forzadoOn = resolverPacksOrganizacion({
        vertical,
        featureFlags: { hair_clinical_pack: true },
      });
      const forzadoOff = resolverPacksOrganizacion({
        vertical,
        featureFlags: { hair_clinical_pack: false },
      });

      expect(forzadoOn.hairClinical.packActivo).toBe(true);
      expect(forzadoOff.hairClinical.packActivo).toBe(false);
    }
  );

  it.each(EXPECTATIVAS_VERTICAL)(
    'adapta pestañas de navegación para owner, manager y specialist en $vertical',
    ({ vertical, shortLabel }) => {
      const tabsOwner = obtenerTabsNavegacionPorRol('owner', vertical);
      const tabsManager = obtenerTabsNavegacionPorRol('manager', vertical);
      const tabsSpecialist = obtenerTabsNavegacionPorRol('specialist', vertical);

      expect(tabsOwner[0].shortLabel).toBe(shortLabel);
      expect(tabsManager[0].shortLabel).toBe(shortLabel);
      expect(tabsSpecialist[0].shortLabel).toBe(shortLabel);
      expect(tabsSpecialist.map((t) => t.href)).toEqual(['/', '/agenda', '/clientas']);
    }
  );

  it.each(VERTICALES)(
    'unifica obtenerContextoOrganizacionActivaCliente y obtenerOrganizacionActivaPanel seleccionando vertical y feature_flags en %s',
    async (vertical) => {
      const selectSpy = vi.fn(() => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              id: `org-${vertical}`,
              slug: `estudio-${vertical}`,
              name: `Estudio ${vertical}`,
              vertical,
              city: 'Medellín',
              whatsapp_phone: '3001112233',
              feature_flags: { custom_flag: true },
            },
            error: null,
          }),
        }),
      }));

      const mockSupabase = {
        auth: {
          getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }),
        },
        from: (table: string) => {
          if (table === 'organization_members') {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    order: () => ({
                      limit: async () => ({
                        data: [
                          {
                            id: 'mem-1',
                            organization_id: `org-${vertical}`,
                            user_id: 'user-1',
                            role: 'owner',
                            active: true,
                            created_at: '2026-01-01T00:00:00Z',
                          },
                        ],
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            };
          }
          return { select: selectSpy };
        },
      } as unknown as SupabaseClient;

      const ctx = await obtenerContextoOrganizacionActivaCliente(mockSupabase);
      const panel = await obtenerOrganizacionActivaPanel(mockSupabase);

      expect(selectSpy).toHaveBeenCalledWith(
        'id, slug, name, vertical, city, whatsapp_phone, feature_flags'
      );
      expect(ctx?.vertical).toBe(vertical);
      expect(ctx?.featureFlags).toEqual({ custom_flag: true });
      expect(panel?.vertical).toBe(vertical);
      expect(panel?.featureFlags).toEqual({ custom_flag: true });
      expect(panel?.id).toBe(`org-${vertical}`);
    }
  );

  it.each(VERTICALES)(
    'persiste vertical verificando >= 1 fila afectada en actualizarContextoOrganizacionCliente (%s)',
    async (vertical) => {
      const mockOk = {
        from: () => ({
          update: (patch: Record<string, unknown>) => ({
            eq: () => ({
              select: async () => ({
                data: [{ id: 'org-1', vertical: patch.vertical, city: 'Bogotá' }],
                error: null,
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      const res = await actualizarContextoOrganizacionCliente(mockOk, {
        organizationId: 'org-1',
        vertical,
      });
      expect(res.vertical).toBe(vertical);
    }
  );

  it('lanza error real en actualizarContextoOrganizacionCliente cuando afecta 0 filas o falla DB (C5)', async () => {
    const mockCeroFilas = {
      from: () => ({
        update: () => ({
          eq: () => ({
            select: async () => ({ data: [], error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    await expect(
      actualizarContextoOrganizacionCliente(mockCeroFilas, {
        organizationId: 'org-bloqueada-rls',
        vertical: 'nail_bar',
      })
    ).rejects.toThrow(/ORG_UPDATE_ZERO_ROWS/);

    const mockErrorDb = {
      from: () => ({
        update: () => ({
          eq: () => ({
            select: async () => ({
              data: null,
              error: { code: '42501', message: 'permission denied for table organizations' },
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    await expect(
      actualizarContextoOrganizacionCliente(mockErrorDb, {
        organizationId: 'org-1',
        vertical: 'nail_bar',
      })
    ).rejects.toThrow(/ORG_UPDATE_ERROR/);

    await expect(
      actualizarContextoOrganizacionCliente(mockCeroFilas, {
        organizationId: '  ',
        vertical: 'nail_bar',
      })
    ).rejects.toThrow(/ORG_ID_REQUERIDO/);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 3. CERO CONTAMINACIÓN QUÍMICA EN SEMILLAS Y CERO AUTO-REINYECCIÓN (BLOQUE 3)
// ══════════════════════════════════════════════════════════════════════════

describe('Ola B · Bloque 3: Semillas limpias por vertical y prohibición de auto-reinyección', () => {
  function crearSupabaseMockSemilla(productosExistentes: Array<Record<string, unknown>> = []) {
    const insertProductosSpy = vi.fn(() => ({
      select: async () => ({
        data: [
          {
            id: 'prod-seed-1',
            user_id: 'u-1',
            nombre: 'Polvo Decolorante Profesional',
            tipo: 'decolorante',
            presentacion_cantidad: 450,
            unidad: 'g',
            precio_compra: 144000,
            activo: true,
            perfil_extendido: {},
          },
        ],
        error: null,
      }),
    }));

    const client = {
      auth: {
        getUser: async () => ({ data: { user: { id: 'u-1' } }, error: null }),
      },
      from: (tabla: string) => {
        if (tabla === 'productos_salon') {
          return {
            select: () => ({
              order: async () => ({ data: productosExistentes, error: null }),
            }),
            insert: insertProductosSpy,
          };
        }
        if (tabla === 'estilistas') {
          return {
            select: () => ({
              order: async () => ({
                data: [{ id: 'est-1', user_id: 'u-1', nombre: 'Especialista Principal', activo: true }],
                error: null,
              }),
            }),
          };
        }
        if (tabla === 'comisiones') {
          return {
            select: () => ({
              is: () => ({
                order: async () => ({
                  data: [
                    {
                      id: 'com-1',
                      user_id: 'u-1',
                      estilista_id: null,
                      servicio_id: null,
                      tipo: 'porcentaje',
                      valor: 40,
                      base: 'precio_menos_producto',
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      },
    } as unknown as SupabaseClient;

    return { client, insertProductosSpy };
  }

  it.each(VERTICALES_NO_CAPILARES)(
    'NO siembra decolorante, tinte ni peróxido cuando productos_salon está vacío en %s',
    async (vertical) => {
      const { client, insertProductosSpy } = crearSupabaseMockSemilla([]);
      const res = await sembrarBaseFinancieraSalon(vertical, client);

      expect(insertProductosSpy).not.toHaveBeenCalled();
      expect(res.productos).toEqual([]);
      expect(res.estilistas).toHaveLength(1);
      expect(res.comisiones).toHaveLength(1);
    }
  );

  it('siembra catálogo químico inicial únicamente en hair_studio cuando productos_salon tiene 0 filas', async () => {
    const { client, insertProductosSpy } = crearSupabaseMockSemilla([]);
    await sembrarBaseFinancieraSalon('hair_studio', client);
    expect(insertProductosSpy).toHaveBeenCalledTimes(1);
  });

  it('JAMÁS reinyecta químicos borrados en hair_studio cuando ya existe al menos 1 insumo (C2)', async () => {
    const { client, insertProductosSpy } = crearSupabaseMockSemilla([
      {
        id: 'prod-unico',
        user_id: 'u-1',
        nombre: 'Shampoo Neutro Litros',
        tipo: 'otro',
        presentacion_cantidad: 1000,
        unidad: 'ml',
        precio_compra: 42000,
        activo: true,
        perfil_extendido: {},
      },
    ]);

    const res = await sembrarBaseFinancieraSalon('hair_studio', client);
    expect(insertProductosSpy).not.toHaveBeenCalled();
    expect(res.productos).toHaveLength(1);
    expect(res.productos[0].nombre).toBe('Shampoo Neutro Litros');
  });

  const PACKS_NO_CAPILARES = VERTICALES_NO_CAPILARES.flatMap((vertical) =>
    obtenerPackPopularPorVertical(vertical).map((proc) => ({
      vertical,
      id: proc.id,
      nombre: proc.nombre,
      costTrackingMode: proc.cost_tracking_mode,
    }))
  );

  it.each(PACKS_NO_CAPILARES)(
    'asigna semilla neutra (0 g, $0 química) y usaFormulaColor=false a "$nombre" ($vertical)',
    ({ vertical, nombre, costTrackingMode }) => {
      const inf = inferirCategoriaServicio(nombre);
      expect(inf.usaFormulaColor).toBe(false);

      const semilla = obtenerSemillaServicio({
        nombre,
        categoria: inf.categoria,
        perfilExtendido: { costTrackingMode },
      });
      expect(semilla).toEqual(SERVICIO_NEUTRO_SIN_QUIMICA);
      expect(semilla.gramosBase).toBe(0);
      expect(semilla.costoGramoBaseCop).toBe(0);
      expect(semilla.insumosFijosCop).toBe(0);

      expect(
        esModoSinBasculaServicio(
          {
            nombre,
            categoria: inf.categoria,
            usaFormulaColor: inf.usaFormulaColor,
            perfilExtendido: { costTrackingMode },
          },
          null,
          vertical
        )
      ).toBe(false);
    }
  );

  it('siembra servicios desde catálogo popular con costTrackingMode real en sembrarServiciosDesdeOnboarding', async () => {
    const insertServiciosSpy = vi.fn((filas: Array<Record<string, unknown>>) => ({
      select: async () => ({
        data: filas.map((f, idx) => ({
          id: `srv-${idx}`,
          ...f,
          created_at: '2026-11-28T00:00:00Z',
          updated_at: '2026-11-28T00:00:00Z',
        })),
        error: null,
      }),
    }));

    const mockClient = {
      auth: {
        getUser: async () => ({ data: { user: { id: 'u-nail' } }, error: null }),
      },
      from: (tabla: string) => {
        if (tabla === 'servicios_salon') {
          return {
            select: () => ({
              order: () => ({
                order: async () => ({ data: [], error: null }),
              }),
            }),
            insert: insertServiciosSpy,
          };
        }
        return {};
      },
    } as unknown as SupabaseClient;

    const nombresNail = obtenerPackPopularPorVertical('nail_bar').map((p) => p.nombre);
    const creados = await sembrarServiciosDesdeOnboarding(nombresNail, mockClient);

    expect(creados.length).toBeGreaterThan(0);
    for (const s of creados) {
      expect(s.usaFormulaColor).toBe(false);
      expect(s.perfilExtendido?.['costTrackingMode']).not.toBe('sin_bascula_mezcla');
    }
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 4. COTIZACIÓN EXACTA EN $45.000 SIN RECARGOS CAPILARES NI GRAMOS FALSOS
// ══════════════════════════════════════════════════════════════════════════

describe('Ola B · Bloque 3.2 y 4.1: Cotización exacta en $45.000 COP sin recargo $20k ni 90 g', () => {
  const CASOS_45K_NO_CAPILARES: ReadonlyArray<{
    vertical: VerticalSalon;
    nombre: string;
    costTrackingMode: string;
  }> = [
    {
      vertical: 'nail_bar',
      nombre: 'Manicura rusa combinada + semipermanente',
      costTrackingMode: 'por_servicio_fijo',
    },
    {
      vertical: 'nail_bar',
      nombre: 'Manicura un tono (color liso)',
      costTrackingMode: 'por_servicio_fijo',
    },
    {
      vertical: 'barber_studio',
      nombre: 'Corte fade + diseño de barba con toalla caliente',
      costTrackingMode: 'por_servicio_fijo',
    },
    {
      vertical: 'spa_estetica',
      nombre: 'Limpieza facial profunda con extracción',
      costTrackingMode: 'consumibles_cabina',
    },
    {
      vertical: 'beauty_lounge',
      nombre: 'Diseño de cejas + sombreado con tinte o henna',
      costTrackingMode: 'por_servicio_fijo',
    },
    {
      vertical: 'beauty_lounge',
      nombre: 'Lifting de pestañas + tinte',
      costTrackingMode: 'por_servicio_fijo',
    },
  ];

  it.each(CASOS_45K_NO_CAPILARES)(
    'cotiza "$nombre" ($vertical) exactamente en $45.000 COP con 0 g y $0 costo químico incluso si entran variables capilares residuales',
    ({ vertical, nombre, costTrackingMode }) => {
      const resultado = cotizarServicioPorVertical({
        vertical,
        servicio: {
          nombre,
          categoria: 'otro',
          usaFormulaColor: false,
          perfilExtendido: { costTrackingMode },
        },
        precioBaseCop: 45_000,
        ajustesPlantilla: AJUSTES_VELVET_STUDIO_DEFECTO, // incluso si hubiera plantilla heredada contaminada
        variablesSeleccionadas: {
          largo: { valor: 'extra_largo', origen: 'manual' },
          densidad: { valor: 'alta', origen: 'manual' },
          estado: { valor: 'sensibilizada', origen: 'manual' },
          canas: { valor: '75_100', origen: 'manual' },
        },
      });

      expect(resultado.usaSinBascula).toBe(false);
      expect(resultado.variablesAplicadas).toEqual({});
      expect(resultado.precio.precioCalculado).toBe(45_000);
      expect(resultado.precio.totalSuma).toBe(0);
      expect(resultado.precio.totalPorcentaje).toBe(0);
      expect(resultado.costo.gramosTinte).toBe(0);
      expect(resultado.costo.mlOxidante).toBe(0);
      expect(resultado.costo.costoTotal).toBe(0);
    }
  );

  it.each(VERTICALES_NO_CAPILARES)(
    'respeta insumos fijos explícitos (ej. kit $4.000) sin inventar gramos en %s',
    (vertical) => {
      const resultado = cotizarServicioPorVertical({
        vertical,
        servicio: {
          nombre: 'Servicio con kit desechable',
          perfilExtendido: { costTrackingMode: 'consumibles_cabina' },
        },
        precioBaseCop: 45_000,
        consumoPlantilla: {
          usaFormulaColor: false,
          gramosTinteBase: 0,
          insumosFijos: 4_000,
        },
      });

      expect(resultado.precio.precioCalculado).toBe(45_000);
      expect(resultado.costo.gramosTinte).toBe(0);
      expect(resultado.costo.costoTotal).toBe(4_000);
    }
  );

  it('permite configurar recargos de largo en $0 explícitos incluso en hair_studio sin sobrescribirlos con +$20k', () => {
    const plantillaEnCero = normalizarAjustesVelvetStudio(
      {
        largo: {
          corto: { suma: 0, porcentaje: 0 },
          medio: { suma: 0, porcentaje: 0 },
          largo: { suma: 0, porcentaje: 0 },
          extra_largo: { suma: 0, porcentaje: 0 },
        },
      },
      'hair_studio'
    );

    expect(plantillaEnCero.largo?.medio?.suma).toBe(0);
    expect(plantillaEnCero.largo?.largo?.suma).toBe(0);
    expect(plantillaEnCero.largo?.extra_largo?.suma).toBe(0);

    const vacioExplicito = normalizarAjustesVelvetStudio({}, 'hair_studio');
    expect(vacioExplicito).toEqual({});
  });

  it('mantiene cálculo calibrado de Balayage en hair_studio ($230.000 en cabello medio, 90 g)', () => {
    const resultado = cotizarServicioPorVertical({
      vertical: 'hair_studio',
      servicio: {
        nombre: 'Balayage / Diseño de Rubios',
        categoria: 'decoloracion',
        usaFormulaColor: true,
        perfilExtendido: { slugSemilla: 'balayage', costTrackingMode: 'sin_bascula_mezcla' },
      },
      precioBaseCop: 210_000,
      ajustesPlantilla: null,
      variablesSeleccionadas: {
        largo: { valor: 'medio', origen: 'manual' },
        densidad: { valor: 'media', origen: 'manual' },
        estado: { valor: 'sana', origen: 'manual' },
        canas: { valor: '0_25', origen: 'manual' },
      },
    });

    expect(resultado.usaSinBascula).toBe(true);
    expect(resultado.precio.precioCalculado).toBe(230_000);
    expect(resultado.costo.gramosTinte).toBe(90);
    expect(resultado.costo.costoTotal).toBeGreaterThan(0);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 5. MADUREZ DE DATOS SIN SESGO QUÍMICO EN VERTICALES NO CAPILARES
// ══════════════════════════════════════════════════════════════════════════

describe('Ola B · Bloque 4.3: Madurez de Datos sin sesgo químico por vertical', () => {
  const ahora = new Date('2026-11-28T12:00:00Z');

  it.each(VERTICALES_NO_CAPILARES)(
    'no penaliza por ausencia de 4 botes químicos ni recomienda ±5 g / decolorante en %s',
    (vertical) => {
      const resultado = calcularMadurezDatosNegocio({
        ahora,
        vertical,
        tieneReglaComisionActiva: true,
        citasCompletadasRecientes: 6,
        servicios: [
          {
            id: 's-1',
            activo: true,
            duracionMinutos: 60,
            tienePlantillaPrecio: true,
            precioBaseCop: 45_000,
            usaQuimicaOSinBascula: false,
          },
          {
            id: 's-2',
            activo: true,
            duracionMinutos: 45,
            tienePlantillaPrecio: true,
            precioBaseCop: 35_000,
            usaQuimicaOSinBascula: false,
          },
        ],
        productos: [], // Cero botes de tinte/decolorante/peróxido
        cotizacionesCobradas: Array.from({ length: 5 }, (_, idx) => ({
          id: `cot-${idx}`,
          cobradoAt: '2026-11-25T15:00:00Z',
          precioCobradoCop: 45_000,
          costoProductoCop: 3_000,
          comisionCop: 16_800,
          registroConsumoEnSilla: false, // No usa ±5 g
        })),
        clientes: Array.from({ length: 5 }, (_, idx) => ({
          id: `cli-${idx}`,
          tieneContacto: true,
          tieneFichaONotasTecnicas: true,
          ultimaVisitaAt: '2026-11-25T15:00:00Z',
        })),
      });

      expect(resultado.puntajeGlobal).toBeGreaterThanOrEqual(80);
      expect(resultado.nivel).toBe('avanzado');

      for (const dim of resultado.dimensiones) {
        expect(dim.accionSugerida.descripcion).not.toMatch(
          /decolorante|peróxido|tinte|±5\s*g|gramera/i
        );
        expect(dim.accionSugerida.accionLabel).not.toContain('$/g');
      }
    }
  );
});

// ══════════════════════════════════════════════════════════════════════════
// 6. PLANTILLAS DE REACTIVACIÓN WHATSAPP POR VERTICAL × TRAMO (5 × 3 = 15)
// ══════════════════════════════════════════════════════════════════════════

describe('Ola B · Bloque 4.2: Plantillas de reactivación WhatsApp específicas por vertical', () => {
  const MATRIZ_REACTIVACION = VERTICALES.flatMap((vertical) =>
    TRAMOS_REACTIVACION.map((tramo) => ({
      vertical,
      diasInactiva: tramo === 60 ? 68 : tramo === 45 ? 49 : 33,
      tramo,
    }))
  );

  it.each(MATRIZ_REACTIVACION)(
    'genera mensaje coherente y enlace wa.me para $vertical en tramo $tramo+ días',
    ({ vertical, diasInactiva }) => {
      const { mensaje, whatsappUrl } = armarEnlaceReactivacionWhatsApp({
        clienta: { nombre: 'Camila Rojas', telefono: '300 444 5566' },
        salonNombre: 'Estudio Central',
        diasInactiva,
        vitrinaSlug: 'estudio-central',
        vertical,
        appUrl: 'https://veli.co',
      });

      expect(mensaje).toContain('Hola Camila');
      expect(mensaje).toContain('*Estudio Central*');
      expect(mensaje).toContain('https://veli.co/s/estudio-central');
      expect(whatsappUrl).toMatch(/^https:\/\/wa\.me\/573004445566\?text=/);

      if (vertical !== 'hair_studio') {
        expect(mensaje).not.toMatch(/cabello|capilar|mechas|decoloración/i);
      } else {
        expect(mensaje).toMatch(/cabello|capilar/i);
      }
    }
  );
});

// ══════════════════════════════════════════════════════════════════════════
// 7. PRIVACIDAD EN /c/[token], COPY NEUTRO Y CONSENTIMIENTO QUÍMICO CONDICIONAL
// ══════════════════════════════════════════════════════════════════════════

describe('Ola B · Bloque 4.4: Privacidad de /c/[token], copy neutro y consentimiento condicional', () => {
  it('elimina píldoras Longitud/Densidad/Fibra de /c/[token] y neutraliza pie legal', () => {
    const paginaPublica = readFileSync(path.join(ROOT, 'app/c/[token]/page.tsx'), 'utf8');
    expect(paginaPublica).not.toContain('extraerPildorasDiagnosticoPublico');
    expect(paginaPublica).not.toMatch(/Longitud:|Densidad:|Fibra:/);
    expect(TEXTO_LEGAL_COTIZACION_PUBLICA).not.toMatch(/cabello|capilar|clienta/i);

    const msgDefault = armarMensajeWhatsAppCotizacion({
      servicioNombre: 'Manicura Rusa',
      precio: 45_000,
      vigenciaHasta: '2026-12-15',
      tokenPublico: '550e8400-e29b-41d4-a716-446655440000',
      appUrl: 'https://veli.co',
    });
    expect(msgDefault).toContain('Hola cliente');
    expect(msgDefault).toContain('Tu estudio');
  });

  it.each([
    'Manicura rusa combinada',
    'Corte fade + barba',
    'Limpieza facial profunda',
    'Lifting de pestañas',
  ])('retorna pasos neutros sin lavacabezas ni hebra para "%s"', (servicio) => {
    const pasos = obtenerPasosIncluidosPublicos(servicio).join(' ');
    expect(pasos).not.toMatch(/lavacabezas|hebra|masa capilar|cutícula/i);
  });

  it.each(VERTICALES_NO_CAPILARES)(
    'requiereConsentimientoQuimicoCotizacion retorna false en todos los servicios populares de %s',
    (vertical) => {
      for (const proc of obtenerPackPopularPorVertical(vertical)) {
        expect(
          requiereConsentimientoQuimicoCotizacion({
            servicioNombre: proc.nombre,
            costTrackingMode: proc.cost_tracking_mode,
            verticalOrganizacion: vertical,
          })
        ).toBe(false);
      }
    }
  );

  it('POST /api/cotizaciones/[token]/aceptar NO crea consentimiento_quimico en manicura de nail_bar pero SÍ en balayage de hair_studio', async () => {
    const tokenValido = '550e8400-e29b-41d4-a716-446655440099';
    const insertConsentimientoSpy = vi.fn(async () => ({ error: null }));

    mockCheckRateLimit.mockResolvedValue({ ok: true, remaining: 9, reset: Date.now() + 60_000 });

    // Caso A: Manicura en nail_bar -> NO inserta consentimiento_quimico
    mockFromAdmin.mockImplementation((tabla: string) => {
      if (tabla === 'cotizaciones') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: 'cot-nail-1',
                  user_id: 'u-1',
                  organization_id: 'org-nail',
                  clienta_id: 'cli-1',
                  servicio_id: 'srv-nail-1',
                  servicio_nombre: 'Manicura Rusa',
                  formula: { insumosFijos: 0 },
                  estado: 'enviada',
                  vigencia_hasta: '2099-12-31',
                  perfil_extendido: {},
                },
                error: null,
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: async () => ({ error: null }),
            }),
          }),
        };
      }
      if (tabla === 'servicios_salon') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  categoria: 'otro',
                  usa_formula_color: false,
                  perfil_extendido: { costTrackingMode: 'por_servicio_fijo' },
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (tabla === 'organizations') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { vertical: 'nail_bar' }, error: null }),
            }),
          }),
        };
      }
      if (tabla === 'consentimientos_clienta') {
        return { insert: insertConsentimientoSpy };
      }
      return {};
    });

    const resNail = await postAceptarCotizacion(
      new Request(`http://localhost/api/cotizaciones/${tokenValido}/aceptar`, { method: 'POST' }),
      { params: Promise.resolve({ token: tokenValido }) }
    );
    expect(resNail.status).toBe(200);
    expect(insertConsentimientoSpy).not.toHaveBeenCalled();

    // Caso B: Balayage en hair_studio -> SÍ inserta consentimiento_quimico
    mockFromAdmin.mockImplementation((tabla: string) => {
      if (tabla === 'cotizaciones') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: 'cot-hair-1',
                  user_id: 'u-1',
                  organization_id: 'org-hair',
                  clienta_id: 'cli-1',
                  servicio_id: 'srv-hair-1',
                  servicio_nombre: 'Balayage Completo',
                  formula: { gramosTinte: 90 },
                  estado: 'enviada',
                  vigencia_hasta: '2099-12-31',
                  perfil_extendido: {},
                },
                error: null,
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: async () => ({ error: null }),
            }),
          }),
        };
      }
      if (tabla === 'servicios_salon') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  categoria: 'decoloracion',
                  usa_formula_color: true,
                  perfil_extendido: { costTrackingMode: 'sin_bascula_mezcla' },
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (tabla === 'organizations') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { vertical: 'hair_studio' }, error: null }),
            }),
          }),
        };
      }
      if (tabla === 'consentimientos_clienta') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({ data: null, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          }),
          insert: insertConsentimientoSpy,
        };
      }
      if (tabla === 'clientas') {
        return {
          select: () => ({
            eq: () => ({
              or: () => ({
                maybeSingle: async () => ({
                  data: { nombre: 'Laura Martínez', user_id: 'u-1', organization_id: 'org-hair' },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {};
    });

    const resHair = await postAceptarCotizacion(
      new Request(`http://localhost/api/cotizaciones/${tokenValido}/aceptar`, { method: 'POST' }),
      { params: Promise.resolve({ token: tokenValido }) }
    );
    expect(resHair.status).toBe(200);
    expect(insertConsentimientoSpy).toHaveBeenCalledTimes(1);
  });

  it.each(VERTICALES)(
    'respeta override de entorno NEXT_PUBLIC_VELLI_FLAGS sobre el default en %s cuando la organización no fuerza el pack',
    (vertical) => {
      vi.stubEnv('NEXT_PUBLIC_VELLI_FLAGS', 'hair_clinical_pack=on');
      expect(resolverPacksOrganizacion({ vertical, featureFlags: {} }).hairClinical.packActivo).toBe(
        true
      );

      vi.stubEnv('NEXT_PUBLIC_VELLI_FLAGS', 'hair_clinical_pack=off');
      expect(resolverPacksOrganizacion({ vertical, featureFlags: {} }).hairClinical.packActivo).toBe(
        false
      );
    }
  );

  it.each([
    {
      archivo: 'app/page.tsx',
      debeContener: ['useVerticalPacks', 'esModoSinBasculaServicio', 'Insumos del servicio'],
      noDebeContener: ["'2B'", 'SERVICIOS_SEMILLA_DEFECTO', 'precioCompra === 27_900'],
    },
    {
      archivo: 'components/cotizador/ListaPorCobrar.tsx',
      debeContener: ['esModoSinBasculaServicio', "'Insumos'"],
      noDebeContener: [],
    },
    {
      archivo: 'app/clientas/page.tsx',
      debeContener: ['useVerticalPacks', 'hairClinical.packActivo'],
      noDebeContener: [],
    },
    {
      archivo: 'app/clientas/nueva/page.tsx',
      debeContener: ['useVerticalPacks', 'Sensibilidades, alergias y notas del servicio'],
      noDebeContener: [],
    },
    {
      archivo: 'app/clientas/[id]/page.tsx',
      debeContener: ['useVerticalPacks', 'Sensibilidades, alergias y notas del servicio'],
      noDebeContener: [],
    },
    {
      archivo: 'app/configuracion/page.tsx',
      debeContener: ['cambiarVerticalEstudio', 'Especialidad principal del estudio'],
      noDebeContener: [],
    },
    {
      archivo: 'app/onboarding/page.tsx',
      debeContener: ['GUIA_MEDICION_POR_VERTICAL', 'persistirOrganizacionVerificada'],
      noDebeContener: ['$320/g'],
    },
  ])(
    'verifica cableado real de aislamiento por vertical en $archivo',
    ({ archivo, debeContener, noDebeContener }) => {
      const src = readFileSync(path.join(ROOT, archivo), 'utf8');
      for (const token of debeContener) {
        expect(src).toContain(token);
      }
      for (const prohibido of noDebeContener) {
        expect(src).not.toContain(prohibido);
      }
    }
  );
});
