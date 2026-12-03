import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  resolverPacksEnCarga,
  resolverPacksVerticalConocida,
  resolverVerticalConocida,
  useVerticalPacks,
  type OrigenOrganizacionPacks,
} from '@/lib/flags/useVerticalPacks';
import { VERTICALES } from '@/lib/flags/verticales';
import {
  actualizarCacheOrganizacionHeader,
  leerVerticalCacheOrganizacionHeader,
  limpiarCacheOrganizacionHeader,
  suscribirCacheOrganizacionHeader,
} from '@/lib/organizations/headerCache';
import {
  ETIQUETA_WORKSPACE_EN_CARGA,
  obtenerTabsNavegacionPorRol,
} from '@/lib/organizations/navegacion';
import {
  ESPECIALIDADES,
  categoriasServicioPresentes,
  nombreCategoriaServicio,
} from '@/lib/especialidades';
import { contarConPlural } from '@/lib/utils';

vi.mock('next/navigation', () => ({
  usePathname: () => '/agenda',
  useRouter: () => ({ push: () => {}, replace: () => {} }),
}));

const RAIZ = process.cwd();

function leer(rutaRelativa: string): string {
  return readFileSync(path.join(RAIZ, rutaRelativa), 'utf8');
}

/** Texto visible de un HTML, sin etiquetas ni atributos. */
function textoVisible(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

const TEXTOS_PELUQUERIA = /silla|capilar|balayage|colorimetr/i;

afterEach(() => {
  limpiarCacheOrganizacionHeader();
});

describe('Paso 2 · #01: sin destello de peluquería mientras se resuelve la especialidad', () => {
  it('en carga los packs quedan apagados y la etiqueta del Workspace es neutra', () => {
    const enCarga = resolverPacksEnCarga();
    expect(enCarga.cargandoVertical).toBe(true);
    expect(enCarga.hairClinical.packActivo).toBe(false);
    expect(enCarga.hairClinical.colorimetria).toBe(false);
    expect(enCarga.hairClinical.diagnosticoCapilar).toBe(false);
    expect(enCarga.hairClinical.reglasColorimetria).toEqual([]);
    expect(enCarga.packs.hair_clinical_pack).toBe(false);
    expect(enCarga.etiquetaWorkspace).toEqual(ETIQUETA_WORKSPACE_EN_CARGA);
    expect(Object.values(enCarga.etiquetaWorkspace).join(' ')).not.toMatch(TEXTOS_PELUQUERIA);
  });

  it('el barril @/lib/flags no arrastra el hook cliente a las rutas de servidor', () => {
    // `lib/subscription/plans.ts` (importado por /api/pagos/checkout) usa el barril:
    // si reexportara el hook, `useSyncExternalStore` rompería el build de servidor.
    const barril = leer('lib/flags/index.ts');
    expect(barril).toContain("export * from './packsOrganizacion';");
    expect(barril).not.toContain('useVerticalPacks');
    expect(leer('lib/flags/packsOrganizacion.ts')).not.toMatch(/from 'react'/);
    for (const archivo of [
      'app/page.tsx',
      'app/clientas/page.tsx',
      'app/clientas/[id]/page.tsx',
      'app/clientas/nueva/page.tsx',
      'app/agenda/page.tsx',
      'app/reportes/page.tsx',
      'app/configuracion/precios/page.tsx',
    ]) {
      expect(leer(archivo)).toContain("import { useVerticalPacks } from '@/lib/flags/useVerticalPacks';");
    }
  });

  it('la especialidad sale de la página y, mientras carga, de la caché de sesión', () => {
    expect(resolverVerticalConocida(undefined, undefined)).toBeUndefined();
    expect(resolverVerticalConocida({ vertical: undefined }, undefined)).toBeUndefined();
    expect(resolverVerticalConocida(undefined, 'nail_bar')).toBe('nail_bar');
    expect(resolverVerticalConocida({ vertical: undefined }, 'beauty_lounge')).toBe(
      'beauty_lounge'
    );
    expect(resolverVerticalConocida({ vertical: 'spa_estetica' }, 'nail_bar')).toBe(
      'spa_estetica'
    );
    // Una cuenta sin organización conserva la vertical por defecto (compatibilidad).
    expect(resolverVerticalConocida(null, undefined)).toBeNull();
    // Si la lectura de la página falló pero la caché ya la conoce, manda la caché.
    expect(resolverVerticalConocida(null, 'nail_bar')).toBe('nail_bar');
  });

  it.each(VERTICALES)('con la especialidad en caché (%s) no hay estado de carga', (vertical) => {
    vi.stubEnv('NEXT_PUBLIC_VELLI_FLAGS', '');
    const packs = resolverPacksVerticalConocida(resolverVerticalConocida(undefined, vertical));
    expect(packs.cargandoVertical).toBe(false);
    expect(packs.verticalEfectiva).toBe(vertical);
    expect(packs.hairClinical.packActivo).toBe(vertical === 'hair_studio');
    vi.unstubAllEnvs();
  });

  it('una cuenta sin organización sigue en hair_studio por compatibilidad', () => {
    vi.stubEnv('NEXT_PUBLIC_VELLI_FLAGS', '');
    const packs = resolverPacksVerticalConocida(null);
    expect(packs.cargandoVertical).toBe(false);
    expect(packs.verticalEfectiva).toBe('hair_studio');
    expect(packs.hairClinical.packActivo).toBe(true);
    vi.unstubAllEnvs();
  });

  it('el render del servidor ignora la caché de sesión y no pinta peluquería', () => {
    // Aunque la memoria del módulo tenga una especialidad, el HTML inicial no
    // la usa: es memoria compartida en el servidor y debe coincidir con la
    // primera pintura del navegador.
    actualizarCacheOrganizacionHeader({ vertical: 'hair_studio' });

    function Sonda({ org }: { org?: OrigenOrganizacionPacks | null }) {
      const packs = useVerticalPacks(org);
      return createElement(
        'p',
        null,
        `${packs.cargandoVertical}|${packs.hairClinical.packActivo}|${packs.etiquetaWorkspace.label}`
      );
    }

    expect(renderToStaticMarkup(createElement(Sonda, { org: undefined }))).toBe(
      '<p>true|false|Atención</p>'
    );
    expect(
      renderToStaticMarkup(createElement(Sonda, { org: { vertical: 'nail_bar' } }))
    ).toBe('<p>false|false|Atención en mesa</p>');
  });

  it('la caché avisa a quien la escucha solo cuando cambia, y al limpiarse', () => {
    const oyente = vi.fn();
    const desuscribir = suscribirCacheOrganizacionHeader(oyente);

    actualizarCacheOrganizacionHeader({ vertical: 'nail_bar' });
    expect(oyente).toHaveBeenCalledTimes(1);
    expect(leerVerticalCacheOrganizacionHeader()).toBe('nail_bar');

    actualizarCacheOrganizacionHeader({ vertical: 'nail_bar' });
    expect(oyente).toHaveBeenCalledTimes(1);

    limpiarCacheOrganizacionHeader();
    expect(oyente).toHaveBeenCalledTimes(2);
    expect(leerVerticalCacheOrganizacionHeader()).toBeUndefined();

    desuscribir();
    actualizarCacheOrganizacionHeader({ vertical: 'spa_estetica' });
    expect(oyente).toHaveBeenCalledTimes(2);
  });

  it('las pestañas usan una etiqueta neutra mientras no hay especialidad', () => {
    expect(obtenerTabsNavegacionPorRol('owner')[0].label).toBe('Atención');
    expect(obtenerTabsNavegacionPorRol('specialist')[0].shortLabel).toBe('Atención');
    expect(obtenerTabsNavegacionPorRol('owner', null)[0].label).toBe('Atención en silla');
    expect(obtenerTabsNavegacionPorRol('owner', 'nail_bar')[0].label).toBe('Atención en mesa');
  });

  it('la cabecera no pinta "silla" con la vertical en null mientras la página carga', async () => {
    const { default: VelvetTopHeader } = await import('@/components/v2/VelvetTopHeader');

    const cargando = textoVisible(
      renderToStaticMarkup(
        createElement(VelvetTopHeader, { rolOrganizacion: null, verticalOrganizacion: null })
      )
    );
    expect(cargando).toContain('Atención');
    expect(cargando).not.toMatch(TEXTOS_PELUQUERIA);

    actualizarCacheOrganizacionHeader({ vertical: 'nail_bar' });
    const conCache = textoVisible(
      renderToStaticMarkup(createElement(VelvetTopHeader, { verticalOrganizacion: null }))
    );
    expect(conCache).toContain('Atención en mesa');
    expect(conCache).not.toMatch(TEXTOS_PELUQUERIA);

    const resuelta = textoVisible(
      renderToStaticMarkup(createElement(VelvetTopHeader, { verticalOrganizacion: 'hair_studio' }))
    );
    expect(resuelta).toContain('Atención en silla');
  });

  it('Atención arranca con esqueleto neutro, sin servicios semilla capilares ni ticket', () => {
    const fuente = leer('app/page.tsx');
    expect(fuente).not.toContain("construirServiciosRespaldoLocal('hair_studio')");
    expect(fuente).toContain('useState<ServicioSalon[]>([])');
    expect(fuente).toContain('<EsqueletoAtencion');
    expect(fuente).toMatch(/if \(!datosListos\) \{/);
    expect(fuente).toContain('verticalOrganizacion={cargandoVertical ? undefined : verticalEfectiva}');
  });

  it.each([
    'app/page.tsx',
    'app/clientas/page.tsx',
    'app/clientas/[id]/page.tsx',
    'app/clientas/nueva/page.tsx',
    'app/agenda/page.tsx',
  ])('%s no inicializa la organización como resuelta antes de leerla', (archivo) => {
    const fuente = leer(archivo);
    expect(fuente).not.toMatch(/useState<OrganizacionPanelResumen \| null>\(null\)/);
    expect(fuente).toMatch(/useState<OrganizacionPanelResumen \| null \| undefined>\(\s*undefined\s*\)/);
  });

  it.each(['app/reportes/page.tsx', 'app/configuracion/precios/page.tsx'])(
    '%s no arranca con hair_studio por defecto',
    (archivo) => {
      const fuente = leer(archivo);
      expect(fuente).not.toMatch(
        /\[verticalOrg, setVerticalOrg\] = useState<VerticalSalon>\('hair_studio'\)/
      );
      expect(fuente).toContain(
        'const [verticalCargada, setVerticalCargada] = useState<VerticalSalon | undefined>(undefined);'
      );
      expect(fuente).toContain('useVerticalPacks({');
      expect(fuente).toContain('cargandoVertical ? undefined : verticalOrg');
    }
  );
});

describe('Paso 2 · #10: FilterBar en Atención con las categorías reales del estudio', () => {
  it('nombra cada categoría con su especialidad y nunca con la de otra', () => {
    expect(nombreCategoriaServicio('nail_bar', 'peinado')).toBe('Pedicura / spa de pies');
    expect(nombreCategoriaServicio('nail_bar', 'tratamiento')).toBe('Sistemas (acrílico / gel)');
    expect(nombreCategoriaServicio('nail_bar', 'otro')).toBe('Manicura / semipermanente');
    expect(nombreCategoriaServicio('barber_studio', 'color')).toBe('Camuflaje / color');
    expect(nombreCategoriaServicio('hair_studio', 'peinado')).toBe('Peinado / cepillado');
    expect(nombreCategoriaServicio('hair_studio', 'otro')).toBe('Otros');
    // Categoría que la especialidad no describe (color importado en uñas): nombre neutro.
    expect(nombreCategoriaServicio('nail_bar', 'color')).toBe('Color');
    expect(nombreCategoriaServicio('nail_bar', null)).toBe('Manicura / semipermanente');
  });

  it('en uñas no aparecen "Peinado y diseño" ni "Tratamiento"', () => {
    const servicios = [
      { categoria: 'otro' },
      { categoria: 'peinado' },
      { categoria: 'tratamiento' },
      { categoria: 'otro' },
    ];
    const etiquetas = categoriasServicioPresentes('nail_bar', servicios).map((c) => c.etiqueta);
    expect(etiquetas).not.toContain('Peinado y diseño');
    expect(etiquetas).not.toContain('Tratamiento');
    expect(etiquetas).not.toContain('Peinado');
  });

  it('solo muestra las categorías que usan los servicios, con conteo y en el orden de la especialidad', () => {
    const categorias = categoriasServicioPresentes('nail_bar', [
      { categoria: 'peinado' },
      { categoria: 'otro' },
      { categoria: 'otro' },
      { categoria: 'color' },
    ]);
    expect(categorias).toEqual([
      { id: 'otro', etiqueta: 'Manicura / semipermanente', conteo: 2 },
      { id: 'peinado', etiqueta: 'Pedicura / spa de pies', conteo: 1 },
      { id: 'color', etiqueta: 'Color', conteo: 1 },
    ]);
    expect(categoriasServicioPresentes('spa_estetica', [])).toEqual([]);
  });

  it.each(Object.keys(ESPECIALIDADES))('las categorías de %s tienen nombres distintos entre sí', (vertical) => {
    const todas = categoriasServicioPresentes(
      vertical,
      [
        'color',
        'decoloracion',
        'tratamiento',
        'corte',
        'alisado',
        'rizos',
        'peinado',
        'cuero_cabelludo',
        'extensiones',
        'otro',
      ].map((categoria) => ({ categoria }))
    );
    const etiquetas = todas.map((c) => c.etiqueta);
    expect(new Set(etiquetas).size).toBe(etiquetas.length);
  });

  it('pluraliza cantidades sin "(s)" ni "1 clientes"', () => {
    expect(contarConPlural(1, 'cliente', 'clientes')).toBe('1 cliente');
    expect(contarConPlural(0, 'cliente', 'clientes')).toBe('0 clientes');
    expect(contarConPlural(2, 'cliente', 'clientes')).toBe('2 clientes');
    expect(contarConPlural(1250, 'cliente', 'clientes')).toBe('1.250 clientes');
  });

  it('Atención usa FilterBar con categorías dinámicas y el buscador de clientes en plural', () => {
    const fuente = leer('app/page.tsx');
    expect(fuente).toContain('<FilterBar');
    expect(fuente).toContain('categoriasServicioPresentes(verticalEfectiva, servicios)');
    expect(fuente).not.toContain('Peinado y diseño');
    expect(fuente).not.toContain('ETIQUETA_CATEGORIA_SERVICIO');
    expect(fuente).not.toContain('`Buscar entre ${todasClientas.length} clientes…`');
    expect(fuente).toMatch(/contarConPlural\(\s*todasClientas\.length,\s*'cliente',\s*'clientes'\s*\)/);
  });
});

describe('Paso 2 · #13 y #18: selector buscable en lugar de muros de botones', () => {
  const opciones = [
    { id: 's1', etiqueta: 'Manicura rusa', categoria: 'otro', textoBusqueda: 'Manicura / semipermanente', detalle: '$45.000 · 60 min' },
    { id: 's2', etiqueta: 'Pedicura spa', categoria: 'peinado', textoBusqueda: 'Pedicura / spa de pies' },
    { id: 's3', etiqueta: 'Uñas esculpidas', categoria: 'tratamiento', textoBusqueda: 'Sistemas (acrílico / gel)' },
    { id: 's4', etiqueta: 'Retiro de gel', categoria: 'corte', insignia: 'Inactivo', atenuada: true },
  ];

  it('filtra sin importar tildes ni mayúsculas, también por el nombre de la categoría', async () => {
    const { filtrarOpcionesSelector } = await import('@/components/v2/SelectorBuscable');
    expect(filtrarOpcionesSelector(opciones, { busqueda: 'UNAS' }).map((o) => o.id)).toEqual(['s3']);
    expect(filtrarOpcionesSelector(opciones, { busqueda: 'acrilico' }).map((o) => o.id)).toEqual(['s3']);
    expect(filtrarOpcionesSelector(opciones, { categoria: 'peinado' }).map((o) => o.id)).toEqual(['s2']);
    expect(filtrarOpcionesSelector(opciones, { categoria: 'todas' })).toHaveLength(4);
    expect(filtrarOpcionesSelector(opciones, { busqueda: 'cejas' })).toEqual([]);
  });

  it('pinta buscador, píldoras, la opción general y marca la elegida', async () => {
    const { default: SelectorBuscable } = await import('@/components/v2/SelectorBuscable');
    const html = renderToStaticMarkup(
      createElement(SelectorBuscable, {
        etiqueta: 'Servicio aplicable',
        opciones,
        valor: 's2',
        onChange: () => {},
        placeholder: 'Buscar servicio…',
        opcionGeneral: { id: '', etiqueta: 'Todos los servicios' },
        categorias: [
          { id: 'todas', etiqueta: 'Todos', conteo: 4 },
          { id: 'otro', etiqueta: 'Manicura / semipermanente', conteo: 1 },
          { id: 'peinado', etiqueta: 'Pedicura / spa de pies', conteo: 1 },
        ],
      })
    );
    expect(html).toContain('role="search"');
    expect(html).toContain('aria-label="Servicio aplicable"');
    expect(html).toContain('Todos los servicios');
    expect(html).toMatch(/aria-pressed="true"[^>]*>(?:(?!<\/button>).)*Pedicura spa/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>(?:(?!<\/button>).)*Manicura rusa/);
    expect(html).toContain('Inactivo');
    expect(html).toContain('Pedicura / spa de pies');
  });

  it('usa solo tokens de la Base Neutra, sin hex sueltos, sombras ni radios grandes', () => {
    const fuente = leer('components/v2/SelectorBuscable.tsx');
    expect(fuente).not.toMatch(/#[0-9A-Fa-f]{3,6}\b/);
    expect(fuente).not.toMatch(/rounded-(?:xl|2xl|3xl|full)|shadow-/);
  });

  it('Servicios y tarifas, Reglas de comisión y el simulador usan el selector; Insumos tiene selector rápido', () => {
    const fuente = leer('app/configuracion/precios/page.tsx');
    expect(fuente.match(/<SelectorBuscable/g)).toHaveLength(3);
    expect(fuente).toContain('etiqueta="Servicio aplicable"');
    expect(fuente).toContain('etiqueta="Servicio a simular"');
    expect(fuente).toContain("opcionGeneral={{ id: '', etiqueta: 'Todos los servicios'");
    // Ningún muro de botones recorre todos los servicios.
    expect(fuente).not.toMatch(/\{servicios\.map\(\(s\) => \{\s*const active/);
    expect(fuente).not.toMatch(/\{servicios\.map\(\(srv\) => \{\s*const seleccionado/);
    // Selector rápido dentro de Insumos y costos, agrupado por categoría.
    expect(fuente).toContain('aria-label="Elegir el servicio cuyos insumos quieres editar"');
    expect(fuente).toContain('<optgroup key={grupo.id} label={grupo.etiqueta}>');
  });
});

describe('Paso 2 · #06 (parcial): Equipo sin UUID y con "Especialista principal"', () => {
  it('normaliza el nombre semilla heredado sin tocar los demás nombres', async () => {
    const { normalizarNombreEspecialista, NOMBRE_ESPECIALISTA_SEMILLA } = await import(
      '@/lib/cotizador/db'
    );
    expect(NOMBRE_ESPECIALISTA_SEMILLA).toBe('Especialista principal');
    expect(normalizarNombreEspecialista('Especialista Principal')).toBe('Especialista principal');
    expect(normalizarNombreEspecialista('  ESPECIALISTA PRINCIPAL ')).toBe('Especialista principal');
    expect(normalizarNombreEspecialista('Ana María')).toBe('Ana María');
  });

  it('etiqueta a los miembros con nombre y rol, sin fragmentos del identificador', async () => {
    const { etiquetasMiembrosOrganizacion } = await import('@/lib/organizations');
    expect(
      etiquetasMiembrosOrganizacion([
        { nombre: 'Ana', role: 'specialist' },
        { nombre: null, role: 'manager' },
        { nombre: 'Titular Norte', role: 'owner' },
      ])
    ).toEqual([
      'Ana · Especialista',
      'Administración · sin nombre en su perfil',
      'Titular Norte · Titular',
    ]);
    // Dos cuentas con la misma etiqueta se numeran para distinguirlas.
    expect(
      etiquetasMiembrosOrganizacion([
        { nombre: '', role: 'specialist' },
        { nombre: 'Ana', role: 'specialist' },
        { nombre: '   ', role: 'specialist' },
      ])
    ).toEqual([
      'Especialista · sin nombre en su perfil (1)',
      'Ana · Especialista',
      'Especialista · sin nombre en su perfil (2)',
    ]);
  });

  it('el listado de miembros ya no muestra "(33bb2fe9)" ni "usuario 33bb2fe9"', async () => {
    const { listarMiembrosOrganizacionCliente } = await import('@/lib/organizations');
    const filas = [
      { id: 'm1', organization_id: 'org-1', user_id: '33bb2fe9-1111-4222-8333-444455556666', role: 'specialist', active: true, created_at: '2026-11-01' },
      { id: 'm2', organization_id: 'org-1', user_id: '9a8b7c6d-1111-4222-8333-444455556666', role: 'manager', active: true, created_at: '2026-11-02' },
    ];
    const cliente = {
      from: (tabla: string) => {
        if (tabla === 'organization_members') {
          return {
            select: () => ({
              eq: () => ({ eq: () => ({ order: async () => ({ data: filas, error: null }) }) }),
            }),
          };
        }
        return {
          select: () => ({
            in: async () => ({
              data: [{ id: '33bb2fe9-1111-4222-8333-444455556666', nombre: 'Camila' }],
            }),
          }),
        };
      },
    };
    const miembros = await listarMiembrosOrganizacionCliente(cliente as never, 'org-1');
    expect(miembros.map((m) => m.displayLabel)).toEqual([
      'Camila · Especialista',
      'Administración · sin nombre en su perfil',
    ]);
    for (const m of miembros) {
      expect(m.displayLabel).not.toMatch(/33bb2fe9|9a8b7c6d|usuario /);
    }
  });

  it('la semilla crea "Especialista principal" y el formulario de Equipo queda alineado', () => {
    const db = leer('lib/cotizador/db.ts');
    expect(db).toContain('{ nombre: NOMBRE_ESPECIALISTA_SEMILLA, activo: true }');
    expect(db).not.toContain("nombre: 'Especialista Principal'");

    const precios = leer('app/configuracion/precios/page.tsx');
    expect(precios).toContain(
      'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2.5 items-end'
    );
    // Paso 4 (#05/#06): el selector se llama «Cuenta de acceso» y lista correos reales.
    expect(precios).toContain('Cuenta de acceso');
  });
});

describe('Paso 2 · #17: micro-UI de Servicios y tarifas y botón "Hoy" en Agenda', () => {
  it('los ejemplos de insumos de uñas no mezclan barbería ni spa', () => {
    const { insumo, marca, servicio } = ESPECIALIDADES.nail_bar.ejemplos;
    for (const ajeno of ['Wahl', 'Cuchillas', 'Germaine', 'barba', 'Balayage']) {
      expect(`${insumo} ${marca} ${servicio}`).not.toContain(ajeno);
    }
  });

  it('ninguna especialidad usa las marcas de ejemplo de otra', () => {
    const marcasPorEspecialidad = Object.values(ESPECIALIDADES).map((esp) => ({
      id: esp.id,
      marcas: esp.ejemplos.marca
        .replace(/^Ej\.\s*/, '')
        .split(',')
        .map((m) => m.trim()),
      texto: `${esp.ejemplos.servicio} ${esp.ejemplos.insumo} ${esp.ejemplos.marca}`,
    }));
    for (const propia of marcasPorEspecialidad) {
      for (const otra of marcasPorEspecialidad) {
        if (otra.id === propia.id) continue;
        for (const marca of otra.marcas) expect(propia.texto).not.toContain(marca);
      }
    }
  });

  it('Servicios y tarifas: "Categoría" a secas, placeholders de la especialidad, sin flecha y selección unificada', () => {
    const fuente = leer('app/configuracion/precios/page.tsx');
    expect(fuente).not.toContain('Giro activo');
    expect(fuente).not.toContain('Organic Nails, Wahl, Germaine');
    expect(fuente).not.toContain('Kit desechable, Cuchillas');
    expect(fuente).toContain('placeholder={ESPECIALIDADES[verticalOrg].ejemplos.insumo}');
    expect(fuente).toContain('placeholder={ESPECIALIDADES[verticalOrg].ejemplos.marca}');
    expect(fuente).not.toContain('ArrowLeft');
    expect(fuente).not.toContain('Volver a configuración');
    // Redondeo ($1.000) y unidad (Und.) seleccionados con el mismo estilo que el resto.
    const bloque = (desde: string, hasta: string) =>
      fuente.slice(fuente.indexOf(desde), fuente.indexOf(hasta, fuente.indexOf(desde)));
    for (const seccion of [
      bloque('Redondeo comercial', 'Vigencia de cotización'),
      bloque('Unidad de medida', 'Presentación ({prodUnidad})'),
    ]) {
      // «Aire» (§5.3): control segmentado, activo blanco con borde de control; sin relleno negro.
      expect(seccion).toContain('claseSegmento(active)');
      expect(seccion).not.toContain("'bg-tinta text-white");
      expect(seccion).toContain('aria-pressed={active}');
      expect(seccion).not.toContain("? 'bg-[#F4F4F5]");
    }
  });

  it('"Hoy" usa la fecha de Bogotá aunque en UTC ya sea mañana', async () => {
    const { hoyBogotaYmd, periodoIncluyeHoyBogota } = await import('@/lib/agenda/disponibilidad');
    const nocheBogota = new Date('2026-12-01T03:00:00Z'); // 30 nov, 10:00 p. m. en Bogotá
    expect(hoyBogotaYmd(nocheBogota)).toBe('2026-11-30');
    expect(periodoIncluyeHoyBogota(['2026-11-30'], nocheBogota)).toBe(true);
    expect(periodoIncluyeHoyBogota(['2026-12-01'], nocheBogota)).toBe(false);
    expect(hoyBogotaYmd(new Date('2026-12-01T05:00:00Z'))).toBe('2026-12-01');
  });

  it('Agenda tiene el botón "Hoy" y deja la fecha como texto', () => {
    const fuente = leer('app/agenda/page.tsx');
    expect(fuente).toContain('aria-label="Ir a hoy"');
    expect(fuente).toContain('onClick={() => setFechaBaseYmd(hoyBogotaYmd())}');
    // Paso 3 (#07): compara con los días del periodo visible; en la vista
    // mensual eso excluye los días vecinos que completan la grilla.
    expect(fuente).toContain('disabled={periodoIncluyeHoyBogota(rangoConsulta.diasPeriodo)}');
  });
});

describe('Paso 2 · #12 (parcial) y #15: Reportes con conteos reales y textos claros', () => {
  const ahora = new Date('2026-11-30T15:00:00Z');
  const hace10Dias = '2026-11-20T15:00:00Z';

  it('identifica los insumos semilla y su especialidad por el código', async () => {
    const { especialidadInsumoSemilla, esInsumoSemillaDeOtraEspecialidad } = await import(
      '@/lib/semilla-financiera'
    );
    expect(especialidadInsumoSemilla({ codigo: 'TIN-PRO-60' })).toBe('hair_studio');
    expect(especialidadInsumoSemilla({ codigo: 'OTRO-1' })).toBeNull();
    expect(especialidadInsumoSemilla(null)).toBeNull();

    const tinteSemilla = { perfilExtendido: { codigo: 'TIN-PRO-60' } };
    expect(esInsumoSemillaDeOtraEspecialidad(tinteSemilla, { vertical: 'nail_bar' })).toBe(true);
    expect(esInsumoSemillaDeOtraEspecialidad(tinteSemilla, { vertical: 'hair_studio' })).toBe(false);
    // Un salón híbrido que también hace peluquería sí usa el tinte.
    expect(
      esInsumoSemillaDeOtraEspecialidad(tinteSemilla, {
        vertical: 'nail_bar',
        verticalesActivas: ['nail_bar', 'hair_studio'],
      })
    ).toBe(false);
    expect(esInsumoSemillaDeOtraEspecialidad({ perfilExtendido: {} }, { vertical: 'nail_bar' })).toBe(
      false
    );
  });

  it('"Costos de insumos verificados" no cuenta archivados ni semillas de otra especialidad', async () => {
    const { calcularMadurezDatosNegocio, insumosQueCuentanEnCostos } = await import(
      '@/lib/datos/madurezDatos'
    );
    const productos = [
      { id: 'propio', activo: true, precioCompraCop: 35_000, presentacionCantidad: 15, precioActualizadoAt: hace10Dias },
      { id: 'archivado', activo: false, precioCompraCop: 20_000, presentacionCantidad: 10, precioActualizadoAt: hace10Dias },
      { id: 'tinte', activo: true, precioCompraCop: 27_900, presentacionCantidad: 60, precioActualizadoAt: hace10Dias, esSemillaDeOtraEspecialidad: true },
      { id: 'oxidante', activo: true, precioCompraCop: 32_000, presentacionCantidad: 1000, precioActualizadoAt: hace10Dias, esSemillaDeOtraEspecialidad: true },
    ];
    expect(insumosQueCuentanEnCostos(productos).map((p) => p.id)).toEqual(['propio']);

    const resultado = calcularMadurezDatosNegocio({
      vertical: 'nail_bar',
      servicios: [],
      productos,
      cotizacionesCobradas: [],
      citasCompletadasRecientes: 0,
      clientes: [],
      tieneReglaComisionActiva: false,
      ahora,
    });
    const costos = resultado.dimensiones.find((d) => d.clave === 'costos_productos');
    expect(costos?.etiqueta).toBe('Costos de insumos verificados');
    expect(costos?.resumenEstado).toBe('1/1 insumos verificados (≤45 días)');
  });

  it.each([
    [1, '1 cierre reciente registrado'],
    [2, '2 cierres recientes registrados'],
  ])('pluraliza %i cierre(s) reciente(s)', async (cantidad, esperado) => {
    const { calcularMadurezDatosNegocio } = await import('@/lib/datos/madurezDatos');
    const resultado = calcularMadurezDatosNegocio({
      vertical: 'nail_bar',
      servicios: [],
      productos: [],
      cotizacionesCobradas: Array.from({ length: cantidad }, (_, i) => ({
        id: `c${i}`,
        cobradoAt: hace10Dias,
        precioCobradoCop: 50_000,
        costoProductoCop: 5_000,
        comisionCop: 20_000,
        registroConsumoEnSilla: false,
      })),
      citasCompletadasRecientes: 0,
      clientes: [],
      tieneReglaComisionActiva: true,
      ahora,
    });
    expect(resultado.dimensiones.find((d) => d.clave === 'consumo_real')?.resumenEstado).toBe(
      esperado
    );
  });

  it('Reportes: plurales sin "(s)", margen explícito, WhatsApp ausente en estilo neutro y sin matraz fuera de peluquería', () => {
    const fuente = leer('app/reportes/page.tsx');
    expect(fuente).not.toContain('pendiente(s)');
    expect(fuente).not.toContain('{kpis.cantidadPorCobrar} pendientes en caja');
    expect(fuente).toContain("contarConPlural(kpis.cantidadPorCobrar, 'pendiente', 'pendientes')");
    expect(fuente).toContain('Margen estudio: {item.margenPct}%');
    expect(fuente).not.toContain('{item.margenPct}% estudio');
    expect(fuente).not.toContain("'Sin WhatsApp registrado'");
    expect(fuente).toMatch(
      /href="\/configuracion\/precios\?pestana=comisiones"[\s\S]{0,400}bg-lienzo hover:bg-bento border border-borde-control text-tinta-2/
    );
    // Paso 4 (#24): la consulta incluye las especialidades activas del salón híbrido.
    expect(fuente).toContain(
      "tieneEspecialidad({ vertical: verticalOrg, verticalesActivas: verticalesOrg }, 'hair_studio')"
    );
    expect(fuente).toContain('<IconoInsumos size={18} />');
    expect(fuente).toContain('esSemillaDeOtraEspecialidad: esInsumoSemillaDeOtraEspecialidad(p, {');
  });
});

describe('Paso 2 · Insumos y costos: historial de compras y versionado de comisiones', () => {
  const movimiento = (
    id: string,
    productoId: string,
    createdAt: string,
    anterior: number,
    nuevo: number
  ) => ({
    id,
    organizationId: 'org-1',
    productoId,
    precioCompraAnterior: anterior,
    precioCompraNuevo: nuevo,
    presentacionCantidad: 60,
    unidad: 'g' as const,
    createdAt,
  });

  it('agrupa el historial por insumo del más reciente al más antiguo', async () => {
    const { historialComprasPorInsumo } = await import('@/lib/cotizador/historialCompras');
    const historial = historialComprasPorInsumo([
      movimiento('m1', 'tinte', '2026-10-01T10:00:00Z', 26_000, 27_900),
      movimiento('m2', 'gel', '2026-11-01T10:00:00Z', 30_000, 32_000),
      movimiento('m3', 'tinte', '2026-11-20T10:00:00Z', 27_900, 29_500),
    ]);
    expect(historial.tinte.map((m) => m.id)).toEqual(['m3', 'm1']);
    expect(historial.gel.map((m) => m.id)).toEqual(['m2']);
    expect(historialComprasPorInsumo([])).toEqual({});
  });

  it('describe la variación del precio y la presentación del envase', async () => {
    const { variacionPrecioCompra, formatearPresentacionInsumo } = await import(
      '@/lib/cotizador/historialCompras'
    );
    expect(variacionPrecioCompra({ precioCompraAnterior: 27_900, precioCompraNuevo: 29_500 })).toBe('+6%');
    expect(variacionPrecioCompra({ precioCompraAnterior: 100_000, precioCompraNuevo: 90_000 })).toBe('−10%');
    expect(variacionPrecioCompra({ precioCompraAnterior: 50_000, precioCompraNuevo: 50_000 })).toBe('0%');
    expect(variacionPrecioCompra({ precioCompraAnterior: 0, precioCompraNuevo: 50_000 })).toBeNull();
    expect(formatearPresentacionInsumo(1000, 'ml')).toBe('1.000 ml');
    expect(formatearPresentacionInsumo(60, 'g')).toBe('60 g');
    expect(formatearPresentacionInsumo(1, 'unidad')).toBe('1 und.');
  });

  it('Insumos y costos muestra el historial y lo refresca al cambiar un costo, sin editarlo', () => {
    const fuente = leer('app/configuracion/precios/page.tsx');
    expect(fuente).toContain('Historial de precio de compra');
    expect(fuente).toContain('await listarMovimientosCompraInsumos()');
    expect(fuente).toContain('if (costoAnterior !== actualizado.precioCompra) {');
    expect(fuente).not.toMatch(/movimientos_compra_insumos['"]\)\s*\.(?:update|delete|upsert)/);
  });

  it('Reglas de comisión explican versión y desactivación en lugar de "eliminar"', () => {
    const fuente = leer('app/configuracion/precios/page.tsx');
    expect(fuente).toContain('<span>Nueva versión</span>');
    expect(fuente).toContain('<span>Desactivar</span>');
    expect(fuente).toContain('Versión vigente desde ${vigenteDesde}');
    expect(fuente).toContain('Regla sugerida por Veli · aún sin guardar');
    expect(fuente).not.toContain('Regla de comisión eliminada');
    expect(fuente).not.toContain('aria-label="Eliminar regla"');
  });
});

describe('Paso 2 · #09, #22 y #23: insignia de prueba en la barra lateral y Vitrina unificada', () => {
  it('distingue la prueba gratuita del plan pagado', async () => {
    const { insigniaPlanSidebar } = await import('@/lib/subscription/plans');
    expect(insigniaPlanSidebar(null)).toBeNull();
    expect(insigniaPlanSidebar({ estado: 'trialing', plan: null, diasRestantes: 12 })).toEqual({
      texto: 'Prueba · 12 d',
      tono: 'prueba',
    });
    expect(insigniaPlanSidebar({ estado: 'trialing', plan: 'pro_ia', diasRestantes: 3 })).toEqual({
      texto: 'Prueba · 3 d',
      tono: 'alerta',
    });
    expect(insigniaPlanSidebar({ estado: 'trialing', plan: null, diasRestantes: null })).toEqual({
      texto: 'Prueba',
      tono: 'prueba',
    });
    expect(insigniaPlanSidebar({ estado: 'active', plan: 'pro', diasRestantes: 20 })).toEqual({
      texto: 'Salón',
      tono: 'plan',
    });
    expect(insigniaPlanSidebar({ estado: 'active', plan: 'pro_ia', diasRestantes: null })?.texto).toBe(
      'Corporativo'
    );
    expect(insigniaPlanSidebar({ estado: 'past_due', plan: 'basico', diasRestantes: 2 })).toEqual({
      texto: 'Estudio',
      tono: 'alerta',
    });
    expect(insigniaPlanSidebar({ estado: 'expired', plan: 'pro', diasRestantes: 0 })).toEqual({
      texto: 'Vencido',
      tono: 'alerta',
    });
    expect(insigniaPlanSidebar({ estado: 'active', plan: null, diasRestantes: null })).toBeNull();
  });

  it('la barra lateral usa la insignia y ya no inventa "Estudio" mientras carga', () => {
    const fuente = leer('components/v2/VelvetTopHeader.tsx');
    expect(fuente).toContain('const insigniaPlan = insigniaPlanSidebar(subLocal);');
    expect(fuente).toContain('mostrarPlanes && insigniaPlan && (');
    expect(fuente).not.toContain('nombrePlanCorto');
  });

  it('Vitrina se titula como el menú y no repite el enlace público de la cabecera', async () => {
    const { MAIN_NAV_TABS } = await import('@/lib/organizations/navegacion');
    const etiquetaMenu = MAIN_NAV_TABS.find((tab) => tab.key === 'vitrina')?.label;
    expect(etiquetaMenu).toBe('Vitrina y pedidos');

    const fuente = leer('app/vitrina/page.tsx');
    expect(fuente).toMatch(/<h1[^>]*>\s*Vitrina y pedidos\s*<\/h1>/);
    expect(fuente).not.toContain('Página pública y pedidos');
    expect(fuente).not.toContain('Ver página pública');
    expect(fuente).toContain('Copiar enlace público');
  });
});

describe('Paso 2 · /s/[slug]: categorías con mayúscula inicial y sin recorte', () => {
  it('deja solo la inicial en mayúscula', async () => {
    const { formatearCategoriaPublica } = await import('@/lib/vitrina/motor');
    expect(formatearCategoriaPublica('Barba y Afeitado')).toBe('Barba y afeitado');
    expect(formatearCategoriaPublica('CEJAS Y PESTAÑAS')).toBe('Cejas y pestañas');
    expect(formatearCategoriaPublica('  pestañas  ')).toBe('Pestañas');
    expect(formatearCategoriaPublica('')).toBe('');
    expect(formatearCategoriaPublica(null)).toBe('');
    // En la tienda solo sube la inicial: el estudio puede escribir marcas.
    expect(formatearCategoriaPublica('línea Olaplex', { conservarResto: true })).toBe('Línea Olaplex');
  });

  it('ninguna categoría pública de servicio usa mayúscula en cada palabra', async () => {
    const { formatearCategoriaVitrinaPorVertical } = await import('@/lib/vitrina/motor');
    const { CATALOGO_MAESTRO_COLOMBIA } = await import('@/lib/catalogos/catalogoMaestroColombia');
    const { mapearCategoriaCatalogoADb } = await import(
      '@/components/catalogos/SelectorCatalogoColombia'
    );
    const etiquetas = new Set<string>();
    for (const vertical of VERTICALES) {
      for (const codigo of ['color', 'decoloracion', 'tratamiento', 'corte', 'alisado', 'rizos', 'peinado', 'cuero_cabelludo', 'extensiones', 'otro']) {
        etiquetas.add(formatearCategoriaVitrinaPorVertical(codigo, vertical));
      }
      for (const proc of CATALOGO_MAESTRO_COLOMBIA.filter((p) => p.vertical === vertical)) {
        etiquetas.add(
          formatearCategoriaVitrinaPorVertical(mapearCategoriaCatalogoADb(proc), vertical, proc.nombre)
        );
        etiquetas.add(formatearCategoriaVitrinaPorVertical(proc.categoria, vertical, proc.nombre));
      }
    }
    for (const etiqueta of etiquetas) {
      expect(etiqueta.charAt(0)).toBe(etiqueta.charAt(0).toUpperCase());
      expect(etiqueta.slice(1)).toBe(etiqueta.slice(1).toLowerCase());
    }
    expect(etiquetas.has('Pestañas')).toBe(true);
  });

  it('las categorías usan navegación Aire con ícono/chips y las etiquetas no se fuerzan a mayúsculas', () => {
    const fuente = leer('components/vitrina/VitrinaPublicaClient.tsx');
    expect(fuente).toContain('aria-label="Categorías de la vitrina"');
    expect(fuente).toContain('aria-label="Categorías"');
    expect(fuente).toContain('border-marca-trazo');
    expect(fuente).not.toContain('v-noscroll flex gap-2 mt-3 overflow-x-auto');
    expect(fuente).not.toMatch(/uppercase[^"]*">\s*\{etiquetaCategoriaServicio\(srv\)\}/);
    expect(fuente).not.toMatch(/uppercase[^"]*">\s*\{prod\.category\}/);
    expect(fuente).toContain(
      'formatearCategoriaPublica(p.category, { conservarResto: true }) !== categoriaActiva'
    );
  });
});

describe('Paso 2 · /configuracion: privacidad, consentimientos, ayuda y Tu marca', () => {
  it('el consentimiento químico coincide con el catálogo maestro de cada especialidad', async () => {
    const { CATALOGO_MAESTRO_COLOMBIA } = await import('@/lib/catalogos/catalogoMaestroColombia');
    for (const vertical of VERTICALES) {
      const usaQuimicos = CATALOGO_MAESTRO_COLOMBIA.some(
        (p) =>
          p.vertical === vertical && p.veli_guardrail_action === 'allow_with_chemical_or_patch_consent'
      );
      expect(ESPECIALIDADES[vertical].consentimientoQuimico).toBe(usaQuimicos);
    }
  });

  it('solo pide consentimiento químico a las especialidades que lo usan', async () => {
    const { requiereConsentimientoQuimico } = await import('@/lib/especialidades');
    expect(requiereConsentimientoQuimico({ vertical: 'nail_bar' })).toBe(false);
    expect(requiereConsentimientoQuimico({ vertical: 'spa_estetica' })).toBe(false);
    expect(requiereConsentimientoQuimico({ vertical: 'hair_studio' })).toBe(true);
    expect(requiereConsentimientoQuimico({ vertical: 'barber_studio' })).toBe(true);
    expect(requiereConsentimientoQuimico({ vertical: 'beauty_lounge' })).toBe(true);
    expect(
      requiereConsentimientoQuimico({ vertical: 'nail_bar', verticalesActivas: ['nail_bar', 'hair_studio'] })
    ).toBe(true);
    // Cuenta sin organización: vertical por defecto (peluquería).
    expect(requiereConsentimientoQuimico({ vertical: null })).toBe(true);
  });

  it('la paleta nativa respeta el bloqueo de #3B0D1E aunque entregue minúsculas', async () => {
    const { esColorMarcaProhibido, normalizarHexVelvet } = await import('@/lib/organizations/brand');
    expect(esColorMarcaProhibido('#3b0d1e')).toBe(true);
    expect(esColorMarcaProhibido('#3B0D1E')).toBe(true);
    expect(normalizarHexVelvet('#3B0D1E', '#111111')).toBe('#111111');
    expect(normalizarHexVelvet('#12', '#111111')).toBe('#111111');
    expect(normalizarHexVelvet('#0f766e', '#111111')).toBe('#0F766E');
  });

  it('Configuración retira la ubicación, aclara consentimientos y soporte, y ordena Tu marca', () => {
    const fuente = leer('app/configuracion/page.tsx');
    // Sin interruptor de ubicación: ningún flujo activo lo consume.
    expect(fuente).not.toContain('Permitir capturar ubicación aproximada en fotos');
    expect(fuente).not.toContain('toggleGeo');
    // "clientes e historial" en lugar de "clientes y consultas".
    expect(fuente).not.toContain('clientes y consultas');
    expect(fuente.match(/clientes e historial/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    // Consentimientos sin "·" y el químico según la especialidad.
    expect(fuente).not.toContain('Consentimiento ·');
    expect(fuente).toContain('{mostrarConsentimientoQuimico && (');
    expect(fuente).toContain('title="Consentimiento de uso de imágenes"');
    // Soporte con acción y destino claros.
    expect(fuente).not.toContain('Centro de ayuda');
    expect(fuente).toContain('title="Escribir a soporte"');
    // Ola D2 (Bloque 2): Marca y enlace vive en Vitrina y pedidos; Configuración
    // enlaza a `/vitrina?pestana=marca`, y el panel de marca conserva la paleta
    // junto al hex y el pie legal sin razón social precargada.
    expect(fuente).toContain("router.push('/vitrina?pestana=marca')");
    const panelMarca = leer('components/vitrina/PanelMarcaEnlaceVitrina.tsx');
    expect(panelMarca).toContain('type="color"');
    expect(panelMarca).toContain('onChange={(e) => aplicarColorPrimario(e.target.value.toUpperCase())}');
    expect(panelMarca).toMatch(/const aplicarColorPrimario = \(raw: string\) => \{\s*if \(esColorMarcaProhibido\(raw\)\)/);
    expect(panelMarca).toContain('placeholder="Razón social y NIT (opcional)"');
    expect(panelMarca).not.toContain('SAS');
    // Sin accesos duplicados de la barra lateral.
    expect(fuente).not.toContain('Ir a {etiquetaWorkspace.shortLabel}');
    expect(fuente).not.toContain('Vitrina pública y pedidos web');
    expect(fuente).not.toContain('Menú de servicios, insumos y comisiones');
    // Ola D2: en móvil, Catálogo y equipo se abre desde el Drawer «Más»; el
    // acceso duplicado solo para móvil ya no existe.
    expect(fuente).not.toContain('title="Servicios y tarifas"');
    expect(fuente).not.toContain('<Calculator');
  });
});
