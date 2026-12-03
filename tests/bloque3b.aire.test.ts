// ══════════════════════════════════════════════════════════════════════════
// Bloque 3B · Dirección «Aire» en Atención/Diagnóstico, Clientes,
// Configuración + precios y Vitrina interna (DESIGN.md §2–§5, AGENTS.md §2)
//
// - Chips con ícono y tono semántico (nunca solo color ni opacidad).
// - Campos de 16 px con etiqueta visible, 48 px en móvil y 44 px en escritorio.
// - Una sola acción coral por vista: la cabecera pasa a secundario con
//   `accionPrimariaEnPagina` cuando la vista trae la suya.
// - Sin labio táctil, opacidad de estado, colores retirados ni hex sueltos.
// ══════════════════════════════════════════════════════════════════════════

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Waves } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import ChipAire, { CLASES_TONO_CHIP, type TonoChipAire } from '@/components/aire/ChipAire';
import {
  CLASE_BOTON_DESTRUCTIVO,
  CLASE_BOTON_DESTRUCTIVO_CONFIRMAR,
  CLASE_BOTON_PRIMARIO,
  CLASE_CAMPO,
  CLASE_DESHABILITADO,
  claseChipOpcion,
  clasePestanaSubrayada,
  clasePistaInterruptor,
  claseSegmento,
} from '@/components/aire/clases';
import ChipEstadoCotizacion, {
  ESTADO_COTIZACION_CHIP,
} from '@/components/cotizador/ChipEstadoCotizacion';
import Input from '@/components/ui/Input';
import type { AppointmentRecord } from '@/lib/agenda/disponibilidad';
import {
  ESTADOS_PROXIMA_CITA,
  etiquetaProximaCita,
  proximaCitaPorClienta,
} from '@/lib/clientas/proximaCita';
import type { Cotizacion } from '@/lib/cotizador/db';
import { ultimaFormulaDeCotizaciones } from '@/lib/cotizador/ultimaFormula';

const RAIZ = path.resolve(__dirname, '..');
const leer = (relativa: string) => readFileSync(path.join(RAIZ, relativa), 'utf8');

/** Fuente sin las sentencias `import` (los nombres importados no cuentan como uso). */
const sinImports = (fuente: string) =>
  fuente.replace(/^import[\s\S]*?from '[^']+';\s*$/gm, '');

/**
 * Acciones coral en el código fuente: las clases del primario Aire, el relleno
 * coral directo y `Btn` en variante primaria (explícita o por defecto).
 */
function posicionesCoral(fuente: string): number[] {
  const texto = sinImports(fuente);
  const posiciones: number[] = [];
  const marcas =
    /CLASE_BOTON_PRIMARIO(?:_BLOQUE)?\b|\bbg-coral-600\b|variant="primary"|variant=\{[^}\n]*'primary'[^}\n]*\}/g;
  for (const m of texto.matchAll(marcas)) posiciones.push(m.index ?? 0);
  // `<Btn>` sin `variant` es primario por defecto.
  for (const m of texto.matchAll(/<Btn\b/g)) {
    const inicio = m.index ?? 0;
    const resto = texto.slice(inicio);
    const fin = resto.search(/(?<!=)>/);
    if (!resto.slice(0, fin).includes('variant')) posiciones.push(inicio);
  }
  return posiciones.sort((a, b) => a - b);
}

/** Etiquetas de apertura de inputs, selects y textareas de texto (no checkbox ni archivo). */
function controlesDeTexto(fuente: string): { tipo: string; etiqueta: string }[] {
  const controles: { tipo: string; etiqueta: string }[] = [];
  for (const m of fuente.matchAll(/<(input|textarea|select)\b/g)) {
    const resto = fuente.slice(m.index ?? 0);
    const fin = m[1] === 'select' ? resto.indexOf('<option') : resto.indexOf('/>');
    const etiqueta = resto.slice(0, fin < 0 ? 600 : fin);
    if (/type="(?:checkbox|radio|file|hidden|range|color)"/.test(etiqueta)) continue;
    controles.push({ tipo: m[1], etiqueta });
  }
  return controles;
}

// ── 1. Chips con ícono y estados semánticos ──────────────────────────────────

describe('Bloque 3B · chips con ícono y estados semánticos', () => {
  it('ChipAire siempre pinta su ícono y el tono semántico, en cada tono', () => {
    for (const tono of Object.keys(CLASES_TONO_CHIP) as TonoChipAire[]) {
      const html = renderToStaticMarkup(
        createElement(ChipAire, { tono, icono: Waves, children: 'Rizado' })
      );
      expect(html, tono).toContain('<svg');
      expect(html, tono).toContain('aria-hidden="true"');
      expect(html, tono).toContain(CLASES_TONO_CHIP[tono]);
      expect(html, tono).toContain('Rizado');
      expect(html, tono).not.toMatch(/opacity-\d/);
    }
  });

  it('el chip de estado de cotización usa tono + ícono; borrador y anulada son neutros, nunca error', () => {
    expect(ESTADO_COTIZACION_CHIP.borrador.tono).toBe('neutro');
    expect(ESTADO_COTIZACION_CHIP.enviada).toMatchObject({ label: 'Por cobrar', tono: 'info' });
    expect(ESTADO_COTIZACION_CHIP.cobrada.tono).toBe('exito');
    expect(ESTADO_COTIZACION_CHIP.anulada.tono).toBe('neutro');
    for (const estado of Object.keys(ESTADO_COTIZACION_CHIP) as (keyof typeof ESTADO_COTIZACION_CHIP)[]) {
      expect(ESTADO_COTIZACION_CHIP[estado].tono, estado).not.toBe('error');
      const html = renderToStaticMarkup(createElement(ChipEstadoCotizacion, { estado }));
      expect(html, estado).toContain('<svg');
      expect(html, estado).toContain(ESTADO_COTIZACION_CHIP[estado].label);
    }
  });

  it('Vitrina: cada estado de pedido tiene tono e ícono; cancelado es neutro', () => {
    const vitrina = leer('app/vitrina/page.tsx');
    expect(vitrina).toContain("Pendiente: { tono: 'aviso', icono: Clock }");
    expect(vitrina).toContain("'En curso': { tono: 'info', icono: Hourglass }");
    expect(vitrina).toContain("Agendado: { tono: 'info', icono: CalendarCheck }");
    expect(vitrina).toContain("Completado: { tono: 'exito', icono: CircleCheck }");
    expect(vitrina).toContain("Cobrado: { tono: 'exito', icono: CircleCheck }");
    expect(vitrina).toContain("Cancelado: { tono: 'neutro', icono: Ban }");
    expect(vitrina).not.toContain('CLASES_TONO_ESTADO');
    // «En vivo» / «Pausada» como chips con ícono, igual que en Marca y enlace.
    expect(vitrina).toMatch(/<ChipAire tono="exito" icono=\{CircleCheck\}[^>]*>\s*En vivo/);
    expect(vitrina).toMatch(/<ChipAire tono="aviso" icono=\{Clock\}[^>]*>\s*Pausada/);
  });

  it('importadores y Precios: estado de fila e invitaciones con ícono; vencida o archivado no son error', () => {
    const importador = leer('components/clienta/ImportadorClientesCsv.tsx');
    expect(importador).toContain("valida: { etiqueta: 'Lista', tono: 'exito', icono: CircleCheck }");
    expect(importador).toContain(
      "advertencia: { etiqueta: 'Con advertencia', tono: 'aviso', icono: TriangleAlert }"
    );
    expect(importador).toContain("duplicada: { etiqueta: 'Duplicada', tono: 'neutro', icono: Copy }");

    const precios = leer('app/configuracion/precios/page.tsx');
    expect(precios).toMatch(/<ChipAire tono="neutro" icono=\{Archive\}>\s*Archivado/);
    expect(precios).toMatch(/<ChipAire tono="neutro" icono=\{Clock\}>\s*Invitación vencida/);
    expect(precios).toMatch(/<ChipAire tono="exito" icono=\{CircleCheck\}>\s*Tarifa vigente/);
    expect(precios).not.toContain("'bg-error-50 border-error text-error'");
  });

  it('toggles, chips de opción y segmentados se marcan en tinta: el coral solo subraya la pestaña activa', () => {
    expect(clasePistaInterruptor(true)).toContain('bg-tinta border-tinta');
    expect(clasePistaInterruptor(false)).toContain('bg-lienzo border-borde-control');
    expect(clasePistaInterruptor(true, true)).toContain('bg-bento border-borde');
    expect(claseChipOpcion(true)).toContain('bg-tinta border-tinta text-white');
    expect(claseChipOpcion(false)).toContain('border-borde-control');
    expect(claseSegmento(true)).toContain('bg-lienzo border-borde-control text-tinta');
    for (const clase of [
      clasePistaInterruptor(true),
      clasePistaInterruptor(false),
      claseChipOpcion(true),
      claseSegmento(true),
    ]) {
      expect(clase).not.toContain('coral');
      expect(clase).toMatch(/min-h-\[44px\]|h-7 w-12/);
    }
    expect(clasePestanaSubrayada(true)).toContain('border-coral text-tinta font-semibold');
    expect(CLASE_DESHABILITADO).toBe(
      'disabled:bg-bento disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed'
    );
  });

  it('destructivo: contorno en reposo; el relleno solo vive dentro de un diálogo de confirmación', () => {
    expect(CLASE_BOTON_DESTRUCTIVO).toContain('bg-lienzo');
    expect(CLASE_BOTON_DESTRUCTIVO).toContain('border-error text-error');
    expect(CLASE_BOTON_DESTRUCTIVO).not.toMatch(/(?<![\w:-])bg-error(?![\w-])/);
    expect(CLASE_BOTON_DESTRUCTIVO_CONFIRMAR).toContain('bg-error border-error text-white');
    expect(CLASE_BOTON_DESTRUCTIVO_CONFIRMAR).not.toContain('coral');

    for (const archivo of [
      'app/clientas/[id]/page.tsx',
      'app/configuracion/page.tsx',
      'components/equipo/PanelAccesoEquipo.tsx',
    ]) {
      const fuente = sinImports(leer(archivo));
      expect(fuente, archivo).toContain('CLASE_BOTON_DESTRUCTIVO_CONFIRMAR');
      expect(fuente, archivo).toMatch(/role="(?:alertdialog|dialog)"|<Modal\b/);
    }
  });
});

// ── 2. Campos de 16 px con etiqueta visible ─────────────────────────────────

describe('Bloque 3B · campos «Aire» de 16 px', () => {
  it('Input: etiqueta visible de 14 px en tinta, texto de 16 px, 48 px en móvil y 44 px en escritorio', () => {
    const html = renderToStaticMarkup(
      createElement(Input, { id: 'campo-nombre', label: 'Nombre', value: '', onChange: () => {} })
    );
    expect(html).toContain('<label for="campo-nombre" class="block text-secundario text-tinta mb-1.5"');
    for (const clase of ['text-cuerpo', 'h-12', 'sm:h-11', 'bg-lienzo', 'border-borde-control', 'rounded-control']) {
      expect(html, clase).toContain(clase);
    }
    expect(html).not.toContain('aria-invalid');
  });

  it('Input con error: borde error, mensaje en `text-error` con CircleAlert y aria-invalid', () => {
    const html = renderToStaticMarkup(
      createElement(Input, {
        id: 'campo-telefono',
        label: 'Teléfono',
        error: 'Escribe un número de 10 dígitos',
        value: '',
        onChange: () => {},
      })
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="campo-telefono-mensaje"');
    expect(html).toContain('border-error');
    expect(html).toMatch(/<p id="campo-telefono-mensaje" class="[^"]*text-error[^"]*"><svg[^>]*lucide-circle-alert/);
    expect(html).toContain('Escribe un número de 10 dígitos');
  });

  it.each([
    'app/page.tsx',
    'components/cotizador/DetalleInsumosAtencion.tsx',
    'app/clientas/[id]/page.tsx',
    'app/clientas/nueva/page.tsx',
    'components/clienta/SeguridadLegal.tsx',
    'app/configuracion/page.tsx',
    'app/configuracion/precios/page.tsx',
    'app/vitrina/page.tsx',
    'components/equipo/ModalInvitacionEquipo.tsx',
  ])('%s: todo campo de texto es de 16 px con alto táctil', (archivo) => {
    const fuente = leer(archivo);
    expect(fuente).not.toMatch(/\btext-(?:xs|sm|base)\b|text-\[1[0-5]px\]/);
    for (const { tipo, etiqueta } of controlesDeTexto(fuente)) {
      if (tipo === 'textarea') {
        expect(etiqueta, archivo).toMatch(/CLASE_AREA_TEXTO|text-cuerpo/);
      } else {
        expect(etiqueta, archivo).toMatch(/CLASE_CAMPO|text-cuerpo/);
        expect(etiqueta, archivo).toMatch(/CLASE_CAMPO|h-12/);
      }
    }
  });

  it('Clientes usa el `Input` Aire con etiqueta visible en el alta y en la edición de la ficha', () => {
    const nueva = leer('app/clientas/nueva/page.tsx');
    const ficha = leer('app/clientas/[id]/page.tsx');
    expect(nueva.match(/<Input\b/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
    expect(nueva.match(/<Input\b[^>]*?\blabel=/g)?.length).toBe(nueva.match(/<Input\b/g)?.length);
    expect(ficha.match(/<Input\b/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
    expect(CLASE_CAMPO).toContain('text-cuerpo');
  });
});

// ── 3. Una sola acción coral por vista ──────────────────────────────────────

describe('Bloque 3B · una sola acción coral por vista', () => {
  it('Clientes (lista): «Nuevo cliente» es la única coral y la cabecera pasa a secundario', () => {
    const fuente = leer('app/clientas/page.tsx');
    expect(posicionesCoral(fuente)).toHaveLength(1);
    expect(fuente).toMatch(/<Link href="\/clientas\/nueva" className=\{CLASE_BOTON_PRIMARIO\}>/);
    expect(fuente).toMatch(/<VelvetTopHeader[\s\S]*?accionPrimariaEnPagina[\s\S]*?\/>/);
  });

  it('Nuevo cliente: «Guardar y cotizar» es la única coral; «Solo guardar ficha» es secundaria', () => {
    const fuente = leer('app/clientas/nueva/page.tsx');
    expect(posicionesCoral(fuente)).toHaveLength(1);
    expect(fuente).toContain('CLASE_BOTON_SECUNDARIO_BLOQUE');
    expect(fuente).toContain('Solo guardar ficha');
    expect(fuente).toMatch(/<VelvetTopHeader[\s\S]*?accionPrimariaEnPagina[\s\S]*?\/>/);
  });

  it('Ficha: «Cotizar» (vista) y «Guardar cambios» (edición) nunca conviven', () => {
    const fuente = sinImports(leer('app/clientas/[id]/page.tsx'));
    const coral = posicionesCoral(leer('app/clientas/[id]/page.tsx'));
    expect(coral).toHaveLength(2);
    const vista = fuente.indexOf('{!editing && (');
    const edicion = fuente.indexOf('{editing ? (', vista);
    expect(vista).toBeGreaterThan(-1);
    expect(edicion).toBeGreaterThan(vista);
    expect(coral[0]).toBeGreaterThan(vista);
    expect(coral[0]).toBeLessThan(edicion);
    expect(coral[1]).toBeGreaterThan(edicion);
    // «Por cobrar» en la ficha no pinta su estado vacío (que trae su propio coral).
    const porCobrar = fuente.slice(fuente.indexOf('<ListaPorCobrar'), fuente.indexOf('/>', fuente.indexOf('<ListaPorCobrar')));
    expect(porCobrar).not.toContain('onIrACotizar');
    expect(porCobrar).not.toContain('mostrarVacio');
    expect(leer('app/clientas/[id]/page.tsx')).toMatch(/<VelvetTopHeader[\s\S]*?accionPrimariaEnPagina[\s\S]*?\/>/);
  });

  it('Configuración: la coral solo aparece en la barra «Guardar cambios» y entonces la cabecera cede', () => {
    const fuente = leer('app/configuracion/page.tsx');
    const coral = posicionesCoral(fuente);
    expect(coral).toHaveLength(1);
    expect(fuente).toContain('accionPrimariaEnPagina={hayCambiosSinGuardar}');
    const texto = sinImports(fuente);
    const barra = texto.indexOf('aria-label="Cambios sin guardar"');
    expect(barra).toBeGreaterThan(-1);
    expect(texto.lastIndexOf('{hayCambiosSinGuardar && (', barra)).toBeGreaterThan(-1);
    expect(coral[0]).toBeGreaterThan(barra);
    // Los interruptores de especialidad son tinta, nunca coral.
    expect(texto).toContain('role="switch"');
    expect(texto).toContain('clasePistaInterruptor(');
  });

  it('Atención/Diagnóstico: una sola coral en la cotización y la cabecera siempre secundaria', () => {
    const fuente = leer('app/page.tsx');
    expect(posicionesCoral(fuente)).toHaveLength(1);
    expect(fuente).toMatch(/<VelvetTopHeader[\s\S]*?accionPrimariaEnPagina\n[\s\S]*?\/>/);
    for (const archivo of [
      'components/color/SelectorTramoCanas.tsx',
      'components/datos/BarraGuiaMedicion.tsx',
      'components/cotizador/DetalleInsumosAtencion.tsx',
    ]) {
      expect(posicionesCoral(leer(archivo)), archivo).toHaveLength(0);
    }
    // El vacío de «Por cobrar» solo trae coral en la pestaña de cierre, donde no hay otra.
    const porCobrar = leer('components/cotizador/ListaPorCobrar.tsx');
    expect(posicionesCoral(porCobrar)).toHaveLength(1);
    expect(porCobrar).toMatch(/\{onIrACotizar && \(\s*<button[^>]*CLASE_BOTON_PRIMARIO/);
  });

  it('Precios: la coral sigue a la pestaña y al panel abierto; la cabecera cede mientras exista', () => {
    const fuente = leer('app/configuracion/precios/page.tsx');
    expect(fuente).toMatch(
      /accionPrimariaEnPagina=\{\s*pestana !== 'servicios' \|\|\s*Boolean\(servicioActual\) \|\|\s*creandoServicio \|\|\s*importandoCatalogo\s*\}/
    );
    expect(fuente).toContain("variant={creandoServicio || importandoCatalogo ? 'outline' : 'primary'}");
    expect(fuente).toContain("variant={servicioActual ? 'outline' : 'primary'}");
    expect(fuente).toContain('role="tablist"');
    expect(fuente).toContain('clasePestanaSubrayada(activa)');
    expect(fuente).not.toContain("'bg-tinta text-white");
  });

  it('Vitrina: «Nuevo producto» y «Guardar producto» se excluyen y la cabecera cede en catálogo, marca y vacío', () => {
    const fuente = leer('app/vitrina/page.tsx');
    const texto = sinImports(fuente);
    const coral = posicionesCoral(fuente);
    expect(coral).toHaveLength(2);
    const botonNuevo = texto.indexOf('esAdmin && !mostrarFormProducto ? (');
    const formulario = texto.indexOf('{mostrarFormProducto && esAdmin && (');
    expect(botonNuevo).toBeGreaterThan(-1);
    expect(coral[0]).toBeGreaterThan(botonNuevo);
    expect(coral[0]).toBeLessThan(formulario);
    expect(coral[1]).toBeGreaterThan(formulario);
    expect(fuente).toContain("(pestanaEfectiva === 'marca' && Boolean(marcaInicial))");
    expect(fuente).toContain("(pestanaEfectiva === 'catalogo' && esAdmin)");
    expect(fuente).toContain("(pestanaEfectiva === 'pedidos' && pedidosFiltrados.length === 0)");
    // Las acciones de cada pedido son secundarias: una lista no reparte coral por fila.
    expect(fuente).toMatch(/className=\{CLASE_BOTON_SECUNDARIO_COMPACTO\}\s*>\s*<CalendarPlus[^>]*\/>\s*<span>Agendar cita<\/span>/);
    expect(CLASE_BOTON_PRIMARIO).toContain('bg-coral-600');
  });
});

// ── 4. Sin táctil, opacidad de estado ni colores retirados ──────────────────

const MIGRADOS_3B = [
  'app/page.tsx',
  'app/clientas/page.tsx',
  'app/clientas/[id]/page.tsx',
  'app/clientas/nueva/page.tsx',
  'app/configuracion/page.tsx',
  'app/configuracion/precios/page.tsx',
  'app/vitrina/page.tsx',
  'components/aire/ChipAire.tsx',
  'components/aire/clases.ts',
  'components/catalogo/ImportadorCatalogoCsv.tsx',
  'components/catalogos/SelectorCatalogoColombia.tsx',
  'components/clienta/HistorialTimeline.tsx',
  'components/clienta/ImportadorClientesCsv.tsx',
  'components/clienta/SeguridadLegal.tsx',
  'components/color/SelectorTramoCanas.tsx',
  'components/cotizador/ChipEstadoCotizacion.tsx',
  'components/cotizador/DetalleInsumosAtencion.tsx',
  'components/cotizador/ListaPorCobrar.tsx',
  'components/datos/BarraGuiaMedicion.tsx',
  'components/equipo/ModalInvitacionEquipo.tsx',
  'components/equipo/PanelAccesoEquipo.tsx',
  'components/especialidades/ModalActivarEspecialidad.tsx',
  'components/legal/ModalFirmaConsentimiento.tsx',
  'components/ui/Input.tsx',
  'components/ui/Modal.tsx',
  'components/v2/AvatarV2.tsx',
  'components/v2/Btn.tsx',
  'components/v2/Chip.tsx',
  'components/v2/FilterBar.tsx',
  'components/v2/SelectorBuscable.tsx',
  'components/v2/VelvetImageUploader.tsx',
  'components/vitrina/EstadoVacioPedidosVitrina.tsx',
  'components/vitrina/InterruptorEstudioPop.tsx',
  'components/vitrina/PestanasVitrina.tsx',
];

describe('Bloque 3B · vistas migradas sin restos del sistema anterior', () => {
  it.each(MIGRADOS_3B)('%s: sin táctil, opacidad de estado, hex sueltos ni paleta retirada', (archivo) => {
    const fuente = leer(archivo);
    expect(fuente).not.toMatch(/\btactil\b/); // cubre también `tactil-ficha`
    expect(fuente).not.toMatch(/\bbg-canvas\b/);
    expect(fuente).not.toMatch(/\bopacity-\d/);
    expect(fuente).not.toMatch(/#[0-9a-f]{6}\b/i);
    expect(fuente).not.toMatch(/\bbg-primary\b|text-primary-fg|border-primary-lip/);
    expect(fuente).not.toMatch(/\b(?:mantequilla|menta-suave|carmesi|rosa-suave|cielo-ink)\b|\bbg-cielo\b/);
    expect(fuente).not.toMatch(/Fredoka|Bricolage|Plus Jakarta|Fraunces|Comfortaa/);
    expect(fuente).not.toMatch(/shadow-(?:xl|2xl)/);
  });

  it('los montos COP no van en mono (solo códigos y fórmulas en g/ml)', () => {
    for (const archivo of ['app/configuracion/precios/page.tsx', 'app/vitrina/page.tsx']) {
      const fuente = leer(archivo);
      expect(fuente, archivo).not.toMatch(
        /className="[^"]*font-mono[^"]*"[^>]*>\s*(?:Costo unitario calculado:\s*)?\{formatearPrecioCop/
      );
    }
    const precios = leer('app/configuracion/precios/page.tsx');
    expect(precios).toMatch(
      /<span className="text-secundario font-semibold text-tinta tabular-nums whitespace-nowrap">\s*\{formatearPrecioCop\(unitario\)\}/
    );
  });
});

// ── 5. Datos de la ficha: próxima cita y última fórmula ─────────────────────

const AHORA = new Date('2026-12-02T15:00:00Z'); // 10:00 en Bogotá

function cita(
  parcial: Partial<AppointmentRecord> & Pick<AppointmentRecord, 'id' | 'startsAt'>
): AppointmentRecord {
  return {
    organizationId: 'org-1',
    clientaId: 'cli-1',
    specialistId: 'esp-1',
    customerName: 'Cliente',
    customerPhone: '3000000000',
    endsAt: parcial.startsAt,
    status: 'confirmed',
    source: 'panel',
    createdAt: '2026-11-01T00:00:00Z',
    ...parcial,
  };
}

describe('Bloque 3B · próxima cita en la lista de Clientes', () => {
  it('elige la primera cita futura por confirmar o confirmada de cada cliente', () => {
    expect(ESTADOS_PROXIMA_CITA).toEqual(['pending', 'confirmed']);
    const mapa = proximaCitaPorClienta(
      [
        cita({ id: 'pasada', startsAt: '2026-12-01T15:00:00Z' }),
        cita({ id: 'lejana', startsAt: '2026-12-20T15:00:00Z' }),
        cita({ id: 'cercana', startsAt: '2026-12-04T15:00:00Z', status: 'pending' }),
        cita({ id: 'cancelada', startsAt: '2026-12-03T15:00:00Z', status: 'cancelled' }),
        cita({ id: 'otra', clientaId: 'cli-2', startsAt: '2026-12-05T15:00:00Z' }),
        cita({ id: 'sin-ficha', clientaId: null, startsAt: '2026-12-02T16:00:00Z' }),
      ],
      AHORA
    );
    expect(mapa.get('cli-1')?.id).toBe('cercana');
    expect(mapa.get('cli-2')?.id).toBe('otra');
    expect(mapa.size).toBe(2);
  });

  it('etiqueta hoy, mañana o el día en hora Bogotá aunque en UTC ya sea otro día', () => {
    expect(etiquetaProximaCita('2026-12-02T20:30:00Z', AHORA)).toBe('Hoy 15:30');
    // 04:30 UTC del 3 dic = 23:30 del 2 dic en Bogotá.
    expect(etiquetaProximaCita('2026-12-03T04:30:00Z', AHORA)).toBe('Hoy 23:30');
    expect(etiquetaProximaCita('2026-12-03T14:00:00Z', AHORA)).toBe('Mañana 09:00');
    expect(etiquetaProximaCita('2026-12-05T19:00:00Z', AHORA)).toBe('sáb 5 dic · 14:00');
  });
});

const BASE_COTIZACION = {
  userId: 'usr-1',
  servicioNombre: 'Tinte global',
  variables: {} as Cotizacion['variables'],
  precioCalculado: 180000,
  precioCotizado: 180000,
  moneda: 'COP' as const,
  vigenciaHasta: '2026-12-31',
  conMarcaVelli: false,
  tokenPublico: 'tok',
  perfilExtendido: {},
  updatedAt: '2026-12-01T00:00:00Z',
};

function cotizacion(
  parcial: Partial<Cotizacion> & Pick<Cotizacion, 'id' | 'estado' | 'createdAt'>
): Cotizacion {
  return { ...BASE_COTIZACION, ...parcial };
}

describe('Bloque 3B · última fórmula en la ficha (dato privado, solo ficha autenticada)', () => {
  it('sin dosificación registrada no hay fórmula', () => {
    expect(ultimaFormulaDeCotizaciones([])).toBeNull();
    expect(
      ultimaFormulaDeCotizaciones([
        cotizacion({ id: 'c1', estado: 'cobrada', createdAt: '2026-11-01T00:00:00Z', formula: {} }),
      ])
    ).toBeNull();
  });

  it('toma la más reciente no anulada (cobro antes que creación) y arma líneas para mono', () => {
    const resultado = ultimaFormulaDeCotizaciones([
      cotizacion({
        id: 'vieja',
        estado: 'cobrada',
        createdAt: '2026-10-01T00:00:00Z',
        cobradoAt: '2026-10-02T00:00:00Z',
        formula: { gramosTinte: 30 },
      }),
      cotizacion({
        id: 'reciente',
        estado: 'cobrada',
        createdAt: '2026-09-01T00:00:00Z',
        cobradoAt: '2026-11-20T00:00:00Z',
        formula: { gramosTinte: 60, mlOxidante: 90 },
      }),
      cotizacion({
        id: 'anulada',
        estado: 'anulada',
        createdAt: '2026-11-30T00:00:00Z',
        formula: { gramosTinte: 45 },
      }),
    ]);
    expect(resultado?.cotizacionId).toBe('reciente');
    expect(resultado?.fecha).toBe('2026-11-20T00:00:00Z');
    expect(resultado?.lineas).toHaveLength(3);
    expect(resultado?.lineas[0]).toMatch(/^Mezcla · 60 (?:g|ml)$/);
    expect(resultado?.lineas.slice(1)).toEqual(['Oxidante · 90 ml', 'Proporción 1:1,5']);
  });

  it('la ficha la pinta en mono y nunca la expone en rutas públicas', () => {
    const ficha = leer('app/clientas/[id]/page.tsx');
    expect(ficha).toContain('ultimaFormulaDeCotizaciones');
    expect(ficha).toMatch(/font-mono text-codigo/);
    for (const publica of ['app/s/[slug]/page.tsx', 'app/c/[token]/page.tsx']) {
      expect(leer(publica), publica).not.toContain('ultimaFormula');
    }
  });
});
