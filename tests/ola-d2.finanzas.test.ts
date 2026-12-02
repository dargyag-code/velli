import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({
  usePathname: () => '/reportes',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

import {
  describirRangoPeriodoReportes,
  inicioPeriodoReportes,
} from '@/lib/reportes/periodos';
import {
  pedidosTiendaDelPeriodo,
  resumirVentasTienda,
  type PedidoTiendaReporte,
} from '@/lib/reportes/tienda';
import {
  PESTANAS_FINANZAS,
  construirEvolucionIngresos,
  construirTopVentas,
  escalaGraficaCop,
  formatearCopCompacto,
  formatearFechaCorta,
  inicialesNombre,
  liquidacionesDelPeriodo,
  resolverPestanaFinanzas,
} from '@/lib/reportes/finanzas';
import {
  calcularMadurezDatosNegocio,
  resumirInsumosVerificados,
  type ProductoMadurezSnapshot,
} from '@/lib/datos/madurezDatos';

const RAIZ = process.cwd();
const leer = (ruta: string) => readFileSync(path.join(RAIZ, ruta), 'utf8');

/** 1 dic 2026, 21:00 en Bogotá (UTC−5). */
const AHORA = new Date('2026-12-02T02:00:00.000Z');

// ══════════════════════════════════════════════════════════════════════════
// 1. Periodo, pestañas y tienda
// ══════════════════════════════════════════════════════════════════════════

describe('Finanzas · periodo y pestañas', () => {
  it('describe el rango del periodo en hora Bogotá como en Figma', () => {
    expect(describirRangoPeriodoReportes('treinta_dias', AHORA)).toBe('02 nov – 01 dic 2026');
    expect(describirRangoPeriodoReportes('mes_actual', AHORA)).toBe('01 dic 2026');
    expect(describirRangoPeriodoReportes('semana', AHORA)).toBe('30 nov – 01 dic 2026');
    expect(describirRangoPeriodoReportes('todo', AHORA)).toBe('Todo el historial');
    // Cambio de año: el año va en los dos extremos.
    expect(describirRangoPeriodoReportes('treinta_dias', new Date('2027-01-10T15:00:00Z'))).toBe(
      '12 dic 2026 – 10 ene 2027'
    );
  });

  it('las 4 pestañas en el orden de Figma y ?pestana= desconocida abre el Resumen', () => {
    expect(PESTANAS_FINANZAS.map((p) => p.label)).toEqual([
      'Resumen',
      'Servicios y tienda',
      'Equipo y nómina',
      'Insumos y rentabilidad',
    ]);
    expect(resolverPestanaFinanzas('equipo')).toBe('equipo');
    expect(resolverPestanaFinanzas('insumos')).toBe('insumos');
    expect(resolverPestanaFinanzas('cualquiera')).toBe('resumen');
    expect(resolverPestanaFinanzas(null)).toBe('resumen');
  });

  it('pedidos de tienda del periodo: solo productos y la misma suma que resumirVentasTienda', () => {
    const pedidos: PedidoTiendaReporte[] = [
      {
        id: 'p1',
        orderCode: 'VT-1',
        orderType: 'product_cart',
        status: 'completed',
        createdAt: '2026-11-25T15:00:00.000Z',
        items: [
          { kind: 'product', name: 'Aceite', variantLabel: '30 ml', quantity: 2, lineTotalCop: 120_000 },
          { kind: 'service', name: 'Manicura rusa', quantity: 1, lineTotalCop: 40_000 },
        ],
      },
      {
        id: 'p2',
        orderCode: 'VT-2',
        orderType: 'product_cart',
        status: 'completed',
        createdAt: '2026-11-28T15:00:00.000Z',
        items: [{ kind: 'service', name: 'Solo servicio', quantity: 1, lineTotalCop: 50_000 }],
      },
      {
        id: 'p3',
        orderCode: 'VT-3',
        orderType: 'product_cart',
        status: 'completed',
        createdAt: '2026-10-01T15:00:00.000Z',
        items: [{ kind: 'product', name: 'Lima', quantity: 1, lineTotalCop: 20_000 }],
      },
      {
        id: 'p4',
        orderCode: 'VT-4',
        orderType: 'service_inquiry',
        status: 'completed',
        createdAt: '2026-11-29T15:00:00.000Z',
        items: [{ kind: 'product', name: 'No cuenta', quantity: 1, lineTotalCop: 99_000 }],
      },
    ];
    const inicio = inicioPeriodoReportes('treinta_dias', AHORA);
    const delPeriodo = pedidosTiendaDelPeriodo(pedidos, inicio);
    expect(delPeriodo).toEqual([
      {
        id: 'p1',
        orderCode: 'VT-1',
        fechaIso: '2026-11-25T15:00:00.000Z',
        productos: ['Aceite · 30 ml'],
        unidades: 2,
        totalCop: 120_000,
      },
    ]);
    const resumen = resumirVentasTienda(pedidos, inicio);
    expect(delPeriodo.reduce((s, p) => s + p.totalCop, 0)).toBe(resumen.totalCop);
    expect(delPeriodo).toHaveLength(resumen.cantidadPedidos);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 2. Evolución de ingresos y top de ventas
// ══════════════════════════════════════════════════════════════════════════

describe('Finanzas · evolución de ingresos', () => {
  const MOVIMIENTOS = [
    { fechaIso: '2026-11-02T15:00:00.000Z', montoCop: 180_000 },
    { fechaIso: '2026-11-19T20:00:00.000Z', montoCop: 330_000 },
    // 30 nov 23:30 en Bogotá = 1 dic en UTC: cuenta el día de Bogotá.
    { fechaIso: '2026-12-01T04:30:00.000Z', montoCop: 120_000 },
    { fechaIso: '2026-12-01', montoCop: 60_000 },
    { fechaIso: 'fecha rota', montoCop: 10_000 },
  ];

  it('30 días: 6 tramos de 5 días que terminan hoy y suman el total del periodo', () => {
    const evolucion = construirEvolucionIngresos('treinta_dias', MOVIMIENTOS, AHORA);
    expect(evolucion.tramos.map((t) => t.etiqueta)).toEqual([
      '02–06',
      '07–11',
      '12–16',
      '17–21',
      '22–26',
      '27–01',
    ]);
    expect(evolucion.tramos.map((t) => t.totalCop)).toEqual([180_000, 0, 0, 330_000, 0, 190_000]);
    expect(evolucion.totalCop).toBe(700_000);
    expect(evolucion.tramos.reduce((s, t) => s + t.totalCop, 0)).toBe(evolucion.totalCop);
    expect(evolucion.indicePico).toBe(3);
    expect(evolucion.escalaCop).toBe(350_000);
  });

  it('semana de lunes a domingo, mes en tramos de 5 días hasta fin de mes y meses en Todo', () => {
    const semana = construirEvolucionIngresos('semana', [], AHORA);
    expect(semana.tramos.map((t) => t.etiqueta)).toEqual([
      'lun 30',
      'mar 01',
      'mié 02',
      'jue 03',
      'vie 04',
      'sáb 05',
      'dom 06',
    ]);
    expect(semana.indicePico).toBeNull();
    expect(semana.escalaCop).toBe(0);

    const febrero = construirEvolucionIngresos('mes_actual', [], new Date('2027-02-10T15:00:00Z'));
    expect(febrero.tramos.map((t) => t.etiqueta)).toEqual([
      '01–05',
      '06–10',
      '11–15',
      '16–20',
      '21–25',
      '26–28',
    ]);

    const todo = construirEvolucionIngresos(
      'todo',
      [
        { fechaIso: '2025-03-10T15:00:00.000Z', montoCop: 50_000 },
        { fechaIso: '2026-11-10T15:00:00.000Z', montoCop: 70_000 },
      ],
      AHORA
    );
    // Máximo 12 meses: lo más antiguo se suma al primero, marcado con «≤».
    expect(todo.tramos).toHaveLength(12);
    expect(todo.tramos[0].etiqueta).toBe('≤ ene');
    expect(todo.tramos[0].totalCop).toBe(50_000);
    expect(todo.tramos.at(-1)?.etiqueta).toBe('dic');
    expect(todo.totalCop).toBe(120_000);

    const pocoHistorial = construirEvolucionIngresos(
      'todo',
      [{ fechaIso: '2026-11-10T15:00:00.000Z', montoCop: 70_000 }],
      AHORA
    );
    expect(pocoHistorial.tramos.map((t) => t.etiqueta)).toEqual(['jul', 'ago', 'sep', 'oct', 'nov', 'dic']);
  });

  it('eje con tope redondo y montos cortos', () => {
    expect(escalaGraficaCop(330_000)).toBe(350_000);
    expect(escalaGraficaCop(1_490_000)).toBe(1_500_000);
    expect(escalaGraficaCop(45_000)).toBe(45_000);
    expect(escalaGraficaCop(0)).toBe(0);
    expect(formatearCopCompacto(950)).toBe('$950');
    expect(formatearCopCompacto(350_000)).toBe('$350 mil');
    expect(formatearCopCompacto(175_000)).toBe('$175 mil');
    expect(formatearCopCompacto(1_370_000)).toBe('$1,4 M');
    expect(formatearCopCompacto(0)).toBe('$0');
  });

  it('top 5 junta servicios y productos de mayor a menor, sin los que no facturan', () => {
    const top = construirTopVentas(
      [
        { servicioNombre: 'Uñas Press-On / Soft Gel', totalFacturado: 600_000 },
        { servicioNombre: 'Kapping', totalFacturado: 320_000 },
        { servicioNombre: 'Diseño de cejas', totalFacturado: 150_000 },
        { servicioNombre: 'Manicura tradicional', totalFacturado: 120_000 },
        { servicioNombre: 'Sin cobro', totalFacturado: 0 },
      ],
      [
        { nombre: 'Aceite de cuidado', totalCop: 180_000 },
        { nombre: 'Lima', totalCop: 150_000 },
      ]
    );
    expect(top.map((i) => [i.nombre, i.tipo])).toEqual([
      ['Uñas Press-On / Soft Gel', 'servicio'],
      ['Kapping', 'servicio'],
      ['Aceite de cuidado', 'tienda'],
      // Empate: primero el servicio.
      ['Diseño de cejas', 'servicio'],
      ['Lima', 'tienda'],
    ]);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 3. Equipo y nómina · Insumos
// ══════════════════════════════════════════════════════════════════════════

describe('Finanzas · equipo, liquidaciones e insumos verificados', () => {
  it('iniciales del avatar y fecha corta en hora Bogotá', () => {
    expect(inicialesNombre('Keila')).toBe('K');
    expect(inicialesNombre('Especialista principal')).toBe('EP');
    expect(inicialesNombre('  maría  josé torres ')).toBe('MJ');
    expect(inicialesNombre('')).toBe('?');
    expect(formatearFechaCorta('2026-11-27T15:00:00.000Z')).toBe('27 nov 2026');
    expect(formatearFechaCorta('2026-12-01T03:00:00.000Z')).toBe('30 nov 2026');
  });

  it('liquidaciones del periodo: sin anuladas, de la más reciente a la más antigua', () => {
    const { registros, totalCop } = liquidacionesDelPeriodo(
      [
        { id: 'a', estilistaId: 'e1', estado: 'pagada', totalComisionCop: 116_400, pagadoEn: '2026-11-27T15:00:00Z', createdAt: '2026-11-27T15:00:00Z' },
        { id: 'b', estilistaId: 'e2', estado: 'pagada', totalComisionCop: 26_100, pagadoEn: null, createdAt: '2026-11-28T15:00:00Z' },
        { id: 'c', estilistaId: 'e1', estado: 'anulada', totalComisionCop: 99_000, createdAt: '2026-11-29T15:00:00Z' },
        { id: 'd', estilistaId: 'e1', estado: 'pagada', totalComisionCop: 50_000, pagadoEn: '2026-09-01T15:00:00Z', createdAt: '2026-09-01T15:00:00Z' },
        { id: 'e', estilistaId: 'zz', estado: 'pendiente', totalComisionCop: 1_000, createdAt: '2026-11-30T15:00:00Z' },
      ],
      [
        { id: 'e1', nombre: 'Keila' },
        { id: 'e2', nombre: 'Especialista principal' },
      ],
      inicioPeriodoReportes('treinta_dias', AHORA)
    );
    expect(registros.map((r) => [r.id, r.especialista, r.estado])).toEqual([
      ['e', 'Especialista', 'pendiente'],
      ['b', 'Especialista principal', 'pagada'],
      ['a', 'Keila', 'pagada'],
    ]);
    expect(totalCop).toBe(143_500);
  });

  it('«Costos de insumos verificados» cuenta igual que la dimensión de madurez', () => {
    const reciente = '2026-11-20T15:00:00.000Z';
    const productos: ProductoMadurezSnapshot[] = [
      { id: '1', activo: true, precioCompraCop: 40_000, presentacionCantidad: 100, precioActualizadoAt: reciente, esSemillaSinRevisar: false },
      { id: '2', activo: true, precioCompraCop: 40_000, presentacionCantidad: 100, precioActualizadoAt: reciente, esSemillaSinRevisar: false },
      { id: '3', activo: true, precioCompraCop: 40_000, presentacionCantidad: 100, precioActualizadoAt: '2026-05-01T15:00:00Z', esSemillaSinRevisar: false },
      { id: '4', activo: true, precioCompraCop: 40_000, presentacionCantidad: 100, precioActualizadoAt: reciente, esSemillaSinRevisar: true },
      { id: '5', activo: false, precioCompraCop: 40_000, presentacionCantidad: 100, precioActualizadoAt: reciente, esSemillaSinRevisar: false },
      { id: '6', activo: true, precioCompraCop: 0, presentacionCantidad: 100, precioActualizadoAt: reciente, esSemillaSinRevisar: false },
      { id: '7', activo: true, precioCompraCop: 40_000, presentacionCantidad: 100, precioActualizadoAt: reciente, esSemillaSinRevisar: false, esSemillaDeOtraEspecialidad: true },
    ];
    const resumen = resumirInsumosVerificados(productos, AHORA);
    expect(resumen).toEqual({ total: 4, verificados: 2, porcentaje: 50 });

    const madurez = calcularMadurezDatosNegocio({
      vertical: 'nail_bar',
      servicios: [],
      productos,
      cotizacionesCobradas: [],
      citasCompletadasRecientes: 0,
      clientes: [],
      tieneReglaComisionActiva: false,
      ahora: AHORA,
    });
    expect(madurez.dimensiones.find((d) => d.clave === 'costos_productos')?.resumenEstado).toBe(
      `${resumen.verificados}/${resumen.total} insumos verificados (≤45 días)`
    );
    expect(resumirInsumosVerificados([], AHORA)).toEqual({ total: 0, verificados: 0, porcentaje: 0 });
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 4. Componentes de Finanzas
// ══════════════════════════════════════════════════════════════════════════

describe('Finanzas · componentes Estudio Pop', () => {
  it('Hero «Ingresos cobrados»: Cobalto, cifra en Bricolage, barra Lima/Rosa y sub-cápsulas', async () => {
    const { default: TarjetaIngresosHero } = await import('@/components/finanzas/TarjetaIngresosHero');
    const html = renderToStaticMarkup(
      createElement(TarjetaIngresosHero, { totalCop: 1_370_000, serviciosCop: 1_190_000, tiendaCop: 180_000 })
    );
    expect(html).toContain('Ingresos cobrados');
    expect(html).toMatch(/font-display[^"]*font-extrabold[^"]*tabular-nums[^"]*">\$1\.370\.000</);
    expect(html).toContain('>COP<');
    expect(html).toContain('Solo cobros efectivos · COP');
    expect(html).toContain('aria-label="Servicios 87 % · Tienda 13 %"');
    expect(html).toMatch(/class="[^"]*bg-lima[^"]*" style="flex-grow:1190000"/);
    expect(html).toMatch(/class="[^"]*bg-rosa[^"]*" style="flex-grow:180000"/);
    expect(html.match(/bg-hero-capsula/g)).toHaveLength(2);
    expect(html).toContain('$1.190.000');
    expect(html).toContain('$180.000');
    // Sobre Cobalto, todo el texto en blanco o blanco al 85 %.
    expect(html).toMatch(/^<article class="[^"]*bg-primary text-primary-fg/);
    expect(html).not.toMatch(/text-ink\b|text-ink-muted/);

    const vacio = renderToStaticMarkup(
      createElement(TarjetaIngresosHero, { totalCop: 0, serviciosCop: 0, tiendaCop: 0 })
    );
    expect(vacio).toContain('Sin ingresos en el periodo');
    // Sin ingresos no hay segmentos proporcionales: solo el carril vacío.
    expect(vacio).not.toMatch(/style="flex-grow/);
    expect(vacio).toContain('h-full w-full rounded-full bg-primary-fg/20');
  });

  it('Evolución de ingresos: barras lavanda, pico Cobalto con etiqueta Lima y total del periodo', async () => {
    const { default: GraficaEvolucionIngresos } = await import(
      '@/components/finanzas/GraficaEvolucionIngresos'
    );
    const evolucion = construirEvolucionIngresos(
      'treinta_dias',
      [
        { fechaIso: '2026-11-02T15:00:00.000Z', montoCop: 180_000 },
        { fechaIso: '2026-11-19T20:00:00.000Z', montoCop: 330_000 },
      ],
      AHORA
    );
    const html = renderToStaticMarkup(createElement(GraficaEvolucionIngresos, { evolucion }));
    expect(html).toContain('Evolución de ingresos');
    expect(html.match(/<li /g)).toHaveLength(6);
    expect(html.match(/bg-lavanda/g)).toHaveLength(5);
    expect(html.match(/bg-primary/g)).toHaveLength(1);
    expect(html).toMatch(/bg-lima text-ink[^"]*">\$330\.000</);
    expect(html).toContain('$350 mil');
    expect(html).toContain('$175 mil');
    expect(html).toContain('Total del periodo: $510.000 · COP');
    expect(html).toContain('17–21: $330.000');

    const vacia = renderToStaticMarkup(
      createElement(GraficaEvolucionIngresos, {
        evolucion: construirEvolucionIngresos('treinta_dias', [], AHORA),
      })
    );
    expect(vacia).toContain('Aún no hay cobros en este periodo');
    expect(vacia).not.toContain('bg-lima');
  });

  it('Top 5: swatches de 8px en Cobalto (servicios) y Rosa (tienda) sobre carril neutro', async () => {
    const { default: ListaTopVentas } = await import('@/components/finanzas/ListaTopVentas');
    const items = construirTopVentas(
      [{ servicioNombre: 'Uñas Press-On / Soft Gel', totalFacturado: 600_000 }],
      [{ nombre: 'Aceite de cuidado', totalCop: 180_000 }]
    );
    const html = renderToStaticMarkup(createElement(ListaTopVentas, { items }));
    expect(html).toContain('Top 5 servicios y productos');
    expect(html).toContain('Aceite de cuidado<span class="text-ink-muted"> · Tienda</span>');
    expect(html.match(/h-2 rounded-full bg-surface-subtle/g)).toHaveLength(2);
    expect(html).toMatch(/bg-primary" style="width:100%"/);
    expect(html).toMatch(/bg-rosa" style="width:30%"/);
    expect(renderToStaticMarkup(createElement(ListaTopVentas, { items: [] }))).toContain(
      'aquí verás lo que más vende el estudio'
    );
  });

  it('pestañas en Cielo con la activa en Cobalto táctil y periodo con la activa en Obsidiana', async () => {
    const { default: PestanasFinanzas } = await import('@/components/finanzas/PestanasFinanzas');
    const { default: SelectorPeriodoFinanzas } = await import(
      '@/components/finanzas/SelectorPeriodoFinanzas'
    );
    const pestanas = renderToStaticMarkup(
      createElement(PestanasFinanzas, { activa: 'equipo', onCambiar: () => {} })
    );
    expect(pestanas).toMatch(/role="tablist" aria-label="Secciones de Finanzas" class="[^"]*bg-cielo[^"]*overflow-x-auto/);
    expect(pestanas.match(/role="tab"/g)).toHaveLength(4);
    expect(pestanas).toMatch(
      /id="finanzas-pestana-equipo" aria-selected="true" aria-controls="finanzas-panel-equipo" tabindex="0" class="[^"]*tactil bg-primary border-primary-lip text-primary-fg/
    );
    expect(pestanas.match(/aria-selected="false"/g)).toHaveLength(3);

    const periodo = renderToStaticMarkup(
      createElement(SelectorPeriodoFinanzas, { periodo: 'treinta_dias', onCambiar: () => {} })
    );
    expect(periodo).toMatch(/role="group" aria-label="Periodo" class="[^"]*bg-crema border-\[1\.5px\] border-border/);
    expect(periodo).toMatch(/aria-pressed="true" class="[^"]*bg-ink text-white[^"]*">30 días</);
    expect(periodo.match(/aria-pressed="false"/g)).toHaveLength(3);
  });

  it('Duración estimada vs. real: chips Mantequilla y Menta y barras estimado/real', async () => {
    const { default: TarjetaDuracionReal } = await import('@/components/reportes/TarjetaDuracionReal');
    const html = renderToStaticMarkup(
      createElement(TarjetaDuracionReal, {
        resumen: {
          atencionesMedidas: 4,
          promedioEstimadoMin: 55,
          promedioRealMin: 58,
          diferenciaMin: 3,
          diferenciaPct: 5,
          servicios: [
            { servicioId: 'a', nombre: 'Uñas Press On Soft Gel', atenciones: 2, promedioEstimadoMin: 90, promedioRealMin: 98, diferenciaMin: 8 },
            { servicioId: 'b', nombre: 'Diseño de cejas', atenciones: 2, promedioEstimadoMin: 30, promedioRealMin: 27, diferenciaMin: -3 },
          ],
        },
      })
    );
    expect(html).toMatch(/^<section class="rounded-bento border-\[1\.5px\] border-border bg-surface/);
    expect(html).toMatch(/bg-mantequilla-suave text-ink">\+8 min</);
    expect(html).toMatch(/bg-menta-suave text-menta">-3 min</);
    expect(html.match(/bg-lavanda/g)).toHaveLength(2);
    expect(html).toContain('90 → 98 min · estimado → real');
    expect(html).toContain('Catálogo y equipo');
  });

  it('los componentes de Finanzas usan tokens de Estudio Pop, sin hex sueltos ni gradientes', () => {
    for (const archivo of [
      'components/finanzas/PestanasFinanzas.tsx',
      'components/finanzas/SelectorPeriodoFinanzas.tsx',
      'components/finanzas/TarjetaIngresosHero.tsx',
      'components/finanzas/GraficaEvolucionIngresos.tsx',
      'components/finanzas/ListaTopVentas.tsx',
      'components/datos/TarjetaMadurezDatos.tsx',
    ]) {
      const fuente = leer(archivo);
      expect(fuente, archivo).not.toMatch(/#[0-9A-Fa-f]{3,6}\b/);
      expect(fuente, archivo).not.toMatch(/shadow-(?:xl|2xl)|gradient|#7C3AED/i);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 5. Página /reportes → «Finanzas»
// ══════════════════════════════════════════════════════════════════════════

describe('Finanzas · página /reportes', () => {
  const pagina = leer('app/reportes/page.tsx');

  it('se titula «Finanzas» en Bricolage y ya no «Reportes y liquidación»', () => {
    expect(pagina).toMatch(/<h1 className="[^"]*font-display[^"]*font-extrabold[^"]*">\s*Finanzas\s*<\/h1>/);
    expect(pagina).not.toContain('Reportes y liquidación');
    expect(pagina).toContain('Editar tarifas y comisiones');
    expect(pagina).toContain('{describirRangoPeriodoReportes(periodo)} · Hora Bogotá');
    expect(pagina).toContain('<PestanasFinanzas activa={pestana} onCambiar={cambiarPestana} />');
    expect(pagina).toContain('<SelectorPeriodoFinanzas periodo={periodo} onCambiar={cambiarPeriodo} />');
  });

  it('cuatro paneles con la grilla Bento 7/5 y 8/4 del Resumen', () => {
    for (const pestana of ['resumen', 'servicios', 'equipo', 'insumos']) {
      expect(pagina).toContain(`{pestana === '${pestana}' && (`);
      expect(pagina).toContain(`id={idPanelFinanzas('${pestana}')}`);
    }
    expect(pagina).toContain('className="grid grid-cols-1 lg:grid-cols-12 gap-4"');
    expect(pagina).toContain('className="lg:col-span-7"');
    expect(pagina).toContain('<div className="lg:col-span-5 grid grid-cols-2 gap-4">');
    expect(pagina).toContain('className="lg:col-span-8"');
    expect(pagina).toContain('<ListaTopVentas className="lg:col-span-4" items={topVentas} />');
    expect(pagina).toContain('totalCop={ingresosTotales}');
  });

  it('la evolución reparte los mismos cobros netos del periodo y la tienda sin servicios', () => {
    expect(pagina).toContain(
      'montoCop: calcularTotalesNetosCotizacionConAjustes(c, ajustesCotizaciones).precioCobradoNeto,'
    );
    expect(pagina).toContain('pedidosTiendaDelPeriodo(pedidosTienda, inicioPeriodo)');
    expect(pagina).toContain('construirTopVentas(rankingServicios, ventasTienda.productos)');
  });

  it('Servicios y tienda, Equipo y nómina e Insumos y rentabilidad con sus módulos de Figma', () => {
    for (const texto of [
      'titulo="Servicios cobrados"',
      'titulo="Ventas de tienda"',
      'titulo="Margen promedio"',
      "{ key: 'servicio', label: 'Servicios cobrados' }",
      "{ key: 'tienda', label: 'Ventas de tienda' }",
      'Carrito mixto: los servicios del carrito',
      'Especialista / Canal',
      'Registrar liquidación',
      'Enviar comprobante por WhatsApp',
      '<span>Agregar WhatsApp</span>',
      'Liquidaciones anteriores',
      'Pendiente por liquidar',
      'Costos de insumos verificados',
      'href="/configuracion/precios?pestana=quimica"',
      'Historial de compras',
      'Consumo real medido vs. estimado',
      'Rentabilidad por servicio',
      '<TarjetaMadurezDatos resultado={madurezDatos} vertical={verticalOrg} />',
    ]) {
      expect(pagina, texto).toContain(texto);
    }
    // Los pedidos de tienda no leen datos del cliente final.
    expect(pagina).toContain('cliente: `Pedido ${pedido.orderCode}`');
    expect(leer('lib/reportes/cliente.ts')).toContain(
      ".select('id, order_code, order_type, status, items_json, created_at')"
    );
  });

  it('títulos por defecto en capa base para que font-display y font-extrabold manden', () => {
    const css = leer('app/globals.css');
    expect(css).toMatch(/@layer base \{\s*h1, h2, h3, h4, h5, h6 \{/);
    expect(css).not.toMatch(/^h1, h2, h3, h4, h5, h6 \{/m);
    expect(css).toContain('--color-crema: #FFFDF9');
    expect(css).toContain('--color-hero-capsula: rgba(15, 22, 66, 0.28)');
  });

  it('las pantallas de la app pintan el lienzo Papel Piedra en su raíz', () => {
    for (const archivo of [
      'app/page.tsx',
      'app/agenda/page.tsx',
      'app/clientas/page.tsx',
      'app/clientas/[id]/page.tsx',
      'app/clientas/nueva/page.tsx',
      'app/configuracion/page.tsx',
      'app/configuracion/precios/page.tsx',
      'app/reportes/page.tsx',
      'app/vitrina/page.tsx',
      'app/planes/page.tsx',
      'app/onboarding/page.tsx',
      'app/auth/login/page.tsx',
    ]) {
      const fuente = leer(archivo);
      expect(fuente, archivo).not.toMatch(/min-h-screen[^"']*bg-\[#FAFAFA\]/);
      expect(fuente, archivo).toMatch(/min-h-screen[^"']*bg-canvas|bg-canvas[^"']*min-h-screen/);
    }
  });
});
