import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockRequireOrgAccess = vi.fn();
const mockCheckRateLimit = vi.fn();
const mockAdminMaybeSingle = vi.fn();
const mockAdminUpdateEq = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => '/vitrina',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

vi.mock('@/lib/api/auth', () => ({
  requireOrgAccess: (...args: unknown[]) => mockRequireOrgAccess(...args),
}));

vi.mock('@/lib/api/rateLimit', () => ({
  vitrinaVisibilidadLimiter: () => null,
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => mockAdminMaybeSingle(),
        }),
      }),
      update: (payload: unknown) => ({
        eq: (col: string, id: string) => mockAdminUpdateEq(payload, col, id),
      }),
    }),
  }),
}));

import { PATCH } from '@/app/api/vitrina/visibilidad/route';
import EstadoVacioPedidosVitrina from '@/components/vitrina/EstadoVacioPedidosVitrina';
import InterruptorEstudioPop from '@/components/vitrina/InterruptorEstudioPop';
import PanelMarcaEnlaceVitrina from '@/components/vitrina/PanelMarcaEnlaceVitrina';
import PestanasVitrina from '@/components/vitrina/PestanasVitrina';
import VitrinaPublicaClient from '@/components/vitrina/VitrinaPublicaClient';
import type { PlantillaPrecio, ServicioSalon } from '@/lib/cotizador';
import {
  COLOR_RESPALDO_VITRINA_PUBLICA,
  PESTANAS_VITRINA,
  clasificarPedidoVitrina,
  construirChipsEstadoPedidos,
  construirFiltrosEspecialidadCatalogo,
  construirItemsCatalogoPublico,
  construirPerfilVisibilidadServicio,
  esServicioVisibleEnVitrina,
  esVitrinaPublicaVisible,
  filtrarItemsCatalogoPublico,
  filtrarPedidosVitrina,
  formatearFechaHoraBogotaPedido,
  obtenerIconoCategoriaVitrina,
  resolverColorAcentoVitrinaPublica,
  resolverPestanaVitrina,
  type CatalogProduct,
  type PublicOrder,
  type PublicStorefrontData,
} from '@/lib/vitrina';
import { resolverPuentePedido, type PuentePedido, type VinculoCitaPedido } from '@/lib/vitrina/puente';

const RAIZ = process.cwd();
const leer = (ruta: string) => readFileSync(path.join(RAIZ, ruta), 'utf8');

const UUID_ORG = '11111111-1111-4111-8111-111111111111';
const UUID_CITA = '22222222-2222-4222-8222-222222222222';
const UUID_COT = '33333333-3333-4333-8333-333333333333';

afterEach(() => {
  vi.clearAllMocks();
});

// ══════════════════════════════════════════════════════════════════════════
// 1. Pestañas, cabecera y fecha en hora Bogotá
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 2 · Pestañas y hora Bogotá en Vitrina y pedidos', () => {
  it('define las 3 pestañas en el orden de Figma y resuelve ?pestana= con respaldo seguro', () => {
    expect(PESTANAS_VITRINA.map((p) => p.label)).toEqual([
      'Pedidos y solicitudes',
      'Catálogo público',
      'Marca y enlace',
    ]);
    expect(resolverPestanaVitrina('catalogo')).toBe('catalogo');
    expect(resolverPestanaVitrina('productos')).toBe('catalogo');
    expect(resolverPestanaVitrina('marca')).toBe('marca');
    expect(resolverPestanaVitrina('tu-marca')).toBe('marca');
    expect(resolverPestanaVitrina('desconocida')).toBe('pedidos');
    expect(resolverPestanaVitrina(null)).toBe('pedidos');
  });

  it('PestanasVitrina renderiza pestañas subrayadas «Aire» y restringe pestañas en modo soloPedidos', () => {
    const htmlAdmin = renderToStaticMarkup(
      createElement(PestanasVitrina, { activa: 'marca', onCambiar: () => {} })
    );
    expect(htmlAdmin).toContain('role="tablist"');
    expect(htmlAdmin).toContain('Pedidos y solicitudes');
    expect(htmlAdmin).toContain('Catálogo público');
    expect(htmlAdmin).toContain('Marca y enlace');
    expect(htmlAdmin).toMatch(/id="vitrina-pestana-marca"[^>]*aria-selected="true"/);
    // «Aire» (DESIGN.md §5.7): la activa va subrayada en coral con texto en tinta, sin labio táctil.
    const pestanaMarca = htmlAdmin.match(/<button[^>]*id="vitrina-pestana-marca"[^>]*>/)?.[0] ?? '';
    expect(pestanaMarca).toContain('border-coral text-tinta font-semibold');
    expect(htmlAdmin).not.toMatch(/\btactil\b|bg-primary/);

    const htmlSoloPedidos = renderToStaticMarkup(
      createElement(PestanasVitrina, {
        activa: 'pedidos',
        onCambiar: () => {},
        soloPedidos: true,
      })
    );
    expect(htmlSoloPedidos).toContain('Pedidos y solicitudes');
    expect(htmlSoloPedidos).not.toContain('Catálogo público');
    expect(htmlSoloPedidos).not.toContain('Marca y enlace');
  });

  it('formatea timestamps de pedidos exactamente en hora Bogotá (UTC−5)', () => {
    // 14:10 UTC = 09:10 en Bogotá
    expect(formatearFechaHoraBogotaPedido('2026-12-01T14:10:00.000Z')).toBe(
      '01 dic 2026 · 09:10 · Bogotá'
    );
    // Cruce de medianoche UTC: 02:30 UTC del 1 dic = 21:30 del 30 nov en Bogotá
    expect(formatearFechaHoraBogotaPedido('2026-12-01T02:30:00.000Z')).toBe(
      '30 nov 2026 · 21:30 · Bogotá'
    );
    expect(formatearFechaHoraBogotaPedido('invalido')).toBe('Fecha sin registrar');
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 2. Clasificación, filtrado y cero doble conteo en Pedidos y solicitudes
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 2 · Pedidos y solicitudes (filtros y cero doble conteo)', () => {
  const pedidosMuestra: PublicOrder[] = [
    {
      id: 'ord-1',
      organizationId: UUID_ORG,
      orderCode: 'VP-261201-001',
      customerName: 'Valentina Gómez',
      customerPhone: '+57 300 000 0001',
      orderType: 'service_inquiry',
      items: [
        {
          kind: 'service',
          itemId: '44444444-4444-4444-8444-444444444444',
          name: 'Uñas Press-On / Soft Gel',
          quantity: 1,
          unitPriceCop: 119_000,
          lineTotalCop: 119_000,
        },
      ],
      totalCop: 119_000,
      status: 'sent_to_whatsapp',
      createdAt: '2026-12-01T14:10:00.000Z',
    },
    {
      id: 'ord-2',
      organizationId: UUID_ORG,
      orderCode: 'VP-261130-002',
      customerName: 'Yuliana Rojas',
      customerPhone: '+57 300 000 0002',
      orderType: 'service_inquiry',
      items: [
        {
          kind: 'service',
          itemId: '55555555-5555-4555-8555-555555555555',
          name: 'Diseño de cejas con hilo o cera',
          quantity: 1,
          unitPriceCop: 18_000,
          lineTotalCop: 18_000,
        },
      ],
      totalCop: 18_000,
      status: 'confirmed',
      createdAt: '2026-11-30T21:40:00.000Z',
      appointmentId: UUID_CITA,
    },
    {
      id: 'ord-3',
      organizationId: UUID_ORG,
      orderCode: 'VP-261129-003',
      customerName: 'Ana Ruiz',
      customerPhone: '+57 300 000 0003',
      orderType: 'product_cart',
      items: [
        {
          kind: 'product',
          itemId: 'prod-1',
          name: 'Aceite de cuidado',
          quantity: 3,
          unitPriceCop: 60_000,
          lineTotalCop: 180_000,
        },
        {
          kind: 'service',
          itemId: '55555555-5555-4555-8555-555555555555',
          name: 'Manicura tradicional',
          quantity: 1,
          unitPriceCop: 20_000,
          lineTotalCop: 20_000,
        },
      ],
      totalCop: 200_000,
      status: 'completed',
      createdAt: '2026-11-29T16:20:00.000Z',
      cotizacionId: UUID_COT,
    },
  ];

  const citaActiva: VinculoCitaPedido = {
    id: UUID_CITA,
    status: 'confirmed',
    startsAt: '2026-12-03T15:00:00.000Z',
  };

  const puentes = new Map<string, { puente: PuentePedido; cita: VinculoCitaPedido | null }>([
    ['ord-1', { puente: resolverPuentePedido(pedidosMuestra[0]), cita: null }],
    [
      'ord-2',
      {
        puente: resolverPuentePedido(pedidosMuestra[1], { cita: citaActiva }),
        cita: citaActiva,
      },
    ],
    [
      'ord-3',
      {
        puente: resolverPuentePedido(pedidosMuestra[2], {
          cotizacion: { id: UUID_COT, estado: 'cobrada' },
        }),
        cita: null,
      },
    ],
  ]);

  it('clasifica pendientes, agendados y cobrados en atención sin doble conteo', () => {
    const c1 = clasificarPedidoVitrina(pedidosMuestra[0], puentes.get('ord-1')?.puente);
    expect(c1).toMatchObject({
      grupoFiltro: 'pendientes',
      etiquetaEstado: 'Pendiente',
      tonoEstado: 'mantequilla',
      etiquetaTipo: 'Solicitud de servicio',
      badgeConversion: null,
    });

    const c2 = clasificarPedidoVitrina(
      pedidosMuestra[1],
      puentes.get('ord-2')?.puente,
      citaActiva
    );
    expect(c2.grupoFiltro).toBe('en_curso');
    expect(c2.etiquetaEstado).toBe('Agendado');
    expect(c2.badgeConversion?.etiqueta).toBe('Agendado · ver cita ↗');
    expect(c2.badgeConversion?.href).toBe('/agenda');

    const c3 = clasificarPedidoVitrina(pedidosMuestra[2], puentes.get('ord-3')?.puente);
    expect(c3.grupoFiltro).toBe('completados');
    expect(c3.etiquetaEstado).toBe('Cobrado');
    expect(c3.etiquetaTipo).toBe('Pedido de tienda');
    expect(c3.badgeConversion?.etiqueta).toBe('Cobrado en atención');
    expect(c3.badgeConversion?.nota).toContain('Sin doble conteo');
  });

  it('arma conteos de chips y filtra por estado, tipo y búsqueda sin tildes', () => {
    const chips = construirChipsEstadoPedidos(pedidosMuestra, puentes);
    expect(chips).toEqual([
      { id: 'todos', etiqueta: 'Todos', conteo: 3 },
      { id: 'pendientes', etiqueta: 'Pendientes', conteo: 1 },
      { id: 'en_curso', etiqueta: 'En curso', conteo: 1 },
      { id: 'completados', etiqueta: 'Completados', conteo: 1 },
    ]);

    expect(
      filtrarPedidosVitrina(pedidosMuestra, puentes, {
        busqueda: 'valentina gomez',
        estado: 'todos',
        tipo: 'todos',
      }).map((p) => p.id)
    ).toEqual(['ord-1']);

    expect(
      filtrarPedidosVitrina(pedidosMuestra, puentes, {
        busqueda: '',
        estado: 'en_curso',
        tipo: 'servicio',
      }).map((p) => p.id)
    ).toEqual(['ord-2']);

    expect(
      filtrarPedidosVitrina(pedidosMuestra, puentes, {
        busqueda: 'aceite',
        estado: 'completados',
        tipo: 'tienda',
      }).map((p) => p.id)
    ).toEqual(['ord-3']);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 3. Estado vacío con el Gato Relajado extraído desde Figma
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 2 · Estado vacío con Gato Relajado', () => {
  it('conserva los 5 SVG de public/illustrations/ recoloreados a la paleta «Aire» (DESIGN.md §8)', () => {
    const archivosSvg = [
      'public/illustrations/veli-gato-relajado.svg',
      'public/illustrations/Gato Veli · Relajado.svg',
      'public/illustrations/Gato Veli · Asomado.svg',
      'public/illustrations/Gato Veli · Celebrando.svg',
      'public/illustrations/Gato Veli · Mantenimiento.svg',
    ];
    for (const rel of archivosSvg) {
      const rutaSvg = path.join(RAIZ, rel);
      expect(existsSync(rutaSvg), rel).toBe(true);
      const svg = readFileSync(rutaSvg, 'utf8');
      expect(svg, rel).toContain('<svg');
      expect(svg, rel).toContain('#191919');
      expect(svg, rel).toContain('#FFFFFF');
      expect(svg, rel).not.toMatch(/#151828|#262C47|#FFFDF9|#2457FF|#D2FA64/i);
      expect(svg, rel).not.toContain('figma.com/api/mcp/asset');
    }
    const svgRelajado = readFileSync(
      path.join(RAIZ, 'public/illustrations/veli-gato-relajado.svg'),
      'utf8'
    );
    expect(svgRelajado).toContain('viewBox="0 0 166.407 156.645"');
    expect(svgRelajado).toContain('#D94E2A');

    const svgCelebrando = readFileSync(
      path.join(RAIZ, 'public/illustrations/Gato Veli · Celebrando.svg'),
      'utf8'
    );
    expect(svgCelebrando).toContain('#D94E2A');
  });

  it('EstadoVacioPedidosVitrina pinta la ilustración, el título y una sola acción coral', () => {
    const html = renderToStaticMarkup(
      createElement(EstadoVacioPedidosVitrina, {
        onCompartirVitrina: () => {},
      })
    );
    expect(html).toContain('src="/illustrations/veli-gato-relajado.svg"');
    expect(html).toContain('Todavía no tienes pedidos');
    expect(html).toContain('Comparte tu vitrina para que tus clientes la conozcan.');
    expect(html).toContain('Compartir mi vitrina');
    expect(html).toContain('rounded-bento');
    // «Aire»: la ilustración se conserva y el CTA es la única acción coral, sin labio táctil.
    expect(html.match(/bg-coral-600/g)).toHaveLength(1);
    expect(html).not.toMatch(/\btactil\b/);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 4. Catálogo público híbrido e interruptor táctil
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 2 · Catálogo público híbrido y visibilidad por ítem', () => {
  const servicios: ServicioSalon[] = [
    {
      id: 'srv-1',
      userId: UUID_ORG,
      nombre: 'Uñas Press-On / Soft Gel',
      categoria: 'tratamiento',
      especialidad: 'nail_bar',
      usaFormulaColor: false,
      duracionMinutos: 90,
      orden: 0,
      activo: true,
      perfilExtendido: { marketProcedureId: 'proc-1' },
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'srv-2',
      userId: UUID_ORG,
      nombre: 'Manicura tradicional',
      categoria: 'otro',
      especialidad: 'nail_bar',
      usaFormulaColor: false,
      duracionMinutos: 45,
      orden: 1,
      activo: true,
      perfilExtendido: { visibleEnVitrina: false },
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'srv-3',
      userId: UUID_ORG,
      nombre: 'Corte y peinado',
      categoria: 'corte',
      especialidad: 'hair_studio',
      usaFormulaColor: false,
      duracionMinutos: 60,
      orden: 2,
      activo: true,
      perfilExtendido: {},
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
  ];

  const plantillas: PlantillaPrecio[] = [
    {
      id: 'pl-1',
      userId: UUID_ORG,
      servicioId: 'srv-1',
      version: 1,
      precioBase: 119_000,
      redondeo: 1000,
      vigenciaDias: 15,
      ajustes: {},
      consumo: {},
      perfilExtendido: {},
      vigenteDesde: '2026-11-01T00:00:00Z',
      vigenteHasta: undefined,
      createdAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'pl-2',
      userId: UUID_ORG,
      servicioId: 'srv-2',
      version: 1,
      precioBase: 20_000,
      redondeo: 1000,
      vigenciaDias: 15,
      ajustes: {},
      consumo: {},
      perfilExtendido: {},
      vigenteDesde: '2026-11-01T00:00:00Z',
      vigenteHasta: undefined,
      createdAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'pl-3',
      userId: UUID_ORG,
      servicioId: 'srv-3',
      version: 1,
      precioBase: 60_000,
      redondeo: 1000,
      vigenciaDias: 15,
      ajustes: {},
      consumo: {},
      perfilExtendido: {},
      vigenteDesde: '2026-11-01T00:00:00Z',
      vigenteHasta: undefined,
      createdAt: '2026-11-01T00:00:00Z',
    },
  ];

  const productos: CatalogProduct[] = [
    {
      id: 'prod-1',
      organizationId: UUID_ORG,
      name: 'Aceite de cuidado',
      slug: 'aceite-cuidado',
      category: 'Cuidado en casa',
      priceCop: 60_000,
      variants: [],
      inStock: true,
      active: true,
      sortOrder: 0,
    },
  ];

  it('combina servicios y productos con chips de especialidad híbrida y preserva perfilExtendido', () => {
    const contexto = {
      vertical: 'nail_bar' as const,
      verticalesActivas: ['nail_bar', 'hair_studio'] as const,
    };
    const items = construirItemsCatalogoPublico({
      servicios,
      plantillas,
      productos,
      contextoEspecialidades: contexto,
    });

    expect(items.map((i) => ({ nombre: i.nombre, chip: i.etiquetaChip, visible: i.visibleEnVitrina }))).toEqual([
      { nombre: 'Uñas Press-On / Soft Gel', chip: 'Uñas', visible: true },
      { nombre: 'Manicura tradicional', chip: 'Uñas', visible: false },
      { nombre: 'Corte y peinado', chip: 'Cabello', visible: true },
      { nombre: 'Aceite de cuidado', chip: 'Productos', visible: true },
    ]);

    const filtros = construirFiltrosEspecialidadCatalogo(items, contexto);
    expect(filtros).toEqual([
      { id: 'todas', etiqueta: 'Todas', conteo: 4 },
      { id: 'hair_studio', etiqueta: 'Cabello', conteo: 1 },
      { id: 'nail_bar', etiqueta: 'Uñas', conteo: 2 },
      { id: 'productos', etiqueta: 'Productos', conteo: 1 },
    ]);

    expect(
      filtrarItemsCatalogoPublico(items, { busqueda: '', especialidad: 'nail_bar' }).map(
        (i) => i.id
      )
    ).toEqual(['srv-1', 'srv-2']);

    const perfilActualizado = construirPerfilVisibilidadServicio(
      servicios[0].perfilExtendido,
      false
    );
    expect(perfilActualizado).toEqual({
      marketProcedureId: 'proc-1',
      visibleEnVitrina: false,
    });
    expect(esServicioVisibleEnVitrina(perfilActualizado)).toBe(false);
    expect(esServicioVisibleEnVitrina(undefined)).toBe(true);

    const htmlSwitch = renderToStaticMarkup(
      createElement(InterruptorEstudioPop, {
        activo: true,
        etiquetaAria: 'Visibilidad en vitrina',
        textoVisible: 'Visible',
        textoOculto: 'Oculto',
        onCambiar: () => {},
      })
    );
    expect(htmlSwitch).toContain('role="switch"');
    expect(htmlSwitch).toContain('aria-checked="true"');
    expect(htmlSwitch).toContain('Visible');
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 5. Marca y enlace, vista previa en vivo, respaldo #151828 y endpoint RBAC
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 2 · Marca y enlace, vista previa y visibilidad global', () => {
  it('resuelve Tinta #191919 cuando el estudio aún no elige color o intenta un color prohibido', () => {
    expect(COLOR_RESPALDO_VITRINA_PUBLICA).toBe('#191919');
    expect(resolverColorAcentoVitrinaPublica(undefined)).toBe('#191919');
    expect(resolverColorAcentoVitrinaPublica('')).toBe('#191919');
    expect(resolverColorAcentoVitrinaPublica('#111111')).toBe('#191919');
    expect(resolverColorAcentoVitrinaPublica('#3B0D1E')).toBe('#191919');
    expect(resolverColorAcentoVitrinaPublica('#7C3AED')).toBe('#191919');
    expect(resolverColorAcentoVitrinaPublica('#667044')).toBe('#667044');
    expect(resolverColorAcentoVitrinaPublica('#0f4c5c')).toBe('#0F4C5C');

    expect(esVitrinaPublicaVisible(undefined)).toBe(true);
    expect(esVitrinaPublicaVisible({ vitrina_publica_visible: true })).toBe(true);
    expect(esVitrinaPublicaVisible({ vitrina_publica_visible: false })).toBe(false);
  });

  it('PanelMarcaEnlaceVitrina pinta los 3 bloques Bento y tiñe la vista previa con el color propio del salón', () => {
    const html = renderToStaticMarkup(
      createElement(PanelMarcaEnlaceVitrina, {
        org: {
          id: UUID_ORG,
          organizationId: UUID_ORG,
          slug: 'olfatto',
          name: 'Olfatto',
          vertical: 'nail_bar',
          verticalesActivas: ['nail_bar'],
          featureFlags: {},
          city: 'Villavicencio',
          whatsappPhone: '+57 300 000 0000',
          role: 'owner',
        },
        inicial: {
          displayName: 'Olfatto',
          primaryColor: '#667044',
          accentColor: '#F4F4F5',
          publicTagline: 'Tu peluquería de confianza',
          legalFooter: '',
          whatsappPhone: '+57 300 000 0000',
          slug: 'olfatto',
          logoUrl: null,
        },
        vitrinaVisible: true,
        guardandoVisibilidad: false,
        onCambiarVisibilidad: () => {},
        onMarcaGuardada: () => {},
        itemsCatalogo: [],
      })
    );

    expect(html).toContain('Identidad visual');
    expect(html).toContain('Color del estudio');
    expect(html).toContain('Información pública');
    expect(html).toContain('Pie legal y visibilidad');
    expect(html).toContain('Vitrina visible al público');
    expect(html).toContain('Vista previa en vivo');
    expect(html).toContain('Calculado con marcaSegura');
    expect(html).toContain('El acento del salón se aplica a su página pública, no a la interfaz de Veli.');
    // Tokens de «Aire» (bg-bento / bg-lienzo) y variables CSS de marcaSegura para #667044
    expect(html).toContain('bg-bento');
    expect(html).toContain('--marca-estudio:#667044');
    expect(html).toContain('--marca-estudio-texto:#FFFFFF');
    expect(html).toContain('Reservar');
  });

  it('PanelMarcaEnlaceVitrina no duplica #191919, ordena los 8 presets por vertical, usa hex a 16px y avisa en zona muerta', () => {
    const baseOrg = {
      id: UUID_ORG,
      organizationId: UUID_ORG,
      slug: 'casa-nativa',
      name: 'Casa Nativa',
      vertical: 'hair_studio' as const,
      verticalesActivas: ['hair_studio' as const],
      featureFlags: {},
      city: 'Bogotá',
      whatsappPhone: '+57 300 000 0000',
      role: 'owner' as const,
    };

    const htmlPresetClaro = renderToStaticMarkup(
      createElement(PanelMarcaEnlaceVitrina, {
        org: baseOrg,
        inicial: {
          displayName: 'Casa Nativa',
          primaryColor: '#8EC3E6',
          accentColor: '#F4F4F5',
          publicTagline: 'Color y diseño',
          legalFooter: '',
          whatsappPhone: '+57 300 000 0000',
          slug: 'casa-nativa',
          logoUrl: null,
        },
        vitrinaVisible: true,
        guardandoVisibilidad: false,
        onCambiarVisibilidad: () => {},
        onMarcaGuardada: () => {},
        itemsCatalogo: [],
      })
    );

    // No existe la inyección heredada de «Obsidiana» y #191919 aparece una sola vez en el radiogroup (Tinta)
    expect(htmlPresetClaro).not.toContain('Obsidiana');
    const swatchesTinta = htmlPresetClaro.match(/background-color:#191919/gi) ?? [];
    expect(swatchesTinta).toHaveLength(1);
    const radiosPresets = htmlPresetClaro.match(/role="radio"/g) ?? [];
    expect(radiosPresets).toHaveLength(8);

    // Orden sugerido de hair_studio: Bosque, Chicle, Cielo, Tinta primero
    const idxBosque = htmlPresetClaro.indexOf('>Bosque<');
    const idxChicle = htmlPresetClaro.indexOf('>Chicle<');
    const idxCielo = htmlPresetClaro.indexOf('>Cielo<');
    const idxTinta = htmlPresetClaro.indexOf('>Tinta<');
    expect(idxBosque).toBeGreaterThan(-1);
    expect(idxBosque).toBeLessThan(idxChicle);
    expect(idxChicle).toBeLessThan(idxCielo);
    expect(idxCielo).toBeLessThan(idxTinta);

    // Con Cielo (#8EC3E6), marcaSegura aplica texto oscuro #191919 y borde #669ABC sin aviso de zona muerta
    expect(htmlPresetClaro).toContain('--marca-estudio:#8EC3E6');
    expect(htmlPresetClaro).toContain('--marca-estudio-texto:#191919');
    expect(htmlPresetClaro).toContain('--marca-estudio-trazo:#669ABC');
    expect(htmlPresetClaro).toContain('border-marca-trazo');
    expect(htmlPresetClaro).not.toContain('Ajustamos tu color');

    // Con color libre en zona muerta (#D9488F -> #CE3E86), muestra aviso bg-aviso-50 text-aviso
    const htmlZonaMuerta = renderToStaticMarkup(
      createElement(PanelMarcaEnlaceVitrina, {
        org: baseOrg,
        inicial: {
          displayName: 'Casa Nativa',
          primaryColor: '#D9488F',
          accentColor: '#F4F4F5',
          publicTagline: '',
          legalFooter: '',
          whatsappPhone: '+57 300 000 0000',
          slug: 'casa-nativa',
          logoUrl: null,
        },
        vitrinaVisible: true,
        guardandoVisibilidad: false,
        onCambiarVisibilidad: () => {},
        onMarcaGuardada: () => {},
        itemsCatalogo: [],
      })
    );
    expect(htmlZonaMuerta).toContain('bg-aviso-50');
    expect(htmlZonaMuerta).toContain('text-aviso');
    expect(htmlZonaMuerta).toContain('#D9488F');
    expect(htmlZonaMuerta).toContain('#CE3E86');
    expect(htmlZonaMuerta).toContain('--marca-estudio:#CE3E86');

    // Input hex a 16px (text-cuerpo font-mono) y una sola acción coral en el componente
    const fuentePanel = leer('components/vitrina/PanelMarcaEnlaceVitrina.tsx');
    expect(fuentePanel).toContain('text-cuerpo font-mono');
    expect(fuentePanel.match(/bg-coral-600/g) ?? []).toHaveLength(1);
  });

  it('VitrinaPublicaClient aplica marcaSegura (texto oscuro y bordeVisible en colores claros, sin text-white fijo, opacidad, coral ni mascota)', () => {
    const baseStorefront: PublicStorefrontData = {
      organization: {
        id: UUID_ORG,
        slug: 'casa-nativa',
        name: 'Casa Nativa',
        city: 'Bogotá',
        vertical: 'hair_studio',
        conMarcaVelli: true,
      },
      brand: {
        organizationId: UUID_ORG,
        displayName: 'Casa Nativa',
        logoUrl: null,
        primaryColor: '#F7C6D9',
        accentColor: '#F4F4F5',
        publicTagline: 'Color y diseño capilar',
        legalFooter: 'Casa Nativa NIT 900.000.000-1',
      },
      services: [
        {
          id: 'srv-1',
          name: 'Balayage',
          category: 'decoloracion',
          durationMinutes: 180,
          priceCop: 380_000,
          esPrecioDesde: true,
          sortOrder: 0,
        },
        {
          id: 'srv-2',
          name: 'Corte y diseño',
          category: 'corte',
          durationMinutes: 60,
          priceCop: 60_000,
          sortOrder: 1,
        },
      ],
      products: [
        {
          id: 'prod-1',
          name: 'Mascarilla nutritiva',
          slug: 'mascarilla-nutritiva',
          category: 'Tratamiento',
          description: 'Hidratación profunda',
          priceCop: 85_000,
          variants: [],
          imageUrl: null,
          inStock: true,
          sortOrder: 0,
        },
      ],
    };

    // Caso 1: Color claro (#F7C6D9) -> texto oscuro #191919 y bordeVisible === true (#B5889A)
    const htmlClaro = renderToStaticMarkup(
      createElement(VitrinaPublicaClient, {
        data: baseStorefront,
        appHost: 'veli.co',
      })
    );
    expect(htmlClaro).toContain('--marca-estudio:#F7C6D9');
    expect(htmlClaro).toContain('--marca-estudio-texto:#191919');
    expect(htmlClaro).toContain('--marca-estudio-trazo:#B5889A');
    expect(htmlClaro).toContain('bg-marca text-marca-texto border border-marca-trazo');
    expect(htmlClaro).toContain('Desde $380.000');
    expect(htmlClaro).toContain('Reservas con Veli');
    expect(htmlClaro).not.toContain('>Reservar<');

    // Caso 2: Color oscuro (#191919) y marca blanca -> texto blanco #FFFFFF y bordeVisible === false
    const htmlOscuro = renderToStaticMarkup(
      createElement(VitrinaPublicaClient, {
        data: {
          ...baseStorefront,
          organization: { ...baseStorefront.organization, conMarcaVelli: false },
          brand: { ...baseStorefront.brand, primaryColor: '#191919' },
        },
        appHost: 'veli.co',
      })
    );
    expect(htmlOscuro).toContain('--marca-estudio:#191919');
    expect(htmlOscuro).toContain('--marca-estudio-texto:#FFFFFF');
    expect(htmlOscuro).toContain('--marca-estudio-trazo:#191919');
    expect(htmlOscuro).not.toContain('bg-marca text-marca-texto border border-marca-trazo');
    expect(htmlOscuro).toContain('bg-marca text-marca-texto');
    expect(htmlOscuro).not.toContain('Reservas con Veli');

    // Invariantes estáticos de código en VitrinaPublicaClient y /s/[slug]
    const fuenteVitrina = leer('components/vitrina/VitrinaPublicaClient.tsx');
    const fuenteRutaSlug = leer('app/s/[slug]/page.tsx');
    expect(fuenteRutaSlug).toContain('marcaSegura(');
    expect(fuenteVitrina).not.toContain('text-white');
    expect(fuenteVitrina).not.toMatch(/hover:opacity-|disabled:opacity-/);
    expect(fuenteVitrina).not.toMatch(
      /(?:bg|text|border|ring)-coral|#D94E2A|#CF4520|#C2380F|#FFEEEA|veli-gato|ring-serie-/i
    );
    expect(fuenteVitrina).not.toMatch(/Popular|Favorito del estudio|Guardados/);
    expect(fuenteVitrina).toContain('pb-[env(safe-area-inset-bottom)]');
    expect(fuenteVitrina).toContain('max-w-[1760px]');
    expect(fuenteVitrina).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<button\b/);
    expect(htmlClaro).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<button\b/);

    // Mapeo de íconos por vertical (DESIGN.md §6.2)
    expect(obtenerIconoCategoriaVitrina('todas', 'hair_studio')).toBe('LayoutGrid');
    expect(obtenerIconoCategoriaVitrina('Corte y diseño', 'hair_studio')).toBe('Scissors');
    expect(obtenerIconoCategoriaVitrina('Coloración', 'hair_studio')).toBe('Palette');
    expect(obtenerIconoCategoriaVitrina('Barba y afeitado', 'barber_studio')).toBe('Brush');
    expect(obtenerIconoCategoriaVitrina('Sistemas artificiales', 'nail_bar')).toBe('Gem');
    expect(obtenerIconoCategoriaVitrina('Masajes y bienestar', 'spa_estetica')).toBe('Leaf');
    expect(obtenerIconoCategoriaVitrina('Cejas y pestañas', 'beauty_lounge')).toBe('Eye');
  });

  it('PATCH /api/vitrina/visibilidad exige owner/manager y conserva los demás feature_flags', async () => {
    mockRequireOrgAccess.mockResolvedValueOnce({
      response: Response.json({ error: 'Sin permisos' }, { status: 403 }),
    });
    const res403 = await PATCH(
      new Request('https://veli.co/api/vitrina/visibilidad', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId: UUID_ORG, visible: false }),
      })
    );
    expect(res403.status).toBe(403);

    const res400 = await PATCH(
      new Request('https://veli.co/api/vitrina/visibilidad', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId: UUID_ORG, visible: 'no' }),
      })
    );
    expect(res400.status).toBe(400);

    mockRequireOrgAccess.mockResolvedValueOnce({
      user: { id: 'usr-owner' },
      membership: { organizationId: UUID_ORG, role: 'owner', active: true },
    });
    mockCheckRateLimit.mockResolvedValueOnce({ ok: true, remaining: 59, reset: Date.now() + 60_000 });
    mockAdminMaybeSingle.mockResolvedValueOnce({
      data: { id: UUID_ORG, feature_flags: { hair_clinical_pack: true } },
      error: null,
    });
    mockAdminUpdateEq.mockResolvedValueOnce({ error: null });

    const res200 = await PATCH(
      new Request('https://veli.co/api/vitrina/visibilidad', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId: UUID_ORG, visible: false }),
      })
    );
    expect(res200.status).toBe(200);
    expect(mockAdminUpdateEq).toHaveBeenCalledWith(
      {
        feature_flags: {
          hair_clinical_pack: true,
          vitrina_publica_visible: false,
        },
      },
      'id',
      UUID_ORG
    );
  });

  it('/vitrina usa tokens Estudio Pop sin colores retirados y /configuracion redirige a Marca y enlace', () => {
    for (const archivo of [
      'app/vitrina/page.tsx',
      'components/vitrina/PestanasVitrina.tsx',
      'components/vitrina/InterruptorEstudioPop.tsx',
      'components/vitrina/EstadoVacioPedidosVitrina.tsx',
      'components/vitrina/PanelMarcaEnlaceVitrina.tsx',
    ]) {
      const fuente = leer(archivo);
      expect(fuente, archivo).not.toMatch(/#3B0D1E|#FAF7F5|#7C3AED|Fraunces|Comfortaa|shadow-(?:xl|2xl)/i);
    }

    const config = leer('app/configuracion/page.tsx');
    expect(config).toContain("router.push('/vitrina?pestana=marca')");
    expect(config).not.toContain('editingMarca');
  });
});
