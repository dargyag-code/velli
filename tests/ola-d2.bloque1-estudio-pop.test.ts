import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const navegacionMock = vi.hoisted(() => ({ ruta: '/reportes' }));

vi.mock('next/navigation', () => ({
  usePathname: () => navegacionMock.ruta,
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

import {
  ETIQUETAS_GRUPO_NAVEGACION,
  MAIN_NAV_TABS,
  agruparTabsNavegacion,
  esRutaDelDrawerMas,
  obtenerAccesosDrawerMas,
  obtenerEtiquetaAccesoCuenta,
  obtenerRanurasBarraMovil,
  obtenerTabsNavegacionPorRol,
} from '@/lib/organizations';
import { limpiarCacheOrganizacionHeader } from '@/lib/organizations/headerCache';

const RAIZ = process.cwd();

function leer(rutaRelativa: string): string {
  return readFileSync(path.join(RAIZ, rutaRelativa), 'utf8');
}

/** Texto visible: sin etiquetas y con espacios normalizados. */
function texto(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

/**
 * Atributos de cada etiqueta de apertura `<a>` o `<button>`, sin depender del
 * orden en que React y `next/link` los escriben.
 */
function etiquetas(html: string, nombre: 'a' | 'button'): Array<Record<string, string>> {
  return [...html.matchAll(new RegExp(`<${nombre}\\b([^>]*)>`, 'g'))].map((m) =>
    Object.fromEntries([...m[1].matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]))
  );
}

function clases(atributos: Record<string, string> | undefined): string[] {
  return (atributos?.class ?? '').split(/\s+/);
}

/** Fragmento de HTML desde el atributo indicado hasta el cierre de su etiqueta. */
function seccion(html: string, marcador: string, cierre: string): string {
  const inicio = html.indexOf(marcador);
  expect(inicio, `no se encontró ${marcador}`).toBeGreaterThanOrEqual(0);
  return html.slice(inicio, html.indexOf(cierre, inicio));
}

afterEach(() => {
  limpiarCacheOrganizacionHeader();
  navegacionMock.ruta = '/reportes';
});

// ══════════════════════════════════════════════════════════════════════════
// 1. Tokens, tipografías y utilidades táctiles
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 1 · tokens «Aire» y compatibilidad temporal', () => {
  const css = leer('app/globals.css');

  it('declara los tokens de «Aire» (DESIGN.md §10.2) sin prohibidos de Tailwind 4.2.2 y preserva compatibilidad temporal', () => {
    for (const token of [
      '--color-lienzo: #FFFFFF',
      '--color-bento: #F7F7F5',
      '--color-neutro: #EFEEEA',
      '--color-borde: #E6E5E0',
      '--color-borde-control: #86857F',
      '--color-eje: #C2C1BB',
      '--color-tinta: #191919',
      '--color-tinta-2: #61605B',
      '--color-coral: #D94E2A',
      '--color-coral-600: #CF4520',
      '--color-coral-700: #C2380F',
      '--color-coral-50: #FFEEEA',
      '--color-exito: #005E42',
      '--color-info: #174DAA',
      '--color-aviso: #7D4401',
      '--color-error: #9C1E34',
      '--radius-control: 8px',
      '--radius-tarjeta: 12px',
      '--radius-bento: 16px',
      '--radius-foto: 16px',
      '--radius-hoja: 16px',
      ':focus-visible { outline: 2px solid var(--color-tinta); outline-offset: 2px; }',
      '--color-canvas: #F7F6F2',
      '--color-primary: #2457FF',
      '--color-labio: #DDD9D0',
    ]) {
      expect(css, token).toContain(token);
    }
    expect(css).not.toMatch(/^\s*--spacing-[\w-]+\s*:/m);
    expect(css).not.toMatch(/^\s*--radius-full\s*:/m);
    expect(css).not.toMatch(/^\s*--color-\*\s*:\s*initial/m);
    expect(css).not.toMatch(/#7C3AED|#3B0D1E|#FAF7F5|Fraunces|Comfortaa/i);
  });

  it('declara @theme inline para Inter, JetBrains Mono y variables dinámicas de marca del estudio', () => {
    expect(css).toContain('--font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;');
    expect(css).toContain('--font-mono: var(--font-jetbrains), ui-monospace, monospace;');
    expect(css).toContain('--color-marca: var(--marca-estudio, #191919);');
    expect(css).toContain('--color-marca-texto: var(--marca-estudio-texto, #FFFFFF);');
    expect(css).toContain('--color-marca-trazo: var(--marca-estudio-trazo, #191919);');
  });

  it('ofrece el botón táctil presionable y el labio de las fichas como utilidades', () => {
    const tactil = seccion(css, '@utility tactil {', '@utility tactil-ficha');
    expect(tactil).toContain('border-bottom-width: 3px');
    expect(tactil).toMatch(/&:active:not\(:disabled\) \{\s*transform: translateY\(1px\);\s*border-bottom-width: 2px;/);

    const ficha = seccion(css, '@utility tactil-ficha {', '\n}');
    expect(ficha).toContain('box-shadow: 0 3px 0 0 var(--color-labio)');
    expect(ficha).toContain('transform: translateY(2px)');
  });

  it('compensa la barra móvil con el alto real y el área segura del sistema', () => {
    expect(css).toContain('--veli-barra-movil-h: calc(65.5px + max(18px, env(safe-area-inset-bottom)))');
    expect(css).toMatch(/body\.veli-has-sidebar \{\s*padding-bottom: var\(--veli-barra-movil-h\);/);
    // Los radios heredados siguen para las pantallas aún sin migrar.
    expect(css).toContain('--radius-lg: 12px');
  });

  it('layout carga Inter (opsz) y JetBrains Mono (--font-jetbrains) sin arreglo weight', () => {
    const layout = leer('app/layout.tsx');
    expect(layout).toContain("import { Inter, JetBrains_Mono } from 'next/font/google';");
    expect(layout).toMatch(/Inter\(\{[\s\S]*?axes:\s*\['opsz'\][\s\S]*?variable:\s*'--font-inter'/);
    expect(layout).toMatch(/JetBrains_Mono\(\{[\s\S]*?variable:\s*'--font-jetbrains'/);
    // Pesos sueltos generan URLs `/l/font?kit=` que rompen Turbopack.
    expect(layout).not.toMatch(/\bweight\s*:/);
    expect(layout).toContain('${inter.variable} ${jetbrainsMono.variable}');
    expect(layout).toContain('maximumScale: 1');
    expect(layout).toContain('className="font-sans bg-lienzo text-tinta min-h-screen antialiased"');
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 2. Navegación por rol: grupos, ranuras móviles y Drawer «Más»
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 1 · navegación del Shell', () => {
  it('renombra Reportes y nómina → Finanzas y Servicios y tarifas → Catálogo y equipo sin cambiar rutas', () => {
    const porClave = Object.fromEntries(MAIN_NAV_TABS.map((t) => [t.key, t]));
    expect(porClave.reportes).toMatchObject({ href: '/reportes', label: 'Finanzas', grupo: 'gestion' });
    expect(porClave.calibracion).toMatchObject({
      href: '/configuracion/precios',
      label: 'Catálogo y equipo',
      grupo: 'gestion',
    });
    expect(porClave.vitrina).toMatchObject({ href: '/vitrina', label: 'Vitrina y pedidos', grupo: 'gestion' });
    expect(JSON.stringify(MAIN_NAV_TABS)).not.toMatch(/Reportes y nómina|Servicios y tarifas/);
  });

  it('agrupa Operación (Atención, Agenda, Clientes) y Gestión (Vitrina y pedidos, Finanzas, Catálogo y equipo)', () => {
    expect(ETIQUETAS_GRUPO_NAVEGACION).toEqual({ operacion: 'Operación', gestion: 'Gestión' });

    for (const rol of ['owner', 'manager', null] as const) {
      const grupos = agruparTabsNavegacion(obtenerTabsNavegacionPorRol(rol, 'hair_studio'));
      expect(grupos.map((g) => [g.etiqueta, g.tabs.map((t) => t.label)])).toEqual([
        ['Operación', ['Atención en silla', 'Agenda', 'Clientes']],
        ['Gestión', ['Vitrina y pedidos', 'Finanzas', 'Catálogo y equipo']],
      ]);
    }

    const especialista = agruparTabsNavegacion(obtenerTabsNavegacionPorRol('specialist', 'nail_bar'));
    expect(especialista.map((g) => [g.grupo, g.tabs.map((t) => t.href)])).toEqual([
      ['operacion', ['/', '/agenda', '/clientas']],
    ]);
  });

  it('barra móvil: 5 ranuras para owner/manager y 4 para specialist', () => {
    const resumen = (rol: Parameters<typeof obtenerRanurasBarraMovil>[0]) =>
      obtenerRanurasBarraMovil(rol).map((r) => [r.label, r.href]);

    const completa = [
      ['Atención', '/'],
      ['Agenda', '/agenda'],
      ['Clientes', '/clientas'],
      ['Finanzas', '/reportes'],
      ['Más', null],
    ];
    expect(resumen('owner')).toEqual(completa);
    expect(resumen('manager')).toEqual(completa);
    expect(resumen(undefined)).toEqual(completa);
    expect(resumen('specialist')).toEqual([
      ['Atención', '/'],
      ['Agenda', '/agenda'],
      ['Clientes', '/clientas'],
      ['Cuenta', '/configuracion'],
    ]);
    expect(obtenerEtiquetaAccesoCuenta('specialist')).toBe('Cuenta');
    expect(obtenerEtiquetaAccesoCuenta('owner')).toBe('Configuración');
  });

  it('Drawer «Más»: grilla 2×2 con tintes armonizados y la vitrina pública en otra pestaña', () => {
    expect(
      obtenerAccesosDrawerMas('  olfatto ').map((a) => [a.label, a.descripcion, a.href, a.tono, a.externo])
    ).toEqual([
      ['Vitrina y pedidos', 'Pedidos y productos', '/vitrina', 'cielo', false],
      ['Catálogo y equipo', 'Servicios y comisiones', '/configuracion/precios', 'mantequilla', false],
      ['Configuración', 'Tu cuenta y preferencias', '/configuracion', 'menta', false],
      ['Ver mi vitrina', 'Tu página pública', '/s/olfatto', 'rosa', true],
    ]);
    // Sin enlace público todavía, «Ver mi vitrina» lleva a configurarlo.
    const sinSlug = obtenerAccesosDrawerMas(null).find((a) => a.key === 'vitrinaPublica');
    expect(sinSlug).toMatchObject({ href: '/vitrina', externo: false });
  });

  it('resalta «Más» en las rutas que se abren desde el Drawer', () => {
    for (const ruta of ['/vitrina', '/configuracion', '/configuracion/precios', '/planes', '/planes/confirmacion']) {
      expect(esRutaDelDrawerMas(ruta), ruta).toBe(true);
    }
    for (const ruta of ['/', '/agenda', '/clientas', '/reportes', '/vitrinas']) {
      expect(esRutaDelDrawerMas(ruta), ruta).toBe(false);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 3. Render del Shell
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 1 · render del Shell Estudio Pop', () => {
  async function renderShell(props: Record<string, unknown>) {
    const { default: VelvetTopHeader } = await import('@/components/v2/VelvetTopHeader');
    return renderToStaticMarkup(createElement(VelvetTopHeader, props));
  }

  it('titular: sidebar por grupos, cabecera limpia y CTA táctil «Abrir atención»', async () => {
    const html = await renderShell({
      nombreSalon: 'Olfatto',
      ciudadSalon: 'Villavicencio',
      rolOrganizacion: 'owner',
      verticalOrganizacion: 'hair_studio',
      verticalesActivasOrganizacion: ['hair_studio'],
    });

    const sidebarHtml = seccion(html, 'aria-label="Menú lateral"', '</aside>');
    expect(texto(sidebarHtml)).toMatch(
      /Olfatto Villavicencio Operación Atención en silla Agenda Clientes Gestión Vitrina y pedidos Finanzas Catálogo y equipo Configuración Recoger menú/
    );
    // Planes se abre desde Configuración: ya no hay enlace propio en el sidebar.
    expect(html).not.toContain('href="/planes"');
    expect(html).not.toMatch(/Plan Corporativo|Reportes y nómina|Servicios y tarifas/);

    // Ítem activo en Cielo Cobalto; el resto, sin resaltar.
    const enlacesSidebar = etiquetas(sidebarHtml, 'a');
    const activo = enlacesSidebar.find((a) => a.href === '/reportes');
    expect(activo?.['aria-current']).toBe('page');
    expect(clases(activo)).toEqual(expect.arrayContaining(['bg-cielo', 'text-cielo-ink', 'rounded-control']));
    expect(enlacesSidebar.filter((a) => a['aria-current'] === 'page')).toHaveLength(1);

    // Cabecera: sin el nombre del estudio en escritorio; Mi vitrina + CTA.
    const cabecera = seccion(html, '<header', '</header>');
    expect(texto(cabecera)).toMatch(/Mi vitrina\s+Abrir atención/);
    expect(cabecera).not.toContain('Villavicencio');
    const cta = cabecera.match(/<a[^>]*class="([^"]*)"[^>]*>(?:(?!<\/a>).)*Abrir atención/)?.[1] ?? '';
    for (const clase of ['tactil', 'rounded-full', 'bg-primary', 'border-primary-lip', 'text-primary-fg']) {
      expect(cta.split(/\s+/), clase).toContain(clase);
    }

    // Wordmark accesible con el punto Cobalto circular (se lee «Veli», no «Velí»).
    expect(html).toContain('role="img" aria-label="Veli"');
    expect(html).toContain('data-veli-punto=""');
    expect(html).not.toContain('rotate(');
  });

  it('nunca pone texto que no sea blanco sobre Cobalto en enlaces y botones', async () => {
    const html = await renderShell({ rolOrganizacion: 'owner', verticalOrganizacion: 'nail_bar' });
    const clasesInteractivas = [...html.matchAll(/<(?:a|button)\b[^>]*class="([^"]*)"/g)].map((m) =>
      m[1].split(/\s+/)
    );
    const sobreCobalto = clasesInteractivas.filter((clases) => clases.includes('bg-primary'));
    expect(sobreCobalto.length).toBeGreaterThan(0);
    for (const clases of sobreCobalto) expect(clases).toContain('text-primary-fg');
  });

  it('barra móvil del titular: Atención, Agenda, Clientes, Finanzas y el botón «Más»', async () => {
    const html = await renderShell({ rolOrganizacion: 'owner', verticalOrganizacion: 'nail_bar' });
    const barra = seccion(html, 'aria-label="Navegación móvil"', '</nav>');
    expect([...barra.matchAll(/data-ranura="([a-z]+)"/g)].map((m) => m[1])).toEqual([
      'workspace',
      'agenda',
      'clientas',
      'reportes',
      'mas',
    ]);
    // «Atención» en todas las especialidades; la de uñas no dice «Mesa».
    expect(texto(barra)).toMatch(/Atención Agenda Clientes Finanzas Más/);
    expect(etiquetas(barra, 'button')).toEqual([
      expect.objectContaining({
        'data-ranura': 'mas',
        'aria-haspopup': 'dialog',
        'aria-expanded': 'false',
      }),
    ]);
    const finanzas = etiquetas(barra, 'a').find((a) => a['data-ranura'] === 'reportes');
    expect(finanzas).toMatchObject({ href: '/reportes', 'aria-current': 'page' });
    expect(clases(finanzas)).toEqual(expect.arrayContaining(['bg-cielo', 'text-cielo-ink']));
  });

  it('especialista: solo Operación, «Cuenta» al pie y 4 ranuras sin «Más»', async () => {
    navegacionMock.ruta = '/agenda';
    const html = await renderShell({ rolOrganizacion: 'specialist', verticalOrganizacion: 'spa_estetica' });
    const sidebar = texto(seccion(html, 'aria-label="Menú lateral"', '</aside>'));
    expect(sidebar).toContain('Operación');
    expect(sidebar).toContain('Atención en cabina');
    expect(sidebar).toContain('Cuenta');
    expect(sidebar).not.toMatch(/Gestión|Finanzas|Catálogo y equipo|Vitrina y pedidos|Configuración/);

    const barra = seccion(html, 'aria-label="Navegación móvil"', '</nav>');
    expect([...barra.matchAll(/data-ranura="([a-z]+)"/g)].map((m) => m[1])).toEqual([
      'workspace',
      'agenda',
      'clientas',
      'cuenta',
    ]);
    expect(barra).not.toContain('aria-haspopup');
    expect(html).not.toContain('Prueba ·');
  });

  it('Drawer «Más»: bottom sheet con estudio, plan, grilla Bento 2×2 y «Cerrar sesión»', async () => {
    const { default: DrawerMas } = await import('@/components/v2/DrawerMas');
    const html = renderToStaticMarkup(
      createElement(DrawerMas, {
        id: 'drawer-mas',
        nombreEstudio: 'Olfatto',
        insignia: { texto: 'Prueba · 12 d', tono: 'prueba' },
        accesos: obtenerAccesosDrawerMas('olfatto'),
        onCerrar: () => {},
      })
    );

    expect(html).toMatch(/role="dialog" aria-labelledby="drawer-mas-titulo"/);
    expect(html).toContain('rounded-t-[24px]');
    expect(html).toMatch(/<h2 id="drawer-mas-titulo"[^>]*font-display[^>]*>Olfatto<\/h2>/);
    expect(texto(html)).toContain('Tu estudio, a tu manera');
    expect(html).toMatch(/class="[^"]*bg-mantequilla-suave[^"]*">Prueba · 12 d</);

    const fichas = etiquetas(html, 'a');
    expect(fichas.map((f) => f.href)).toEqual(['/vitrina', '/configuracion/precios', '/configuracion', '/s/olfatto']);
    expect(
      fichas.map((f) => clases(f).find((c) => /^bg-(cielo|mantequilla-suave|menta-suave|rosa-suave)$/.test(c)))
    ).toEqual(['bg-cielo', 'bg-mantequilla-suave', 'bg-menta-suave', 'bg-rosa-suave']);
    for (const ficha of fichas) {
      expect(clases(ficha)).toEqual(expect.arrayContaining(['tactil-ficha', 'rounded-bento']));
    }
    expect(fichas[3]).toMatchObject({ target: '_blank', rel: 'noopener noreferrer' });
    expect(fichas.slice(0, 3).every((f) => f.target === undefined)).toBe(true);
    expect(html).toMatch(/<button[^>]*>Cerrar sesión<\/button>/);

    const sinPlan = renderToStaticMarkup(
      createElement(DrawerMas, {
        id: 'drawer-mas',
        nombreEstudio: 'Olfatto',
        insignia: null,
        accesos: obtenerAccesosDrawerMas(null),
        onCerrar: () => {},
      })
    );
    expect(sinPlan).not.toContain('Prueba');
  });

  it('el Shell usa tokens de Estudio Pop: sin hex sueltos, sombras pesadas ni gradientes', () => {
    for (const archivo of [
      'components/v2/VelvetTopHeader.tsx',
      'components/v2/DrawerMas.tsx',
      'components/v2/VeliWordmark.tsx',
      'components/v2/InsigniaPlanEstudio.tsx',
      'components/subscription/SubscriptionBanner.tsx',
    ]) {
      const fuente = leer(archivo);
      expect(fuente, archivo).not.toMatch(/#[0-9A-Fa-f]{3,6}\b/);
      expect(fuente, archivo).not.toMatch(/shadow-(?:xl|2xl)|gradient|#7C3AED|Fraunces|Comfortaa/i);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════════
// 4. Configuración absorbe Planes y AGENTS.md documenta el sistema
// ══════════════════════════════════════════════════════════════════════════

describe('Ola D2 · Bloque 1 · Configuración y documentación', () => {
  it('Configuración conserva «Tu plan» para el titular y ya no repite accesos del Shell', () => {
    const fuente = leer('app/configuracion/page.tsx');
    expect(fuente).toContain('title="Tu plan"');
    expect(fuente).toContain("router.push('/planes')");
    expect(fuente).not.toContain('title="Servicios y tarifas"');
    expect(fuente).toContain('<VeliLogoMark');
  });

  it('AGENTS.md y DESIGN.md establecen «Aire» como única fuente de verdad de diseño aprobada', () => {
    const design = leer('DESIGN.md');
    expect(design).toMatch(/>\s*\*\*Estado:\*\*\s*aprobado/i);

    const agents = leer('AGENTS.md');
    expect(agents).toContain('## 2. Sistema de diseño · Veli · Dirección «Aire»');
    for (const valor of [
      '#CF4520',
      '#C2380F',
      '#D94E2A',
      '#FFFFFF',
      '#F7F7F5',
      '#86857F',
      '#191919',
      '#61605B',
      '#005E42',
      '#174DAA',
      '#7D4401',
      '#9C1E34',
      '*Confirmada*',
      '*Cancelada*',
      '`Inter`',
      '`JetBrains Mono`',
      'marcaSegura',
      'cero tarjetas KPI negras',
    ]) {
      expect(agents, valor).toContain(valor);
    }
    expect(agents).not.toContain('## 2. Sistema de diseño · Veli · Estudio Pop (Pop-Bento táctil)');
    expect(agents).not.toContain('Base Neutra Veli (100% blanca y neutra)');
  });
});
