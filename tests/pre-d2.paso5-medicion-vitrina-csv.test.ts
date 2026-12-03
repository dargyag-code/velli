import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  COPY_VITRINA_PUBLICA,
  construirUrlAgendarPedido,
  construirUrlAtencionPedido,
  descripcionPuentePedido,
  leerPrefillPedidoVitrina,
  notaCitaDesdePedido,
  pedidoTieneServicios,
  resolverPuentePedido,
  resumirPuenteVitrina,
  serviciosDelPedido,
  textoFechaCitaPedido,
  type EstadoPuentePedido,
} from '@/lib/vitrina/puente';
import { vincularAtencionDeCitaVitrina, vincularPedidoVitrina } from '@/lib/vitrina/cliente';
import type { PublicOrder } from '@/lib/vitrina/tipos';
import { resumirVentasTienda, type PedidoTiendaReporte } from '@/lib/reportes/tienda';
import {
  MAX_INSUMOS_MEDIDOS,
  aplicarConsumoMedidoACotizacion,
  calcularConsumoMedido,
  construirCostoDetalleMedido,
  construirSolicitudMedicion,
  costoLineaConsumo,
  costoUnitarioSnapshot,
  etiquetaUnidadInsumo,
  insumosMediblesDesdeProductos,
  normalizarCantidadConsumo,
  normalizarDuracionReal,
  resumirDuracionEstimadaVsReal,
  type InsumoMedible,
} from '@/lib/medicion/consumo';
import { listarInsumosOperativosSilla, registrarMedicionAtencion } from '@/lib/medicion/cliente';
import {
  CLAVE_GUIA_MEDICION_ATENCION_CERRADA,
  GUIA_MEDICION_POR_VERTICAL,
} from '@/lib/datos/culturaDatos';
import TarjetaDuracionReal from '@/components/reportes/TarjetaDuracionReal';
import {
  BOM_UTF8,
  celdaCsv,
  extraerValoresPorMapeo,
  generarArchivoCsv,
  mapearColumnasPorSinonimos,
  parsearCsv,
  parsearMinutosCsv,
  parsearMontoCopCsv,
  parsearNumeroCsv,
} from '@/lib/csv/motor';
import {
  CAMPOS_IMPORTACION_INSUMOS,
  CAMPOS_IMPORTACION_SERVICIOS,
  COLUMNAS_PLANTILLA_INSUMOS,
  COLUMNAS_PLANTILLA_SERVICIOS,
  MAX_FILAS_IMPORTACION_INSUMOS,
  MAX_FILAS_IMPORTACION_SERVICIOS,
  MAX_LARGO_VALOR_CATALOGO,
  ORIGEN_IMPORTACION_CSV,
  SINONIMOS_INSUMO,
  SINONIMOS_SERVICIO,
  analizarImportacionInsumos,
  analizarImportacionServicios,
  construirFilasInsumosImportados,
  generarPlantillaCsvInsumos,
  generarPlantillaCsvServicios,
  inferirCategoriaPorNombre,
  inferirTipoInsumoPorNombre,
  normalizarDuracionImportada,
  prepararServiciosImportados,
  recortarFilasCatalogo,
  resolverCategoriaImportada,
  resolverEspecialidadImportada,
  resolverTipoInsumoImportado,
  resolverUnidadImportada,
  separarPresentacionImportada,
  validarSolicitudImportacionCatalogo,
  type CampoImportacionServicio,
} from '@/lib/catalogo/importarCsv';
import {
  etiquetaTipoInsumo,
  tiposInsumoPorContexto,
  usaTiposQuimicaCapilar,
} from '@/lib/catalogo/tiposInsumo';
import {
  ImportadorInsumosCsv,
  ImportadorServiciosCsv,
} from '@/components/catalogo/ImportadorCatalogoCsv';
import { FACTORES_CONSUMO_DEFECTO } from '@/lib/cotizador/costo';
import { mapearColumnasAutomatico } from '@/lib/clientas/importarCsv';
import { rolesConPermiso } from '@/lib/organizations/rbac';
import type { ContextoEspecialidades } from '@/lib/especialidades';

// ── Sesión y límite de frecuencia simulados ─────────────────────────────────
// Los endpoints de importación se prueban sin cookies, sin red y sin Upstash.
const simulados = vi.hoisted(() => ({
  requireOrgAccess: vi.fn(),
  checkRateLimit: vi.fn(async () => ({ ok: true, remaining: 9, reset: 0 })),
}));
vi.mock('@/lib/api/auth', () => ({ requireOrgAccess: simulados.requireOrgAccess }));
vi.mock('@/lib/api/rateLimit', () => ({
  checkRateLimit: simulados.checkRateLimit,
  importarCatalogoLimiter: () => null,
}));

import { POST as importarServiciosCsv } from '@/app/api/catalogo/servicios/importar/route';
import { POST as importarInsumosCsv } from '@/app/api/catalogo/insumos/importar/route';

const RAIZ = process.cwd();

/** Fuente con saltos de línea LF: en Windows, Git deja el checkout en CRLF. */
function leer(rutaRelativa: string): string {
  return readFileSync(path.join(RAIZ, rutaRelativa), 'utf8').replace(/\r\n/g, '\n');
}

const ORG = '11111111-2222-4333-8444-555555555555';
const PEDIDO = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SERVICIO = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SERVICIO_CITA = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CITA = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const COTIZACION = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const ESPECIALISTA = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const CLIENTA = '12121212-1212-4121-8121-121212121212';
const INSUMO_A = '13131313-1313-4131-8131-131313131313';
const INSUMO_B = '14141414-1414-4141-8141-141414141414';

const PELUQUERIA: ContextoEspecialidades = { vertical: 'hair_studio', verticalesActivas: ['hair_studio'] };
const UNAS: ContextoEspecialidades = { vertical: 'nail_bar', verticalesActivas: ['nail_bar'] };
const BARBERIA: ContextoEspecialidades = {
  vertical: 'barber_studio',
  verticalesActivas: ['barber_studio'],
};

beforeEach(() => {
  simulados.requireOrgAccess.mockReset();
  simulados.checkRateLimit.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ══════════════════════════════════════════════════════════════════════════
// #16 · Puente de solicitudes de la vitrina
// ══════════════════════════════════════════════════════════════════════════

function pedido(parcial: Partial<PublicOrder> = {}): PublicOrder {
  return {
    id: PEDIDO,
    organizationId: ORG,
    orderCode: 'VLI-2412',
    customerName: 'Ana Gómez',
    customerPhone: '+57 300 123 4567',
    orderType: 'service_inquiry',
    items: [
      {
        kind: 'service',
        itemId: SERVICIO,
        name: 'Pedicura spa',
        quantity: 1,
        unitPriceCop: 45000,
        lineTotalCop: 45000,
      },
    ],
    totalCop: 45000,
    status: 'sent_to_whatsapp',
    createdAt: '2026-11-30T15:00:00.000Z',
    ...parcial,
  };
}

function rpcFalso(respuesta: { data?: unknown; error?: unknown } = {}) {
  const rpc = vi.fn(async () => ({ data: respuesta.data ?? null, error: respuesta.error ?? null }));
  return { cliente: { rpc } as unknown as SupabaseClient, rpc };
}

describe('Paso 5 · #16: estado de cada solicitud de la vitrina', () => {
  it('solo las solicitudes de servicio y los carritos con servicios entran al puente', () => {
    const carritoProductos = pedido({
      orderType: 'product_cart',
      items: [
        {
          kind: 'product',
          itemId: 'p1',
          name: 'Aceite de cutícula',
          quantity: 1,
          unitPriceCop: 15000,
          lineTotalCop: 15000,
        },
      ],
    });
    expect(pedidoTieneServicios(carritoProductos)).toBe(false);
    expect(resolverPuentePedido(carritoProductos)).toMatchObject({
      estado: 'sin_servicios',
      etiqueta: null,
      puedeAgendar: false,
      puedeAbrirAtencion: false,
    });

    const mixto = pedido({
      orderType: 'product_cart',
      items: [...carritoProductos.items, ...pedido().items],
    });
    expect(pedidoTieneServicios(mixto)).toBe(true);
    expect(serviciosDelPedido(mixto).map((i) => i.name)).toEqual(['Pedicura spa']);
    expect(resolverPuentePedido(pedido({ status: 'cancelled' })).estado).toBe('cancelado');
  });

  it('sin vínculos ofrece agendar o atender; con cita activa, la atención sale de la cita', () => {
    expect(resolverPuentePedido(pedido())).toEqual({
      estado: 'pendiente',
      etiqueta: 'Por agendar',
      tono: 'alerta',
      puedeAgendar: true,
      puedeAbrirAtencion: true,
      atencionDesdeCita: false,
    });

    const agendado = resolverPuentePedido(pedido({ appointmentId: CITA }), {
      cita: { id: CITA, status: 'confirmed' },
    });
    expect(agendado).toMatchObject({
      estado: 'agendado',
      puedeAgendar: false,
      puedeAbrirAtencion: true,
      atencionDesdeCita: true,
    });
    // Sin leer el estado de la cita se asume activa: nunca se duplica la acción.
    expect(resolverPuentePedido(pedido({ appointmentId: CITA })).estado).toBe('agendado');
    expect(
      resolverPuentePedido(pedido({ appointmentId: CITA }), { cita: { id: CITA, status: 'completed' } })
    ).toMatchObject({ estado: 'cita_atendida', puedeAgendar: false, puedeAbrirAtencion: false });
  });

  it('una cita cancelada o sin asistencia, o una atención anulada, deja agendar de nuevo', () => {
    for (const status of ['cancelled', 'no_show']) {
      expect(
        resolverPuentePedido(pedido({ appointmentId: CITA }), { cita: { id: CITA, status } })
      ).toMatchObject({ estado: 'cita_cancelada', puedeAgendar: true, puedeAbrirAtencion: true });
    }
    expect(
      resolverPuentePedido(pedido({ cotizacionId: COTIZACION }), {
        cotizacion: { id: COTIZACION, estado: 'anulada' },
      })
    ).toMatchObject({ estado: 'atencion_anulada', puedeAgendar: true, puedeAbrirAtencion: true });
    // Atención anulada pero cita aún activa: se vuelve a atender desde la cita.
    expect(
      resolverPuentePedido(pedido({ appointmentId: CITA, cotizacionId: COTIZACION }), {
        cita: { id: CITA, status: 'confirmed' },
        cotizacion: { id: COTIZACION, estado: 'anulada' },
      })
    ).toMatchObject({ estado: 'agendado', atencionDesdeCita: true, puedeAgendar: false });
  });

  it('con una atención activa o cobrada no ofrece ninguna acción: el servicio se cobra una vez', () => {
    for (const estado of ['enviada', 'aceptada', undefined]) {
      const puente = resolverPuentePedido(
        pedido({ appointmentId: CITA, cotizacionId: COTIZACION }),
        estado ? { cotizacion: { id: COTIZACION, estado } } : {}
      );
      expect(puente).toMatchObject({
        estado: 'en_atencion',
        etiqueta: 'En atención · por cobrar',
        puedeAgendar: false,
        puedeAbrirAtencion: false,
      });
    }
    const cobrado = resolverPuentePedido(pedido({ cotizacionId: COTIZACION }), {
      cotizacion: { id: COTIZACION, estado: 'cobrada' },
    });
    expect(cobrado).toMatchObject({
      estado: 'cobrado_en_atencion',
      etiqueta: 'Cobrado en atención',
      tono: 'ok',
      puedeAgendar: false,
      puedeAbrirAtencion: false,
    });
    expect(descripcionPuentePedido('cobrado_en_atencion')).toBe(
      'Se cobró en Atención y se cuenta una sola vez en Reportes.'
    );
  });

  it('resume las solicitudes abiertas por estado para el encabezado de pedidos', () => {
    const estados: EstadoPuentePedido[] = [
      'pendiente',
      'cita_cancelada',
      'atencion_anulada',
      'agendado',
      'cita_atendida',
      'en_atencion',
      'cobrado_en_atencion',
      'sin_servicios',
      'cancelado',
    ];
    expect(resumirPuenteVitrina(estados)).toEqual({
      solicitudes: 7,
      porAgendar: 3,
      agendadas: 2,
      enAtencion: 1,
      cobradas: 1,
    });
  });

  it('muestra la fecha de la cita en hora de Bogotá', () => {
    expect(textoFechaCitaPedido('2026-12-12T20:30:00.000Z')).toBe('12/12 · 15:30');
    expect(textoFechaCitaPedido('no es fecha')).toBeNull();
    expect(descripcionPuentePedido('agendado', '12/12 · 15:30')).toBe(
      'Cita el 12/12 · 15:30. Ábrela en Atención cuando llegue el cliente.'
    );
  });
});

describe('Paso 5 · #16: URLs prellenadas y lectura validada en Agenda y Atención', () => {
  it('Agendar cita abre /agenda con cliente, WhatsApp, código y primer servicio del pedido', () => {
    const url = construirUrlAgendarPedido(pedido());
    expect(url.startsWith('/agenda?')).toBe(true);
    const qs = new URL(url, 'https://veli.test').searchParams;
    expect(Object.fromEntries(qs)).toEqual({
      pedidoId: PEDIDO,
      orderCode: 'VLI-2412',
      customerName: 'Ana Gómez',
      customerPhone: '+57 300 123 4567',
      servicioId: SERVICIO,
    });
  });

  it('Abrir en atención con cita activa usa la cita: mismo especialista, servicio y cliente', () => {
    const url = construirUrlAtencionPedido(pedido({ appointmentId: CITA }), {
      id: CITA,
      status: 'confirmed',
      specialistId: ESPECIALISTA,
      serviceId: SERVICIO_CITA,
      clientaId: CLIENTA,
    });
    expect(url.startsWith('/?')).toBe(true);
    const qs = new URL(url, 'https://veli.test').searchParams;
    expect(qs.get('appointmentId')).toBe(CITA);
    expect(qs.get('estilistaId')).toBe(ESPECIALISTA);
    expect(qs.get('servicioId')).toBe(SERVICIO_CITA);
    expect(qs.get('clientaId')).toBe(CLIENTA);
    // Sin cita: solo los datos del pedido.
    expect(new URL(construirUrlAtencionPedido(pedido()), 'https://veli.test').searchParams.has('appointmentId')).toBe(
      false
    );
  });

  it('la URL se valida: sin UUID de pedido no hay puente y nada se confía para vincular', () => {
    expect(leerPrefillPedidoVitrina('?pedidoId=123')).toBeNull();
    expect(leerPrefillPedidoVitrina(null)).toBeNull();

    const prefill = leerPrefillPedidoVitrina(
      `?pedidoId=${PEDIDO.toUpperCase()}&orderCode=%3Cscript%3E&customerName=${encodeURIComponent(
        '  Ana   María  '
      )}&customerPhone=${encodeURIComponent('+57 (300) 123-4567')}&servicioId=no-es-uuid`
    );
    expect(prefill).toEqual({
      pedidoId: PEDIDO,
      orderCode: null,
      customerName: 'Ana María',
      customerPhone: '+57 300 123-4567',
      servicioId: null,
    });
    expect(leerPrefillPedidoVitrina(`pedidoId=${PEDIDO}&customerName=A&customerPhone=12`)).toMatchObject({
      customerName: '',
      customerPhone: '',
    });
    expect(notaCitaDesdePedido({ orderCode: 'VLI-2412' })).toBe('Solicitud de la vitrina VLI-2412');
    expect(notaCitaDesdePedido({ orderCode: null })).toBe('Solicitud de la vitrina');
  });

  it('la vitrina pública distingue reservar horario de pedir cotización', () => {
    expect(COPY_VITRINA_PUBLICA.agendarServicio).toBe('Agendar cita');
    expect(COPY_VITRINA_PUBLICA.agregarServicioSolicitud).toBe('Pedir cotización');
    expect(COPY_VITRINA_PUBLICA.ayudaServicios).toContain('sin reservar horario');
  });
});

describe('Paso 5 · #16: vínculo persistido con vincular_pedido_vitrina', () => {
  it('valida antes de llamar a la base: un pedido y exactamente una cita o una cotización', async () => {
    const { cliente, rpc } = rpcFalso();
    expect(await vincularPedidoVitrina({ pedidoId: 'x', appointmentId: CITA }, cliente)).toEqual({
      ok: false,
      motivo: 'invalido',
    });
    expect(
      await vincularPedidoVitrina(
        { pedidoId: PEDIDO, appointmentId: CITA, cotizacionId: COTIZACION },
        cliente
      )
    ).toEqual({ ok: false, motivo: 'invalido' });
    expect(await vincularPedidoVitrina({ pedidoId: PEDIDO }, cliente)).toEqual({
      ok: false,
      motivo: 'invalido',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('envía solo ids a la RPC y traduce el rechazo de la guardia', async () => {
    const ok = rpcFalso();
    expect(await vincularPedidoVitrina({ pedidoId: PEDIDO, appointmentId: CITA }, ok.cliente)).toEqual({
      ok: true,
    });
    expect(ok.rpc).toHaveBeenCalledWith('vincular_pedido_vitrina', {
      p_order_id: PEDIDO,
      p_appointment_id: CITA,
      p_cotizacion_id: null,
    });

    const sinMigracion = rpcFalso({ error: { code: '42883', message: 'function does not exist' } });
    expect(
      await vincularPedidoVitrina({ pedidoId: PEDIDO, cotizacionId: COTIZACION }, sinMigracion.cliente)
    ).toEqual({ ok: false, motivo: 'sin_migracion' });

    const yaVinculado = rpcFalso({
      error: { code: 'P0001', message: 'PEDIDO_YA_VINCULADO: este pedido ya tiene una cita activa' },
    });
    expect(
      await vincularPedidoVitrina({ pedidoId: PEDIDO, appointmentId: CITA }, yaVinculado.cliente)
    ).toEqual({ ok: false, motivo: 'error', mensaje: 'este pedido ya tiene una cita activa' });
  });

  it('una atención abierta desde una cita queda unida al mismo pedido', async () => {
    const { cliente, rpc } = rpcFalso();
    expect(await vincularAtencionDeCitaVitrina(CITA, COTIZACION, cliente)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith('vincular_atencion_cita_vitrina', {
      p_appointment_id: CITA,
      p_cotizacion_id: COTIZACION,
    });
    expect(await vincularAtencionDeCitaVitrina('cita', COTIZACION, cliente)).toEqual({
      ok: false,
      motivo: 'invalido',
    });
  });
});

describe('Paso 5 · #16: cero doble conteo en /reportes', () => {
  it('los servicios de la vitrina nunca suman como venta de tienda, aunque el pedido se complete', () => {
    const pedidos: PedidoTiendaReporte[] = [
      {
        id: 'p1',
        orderCode: 'A1',
        orderType: 'service_inquiry',
        status: 'completed',
        createdAt: '2026-11-20T15:00:00.000Z',
        items: [{ kind: 'service', name: 'Pedicura spa', quantity: 1, lineTotalCop: 45000 }],
      },
      {
        id: 'p2',
        orderCode: 'A2',
        orderType: 'product_cart',
        status: 'completed',
        createdAt: '2026-11-21T15:00:00.000Z',
        items: [
          { kind: 'product', name: 'Aceite de cutícula', quantity: 2, lineTotalCop: 30000 },
          { kind: 'service', name: 'Manicura rusa', quantity: 1, lineTotalCop: 40000 },
        ],
      },
    ];
    expect(resumirVentasTienda(pedidos, null)).toMatchObject({
      totalCop: 30000,
      cantidadPedidos: 1,
      unidades: 2,
      serviciosExcluidosCop: 40000,
    });
  });

  it('la migración impide vincular una cita o cotización a dos pedidos o a otro estudio', () => {
    const sql = leer('supabase/migration-pre-d2-operacion-medicion.sql').replace(/--.*$/gm, '');
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS uq_public_orders_appointment\s+ON public\.public_orders \(appointment_id\)\s+WHERE appointment_id IS NOT NULL;/
    );
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS uq_public_orders_cotizacion\s+ON public\.public_orders \(cotizacion_id\)\s+WHERE cotizacion_id IS NOT NULL;/
    );
    expect(sql).toContain("RAISE EXCEPTION 'PEDIDO_YA_VINCULADO: este pedido ya tiene una cita activa'");
    expect(sql).toContain("RAISE EXCEPTION 'REFERENCIA_OTRO_SALON: la cita no pertenece a este estudio'");
    expect(sql).toContain("RAISE EXCEPTION 'PEDIDO_SIN_SERVICIO:");
    expect(sql).toContain("RAISE EXCEPTION 'PEDIDO_VINCULO_INMUTABLE:");
    // Un especialista solo vincula las atenciones que él mismo abrió.
    expect(sql).toMatch(/AND q\.user_id = \(SELECT auth\.uid\(\)\)/);
  });

  it('/vitrina, /agenda y / usan el puente y las URLs validadas', () => {
    const vitrina = leer('app/vitrina/page.tsx');
    expect(vitrina).toContain('resolverPuentePedido(order, { cita, cotizacion })');
    expect(vitrina).toContain('construirUrlAgendarPedido(order)');
    expect(vitrina).toContain('<span>Agendar cita</span>');
    expect(vitrina).toContain('<span>Abrir en atención</span>');
    const agenda = leer('app/agenda/page.tsx');
    expect(agenda).toContain('leerPrefillPedidoVitrina(window.location.search)');
    expect(agenda).toContain('notaCitaDesdePedido(pedidoVitrina)');
    expect(leer('app/page.tsx')).toContain('leerPrefillPedidoVitrina(searchParams.toString())');
  });
});

// ══════════════════════════════════════════════════════════════════════════
// #26 · Medición granular de insumos y tiempo real
// ══════════════════════════════════════════════════════════════════════════

const INSUMOS: InsumoMedible[] = [
  {
    id: INSUMO_A,
    nombre: 'Tinte 7.1',
    unidad: 'g',
    presentacionCantidad: 60,
    precioCompra: 25000,
  },
  {
    id: INSUMO_B,
    nombre: 'Oxidante 20 vol',
    unidad: 'ml',
    presentacionCantidad: 1000,
    precioCompra: 28000,
  },
];

describe('Paso 5 · #26: costo por g, ml y und. igual que la RPC', () => {
  it('costo unitario con 4 decimales y línea en COP enteros, mitad hacia arriba', () => {
    expect(costoUnitarioSnapshot(INSUMOS[0])).toBe(416.6667);
    expect(costoUnitarioSnapshot(INSUMOS[1])).toBe(28);
    expect(costoUnitarioSnapshot({ precioCompra: 1000, presentacionCantidad: 0 })).toBeNull();
    expect(costoUnitarioSnapshot({ precioCompra: null, presentacionCantidad: 60 })).toBeNull();

    expect(costoLineaConsumo(12.5, 416.6667)).toBe(5208);
    // round() de Postgres: la mitad sube (no redondeo bancario).
    expect(costoLineaConsumo(0.5, 1)).toBe(1);
    expect(costoLineaConsumo(2.5, 1)).toBe(3);
  });

  it('cantidades escritas a mano con coma o punto y hasta 2 decimales; minutos de 1 a 1.440', () => {
    expect(normalizarCantidadConsumo('12,5')).toBe(12.5);
    expect(normalizarCantidadConsumo(' 3 ')).toBe(3);
    expect(normalizarCantidadConsumo('12.555')).toBeNull();
    expect(normalizarCantidadConsumo('0')).toBeNull();
    expect(normalizarCantidadConsumo('100001')).toBeNull();
    expect(normalizarDuracionReal('45')).toBe(45);
    expect(normalizarDuracionReal('0')).toBeNull();
    expect(normalizarDuracionReal('1441')).toBeNull();
    expect(normalizarDuracionReal('1.5')).toBeNull();
    expect(etiquetaUnidadInsumo('unidad')).toBe('und.');
  });

  it('solo insumos activos, reales y con presentación, ordenados por nombre', () => {
    const medibles = insumosMediblesDesdeProductos([
      { id: 'z', nombre: 'Zinc', unidad: 'g', presentacionCantidad: 10, precioCompra: 1000 },
      { id: 'a', nombre: 'Algodón', unidad: 'unidad', presentacionCantidad: 100, precioCompra: 5000 },
      { id: 'x', nombre: 'Archivado', unidad: 'g', presentacionCantidad: 10, precioCompra: 1, activo: false },
      { id: 'local-1', nombre: 'Semilla', unidad: 'g', presentacionCantidad: 10, precioCompra: 1 },
      { id: 'v', nombre: 'Vacío', unidad: 'ml', presentacionCantidad: 0, precioCompra: 1 },
    ]);
    expect(medibles.map((i) => i.id)).toEqual(['a', 'z']);
  });
});

describe('Paso 5 · #26: consumo medido en el ticket de Atención', () => {
  it('suma el consumo y cuenta aparte las filas inválidas', () => {
    const consumo = calcularConsumoMedido(
      [
        { productoId: INSUMO_A, cantidadTexto: '12,5' },
        { productoId: INSUMO_B, cantidadTexto: '30' },
        { productoId: INSUMO_B, cantidadTexto: 'mucho' },
        { productoId: 'otro', cantidadTexto: '1' },
        { productoId: '', cantidadTexto: '' },
      ],
      INSUMOS
    );
    expect(consumo.items.map((i) => [i.nombre, i.cantidad, i.costoTotalCop])).toEqual([
      ['Tinte 7.1', 12.5, 5208],
      ['Oxidante 20 vol', 30, 840],
    ]);
    expect(consumo.costoTotalCop).toBe(6048);
    expect(consumo.lineasInvalidas).toBe(2);
    expect(calcularConsumoMedido([], INSUMOS).costoTotalCop).toBe(0);
  });

  it('un especialista elige insumos sin ver precios: el costo queda en null', () => {
    const sinPrecios = INSUMOS.map((i) => ({ ...i, precioCompra: null }));
    const consumo = calcularConsumoMedido([{ productoId: INSUMO_A, cantidadTexto: '10' }], sinPrecios);
    expect(consumo.items[0]).toMatchObject({ cantidad: 10, costoUnitario: null, costoTotalCop: null });
    expect(consumo.costoTotalCop).toBeNull();
  });

  it('a la RPC solo viajan ids y cantidades (el costo lo calcula la base), hasta 40 insumos', () => {
    const consumo = calcularConsumoMedido([{ productoId: INSUMO_A, cantidadTexto: '12,5' }], INSUMOS);
    expect(
      construirSolicitudMedicion({ cotizacionId: COTIZACION, consumo, duracionRealMin: 75 })
    ).toEqual({
      p_cotizacion_id: COTIZACION,
      p_duracion_real_min: 75,
      p_consumos: [{ producto_id: INSUMO_A, cantidad: 12.5 }],
    });
    expect(
      construirSolicitudMedicion({ cotizacionId: COTIZACION, consumo: { items: [] }, duracionRealMin: null })
    ).toBeNull();

    const muchos = {
      items: Array.from({ length: 45 }, (_, i) => ({
        productoId: `id-${i}`,
        nombre: 'x',
        unidad: 'g' as const,
        cantidad: 1,
        costoUnitario: 1,
        costoTotalCop: 1,
      })),
    };
    expect(
      construirSolicitudMedicion({ cotizacionId: COTIZACION, consumo: muchos, duracionRealMin: null })
        ?.p_consumos
    ).toHaveLength(MAX_INSUMOS_MEDIDOS);
  });

  it('al cobrar, el consumo medido reemplaza al estimado solo si la cotización no trae costo congelado', () => {
    const registrado = {
      cotizacionId: COTIZACION,
      items: calcularConsumoMedido([{ productoId: INSUMO_B, cantidadTexto: '30' }], INSUMOS).items,
      costoTotalCop: 840,
    };
    // Cotización abierta por un especialista: sin costo congelado.
    const abiertaEnSilla: Parameters<typeof aplicarConsumoMedidoACotizacion>[0] & { id: string } = {
      id: COTIZACION,
    };
    const sinCosto = aplicarConsumoMedidoACotizacion(abiertaEnSilla, registrado);
    expect(sinCosto.costoProductoEstimado).toBe(840);
    expect(sinCosto.costoDetalle).toMatchObject({ fuente: 'medida', insumosFijos: 840 });
    expect(sinCosto.costoDetalle?.items[0]).toMatchObject({
      tipo: 'insumo_medido',
      productoId: INSUMO_B,
      cantidad: 30,
      unidad: 'ml',
      subtotalCop: 840,
    });

    const congelada = { id: COTIZACION, costoProductoEstimado: 12000 };
    expect(aplicarConsumoMedidoACotizacion(congelada, registrado)).toBe(congelada);
    expect(construirCostoDetalleMedido({ items: [] }).insumosFijos).toBe(0);
  });

  it('las lecturas del navegador usan la RPC sin precios y nunca lanzan al registrar', async () => {
    const silla = rpcFalso({
      data: [
        { id: INSUMO_A, nombre: ' Base rubber ', marca: 'X', tipo: 'tratamiento', unidad: 'ml', presentacion_cantidad: '15' },
        { id: 'roto', nombre: 'Sin id', unidad: 'g', presentacion_cantidad: 1 },
      ],
    });
    const insumos = await listarInsumosOperativosSilla(ORG, silla.cliente);
    expect(silla.rpc).toHaveBeenCalledWith('insumos_operativos_silla', { p_org_id: ORG });
    expect(insumos).toEqual([
      {
        id: INSUMO_A,
        nombre: 'Base rubber',
        marca: 'X',
        tipo: 'tratamiento',
        unidad: 'ml',
        presentacionCantidad: 15,
        precioCompra: null,
      },
    ]);
    expect(await listarInsumosOperativosSilla('no-org', silla.cliente)).toEqual([]);

    const registro = rpcFalso({
      data: [{ cotizacion: COTIZACION, insumos_registrados: 1, costo_insumos_cop: null, duracion_registrada: 75 }],
    });
    const solicitud = {
      p_cotizacion_id: COTIZACION,
      p_duracion_real_min: 75,
      p_consumos: [{ producto_id: INSUMO_A, cantidad: 12.5 }],
    };
    expect(await registrarMedicionAtencion(solicitud, registro.cliente)).toEqual({
      ok: true,
      insumosRegistrados: 1,
      costoInsumosCop: null,
    });
    expect(registro.rpc).toHaveBeenCalledWith('registrar_medicion_atencion', solicitud);

    const yaRegistrada = rpcFalso({
      error: { code: 'P0001', message: 'MEDICION_YA_REGISTRADA: el consumo de esta atención ya se registró' },
    });
    expect(await registrarMedicionAtencion(solicitud, yaRegistrada.cliente)).toEqual({
      ok: false,
      motivo: 'error',
      mensaje: 'el consumo de esta atención ya se registró',
    });
    const sinMigracion = rpcFalso({ error: { code: 'PGRST202' } });
    expect(await registrarMedicionAtencion(solicitud, sinMigracion.cliente)).toEqual({
      ok: false,
      motivo: 'sin_migracion',
    });
  });
});

describe('Paso 5 · #26: duración estimada vs. real en /reportes', () => {
  const servicios = [
    { id: 'S1', nombre: 'Corte', duracionMinutos: 60 },
    { id: 'S2', nombre: 'Coloración', duracionMinutos: 90 },
    { id: 'S3', nombre: 'Sin duración', duracionMinutos: null },
  ];
  const cotizaciones = [
    { estado: 'cobrada', servicioId: 'S1', servicioNombre: 'Corte', duracionRealMin: 50 },
    { estado: 'cobrada', servicioId: 'S1', servicioNombre: 'Corte', duracionRealMin: 70 },
    { estado: 'cobrada', servicioId: 'S2', servicioNombre: 'Coloración', duracionRealMin: 120 },
    { estado: 'enviada', servicioId: 'S2', servicioNombre: 'Coloración', duracionRealMin: 30 },
    { estado: 'cobrada', servicioId: 'S3', servicioNombre: 'Sin duración', duracionRealMin: 40 },
    { estado: 'cobrada', servicioId: 'S1', servicioNombre: 'Corte' },
  ];

  it('promedia solo atenciones cobradas con tiempo real y duración estimada', () => {
    const resumen = resumirDuracionEstimadaVsReal(cotizaciones, servicios);
    expect(resumen).toMatchObject({
      atencionesMedidas: 3,
      promedioEstimadoMin: 70,
      promedioRealMin: 80,
      diferenciaMin: 10,
      diferenciaPct: 14,
    });
    expect(resumen.servicios.map((s) => [s.nombre, s.promedioEstimadoMin, s.promedioRealMin, s.diferenciaMin])).toEqual([
      ['Coloración', 90, 120, 30],
      ['Corte', 60, 60, 0],
    ]);
    expect(resumirDuracionEstimadaVsReal([], servicios).atencionesMedidas).toBe(0);
  });

  it('la tarjeta se oculta sin mediciones y muestra estimado, real y desvío en minutos', () => {
    const vacia = resumirDuracionEstimadaVsReal([], servicios);
    expect(renderToStaticMarkup(createElement(TarjetaDuracionReal, { resumen: vacia }))).toBe('');

    const html = renderToStaticMarkup(
      createElement(TarjetaDuracionReal, { resumen: resumirDuracionEstimadaVsReal(cotizaciones, servicios) })
    );
    expect(html).toContain('Duración estimada vs. real');
    expect(html).toContain('3 atenciones medidas');
    expect(html).toContain('+10 min');
    expect(html).toContain('(+14%)');
    expect(html).toContain('90 → 120 min');
    expect(html).toContain('igual al estimado');
    expect(html).toContain('text-aviso');
  });
});

describe('Paso 5 · #26: guía de medición en Atención y medición append-only', () => {
  it('la guía sale de /configuracion/precios y queda en / como barra plegable', () => {
    expect(existsSync(path.join(RAIZ, 'components/datos/TarjetaGuiaMedicionVertical.tsx'))).toBe(false);
    expect(leer('app/configuracion/precios/page.tsx')).not.toMatch(/GuiaMedicion/);
    const atencion = leer('app/page.tsx');
    expect(atencion).toContain('<BarraGuiaMedicion');
    expect(atencion).toContain('<DetalleInsumosAtencion');
    expect(atencion).toContain('registrarMedicionAtencion(solicitudMedicion)');
    const barra = leer('components/datos/BarraGuiaMedicion.tsx');
    expect(barra).toContain('Registrar medición en esta atención');
    expect(barra).toContain('CLAVE_GUIA_MEDICION_ATENCION_CERRADA');
    expect(CLAVE_GUIA_MEDICION_ATENCION_CERRADA).toBe('veli.atencion.guia_medicion.cerrada');
    expect(leer('components/cotizador/DetalleInsumosAtencion.tsx')).toContain('Detallar insumos / tiempo');
  });

  it('la guía de uñas no habla de pestañas: son de cejas, pestañas y maquillaje', () => {
    expect(JSON.stringify(GUIA_MEDICION_POR_VERTICAL.nail_bar)).not.toMatch(/pestañ/i);
  });

  it('cobro y reportes usan el consumo medido y la duración real', () => {
    const porCobrar = leer('components/cotizador/ListaPorCobrar.tsx');
    expect(porCobrar).toContain('aplicarConsumoMedidoACotizacion(cot, consumosMedidos[cot.id])');
    const reportes = leer('app/reportes/page.tsx');
    expect(reportes).toContain('resumirDuracionEstimadaVsReal(cobradasPeriodo, serviciosSalon)');
    expect(reportes).toContain('<TarjetaDuracionReal resumen={duracionReal} />');
  });

  it('la tabla de consumo es append-only con RLS real y el costo lo calcula la base', () => {
    const sql = leer('supabase/migration-pre-d2-operacion-medicion.sql').replace(/--.*$/gm, '');
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS public\.cotizacion_consumos_insumos/);
    expect(sql).toMatch(
      /organization_id uuid NOT NULL REFERENCES public\.organizations\(id\) ON DELETE CASCADE/
    );
    expect(sql).toMatch(/idx_cotizacion_consumos_insumos_organization_id\s+ON public\.cotizacion_consumos_insumos \(organization_id/);
    expect(sql).toContain('ALTER TABLE public.cotizacion_consumos_insumos ENABLE ROW LEVEL SECURITY;');
    expect(sql).toMatch(
      /cotizacion_consumos_insumos_select_admin[\s\S]+?has_org_role\(organization_id, ARRAY\['owner', 'manager'\]\)/
    );
    expect(sql).toMatch(/cotizacion_consumos_insumos_insert_rpc[\s\S]+?WITH CHECK \(false\);/);
    expect(sql).toMatch(/BEFORE UPDATE OR DELETE ON public\.cotizacion_consumos_insumos/);
    expect(sql).toContain('round(v_prod.precio_compra::numeric / v_prod.presentacion_cantidad, 4)');
    expect(sql).toMatch(/WHEN public\.has_org_role\(v_cot\.org, ARRAY\['owner', 'manager'\]\) THEN v_suma/);
    // El catálogo del especialista no trae precios de compra.
    const silla = sql.slice(sql.indexOf('FUNCTION public.insumos_operativos_silla'));
    expect(silla.slice(0, silla.indexOf('$$;'))).not.toMatch(/precio_compra/);
  });

  it('la migración del Paso 5 es aditiva e idempotente, con RPC cerradas a anon y verificación comentada', () => {
    const sql = leer('supabase/migration-pre-d2-operacion-medicion.sql');
    const sinComentarios = sql.replace(/--.*$/gm, '');
    expect(sinComentarios).not.toMatch(/\bDROP\s+TABLE\b/i);
    expect(sinComentarios).not.toMatch(/\bTRUNCATE\b/i);
    expect(sinComentarios).not.toMatch(/\bDROP\s+COLUMN\b/i);
    expect(sinComentarios).not.toMatch(/\bRENAME\b/i);
    expect(sinComentarios).not.toMatch(/\bDELETE\s+FROM\b/i);
    for (const columna of ['appointment_id', 'cotizacion_id', 'vinculado_at', 'vinculado_por', 'duracion_real_min']) {
      expect(sinComentarios).toMatch(new RegExp(`ADD COLUMN IF NOT EXISTS ${columna}\\b`));
    }
    for (const funcion of [
      'vincular_pedido_vitrina(uuid, uuid, uuid)',
      'vincular_atencion_cita_vitrina(uuid, uuid)',
      'registrar_medicion_atencion(uuid, integer, jsonb)',
      'insumos_operativos_silla(uuid)',
    ]) {
      expect(sinComentarios).toContain(`REVOKE ALL ON FUNCTION public.${funcion} FROM PUBLIC, anon;`);
      expect(sinComentarios).toContain(
        `GRANT EXECUTE ON FUNCTION public.${funcion} TO authenticated, service_role;`
      );
    }
    const inicio = sql.lastIndexOf('\n', sql.indexOf('CONSULTAS DE VERIFICACIÓN')) + 1;
    for (const linea of sql.slice(inicio).split('\n').filter((l) => l.trim())) {
      expect(linea.trim().startsWith('--'), linea).toBe(true);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════════
// #02 fase 2 · Importador CSV de servicios e insumos
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 5 · #02: motor CSV compartido', () => {
  it('lee montos y cantidades como se escriben en Colombia', () => {
    expect(parsearNumeroCsv('28.000')).toBe(28000);
    expect(parsearNumeroCsv('28,000')).toBe(28000);
    expect(parsearNumeroCsv('12.345.678')).toBe(12345678);
    expect(parsearNumeroCsv('1,5')).toBe(1.5);
    expect(parsearNumeroCsv('0.5')).toBe(0.5);
    expect(parsearNumeroCsv('1.000,5')).toBe(1000.5);
    expect(parsearNumeroCsv('1,000.5')).toBe(1000.5);
    for (const invalido of ['', 'abc', '-5', '1.5.0', '1e3']) {
      expect(parsearNumeroCsv(invalido), invalido).toBeNull();
    }
    expect(parsearMontoCopCsv('$ 45.000')).toBe(45000);
    expect(parsearMontoCopCsv('45000 COP')).toBe(45000);
    expect(parsearMontoCopCsv('45.000,6')).toBe(45001);
  });

  it('lee duraciones en minutos u horas, incluida la hora de Excel', () => {
    const casos: Array<[string, number | null]> = [
      ['60', 60],
      ['60 min', 60],
      ['90 minutos', 90],
      ['45m', 45],
      ['1 h', 60],
      ['2 horas', 120],
      ['1,5 horas', 90],
      ['1h30', 90],
      ['1 h 15 min', 75],
      ['1 hora y 30 minutos', 90],
      ['1:30', 90],
      ['1:30:00', 90],
      ['0:45', 45],
      ['1:75', null],
      ['una hora', null],
      ['', null],
    ];
    for (const [texto, esperado] of casos) {
      expect(parsearMinutosCsv(texto), texto).toBe(esperado);
    }
  });

  it('escribe CSV para Excel en español: BOM, ";" y celdas escapadas', () => {
    expect(celdaCsv('Pérez; Ana')).toBe('"Pérez; Ana"');
    expect(celdaCsv('Dijo "hola"')).toBe('"Dijo ""hola"""');
    expect(celdaCsv(45000)).toBe('45000');
    expect(generarArchivoCsv([['a', 'b'], [1, 'x;y']])).toBe(`${BOM_UTF8}a;b\r\n1;"x;y"\r\n`);
  });

  it('el importador de clientes usa el mismo motor de mapeo', () => {
    const encabezados = ['Nombre completo', 'Teléfono celular', 'E-mail'];
    expect(mapearColumnasAutomatico(encabezados)).toEqual({ nombre: 0, whatsapp: 1, correo: 2 });
    expect(leer('lib/clientas/importarCsv.ts')).toContain(
      'return mapearColumnasPorSinonimos(encabezados, CAMPOS, SINONIMOS_CAMPO);'
    );
  });
});

describe('Paso 5 · #02: plantillas y mapeo de columnas', () => {
  it('las plantillas traen BOM UTF-8, ";" y las columnas acordadas', () => {
    expect(generarPlantillaCsvServicios()).toBe(
      `${BOM_UTF8}nombre;especialidad;categoria;precio_cop;duracion_min;costo_insumos_cop\r\n`
    );
    expect(generarPlantillaCsvInsumos()).toBe(
      `${BOM_UTF8}nombre;marca;tipo;unidad;presentacion;costo_envase_cop\r\n`
    );
    const servicios = parsearCsv(generarPlantillaCsvServicios()).filas[0];
    expect(
      mapearColumnasPorSinonimos(servicios, COLUMNAS_PLANTILLA_SERVICIOS, SINONIMOS_SERVICIO)
    ).toEqual({
      nombre: 0,
      especialidad: 1,
      categoria: 2,
      precio_cop: 3,
      duracion_min: 4,
      costo_insumos_cop: 5,
    });
    const insumos = parsearCsv(generarPlantillaCsvInsumos()).filas[0];
    expect(mapearColumnasPorSinonimos(insumos, COLUMNAS_PLANTILLA_INSUMOS, SINONIMOS_INSUMO)).toEqual({
      nombre: 0,
      marca: 1,
      tipo: 2,
      unidad: 3,
      presentacion: 4,
      costo_envase_cop: 5,
    });
  });

  it('reconoce encabezados propios en español y extrae los valores por columna', () => {
    expect(
      mapearColumnasPorSinonimos(
        ['Servicio', 'Especialidad', 'Categoría', 'Precio de venta', 'Duración (min)', 'Costo de insumos'],
        COLUMNAS_PLANTILLA_SERVICIOS,
        SINONIMOS_SERVICIO
      )
    ).toEqual({
      nombre: 0,
      especialidad: 1,
      categoria: 2,
      precio_cop: 3,
      duracion_min: 4,
      costo_insumos_cop: 5,
    });
    expect(
      mapearColumnasPorSinonimos(
        ['Producto', 'Marca', 'Presentación', 'Unidad de medida', 'Precio de compra', 'Tipo'],
        COLUMNAS_PLANTILLA_INSUMOS,
        SINONIMOS_INSUMO
      )
    ).toEqual({ nombre: 0, marca: 1, tipo: 5, unidad: 3, presentacion: 2, costo_envase_cop: 4 });

    expect(
      extraerValoresPorMapeo<CampoImportacionServicio>(
        [['Corte', '35000', 'x'], ['Barba']],
        COLUMNAS_PLANTILLA_SERVICIOS,
        { nombre: 0, precio_cop: 1 }
      )
    ).toEqual([{ nombre: 'Corte', precio_cop: '35000' }, { nombre: 'Barba' }]);
  });

  it('solo nombre y precio (servicios) o nombre, presentación y costo (insumos) son obligatorios', () => {
    expect(CAMPOS_IMPORTACION_SERVICIOS.filter((c) => c.obligatorio).map((c) => c.campo)).toEqual([
      'nombre',
      'precio_cop',
    ]);
    // La unidad puede venir en la presentación ("1.000 ml").
    expect(CAMPOS_IMPORTACION_INSUMOS.filter((c) => c.obligatorio).map((c) => c.campo)).toEqual([
      'nombre',
      'presentacion',
      'costo_envase_cop',
    ]);
  });
});

describe('Paso 5 · #02: especialidad y categoría de cada servicio (#24)', () => {
  it('lee la especialidad por id, nombre o alias', () => {
    expect(resolverEspecialidadImportada('Uñas')).toBe('nail_bar');
    expect(resolverEspecialidadImportada('nail_bar')).toBe('nail_bar');
    expect(resolverEspecialidadImportada('Peluquería y color')).toBe('hair_studio');
    expect(resolverEspecialidadImportada('Barbería')).toBe('barber_studio');
    expect(resolverEspecialidadImportada('SPA')).toBe('spa_estetica');
    expect(resolverEspecialidadImportada('Cejas, pestañas y maquillaje')).toBe('beauty_lounge');
    expect(resolverEspecialidadImportada('Tatuajes')).toBeNull();
    expect(resolverEspecialidadImportada('')).toBeNull();
  });

  it('lee la categoría con las etiquetas de la especialidad del servicio', () => {
    expect(resolverCategoriaImportada('Pedicura', 'nail_bar', 'x')).toEqual({
      categoria: 'peinado',
      reconocida: true,
    });
    expect(resolverCategoriaImportada('Mechas', 'hair_studio', 'x').categoria).toBe('decoloracion');
    expect(resolverCategoriaImportada('Afeitado', 'barber_studio', 'x').categoria).toBe('otro');
    expect(resolverCategoriaImportada('Laminado', 'beauty_lounge', 'x').categoria).toBe('peinado');
    expect(resolverCategoriaImportada('Otro', 'hair_studio', 'Tinte global')).toEqual({
      categoria: 'otro',
      reconocida: true,
    });
    // Categorías que la especialidad no nombra: su nombre neutro.
    expect(resolverCategoriaImportada('Color', 'nail_bar', 'x')).toEqual({
      categoria: 'color',
      reconocida: true,
    });
    expect(resolverCategoriaImportada('Cuero cabelludo', 'hair_studio', 'x').categoria).toBe(
      'cuero_cabelludo'
    );
  });

  it('nunca toma el nombre que una categoría tiene en otra especialidad', () => {
    // En uñas, `peinado` es Pedicura y `tratamiento` es Sistemas: no se adivinan.
    expect(resolverCategoriaImportada('Peinado', 'nail_bar', 'Manicura spa')).toEqual({
      categoria: 'otro',
      reconocida: false,
    });
    expect(resolverCategoriaImportada('Tratamiento', 'nail_bar', 'Fortalecimiento')).toEqual({
      categoria: 'otro',
      reconocida: false,
    });
  });

  it('vacía o genérica, se deduce del nombre dentro de la especialidad', () => {
    expect(resolverCategoriaImportada('', 'barber_studio', 'Corte fade').categoria).toBe('corte');
    expect(resolverCategoriaImportada('', 'beauty_lounge', 'Lifting de pestañas').categoria).toBe(
      'tratamiento'
    );
    expect(resolverCategoriaImportada('Otros', 'spa_estetica', 'Depilación de cejas')).toEqual({
      categoria: 'peinado',
      reconocida: true,
    });
    expect(inferirCategoriaPorNombre('Retiro de acrílico', 'nail_bar')).toBe('corte');
    expect(inferirCategoriaPorNombre('Uñas acrílicas', 'nail_bar')).toBe('tratamiento');
    expect(inferirCategoriaPorNombre('Masaje relajante', 'spa_estetica')).toBe('otro');
    expect(inferirCategoriaPorNombre('Balayage', 'hair_studio')).toBe('decoloracion');
    // Sin pistas, la primera categoría de la especialidad (la que propone el formulario).
    expect(inferirCategoriaPorNombre('Esmaltado tradicional', 'nail_bar')).toBe('otro');
    expect(inferirCategoriaPorNombre('Servicio especial', 'barber_studio')).toBe('corte');
  });

  it('la duración se ajusta a bloques de 15 min de la agenda', () => {
    expect(normalizarDuracionImportada(50)).toBe(45);
    expect(normalizarDuracionImportada(7)).toBe(15);
    expect(normalizarDuracionImportada(720)).toBe(720);
    for (const invalida of [721, 0, -15, 52.5, null]) {
      expect(normalizarDuracionImportada(invalida), String(invalida)).toBeNull();
    }
  });
});

describe('Paso 5 · #02: análisis de servicios igual al alta manual', () => {
  it('valida nombre, especialidad, precio, duración y costo; detecta duplicados sin modificar nada', () => {
    const analisis = analizarImportacionServicios({
      contexto: BARBERIA,
      existentes: [{ nombre: 'Corte fade', especialidad: 'barber_studio', activo: true }],
      filas: [
        { nombre: 'Corte Fade', precio_cop: '30000' },
        { nombre: 'Perfilado de barba', precio_cop: '15.000', duracion_min: '30', costo_insumos_cop: '2000' },
        { nombre: '!!!', precio_cop: '10000' },
        { nombre: 'Corte niño', precio_cop: 'gratis' },
        { nombre: 'Ritual', precio_cop: '20000', costo_insumos_cop: '25000' },
        { nombre: 'Uñas', especialidad: 'Uñas', precio_cop: '20000' },
        { nombre: 'Tinte', especialidad: 'Tatuajes', precio_cop: '20000' },
        { nombre: 'Corte con navaja', precio_cop: '35000', duracion_min: '2 días' },
        { precio_cop: '1000' },
        { nombre: 'Barba premium', precio_cop: '60.000.000' },
      ],
    });

    expect(analisis.resumen).toEqual({
      total: 10,
      validas: 1,
      advertencias: 2,
      duplicadas: 1,
      errores: 6,
      importables: 3,
    });
    const porFila = Object.fromEntries(analisis.filas.map((f) => [f.numeroFila, f]));
    expect(porFila[2]).toMatchObject({
      estado: 'duplicada',
      mensajes: ['Ya existe en tu catálogo: no se modifica.'],
    });
    expect(porFila[3]).toMatchObject({
      estado: 'valida',
      valor: {
        nombre: 'Perfilado de barba',
        especialidad: 'barber_studio',
        categoria: 'otro',
        precioCop: 15000,
        duracionMin: 30,
        costoInsumosCop: 2000,
      },
    });
    expect(porFila[4].mensajes).toEqual(['El nombre debe tener letras o números.']);
    expect(porFila[5].mensajes).toEqual(['Precio «gratis» inválido.']);
    expect(porFila[6]).toMatchObject({
      estado: 'advertencia',
      valor: { categoria: 'tratamiento' },
      mensajes: ['El costo de insumos iguala o supera el precio: el servicio no deja utilidad.'],
    });
    expect(porFila[7].mensajes[0]).toBe(
      'Uñas y manicura no está activa en tu estudio: actívala en Configuración o cambia la fila.'
    );
    expect(porFila[8].mensajes[0]).toBe('Especialidad «Tatuajes» no reconocida.');
    expect(porFila[9]).toMatchObject({
      estado: 'advertencia',
      valor: { duracionMin: null, categoria: 'corte' },
      mensajes: ['Duración «2 días» no válida (de 15 a 720 min): queda sin duración.'],
    });
    expect(porFila[10].mensajes).toEqual(['Falta el nombre del servicio.']);
    expect(porFila[11].mensajes).toEqual(['El precio supera $50.000.000.']);
    expect(analisis.importables.map((s) => s.nombre)).toEqual([
      'Perfilado de barba',
      'Ritual',
      'Corte con navaja',
    ]);
  });

  it('aplica el lineamiento sanitario preventivo de Colombia como el alta manual', () => {
    const analisis = analizarImportacionServicios({
      contexto: PELUQUERIA,
      existentes: [],
      filas: [
        { nombre: 'Keratina con formol', precio_cop: '120000' },
        { nombre: 'Keratina sin formol', precio_cop: '120000' },
      ],
    });
    expect(analisis.filas[0].estado).toBe('error');
    expect(analisis.filas[0].mensajes[0]).toMatch(/^Bloqueado por lineamiento sanitario preventivo: INVIMA/);
    expect(analisis.filas[1]).toMatchObject({ estado: 'valida', valor: { categoria: 'alisado' } });
  });

  it('en un salón híbrido el nombre es único entre especialidades y la especialidad vacía avisa', () => {
    const analisis = analizarImportacionServicios({
      contexto: { vertical: 'nail_bar', verticalesActivas: ['nail_bar', 'beauty_lounge'] },
      existentes: [
        { nombre: 'Lifting de pestañas', especialidad: 'beauty_lounge', activo: true },
        { nombre: 'Kapping gel', especialidad: 'nail_bar', activo: false },
      ],
      filas: [
        { nombre: 'Lifting de pestañas', especialidad: 'Uñas', precio_cop: '50000' },
        { nombre: 'Manicura', precio_cop: '25000' },
        { nombre: 'Laminado de cejas', especialidad: 'cejas', precio_cop: '45000', duracion_min: '50' },
        { nombre: 'Kapping gel', especialidad: 'nail_bar', precio_cop: '60000' },
        { nombre: 'kapping  GEL', especialidad: 'nail_bar', precio_cop: '60000' },
      ],
    });
    expect(analisis.filas.map((f) => f.estado)).toEqual([
      'duplicada',
      'advertencia',
      'advertencia',
      'advertencia',
      'duplicada',
    ]);
    expect(analisis.filas[0].mensajes).toEqual([
      'Ya existe en tu catálogo (Cejas, pestañas y maquillaje): no se modifica.',
    ]);
    expect(analisis.filas[1].mensajes).toEqual(['Sin especialidad: queda en Uñas y manicura.']);
    expect(analisis.filas[2]).toMatchObject({
      valor: { especialidad: 'beauty_lounge', categoria: 'peinado', duracionMin: 45 },
      mensajes: ['Duración ajustada a 45 min: la agenda usa bloques de 15 min.'],
    });
    expect(analisis.filas[3]).toMatchObject({
      valor: { categoria: 'tratamiento' },
      mensajes: ['Había un servicio archivado con este nombre: se crea uno nuevo activo.'],
    });
    expect(analisis.filas[4].mensajes).toEqual(['Se repite en el archivo (fila 5).']);
  });
});

describe('Paso 5 · #02: insumos con unidad, presentación, tipo y marca', () => {
  it('lee g, ml y und., y convierte litros y kilos', () => {
    expect(resolverUnidadImportada('Gramos')).toBe('g');
    expect(resolverUnidadImportada('cc')).toBe('ml');
    expect(resolverUnidadImportada('und.')).toBe('unidad');
    expect(resolverUnidadImportada('L')).toBe('ml');
    expect(resolverUnidadImportada('kg')).toBe('g');
    expect(resolverUnidadImportada('oz')).toBeNull();

    expect(separarPresentacionImportada('1 L')).toEqual({
      cantidad: 1000,
      unidad: 'ml',
      unidadEscrita: 'L',
      convertida: true,
    });
    expect(separarPresentacionImportada('1,5 kg')).toMatchObject({ cantidad: 1500, unidad: 'g' });
    expect(separarPresentacionImportada('500ml')).toMatchObject({ cantidad: 500, unidad: 'ml', convertida: false });
    expect(separarPresentacionImportada('100 und.')).toMatchObject({ cantidad: 100, unidad: 'unidad' });
    expect(separarPresentacionImportada('60')).toEqual({
      cantidad: 60,
      unidad: null,
      unidadEscrita: null,
      convertida: false,
    });
    expect(separarPresentacionImportada('5 oz')).toMatchObject({ unidad: null, unidadEscrita: 'oz' });
  });

  it('en peluquería el tipo vacío se deduce del nombre para la fórmula de color', () => {
    const capilar = { quimicaCapilar: true } as const;
    expect(resolverTipoInsumoImportado('', { ...capilar, nombre: 'Oxidante 20 vol' })).toEqual({
      tipo: 'oxidante',
      reconocido: true,
    });
    expect(resolverTipoInsumoImportado('', { ...capilar, nombre: 'Polvo decolorante' }).tipo).toBe(
      'decolorante'
    );
    expect(resolverTipoInsumoImportado('', { ...capilar, nombre: 'Guantes' }).tipo).toBe('otro');
    expect(resolverTipoInsumoImportado('Matizador / toner', capilar).tipo).toBe('matizador');
    expect(resolverTipoInsumoImportado('Otro insumo', capilar).tipo).toBe('otro');
    expect(resolverTipoInsumoImportado('Gel', { ...capilar, nombre: 'Gel fijador' })).toEqual({
      tipo: 'otro',
      reconocido: false,
    });
    expect(inferirTipoInsumoPorNombre('Tinte 7.1 con keratina')).toBe('tinte');
    expect(inferirTipoInsumoPorNombre('Mascarilla protectora de color')).toBe('tratamiento');
    expect(inferirTipoInsumoPorNombre('Revelador 30 vol')).toBe('oxidante');
    expect(inferirTipoInsumoPorNombre('Shampoo neutro')).toBeNull();
  });

  it('sin peluquería usa los nombres operativos del formulario', () => {
    const operativo = { quimicaCapilar: false } as const;
    expect(resolverTipoInsumoImportado('', operativo)).toEqual({ tipo: 'tratamiento', reconocido: true });
    expect(resolverTipoInsumoImportado('Gel / pigmento', operativo).tipo).toBe('tinte');
    expect(resolverTipoInsumoImportado('Kit / desechables', operativo).tipo).toBe('otro');
    expect(resolverTipoInsumoImportado('Preparador / solución', operativo).tipo).toBe('oxidante');
    expect(resolverTipoInsumoImportado('tinte', operativo).tipo).toBe('tinte');
    expect(resolverTipoInsumoImportado('xyz', operativo)).toEqual({
      tipo: 'tratamiento',
      reconocido: false,
    });
  });

  it('duplicado por nombre y marca (o sin marca en alguno), dentro del archivo y contra el estudio', () => {
    const analisis = analizarImportacionInsumos({
      contexto: PELUQUERIA,
      existentes: [
        { nombre: 'Tinte 7.1', marca: 'Igora', activo: true },
        { nombre: 'Guantes', marca: null, activo: true },
      ],
      filas: [
        { nombre: 'Tinte 7.1', marca: 'Majirel', presentacion: '60 g', costo_envase_cop: '21500' },
        { nombre: 'Tinte 7.1', presentacion: '60 g', costo_envase_cop: '20000' },
        { nombre: 'Guantes', marca: 'Nitrilo Pro', unidad: 'und', presentacion: '100', costo_envase_cop: '15000' },
        { nombre: 'Gel fijador', marca: 'A', unidad: 'g', presentacion: '250', costo_envase_cop: '0' },
        { nombre: 'Shampoo neutro', marca: 'B', unidad: 'L', presentacion: '1,5', costo_envase_cop: '30.000' },
        { nombre: 'Shampoo neutro', marca: 'b', unidad: 'ml', presentacion: '500', costo_envase_cop: '10000' },
        { nombre: 'Matizador violeta', tipo: 'Matizador / toner', unidad: 'ml', presentacion: '250', costo_envase_cop: '18000' },
        { nombre: 'Ampolla X', tipo: 'Gel', unidad: 'ml', presentacion: '10', costo_envase_cop: '5000' },
        { nombre: 'Esmalte', unidad: 'oz', presentacion: '15', costo_envase_cop: '9000' },
        { nombre: 'Cera', presentacion: '500', costo_envase_cop: '9000' },
        { nombre: 'Algodón', unidad: 'g', presentacion: 'mucho', costo_envase_cop: '3000' },
        { nombre: 'Toallas', unidad: 'und', presentacion: '50', costo_envase_cop: '' },
        { nombre: 'Polvo decolorante', unidad: 'g', presentacion: '500 ml', costo_envase_cop: '45000' },
      ],
    });

    expect(analisis.resumen).toEqual({
      total: 13,
      validas: 2,
      advertencias: 3,
      duplicadas: 3,
      errores: 5,
      importables: 5,
    });
    const mensajes = analisis.filas.map((f) => f.mensajes[0] ?? null);
    expect(analisis.filas[0]).toMatchObject({
      estado: 'valida',
      valor: { tipo: 'tinte', unidad: 'g', presentacionCantidad: 60, precioCompraCop: 21500, marca: 'Majirel' },
    });
    expect(mensajes[1]).toBe('Ya existe en tus insumos (Igora): no se modifica.');
    expect(mensajes[2]).toBe('Ya existe en tus insumos: no se modifica.');
    expect(mensajes[3]).toBe('Costo en $0: este insumo no suma costo a los servicios.');
    expect(analisis.filas[4]).toMatchObject({
      estado: 'advertencia',
      valor: { unidad: 'ml', presentacionCantidad: 1500 },
      mensajes: ['Presentación convertida a 1.500 ml.'],
    });
    expect(mensajes[5]).toBe('Se repite en el archivo (fila 6).');
    expect(analisis.filas[6]).toMatchObject({ estado: 'valida', valor: { tipo: 'matizador' } });
    expect(analisis.filas[7]).toMatchObject({
      estado: 'advertencia',
      valor: { tipo: 'tratamiento' },
      mensajes: ['Tipo «Gel» no reconocido: queda como «Tratamiento / plex».'],
    });
    expect(mensajes.slice(8)).toEqual([
      'Unidad «oz» no reconocida: usa g, ml o und.',
      'Falta la unidad: g, ml o und.',
      'Presentación «mucho» inválida.',
      'Falta el costo del envase.',
      'La unidad no coincide con la de la presentación.',
    ]);
  });

  it('sin peluquería el tipo vacío es Insumo principal y el lineamiento sanitario mira nombre y marca', () => {
    const analisis = analizarImportacionInsumos({
      contexto: UNAS,
      existentes: [],
      filas: [
        { nombre: 'Base rubber', unidad: 'ml', presentacion: '15', costo_envase_cop: '35000' },
        { nombre: 'Gel constructor', marca: 'Marca TPO', unidad: 'g', presentacion: '30', costo_envase_cop: '40000' },
        { nombre: 'Gel constructor', marca: 'Libre de TPO', unidad: 'g', presentacion: '30', costo_envase_cop: '40000' },
        { nombre: 'Limas', tipo: 'Kit / desechables', unidad: 'und', presentacion: '50', costo_envase_cop: '20000' },
      ],
    });
    expect(analisis.filas.map((f) => f.estado)).toEqual(['valida', 'error', 'valida', 'valida']);
    expect(analisis.filas[0].valor?.tipo).toBe('tratamiento');
    expect(analisis.filas[1].mensajes[0]).toMatch(/^Bloqueado por lineamiento sanitario preventivo: /);
    expect(analisis.filas[3].valor?.tipo).toBe('otro');
  });

  it('los tipos del alta manual y del importador salen del mismo módulo', () => {
    expect(usaTiposQuimicaCapilar({ vertical: 'nail_bar', verticalesActivas: ['nail_bar', 'hair_studio'] })).toBe(true);
    expect(tiposInsumoPorContexto(PELUQUERIA).map((t) => t.valor)).toEqual([
      'tinte',
      'oxidante',
      'decolorante',
      'matizador',
      'tratamiento',
      'otro',
    ]);
    expect(tiposInsumoPorContexto(UNAS).map((t) => t.etiqueta)).toEqual([
      'Insumo principal',
      'Kit / desechables',
      'Preparador / solución',
      'Gel / pigmento',
    ]);
    expect(etiquetaTipoInsumo('tinte', UNAS)).toBe('Gel / pigmento');
    expect(etiquetaTipoInsumo('decolorante', UNAS)).toBe('Decolorante');
    const precios = leer('app/configuracion/precios/page.tsx');
    expect(precios).toContain('tiposInsumoPorContexto(contextoEspecialidadesOrg)');
    expect(precios).not.toContain('obtenerTiposProductoPorVertical');
  });
});

describe('Paso 5 · #02: solicitud al servidor y filas a insertar', () => {
  const opciones = {
    campos: COLUMNAS_PLANTILLA_SERVICIOS,
    maxFilas: MAX_FILAS_IMPORTACION_SERVICIOS,
    nombrePlural: 'servicios',
  };

  it('valida el cuerpo: organización UUID, de 1 al máximo de filas y solo campos conocidos', () => {
    expect(validarSolicitudImportacionCatalogo([], opciones)).toEqual({ ok: false, error: 'Solicitud inválida' });
    expect(validarSolicitudImportacionCatalogo({ organizationId: 'x', filas: [{}] }, opciones)).toEqual({
      ok: false,
      error: 'Organización inválida',
    });
    expect(validarSolicitudImportacionCatalogo({ organizationId: ORG, filas: [] }, opciones)).toEqual({
      ok: false,
      error: 'El archivo no trae servicios para importar',
    });
    expect(
      validarSolicitudImportacionCatalogo(
        { organizationId: ORG, filas: Array.from({ length: 301 }, () => ({ nombre: 'x' })) },
        opciones
      )
    ).toEqual({ ok: false, error: 'El máximo es 300 servicios por importación' });
    expect(validarSolicitudImportacionCatalogo({ organizationId: ORG, filas: ['x'] }, opciones)).toEqual({
      ok: false,
      error: 'Fila inválida en la solicitud',
    });

    const valida = validarSolicitudImportacionCatalogo(
      {
        organizationId: ORG.toUpperCase(),
        filas: [
          {
            nombre: 'Corte',
            precio_cop: 35000,
            organization_id: 'otra',
            user_id: 'intruso',
            categoria: 'x'.repeat(400),
          },
        ],
      },
      opciones
    );
    expect(valida).toEqual({
      ok: true,
      organizationId: ORG,
      filas: [{ nombre: 'Corte', categoria: 'x'.repeat(MAX_LARGO_VALOR_CATALOGO) }],
    });
    expect(MAX_FILAS_IMPORTACION_INSUMOS).toBe(500);
    expect(recortarFilasCatalogo([{ nombre: 'y'.repeat(400) }])[0].nombre).toHaveLength(
      MAX_LARGO_VALOR_CATALOGO
    );
  });

  it('usuario y organización salen de la sesión; cada servicio nace con su primera tarifa', () => {
    const [preparado] = prepararServiciosImportados(
      [
        {
          nombre: 'Pedicura spa',
          especialidad: 'nail_bar',
          categoria: 'peinado',
          precioCop: 45000,
          duracionMin: 45,
          costoInsumosCop: 8000,
        },
      ],
      { userId: 'owner-1', organizationId: ORG, ordenInicial: 8 }
    );
    expect(preparado).toEqual({
      servicio: {
        user_id: 'owner-1',
        organization_id: ORG,
        nombre: 'Pedicura spa',
        categoria: 'peinado',
        especialidad: 'nail_bar',
        usa_formula_color: false,
        duracion_minutos: 45,
        orden: 8,
        activo: true,
        perfil_extendido: {
          costTrackingMode: 'por_servicio_fijo',
          unidadBase: 'unidad',
          origen: ORIGEN_IMPORTACION_CSV,
        },
      },
      plantilla: {
        precioBase: 45000,
        consumo: {
          usaFormulaColor: false,
          gramosTinteBase: 0,
          unidadBase: 'unidad',
          factores: FACTORES_CONSUMO_DEFECTO,
          proporcionOxidante: 0,
          insumosFijos: 8000,
        },
      },
    });

    expect(
      construirFilasInsumosImportados(
        [
          {
            nombre: 'Oxidante 20 vol',
            marca: 'Igora',
            tipo: 'oxidante',
            unidad: 'ml',
            presentacionCantidad: 1000,
            precioCompraCop: 32000,
          },
        ],
        { userId: 'manager-1', organizationId: ORG }
      )
    ).toEqual([
      {
        user_id: 'manager-1',
        organization_id: ORG,
        nombre: 'Oxidante 20 vol',
        marca: 'Igora',
        tipo: 'oxidante',
        presentacion_cantidad: 1000,
        unidad: 'ml',
        precio_compra: 32000,
        activo: true,
        perfil_extendido: { origen: 'importacion_csv' },
      },
    ]);
  });
});

// ── Supabase falso de la sesión para los endpoints ───────────────────────────

interface LlamadaCatalogo {
  tabla: string;
  operacion: 'select' | 'insert';
  columnas?: string;
  filtroOr?: string;
  filas?: Array<Record<string, unknown>>;
}

function supabaseCatalogo(params: {
  organizacion?: Record<string, unknown>;
  servicios?: Array<Record<string, unknown>>;
  productos?: Array<Record<string, unknown>>;
  errorInsert?: (tabla: string, filas: Array<Record<string, unknown>>) => { code: string } | null;
  errorRpc?: boolean;
}) {
  const llamadas: LlamadaCatalogo[] = [];
  let secuencia = 0;
  const rpc = vi.fn(async () =>
    params.errorRpc
      ? { data: null, error: { code: 'P0001', message: 'SERVICIO_NO_ENCONTRADO: x' } }
      : { data: 'plantilla-id', error: null }
  );
  const cliente = {
    from(tabla: string) {
      const llamada: LlamadaCatalogo = { tabla, operacion: 'select' };
      const constructor = {
        select(columnas?: string) {
          if (llamada.operacion === 'select') llamada.columnas = columnas;
          return constructor;
        },
        or(filtro: string) {
          llamada.filtroOr = filtro;
          return constructor;
        },
        eq() {
          return constructor;
        },
        order() {
          return constructor;
        },
        range() {
          llamadas.push(llamada);
          const data =
            tabla === 'servicios_salon'
              ? (params.servicios ?? [])
              : tabla === 'productos_salon'
                ? (params.productos ?? [])
                : [];
          return Promise.resolve({ data, error: null });
        },
        maybeSingle() {
          llamadas.push(llamada);
          return Promise.resolve({
            data: tabla === 'organizations' ? (params.organizacion ?? { vertical: 'hair_studio' }) : null,
            error: null,
          });
        },
        insert(filas: Array<Record<string, unknown>>) {
          llamada.operacion = 'insert';
          llamada.filas = filas;
          llamadas.push(llamada);
          const error = params.errorInsert?.(tabla, filas) ?? null;
          return {
            select: () =>
              Promise.resolve(
                error
                  ? { data: null, error }
                  : {
                      data: filas.map((f) => ({ id: `id-${++secuencia}`, nombre: f.nombre })),
                      error: null,
                    }
              ),
          };
        },
      };
      return constructor;
    },
    rpc,
  };
  return { cliente: cliente as unknown as SupabaseClient, llamadas, rpc };
}

function solicitudCatalogo(ruta: string, cuerpo: unknown): Request {
  return new Request(`http://localhost${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
}

function sesion(cliente: SupabaseClient, rol: 'owner' | 'manager', userId: string) {
  return {
    user: { id: userId },
    supabase: cliente,
    membership: { organizationId: ORG, role: rol, active: true },
  };
}

describe('Paso 5 · #02: POST /api/catalogo/servicios/importar', () => {
  const RUTA = '/api/catalogo/servicios/importar';

  it('rechaza solicitudes inválidas o enormes antes de consultar la sesión', async () => {
    expect((await importarServiciosCsv(solicitudCatalogo(RUTA, { filas: [{ nombre: 'x' }] }))).status).toBe(400);
    const roto = await importarServiciosCsv(
      new Request(`http://localhost${RUTA}`, { method: 'POST', body: '{no es json' })
    );
    expect(roto.status).toBe(400);
    const enorme = await importarServiciosCsv(
      new Request(`http://localhost${RUTA}`, { method: 'POST', body: 'x'.repeat(1024 * 1024 + 1) })
    );
    expect(enorme.status).toBe(413);
    expect(simulados.requireOrgAccess).not.toHaveBeenCalled();
  });

  it('un especialista recibe 403: solo owner y manager calibran el catálogo', async () => {
    simulados.requireOrgAccess.mockResolvedValueOnce({
      response: Response.json({ error: 'Sin permisos suficientes en esta organización' }, { status: 403 }),
    });
    const respuesta = await importarServiciosCsv(
      solicitudCatalogo(RUTA, { organizationId: ORG, filas: [{ nombre: 'Corte', precio_cop: '35000' }] })
    );
    expect(respuesta.status).toBe(403);
    expect(rolesConPermiso('catalog:calibrate_costs')).toEqual(['owner', 'manager']);
    expect(simulados.requireOrgAccess).toHaveBeenLastCalledWith({
      organizationId: ORG,
      allowedRoles: ['owner', 'manager'],
    });
  });

  it('respeta el límite de frecuencia por usuario', async () => {
    const { cliente, llamadas } = supabaseCatalogo({});
    simulados.requireOrgAccess.mockResolvedValueOnce(sesion(cliente, 'owner', 'owner-1'));
    simulados.checkRateLimit.mockResolvedValueOnce({ ok: false, remaining: 0, reset: 0 });
    const respuesta = await importarServiciosCsv(
      solicitudCatalogo(RUTA, { organizationId: ORG, filas: [{ nombre: 'Corte', precio_cop: '35000' }] })
    );
    expect(respuesta.status).toBe(429);
    expect(llamadas).toHaveLength(0);
  });

  it('revalida en el servidor y crea solo los servicios nuevos con su primera tarifa', async () => {
    const { cliente, llamadas, rpc } = supabaseCatalogo({
      organizacion: { vertical: 'hair_studio', verticales_activas: ['hair_studio', 'nail_bar'] },
      servicios: [
        { nombre: 'Corte clásico', especialidad: 'hair_studio', activo: true, orden: 4, perfil_extendido: {} },
        { nombre: 'Manicura rusa', especialidad: 'nail_bar', activo: false, orden: 7, perfil_extendido: {} },
      ],
    });
    simulados.requireOrgAccess.mockResolvedValueOnce(sesion(cliente, 'owner', 'owner-1'));

    const respuesta = await importarServiciosCsv(
      solicitudCatalogo(RUTA, {
        organizationId: ORG,
        filas: [
          { nombre: 'Corte Clásico', precio_cop: '35000' },
          {
            nombre: 'Pedicura spa',
            especialidad: 'Uñas',
            precio_cop: '$45.000',
            duracion_min: '50',
            costo_insumos_cop: '8.000',
            organization_id: 'otra-organizacion',
            user_id: 'intruso',
          },
          { nombre: 'Manicura rusa', especialidad: 'nail_bar', precio_cop: '40000', duracion_min: '1 h' },
          { nombre: 'Keratina con formol', especialidad: 'Peluquería', precio_cop: '120000' },
          { nombre: 'Perfilado de barba', especialidad: 'Barbería', precio_cop: '20000' },
          { nombre: 'pedicura  SPA', especialidad: 'Uñas', precio_cop: '45000' },
        ],
      })
    );

    expect(respuesta.status).toBe(201);
    expect(respuesta.headers.get('Cache-Control')).toContain('no-store');
    expect(await respuesta.json()).toEqual({
      ok: true,
      insertados: 2,
      omitidosPorNombre: 0,
      sinTarifa: 0,
      resumen: { total: 6, validas: 0, advertencias: 2, duplicadas: 2, errores: 2, importables: 2 },
    });

    const lectura = llamadas.find((l) => l.tabla === 'servicios_salon' && l.operacion === 'select');
    expect(lectura?.filtroOr).toBe(
      `organization_id.eq.${ORG},and(organization_id.is.null,user_id.eq.${ORG})`
    );
    const insercion = llamadas.filter((l) => l.operacion === 'insert');
    expect(insercion).toHaveLength(1);
    expect(insercion[0].filas).toEqual([
      expect.objectContaining({
        user_id: 'owner-1',
        organization_id: ORG,
        nombre: 'Pedicura spa',
        especialidad: 'nail_bar',
        categoria: 'peinado',
        duracion_minutos: 45,
        orden: 8,
      }),
      expect.objectContaining({
        nombre: 'Manicura rusa',
        especialidad: 'nail_bar',
        categoria: 'otro',
        duracion_minutos: 60,
        orden: 9,
      }),
    ]);

    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledWith('publicar_plantilla_precio', {
      p_servicio_id: 'id-1',
      p_precio_base: 45000,
      p_ajustes: {},
      p_consumo: expect.objectContaining({ usaFormulaColor: false, insumosFijos: 8000 }),
      p_redondeo: 1000,
      p_vigencia_dias: 15,
    });
    expect(simulados.checkRateLimit).toHaveBeenCalledWith(null, 'importar_catalogo:owner-1');
  });

  it('si la base rechaza un nombre, importa los demás fila por fila; sin tarifa, lo avisa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { cliente, rpc } = supabaseCatalogo({
      errorInsert: (_tabla, filas) =>
        filas.length > 1 || filas[0].nombre === 'Laminado' ? { code: '23505' } : null,
      errorRpc: true,
    });
    simulados.requireOrgAccess.mockResolvedValueOnce(sesion(cliente, 'manager', 'manager-1'));
    const respuesta = await importarServiciosCsv(
      solicitudCatalogo(RUTA, {
        organizationId: ORG,
        filas: [
          { nombre: 'Corte', precio_cop: '35000' },
          { nombre: 'Laminado', precio_cop: '45000' },
        ],
      })
    );
    expect(respuesta.status).toBe(201);
    expect(await respuesta.json()).toMatchObject({ insertados: 1, omitidosPorNombre: 1, sinTarifa: 1 });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe('Paso 5 · #02: POST /api/catalogo/insumos/importar', () => {
  const RUTA = '/api/catalogo/insumos/importar';

  it('revalida en el servidor e inserta solo insumos nuevos, sin tocar costos existentes', async () => {
    const { cliente, llamadas } = supabaseCatalogo({
      organizacion: { vertical: 'hair_studio', verticales_activas: null },
      productos: [
        { nombre: 'Oxidante 20 vol', marca: 'Wella', activo: true },
        { nombre: 'Guantes nitrilo', marca: null, activo: false },
      ],
    });
    simulados.requireOrgAccess.mockResolvedValueOnce(sesion(cliente, 'manager', 'manager-1'));

    const respuesta = await importarInsumosCsv(
      solicitudCatalogo(RUTA, {
        organizationId: ORG,
        filas: [
          { nombre: 'Oxidante 20 vol', marca: 'wella', unidad: 'ml', presentacion: '1000', costo_envase_cop: '28.000' },
          { nombre: 'Oxidante 20 vol', marca: 'Igora', unidad: 'ml', presentacion: '1 L', costo_envase_cop: '32000' },
          { nombre: 'Tinte 7.1', marca: 'Majirel', presentacion: '60 g', costo_envase_cop: '$21.500' },
          {
            nombre: 'Guantes nitrilo',
            unidad: 'und',
            presentacion: '100',
            costo_envase_cop: '15000',
            organization_id: 'otra-organizacion',
          },
          { nombre: 'Alisado con formol', unidad: 'ml', presentacion: '500', costo_envase_cop: '90000' },
          { nombre: 'Polvo decolorante', unidad: 'g', presentacion: '500 ml', costo_envase_cop: '45000' },
        ],
      })
    );

    expect(respuesta.status).toBe(201);
    expect(respuesta.headers.get('Cache-Control')).toContain('no-store');
    expect(await respuesta.json()).toEqual({
      ok: true,
      insertados: 3,
      resumen: { total: 6, validas: 1, advertencias: 2, duplicadas: 1, errores: 2, importables: 3 },
    });

    const lectura = llamadas.find((l) => l.tabla === 'productos_salon' && l.operacion === 'select');
    expect(lectura?.columnas).toBe('nombre, marca, activo');
    const insercion = llamadas.filter((l) => l.operacion === 'insert');
    expect(insercion).toHaveLength(1);
    expect(insercion[0].tabla).toBe('productos_salon');
    expect(insercion[0].filas).toEqual([
      {
        user_id: 'manager-1',
        organization_id: ORG,
        nombre: 'Oxidante 20 vol',
        marca: 'Igora',
        tipo: 'oxidante',
        presentacion_cantidad: 1000,
        unidad: 'ml',
        precio_compra: 32000,
        activo: true,
        perfil_extendido: { origen: 'importacion_csv' },
      },
      expect.objectContaining({ nombre: 'Tinte 7.1', tipo: 'tinte', unidad: 'g', presentacion_cantidad: 60, precio_compra: 21500 }),
      expect.objectContaining({ nombre: 'Guantes nitrilo', tipo: 'otro', unidad: 'unidad', organization_id: ORG }),
    ]);
    expect(simulados.checkRateLimit).toHaveBeenCalledWith(null, 'importar_catalogo:manager-1');
  });

  it('si la base rechaza la inserción no se importa ninguno', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { cliente } = supabaseCatalogo({ errorInsert: () => ({ code: '23514' }) });
    simulados.requireOrgAccess.mockResolvedValueOnce(sesion(cliente, 'owner', 'owner-1'));
    const respuesta = await importarInsumosCsv(
      solicitudCatalogo(RUTA, {
        organizationId: ORG,
        filas: [{ nombre: 'Base rubber', unidad: 'ml', presentacion: '15', costo_envase_cop: '35000' }],
      })
    );
    expect(respuesta.status).toBe(500);
    expect(await respuesta.json()).toEqual({
      error: 'No se pudieron guardar los insumos. No se importó ninguno.',
    });
  });
});

describe('Paso 5 · #02: seguridad, dependencias y conexión de la interfaz', () => {
  it('las rutas usan la sesión del usuario, el permiso del catálogo y su propio limitador', () => {
    for (const ruta of [
      'app/api/catalogo/servicios/importar/route.ts',
      'app/api/catalogo/insumos/importar/route.ts',
    ]) {
      const fuente = leer(ruta);
      expect(fuente).toContain("allowedRoles: rolesConPermiso('catalog:calibrate_costs')");
      expect(fuente).toContain('checkRateLimit(importarCatalogoLimiter()');
      expect(fuente).not.toMatch(/createAdminClient|lib\/supabase\/admin/);
    }
    expect(leer('lib/catalogo/importarServidor.ts')).not.toMatch(/createAdminClient|lib\/supabase\/admin/);
    const limitador = leer('lib/api/rateLimit.ts');
    expect(limitador).toMatch(/export function importarCatalogoLimiter\(\): Ratelimit \| null/);
    expect(limitador).toContain("limiter: Ratelimit.slidingWindow(10, '1 h')");
    expect(limitador).toContain("prefix: 'velli:rl:importar_catalogo'");
  });

  it('sin xlsx: CSV con el motor propio, sin dependencias nuevas', () => {
    const paquete = JSON.parse(leer('package.json')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(Object.keys({ ...paquete.dependencies, ...paquete.devDependencies })).not.toContain('xlsx');
    expect(leer('lib/catalogo/importarCsv.ts')).not.toMatch(/from 'xlsx'|require\('xlsx'\)/);
  });

  it('/configuracion/precios muestra «Importar CSV» en Servicios y en Insumos solo a owner/manager', () => {
    expect(leer('app/configuracion/precios/layout.tsx')).toContain('protegerRutaSoloAdminEnServidor()');
    const precios = leer('app/configuracion/precios/page.tsx');
    expect(precios).toContain(
      'canCalibrateCosts({ role: rolOrg, active: true, organizationId: organizacionId })'
    );
    expect(precios.match(/\{puedeImportarCatalogo && \(/g)).toHaveLength(2);
    expect(precios).toContain('{puedeImportarCatalogo && organizacionId && (');
    expect(precios.match(/<FileUp size=\{16\} aria-hidden="true" \/> Importar CSV/g)).toHaveLength(2);
    expect(precios).toContain("setImportadorCsv('servicios')");
    expect(precios).toContain("setImportadorCsv('insumos')");
    expect(precios).toContain('<ImportadorServiciosCsv');
    expect(precios).toContain('<ImportadorInsumosCsv');
  });

  it('el importador de servicios abre con plantilla y avisos de su especialidad; cerrado no pinta nada', () => {
    const base = {
      abierto: true,
      onCerrar: () => {},
      organizationId: ORG,
      serviciosExistentes: [],
    };
    const hibrido = renderToStaticMarkup(
      createElement(ImportadorServiciosCsv, {
        ...base,
        contexto: { vertical: 'hair_studio', verticalesActivas: ['hair_studio', 'nail_bar'] },
      })
    );
    expect(hibrido).toContain('role="dialog"');
    expect(hibrido).toContain('Importar servicios desde CSV');
    expect(hibrido).toContain('Descargar plantilla');
    expect(hibrido).toContain(
      'Columnas: nombre, especialidad, categoria, precio_cop, duracion_min, costo_insumos_cop.'
    );
    expect(hibrido).toContain(
      'Especialidad: Peluquería y color, Uñas y manicura. Vacía, queda en Peluquería y color.'
    );
    expect(hibrido).toContain('Hasta 300 servicios y 2 MB por archivo.');
    expect(hibrido).toContain('accept=".csv,.txt,text/csv"');

    const unas = renderToStaticMarkup(createElement(ImportadorServiciosCsv, { ...base, contexto: UNAS }));
    expect(unas).toContain(
      'Categorías de Uñas y manicura: Manicura / semipermanente, Sistemas (acrílico / gel), Pedicura / spa de pies, Retiro / mantenimiento.'
    );
    expect(
      renderToStaticMarkup(createElement(ImportadorServiciosCsv, { ...base, contexto: UNAS, abierto: false }))
    ).toBe('');
  });

  it('el importador de insumos explica presentación, costo y tipo según la especialidad', () => {
    const base = { abierto: true, onCerrar: () => {}, organizationId: ORG, insumosExistentes: [] };
    const capilar = renderToStaticMarkup(
      createElement(ImportadorInsumosCsv, { ...base, contexto: PELUQUERIA })
    );
    expect(capilar).toContain('Importar insumos desde CSV');
    expect(capilar).toContain('Columnas: nombre, marca, tipo, unidad, presentacion, costo_envase_cop.');
    expect(capilar).toContain('1 L = 1.000 ml');
    expect(capilar).toContain('se deduce del nombre');
    expect(capilar).toContain('Hasta 500 insumos y 2 MB por archivo.');
    const operativo = renderToStaticMarkup(createElement(ImportadorInsumosCsv, { ...base, contexto: UNAS }));
    expect(operativo).toContain(
      'Tipo: insumo principal, kit / desechables, preparador / solución, gel / pigmento. Vacío, queda como insumo principal.'
    );
  });

  it.each([
    'components/catalogo/ImportadorCatalogoCsv.tsx',
    'lib/catalogo/importarCsv.ts',
    'lib/catalogo/tiposInsumo.ts',
    'lib/csv/motor.ts',
    'app/configuracion/precios/page.tsx',
  ])('%s respeta la Base Neutra: sin colores retirados, violetas de IA ni sombras pesadas', (archivo) => {
    const fuente = leer(archivo);
    expect(fuente).not.toMatch(/#3B0D1E|#FAF7F5|#7C3AED|Fraunces|Comfortaa/i);
    expect(fuente).not.toMatch(/shadow-(?:xl|2xl)/);
  });
});
