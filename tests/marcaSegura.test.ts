import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import manifestFn from '@/app/manifest';
import { VERTICALES, type VerticalSalon } from '@/lib/flags/verticales';
import {
  COLOR_MARCA_POR_DEFECTO_AIRE,
  PRESETS_COLOR_PRIMARIO_VELI,
  SUGERENCIAS_PRESETS_POR_VERTICAL,
  contraste,
  esColorMarcaProhibido,
  marcaSegura,
  obtenerPresetsColorPorVertical,
} from '@/lib/organizations';
import {
  COLOR_RESPALDO_VITRINA_PUBLICA,
  resolverColorAcentoVitrinaPublica,
} from '@/lib/vitrina/panel';

const BLANCO = '#FFFFFF';
const TINTA = '#191919';
const RAIZ = process.cwd();

interface CasoPruebaColor {
  readonly nombre: string;
  readonly entrada: string;
  readonly relleno: string;
  readonly texto: '#FFFFFF' | '#191919';
  readonly contrasteTexto: number;
  readonly formaBlanco: number;
  readonly trazo: string;
  readonly bordeVisible: boolean;
  readonly sirveComoTexto: boolean;
}

const DIECIOCHO_COLORES_PRUEBA: readonly CasoPruebaColor[] = [
  {
    nombre: 'Respaldo anterior (#151828)',
    entrada: '#151828',
    relleno: '#151828',
    texto: BLANCO,
    contrasteTexto: 17.6,
    formaBlanco: 17.6,
    trazo: '#151828',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Carbón (#111111)',
    entrada: '#111111',
    relleno: '#111111',
    texto: BLANCO,
    contrasteTexto: 18.88,
    formaBlanco: 18.88,
    trazo: '#111111',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Verde oscuro (#1F4D3A)',
    entrada: '#1F4D3A',
    relleno: '#1F4D3A',
    texto: BLANCO,
    contrasteTexto: 9.63,
    formaBlanco: 9.63,
    trazo: '#1F4D3A',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Petróleo (#0F4C5C)',
    entrada: '#0F4C5C',
    relleno: '#0F4C5C',
    texto: BLANCO,
    contrasteTexto: 9.51,
    formaBlanco: 9.51,
    trazo: '#0F4C5C',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Cereza (#9C1D48)',
    entrada: '#9C1D48',
    relleno: '#9C1D48',
    texto: BLANCO,
    contrasteTexto: 7.83,
    formaBlanco: 7.83,
    trazo: '#9C1D48',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Salvia oscura (#3E5C49)',
    entrada: '#3E5C49',
    relleno: '#3E5C49',
    texto: BLANCO,
    contrasteTexto: 7.42,
    formaBlanco: 7.42,
    trazo: '#3E5C49',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Café (#5A3A2B)',
    entrada: '#5A3A2B',
    relleno: '#5A3A2B',
    texto: BLANCO,
    contrasteTexto: 10.12,
    formaBlanco: 10.12,
    trazo: '#5A3A2B',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Gris oscuro (#3A3A3F)',
    entrada: '#3A3A3F',
    relleno: '#3A3A3F',
    texto: BLANCO,
    contrasteTexto: 11.31,
    formaBlanco: 11.31,
    trazo: '#3A3A3F',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Cobalto (#2348D1)',
    entrada: '#2348D1',
    relleno: '#2348D1',
    texto: BLANCO,
    contrasteTexto: 7.19,
    formaBlanco: 7.19,
    trazo: '#2348D1',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Rosa pastel uñas (#F7C6D9)',
    entrada: '#F7C6D9',
    relleno: '#F7C6D9',
    texto: TINTA,
    contrasteTexto: 11.75,
    formaBlanco: 1.5,
    trazo: '#B5889A',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    nombre: 'Nude cejas (#E8C4A8)',
    entrada: '#E8C4A8',
    relleno: '#E8C4A8',
    texto: TINTA,
    contrasteTexto: 10.79,
    formaBlanco: 1.63,
    trazo: '#AF8D73',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    nombre: 'Dorado lounge (#D4AF37)',
    entrada: '#D4AF37',
    relleno: '#D4AF37',
    texto: TINTA,
    contrasteTexto: 8.36,
    formaBlanco: 2.1,
    trazo: '#B39002',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    nombre: 'Menta pastel spa (#A8E6CF)',
    entrada: '#A8E6CF',
    relleno: '#A8E6CF',
    texto: TINTA,
    contrasteTexto: 12.46,
    formaBlanco: 1.41,
    trazo: '#639F8A',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    nombre: 'Rosa chicle (#FF69B4)',
    entrada: '#FF69B4',
    relleno: '#FF69B4',
    texto: TINTA,
    contrasteTexto: 6.64,
    formaBlanco: 2.65,
    trazo: '#F25DA9',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    nombre: 'Turquesa (#40E0D0)',
    entrada: '#40E0D0',
    relleno: '#40E0D0',
    texto: TINTA,
    contrasteTexto: 10.71,
    formaBlanco: 1.64,
    trazo: '#00A699',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    nombre: 'Rojo barbería (#C8102E)',
    entrada: '#C8102E',
    relleno: '#C8102E',
    texto: BLANCO,
    contrasteTexto: 5.88,
    formaBlanco: 5.88,
    trazo: '#C8102E',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Fucsia medio en zona muerta (#D9488F -> #CE3E86)',
    entrada: '#D9488F',
    relleno: '#CE3E86',
    texto: BLANCO,
    contrasteTexto: 4.51,
    formaBlanco: 4.51,
    trazo: '#CE3E86',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    nombre: 'Naranja (#F97316)',
    entrada: '#F97316',
    relleno: '#F97316',
    texto: TINTA,
    contrasteTexto: 6.27,
    formaBlanco: 2.8,
    trazo: '#F26D04',
    bordeVisible: true,
    sirveComoTexto: false,
  },
] as const;

const OCHO_PRESETS_ESPERADOS: ReadonlyArray<
  CasoPruebaColor & { readonly id: string; readonly label: string }
> = [
  {
    id: 'tinta',
    label: 'Tinta',
    nombre: 'Preset Tinta',
    entrada: '#191919',
    relleno: '#191919',
    texto: BLANCO,
    contrasteTexto: 17.58,
    formaBlanco: 17.58,
    trazo: '#191919',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    id: 'cacao',
    label: 'Cacao',
    nombre: 'Preset Cacao',
    entrada: '#4A3428',
    relleno: '#4A3428',
    texto: BLANCO,
    contrasteTexto: 11.58,
    formaBlanco: 11.58,
    trazo: '#4A3428',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    id: 'cobalto',
    label: 'Cobalto',
    nombre: 'Preset Cobalto',
    entrada: '#2348D1',
    relleno: '#2348D1',
    texto: BLANCO,
    contrasteTexto: 7.19,
    formaBlanco: 7.19,
    trazo: '#2348D1',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    id: 'bosque',
    label: 'Bosque',
    nombre: 'Preset Bosque',
    entrada: '#1F4D3A',
    relleno: '#1F4D3A',
    texto: BLANCO,
    contrasteTexto: 9.63,
    formaBlanco: 9.63,
    trazo: '#1F4D3A',
    bordeVisible: false,
    sirveComoTexto: true,
  },
  {
    id: 'chicle',
    label: 'Chicle',
    nombre: 'Preset Chicle',
    entrada: '#EF86AC',
    relleno: '#EF86AC',
    texto: TINTA,
    contrasteTexto: 7.26,
    formaBlanco: 2.42,
    trazo: '#DA7399',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    id: 'oro',
    label: 'Oro',
    nombre: 'Preset Oro',
    entrada: '#E9B949',
    relleno: '#E9B949',
    texto: TINTA,
    contrasteTexto: 9.63,
    formaBlanco: 1.83,
    trazo: '#BA8D0A',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    id: 'cielo',
    label: 'Cielo',
    nombre: 'Preset Cielo',
    entrada: '#8EC3E6',
    relleno: '#8EC3E6',
    texto: TINTA,
    contrasteTexto: 9.29,
    formaBlanco: 1.89,
    trazo: '#669ABC',
    bordeVisible: true,
    sirveComoTexto: false,
  },
  {
    id: 'salvia',
    label: 'Salvia',
    nombre: 'Preset Salvia',
    entrada: '#A9C2A1',
    relleno: '#A9C2A1',
    texto: TINTA,
    contrasteTexto: 9.14,
    formaBlanco: 1.92,
    trazo: '#839B7B',
    bordeVisible: true,
    sirveComoTexto: false,
  },
] as const;

describe('Dirección «Aire» · marcaSegura v2 · 18 colores de prueba (DESIGN.md §2.5)', () => {
  it.each(DIECIOCHO_COLORES_PRUEBA)(
    'resuelve $nombre con relleno, texto, trazo, bordeVisible, sirveComoTexto y contrastes exactos',
    (caso) => {
      const res = marcaSegura(caso.entrada);
      expect(res).toEqual({
        relleno: caso.relleno,
        texto: caso.texto,
        trazo: caso.trazo,
        bordeVisible: caso.bordeVisible,
        sirveComoTexto: caso.sirveComoTexto,
      });

      const contrasteRealTexto = contraste(res.texto, res.relleno);
      const formaRealBlanco = contraste(res.relleno, BLANCO);
      const trazoRealBlanco = contraste(res.trazo, BLANCO);

      expect(contrasteRealTexto).toBeGreaterThanOrEqual(4.5);
      expect(contrasteRealTexto).toBeCloseTo(caso.contrasteTexto, 2);
      expect(formaRealBlanco).toBeCloseTo(caso.formaBlanco, 2);
      expect(trazoRealBlanco).toBeGreaterThanOrEqual(3);
    }
  );

  it('normaliza minúsculas, espacios y respalda entradas inválidas con Tinta #191919', () => {
    expect(marcaSegura('  #d9488f  ')).toEqual(marcaSegura('#D9488F'));
    expect(marcaSegura('')).toEqual(marcaSegura('#191919'));
    expect(marcaSegura('invalido')).toEqual(marcaSegura('#191919'));
  });
});

describe('Dirección «Aire» · 8 presets aprobados y orden por vertical sin sesgo de género', () => {
  it('define exactamente los 8 presets de DESIGN.md §2.5 y cada uno alcanza >= 7:1 con su texto', () => {
    expect(COLOR_MARCA_POR_DEFECTO_AIRE).toBe('#191919');
    expect(PRESETS_COLOR_PRIMARIO_VELI).toEqual(
      OCHO_PRESETS_ESPERADOS.map((p) => ({
        id: p.id,
        hex: p.entrada,
        label: p.label,
      }))
    );

    for (const esperado of OCHO_PRESETS_ESPERADOS) {
      expect(esColorMarcaProhibido(esperado.entrada)).toBe(false);
      const res = marcaSegura(esperado.entrada);
      expect(res).toEqual({
        relleno: esperado.relleno,
        texto: esperado.texto,
        trazo: esperado.trazo,
        bordeVisible: esperado.bordeVisible,
        sirveComoTexto: esperado.sirveComoTexto,
      });
      // Los presets exigen piso AAA (>= 7:1) contra su color de texto.
      expect(contraste(res.texto, res.relleno)).toBeGreaterThanOrEqual(7);
      expect(contraste(res.texto, res.relleno)).toBeCloseTo(esperado.contrasteTexto, 2);
      expect(contraste(res.trazo, BLANCO)).toBeGreaterThanOrEqual(3);
    }
  });

  it('ordena las 4 primeras sugerencias por vertical según DESIGN.md §2.5 manteniendo visibles los 8 presets', () => {
    const ordenEsperado: Record<VerticalSalon, readonly string[]> = {
      hair_studio: ['Bosque', 'Chicle', 'Cielo', 'Tinta'],
      barber_studio: ['Tinta', 'Cobalto', 'Oro', 'Cacao'],
      nail_bar: ['Cobalto', 'Chicle', 'Salvia', 'Tinta'],
      spa_estetica: ['Salvia', 'Bosque', 'Cielo', 'Cacao'],
      beauty_lounge: ['Cacao', 'Oro', 'Chicle', 'Tinta'],
    };

    const aparicionesPorPreset = new Map<string, number>();

    for (const vertical of VERTICALES) {
      const lista = obtenerPresetsColorPorVertical(vertical);
      expect(lista).toHaveLength(8);
      expect(new Set(lista.map((p) => p.hex)).size).toBe(8);
      expect(lista.slice(0, 4).map((p) => p.label)).toEqual(ordenEsperado[vertical]);

      // Cada lista sugerida mezcla al menos un oscuro (texto blanco) y un claro (texto tinta).
      const textosTop4 = new Set(lista.slice(0, 4).map((p) => marcaSegura(p.hex).texto));
      expect(textosTop4.has(BLANCO)).toBe(true);
      expect(textosTop4.has(TINTA)).toBe(true);

      for (const id of SUGERENCIAS_PRESETS_POR_VERTICAL[vertical]) {
        aparicionesPorPreset.set(id, (aparicionesPorPreset.get(id) ?? 0) + 1);
      }
    }

    // Cada preset aparece en al menos 2 verticales.
    expect(Object.fromEntries(aparicionesPorPreset)).toEqual({
      bosque: 2,
      chicle: 3,
      cielo: 2,
      tinta: 4,
      cobalto: 2,
      oro: 2,
      cacao: 3,
      salvia: 2,
    });

    expect(obtenerPresetsColorPorVertical(null)).toEqual([...PRESETS_COLOR_PRIMARIO_VELI]);
  });

  it('usa Tinta #191919 como respaldo en vitrina pública y actualiza ambos manifiestos a #FFFFFF', () => {
    expect(COLOR_RESPALDO_VITRINA_PUBLICA).toBe('#191919');
    expect(resolverColorAcentoVitrinaPublica(undefined)).toBe('#191919');
    expect(resolverColorAcentoVitrinaPublica('#111111')).toBe('#191919');

    const manifestRuta = manifestFn();
    expect(manifestRuta.background_color).toBe('#FFFFFF');
    expect(manifestRuta.theme_color).toBe('#FFFFFF');

    const manifestPublico = JSON.parse(
      readFileSync(path.join(RAIZ, 'public/manifest.json'), 'utf8')
    ) as { background_color: string; theme_color: string };
    expect(manifestPublico.background_color).toBe('#FFFFFF');
    expect(manifestPublico.theme_color).toBe('#FFFFFF');
  });
});
