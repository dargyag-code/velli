import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { CATALOGO_VARIABLES } from '@/lib/cotizador/variables';
import { NOMBRE_MARCA } from '@/lib/sitio';

const ROOT = path.resolve(__dirname, '..');

describe('Veli · Estudio Pop · Tokens semánticos, limpieza y marca Veli', () => {
  it('elimina por completo /design-lab y cualquier excepción en proxy.ts', () => {
    expect(existsSync(path.join(ROOT, 'app/design-lab'))).toBe(false);
    const proxy = readFileSync(path.join(ROOT, 'proxy.ts'), 'utf8');
    expect(proxy).not.toContain('design-lab');
  });

  it('define únicamente los tokens definitivos de «Aire» en globals.css sin compatibilidad temporal ni paleta retirada', () => {
    const css = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8');
    expect(css).toContain('--color-lienzo: #FFFFFF');
    expect(css).toContain('--color-bento: #F7F7F5');
    expect(css).toContain('--color-neutro: #EFEEEA');
    expect(css).toContain('--color-borde: #E6E5E0');
    expect(css).toContain('--color-borde-control: #86857F');
    expect(css).toContain('--color-tinta: #191919');
    expect(css).toContain('--color-tinta-2: #61605B');
    expect(css).toContain('--color-coral-600: #CF4520');
    expect(css).toContain('--color-error: #9C1E34');
    // Cierre Bloque 4: sin tokens heredados de Estudio Pop ni Base Neutra.
    expect(css).not.toContain('--color-canvas');
    expect(css).not.toContain('--color-surface');
    expect(css).not.toContain('--color-ink');
    expect(css).not.toContain('--color-primary');
    expect(css).not.toContain('--color-carmesi');
    expect(css).not.toContain('--bi-smart');
    expect(css).not.toMatch(/#7C3AED|#2457FF|#151828/i);
    expect(css).not.toMatch(/Fraunces|Comfortaa|Fredoka|Bricolage/i);
  });

  it('expone marca comercial Veli, retira LIB/COSTO.TS en Silla y neutraliza descripción de largo', () => {
    expect(NOMBRE_MARCA).toBe('Veli');

    const opcionLargo = CATALOGO_VARIABLES.largo.find((o) => o.valor === 'largo');
    expect(opcionLargo?.guia).toBe('Hasta la media espalda');
    expect(JSON.stringify(CATALOGO_VARIABLES)).not.toMatch(/brasier/i);

    const sillaPage = readFileSync(path.join(ROOT, 'app/page.tsx'), 'utf8');
    expect(sillaPage).not.toContain('LIB/COSTO.TS');
  });
});
