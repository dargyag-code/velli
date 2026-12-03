import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  ChipEstadoCita,
  STATUS_BADGE,
  obtenerColorEquipoPorIndice,
  obtenerInicialesEspecialista,
} from '@/components/agenda/ChipEstadoCita';
import {
  ALTO_HORA_AGENDA_PX,
  calcularRangoHorasDiaAgenda,
  calcularTopLineaAhoraPx,
  posicionarCitasColumnaDia,
} from '@/lib/agenda/posicionamientoDia';
import type { AppointmentRecord } from '@/lib/agenda/disponibilidad';

const RAIZ = process.cwd();
const leer = (ruta: string) => readFileSync(path.join(RAIZ, ruta), 'utf8');

function crearCitaPrueba(
  overrides: Partial<AppointmentRecord> & Pick<AppointmentRecord, 'id' | 'startsAt' | 'endsAt'>
): AppointmentRecord {
  return {
    id: overrides.id,
    organizationId: 'org-1',
    specialistId: overrides.specialistId ?? 'esp-1',
    customerName: overrides.customerName ?? 'Laura Gómez',
    customerPhone: overrides.customerPhone ?? '3001234567',
    startsAt: overrides.startsAt,
    endsAt: overrides.endsAt,
    status: overrides.status ?? 'confirmed',
    source: overrides.source ?? 'panel',
    createdAt: '2026-12-01T12:00:00.000Z',
  };
}

describe('Bloque 3A · Agenda Dirección «Aire» (DESIGN.md §2.3, §2.4 y §5.6)', () => {
  it('STATUS_BADGE y ChipEstadoCita cumplen los 6 estados semánticos con ícono/punto coral y sin opacidad', () => {
    expect(STATUS_BADGE.pending).toMatchObject({
      label: 'Por confirmar',
      chipClasses: 'bg-aviso-50 text-aviso',
      cardSurfaceClass: 'bg-lienzo',
    });
    expect(STATUS_BADGE.confirmed).toMatchObject({
      label: 'Confirmada',
      chipClasses: 'bg-info-50 text-info',
      cardSurfaceClass: 'bg-lienzo',
    });
    expect(STATUS_BADGE.in_chair).toMatchObject({
      label: 'En atención',
      chipClasses: 'bg-tinta text-white',
      puntoCoral: true,
    });
    expect(STATUS_BADGE.completed).toMatchObject({
      label: 'Completada',
      chipClasses: 'bg-exito-50 text-exito',
    });
    expect(STATUS_BADGE.no_show).toMatchObject({
      label: 'No asistió',
      chipClasses: 'bg-error-50 text-error',
    });
    expect(STATUS_BADGE.cancelled).toMatchObject({
      label: 'Cancelada',
      chipClasses: 'bg-neutro text-tinta-2',
      cardSurfaceClass: 'bg-bento',
    });

    const htmlEnAtencion = renderToStaticMarkup(createElement(ChipEstadoCita, { status: 'in_chair' }));
    expect(htmlEnAtencion).toContain('bg-tinta text-white');
    expect(htmlEnAtencion).toContain('w-2 h-2 rounded-full bg-coral');
    expect(htmlEnAtencion).toContain('>En atención<');
    expect(htmlEnAtencion).not.toContain('<svg');

    const htmlConfirmada = renderToStaticMarkup(createElement(ChipEstadoCita, { status: 'confirmed' }));
    expect(htmlConfirmada).toContain('bg-info-50 text-info');
    expect(htmlConfirmada).toContain('<svg');
    expect(htmlConfirmada).toContain('>Confirmada<');

    const htmlCancelada = renderToStaticMarkup(createElement(ChipEstadoCita, { status: 'cancelled' }));
    expect(htmlCancelada).toContain('bg-neutro text-tinta-2');
    expect(htmlCancelada).toContain('<svg');
    expect(htmlCancelada).toContain('>Cancelada<');
  });

  it('asigna serie-1..serie-8 en orden fijo y eje (#C2C1BB) a partir del 9.º especialista', () => {
    for (let i = 0; i < 8; i += 1) {
      expect(obtenerColorEquipoPorIndice(i)).toEqual({
        barraClass: `bg-serie-${i + 1}`,
        anilloClass: `ring-serie-${i + 1}`,
        puntoClass: `bg-serie-${i + 1}`,
      });
    }
    expect(obtenerColorEquipoPorIndice(8)).toEqual({
      barraClass: 'bg-eje',
      anilloClass: 'ring-eje',
      puntoClass: 'bg-eje',
    });
    expect(obtenerInicialesEspecialista('Valeria Ríos')).toBe('VR');
    expect(obtenerInicialesEspecialista('Mateo')).toBe('MA');
  });

  it('posiciona citas multi-hora con altura proporcional (1h = 96px), compacta < 30 min y reparte solapes', () => {
    expect(ALTO_HORA_AGENDA_PX).toBe(96);

    // En Bogotá (UTC-5): 14:00Z = 09:00 local, 16:30Z = 11:30 local (150 min = 2.5h = 240px)
    const multiHora = crearCitaPrueba({
      id: 'c-balayage',
      startsAt: '2026-12-02T14:00:00.000Z',
      endsAt: '2026-12-02T16:30:00.000Z',
    });
    // 17:00Z = 12:00 local, 17:20Z = 12:20 local (20 min < 30 min -> compacta)
    const corta = crearCitaPrueba({
      id: 'c-cejas',
      startsAt: '2026-12-02T17:00:00.000Z',
      endsAt: '2026-12-02T17:20:00.000Z',
    });
    const solapada = crearCitaPrueba({
      id: 'c-solape',
      startsAt: '2026-12-02T15:00:00.000Z',
      endsAt: '2026-12-02T16:00:00.000Z',
    });

    const rango = calcularRangoHorasDiaAgenda([multiHora, corta, solapada]);
    expect(rango.horaInicio).toBe(8);
    expect(rango.horaFin).toBe(20);

    const posicionadas = posicionarCitasColumnaDia([multiHora, corta, solapada], rango.horaInicio);
    const pBalayage = posicionadas.find((p) => p.cita.id === 'c-balayage')!;
    const pSolape = posicionadas.find((p) => p.cita.id === 'c-solape')!;
    const pCejas = posicionadas.find((p) => p.cita.id === 'c-cejas')!;

    expect(pBalayage.topPx).toBe(96); // 09:00 sobre inicio 08:00
    expect(pBalayage.heightPx).toBe(240); // 2.5h * 96px
    expect(pBalayage.esCompacta).toBe(false);
    expect(pBalayage.totalColumnasSolape).toBe(2);
    expect(pSolape.totalColumnasSolape).toBe(2);
    expect(pBalayage.columnaSolape).not.toBe(pSolape.columnaSolape);

    expect(pCejas.esCompacta).toBe(true);
    expect(pCejas.totalColumnasSolape).toBe(1);

    expect(calcularTopLineaAhoraPx('10:30', rango)).toBe(240); // 2.5h desde 08:00
    expect(calcularTopLineaAhoraPx('23:30', rango)).toBeNull();
  });

  it('Agenda cumple una sola acción coral, canal fijo de 56px, citas canceladas en bg-bento sin opacidad y botones ≥44px', () => {
    const agenda = leer('app/agenda/page.tsx');
    const mensual = leer('components/agenda/VistaMensualAgenda.tsx');
    const chips = leer('components/agenda/ChipEstadoCita.tsx');

    // Avisa al Shell que Agenda ya tiene acción coral propia («Nueva cita»)
    expect(agenda).toContain('accionPrimariaEnPagina');
    expect(agenda).toContain('bg-coral-600 hover:bg-coral-700 text-white text-boton');

    // Canal de horas de ancho fijo 56px (`w-14 shrink-0`), nunca grid-cols-4 en partes iguales
    expect(agenda).toContain('w-14 shrink-0 border-r border-borde');
    expect(agenda).not.toContain('grid-cols-4');
    expect(agenda).not.toContain('border-dashed');

    // Segmentado y flechas de fecha con área táctil ≥ 44px (`min-h-[44px] h-11`)
    expect(agenda).toContain('min-h-[44px] h-11');
    expect(agenda).toContain('w-11 h-11 min-w-[44px] min-h-[44px]');

    // Citas canceladas en `bg-bento`, cero opacidad de estado y cero hex sueltos
    expect(agenda).toContain("cita.status === 'cancelled' ? 'bg-bento'");
    for (const [nombre, fuente] of [
      ['app/agenda/page.tsx', agenda],
      ['components/agenda/VistaMensualAgenda.tsx', mensual],
      ['components/agenda/ChipEstadoCita.tsx', chips],
    ] as const) {
      expect(fuente, nombre).not.toMatch(/#[0-9A-Fa-f]{3,6}\b/);
      expect(fuente, nombre).not.toMatch(/opacity-\d+/);
      expect(fuente, nombre).not.toMatch(/shadow-(?:xl|2xl)|gradient|\btactil\b|\bbg-primary\b/i);
    }
  });
});
