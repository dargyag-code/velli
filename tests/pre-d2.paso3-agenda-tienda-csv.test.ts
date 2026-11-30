import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import VistaMensualAgenda from '@/components/agenda/VistaMensualAgenda';
import ImportadorClientesCsv from '@/components/clienta/ImportadorClientesCsv';
import { periodoIncluyeHoyBogota } from '@/lib/agenda/disponibilidad';
import {
  describirInicioPeriodoReportes,
  estaEnPeriodoReportes,
  fechaInicioPeriodoReportes,
  inicioPeriodoReportes,
} from '@/lib/reportes/periodos';
import {
  asignarFechasCierrePedidos,
  fechaCierrePedidoTienda,
  ingresoProductosPedido,
  resumirVentasTienda,
  type PedidoTiendaReporte,
} from '@/lib/reportes/tienda';
import { listarPedidosTiendaCompletados } from '@/lib/reportes/cliente';
import { tieneConsentimientoVigente } from '@/lib/consentimientos';
import { canPerformOrgAction, rolesConPermiso } from '@/lib/organizations/rbac';
import {
  BOM_UTF8,
  CONSENTIMIENTO_CLIENTES_IMPORTADOS,
  MAX_FILAS_IMPORTACION,
  analizarImportacionClientes,
  calcularEdadEnFecha,
  construirFilasNuevosClientes,
  decodificarArchivoCsv,
  detectarDelimitadorCsv,
  extraerValoresFilas,
  formatearWhatsappCliente,
  generarPlantillaCsvClientes,
  mapearColumnasAutomatico,
  normalizarWhatsappImportacion,
  parsearCsv,
  parsearEdad,
  parsearFechaNacimiento,
  validarSolicitudImportacion,
  type ValoresFilaImportacion,
} from '@/lib/clientas/importarCsv';
import {
  insertarClientesImportados,
  leerContactosClientesOrganizacion,
} from '@/lib/clientas/importarServidor';
import { POST as importarClientesCsv } from '@/app/api/clientas/importar/route';

// El endpoint de importación se prueba con la sesión y el límite de
// frecuencia simulados: sin cookies, sin red y sin Upstash.
const simulados = vi.hoisted(() => ({
  requireOrgAccess: vi.fn(),
  checkRateLimit: vi.fn(async () => ({ ok: true, remaining: 9, reset: 0 })),
}));
vi.mock('@/lib/api/auth', () => ({ requireOrgAccess: simulados.requireOrgAccess }));
vi.mock('@/lib/api/rateLimit', () => ({
  checkRateLimit: simulados.checkRateLimit,
  importarClientesLimiter: () => null,
}));
import {
  columnaLunesADomingo,
  construirGrillaMensual,
  contarCitasPorDiaBogota,
  describirDiaGrilla,
  diasDelMes,
  inicioMesYmd,
  rangoGrillaMensual,
  resumirConteoCitas,
  sumarMesesYmd,
  tituloMes,
  type CitaConteoMensual,
} from '@/lib/agenda/vistaMensual';

const RAIZ = process.cwd();

function leer(rutaRelativa: string): string {
  return readFileSync(path.join(RAIZ, rutaRelativa), 'utf8');
}

// ══════════════════════════════════════════════════════════════════════════
// #07 · Vista mensual de la agenda
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 3 · #07: grilla mensual de lunes a domingo en hora Bogotá', () => {
  it('cambia de mes y de año sin saltarse meses', () => {
    expect(inicioMesYmd('2026-11-30')).toBe('2026-11-01');
    expect(sumarMesesYmd('2026-11-30', 1)).toBe('2026-12-01');
    expect(sumarMesesYmd('2026-12-15', 1)).toBe('2027-01-01');
    expect(sumarMesesYmd('2027-01-31', -1)).toBe('2026-12-01');
    expect(sumarMesesYmd('2026-03-31', -1)).toBe('2026-02-01');
    expect(sumarMesesYmd('2026-11-30', -12)).toBe('2025-11-01');
    expect(sumarMesesYmd('2026-11-30', 14)).toBe('2028-01-01');
  });

  it('conoce la cantidad de días de cada mes, con años bisiestos', () => {
    expect(diasDelMes('2026-11-10')).toBe(30);
    expect(diasDelMes('2026-12-01')).toBe(31);
    expect(diasDelMes('2027-02-01')).toBe(28);
    expect(diasDelMes('2028-02-01')).toBe(29);
    expect(tituloMes('2026-11-30')).toBe('Noviembre 2026');
    expect(tituloMes('2027-01-01')).toBe('Enero 2027');
  });

  it('arranca cada fila en lunes y termina en domingo', () => {
    // 1 de noviembre de 2026 es domingo: la grilla arranca el lunes 26 de octubre.
    const noviembre = rangoGrillaMensual('2026-11-17');
    expect(noviembre.mesYmd).toBe('2026-11-01');
    expect(noviembre.inicioYmd).toBe('2026-10-26');
    expect(noviembre.finExclusivoYmd).toBe('2026-12-07');
    expect(noviembre.diasYmd).toHaveLength(42);
    expect(noviembre.diasMesYmd).toHaveLength(30);
    expect(noviembre.diasMesYmd[0]).toBe('2026-11-01');
    expect(noviembre.diasMesYmd[29]).toBe('2026-11-30');

    for (let i = 0; i < noviembre.diasYmd.length; i += 7) {
      expect(columnaLunesADomingo(noviembre.diasYmd[i])).toBe(0);
      expect(columnaLunesADomingo(noviembre.diasYmd[i + 6])).toBe(6);
    }
  });

  it('cruza el cambio de año con filas completas de 4 a 6 semanas', () => {
    const diciembre = rangoGrillaMensual('2026-12-01');
    expect(diciembre.inicioYmd).toBe('2026-11-30');
    expect(diciembre.diasYmd.at(-1)).toBe('2027-01-03');
    expect(diciembre.finExclusivoYmd).toBe('2027-01-04');
    expect(diciembre.diasYmd).toHaveLength(35);

    const enero = rangoGrillaMensual('2027-01-20');
    expect(enero.inicioYmd).toBe('2026-12-28');
    expect(enero.diasYmd.at(-1)).toBe('2027-01-31');

    // Febrero de 2027 empieza en lunes y termina en domingo: 4 filas exactas.
    const febrero = rangoGrillaMensual('2027-02-14');
    expect(febrero.inicioYmd).toBe('2027-02-01');
    expect(febrero.diasYmd).toHaveLength(28);
    expect(febrero.diasMesYmd).toEqual(febrero.diasYmd);
  });

  it('cuenta las citas por día de Bogotá, no por día UTC', () => {
    const citas: CitaConteoMensual[] = [
      // 22:30 del lunes 30 de noviembre en Bogotá (03:30 del 1 de diciembre en UTC).
      { startsAt: '2026-12-01T03:30:00.000Z', status: 'confirmed' },
      // Medianoche del 1 de diciembre en Bogotá.
      { startsAt: '2026-12-01T05:00:00.000Z', status: 'pending' },
      { startsAt: '2026-11-30T14:00:00.000Z', status: 'completed' },
    ];
    const conteo = contarCitasPorDiaBogota(citas);
    expect(conteo.get('2026-11-30')).toEqual({ porAtender: 1, completadas: 1 });
    expect(conteo.get('2026-12-01')).toEqual({ porAtender: 1, completadas: 0 });
  });

  it('separa por atender de completadas y no cuenta canceladas ni no asistidas', () => {
    const dia = '2026-11-18T15:00:00.000Z';
    const conteo = contarCitasPorDiaBogota([
      { startsAt: dia, status: 'pending' },
      { startsAt: dia, status: 'confirmed' },
      { startsAt: dia, status: 'in_chair' },
      { startsAt: dia, status: 'completed' },
      { startsAt: dia, status: 'cancelled' },
      { startsAt: dia, status: 'no_show' },
      { startsAt: 'no-es-fecha', status: 'confirmed' },
    ]);
    expect(conteo.get('2026-11-18')).toEqual({ porAtender: 3, completadas: 1 });
    expect(conteo.size).toBe(1);
  });

  it('arma semanas con días del mes, días vecinos y totales solo del mes', () => {
    const grilla = construirGrillaMensual({
      fechaYmd: '2026-12-10',
      hoyYmd: '2026-11-30',
      citas: [
        { startsAt: '2026-12-01T03:30:00.000Z', status: 'confirmed' }, // 30 nov (vecino)
        { startsAt: '2026-12-15T15:00:00.000Z', status: 'confirmed' },
        { startsAt: '2026-12-15T16:00:00.000Z', status: 'completed' },
        { startsAt: '2027-01-02T15:00:00.000Z', status: 'pending' }, // 2 ene (vecino)
      ],
    });

    expect(grilla.titulo).toBe('Diciembre 2026');
    expect(grilla.semanas).toHaveLength(5);
    expect(grilla.semanas.every((semana) => semana.length === 7)).toBe(true);

    const primerDia = grilla.semanas[0][0];
    expect(primerDia).toMatchObject({
      fechaYmd: '2026-11-30',
      diaMes: 30,
      enMes: false,
      esHoy: true,
      porAtender: 1,
    });

    const dia15 = grilla.semanas.flat().find((d) => d.fechaYmd === '2026-12-15');
    expect(dia15).toMatchObject({ enMes: true, porAtender: 1, completadas: 1, esHoy: false });

    // Los días vecinos muestran sus citas, pero no suman al resumen del mes.
    expect(grilla.totalPorAtender).toBe(1);
    expect(grilla.totalCompletadas).toBe(1);
  });

  it('el botón Hoy solo se apaga cuando el mes visible contiene hoy', () => {
    const ahora = new Date('2026-11-30T15:00:00.000Z');
    expect(periodoIncluyeHoyBogota(rangoGrillaMensual('2026-11-05').diasMesYmd, ahora)).toBe(true);
    // Diciembre muestra el 30 de noviembre como día vecino, pero no es su mes.
    const diciembre = rangoGrillaMensual('2026-12-05');
    expect(diciembre.diasYmd).toContain('2026-11-30');
    expect(periodoIncluyeHoyBogota(diciembre.diasMesYmd, ahora)).toBe(false);
  });

  it('describe cada día para lectores de pantalla en español neutro', () => {
    expect(
      describirDiaGrilla({ fechaYmd: '2026-11-30', porAtender: 3, completadas: 1 })
    ).toBe('Lunes 30 de noviembre: 3 por atender y 1 completada. Ver el día');
    expect(describirDiaGrilla({ fechaYmd: '2027-01-03', porAtender: 0, completadas: 0 })).toBe(
      'Domingo 3 de enero: sin citas. Ver el día'
    );
    expect(resumirConteoCitas({ porAtender: 0, completadas: 2 })).toBe('2 completadas');
  });

  it('la agenda ofrece la vista mensual con el filtro de especialista y salto a la vista diaria', () => {
    const pagina = leer('app/agenda/page.tsx');
    expect(pagina).toContain("{ key: 'mes', label: 'Vista mensual' }");
    // La grilla se alimenta de las citas ya filtradas (equipo o especialista).
    expect(pagina).toMatch(/construirGrillaMensual\(\{\s*fechaYmd: fechaBaseYmd,\s*citas: citasFiltradas\s*\}\)/);
    // "Hoy" compara contra los días del mes, no contra los días vecinos de la grilla.
    expect(pagina).toContain('periodoIncluyeHoyBogota(rangoConsulta.diasPeriodo)');
    expect(pagina).toContain('sumarMesesYmd(prev, direccion)');

    const componente = leer('components/agenda/VistaMensualAgenda.tsx');
    expect(componente).toContain('onSeleccionarDia(dia.fechaYmd)');
    expect(pagina).toMatch(/onSeleccionarDia=\{\(diaYmd\) => \{\s*setFechaBaseYmd\(diaYmd\);\s*setVista\('dia'\);/);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// #08 · Ingresos de tienda en /reportes
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 3 · #08: periodos de /reportes en hora Bogotá', () => {
  // Lunes 30 de noviembre de 2026, 10:00 a. m. en Bogotá.
  const lunesManana = new Date('2026-11-30T15:00:00.000Z');

  it('"Esta semana" arranca el lunes a las 00:00 de Bogotá (corte de nómina)', () => {
    expect(fechaInicioPeriodoReportes('semana', lunesManana)).toBe('2026-11-30');
    expect(inicioPeriodoReportes('semana', lunesManana)?.toISOString()).toBe(
      '2026-11-30T05:00:00.000Z'
    );
    // Domingo 6 de diciembre, 10:00 p. m. en Bogotá: en UTC ya es lunes 7.
    const domingoNoche = new Date('2026-12-07T03:00:00.000Z');
    expect(fechaInicioPeriodoReportes('semana', domingoNoche)).toBe('2026-11-30');
    // Domingo 29 de noviembre: la semana arrancó el lunes 23.
    expect(fechaInicioPeriodoReportes('semana', new Date('2026-11-29T20:00:00.000Z'))).toBe(
      '2026-11-23'
    );
  });

  it('"Este mes" y "30 días" cuentan días calendario de Bogotá', () => {
    // 30 de noviembre a las 10:00 p. m. en Bogotá: en UTC ya es 1 de diciembre.
    const nocheFinDeMes = new Date('2026-12-01T03:00:00.000Z');
    expect(fechaInicioPeriodoReportes('mes_actual', nocheFinDeMes)).toBe('2026-11-01');
    expect(inicioPeriodoReportes('mes_actual', nocheFinDeMes)?.toISOString()).toBe(
      '2026-11-01T05:00:00.000Z'
    );
    expect(fechaInicioPeriodoReportes('treinta_dias', lunesManana)).toBe('2026-11-01');
    expect(fechaInicioPeriodoReportes('todo', lunesManana)).toBeNull();
    expect(inicioPeriodoReportes('todo', lunesManana)).toBeNull();
  });

  it('el borde es exacto: el domingo 11:59 p. m. queda fuera de la semana nueva', () => {
    const inicio = inicioPeriodoReportes('semana', lunesManana);
    expect(estaEnPeriodoReportes('2026-11-30T05:00:00.000Z', inicio)).toBe(true);
    expect(estaEnPeriodoReportes('2026-11-30T04:59:00.000Z', inicio)).toBe(false);
    expect(estaEnPeriodoReportes('no-es-fecha', inicio)).toBe(false);
    expect(estaEnPeriodoReportes(null, inicio)).toBe(false);
    // "Todo" no filtra.
    expect(estaEnPeriodoReportes('2020-01-01T00:00:00.000Z', null)).toBe(true);
  });

  it('describe el arranque del periodo para mostrarlo junto al filtro', () => {
    expect(describirInicioPeriodoReportes('semana', lunesManana)).toBe('Desde el 30/11/2026');
    expect(describirInicioPeriodoReportes('mes_actual', lunesManana)).toBe('Desde el 01/11/2026');
    expect(describirInicioPeriodoReportes('todo', lunesManana)).toBe('Todo el historial');
  });
});

describe('Paso 3 · #08: ventas de tienda sin doble conteo', () => {
  const ahora = new Date('2026-11-30T15:00:00.000Z');
  const inicioSemana = inicioPeriodoReportes('semana', ahora);

  const pedido = (
    id: string,
    datos: Partial<PedidoTiendaReporte> & Pick<PedidoTiendaReporte, 'items'>
  ): PedidoTiendaReporte => ({
    id,
    orderCode: `VT-${id}`,
    orderType: 'product_cart',
    status: 'completed',
    createdAt: '2026-11-30T14:00:00.000Z',
    completedAt: null,
    ...datos,
  });

  const producto = (
    name: string,
    quantity: number,
    lineTotalCop: number,
    variantLabel?: string
  ) => ({
    kind: 'product' as const,
    name,
    quantity,
    lineTotalCop,
    ...(variantLabel ? { variantLabel } : {}),
  });
  const servicio = (name: string, lineTotalCop: number) => ({
    kind: 'service' as const,
    name,
    quantity: 1,
    lineTotalCop,
  });

  const pedidos: PedidoTiendaReporte[] = [
    pedido('A', {
      completedAt: '2026-11-30T16:00:00.000Z',
      items: [producto('Shampoo', 2, 60_000, '250 ml'), producto('Mascarilla', 1, 45_000)],
    }),
    // Creado el sábado anterior, cerrado el lunes: cuenta por la fecha de cierre.
    pedido('B', {
      createdAt: '2026-11-28T20:00:00.000Z',
      completedAt: '2026-11-30T13:00:00.000Z',
      items: [producto('Shampoo', 1, 30_000, '250 ml')],
    }),
    // Sin evento de cierre legible: entra por su fecha de creación.
    pedido('C', { items: [producto('Aceite', 1, 25_000)] }),
    pedido('D', {
      orderType: 'service_inquiry',
      completedAt: '2026-11-30T16:00:00.000Z',
      items: [servicio('Corte', 50_000)],
    }),
    pedido('E', { status: 'cancelled', items: [producto('Aceite', 4, 100_000)] }),
    pedido('F', { status: 'confirmed', items: [producto('Aceite', 2, 50_000)] }),
    pedido('G', { status: 'sent_to_whatsapp', items: [producto('Aceite', 1, 25_000)] }),
    // Cerrado el domingo 11:59 p. m. de Bogotá: semana anterior.
    pedido('H', {
      createdAt: '2026-11-29T20:00:00.000Z',
      completedAt: '2026-11-30T04:59:00.000Z',
      items: [producto('Aceite', 1, 25_000)],
    }),
    // Carrito mixto: la vitrina lo guarda como product_cart, pero el servicio
    // se cobra al atenderlo y no puede sumar aquí.
    pedido('I', {
      completedAt: '2026-11-30T17:00:00.000Z',
      items: [producto('Serum', 1, 20_000), servicio('Manicura', 80_000)],
    }),
  ];

  it('suma solo product_cart completados del periodo y solo sus líneas de producto', () => {
    const resumen = resumirVentasTienda(pedidos, inicioSemana);
    expect(resumen.totalCop).toBe(180_000);
    expect(resumen.cantidadPedidos).toBe(4);
    expect(resumen.unidades).toBe(6);
    expect(resumen.ticketPromedioCop).toBe(45_000);
    expect(resumen.serviciosExcluidosCop).toBe(80_000);
    expect(resumen.productos).toEqual([
      { nombre: 'Shampoo · 250 ml', unidades: 3, totalCop: 90_000 },
      { nombre: 'Mascarilla', unidades: 1, totalCop: 45_000 },
      { nombre: 'Aceite', unidades: 1, totalCop: 25_000 },
      { nombre: 'Serum', unidades: 1, totalCop: 20_000 },
    ]);
  });

  it('excluye service_inquiry, cancelados, confirmados y enviados incluso en "Todo"', () => {
    const todo = resumirVentasTienda(pedidos, null);
    // Solo se suma H (fuera de la semana); D, E, F y G nunca cuentan.
    expect(todo.totalCop).toBe(205_000);
    expect(todo.cantidadPedidos).toBe(5);
    expect(todo.serviciosExcluidosCop).toBe(80_000);
  });

  it('un periodo sin ventas devuelve ceros, sin ticket inventado', () => {
    const vacio = resumirVentasTienda(
      pedidos,
      inicioPeriodoReportes('semana', new Date('2026-12-14T15:00:00.000Z'))
    );
    expect(vacio).toEqual({
      totalCop: 0,
      cantidadPedidos: 0,
      unidades: 0,
      ticketPromedioCop: 0,
      serviciosExcluidosCop: 0,
      productos: [],
    });
  });

  it('la fecha de cierre sale de la bitácora y, si falta, de la creación', () => {
    const conCierres = asignarFechasCierrePedidos(
      [pedido('B', { items: [] }), pedido('C', { items: [] })],
      [
        { orderId: 'B', createdAt: '2026-12-01T13:00:00.000Z' },
        { orderId: 'B', createdAt: '2026-11-30T13:00:00.000Z' },
        { orderId: 'Z', createdAt: '2026-11-30T13:00:00.000Z' },
      ]
    );
    expect(conCierres[0].completedAt).toBe('2026-11-30T13:00:00.000Z');
    expect(conCierres[1].completedAt).toBeNull();
    expect(fechaCierrePedidoTienda(conCierres[1])).toBe('2026-11-30T14:00:00.000Z');
    expect(ingresoProductosPedido(pedidos[8])).toBe(20_000);
  });

  it('los ingresos de tienda no entran a la liquidación de comisiones', () => {
    const resumen = resumirVentasTienda(pedidos, inicioSemana);
    expect(Object.keys(resumen).some((clave) => /comision/i.test(clave))).toBe(false);

    const pagina = leer('app/reportes/page.tsx');
    expect(pagina).toContain('cotizacionesCobradasPeriodo: cobradasPeriodo,');
    expect(pagina).toContain(
      'const ingresosTotales = kpis.ingresosCobrados + ventasTienda.totalCop;'
    );
    expect(pagina).toContain('resumirVentasTienda(pedidosTienda, inicioPeriodo)');
    // Servicios y tienda usan el mismo corte de periodo en hora Bogotá.
    expect(pagina).toContain(
      'estaEnPeriodoReportes(c.cobradoAt || c.createdAt, inicioPeriodo)'
    );
    expect(pagina).not.toContain('fechaLimitePeriodo');
    expect(pagina).not.toContain('ahora.getFullYear(), ahora.getMonth(), 1');
  });
});

describe('Paso 3 · #08: lectura de pedidos de tienda', () => {
  type Respuesta = {
    data?: Array<Record<string, unknown>>;
    error?: { code?: string; message?: string };
  };

  function supabaseFalso(respuestas: Record<string, Respuesta>) {
    const consultas: Array<{ tabla: string; columnas: string; filtros: Array<[string, unknown]> }> =
      [];
    const cliente = {
      from(tabla: string) {
        const consulta = { tabla, columnas: '', filtros: [] as Array<[string, unknown]> };
        consultas.push(consulta);
        const builder = {
          select(columnas: string) {
            consulta.columnas = columnas;
            return builder;
          },
          eq(columna: string, valor: unknown) {
            consulta.filtros.push([columna, valor]);
            return builder;
          },
          order() {
            return builder;
          },
          range() {
            const r = respuestas[tabla] ?? {};
            return Promise.resolve({ data: r.data ?? [], error: r.error ?? null });
          },
        };
        return builder;
      },
    };
    return { cliente: cliente as unknown as SupabaseClient, consultas };
  }

  const filaPedido = {
    id: 'p1',
    order_code: 'VT-1',
    order_type: 'product_cart',
    status: 'completed',
    created_at: '2026-11-29T20:00:00.000Z',
    items_json: [
      { kind: 'product', name: 'Shampoo', variantLabel: '250 ml', quantity: 2, lineTotalCop: 60000 },
      { kind: 'service', name: 'Corte', quantity: 1, lineTotalCop: 40000 },
    ],
  };

  it('filtra en la base por organización, product_cart y completed, sin datos del cliente final', async () => {
    const { cliente, consultas } = supabaseFalso({
      public_orders: { data: [filaPedido] },
      public_order_events: {
        data: [{ order_id: 'p1', created_at: '2026-11-30T13:00:00.000Z' }],
      },
    });
    const pedidosLeidos = await listarPedidosTiendaCompletados('org-1', cliente);

    const consultaPedidos = consultas.find((c) => c.tabla === 'public_orders');
    expect(consultaPedidos?.filtros).toEqual([
      ['organization_id', 'org-1'],
      ['order_type', 'product_cart'],
      ['status', 'completed'],
    ]);
    expect(consultaPedidos?.columnas).not.toMatch(/customer_(name|phone)|notes/);

    const consultaEventos = consultas.find((c) => c.tabla === 'public_order_events');
    expect(consultaEventos?.filtros).toEqual([
      ['organization_id', 'org-1'],
      ['event_type', 'completed'],
    ]);

    expect(pedidosLeidos).toHaveLength(1);
    expect(pedidosLeidos[0].completedAt).toBe('2026-11-30T13:00:00.000Z');
    expect(ingresoProductosPedido(pedidosLeidos[0])).toBe(60_000);
  });

  it('si la bitácora no se puede leer, usa la fecha de creación sin romper el reporte', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { cliente } = supabaseFalso({
      public_orders: { data: [filaPedido] },
      public_order_events: { error: { code: '42501', message: 'permission denied' } },
    });
    const pedidosLeidos = await listarPedidosTiendaCompletados('org-1', cliente);
    expect(pedidosLeidos[0].completedAt).toBeNull();
    expect(fechaCierrePedidoTienda(pedidosLeidos[0])).toBe('2026-11-29T20:00:00.000Z');
    expect(aviso).toHaveBeenCalled();
    aviso.mockRestore();
  });

  it('sin la tabla de pedidos (entorno sin migración) devuelve una lista vacía', async () => {
    const { cliente } = supabaseFalso({ public_orders: { error: { code: '42P01' } } });
    await expect(listarPedidosTiendaCompletados('org-1', cliente)).resolves.toEqual([]);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// #02 · Importador masivo de clientes en CSV
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 3 · #02: plantilla y lectura del CSV', () => {
  it('la plantilla trae BOM UTF-8, separador ";" y las columnas acordadas', () => {
    const plantilla = generarPlantillaCsvClientes();
    expect(plantilla.startsWith(BOM_UTF8)).toBe(true);
    expect(plantilla.charCodeAt(0)).toBe(0xfeff);
    expect(plantilla).toBe('﻿nombre;whatsapp;correo;fecha_nacimiento;notas\r\n');

    const { delimitador, filas } = parsearCsv(plantilla);
    expect(delimitador).toBe(';');
    expect(filas).toEqual([['nombre', 'whatsapp', 'correo', 'fecha_nacimiento', 'notas']]);
    expect(mapearColumnasAutomatico(filas[0])).toEqual({
      nombre: 0,
      whatsapp: 1,
      correo: 2,
      fecha_nacimiento: 3,
      notas: 4,
    });
  });

  it('lee archivos separados por coma y por punto y coma', () => {
    expect(parsearCsv('nombre,whatsapp\nAna,3001234567\n')).toEqual({
      delimitador: ',',
      filas: [
        ['nombre', 'whatsapp'],
        ['Ana', '3001234567'],
      ],
    });
    // Excel en español: ";" como separador y comas dentro de las notas.
    const excel = 'nombre;notas\r\nAna;Prefiere tonos fríos, sin amoníaco\r\n';
    expect(detectarDelimitadorCsv(excel)).toBe(';');
    expect(parsearCsv(excel).filas[1]).toEqual(['Ana', 'Prefiere tonos fríos, sin amoníaco']);
    expect(detectarDelimitadorCsv('nombre\twhatsapp\nAna\t300')).toBe('\t');
  });

  it('quita el BOM y respeta comillas escapadas, separadores y saltos de línea entre comillas', () => {
    const texto =
      '﻿nombre;notas;correo\r\n"Pérez; Ana";"Dijo ""hola"" y se fue";"ana@correo.co"\r\n' +
      'Bea;"línea 1\r\nlínea 2";\r\n';
    const { filas } = parsearCsv(texto);
    expect(filas[0][0]).toBe('nombre');
    expect(filas[1]).toEqual(['Pérez; Ana', 'Dijo "hola" y se fue', 'ana@correo.co']);
    expect(filas[2]).toEqual(['Bea', 'línea 1\r\nlínea 2', '']);
  });

  it('omite filas vacías y de solo separadores, con finales CRLF, LF o CR', () => {
    const { filas } = parsearCsv('nombre;whatsapp\r\n\r\n;;\rAna;300\nBea;310');
    expect(filas).toEqual([
      ['nombre', 'whatsapp'],
      ['Ana', '300'],
      ['Bea', '310'],
    ]);
  });

  it('lee bien tildes y eñes en UTF-8 con BOM y en el CSV clásico de Excel (Windows-1252)', () => {
    const utf8 = new TextEncoder().encode('﻿nombre;notas\r\nPeña;Muñoz');
    expect(decodificarArchivoCsv(utf8)).toEqual({
      texto: 'nombre;notas\r\nPeña;Muñoz',
      codificacion: 'utf-8',
    });

    // "Peña;Muñoz" en Windows-1252: ñ = 0xF1 (no es UTF-8 válido).
    const windows1252 = new Uint8Array([
      0x50, 0x65, 0xf1, 0x61, 0x3b, 0x4d, 0x75, 0xf1, 0x6f, 0x7a,
    ]);
    expect(decodificarArchivoCsv(windows1252)).toEqual({
      texto: 'Peña;Muñoz',
      codificacion: 'windows-1252',
    });
  });

  it('mapea encabezados en español aunque tengan tildes, guiones o mayúsculas', () => {
    expect(
      mapearColumnasAutomatico([
        'Nombre completo',
        'Apellidos',
        'Teléfono celular',
        'E-mail',
        'Fecha de nacimiento',
        'Edad',
        'Observaciones',
      ])
    ).toEqual({
      nombre: 0,
      apellido: 1,
      whatsapp: 2,
      correo: 3,
      fecha_nacimiento: 4,
      edad: 5,
      notas: 6,
    });
    // Columnas desconocidas quedan sin mapear para elegirlas a mano.
    expect(mapearColumnasAutomatico(['Cliente', 'Dato raro'])).toEqual({ nombre: 0 });
  });

  it('extrae los valores de cada fila según el mapeo elegido', () => {
    const valores = extraerValoresFilas(
      [
        ['Ana', 'x', '3001234567'],
        ['Bea'],
      ],
      { nombre: 0, whatsapp: 2 }
    );
    expect(valores).toEqual([{ nombre: 'Ana', whatsapp: '3001234567' }, { nombre: 'Bea' }]);
  });
});

describe('Paso 3 · #02: WhatsApp +57, duplicados y fecha de nacimiento', () => {
  const HOY = '2026-11-30';

  it('normaliza el WhatsApp a +57 sin importar espacios, guiones ni prefijos', () => {
    for (const escrito of [
      '+57 300 123 4567',
      '300-123-4567',
      '(300) 123 4567',
      '573001234567',
      '0057 3001234567',
      '(+57) 300.123.4567',
    ]) {
      expect(normalizarWhatsappImportacion(escrito)).toBe('573001234567');
    }
    expect(formatearWhatsappCliente('573001234567')).toBe('+57 300 123 4567');
    expect(formatearWhatsappCliente('576012345678')).toBe('+57 601 234 5678');
    expect(formatearWhatsappCliente('5215512345678')).toBe('+5215512345678');
    // Excel en notación científica o números cortos no son WhatsApp válidos.
    expect(normalizarWhatsappImportacion('3.00123E+09')).toBeNull();
    expect(normalizarWhatsappImportacion('12345')).toBeNull();
  });

  it('detecta duplicados dentro del archivo y contra los clientes de la organización', () => {
    const analisis = analizarImportacionClientes({
      hoyYmd: HOY,
      existentes: [{ telefono: '300 123 4567' }, { telefono: null, email: 'ana@correo.co' }],
      filas: [
        { nombre: 'Ana', whatsapp: '+57 300 123 4567' },
        { nombre: 'Bea', whatsapp: '310 555 0000' },
        { nombre: 'Bea otra vez', whatsapp: '3105550000' },
        { nombre: 'Carla', correo: 'ANA@correo.co' },
        { nombre: 'Dana' },
        { nombre: ' ', whatsapp: '3201112233' },
        { nombre: 'Eva', whatsapp: '12345' },
      ],
    });

    expect(analisis.filas.map((f) => [f.numeroFila, f.estado])).toEqual([
      [2, 'duplicada'],
      [3, 'valida'],
      [4, 'duplicada'],
      [5, 'duplicada'],
      [6, 'advertencia'],
      [7, 'error'],
      [8, 'error'],
    ]);
    expect(analisis.filas[0].mensajes).toEqual(['Ya hay un cliente con este WhatsApp']);
    expect(analisis.filas[2].mensajes).toEqual(['WhatsApp repetido en la fila 3']);
    expect(analisis.filas[3].mensajes).toEqual(['Ya hay un cliente con este correo']);
    expect(analisis.filas[4].mensajes).toEqual([
      'Sin WhatsApp ni correo: no se pudo comprobar si ya existe',
    ]);
    expect(analisis.filas[5].mensajes).toEqual(['Falta el nombre']);
    expect(analisis.filas[6].mensajes).toEqual(['WhatsApp no válido: 12345']);

    expect(analisis.resumen).toEqual({
      total: 7,
      validas: 1,
      advertencias: 1,
      duplicadas: 3,
      errores: 2,
      importables: 2,
    });
    expect(analisis.clientes.map((c) => [c.nombre, c.telefono])).toEqual([
      ['Bea', '+57 310 555 0000'],
      ['Dana', null],
    ]);
  });

  it('calcula la edad desde fecha_nacimiento y deja "Cumpleaños: DD/MM" al final de las notas', () => {
    const { clientes, filas } = analizarImportacionClientes({
      hoyYmd: HOY,
      existentes: [],
      filas: [
        {
          nombre: 'Ana',
          apellido: 'Pérez',
          whatsapp: '3001234567',
          correo: ' Ana@Correo.co ',
          fecha_nacimiento: '15/03/1990',
          notas: 'Prefiere tonos fríos',
        },
        { nombre: 'Bea', whatsapp: '3101234567', fecha_nacimiento: '1990-12-31' },
        { nombre: 'Carla', whatsapp: '3201234567', fecha_nacimiento: '31/02/1990', edad: '40' },
        { nombre: 'Dana', whatsapp: '3151234567', edad: '35 años', correo: 'no-es-correo' },
      ],
    });

    expect(clientes[0]).toEqual({
      nombre: 'Ana Pérez',
      telefono: '+57 300 123 4567',
      email: 'ana@correo.co',
      edad: 36,
      notas: 'Prefiere tonos fríos · Cumpleaños: 15/03',
    });
    // Aún no cumple en 2026: 35 años; sin notas, solo el cumpleaños.
    expect(clientes[1]).toMatchObject({ edad: 35, notas: 'Cumpleaños: 31/12' });
    // Fecha imposible: se omite con advertencia y se usa la edad escrita.
    expect(clientes[2]).toMatchObject({ edad: 40, notas: null });
    expect(filas[2].estado).toBe('advertencia');
    expect(filas[2].mensajes).toEqual(['Fecha de nacimiento no válida, se omite: 31/02/1990']);
    expect(clientes[3]).toMatchObject({ edad: 35, email: null });
    expect(filas[3].mensajes).toEqual(['Correo no válido, se omite: no-es-correo']);
  });

  it('acepta los formatos de fecha de Excel y rechaza fechas imposibles o futuras', () => {
    expect(parsearFechaNacimiento('15/03/1990', HOY)).toBe('1990-03-15');
    expect(parsearFechaNacimiento('5-3-1990', HOY)).toBe('1990-03-05');
    expect(parsearFechaNacimiento('15.03.1990', HOY)).toBe('1990-03-15');
    expect(parsearFechaNacimiento('1990/03/15', HOY)).toBe('1990-03-15');
    expect(parsearFechaNacimiento('15/03/1990 0:00', HOY)).toBe('1990-03-15');
    expect(parsearFechaNacimiento('15/03/90', HOY)).toBe('1990-03-15');
    expect(parsearFechaNacimiento('15/03/05', HOY)).toBe('2005-03-15');
    expect(parsearFechaNacimiento('29/02/2024', HOY)).toBe('2024-02-29');
    expect(parsearFechaNacimiento('29/02/2023', HOY)).toBeNull();
    expect(parsearFechaNacimiento('13/13/1990', HOY)).toBeNull();
    expect(parsearFechaNacimiento('01/12/2026', HOY)).toBeNull();
    expect(parsearFechaNacimiento('01/01/1890', HOY)).toBeNull();
    expect(parsearFechaNacimiento('marzo 1990', HOY)).toBeNull();

    expect(calcularEdadEnFecha('2000-11-30', HOY)).toBe(26);
    expect(calcularEdadEnFecha('2000-12-01', HOY)).toBe(25);
    expect(parsearEdad('35')).toBe(35);
    expect(parsearEdad('35.0')).toBe(35);
    expect(parsearEdad('35 años')).toBe(35);
    expect(parsearEdad('200')).toBeNull();
    expect(parsearEdad('treinta')).toBeNull();
  });
});

describe('Paso 3 · #02: consentimiento pendiente e inserción solo de clientes nuevos', () => {
  const ORG = '11111111-2222-4333-8444-555555555555';

  it('los clientes importados quedan con el consentimiento pendiente (sin firmas)', () => {
    expect(CONSENTIMIENTO_CLIENTES_IMPORTADOS).toBe('pendiente');
    const { clientes } = analizarImportacionClientes({
      hoyYmd: '2026-11-30',
      existentes: [],
      filas: [{ nombre: 'Ana', whatsapp: '3001234567', notas: 'Piel sensible' }],
    });
    const filas = construirFilasNuevosClientes(clientes, { userId: 'user-1', organizationId: ORG });
    expect(filas).toEqual([
      {
        user_id: 'user-1',
        organization_id: ORG,
        nombre: 'Ana',
        telefono: '+57 300 123 4567',
        email: null,
        edad: 0,
        medicamentos: 'Piel sensible',
        total_visitas: 0,
      },
    ]);
    // Sin id (lo genera la base) ni campos de firma.
    expect(Object.keys(filas[0]).some((clave) => /^id$|consent|firma/i.test(clave))).toBe(false);
    // Sin firmas registradas, ninguna autorización está vigente.
    expect(tieneConsentimientoVigente([], 'consentimiento_imagenes')).toBe(false);
    expect(tieneConsentimientoVigente([], 'consentimiento_quimico')).toBe(false);
  });

  it('valida la solicitud: organización UUID, de 1 a 1.000 filas y solo campos conocidos', () => {
    expect(validarSolicitudImportacion(null)).toEqual({ ok: false, error: 'Solicitud inválida' });
    expect(validarSolicitudImportacion({ organizationId: 'org-1', filas: [{}] })).toEqual({
      ok: false,
      error: 'Organización inválida',
    });
    expect(validarSolicitudImportacion({ organizationId: ORG, filas: [] }).ok).toBe(false);
    const demasiadas = Array.from({ length: MAX_FILAS_IMPORTACION + 1 }, () => ({ nombre: 'A' }));
    expect(validarSolicitudImportacion({ organizationId: ORG, filas: demasiadas }).ok).toBe(false);

    const validada = validarSolicitudImportacion({
      organizationId: ORG,
      filas: [
        {
          nombre: 'Ana',
          whatsapp: 3001234567,
          organization_id: 'otra-organizacion',
          id: 'forzado',
          consentimiento: 'firmado',
        },
      ],
    });
    expect(validada).toEqual({ ok: true, organizationId: ORG, filas: [{ nombre: 'Ana' }] });
  });

  it('solo owner y manager pueden importar clientes', () => {
    expect(rolesConPermiso('clients:import')).toEqual(['owner', 'manager']);
    expect(canPerformOrgAction({ role: 'owner', active: true }, 'clients:import')).toBe(true);
    expect(canPerformOrgAction({ role: 'manager', active: true }, 'clients:import')).toBe(true);
    expect(canPerformOrgAction({ role: 'specialist', active: true }, 'clients:import')).toBe(false);
    expect(canPerformOrgAction({ role: 'owner', active: false }, 'clients:import')).toBe(false);
  });

  it('lee los contactos existentes de la organización e inserta en una sola sentencia', async () => {
    const consultas: Array<[string, unknown]> = [];
    const insertadas: unknown[][] = [];
    const supabase = {
      from: () => {
        const builder = {
          select: () => builder,
          eq: (columna: string, valor: unknown) => {
            consultas.push([columna, valor]);
            return builder;
          },
          order: () => builder,
          range: () =>
            Promise.resolve({ data: [{ telefono: '3001234567', email: null }], error: null }),
          insert: (filas: unknown[]) => {
            insertadas.push(filas);
            return {
              select: () =>
                Promise.resolve({ data: filas.map((_, i) => ({ id: `n${i}` })), error: null }),
            };
          },
        };
        return builder;
      },
    } as unknown as SupabaseClient;

    await expect(leerContactosClientesOrganizacion(supabase, ORG)).resolves.toEqual([
      { telefono: '3001234567', email: null },
    ]);
    expect(consultas).toEqual([['organization_id', ORG]]);

    const filas = construirFilasNuevosClientes(
      [
        { nombre: 'Ana', telefono: null, email: null, edad: 0, notas: null },
        { nombre: 'Bea', telefono: null, email: null, edad: 0, notas: null },
      ],
      { userId: 'user-1', organizationId: ORG }
    );
    await expect(insertarClientesImportados(supabase, filas)).resolves.toBe(2);
    expect(insertadas).toHaveLength(1);
    await expect(insertarClientesImportados(supabase, [])).resolves.toBe(0);
    expect(insertadas).toHaveLength(1);
  });
});

describe('Paso 3 · #02: endpoint POST /api/clientas/importar', () => {
  const ORG = '11111111-2222-4333-8444-555555555555';

  function solicitud(cuerpo: unknown): Request {
    return new Request('http://localhost/api/clientas/importar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
  }

  function supabaseSesion(existentes: Array<Record<string, unknown>>) {
    const insertadas: Array<Array<Record<string, unknown>>> = [];
    const cliente = {
      from: (tabla: string) => {
        const builder = {
          select: () => builder,
          eq: () => builder,
          order: () => builder,
          range: () => Promise.resolve({ data: tabla === 'clientas' ? existentes : [], error: null }),
          insert: (filas: Array<Record<string, unknown>>) => {
            insertadas.push(filas);
            return {
              select: () =>
                Promise.resolve({ data: filas.map((_, i) => ({ id: `n${i}` })), error: null }),
            };
          },
        };
        return builder;
      },
    };
    return { cliente, insertadas };
  }

  it('un especialista recibe 403 y no se inserta nada', async () => {
    simulados.requireOrgAccess.mockResolvedValueOnce({
      response: Response.json({ error: 'Sin permisos suficientes en esta organización' }, { status: 403 }),
    });
    const respuesta = await importarClientesCsv(
      solicitud({ organizationId: ORG, filas: [{ nombre: 'Ana', whatsapp: '3001234567' }] })
    );
    expect(respuesta.status).toBe(403);
    expect(simulados.requireOrgAccess).toHaveBeenLastCalledWith({
      organizationId: ORG,
      allowedRoles: ['owner', 'manager'],
    });
  });

  it('rechaza solicitudes inválidas antes de consultar la sesión', async () => {
    simulados.requireOrgAccess.mockClear();
    const sinOrg = await importarClientesCsv(solicitud({ filas: [{ nombre: 'Ana' }] }));
    expect(sinOrg.status).toBe(400);
    const roto = await importarClientesCsv(
      new Request('http://localhost/api/clientas/importar', { method: 'POST', body: '{no es json' })
    );
    expect(roto.status).toBe(400);
    expect(simulados.requireOrgAccess).not.toHaveBeenCalled();
  });

  it('revalida en el servidor e inserta solo clientes nuevos en la organización de la sesión', async () => {
    const { cliente, insertadas } = supabaseSesion([{ telefono: '+57 300 123 4567', email: null }]);
    simulados.requireOrgAccess.mockResolvedValueOnce({
      user: { id: 'user-1' },
      supabase: cliente,
      membership: { organizationId: ORG, role: 'manager', active: true },
    });

    const filas: Array<ValoresFilaImportacion & Record<string, unknown>> = [
      { nombre: 'Ana', whatsapp: '3001234567' }, // ya existe
      { nombre: 'Bea', whatsapp: '310 555 0000', organization_id: 'otra-organizacion' },
      { nombre: 'Bea', whatsapp: '3105550000' }, // repetida en el archivo
      { nombre: '', whatsapp: '3201112233' }, // sin nombre
    ];
    const respuesta = await importarClientesCsv(solicitud({ organizationId: ORG, filas }));
    expect(respuesta.status).toBe(201);
    expect(respuesta.headers.get('Cache-Control')).toContain('no-store');

    const json = (await respuesta.json()) as Record<string, unknown>;
    expect(json).toMatchObject({
      ok: true,
      insertados: 1,
      consentimiento: 'pendiente',
      resumen: { total: 4, validas: 1, duplicadas: 2, errores: 1, importables: 1 },
    });

    expect(insertadas).toHaveLength(1);
    expect(insertadas[0]).toEqual([
      {
        user_id: 'user-1',
        organization_id: ORG,
        nombre: 'Bea',
        telefono: '+57 310 555 0000',
        email: null,
        edad: 0,
        medicamentos: null,
        total_visitas: 0,
      },
    ]);
    expect(simulados.checkRateLimit).toHaveBeenCalledWith(null, 'importar_clientes:user-1');
  });

  it('el endpoint usa la sesión del usuario: nunca service_role ni firmas de consentimiento', () => {
    const ruta = leer('app/api/clientas/importar/route.ts');
    expect(ruta).toContain("allowedRoles: rolesConPermiso('clients:import')");
    expect(ruta).toContain('checkRateLimit(importarClientesLimiter()');
    expect(ruta).toContain('analizarImportacionClientes({');
    // Ni el cliente admin (service_role) ni la tabla de firmas.
    expect(ruta).not.toMatch(/createAdminClient|lib\/supabase\/admin|consentimientos_clienta/);
    expect(leer('lib/clientas/importarServidor.ts')).not.toMatch(
      /createAdminClient|lib\/supabase\/admin/
    );
  });

  it('el botón Importar CSV aparece en Clientes y en Respaldo solo con el permiso', () => {
    const clientes = leer('app/clientas/page.tsx');
    expect(clientes).toContain("'clients:import'");
    expect(clientes).toMatch(/\{puedeImportar && \(\s*<Btn/);
    expect(clientes).toContain('Importar CSV');

    const configuracion = leer('app/configuracion/page.tsx');
    expect(configuracion).toContain("'clients:import'");
    expect(configuracion).toMatch(/\{puedeImportarClientes && \(\s*<RowVelvet/);
    expect(configuracion).toContain('title="Importar clientes desde CSV"');
  });
});

// ══════════════════════════════════════════════════════════════════════════
// Interfaz del Paso 3 · render y Base Neutra Veli
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 3 · interfaz: render de los componentes nuevos en Base Neutra', () => {
  it('la grilla mensual pinta lunes a domingo, un botón por día y marca hoy', () => {
    const grilla = construirGrillaMensual({
      fechaYmd: '2026-11-10',
      hoyYmd: '2026-11-30',
      citas: [
        { startsAt: '2026-11-30T15:00:00.000Z', status: 'confirmed' },
        { startsAt: '2026-11-30T16:00:00.000Z', status: 'completed' },
      ],
    });
    const html = renderToStaticMarkup(
      createElement(VistaMensualAgenda, { grilla, onSeleccionarDia: () => {} })
    );

    const encabezados = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((dia) =>
      html.indexOf(`>${dia}</span>`)
    );
    expect(encabezados.every((posicion) => posicion > 0)).toBe(true);
    expect([...encabezados].sort((a, b) => a - b)).toEqual(encabezados);
    expect(html.match(/<button/g)).toHaveLength(42);
    expect(html).toContain(
      'aria-label="Lunes 30 de noviembre: 1 por atender y 1 completada. Ver el día" aria-current="date"'
    );
    expect(html).toContain('Noviembre 2026:</span> 1 por atender y 1 completada');
  });

  it('el importador abre en el paso de archivo con plantilla y avisos, y cerrado no pinta nada', () => {
    const props = {
      abierto: true,
      onCerrar: () => {},
      organizationId: '11111111-2222-4333-8444-555555555555',
      clientesExistentes: [],
    };
    const html = renderToStaticMarkup(createElement(ImportadorClientesCsv, props));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Importar clientes desde CSV');
    expect(html).toContain('Descargar plantilla');
    expect(html).toContain('nombre, whatsapp, correo, fecha_nacimiento, notas');
    expect(html).toContain('consentimiento pendiente');
    expect(html).toContain('accept=".csv,.txt,text/csv"');

    expect(
      renderToStaticMarkup(createElement(ImportadorClientesCsv, { ...props, abierto: false }))
    ).toBe('');
  });

  it.each([
    'components/agenda/VistaMensualAgenda.tsx',
    'components/clienta/ImportadorClientesCsv.tsx',
    'app/agenda/page.tsx',
    'app/reportes/page.tsx',
    'app/clientas/page.tsx',
    'lib/agenda/vistaMensual.ts',
    'lib/reportes/tienda.ts',
    'lib/clientas/importarCsv.ts',
  ])('%s no usa colores retirados, violetas de IA ni sombras pesadas', (archivo) => {
    const fuente = leer(archivo);
    expect(fuente).not.toMatch(/#3B0D1E|#FAF7F5|#7C3AED|Fraunces|Comfortaa/i);
    expect(fuente).not.toMatch(/shadow-(?:xl|2xl)/);
  });
});
