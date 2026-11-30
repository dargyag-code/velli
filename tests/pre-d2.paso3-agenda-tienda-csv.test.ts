import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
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
