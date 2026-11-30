import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import FilterBar from '@/components/v2/FilterBar';
import {
  addWeeks,
  diasEntreFechasISO,
  fechaISODesdeValor,
  fechaISOEnZonaNegocio,
  formatDate,
  formatDateShort,
  horaEnZonaNegocio,
  instanteDesdeFechaHoraNegocio,
  sumarDiasISO,
  todayISO,
} from '@/lib/utils';
import {
  ESPECIALIDADES,
  LISTA_ESPECIALIDADES,
  especialidadesActivas,
  etiquetaCategoriaServicio,
  nombreEspecialidad,
  tieneEspecialidad,
} from '@/lib/especialidades';
import { VERTICALES } from '@/lib/flags/verticales';
import { obtenerEtiquetaWorkspacePorVertical } from '@/lib/organizations/navegacion';
import { GUIA_MEDICION_POR_VERTICAL } from '@/lib/datos/culturaDatos';

const RAIZ = process.cwd();

function escaparRegExp(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function listarArchivosTsRecursivo(dirAbs: string): string[] {
  const salida: string[] = [];
  for (const entrada of readdirSync(dirAbs)) {
    const ruta = path.join(dirAbs, entrada);
    const st = statSync(ruta);
    if (st.isDirectory()) {
      salida.push(...listarArchivosTsRecursivo(ruta));
    } else if (ruta.endsWith('.ts') || ruta.endsWith('.tsx')) {
      salida.push(ruta);
    }
  }
  return salida;
}

function quitarComentariosCodigo(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

function archivosConPatron(patron: RegExp): string[] {
  return ['app', 'lib', 'components']
    .flatMap((dir) => listarArchivosTsRecursivo(path.join(RAIZ, dir)))
    .filter((ruta) => patron.test(quitarComentariosCodigo(readFileSync(ruta, 'utf8'))))
    .map((ruta) => path.relative(RAIZ, ruta));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Paso 1 · #14: "hoy" y fechas calendario en America/Bogota', () => {
  it('a las 8:30 p. m. de Bogotá "hoy" sigue siendo el mismo día y no el día UTC', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T01:30:00Z'));
    expect(todayISO()).toBe('2026-11-29');
  });

  it('cambia de día a la medianoche de Bogotá (05:00 UTC)', () => {
    expect(fechaISOEnZonaNegocio(new Date('2026-11-30T04:59:59Z'))).toBe('2026-11-29');
    expect(fechaISOEnZonaNegocio(new Date('2026-11-30T05:00:00Z'))).toBe('2026-11-30');
  });

  it('respeta el cambio de año en Bogotá', () => {
    expect(fechaISOEnZonaNegocio(new Date('2027-01-01T03:00:00Z'))).toBe('2026-12-31');
  });

  it('rechaza instantes inválidos, igual que toISOString', () => {
    expect(() => fechaISOEnZonaNegocio(new Date('no es fecha'))).toThrow(RangeError);
    expect(() => sumarDiasISO('no es fecha', 1)).toThrow(RangeError);
  });

  it('deriva la fecha de registro de un created_at nocturno como fecha de Bogotá', () => {
    expect(fechaISODesdeValor('2026-11-30T01:23:45.123+00:00')).toBe('2026-11-29');
    expect(fechaISODesdeValor('2026-11-29')).toBe('2026-11-29');
    expect(fechaISODesdeValor(null)).toBe('');
    expect(fechaISODesdeValor(undefined)).toBe('');
    expect(fechaISODesdeValor('sin fecha')).toBe('');
  });

  it('suma y resta días calendario cruzando meses, años y bisiestos', () => {
    expect(sumarDiasISO('2026-11-29', 15)).toBe('2026-12-14');
    expect(sumarDiasISO('2026-12-25', 7)).toBe('2027-01-01');
    expect(sumarDiasISO('2028-02-28', 1)).toBe('2028-02-29');
    expect(sumarDiasISO('2026-03-01', -1)).toBe('2026-02-28');
    expect(addWeeks('2026-11-29', 2)).toBe('2026-12-13');
  });

  it('la vigencia de una cotización hecha de noche cuenta desde el día de Bogotá', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T02:00:00Z'));
    expect(sumarDiasISO(todayISO(), 15)).toBe('2026-12-14');
  });

  it('cuenta días calendario entre dos fechas', () => {
    expect(diasEntreFechasISO('2026-11-01', '2026-11-29')).toBe(28);
    expect(diasEntreFechasISO('2026-11-29', '2026-11-01')).toBe(-28);
    expect(diasEntreFechasISO('2026-12-31', '2027-01-01')).toBe(1);
    expect(diasEntreFechasISO('2026-11-30T01:30:00Z', '2026-11-29')).toBe(0);
  });

  it('interpreta la fecha y hora escritas del parche como hora de Bogotá', () => {
    expect(instanteDesdeFechaHoraNegocio('2026-11-29', '20:30').toISOString()).toBe(
      '2026-11-30T01:30:00.000Z'
    );
    expect(horaEnZonaNegocio(new Date('2026-11-30T01:30:00Z'))).toBe('20:30');
    expect(horaEnZonaNegocio(new Date('2026-11-30T05:00:00Z'))).toBe('00:00');
  });

  it('pinta una fecha calendario sin correrla un día hacia atrás', () => {
    expect(formatDate('2026-11-29')).toMatch(/^29\b/);
    expect(formatDateShort('2026-11-29')).toBe('29/11/2026');
    expect(formatDate('')).toBe('');
  });

  it('pinta un instante con la fecha de Bogotá', () => {
    expect(formatDate('2026-11-30T01:30:00+00:00')).toMatch(/^29\b/);
    expect(formatDateShort('2026-11-30T05:30:00Z')).toBe('30/11/2026');
  });
});

describe('Paso 1 · #14: micro-UI de /clientas', () => {
  const fuente = readFileSync(path.join(RAIZ, 'app', 'clientas', 'page.tsx'), 'utf8');

  it('no deja un punto suelto antes de la edad', () => {
    expect(fuente).not.toMatch(/·\s*\{c\.edad\}/);
  });

  it('no repite el acceso a configuración junto a "Nuevo"', () => {
    expect(fuente).not.toContain('SettingsIconButton');
  });
});

describe('Paso 1 · #14: guardarraíl contra fechas UTC', () => {
  it('ningún archivo de app, lib o components saca la fecha con toISOString()', () => {
    expect(
      archivosConPatron(
        /toISOString\(\)\s*\.(?:slice\(0,\s*10\)|substring\(0,\s*10\)|split\(['"]T['"]\)\[0\])/
      )
    ).toEqual([]);
  });

  it('ningún archivo deriva la fecha de un instante guardado cortando su texto ISO', () => {
    expect(
      archivosConPatron(
        /\b(?:cobradoAt|createdAt|created_at|updatedAt|updated_at)\b[^;\n]*\.(?:slice|substring)\(0,\s*10\)/
      )
    ).toEqual([]);
  });
});

describe('Paso 1 · #25: tabla canónica de especialidades', () => {
  it('nombra las 5 especialidades una sola vez, en español y con mayúscula inicial', () => {
    expect(LISTA_ESPECIALIDADES.map((e) => e.id)).toEqual([...VERTICALES]);
    expect(LISTA_ESPECIALIDADES.map((e) => e.nombre)).toEqual([
      'Peluquería y color',
      'Uñas y manicura',
      'Barbería',
      'Spa y estética',
      'Cejas, pestañas y maquillaje',
    ]);
  });

  it('configuración, atención y guías de medición leen el mismo nombre', () => {
    for (const vertical of VERTICALES) {
      expect(obtenerEtiquetaWorkspacePorVertical(vertical).nombreGiro).toBe(
        ESPECIALIDADES[vertical].nombre
      );
      expect(GUIA_MEDICION_POR_VERTICAL[vertical].nombreVertical).toBe(
        ESPECIALIDADES[vertical].nombre
      );
    }
  });

  it('usa Peluquería y color para cuentas sin especialidad reconocida', () => {
    expect(nombreEspecialidad(null)).toBe('Peluquería y color');
    expect(nombreEspecialidad('desconocida')).toBe('Peluquería y color');
  });

  it('da la categoría propia del servicio según la especialidad del estudio', () => {
    expect(etiquetaCategoriaServicio('nail_bar', 'peinado')).toBe('Pedicura / spa de pies');
    expect(etiquetaCategoriaServicio('beauty_lounge', 'peinado')).toBe('Cejas / laminado');
    expect(etiquetaCategoriaServicio('hair_studio', 'corte')).toBe('Corte');
  });

  it('no inventa categoría si es genérica o ajena a la especialidad', () => {
    expect(etiquetaCategoriaServicio('hair_studio', 'otro')).toBeNull();
    expect(etiquetaCategoriaServicio('nail_bar', 'decoloracion')).toBeNull();
    expect(etiquetaCategoriaServicio('nail_bar', null)).toBeNull();
  });
});

describe('Paso 1 · #25: consulta única "¿tiene esta especialidad?"', () => {
  it('hoy responde con la especialidad guardada en la organización', () => {
    expect(tieneEspecialidad({ vertical: 'nail_bar' }, 'nail_bar')).toBe(true);
    expect(tieneEspecialidad({ vertical: 'nail_bar' }, 'hair_studio')).toBe(false);
  });

  it('trata una cuenta sin especialidad como Peluquería y color', () => {
    expect(especialidadesActivas(null)).toEqual(['hair_studio']);
    expect(tieneEspecialidad({ vertical: null }, 'hair_studio')).toBe(true);
  });

  it('queda lista para salones con varias especialidades (#24)', () => {
    const hibrido = {
      vertical: 'hair_studio',
      verticalesActivas: ['nail_bar', ' Barber_Studio ', 'inventada'],
    };
    expect(especialidadesActivas(hibrido)).toEqual(['hair_studio', 'nail_bar', 'barber_studio']);
    expect(tieneEspecialidad(hibrido, 'barber_studio')).toBe(true);
    expect(tieneEspecialidad(hibrido, 'spa_estetica')).toBe(false);
  });

  it('ignora una lista de especialidades vacía o sin valores válidos', () => {
    expect(especialidadesActivas({ vertical: 'spa_estetica', verticalesActivas: [] })).toEqual([
      'spa_estetica',
    ]);
    expect(
      especialidadesActivas({ vertical: 'spa_estetica', verticalesActivas: ['inventada'] })
    ).toEqual(['spa_estetica']);
  });
});

describe('Paso 1 · #25: guardarraíl de nombres únicos', () => {
  it('ningún otro archivo escribe a mano el nombre de una especialidad', () => {
    const nombres = [
      ...LISTA_ESPECIALIDADES.map((e) => e.nombre),
      'Uñas, cejas y pestañas',
      'Maquillaje y eventos',
    ];
    const patron = new RegExp(`['"\`](?:${nombres.map(escaparRegExp).join('|')})['"\`]`);
    expect(
      archivosConPatron(patron).filter((ruta) => ruta !== path.join('lib', 'especialidades.ts'))
    ).toEqual([]);
  });

  it('el importador explora el catálogo por especialidad con los nombres canónicos', () => {
    const fuente = readFileSync(
      path.join(RAIZ, 'components', 'catalogos', 'SelectorCatalogoColombia.tsx'),
      'utf8'
    );
    expect(fuente).toContain('Explorar catálogo por especialidad');
    expect(fuente).toContain('LISTA_ESPECIALIDADES');
    expect(fuente).not.toContain('Especialidad principal del estudio');
  });
});

describe('Paso 1 · #25: catálogo Colombia alineado con las especialidades', () => {
  it('escribe las categorías en español con mayúscula inicial', async () => {
    const { CATALOGO_MAESTRO_COLOMBIA } = await import('@/lib/catalogos/catalogoMaestroColombia');
    const enTitleCase = [...new Set(CATALOGO_MAESTRO_COLOMBIA.map((p) => p.categoria))].filter(
      (categoria) => categoria.split(' ').slice(1).some((palabra) => /^\p{Lu}/u.test(palabra))
    );
    expect(enTitleCase).toEqual([]);
  });

  it('ubica cejas y pestañas en "Cejas, pestañas y maquillaje" y no en uñas', async () => {
    const { CATALOGO_MAESTRO_COLOMBIA } = await import('@/lib/catalogos/catalogoMaestroColombia');
    const deCejasOPestanas = CATALOGO_MAESTRO_COLOMBIA.filter((p) =>
      /^(cejas|pestañas)$/i.test(p.categoria)
    );
    expect(deCejasOPestanas.length).toBeGreaterThan(0);
    expect(deCejasOPestanas.every((p) => p.vertical === 'beauty_lounge')).toBe(true);
  });

  it('el importador guarda cejas y pestañas en las categorías canónicas de su especialidad', async () => {
    const { CATALOGO_MAESTRO_COLOMBIA } = await import('@/lib/catalogos/catalogoMaestroColombia');
    const { mapearCategoriaCatalogoADb } = await import(
      '@/components/catalogos/SelectorCatalogoColombia'
    );
    for (const proc of CATALOGO_MAESTRO_COLOMBIA.filter((p) => p.vertical === 'beauty_lounge')) {
      const etiqueta = etiquetaCategoriaServicio('beauty_lounge', mapearCategoriaCatalogoADb(proc));
      if (proc.categoria === 'Cejas') expect(etiqueta).toBe('Cejas / laminado');
      if (proc.categoria === 'Pestañas') expect(etiqueta).toBe('Pestañas / lifting');
    }
  });
});

describe('Paso 1 · FilterBar reutilizable', () => {
  const base = { busqueda: '', onBusquedaChange: () => {}, placeholder: 'Buscar cliente' };

  it('pinta el buscador con nombre accesible y sin botón de limpiar cuando está vacío', () => {
    const html = renderToStaticMarkup(createElement(FilterBar, base));
    expect(html).toContain('role="search"');
    expect(html).toContain('aria-label="Buscar cliente"');
    expect(html).not.toContain('Limpiar búsqueda');
  });

  it('ofrece limpiar la búsqueda cuando hay texto', () => {
    const html = renderToStaticMarkup(createElement(FilterBar, { ...base, busqueda: 'ana' }));
    expect(html).toContain('aria-label="Limpiar búsqueda"');
  });

  it('marca la categoría activa y muestra los conteos', () => {
    const html = renderToStaticMarkup(
      createElement(FilterBar, {
        ...base,
        categorias: [
          { id: 'liso', etiqueta: 'Liso', conteo: 3 },
          { id: 'rizado', etiqueta: 'Rizado', conteo: 1 },
        ],
        categoriaActiva: 'rizado',
        etiquetaCategorias: 'Tipo de cabello',
      })
    );
    expect(html).toContain('aria-label="Tipo de cabello"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Rizado/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Liso/);
    expect(html).toMatch(/>Liso<span[^>]*>3<\/span>/);
  });

  it('pinta el control segmentado solo cuando recibe segmentos', () => {
    const sinGrupos = renderToStaticMarkup(
      createElement(FilterBar, { ...base, categorias: [], segmentos: [] })
    );
    expect(sinGrupos).not.toContain('role="group"');

    const conSegmentos = renderToStaticMarkup(
      createElement(FilterBar, {
        ...base,
        segmentos: [
          { id: 'activos', etiqueta: 'Activos' },
          { id: 'archivados', etiqueta: 'Archivados' },
        ],
        segmentoActivo: 'activos',
        etiquetaSegmentos: 'Estado',
      })
    );
    expect(conSegmentos).toContain('aria-label="Estado"');
    expect(conSegmentos).toMatch(/aria-pressed="true"[^>]*>Activos/);
  });

  it('usa solo tokens de la Base Neutra, sin hex sueltos, sombras ni radios grandes', () => {
    const fuente = readFileSync(path.join(RAIZ, 'components', 'v2', 'FilterBar.tsx'), 'utf8');
    expect(fuente).not.toMatch(/#[0-9A-Fa-f]{3,6}\b/);
    expect(fuente).not.toMatch(/rounded-(?:xl|2xl|3xl|full)|shadow-/);
  });

  it('Clientes ya usa FilterBar para buscar y filtrar', () => {
    const fuente = readFileSync(path.join(RAIZ, 'app', 'clientas', 'page.tsx'), 'utf8');
    expect(fuente).toContain('<FilterBar');
  });
});
