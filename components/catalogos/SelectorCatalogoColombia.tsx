'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CircleAlert, FlaskConical, Info, Plus, Search, TriangleAlert } from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BOTON_FANTASMA,
  CLASE_BOTON_PRIMARIO,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
  CLASE_CAMPO,
  CLASE_ETIQUETA_CAMPO,
  claseChipOpcion,
  claseSegmento,
} from '@/components/aire/clases';
import type { VerticalSalon } from '@/lib/flags/verticales';
import {
  buscarEnCatalogoMaestro,
  listarCatalogoPorVertical,
  normalizarTextoBusqueda,
  type ProcedimientoCatalogoMaestro,
} from '@/lib/catalogos/catalogoMaestroColombia';
import {
  AVISO_ALCANCE_ORIENTACION_PREVENTIVA,
  CIUDADES_COLOMBIA,
  SEGMENTOS_MERCADO_COLOMBIA,
  calcularPrecioContextualColombia,
  validarTerminosRestringidosColombia,
  type CodigoCiudadColombia,
  type SegmentoMercadoColombia,
} from '@/lib/catalogos/referenciasMercadoColombia';
import { formatearPrecioCop, type CategoriaServicioDB } from '@/lib/cotizador';
import { LISTA_ESPECIALIDADES } from '@/lib/especialidades';

export interface ItemCatalogoSeleccionado {
  id: string;
  nombre: string;
  /** Especialidad del procedimiento (#24): cada servicio guarda la suya. */
  especialidad?: VerticalSalon;
  categoriaDb: CategoriaServicioDB;
  categoriaVitrina?: string;
  precioBaseCop: number;
  duracionMin: number;
  usaSinBascula: boolean;
  gramosBase: number | null;
  unidadBase: 'g' | 'ml' | null;
  esPrecioDesde: boolean;
  cicloRetornoDias: number;
  costTrackingMode: string;
  esPersonalizado?: boolean;
}


export function mapearCategoriaCatalogoADb(
  proc: Pick<ProcedimientoCatalogoMaestro, 'vertical' | 'categoria' | 'usa_sin_bascula' | 'id'>
): CategoriaServicioDB {
  const cat = normalizarTextoBusqueda(proc.categoria);
  const id = proc.id;

  if (proc.vertical === 'barber_studio') {
    if (cat.includes('color') || cat.includes('camuflaje') || id.includes('platinado')) {
      return 'color';
    }
    if (cat.includes('corte') || cat.includes('fade')) return 'corte';
    if (cat.includes('facial') || cat.includes('capilar') || cat.includes('ritual')) {
      return 'tratamiento';
    }
    if (cat.includes('ceja')) return 'peinado';
    return 'otro';
  }

  if (proc.vertical === 'nail_bar') {
    if (cat.includes('sistema') || cat.includes('artificial') || cat.includes('pestana')) {
      return 'tratamiento';
    }
    if (cat.includes('pedicura') || cat.includes('ceja')) return 'peinado';
    if (id.includes('retiro') || id.includes('mantenimiento')) return 'corte';
    return 'otro';
  }

  if (proc.vertical === 'spa_estetica') {
    if (cat.includes('facial')) return 'tratamiento';
    if (cat.includes('depilacion')) return 'peinado';
    if (cat.includes('corporal')) return 'corte';
    return 'otro';
  }

  if (proc.vertical === 'beauty_lounge') {
    if (cat.includes('pestana')) return 'tratamiento';
    if (cat.includes('peinado') || cat.includes('styling') || cat.includes('ceja')) {
      return 'peinado';
    }
    if (cat.includes('paquete') || cat.includes('novia')) return 'corte';
    return 'otro';
  }

  if (cat.includes('decoloracion') || id.includes('balayage') || id.includes('platinado')) {
    return 'decoloracion';
  }
  if (cat.includes('color') || cat.includes('canas')) return 'color';
  if (cat.includes('alisado') || cat.includes('keratina')) return 'alisado';
  if (cat.includes('rizo') || cat.includes('textura')) return 'rizos';
  if (cat.includes('corte')) return 'corte';
  if (cat.includes('cepillado') || cat.includes('peinado') || cat.includes('onda')) {
    return 'peinado';
  }
  if (id.includes('detox-cuero-cabelludo')) return 'cuero_cabelludo';
  if (cat.includes('tratamiento')) return 'tratamiento';
  return 'otro';
}

interface SelectorCatalogoColombiaProps {
  modo: 'onboarding' | 'importacion';
  vertical: VerticalSalon;
  onChangeVertical: (vertical: VerticalSalon) => void;
  cityCode: CodigoCiudadColombia;
  onChangeCityCode: (city: CodigoCiudadColombia) => void;
  segmento: SegmentoMercadoColombia;
  onChangeSegmento: (seg: SegmentoMercadoColombia) => void;
  nombresYaExistentes?: readonly string[];
  /**
   * Salón híbrido (#24): especialidades del estudio. Si se pasan, solo se
   * exploran esas, la selección se conserva al cambiar de pestaña y al
   * activar una especialidad se marca su pack popular (al quitarla, se
   * desmarca).
   */
  especialidadesActivas?: readonly VerticalSalon[];
  onSelectionChange?: (items: ItemCatalogoSeleccionado[]) => void;
  onConfirmImport?: (items: ItemCatalogoSeleccionado[]) => Promise<void> | void;
  importando?: boolean;
}

export default function SelectorCatalogoColombia({
  modo,
  vertical,
  onChangeVertical,
  cityCode,
  onChangeCityCode,
  segmento,
  onChangeSegmento,
  nombresYaExistentes = [],
  especialidadesActivas,
  onSelectionChange,
  onConfirmImport,
  importando = false,
}: SelectorCatalogoColombiaProps) {
  const [busqueda, setBusqueda] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>('TODAS');
  const [confirmacionReps, setConfirmacionReps] = useState(false);

  // Estado de selección por ID de catálogo y precios editados manualmente
  const multiEspecialidad = Boolean(especialidadesActivas && especialidadesActivas.length > 0);
  const claveActivas = especialidadesActivas?.join(',') ?? '';

  const [seleccionadosIds, setSeleccionadosIds] = useState<Record<string, boolean>>(() => {
    const inicial: Record<string, boolean> = {};
    const existentesNorm = new Set(nombresYaExistentes.map(normalizarTextoBusqueda));
    const verticalesIniciales =
      especialidadesActivas && especialidadesActivas.length > 0 ? especialidadesActivas : [vertical];
    for (const v of verticalesIniciales) {
      for (const item of listarCatalogoPorVertical(v)) {
        if (
          item.popular &&
          item.veli_guardrail_action !== 'restrict_require_reps_health_license' &&
          !existentesNorm.has(normalizarTextoBusqueda(item.nombre))
        ) {
          inicial[item.id] = true;
        }
      }
    }
    return inicial;
  });

  const [preciosManuales, setPreciosManuales] = useState<Record<string, number>>({});
  const [personalizados, setPersonalizados] = useState<ItemCatalogoSeleccionado[]>([]);

  // Alta manual con validación preventiva
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoPrecio, setNuevoPrecio] = useState('');
  const [errorTerminoRestringido, setErrorTerminoRestringido] = useState<string | null>(null);

  const existentesSet = useMemo(
    () => new Set(nombresYaExistentes.map(normalizarTextoBusqueda)),
    [nombresYaExistentes]
  );

  const todosVertical = useMemo(() => listarCatalogoPorVertical(vertical), [vertical]);

  // Con varias especialidades, la selección final recorre el catálogo de todas.
  const catalogoSeleccionable = useMemo(
    () =>
      claveActivas
        ? (claveActivas.split(',') as VerticalSalon[]).flatMap((v) => listarCatalogoPorVertical(v))
        : todosVertical,
    [claveActivas, todosVertical]
  );

  // Activar una especialidad marca su pack popular; quitarla desmarca lo suyo.
  const activasPrevias = useRef(claveActivas);
  useEffect(() => {
    if (activasPrevias.current === claveActivas) return;
    const previas = new Set(activasPrevias.current ? activasPrevias.current.split(',') : []);
    const actuales = new Set(claveActivas ? claveActivas.split(',') : []);
    activasPrevias.current = claveActivas;
    const nuevas = [...actuales].filter((v) => !previas.has(v)) as VerticalSalon[];
    const quitadas = [...previas].filter((v) => !actuales.has(v)) as VerticalSalon[];
    setSeleccionadosIds((prev) => {
      const siguiente = { ...prev };
      for (const v of quitadas) {
        for (const item of listarCatalogoPorVertical(v)) delete siguiente[item.id];
      }
      for (const v of nuevas) {
        for (const item of listarCatalogoPorVertical(v)) {
          if (
            item.popular &&
            item.veli_guardrail_action !== 'restrict_require_reps_health_license' &&
            !existentesSet.has(normalizarTextoBusqueda(item.nombre))
          ) {
            siguiente[item.id] = true;
          }
        }
      }
      return siguiente;
    });
    if (quitadas.length > 0) {
      setPersonalizados((prev) =>
        prev.filter((p) => !p.especialidad || actuales.has(p.especialidad))
      );
    }
  }, [claveActivas, existentesSet]);

  const categoriasDisponibles = useMemo(() => {
    const unicas = Array.from(new Set(todosVertical.map((i) => i.categoria)));
    return ['TODAS', ...unicas];
  }, [todosVertical]);

  const itemsVisibles = useMemo(() => {
    const filtradosTexto = buscarEnCatalogoMaestro(busqueda, vertical);
    if (categoriaFiltro === 'TODAS') return filtradosTexto;
    return filtradosTexto.filter((i) => i.categoria === categoriaFiltro);
  }, [busqueda, vertical, categoriaFiltro]);

  // Calcular referencia contextual de la combinación ciudad + vertical + segmento
  const muestraContexto = useMemo(() => {
    const ref = todosVertical[0];
    if (!ref) return null;
    return calcularPrecioContextualColombia({
      procedimiento: ref,
      cityCode,
      segmento,
    });
  }, [todosVertical, cityCode, segmento]);

  const tieneItemsRepsEnVertical = useMemo(
    () =>
      todosVertical.some(
        (i) => i.veli_guardrail_action === 'restrict_require_reps_health_license'
      ),
    [todosVertical]
  );

  // Construir lista final consolidada y notificar al padre cuando cambia
  const listaSeleccionadaFinal = useMemo((): ItemCatalogoSeleccionado[] => {
    const delCatalogo: ItemCatalogoSeleccionado[] = [];
    for (const proc of catalogoSeleccionable) {
      if (!seleccionadosIds[proc.id]) continue;
      if (existentesSet.has(normalizarTextoBusqueda(proc.nombre))) continue;
      if (
        proc.veli_guardrail_action === 'restrict_require_reps_health_license' &&
        !confirmacionReps
      ) {
        continue;
      }
      const ref = calcularPrecioContextualColombia({
        procedimiento: proc,
        cityCode,
        segmento,
      });
      const precioEfectivo = preciosManuales[proc.id] ?? ref.precioSugeridoCop;
      delCatalogo.push({
        id: proc.id,
        nombre: proc.nombre,
        especialidad: proc.vertical,
        categoriaDb: mapearCategoriaCatalogoADb(proc),
        categoriaVitrina: proc.categoria,
        precioBaseCop: precioEfectivo,
        duracionMin: proc.duracion_min,
        usaSinBascula: proc.usa_sin_bascula,
        gramosBase: proc.gramos_base_sugeridos,
        unidadBase: proc.unidad_base,
        esPrecioDesde: proc.es_precio_desde,
        cicloRetornoDias: proc.ciclo_retorno_dias,
        costTrackingMode: proc.cost_tracking_mode,
      });
    }
    return [...personalizados, ...delCatalogo];
  }, [
    catalogoSeleccionable,
    seleccionadosIds,
    existentesSet,
    confirmacionReps,
    cityCode,
    segmento,
    preciosManuales,
    personalizados,
  ]);

  React.useEffect(() => {
    onSelectionChange?.(listaSeleccionadaFinal);
  }, [listaSeleccionadaFinal, onSelectionChange]);

  const cambiarVertical = (nuevaVertical: VerticalSalon) => {
    onChangeVertical(nuevaVertical);
    setCategoriaFiltro('TODAS');
    setBusqueda('');
    // Salón híbrido: cambiar de pestaña solo cambia lo que se explora.
    if (multiEspecialidad) return;
    // Si cambia de vertical en onboarding, precargar el pack popular de esa vertical
    const nuevos: Record<string, boolean> = {};
    for (const item of listarCatalogoPorVertical(nuevaVertical)) {
      if (
        item.popular &&
        item.veli_guardrail_action !== 'restrict_require_reps_health_license' &&
        !existentesSet.has(normalizarTextoBusqueda(item.nombre))
      ) {
        nuevos[item.id] = true;
      }
    }
    setSeleccionadosIds(nuevos);
  };

  const toggleItem = (proc: ProcedimientoCatalogoMaestro) => {
    if (existentesSet.has(normalizarTextoBusqueda(proc.nombre))) return;
    if (
      proc.veli_guardrail_action === 'restrict_require_reps_health_license' &&
      !confirmacionReps
    ) {
      return;
    }
    setSeleccionadosIds((prev) => ({ ...prev, [proc.id]: !prev[proc.id] }));
  };

  const editarPrecioItem = (id: string, valorTexto: string) => {
    const limpio = Number(valorTexto.replace(/\D/g, '')) || 0;
    setPreciosManuales((prev) => ({ ...prev, [id]: limpio }));
  };

  const agregarPersonalizado = () => {
    const limpio = nuevoNombre.trim();
    if (!limpio) return;

    const validacion = validarTerminosRestringidosColombia(limpio);
    if (!validacion.permitido) {
      setErrorTerminoRestringido(validacion.orientacionPreventiva);
      return;
    }
    setErrorTerminoRestringido(null);

    if (
      existentesSet.has(normalizarTextoBusqueda(limpio)) ||
      personalizados.some((p) => normalizarTextoBusqueda(p.nombre) === normalizarTextoBusqueda(limpio))
    ) {
      return;
    }

    const monto = Math.max(10000, Number(nuevoPrecio.replace(/\D/g, '')) || 65000);
    const nuevo: ItemCatalogoSeleccionado = {
      id: `custom-${Date.now()}`,
      nombre: limpio,
      especialidad: vertical,
      categoriaDb: 'otro',
      precioBaseCop: monto,
      duracionMin: 60,
      usaSinBascula: false,
      gramosBase: null,
      unidadBase: null,
      esPrecioDesde: false,
      cicloRetornoDias: 30,
      costTrackingMode: 'consumibles_fijos',
      esPersonalizado: true,
    };
    setPersonalizados((prev) => [nuevo, ...prev]);
    setNuevoNombre('');
    setNuevoPrecio('');
  };

  return (
    <div className="bg-lienzo rounded-tarjeta border border-borde p-4 sm:p-5 space-y-4 text-tinta">
      {/* 1. Contexto: Vertical + Ciudad + Segmento */}
      <div className="space-y-3 pb-4 border-b border-borde">
        <div>
          <span className="block text-secundario text-tinta mb-1.5">
            Explorar catálogo por especialidad
          </span>
          <div className="flex flex-wrap gap-1.5">
            {LISTA_ESPECIALIDADES.filter(
              (op) => !especialidadesActivas || especialidadesActivas.includes(op.id)
            ).map((op) => {
              const activa = vertical === op.id;
              return (
                <button
                  key={op.id}
                  type="button"
                  aria-pressed={activa}
                  onClick={() => cambiarVertical(op.id)}
                  className={claseChipOpcion(activa)}
                >
                  {op.nombre}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="selector-ciudad-colombia"
              className="block text-secundario text-tinta mb-1"
            >
              Ciudad de referencia (Colombia)
            </label>
            <select
              id="selector-ciudad-colombia"
              value={cityCode}
              onChange={(e) => onChangeCityCode(e.target.value as CodigoCiudadColombia)}
              className="w-full h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
            >
              {CIUDADES_COLOMBIA.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-secundario text-tinta mb-1">
              Segmento tarifario sugerido
            </span>
            <div className="grid grid-cols-3 gap-1 bg-neutro p-1 rounded-control">
              {SEGMENTOS_MERCADO_COLOMBIA.map((seg) => {
                const activo = segmento === seg.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => onChangeSegmento(seg.id)}
                    className={claseSegmento(activo)}
                  >
                    {seg.id === 'economico'
                      ? 'Económico'
                      : seg.id === 'estandar'
                        ? 'Estándar'
                        : 'Premium'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {muestraContexto?.avisoTransparencia && (
          <div className="p-3 rounded-tarjeta bg-bento border border-borde flex items-start gap-2 text-secundario text-tinta-2">
            <Info size={16} aria-hidden="true" className="text-tinta shrink-0 mt-0.5" />
            <span>
              {muestraContexto.avisoTransparencia}. Conservas control total para ajustar cada tarifa.
            </span>
          </div>
        )}
      </div>

      {/* 2. Buscador por sinónimos colombianos + Filtro de categorías */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-tinta-2"
          />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar procedimiento o sinónimo (ej. blower, fade, rubber, capul, cejas)…"
            className="w-full pl-9 h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 v-noscroll">
          {categoriasDisponibles.map((cat) => {
            const activa = categoriaFiltro === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={activa}
                onClick={() => setCategoriaFiltro(cat)}
                className={`shrink-0 ${claseChipOpcion(activa)}`}
              >
                {cat === 'TODAS' ? 'Todas las categorías' : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Guardarraíl de habilitación en salud REPS (solo visible cuando aplica) */}
      {tieneItemsRepsEnVertical && (
        <div className="p-3.5 rounded-tarjeta bg-aviso-50 space-y-2">
          <div className="flex items-start gap-2.5 text-secundario text-aviso">
            <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">
                Procedimientos sujetos a habilitación en salud (REPS):
              </strong>{' '}
              Opciones como láser diodo, microneedling con agujas o drenaje postoperatorio permanecen
              desmarcadas por defecto. {AVISO_ALCANCE_ORIENTACION_PREVENTIVA}
            </div>
          </div>
          <label className="min-h-[44px] flex items-center gap-2.5 text-secundario font-semibold text-tinta cursor-pointer">
            <input
              type="checkbox"
              checked={confirmacionReps}
              onChange={(e) => setConfirmacionReps(e.target.checked)}
              className="w-5 h-5 shrink-0 accent-tinta cursor-pointer"
            />
            <span>
              Mi establecimiento cuenta con habilitación REPS vigente y profesional en RETHUS
            </span>
          </label>
        </div>
      )}

      {/* 4. Lista de procedimientos con edición en línea */}
      <div className="divide-y divide-borde max-h-[420px] overflow-y-auto pr-1">
        {personalizados.map((custom) => (
          <div key={custom.id} className="py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-5 h-5 rounded-control bg-tinta text-white flex items-center justify-center shrink-0">
                <Check size={14} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-secundario font-semibold text-tinta truncate">{custom.nombre}</div>
                <span className="text-secundario text-tinta-2">Servicio propio del estudio</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-secundario font-semibold text-tinta tabular-nums">
                {formatearPrecioCop(custom.precioBaseCop)}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPersonalizados((prev) => prev.filter((p) => p.id !== custom.id))
                }
                className={CLASE_BOTON_FANTASMA}
              >
                Quitar
              </button>
            </div>
          </div>
        ))}

        {itemsVisibles.map((proc) => {
          const yaExiste = existentesSet.has(normalizarTextoBusqueda(proc.nombre));
          const requiereReps =
            proc.veli_guardrail_action === 'restrict_require_reps_health_license';
          const bloqueadoReps = requiereReps && !confirmacionReps;
          const seleccionado = Boolean(seleccionadosIds[proc.id]) && !yaExiste && !bloqueadoReps;

          const refContextual = calcularPrecioContextualColombia({
            procedimiento: proc,
            cityCode,
            segmento,
          });
          const precioMostrado = preciosManuales[proc.id] ?? refContextual.precioSugeridoCop;

          return (
            <div
              key={proc.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <button
                type="button"
                disabled={yaExiste || bloqueadoReps}
                onClick={() => toggleItem(proc)}
                className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-5 h-5 rounded-control flex items-center justify-center shrink-0 border transition-colors ${
                    seleccionado
                      ? 'bg-tinta border-tinta text-white'
                      : yaExiste
                        ? 'bg-neutro border-borde text-tinta-2'
                        : bloqueadoReps
                          ? 'bg-bento border-borde text-transparent'
                          : 'bg-lienzo border-borde-control text-transparent'
                  }`}
                >
                  <Check size={14} />
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-secundario font-semibold text-tinta">
                      {proc.nombre}
                    </span>
                    <span className="text-secundario text-tinta-2 tabular-nums">
                      · {proc.duracion_min} min
                    </span>
                    {proc.usa_sin_bascula && proc.gramos_base_sugeridos && (
                      <ChipAire tono="neutro" icono={FlaskConical} className="font-mono tabular-nums">
                        Base {proc.gramos_base_sugeridos} {proc.unidad_base ?? 'g'}
                      </ChipAire>
                    )}
                    {yaExiste && (
                      <ChipAire tono="neutro" icono={Check}>
                        Ya en tu menú
                      </ChipAire>
                    )}
                  </div>

                  <p className="m-0 text-secundario text-tinta-2">
                    {proc.descripcion_corta}
                  </p>

                  {/* Badges discretos de guardarraíl solo donde aplican */}
                  {proc.veli_guardrail_action === 'allow_with_chemical_or_patch_consent' && (
                    <span className="inline-block text-leyenda font-semibold text-tinta-2">
                      Sugerido: consentimiento químico / prueba de sensibilidad
                    </span>
                  )}
                  {proc.veli_guardrail_action ===
                    'allow_with_cosmetologist_and_invima_warning' && (
                    <span className="inline-block text-leyenda font-semibold text-tinta-2">
                      Verificar registro NSOC / INVIMA vigente en insumos y equipos
                    </span>
                  )}
                  {requiereReps && (
                    <span className="inline-block text-leyenda font-semibold text-aviso">
                      Requiere habilitación en salud REPS (Res. 3100/2019)
                    </span>
                  )}
                </div>
              </button>

              <div className="flex items-center justify-between sm:justify-end gap-2 pl-7 sm:pl-0 shrink-0">
                <span className="text-secundario text-tinta-2 tabular-nums">
                  Ref: {formatearPrecioCop(refContextual.rangoMinCop)}–
                  {formatearPrecioCop(refContextual.rangoMaxCop)}
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-secundario font-semibold text-tinta-2">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={!seleccionado}
                    value={precioMostrado.toLocaleString('es-CO')}
                    onChange={(e) => editarPrecioItem(proc.id, e.target.value)}
                    aria-label={`Tarifa base de ${proc.nombre}`}
                    className="w-24 sm:w-28 text-right tabular-nums h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2 disabled:bg-bento disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 5. Alta manual rápida con validador preventivo de sustancias restringidas */}
      <div className="pt-3 border-t border-borde space-y-2">
        <p className="m-0 text-secundario font-semibold text-tinta">
          ¿Ofreces otro servicio propio? Agrégalo
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_9rem_auto] gap-2 sm:items-end">
          <label className="block min-w-0">
            <span className={CLASE_ETIQUETA_CAMPO}>Nombre del servicio</span>
            <input
              type="text"
              value={nuevoNombre}
              onChange={(e) => {
                setNuevoNombre(e.target.value);
                if (errorTerminoRestringido) setErrorTerminoRestringido(null);
              }}
              placeholder="Ej. Hidratación con ozono"
              aria-invalid={errorTerminoRestringido ? true : undefined}
              className={CLASE_CAMPO}
            />
          </label>
          <label className="block">
            <span className={CLASE_ETIQUETA_CAMPO}>Tarifa (COP)</span>
            <input
              type="text"
              inputMode="numeric"
              value={nuevoPrecio}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '');
                setNuevoPrecio(v ? Number(v).toLocaleString('es-CO') : '');
              }}
              placeholder="$ COP"
              className={`${CLASE_CAMPO} tabular-nums`}
            />
          </label>
          <button
            type="button"
            onClick={agregarPersonalizado}
            className={CLASE_BOTON_SECUNDARIO_COMPACTO}
          >
            <Plus size={16} aria-hidden="true" /> Añadir
          </button>
        </div>

        {errorTerminoRestringido && (
          <div
            role="alert"
            className="p-3.5 rounded-tarjeta bg-error-50 border border-error text-secundario text-error flex items-start gap-2.5"
          >
            <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
            <span>{errorTerminoRestringido}</span>
          </div>
        )}
      </div>

      {/* 6. Acción directa cuando se usa en modo importación (/configuracion/precios) */}
      {modo === 'importacion' && onConfirmImport && (
        <div className="pt-3 border-t border-borde flex flex-wrap items-center justify-between gap-3">
          <span className="text-secundario text-tinta-2 tabular-nums">
            <strong className="text-tinta">{listaSeleccionadaFinal.length}</strong>{' '}
            {listaSeleccionadaFinal.length === 1
              ? 'procedimiento nuevo por agregar'
              : 'procedimientos nuevos por agregar'}{' '}
            (sin alterar tus tarifas actuales)
          </span>
          <button
            type="button"
            disabled={importando || listaSeleccionadaFinal.length === 0}
            onClick={() => onConfirmImport(listaSeleccionadaFinal)}
            aria-disabled={importando || listaSeleccionadaFinal.length === 0}
            className={CLASE_BOTON_PRIMARIO}
          >
            {importando
              ? 'Importando servicios…'
              : `Agregar ${listaSeleccionadaFinal.length} al menú del estudio`}
          </button>
        </div>
      )}
    </div>
  );
}
