import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ConfirmacionPublicaCotizacion from '@/components/cotizador/ConfirmacionPublicaCotizacion';
import { marcaSegura } from '@/lib/organizations/marcaSegura';
import {
  getRizoColor,
  getRizoColorHex,
  getTratamientoBg,
  getTratamientoBorderColor,
  getTratamientoColor,
  getTratamientoTextColor,
} from '@/lib/utils';

const RAIZ = process.cwd();

function leer(rel: string): string {
  return readFileSync(path.join(RAIZ, rel), 'utf8');
}

function listarArchivosRecursivo(dirAbs: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dirAbs, { withFileTypes: true })) {
    const abs = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      out.push(...listarArchivosRecursivo(abs));
    } else if (/\.(tsx|ts|css|svg)$/.test(entry.name)) {
      out.push(abs);
    }
  }
  return out;
}

const ARCHIVOS_MIGRADOS_BLOQUE_4 = [
  'app/onboarding/page.tsx',
  'app/auth/login/page.tsx',
  'app/auth/recuperar/page.tsx',
  'app/auth/registro/page.tsx',
  'app/auth/reset-password/page.tsx',
  'app/legal/layout.tsx',
  'app/legal/terminos/page.tsx',
  'app/legal/privacidad/page.tsx',
  'app/legal/consentimiento-imagenes/page.tsx',
  'app/legal/consentimiento-quimico/page.tsx',
  'app/planes/page.tsx',
  'app/planes/confirmacion/page.tsx',
  'app/c/[token]/page.tsx',
  'components/cotizador/ConfirmacionPublicaCotizacion.tsx',
  'components/equipo/UnirseEquipo.tsx',
  'components/legal/BannerPlaceholder.tsx',
  'components/legal/ConsentimientoContenido.tsx',
  'components/legal/CorreoSoporte.tsx',
  'components/ui/ToastHost.tsx',
  'components/v2/SettingsIconButton.tsx',
] as const;

describe('Bloque 4 · Cierre definitivo de Dirección «Aire»', () => {
  it.each(ARCHIVOS_MIGRADOS_BLOQUE_4)(
    '%s: usa tokens semánticos de «Aire» sin bg-canvas, táctil, hex sueltos ni opacidad de estado',
    (rel) => {
      const fuente = leer(rel);
      expect(fuente).not.toMatch(/\bbg-canvas\b/);
      expect(fuente).not.toMatch(/\btactil\b/);
      expect(fuente).not.toMatch(/#[0-9a-f]{6}\b/i);
      expect(fuente).not.toMatch(/\bopacity-\d/);
      expect(fuente).not.toMatch(/var\(--primary/);
      expect(fuente).not.toMatch(/\bv-mono\b/);
      expect(fuente).not.toMatch(/shadow-(?:lg|xl|2xl)/);
    }
  );

  it('Onboarding usa el set funcional neutro en género (Scissors, Brush, Hand, Leaf, Eye), pista blanca sobre coral-50 e ilustraciones reales', () => {
    const onboarding = leer('app/onboarding/page.tsx');
    expect(onboarding).toContain('hair_studio: Scissors');
    expect(onboarding).toContain('barber_studio: Brush');
    expect(onboarding).toContain('nail_bar: Hand');
    expect(onboarding).toContain('spa_estetica: Leaf');
    expect(onboarding).toContain('beauty_lounge: Eye');
    expect(onboarding).not.toMatch(/\b(?:Gem|Flower2|Wand2)\b/);
    expect(onboarding).toContain('bg-coral-50');
    expect(onboarding).toContain('stroke-lienzo');
    expect(onboarding).toContain('stroke-coral');
    expect(onboarding).toContain('/illustrations/veli-gato-relajado.svg');
    expect(onboarding).toContain('/illustrations/Gato Veli · Celebrando.svg');
    expect(onboarding).not.toContain('data-stitch-');
  });

  it('/c/[token] y ConfirmacionPublicaCotizacion pasan el color del estudio por marcaSegura sin texto blanco fijo', () => {
    const paginaCotizacion = leer('app/c/[token]/page.tsx');
    expect(paginaCotizacion).toContain('marcaSegura');
    expect(paginaCotizacion).toContain('resolverColorAcentoVitrinaPublica');
    expect(paginaCotizacion).toContain("'--marca-estudio': marca.relleno");
    expect(paginaCotizacion).toContain("'--marca-estudio-texto': marca.texto");
    expect(paginaCotizacion).toContain("'--marca-estudio-trazo': marca.trazo");

    // Color pastel claro (#F7C6D9): marcaSegura exige texto tinta (#191919) y borde visible en trazo.
    const marcaPastel = marcaSegura('#F7C6D9');
    expect(marcaPastel.texto).toBe('#191919');
    expect(marcaPastel.bordeVisible).toBe(true);

    const html = renderToStaticMarkup(
      createElement(ConfirmacionPublicaCotizacion, {
        token: '550e8400-e29b-41d4-a716-446655440000',
        salon: 'Casa Nativa',
        salonWhatsapp: '3001234567',
        servicio: 'Balayage',
        precioFormateado: '$380.000',
        moneda: 'COP',
        vigente: true,
        confirmadoInicial: false,
        marca: marcaPastel,
      })
    );
    expect(html).toContain('--marca-estudio:#F7C6D9');
    expect(html).toContain('--marca-estudio-texto:#191919');
    expect(html).toContain('border-marca-trazo');
    expect(html).not.toContain('hover:opacity-95');
  });

  it('lib/utils.ts alinea colores de tratamiento y rizo con «Aire» (6 dígitos HEX para jsPDF y cero morado)', () => {
    const casos = ['Hidratación profunda', 'Nutrición lipídica', 'Reconstrucción con proteína', 'Repolarización', 'Mantenimiento'];
    for (const trat of casos) {
      const clase = getTratamientoColor(trat);
      const bg = getTratamientoBg(trat);
      const tc = getTratamientoTextColor(trat);
      const bc = getTratamientoBorderColor(trat);
      expect(clase, trat).not.toMatch(/purple|violet|#7C3AED/i);
      expect(bg, trat).toMatch(/^#[0-9A-F]{6}$/);
      expect(tc, trat).toMatch(/^#[0-9A-F]{6}$/);
      expect(bc, trat).toMatch(/^#[0-9A-F]{6}$/);
      expect([bg, tc, bc].join(' '), trat).not.toMatch(/#2D5A27|#6B3FA0|#F3EDF9/i);
    }

    for (const rizo of ['1A', '2B', '3C', '4A', 'X']) {
      expect(getRizoColor(rizo)).not.toContain('purple');
      expect(getRizoColorHex(rizo)).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('barrido global en app/, components/ y public/illustrations/: 0 restos heredados ni Mantenimiento en errores', () => {
    const archivos = [
      ...listarArchivosRecursivo(path.join(RAIZ, 'app')),
      ...listarArchivosRecursivo(path.join(RAIZ, 'components')),
      ...listarArchivosRecursivo(path.join(RAIZ, 'public/illustrations')),
    ];

    for (const abs of archivos) {
      const rel = path.relative(RAIZ, abs);
      const contenido = readFileSync(abs, 'utf8');
      expect(contenido, `${rel}: tactil-ficha`).not.toContain('tactil-ficha');
      expect(contenido, `${rel}: @utility tactil`).not.toContain('@utility tactil');
      expect(contenido, `${rel}: bg-canvas`).not.toMatch(/\bbg-canvas\b/);
      expect(contenido, `${rel}: #2457FF`).not.toMatch(/#2457FF/i);
      expect(contenido, `${rel}: #151828`).not.toMatch(/#151828/i);
      expect(contenido, `${rel}: Fredoka`).not.toMatch(/\bFredoka\b/i);
      expect(contenido, `${rel}: Bricolage`).not.toMatch(/\bBricolage\b/i);
    }

    const globalError = leer('app/global-error.tsx');
    expect(globalError).not.toMatch(/Mantenimiento|illustrations/i);

    const estadoVacio = leer('components/vitrina/EstadoVacioPedidosVitrina.tsx');
    expect(estadoVacio).not.toContain('se conserva hasta el Bloque 4');
  });
});
