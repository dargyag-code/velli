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

  it('define los tokens de «Aire» y la compatibilidad temporal en globals.css sin violeta IA ni tipografías retiradas', () => {
    const css = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8');
    expect(css).toContain('--color-lienzo: #FFFFFF');
    expect(css).toContain('--color-bento: #F7F7F5');
    expect(css).toContain('--color-tinta: #191919');
    expect(css).toContain('--color-coral-600: #CF4520');
    expect(css).toContain('--color-error: #9C1E34');
    // Compatibilidad temporal para vistas pendientes de migrar hasta Bloque 4.
    expect(css).toContain('--color-canvas: #F7F6F2');
    expect(css).toContain('--color-surface: #FFFFFF');
    expect(css).toContain('--color-surface-subtle: #F0EFEA');
    expect(css).toContain('--color-border: #E5E2DC');
    expect(css).toContain('--color-ink: #151828');
    expect(css).toContain('--color-ink-muted: #5C6075');
    expect(css).toContain('--color-ink-subtle: #5C6075');
    expect(css).toContain('--color-primary: #2457FF');
    expect(css).toContain('--color-ok: #12A16B');
    expect(css).toContain('--color-alert: #FFE57F');
    expect(css).toContain('--color-carmesi: #D92D4B');
    // Sin restos de la Base Neutra monocromática.
    expect(css).not.toContain('--color-canvas: #FAFAFA');
    expect(css).not.toContain('--color-primary: #111111');

    expect(css).not.toContain('--bi-smart');
    expect(css).not.toMatch(/#7C3AED/i);
    expect(css).not.toMatch(/Fraunces|Comfortaa/i);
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
