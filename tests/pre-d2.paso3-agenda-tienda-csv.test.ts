import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { periodoIncluyeHoyBogota } from '@/lib/agenda/disponibilidad';
import {
  columnaLunesADomingo,
  construirGrillaMensual,
  contarCitasPorDiaBogota,
  describirDiaGrilla,
  diasDelMes,
  inicioMesYmd,
  rangoGrillaMensual,
  resumirConteoCitas,
  sumarMesesYmd,
  tituloMes,
  type CitaConteoMensual,
} from '@/lib/agenda/vistaMensual';

const RAIZ = process.cwd();

function leer(rutaRelativa: string): string {
  return readFileSync(path.join(RAIZ, rutaRelativa), 'utf8');
}

// ══════════════════════════════════════════════════════════════════════════
// #07 · Vista mensual de la agenda
// ══════════════════════════════════════════════════════════════════════════

describe('Paso 3 · #07: grilla mensual de lunes a domingo en hora Bogotá', () => {
  it('cambia de mes y de año sin saltarse meses', () => {
    expect(inicioMesYmd('2026-11-30')).toBe('2026-11-01');
    expect(sumarMesesYmd('2026-11-30', 1)).toBe('2026-12-01');
    expect(sumarMesesYmd('2026-12-15', 1)).toBe('2027-01-01');
    expect(sumarMesesYmd('2027-01-31', -1)).toBe('2026-12-01');
    expect(sumarMesesYmd('2026-03-31', -1)).toBe('2026-02-01');
    expect(sumarMesesYmd('2026-11-30', -12)).toBe('2025-11-01');
    expect(sumarMesesYmd('2026-11-30', 14)).toBe('2028-01-01');
  });

  it('conoce la cantidad de días de cada mes, con años bisiestos', () => {
    expect(diasDelMes('2026-11-10')).toBe(30);
    expect(diasDelMes('2026-12-01')).toBe(31);
    expect(diasDelMes('2027-02-01')).toBe(28);
    expect(diasDelMes('2028-02-01')).toBe(29);
    expect(tituloMes('2026-11-30')).toBe('Noviembre 2026');
    expect(tituloMes('2027-01-01')).toBe('Enero 2027');
  });

  it('arranca cada fila en lunes y termina en domingo', () => {
    // 1 de noviembre de 2026 es domingo: la grilla arranca el lunes 26 de octubre.
    const noviembre = rangoGrillaMensual('2026-11-17');
    expect(noviembre.mesYmd).toBe('2026-11-01');
    expect(noviembre.inicioYmd).toBe('2026-10-26');
    expect(noviembre.finExclusivoYmd).toBe('2026-12-07');
    expect(noviembre.diasYmd).toHaveLength(42);
    expect(noviembre.diasMesYmd).toHaveLength(30);
    expect(noviembre.diasMesYmd[0]).toBe('2026-11-01');
    expect(noviembre.diasMesYmd[29]).toBe('2026-11-30');

    for (let i = 0; i < noviembre.diasYmd.length; i += 7) {
      expect(columnaLunesADomingo(noviembre.diasYmd[i])).toBe(0);
      expect(columnaLunesADomingo(noviembre.diasYmd[i + 6])).toBe(6);
    }
  });

  it('cruza el cambio de año con filas completas de 4 a 6 semanas', () => {
    const diciembre = rangoGrillaMensual('2026-12-01');
    expect(diciembre.inicioYmd).toBe('2026-11-30');
    expect(diciembre.diasYmd.at(-1)).toBe('2027-01-03');
    expect(diciembre.finExclusivoYmd).toBe('2027-01-04');
    expect(diciembre.diasYmd).toHaveLength(35);

    const enero = rangoGrillaMensual('2027-01-20');
    expect(enero.inicioYmd).toBe('2026-12-28');
    expect(enero.diasYmd.at(-1)).toBe('2027-01-31');

    // Febrero de 2027 empieza en lunes y termina en domingo: 4 filas exactas.
    const febrero = rangoGrillaMensual('2027-02-14');
    expect(febrero.inicioYmd).toBe('2027-02-01');
    expect(febrero.diasYmd).toHaveLength(28);
    expect(febrero.diasMesYmd).toEqual(febrero.diasYmd);
  });

  it('cuenta las citas por día de Bogotá, no por día UTC', () => {
    const citas: CitaConteoMensual[] = [
      // 22:30 del lunes 30 de noviembre en Bogotá (03:30 del 1 de diciembre en UTC).
      { startsAt: '2026-12-01T03:30:00.000Z', status: 'confirmed' },
      // Medianoche del 1 de diciembre en Bogotá.
      { startsAt: '2026-12-01T05:00:00.000Z', status: 'pending' },
      { startsAt: '2026-11-30T14:00:00.000Z', status: 'completed' },
    ];
    const conteo = contarCitasPorDiaBogota(citas);
    expect(conteo.get('2026-11-30')).toEqual({ porAtender: 1, completadas: 1 });
    expect(conteo.get('2026-12-01')).toEqual({ porAtender: 1, completadas: 0 });
  });

  it('separa por atender de completadas y no cuenta canceladas ni no asistidas', () => {
    const dia = '2026-11-18T15:00:00.000Z';
    const conteo = contarCitasPorDiaBogota([
      { startsAt: dia, status: 'pending' },
      { startsAt: dia, status: 'confirmed' },
      { startsAt: dia, status: 'in_chair' },
      { startsAt: dia, status: 'completed' },
      { startsAt: dia, status: 'cancelled' },
      { startsAt: dia, status: 'no_show' },
      { startsAt: 'no-es-fecha', status: 'confirmed' },
    ]);
    expect(conteo.get('2026-11-18')).toEqual({ porAtender: 3, completadas: 1 });
    expect(conteo.size).toBe(1);
  });

  it('arma semanas con días del mes, días vecinos y totales solo del mes', () => {
    const grilla = construirGrillaMensual({
      fechaYmd: '2026-12-10',
      hoyYmd: '2026-11-30',
      citas: [
        { startsAt: '2026-12-01T03:30:00.000Z', status: 'confirmed' }, // 30 nov (vecino)
        { startsAt: '2026-12-15T15:00:00.000Z', status: 'confirmed' },
        { startsAt: '2026-12-15T16:00:00.000Z', status: 'completed' },
        { startsAt: '2027-01-02T15:00:00.000Z', status: 'pending' }, // 2 ene (vecino)
      ],
    });

    expect(grilla.titulo).toBe('Diciembre 2026');
    expect(grilla.semanas).toHaveLength(5);
    expect(grilla.semanas.every((semana) => semana.length === 7)).toBe(true);

    const primerDia = grilla.semanas[0][0];
    expect(primerDia).toMatchObject({
      fechaYmd: '2026-11-30',
      diaMes: 30,
      enMes: false,
      esHoy: true,
      porAtender: 1,
    });

    const dia15 = grilla.semanas.flat().find((d) => d.fechaYmd === '2026-12-15');
    expect(dia15).toMatchObject({ enMes: true, porAtender: 1, completadas: 1, esHoy: false });

    // Los días vecinos muestran sus citas, pero no suman al resumen del mes.
    expect(grilla.totalPorAtender).toBe(1);
    expect(grilla.totalCompletadas).toBe(1);
  });

  it('el botón Hoy solo se apaga cuando el mes visible contiene hoy', () => {
    const ahora = new Date('2026-11-30T15:00:00.000Z');
    expect(periodoIncluyeHoyBogota(rangoGrillaMensual('2026-11-05').diasMesYmd, ahora)).toBe(true);
    // Diciembre muestra el 30 de noviembre como día vecino, pero no es su mes.
    const diciembre = rangoGrillaMensual('2026-12-05');
    expect(diciembre.diasYmd).toContain('2026-11-30');
    expect(periodoIncluyeHoyBogota(diciembre.diasMesYmd, ahora)).toBe(false);
  });

  it('describe cada día para lectores de pantalla en español neutro', () => {
    expect(
      describirDiaGrilla({ fechaYmd: '2026-11-30', porAtender: 3, completadas: 1 })
    ).toBe('Lunes 30 de noviembre: 3 por atender y 1 completada. Ver el día');
    expect(describirDiaGrilla({ fechaYmd: '2027-01-03', porAtender: 0, completadas: 0 })).toBe(
      'Domingo 3 de enero: sin citas. Ver el día'
    );
    expect(resumirConteoCitas({ porAtender: 0, completadas: 2 })).toBe('2 completadas');
  });

  it('la agenda ofrece la vista mensual con el filtro de especialista y salto a la vista diaria', () => {
    const pagina = leer('app/agenda/page.tsx');
    expect(pagina).toContain("{ key: 'mes', label: 'Vista mensual' }");
    // La grilla se alimenta de las citas ya filtradas (equipo o especialista).
    expect(pagina).toMatch(/construirGrillaMensual\(\{\s*fechaYmd: fechaBaseYmd,\s*citas: citasFiltradas\s*\}\)/);
    // "Hoy" compara contra los días del mes, no contra los días vecinos de la grilla.
    expect(pagina).toContain('periodoIncluyeHoyBogota(rangoConsulta.diasPeriodo)');
    expect(pagina).toContain('sumarMesesYmd(prev, direccion)');

    const componente = leer('components/agenda/VistaMensualAgenda.tsx');
    expect(componente).toContain('onSeleccionarDia(dia.fechaYmd)');
    expect(pagina).toMatch(/onSeleccionarDia=\{\(diaYmd\) => \{\s*setFechaBaseYmd\(diaYmd\);\s*setVista\('dia'\);/);
  });
});
