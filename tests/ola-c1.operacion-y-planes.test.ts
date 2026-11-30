import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  actualizarEstilista,
  actualizarProductoSalon,
  ejecutarCierreOperativoCobro,
  esDuracionServicioValida,
  limpiarVinculoCotizacionCitaLocal,
  normalizarDuracionServicioMinutos,
  obtenerAppointmentIdDeCotizacion,
  resolverInstantaneaCobroCotizacion,
  vincularCotizacionACitaLocal,
  type Cotizacion,
  type PlantillaPrecio,
  type ServicioSalon,
} from '@/lib/cotizador/db';
import {
  calcularSlotsDisponiblesBogota,
  construirPatronTelefonoSql,
  sincronizarHoraConSlotsDisponibles,
} from '@/lib/agenda/disponibilidad';
import {
  actualizarEstadoAppointment,
  reprogramarAppointmentPanel,
} from '@/lib/agenda/cliente';
import {
  armarMensajeWhatsAppPedido,
  formatearCategoriaVitrinaPorVertical,
  obtenerPlaceholderBusquedaVitrina,
  obtenerPlaceholderNotasReservaVitrina,
} from '@/lib/vitrina/motor';
import { mapearCategoriaCatalogoADb } from '@/components/catalogos/SelectorCatalogoColombia';
import { CATALOGO_MAESTRO_COLOMBIA } from '@/lib/catalogos/catalogoMaestroColombia';
import { validarTerminosRestringidosColombia } from '@/lib/catalogos/referenciasMercadoColombia';
import { VERTICALES } from '@/lib/flags/verticales';
import {
  PLANES,
  PLAN_IDS_COMERCIALES,
  obtenerPlanPorCodigo,
  resolverPlanId,
  tieneMarcaBlancaPlan,
} from '@/lib/subscription/plans';
import { featuresEfectivas } from '@/lib/subscription/estado';

const UUID_COT = '11111111-1111-4111-8111-111111111111';
const UUID_CITA = '22222222-2222-4222-8222-222222222222';
const UUID_CLIENTA = '33333333-3333-4333-8333-333333333333';
const UUID_ESP_1 = '44444444-4444-4444-8444-444444444444';
const UUID_ESP_2 = '55555555-5555-4555-8555-555555555555';
const UUID_SRV = '66666666-6666-4666-8666-666666666666';
const UUID_ORG = '77777777-7777-4777-8777-777777777777';

function leerArchivoRepo(relPath: string): string {
  return readFileSync(path.resolve(__dirname, '..', relPath), 'utf8');
}

describe('Ola C1 · Bloque 1: Puente Agenda → Silla → Cobro y preservación de costos (A1 + A10)', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });
  });

  it('recupera appointmentId desde perfilExtendido, formula o puente local y lo limpia al cerrar', () => {
    expect(
      obtenerAppointmentIdDeCotizacion({
        id: UUID_COT,
        formula: undefined,
        perfilExtendido: { appointmentId: UUID_CITA },
      })
    ).toBe(UUID_CITA);

    expect(
      obtenerAppointmentIdDeCotizacion({
        id: UUID_COT,
        formula: { appointmentId: UUID_CITA },
        perfilExtendido: {},
      })
    ).toBe(UUID_CITA);

    vincularCotizacionACitaLocal(UUID_COT, UUID_CITA);
    expect(
      obtenerAppointmentIdDeCotizacion({
        id: UUID_COT,
        formula: undefined,
        perfilExtendido: {},
      })
    ).toBe(UUID_CITA);

    limpiarVinculoCotizacionCitaLocal(UUID_COT);
    expect(
      obtenerAppointmentIdDeCotizacion({
        id: UUID_COT,
        formula: undefined,
        perfilExtendido: {},
      })
    ).toBeNull();
  });

  it('preserva intactos costoProductoEstimado y comisionEstimada cuando monto y especialista no cambian (A10)', () => {
    const cotBase: Pick<
      Cotizacion,
      | 'id'
      | 'servicioId'
      | 'servicioNombre'
      | 'precioCotizado'
      | 'estilistaId'
      | 'variables'
      | 'formula'
      | 'perfilExtendido'
      | 'costoProductoEstimado'
      | 'costoDetalle'
      | 'comisionEstimada'
      | 'comisionDetalle'
    > = {
      id: UUID_COT,
      servicioId: UUID_SRV,
      servicioNombre: 'Balayage Personalizado',
      precioCotizado: 280_000,
      estilistaId: UUID_ESP_1,
      variables: { largo: { valor: 'largo', origen: 'manual' } },
      formula: { gramosTinte: 85 },
      perfilExtendido: { costTrackingMode: 'sin_bascula_mezcla' },
      costoProductoEstimado: 42_500,
      costoDetalle: {
        fuente: 'precisa',
        gramosBase: 85,
        factores: { largo: 1, densidad: 1, canas: 1, total: 1 },
        gramosTinte: 85,
        proporcionOxidante: 1.5,
        mlOxidante: 127.5,
        mlOxidanteRedondeado: 127.5,
        costoTinte: 29_750,
        costoOxidante: 5_750,
        insumosFijos: 7_000,
        items: [],
      },
      comisionEstimada: 95_000,
      comisionDetalle: {
        alcance: 'salon',
        tipo: 'porcentaje',
        base: 'precio_menos_producto',
        valor: 40,
        montoBaseCop: 237_500,
        comisionCop: 95_000,
      },
    };

    const instantanea = resolverInstantaneaCobroCotizacion({
      cotizacion: cotBase,
      precioCobrado: 280_000,
      estilistaFinalId: UUID_ESP_1,
      productos: [
        {
          id: 'prod-otro',
          userId: UUID_ORG,
          nombre: 'Producto irrelevante caro',
          marca: 'Test',
          tipo: 'tinte',
          unidad: 'g',
          presentacionCantidad: 60,
          precioCompra: 99_000,
          precioActualizadoAt: '2026-01-01T00:00:00Z',
          activo: true,
          perfilExtendido: {},
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ],
      reglasComision: [],
      vertical: 'hair_studio',
    });

    expect(instantanea.costoProductoEstimado).toBe(42_500);
    expect(instantanea.costoDetalle.gramosTinte).toBe(85);
    expect(instantanea.comisionEstimada).toBe(95_000);
  });

  it('recalcula comisión con 40% saludable por defecto si cambia el monto cobrado sin sobrescribir el costo cotizado', () => {
    const instantanea = resolverInstantaneaCobroCotizacion({
      cotizacion: {
        id: UUID_COT,
        servicioId: UUID_SRV,
        servicioNombre: 'Manicura Rubber',
        precioCotizado: 60_000,
        estilistaId: UUID_ESP_1,
        variables: {},
        formula: undefined,
        perfilExtendido: { costTrackingMode: 'por_servicio_fijo' },
        costoProductoEstimado: 8_000,
        costoDetalle: {
          fuente: 'sin_color',
          gramosBase: 0,
          factores: { largo: 1, densidad: 1, canas: 1, total: 1 },
          gramosTinte: 0,
          proporcionOxidante: 0,
          mlOxidante: 0,
          mlOxidanteRedondeado: 0,
          costoTinte: 0,
          costoOxidante: 0,
          insumosFijos: 8_000,
          items: [],
        },
        comisionEstimada: 20_800,
        comisionDetalle: {
          alcance: 'salon',
          tipo: 'porcentaje',
          base: 'precio_menos_producto',
          valor: 40,
          montoBaseCop: 52_000,
          comisionCop: 20_800,
        },
      },
      precioCobrado: 70_000,
      estilistaFinalId: UUID_ESP_2,
      reglasComision: [],
      vertical: 'nail_bar',
    });

    // Costo intacto ($8.000); nueva base = 70.000 - 8.000 = 62.000 -> 40% exacto = 24.800 COP
    expect(instantanea.costoProductoEstimado).toBe(8_000);
    expect(instantanea.comisionEstimada).toBe(24_800);
    expect(instantanea.usaSinBascula).toBe(false);
  });

  it('respeta costTrackingMode por_servicio_fijo en verticales sin química cuando la cotización no traía costo previo', () => {
    const servicioUnas: ServicioSalon = {
      id: UUID_SRV,
      userId: UUID_ORG,
      nombre: 'Sistema Polygel Esculpido',
      categoria: 'tratamiento',
      usaFormulaColor: false,
      duracionMinutos: 90,
      activo: true,
      orden: 0,
      perfilExtendido: { costTrackingMode: 'por_servicio_fijo' },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const plantillaUnas: PlantillaPrecio = {
      id: 'plant-unas',
      userId: UUID_ORG,
      servicioId: UUID_SRV,
      version: 1,
      vigenteDesde: '2026-01-01T00:00:00Z',
      precioBase: 110_000,
      ajustes: {},
      consumo: {
        usaFormulaColor: false,
        gramosTinteBase: 0,
        proporcionOxidante: 0,
        insumosFijos: 12_000,
      },
      redondeo: 1000,
      vigenciaDias: 15,
      perfilExtendido: {},
      createdAt: '2026-01-01T00:00:00Z',
    };

    const instantanea = resolverInstantaneaCobroCotizacion({
      cotizacion: {
        id: UUID_COT,
        servicioId: UUID_SRV,
        servicioNombre: servicioUnas.nombre,
        precioCotizado: 110_000,
        estilistaId: UUID_ESP_1,
        variables: {},
        formula: undefined,
        perfilExtendido: servicioUnas.perfilExtendido,
        costoProductoEstimado: undefined,
        costoDetalle: undefined,
        comisionEstimada: undefined,
        comisionDetalle: undefined,
      },
      precioCobrado: 110_000,
      estilistaFinalId: UUID_ESP_1,
      servicio: servicioUnas,
      plantilla: plantillaUnas,
      reglasComision: [],
      vertical: 'nail_bar',
    });

    expect(instantanea.usaSinBascula).toBe(false);
    expect(instantanea.costoProductoEstimado).toBe(12_000);
    expect(instantanea.costoDetalle.gramosTinte).toBe(0);
    // (110.000 - 12.000) * 40% = 39.200 COP
    expect(instantanea.comisionEstimada).toBe(39_200);
  });

  it('ejecutarCierreOperativoCobro completa la cita vinculada en appointments sin duplicar visitas del trigger', async () => {
    const updatesAppointments: Array<Record<string, unknown>> = [];
    let clientasUpdated = false;

    const fakeClient = {
      from(tabla: string) {
        if (tabla === 'cotizaciones') {
          return {
            update: (payload: Record<string, unknown>) => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: UUID_COT,
                      user_id: UUID_ORG,
                      clienta_id: UUID_CLIENTA,
                      servicio_id: UUID_SRV,
                      plantilla_id: null,
                      plantilla_version: 1,
                      estilista_id: UUID_ESP_1,
                      estilista_nombre: 'Camila',
                      servicio_nombre: 'Corte y Barba',
                      clienta_nombre: 'Andrés',
                      clienta_telefono: '3001234567',
                      estado: payload.estado,
                      moneda: 'COP',
                      precio_base: 50_000,
                      ajustes_aplicados: [],
                      descuento: 0,
                      precio_cotizado: 50_000,
                      precio_cobrado: payload.precio_cobrado,
                      variables: {},
                      costo_producto_estimado: payload.costo_producto_estimado,
                      costo_detalle: payload.costo_detalle,
                      comision_estimada: payload.comision_estimada,
                      comision_detalle: payload.comision_detalle,
                      token_publico: '88888888-8888-4888-8888-888888888888',
                      valida_hasta: '2026-12-31',
                      notas_internas: null,
                      mensaje_cliente: null,
                      enviada_at: null,
                      cobrada_at: '2026-11-28T15:00:00Z',
                      created_at: '2026-11-28T14:00:00Z',
                      updated_at: '2026-11-28T15:00:00Z',
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (tabla === 'appointments') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: UUID_CITA, status: 'in_chair', clienta_id: UUID_CLIENTA },
                  error: null,
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              updatesAppointments.push(payload);
              return {
                eq: async () => ({ error: null }),
              };
            },
          };
        }
        if (tabla === 'clientas') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: UUID_CLIENTA, total_visitas: 3 },
                  error: null,
                }),
              }),
            }),
            update: () => {
              clientasUpdated = true;
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        throw new Error(`Tabla inesperada: ${tabla}`);
      },
    } as unknown as SupabaseClient;

    vincularCotizacionACitaLocal(UUID_COT, UUID_CITA);
    const res = await ejecutarCierreOperativoCobro(
      {
        id: UUID_COT,
        clientaId: UUID_CLIENTA,
        formula: undefined,
        perfilExtendido: { appointmentId: UUID_CITA },
      },
      {
        precioCobrado: 50_000,
        estilistaId: UUID_ESP_1,
        estilistaNombre: 'Camila',
        costoProductoEstimado: 4_000,
        comisionEstimada: 18_000,
      },
      fakeClient
    );

    expect(res.cotizacion.estado).toBe('cobrada');
    expect(res.appointmentCompleted).toBe(true);
    expect(updatesAppointments).toHaveLength(1);
    expect(updatesAppointments[0]).toMatchObject({ status: 'completed' });
    // El trigger `appointments_registrar_evento` ya suma la visita cuando la cita pasa a `completed` con `clienta_id`
    expect(clientasUpdated).toBe(false);
    expect(res.clientaVisitaActualizada).toBe(true);
  });

  it('ejecutarCierreOperativoCobro actualiza ultima_visita y total_visitas en atención directa sin cita previa', async () => {
    const updatesClientas: Array<Record<string, unknown>> = [];

    const fakeClient = {
      from(tabla: string) {
        if (tabla === 'cotizaciones') {
          return {
            update: (payload: Record<string, unknown>) => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: UUID_COT,
                      user_id: UUID_ORG,
                      clienta_id: UUID_CLIENTA,
                      servicio_id: UUID_SRV,
                      plantilla_id: null,
                      plantilla_version: 1,
                      estilista_id: UUID_ESP_1,
                      estilista_nombre: 'Camila',
                      servicio_nombre: 'Limpieza Facial',
                      clienta_nombre: 'Laura',
                      clienta_telefono: '3009876543',
                      estado: payload.estado,
                      moneda: 'COP',
                      precio_base: 95_000,
                      ajustes_aplicados: [],
                      descuento: 0,
                      precio_cotizado: 95_000,
                      precio_cobrado: payload.precio_cobrado,
                      variables: {},
                      costo_producto_estimado: 10_000,
                      costo_detalle: null,
                      comision_estimada: 34_000,
                      comision_detalle: null,
                      token_publico: '88888888-8888-4888-8888-888888888888',
                      valida_hasta: '2026-12-31',
                      notas_internas: null,
                      mensaje_cliente: null,
                      enviada_at: null,
                      cobrada_at: '2026-11-28T16:00:00Z',
                      created_at: '2026-11-28T15:30:00Z',
                      updated_at: '2026-11-28T16:00:00Z',
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (tabla === 'clientas') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: UUID_CLIENTA, total_visitas: 4 },
                  error: null,
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              updatesClientas.push(payload);
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        throw new Error(`Tabla inesperada: ${tabla}`);
      },
    } as unknown as SupabaseClient;

    const res = await ejecutarCierreOperativoCobro(
      {
        id: UUID_COT,
        clientaId: UUID_CLIENTA,
        formula: undefined,
        perfilExtendido: {},
      },
      {
        precioCobrado: 95_000,
        estilistaId: UUID_ESP_1,
      },
      fakeClient
    );

    expect(res.appointmentCompleted).toBe(false);
    expect(res.clientaVisitaActualizada).toBe(true);
    expect(updatesClientas).toHaveLength(1);
    expect(updatesClientas[0].total_visitas).toBe(5);
    expect(typeof updatesClientas[0].ultima_visita).toBe('string');
  });
});

describe('Ola C1 · Bloque 2: CRUD real en /configuracion/precios y duraciones válidas (A11)', () => {
  it('valida duraciones en múltiplos exactos de 15 minutos entre 15 y 720', () => {
    expect(esDuracionServicioValida(15)).toBe(true);
    expect(esDuracionServicioValida(45)).toBe(true);
    expect(esDuracionServicioValida(90)).toBe(true);
    expect(esDuracionServicioValida(720)).toBe(true);

    expect(esDuracionServicioValida(0)).toBe(false);
    expect(esDuracionServicioValida(20)).toBe(false);
    expect(esDuracionServicioValida(50)).toBe(false);
    expect(esDuracionServicioValida(750)).toBe(false);
    expect(esDuracionServicioValida(null)).toBe(false);

    expect(normalizarDuracionServicioMinutos(50)).toBe(45);
    expect(normalizarDuracionServicioMinutos(58)).toBe(60);
    expect(normalizarDuracionServicioMinutos(-10, 60)).toBe(60);
  });

  it('actualizarProductoSalon y actualizarEstilista persisten edición y archivado/desactivación', async () => {
    let prodPatchCapturado: Record<string, unknown> | null = null;
    let estPatchCapturado: Record<string, unknown> | null = null;

    const fakeClient = {
      from(tabla: string) {
        if (tabla === 'productos_salon') {
          return {
            update: (payload: Record<string, unknown>) => {
              prodPatchCapturado = payload;
              return {
                eq: () => ({
                  select: () => ({
                    single: async () => ({
                      data: {
                        id: 'prod-1',
                        user_id: UUID_ORG,
                        nombre: payload.nombre ?? 'Base Rubber',
                        marca: payload.marca ?? 'Organic',
                        tipo: 'otro',
                        unidad: payload.unidad ?? 'ml',
                        presentacion_cantidad: payload.presentacion_cantidad ?? 15,
                        precio_compra: payload.precio_compra ?? 36_000,
                        precio_actualizado_at: '2026-11-28T15:00:00Z',
                        activo: payload.activo ?? false,
                        perfil_extendido: {},
                        created_at: '2026-01-01T00:00:00Z',
                        updated_at: '2026-11-28T15:00:00Z',
                      },
                      error: null,
                    }),
                  }),
                }),
              };
            },
          };
        }
        if (tabla === 'estilistas') {
          return {
            update: (payload: Record<string, unknown>) => {
              estPatchCapturado = payload;
              return {
                eq: () => ({
                  select: () => ({
                    single: async () => ({
                      data: {
                        id: UUID_ESP_1,
                        user_id: UUID_ORG,
                        nombre: payload.nombre ?? 'Valentina Ríos',
                        activo: payload.activo ?? false,
                        perfil_extendido: {},
                        created_at: '2026-01-01T00:00:00Z',
                        updated_at: '2026-11-28T15:00:00Z',
                      },
                      error: null,
                    }),
                  }),
                }),
              };
            },
          };
        }
        throw new Error(`Tabla inesperada: ${tabla}`);
      },
    } as unknown as SupabaseClient;

    const prodActualizado = await actualizarProductoSalon(
      'prod-1',
      {
        nombre: 'Base Rubber Profesional',
        marca: 'Organic Nails',
        unidad: 'ml',
        presentacionCantidad: 15,
        precioCompra: 39_000,
        activo: false,
      },
      fakeClient
    );

    expect(prodPatchCapturado).toMatchObject({
      nombre: 'Base Rubber Profesional',
      marca: 'Organic Nails',
      unidad: 'ml',
      presentacion_cantidad: 15,
      precio_compra: 39_000,
      activo: false,
    });
    expect(prodActualizado.activo).toBe(false);

    const estActualizado = await actualizarEstilista(
      UUID_ESP_1,
      { nombre: 'Valentina Ríos', activo: false },
      fakeClient
    );

    expect(estPatchCapturado).toMatchObject({
      nombre: 'Valentina Ríos',
      activo: false,
    });
    expect(estActualizado.nombre).toBe('Valentina Ríos');
    expect(estActualizado.activo).toBe(false);
  });

  it('mantiene bloqueo preventivo INVIMA/MinSalud para términos restringidos al editar insumos/servicios', () => {
    expect(validarTerminosRestringidosColombia('Keratina con formol puro').permitido).toBe(false);
    expect(validarTerminosRestringidosColombia('Monómero MMA puro para acrílico').permitido).toBe(
      false
    );
    expect(validarTerminosRestringidosColombia('Aplicación de biopolímeros').permitido).toBe(false);
    expect(validarTerminosRestringidosColombia('Alisado orgánico sin formol').permitido).toBe(true);
    expect(validarTerminosRestringidosColombia('Hidratación facial enzimática').permitido).toBe(
      true
    );
  });

  it('elimina los overrides forzados ($120.000, 90g y piso de insumos semilla) en precios y silla', () => {
    const preciosSrc = leerArchivoRepo('app/configuracion/precios/page.tsx');
    const sillaSrc = leerArchivoRepo('app/page.tsx');

    expect(preciosSrc).toContain('actualizarProductoSalon');
    expect(preciosSrc).toContain('actualizarEstilista');
    expect(preciosSrc).toContain('actualizarServicioSalon');
    expect(preciosSrc).toContain('esDuracionServicioValida');

    expect(preciosSrc).not.toContain('actual.precioBase < 120000');
    expect(preciosSrc).not.toContain('Math.max(semilla.insumosFijosCop');
    expect(sillaSrc).not.toContain('plantilla.precioBase < 120_000');
    expect(sillaSrc).not.toContain('Math.max(semilla.insumosFijosCop');
  });
});

describe('Ola C1 · Bloque 3: Agenda operativa sincronizada, no_show y reprogramación (M4 + M5)', () => {
  it('sincroniza la hora seleccionada cuando el estado por defecto (10:00) no está libre (M4)', () => {
    const slots = [
      {
        label: '11:30',
        startsAt: '2026-12-02T16:30:00.000Z',
        endsAt: '2026-12-02T17:30:00.000Z',
      },
      {
        label: '12:00',
        startsAt: '2026-12-02T17:00:00.000Z',
        endsAt: '2026-12-02T18:00:00.000Z',
      },
    ];

    expect(sincronizarHoraConSlotsDisponibles('10:00', slots)).toBe('11:30');
    expect(sincronizarHoraConSlotsDisponibles('12:00', slots)).toBe('12:00');
  });

  it('calcularSlotsDisponiblesBogota excluye la propia cita al reprogramar en el mismo día (M5)', () => {
    const ocupadas = [
      {
        id: UUID_CITA,
        specialistId: UUID_ESP_1,
        startsAt: '2026-12-02T14:00:00.000Z', // 09:00 Bogotá
        endsAt: '2026-12-02T15:00:00.000Z', // 10:00 Bogotá
        status: 'confirmed' as const,
      },
      {
        id: 'otra-cita',
        specialistId: UUID_ESP_1,
        startsAt: '2026-12-02T15:00:00.000Z', // 10:00 Bogotá
        endsAt: '2026-12-02T16:00:00.000Z', // 11:00 Bogotá
        status: 'confirmed' as const,
      },
    ];

    const sinExcluir = calcularSlotsDisponiblesBogota({
      fechaYmd: '2026-12-02',
      specialistId: UUID_ESP_1,
      durationMinutes: 60,
      busyIntervals: ocupadas,
      now: new Date('2026-12-01T12:00:00.000Z'),
    });
    expect(sinExcluir.some((s) => s.label === '09:00')).toBe(false);

    const excluyendoPropia = calcularSlotsDisponiblesBogota({
      fechaYmd: '2026-12-02',
      specialistId: UUID_ESP_1,
      durationMinutes: 60,
      busyIntervals: ocupadas,
      excludeAppointmentId: UUID_CITA,
      now: new Date('2026-12-01T12:00:00.000Z'),
    });
    expect(excluyendoPropia.some((s) => s.label === '09:00')).toBe(true);
    expect(excluyendoPropia.some((s) => s.label === '10:00')).toBe(false);
  });

  it('permite marcar no_show y reprogramar fecha/hora/especialista validando ventana temporal (M5)', async () => {
    const patchesRecibidos: Array<Record<string, unknown>> = [];

    const fakeClient = {
      from(tabla: string) {
        expect(tabla).toBe('appointments');
        return {
          update: (payload: Record<string, unknown>) => {
            patchesRecibidos.push(payload);
            return {
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: UUID_CITA,
                      organization_id: UUID_ORG,
                      clienta_id: UUID_CLIENTA,
                      specialist_id: payload.specialist_id ?? UUID_ESP_1,
                      service_id: UUID_SRV,
                      customer_name: 'Mateo Gómez',
                      customer_phone: '3001112233',
                      starts_at: payload.starts_at ?? '2026-12-02T15:00:00.000Z',
                      ends_at: payload.ends_at ?? '2026-12-02T16:00:00.000Z',
                      status: payload.status ?? 'confirmed',
                      source: 'panel',
                      notes: payload.notes ?? null,
                      created_at: '2026-11-28T14:00:00.000Z',
                      estilistas: { nombre: 'Santiago' },
                      servicios_salon: { nombre: 'Corte Fade' },
                    },
                    error: null,
                  }),
                }),
              }),
            };
          },
        };
      },
    } as unknown as SupabaseClient;

    const marcadaNoShow = await actualizarEstadoAppointment(UUID_CITA, 'no_show', fakeClient);
    expect(marcadaNoShow.status).toBe('no_show');

    const reprogramada = await reprogramarAppointmentPanel(
      UUID_CITA,
      {
        specialistId: UUID_ESP_2,
        startsAtIso: '2026-12-03T19:00:00.000Z',
        endsAtIso: '2026-12-03T20:00:00.000Z',
        status: 'confirmed',
        notes: 'Reprogramada a solicitud del cliente',
      },
      fakeClient
    );

    expect(reprogramada.specialistId).toBe(UUID_ESP_2);
    expect(reprogramada.status).toBe('confirmed');
    expect(patchesRecibidos[1]).toMatchObject({
      specialist_id: UUID_ESP_2,
      starts_at: '2026-12-03T19:00:00.000Z',
      ends_at: '2026-12-03T20:00:00.000Z',
      status: 'confirmed',
    });

    await expect(
      reprogramarAppointmentPanel(
        UUID_CITA,
        {
          specialistId: UUID_ESP_2,
          startsAtIso: '2026-12-03T20:00:00.000Z',
          endsAtIso: '2026-12-03T19:00:00.000Z',
        },
        fakeClient
      )
    ).rejects.toThrow(/APPOINTMENT_WINDOW_INVALID/);
  });
});

describe('Ola C1 · Bloque 4: Vitrina sin precio fantasma, categorías por 5 verticales y SQL teléfono (A15 + M11 + B9)', () => {
  it('jamás inventa $120.000 de respaldo y formatea "Tarifa por consultar" cuando priceCop es 0 (A15)', () => {
    const servidorSrc = leerArchivoRepo('lib/vitrina/servidor.ts');
    const vitrinaUiSrc = leerArchivoRepo('components/vitrina/VitrinaPublicaClient.tsx');

    expect(servidorSrc).not.toContain('obtenerSemillaServicio');
    expect(servidorSrc).not.toContain('120000');
    expect(servidorSrc).not.toContain('120_000');
    expect(vitrinaUiSrc).toContain('Tarifa por consultar');
    expect(vitrinaUiSrc).toContain('srv.esPrecioDesde');

    const { mensaje } = armarMensajeWhatsAppPedido({
      salonName: 'Estudio Norte',
      salonWhatsapp: '3001234567',
      orderCode: 'VL-261128-ABCD',
      orderType: 'service_inquiry',
      customerName: 'Samira Ortiz',
      customerPhone: '3015556677',
      items: [
        {
          kind: 'service',
          itemId: UUID_SRV,
          name: 'Valoración Facial Personalizada',
          unitPriceCop: 0,
          quantity: 1,
          lineTotalCop: 0,
        },
      ],
      totalCop: 0,
    });

    expect(mensaje).toContain('Tarifa por consultar');
    expect(mensaje).not.toContain('120.000');
    expect(mensaje).not.toContain('120000');
  });

  it('mapea categorías coherentes en las 5 verticales sin mostrar "Diseño de Rubios" en barbería ni colapsar en "otro" (A15)', () => {
    // Platinado masculino en barber_studio -> Color y Camuflaje (jamás Diseño de Rubios)
    expect(
      formatearCategoriaVitrinaPorVertical(
        'decoloracion',
        'barber_studio',
        'Platinado / Color Global Masculino'
      )
    ).toBe('Color y camuflaje');
    expect(
      formatearCategoriaVitrinaPorVertical('color', 'barber_studio', 'Camuflaje de Canas en Barba')
    ).not.toBe('Diseño de Rubios');

    // En las 5 verticales, todos los procedimientos del Catálogo Maestro obtienen categoría real en vitrina
    for (const vertical of VERTICALES) {
      const procedimientos = CATALOGO_MAESTRO_COLOMBIA.filter((p) => p.vertical === vertical);
      expect(procedimientos.length).toBeGreaterThan(0);

      for (const proc of procedimientos) {
        const catDb = mapearCategoriaCatalogoADb(proc);
        const etiquetaPublica = formatearCategoriaVitrinaPorVertical(catDb, vertical, proc.nombre);
        expect(etiquetaPublica.toLowerCase()).not.toBe('otro');
        expect(etiquetaPublica.length).toBeGreaterThan(2);
      }
    }
  });

  it('incluye placeholders específicos para las 5 verticales (incluido beauty_lounge) sin copy capilar legado (B9)', () => {
    expect(obtenerPlaceholderBusquedaVitrina('beauty_lounge')).toContain('maquillaje');

    for (const vertical of VERTICALES) {
      const busqueda = obtenerPlaceholderBusquedaVitrina(vertical);
      const notas = obtenerPlaceholderNotasReservaVitrina(vertical);
      expect(busqueda.length).toBeGreaterThan(10);
      expect(notas.toLowerCase()).not.toContain('tinte previo');
    }
  });

  it('construye patrón SQL seguro por teléfono y elimina el tope .limit(200) al vincular citas públicas (M11)', () => {
    const patron = construirPatronTelefonoSql('+57 (300) 456-7890');
    expect(patron).toBe('%3%0%0%4%5%6%7%8%9%0%');
    expect(construirPatronTelefonoSql('123')).toBeNull();

    const routeSrc = leerArchivoRepo('app/api/public/appointments/route.ts');
    expect(routeSrc).toContain(".ilike('telefono', patronTelefonoSql)");
    expect(routeSrc).not.toContain('.limit(200)');
  });
});

describe('Ola C1 · Bloque 5: Planes definitivos multi-vertical $99k / $179k / $299k y retrocompatibilidad (A6)', () => {
  it('define los 3 planes comerciales Estudio ($99k), Salón ($179k · Más elegido) y Corporativo ($299k · marca blanca)', () => {
    expect(PLAN_IDS_COMERCIALES).toEqual(['basico', 'pro', 'pro_ia']);

    expect(PLANES.basico.nombre).toBe('Estudio');
    expect(PLANES.basico.codigoComercial).toBe('estudio');
    expect(PLANES.basico.precioCop).toBe(99_000);
    expect(PLANES.basico.features.maxEspecialistas).toBe(2);
    expect(PLANES.basico.features.cotizacionSinMarca).toBe(false);
    expect(Boolean(PLANES.basico.destacado)).toBe(false);

    expect(PLANES.pro.nombre).toBe('Salón');
    expect(PLANES.pro.codigoComercial).toBe('salon');
    expect(PLANES.pro.precioCop).toBe(179_000);
    expect(PLANES.pro.features.maxEspecialistas).toBe(6);
    expect(PLANES.pro.features.reportes).toBe(true);
    expect(PLANES.pro.features.rentabilidad).toBe(true);
    expect(PLANES.pro.destacado).toBe(true);

    expect(PLANES.pro_ia.nombre).toBe('Corporativo');
    expect(PLANES.pro_ia.codigoComercial).toBe('corporativo');
    expect(PLANES.pro_ia.precioCop).toBe(299_000);
    expect(PLANES.pro_ia.features.maxEspecialistas).toBeNull();
    expect(PLANES.pro_ia.features.cotizacionSinMarca).toBe(true);
  });

  it('no promete exportación Excel inexistente ni usa copy femenino o exclusivamente capilar', () => {
    for (const plan of Object.values(PLANES)) {
      expect('exportacionExcel' in plan.features).toBe(false);
      expect(plan.features.respaldoJson).toBe(true);

      const textoTotal = [plan.nombre, plan.tagline, ...plan.beneficios].join(' ');
      expect(textoTotal).not.toMatch(/clientas|estilistas|decolorante|porosidad|excel/i);
    }
  });

  it('resuelve de forma retrocompatible códigos canónicos DB, comerciales nuevos y alias históricos', () => {
    expect(resolverPlanId('estudio')).toBe('basico');
    expect(resolverPlanId('basico')).toBe('basico');

    expect(resolverPlanId('salon')).toBe('pro');
    expect(resolverPlanId('pro')).toBe('pro');
    expect(resolverPlanId('studio_bi')).toBe('pro');

    expect(resolverPlanId('corporativo')).toBe('pro_ia');
    expect(resolverPlanId('pro_ia')).toBe('pro_ia');
    expect(resolverPlanId('salon_pro')).toBe('pro_ia');
    expect(resolverPlanId('estudio_pro')).toBe('pro_ia');

    expect(resolverPlanId('inexistente')).toBeNull();

    expect(obtenerPlanPorCodigo('studio_bi')?.nombre).toBe('Salón');
    expect(tieneMarcaBlancaPlan('corporativo')).toBe(true);
    expect(tieneMarcaBlancaPlan('pro_ia')).toBe(true);
    expect(tieneMarcaBlancaPlan('salon')).toBe(false);

    const featPro = featuresEfectivas({
      estado: 'active',
      plan: 'pro',
      vence: '2026-12-31T00:00:00Z',
      diasRestantes: 20,
    });
    expect(featPro.rentabilidad).toBe(true);
    expect(featPro.reportes).toBe(true);
  });

  it('POST /api/pagos/checkout acepta alias comerciales/legados y persiste PlanId canónico en payments', async () => {
    const insertsPayments: Array<Record<string, unknown>> = [];

    vi.resetModules();
    vi.doMock('@/lib/api/auth', () => ({
      requireUser: async () => ({
        user: { id: UUID_ORG, email: 'admin@estudio.co' },
        response: null,
      }),
    }));
    vi.doMock('@/lib/api/rateLimit', () => ({
      checkoutLimiter: () => null,
      checkRateLimit: async () => ({ ok: true }),
    }));
    vi.doMock('@/lib/supabase/admin', () => ({
      createAdminClient: () => ({
        from: (tabla: string) => {
          expect(tabla).toBe('payments');
          return {
            insert: (payload: Record<string, unknown>) => {
              insertsPayments.push(payload);
              return {
                select: () => ({
                  single: async () => ({ data: { id: 'pay-1' }, error: null }),
                }),
              };
            },
            update: () => ({
              eq: async () => ({ error: null }),
            }),
          };
        },
      }),
    }));
    vi.doMock('@/lib/payments', () => ({
      getPaymentProvider: () => ({
        createCheckout: async () => ({
          url: 'https://checkout.bold.co/test-link',
          providerLinkId: 'lnk_123',
        }),
      }),
    }));

    const { POST } = await import('@/app/api/pagos/checkout/route');

    for (const caso of [
      { input: 'estudio', esperadoDb: 'basico', monto: 99_000 },
      { input: 'salon', esperadoDb: 'pro', monto: 179_000 },
      { input: 'studio_bi', esperadoDb: 'pro', monto: 179_000 },
      { input: 'corporativo', esperadoDb: 'pro_ia', monto: 299_000 },
      { input: 'salon_pro', esperadoDb: 'pro_ia', monto: 299_000 },
    ]) {
      const req = new Request('https://veli.co/api/pagos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: caso.input }),
      });
      const res = await POST(req);
      expect(res.status).toBe(200);
      const ultimoInsert = insertsPayments[insertsPayments.length - 1];
      expect(ultimoInsert.plan).toBe(caso.esperadoDb);
      expect(ultimoInsert.amount).toBe(caso.monto);
    }
  });
});
