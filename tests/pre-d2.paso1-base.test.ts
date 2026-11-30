import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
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

const RAIZ = process.cwd();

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
