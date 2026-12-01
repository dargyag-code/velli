'use client';

import React, { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileUp, Info, X } from 'lucide-react';
import { showToast } from '@/lib/toast';
import { contarConPlural } from '@/lib/utils';
import { calcularPrecioUnitarioProducto } from '@/lib/cotizador/costo';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import {
  MAX_BYTES_ARCHIVO_CSV,
  decodificarArchivoCsv,
  extraerValoresPorMapeo,
  mapearColumnasPorSinonimos,
  parsearCsv,
  type CodificacionCsv,
  type DelimitadorCsv,
  type MapeoColumnasCsv,
  type ValoresFilaCsv,
} from '@/lib/csv/motor';
import {
  CAMPOS_IMPORTACION_INSUMOS,
  CAMPOS_IMPORTACION_SERVICIOS,
  COLUMNAS_PLANTILLA_INSUMOS,
  COLUMNAS_PLANTILLA_SERVICIOS,
  MAX_FILAS_IMPORTACION_INSUMOS,
  MAX_FILAS_IMPORTACION_SERVICIOS,
  SINONIMOS_INSUMO,
  SINONIMOS_SERVICIO,
  analizarImportacionInsumos,
  analizarImportacionServicios,
  generarPlantillaCsvInsumos,
  generarPlantillaCsvServicios,
  recortarFilasCatalogo,
  type AnalisisImportacionCatalogo,
  type CampoImportacionInsumo,
  type CampoImportacionServicio,
  type DefinicionCampoCatalogo,
  type EstadoFilaCatalogo,
  type InsumoExistenteImportacion,
  type InsumoImportable,
  type ResumenImportacionCatalogo,
  type ServicioExistenteImportacion,
  type ServicioImportable,
} from '@/lib/catalogo/importarCsv';
import {
  etiquetaTipoInsumo,
  tiposInsumoPorContexto,
  usaTiposQuimicaCapilar,
} from '@/lib/catalogo/tiposInsumo';
import {
  ESPECIALIDADES,
  especialidadesActivas,
  nombreCategoriaServicio,
  nombreEspecialidad,
  type ContextoEspecialidades,
} from '@/lib/especialidades';
import { normalizarVerticalSalon } from '@/lib/flags/verticales';

// ══════════════════════════════════════════════════════════════════════════
// Importador de servicios e insumos en CSV (#02 fase 2) para
// /configuracion/precios. Solo owner / manager: la página decide si lo
// muestra y el endpoint vuelve a exigir `catalog:calibrate_costs`. La vista
// previa usa las mismas funciones que revalida el servidor.
// ══════════════════════════════════════════════════════════════════════════

type Paso = 'archivo' | 'revision' | 'resultado';
type FiltroFilas = 'todas' | EstadoFilaCatalogo;

interface ArchivoLeido {
  nombre: string;
  encabezados: string[];
  filas: string[][];
  delimitador: DelimitadorCsv;
  codificacion: CodificacionCsv;
}

/** Respuesta de `POST /api/catalogo/{servicios,insumos}/importar`. */
export interface ResultadoImportacionCatalogo {
  insertados: number;
  resumen: ResumenImportacionCatalogo;
  /** Servicios que la base rechazó por un nombre activo creado mientras tanto. */
  omitidosPorNombre: number;
  /** Servicios creados sin su primera tarifa: se tarifan a mano. */
  sinTarifa: number;
}

interface FilaVistaPrevia {
  titulo: string;
  detalle: ReactNode[];
}

interface ConfiguracionImportador<C extends string, T> {
  titulo: string;
  singular: string;
  plural: string;
  campos: readonly DefinicionCampoCatalogo<C>[];
  columnasPlantilla: readonly C[];
  sinonimos: Readonly<Record<C, readonly string[]>>;
  maxFilas: number;
  endpoint: string;
  nombreArchivoPlantilla: string;
  generarPlantilla: () => string;
  avisos: readonly string[];
  analizar: (filas: readonly ValoresFilaCsv<C>[]) => AnalisisImportacionCatalogo<T>;
  describirFila: (valor: T | null, crudos: ValoresFilaCsv<C>) => FilaVistaPrevia;
  mensajesResultado: (resultado: ResultadoImportacionCatalogo) => string[];
}

const ETIQUETA_DELIMITADOR: Record<DelimitadorCsv, string> = {
  ',': 'comas',
  ';': 'punto y coma',
  '\t': 'tabulaciones',
};

const ESTADO_FILA: Record<EstadoFilaCatalogo, { etiqueta: string; clases: string }> = {
  valida: { etiqueta: 'Lista', clases: 'bg-[#F0FDF4] text-[#15803D] border-[#15803D]/30' },
  advertencia: {
    etiqueta: 'Con advertencia',
    clases: 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/30',
  },
  duplicada: { etiqueta: 'Duplicada', clases: 'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7]' },
  error: { etiqueta: 'Con error', clases: 'bg-[#FEF2F2] text-[#DC2626] border-[#DC2626]/30' },
};

const MAX_FILAS_VISTA_PREVIA = 100;

const CLASES_BOTON_SECUNDARIO =
  'min-h-[44px] px-4 py-2 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] font-sans text-xs font-bold text-[#111111] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const CLASES_BOTON_PRIMARIO =
  'min-h-[44px] px-5 py-2 rounded-lg bg-[#111111] hover:bg-[#27272A] border border-[#111111] font-sans text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

function etiquetaUnidad(unidad: InsumoImportable['unidad']): string {
  return unidad === 'unidad' ? 'und.' : unidad;
}

function textoCantidad(cantidad: number): string {
  return cantidad.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

// ── Configuración de cada importador ───────────────────────────────────────

function configuracionServicios(
  contexto: ContextoEspecialidades,
  existentes: readonly ServicioExistenteImportacion[]
): ConfiguracionImportador<CampoImportacionServicio, ServicioImportable> {
  const activas = especialidadesActivas(contexto);
  const principal = normalizarVerticalSalon(contexto.vertical);
  const esHibrido = activas.length > 1;

  return {
    titulo: 'Importar servicios desde CSV',
    singular: 'servicio',
    plural: 'servicios',
    campos: CAMPOS_IMPORTACION_SERVICIOS,
    columnasPlantilla: COLUMNAS_PLANTILLA_SERVICIOS,
    sinonimos: SINONIMOS_SERVICIO,
    maxFilas: MAX_FILAS_IMPORTACION_SERVICIOS,
    endpoint: '/api/catalogo/servicios/importar',
    nombreArchivoPlantilla: 'plantilla-servicios-veli.csv',
    generarPlantilla: generarPlantillaCsvServicios,
    avisos: [
      'Los servicios que ya tienes no se modifican: si el nombre ya existe en tu catálogo, esa fila no se importa.',
      'Cada servicio nuevo queda con su primera tarifa y con el costo de insumos del archivo como costo fijo por servicio.',
      'Precios en pesos ($45.000 o 45000). Duración en minutos u horas (60, 1 h, 1:30), en bloques de 15 min.',
      esHibrido
        ? `Especialidad: ${activas.map((e) => nombreEspecialidad(e)).join(', ')}. Vacía, queda en ${nombreEspecialidad(principal)}.`
        : `Categorías de ${nombreEspecialidad(principal)}: ${ESPECIALIDADES[principal].categoriasServicio
            .map((c) => c.etiqueta)
            .join(', ')}. Vacía, se deduce del nombre.`,
    ],
    analizar: (filas) => analizarImportacionServicios({ filas, existentes, contexto }),
    describirFila: (valor, crudos) => {
      if (!valor) return { titulo: crudos.nombre?.trim() || 'Sin nombre', detalle: [] };
      const detalle: ReactNode[] = [];
      if (esHibrido) detalle.push(nombreEspecialidad(valor.especialidad));
      detalle.push(nombreCategoriaServicio(valor.especialidad, valor.categoria));
      detalle.push(formatearPrecioCop(valor.precioCop));
      if (valor.duracionMin !== null) {
        detalle.push(
          <span key="duracion" className="font-mono">
            {valor.duracionMin} min
          </span>
        );
      }
      if (valor.costoInsumosCop > 0) {
        detalle.push(`Insumos ${formatearPrecioCop(valor.costoInsumosCop)}`);
      }
      return { titulo: valor.nombre, detalle };
    },
    mensajesResultado: (resultado) => {
      const mensajes: string[] = [];
      if (resultado.insertados > 0) {
        mensajes.push(
          'Cada servicio quedó con su primera tarifa. Afina duración, variables e insumos en Servicios y tarifas o en Insumos y costos.'
        );
      }
      if (resultado.omitidosPorNombre > 0) {
        mensajes.push(
          `${contarConPlural(resultado.omitidosPorNombre, 'servicio no se creó', 'servicios no se crearon')} porque otro servicio activo ya usa ese nombre.`
        );
      }
      if (resultado.sinTarifa > 0) {
        mensajes.push(
          `${contarConPlural(resultado.sinTarifa, 'servicio quedó', 'servicios quedaron')} sin tarifa: ábrelos en Servicios y tarifas y guarda su precio.`
        );
      }
      return mensajes;
    },
  };
}

function configuracionInsumos(
  contexto: ContextoEspecialidades,
  existentes: readonly InsumoExistenteImportacion[]
): ConfiguracionImportador<CampoImportacionInsumo, InsumoImportable> {
  const tipos = tiposInsumoPorContexto(contexto)
    .map((t) => t.etiqueta.toLowerCase())
    .join(', ');
  const avisoTipo = usaTiposQuimicaCapilar(contexto)
    ? `Tipo: ${tipos}. Vacío, se deduce del nombre («Oxidante 20 vol» queda como oxidante) para que la fórmula de color lo encuentre.`
    : `Tipo: ${tipos}. Vacío, queda como insumo principal.`;

  return {
    titulo: 'Importar insumos desde CSV',
    singular: 'insumo',
    plural: 'insumos',
    campos: CAMPOS_IMPORTACION_INSUMOS,
    columnasPlantilla: COLUMNAS_PLANTILLA_INSUMOS,
    sinonimos: SINONIMOS_INSUMO,
    maxFilas: MAX_FILAS_IMPORTACION_INSUMOS,
    endpoint: '/api/catalogo/insumos/importar',
    nombreArchivoPlantilla: 'plantilla-insumos-veli.csv',
    generarPlantilla: generarPlantillaCsvInsumos,
    avisos: [
      'Los insumos que ya tienes no se modifican ni cambian de costo: si el nombre y la marca ya existen, esa fila no se importa.',
      'Presentación es el contenido del envase y el costo es lo que pagas por ese envase. Unidad en g, ml o und.; litros y kilos se convierten (1 L = 1.000 ml).',
      avisoTipo,
    ],
    analizar: (filas) => analizarImportacionInsumos({ filas, existentes, contexto }),
    describirFila: (valor, crudos) => {
      if (!valor) {
        return {
          titulo: [crudos.nombre?.trim(), crudos.marca?.trim()].filter(Boolean).join(' · ') || 'Sin nombre',
          detalle: [],
        };
      }
      const unidad = etiquetaUnidad(valor.unidad);
      const unitario = Math.round(
        calcularPrecioUnitarioProducto({
          presentacionCantidad: valor.presentacionCantidad,
          precioCompra: valor.precioCompraCop,
        })
      );
      return {
        titulo: valor.marca ? `${valor.nombre} · ${valor.marca}` : valor.nombre,
        detalle: [
          etiquetaTipoInsumo(valor.tipo, contexto),
          <span key="presentacion" className="font-mono">
            {textoCantidad(valor.presentacionCantidad)} {unidad}
          </span>,
          formatearPrecioCop(valor.precioCompraCop),
          <span key="unitario" className="font-mono">
            {formatearPrecioCop(unitario)} / {unidad}
          </span>,
        ],
      };
    },
    mensajesResultado: (resultado) =>
      resultado.insertados > 0
        ? [
            'Ya aparecen al detallar insumos en Atención. Si un costo cambia después, el cambio queda en el historial de compras.',
          ]
        : [],
  };
}

// ── Modal común ────────────────────────────────────────────────────────────

function ImportadorCatalogoBase<C extends string, T>({
  config,
  abierto,
  onCerrar,
  organizationId,
  onImportado,
}: {
  config: ConfiguracionImportador<C, T>;
  abierto: boolean;
  onCerrar: () => void;
  organizationId: string;
  onImportado?: (resultado: ResultadoImportacionCatalogo) => void;
}) {
  const tituloId = useId();
  const inputId = useId();
  const [paso, setPaso] = useState<Paso>('archivo');
  const [archivo, setArchivo] = useState<ArchivoLeido | null>(null);
  const [mapeo, setMapeo] = useState<MapeoColumnasCsv<C>>({});
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [filtro, setFiltro] = useState<FiltroFilas>('todas');
  const [importando, setImportando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoImportacionCatalogo | null>(null);

  const campos = useMemo(() => config.campos.map((c) => c.campo), [config.campos]);

  const reiniciar = useCallback(() => {
    setPaso('archivo');
    setArchivo(null);
    setMapeo({});
    setErrorArchivo(null);
    setFiltro('todas');
    setResultado(null);
  }, []);

  const cerrar = useCallback(() => {
    if (importando) return;
    reiniciar();
    onCerrar();
  }, [importando, reiniciar, onCerrar]);

  useEffect(() => {
    if (!abierto) return;
    const alPresionar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') cerrar();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [abierto, cerrar]);

  const valoresFilas = useMemo(
    () => (archivo ? extraerValoresPorMapeo(archivo.filas, campos, mapeo) : []),
    [archivo, campos, mapeo]
  );

  const analisis = useMemo(
    () => (archivo ? config.analizar(valoresFilas) : null),
    [archivo, config, valoresFilas]
  );

  const filasVisibles = useMemo(() => {
    if (!analisis) return [];
    const lista =
      filtro === 'todas' ? analisis.filas : analisis.filas.filter((f) => f.estado === filtro);
    return lista.slice(0, MAX_FILAS_VISTA_PREVIA);
  }, [analisis, filtro]);

  const faltantes = config.campos.filter((c) => c.obligatorio && mapeo[c.campo] === undefined);

  const leerArchivo = async (file: File) => {
    setErrorArchivo(null);
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setErrorArchivo('Elige un archivo .csv. En Excel: Archivo → Guardar como → CSV UTF-8.');
      return;
    }
    if (file.size > MAX_BYTES_ARCHIVO_CSV) {
      setErrorArchivo('El archivo supera 2 MB. Divídelo en varios archivos.');
      return;
    }

    setLeyendo(true);
    try {
      const { texto, codificacion } = decodificarArchivoCsv(new Uint8Array(await file.arrayBuffer()));
      const { delimitador, filas } = parsearCsv(texto);
      const [encabezados, ...datos] = filas;
      if (!encabezados || datos.length === 0) {
        setErrorArchivo(
          `El archivo no trae ${config.plural}: deja los nombres de las columnas en la primera fila y un ${config.singular} por fila.`
        );
        return;
      }
      if (datos.length > config.maxFilas) {
        setErrorArchivo(
          `El archivo trae ${datos.length.toLocaleString('es-CO')} ${config.plural} y el máximo por importación es ${config.maxFilas.toLocaleString('es-CO')}. Divídelo en varios archivos.`
        );
        return;
      }
      setArchivo({
        nombre: file.name,
        encabezados: encabezados.map((encabezado) => encabezado.trim()),
        filas: datos,
        delimitador,
        codificacion,
      });
      setMapeo(mapearColumnasPorSinonimos(encabezados, campos, config.sinonimos));
      setFiltro('todas');
      setPaso('revision');
    } catch {
      setErrorArchivo('No se pudo leer el archivo. Verifica que sea un CSV.');
    } finally {
      setLeyendo(false);
    }
  };

  const descargarPlantilla = () => {
    const blob = new Blob([config.generarPlantilla()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = config.nombreArchivoPlantilla;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const cambiarMapeo = (campo: C, valor: string) => {
    setMapeo((previo) => {
      const siguiente: MapeoColumnasCsv<C> = { ...previo };
      if (valor === '') {
        delete siguiente[campo];
        return siguiente;
      }
      const indice = Number(valor);
      // Cada columna alimenta un solo dato.
      for (const otro of Object.keys(siguiente) as C[]) {
        if (siguiente[otro] === indice) delete siguiente[otro];
      }
      siguiente[campo] = indice;
      return siguiente;
    });
  };

  const importar = async () => {
    if (!analisis || analisis.resumen.importables === 0 || faltantes.length > 0 || importando) return;
    setImportando(true);
    try {
      const respuesta = await fetch(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, filas: recortarFilasCatalogo(valoresFilas) }),
      });
      const json = (await respuesta.json().catch(() => ({}))) as Partial<ResultadoImportacionCatalogo> & {
        error?: string;
      };
      if (!respuesta.ok || !json.resumen) {
        showToast(json.error ?? `No se pudieron importar los ${config.plural}`, 'error');
        return;
      }
      const final: ResultadoImportacionCatalogo = {
        insertados: json.insertados ?? 0,
        resumen: json.resumen,
        omitidosPorNombre: json.omitidosPorNombre ?? 0,
        sinTarifa: json.sinTarifa ?? 0,
      };
      setResultado(final);
      setPaso('resultado');
      onImportado?.(final);
    } catch {
      showToast('No se pudo conectar para importar. Revisa tu conexión.', 'error');
    } finally {
      setImportando(false);
    }
  };

  if (!abierto) return null;

  const resumen = analisis?.resumen;
  const filtros: Array<{ clave: FiltroFilas; etiqueta: string; conteo: number }> = resumen
    ? [
        { clave: 'todas', etiqueta: 'Todas', conteo: resumen.total },
        { clave: 'valida', etiqueta: 'Listas', conteo: resumen.validas },
        { clave: 'advertencia', etiqueta: 'Con advertencia', conteo: resumen.advertencias },
        { clave: 'duplicada', etiqueta: 'Duplicadas', conteo: resumen.duplicadas },
        { clave: 'error', etiqueta: 'Con error', conteo: resumen.errores },
      ]
    : [];
  const totalFiltradas =
    !resumen || filtro === 'todas'
      ? resumen?.total ?? 0
      : filtros.find((f) => f.clave === filtro)?.conteo ?? 0;

  const omitidas = (r: ResumenImportacionCatalogo) =>
    [
      r.duplicadas > 0 ? contarConPlural(r.duplicadas, 'fila duplicada', 'filas duplicadas') : null,
      r.errores > 0 ? contarConPlural(r.errores, 'fila con error', 'filas con error') : null,
    ]
      .filter(Boolean)
      .join(' y ');

  return (
    <div
      onClick={cerrar}
      className="fixed inset-0 z-50 bg-[#111111]/45 flex items-end sm:items-center justify-center p-0 sm:p-4 fade-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        onClick={(evento) => evento.stopPropagation()}
        className="w-full sm:max-w-3xl max-h-[92vh] flex flex-col bg-white rounded-t-xl sm:rounded-xl border border-[#E4E4E7]"
      >
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-[#E4E4E7]">
          <div className="min-w-0">
            <h2 id={tituloId} className="m-0 font-sans text-lg font-bold tracking-tight text-[#111111]">
              {config.titulo}
            </h2>
            <p className="m-0 mt-0.5 font-sans text-xs text-[#52525B]">
              {paso === 'archivo'
                ? `Desde Excel o Google Sheets, sin tocar los ${config.plural} que ya tienes.`
                : paso === 'revision'
                  ? 'Revisa las columnas y las filas antes de importar.'
                  : 'Importación terminada.'}
            </p>
          </div>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar"
            disabled={importando}
            className="w-9 h-9 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[#52525B] flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 font-sans">
          {paso === 'archivo' && (
            <>
              <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="m-0 text-sm font-semibold text-[#111111]">1. Descarga la plantilla</p>
                  <p className="m-0 mt-0.5 text-xs text-[#52525B] leading-relaxed">
                    Columnas: {config.columnasPlantilla.join(', ')}. También sirve tu propio archivo:
                    luego eliges qué columna es cada dato.
                  </p>
                </div>
                <button type="button" onClick={descargarPlantilla} className={CLASES_BOTON_SECUNDARIO}>
                  <Download size={14} />
                  Descargar plantilla
                </button>
              </div>

              <div>
                <p className="m-0 mb-2 text-sm font-semibold text-[#111111]">2. Sube tu archivo</p>
                <label
                  htmlFor={inputId}
                  onDragOver={(evento) => {
                    evento.preventDefault();
                    setArrastrando(true);
                  }}
                  onDragLeave={() => setArrastrando(false)}
                  onDrop={(evento) => {
                    evento.preventDefault();
                    setArrastrando(false);
                    const file = evento.dataTransfer.files?.[0];
                    if (file) void leerArchivo(file);
                  }}
                  className={`flex flex-col items-center justify-center gap-2 min-h-[150px] rounded-xl border border-dashed px-4 py-6 text-center cursor-pointer transition-colors focus-within:border-[#111111] focus-within:bg-[#F4F4F5] ${
                    arrastrando
                      ? 'border-[#111111] bg-[#F4F4F5]'
                      : 'border-[#E4E4E7] bg-white hover:bg-[#FAFAFA]'
                  }`}
                >
                  <input
                    id={inputId}
                    type="file"
                    accept=".csv,.txt,text/csv"
                    className="sr-only"
                    disabled={leyendo}
                    onChange={(evento) => {
                      const file = evento.target.files?.[0];
                      evento.target.value = '';
                      if (file) void leerArchivo(file);
                    }}
                  />
                  <FileUp size={22} className="text-[#111111]" />
                  <span className="text-sm font-semibold text-[#111111]">
                    {leyendo ? 'Leyendo archivo…' : 'Elige o arrastra un archivo .csv'}
                  </span>
                  <span className="text-xs text-[#52525B]">
                    Hasta {config.maxFilas.toLocaleString('es-CO')} {config.plural} y 2 MB por archivo.
                  </span>
                </label>
                {errorArchivo && (
                  <p
                    role="alert"
                    className="m-0 mt-2.5 flex items-start gap-2 p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626] leading-relaxed"
                  >
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    {errorArchivo}
                  </p>
                )}
              </div>

              <ul className="m-0 p-0 list-none space-y-2 text-xs text-[#52525B] leading-relaxed">
                {config.avisos.map((aviso) => (
                  <li key={aviso} className="flex gap-2">
                    <Info size={14} className="shrink-0 mt-0.5 text-[#71717A]" />
                    {aviso}
                  </li>
                ))}
              </ul>
            </>
          )}

          {paso === 'revision' && archivo && (
            <>
              <p className="m-0 text-xs text-[#52525B] tabular-nums">
                <span className="font-semibold text-[#111111]">{archivo.nombre}</span> ·{' '}
                {contarConPlural(archivo.filas.length, 'fila', 'filas')} · separado por{' '}
                {ETIQUETA_DELIMITADOR[archivo.delimitador]}
                {archivo.codificacion === 'windows-1252' ? ' · formato CSV clásico de Excel' : ''}
              </p>

              <section className="space-y-2.5">
                <h3 className="m-0 text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                  Columnas del archivo
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {config.campos.map((definicion) => (
                    <label key={definicion.campo} className="block min-w-0">
                      <span className="flex items-baseline justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold text-[#111111]">
                          {definicion.etiqueta}
                          {definicion.obligatorio ? ' *' : ''}
                        </span>
                        <span className="text-[11px] text-[#71717A] truncate">{definicion.ayuda}</span>
                      </span>
                      <select
                        value={mapeo[definicion.campo] ?? ''}
                        onChange={(evento) => cambiarMapeo(definicion.campo, evento.target.value)}
                        className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg px-3 text-sm text-[#111111]"
                      >
                        <option value="">No importar</option>
                        {archivo.encabezados.map((encabezado, indice) => (
                          <option key={indice} value={indice}>
                            {encabezado || `Columna ${indice + 1}`}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                {faltantes.length > 0 && (
                  <p
                    role="alert"
                    className="m-0 flex items-start gap-2 p-3 rounded-lg bg-[#FFFBEB] border border-[#B45309]/30 text-xs text-[#B45309]"
                  >
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    Elige la columna de {faltantes.map((c) => c.etiqueta.toLowerCase()).join(', ')} para
                    continuar.
                  </p>
                )}
              </section>

              {analisis && resumen ? (
                <section className="space-y-3">
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar filas">
                    {filtros.map((opcion) => (
                      <button
                        key={opcion.clave}
                        type="button"
                        onClick={() => setFiltro(opcion.clave)}
                        aria-pressed={filtro === opcion.clave}
                        className={`min-h-[36px] px-3 rounded-lg border text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                          filtro === opcion.clave
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5]'
                        }`}
                      >
                        {opcion.etiqueta} · {opcion.conteo.toLocaleString('es-CO')}
                      </button>
                    ))}
                  </div>

                  {filasVisibles.length === 0 ? (
                    <p className="m-0 p-4 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] text-xs text-[#52525B] text-center">
                      Ninguna fila en este grupo.
                    </p>
                  ) : (
                    <ul className="m-0 p-0 list-none rounded-xl border border-[#E4E4E7] divide-y divide-[#E4E4E7] overflow-hidden">
                      {filasVisibles.map((fila) => {
                        const vista = config.describirFila(
                          fila.valor,
                          valoresFilas[fila.numeroFila - 2] ?? {}
                        );
                        const estado = ESTADO_FILA[fila.estado];
                        return (
                          <li key={fila.numeroFila} className="px-4 py-3 bg-white space-y-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="m-0 text-sm font-semibold text-[#111111] truncate">
                                  {vista.titulo}
                                </p>
                                <p className="m-0 text-xs text-[#52525B] tabular-nums truncate">
                                  Fila {fila.numeroFila}
                                  {vista.detalle.map((parte, indice) => (
                                    <React.Fragment key={indice}>
                                      {' · '}
                                      {parte}
                                    </React.Fragment>
                                  ))}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${estado.clases}`}
                              >
                                {estado.etiqueta}
                              </span>
                            </div>
                            {fila.mensajes.length > 0 && (
                              <p className="m-0 text-xs text-[#52525B] leading-relaxed">
                                {fila.mensajes.join(' · ')}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {totalFiltradas > filasVisibles.length && (
                    <p className="m-0 text-xs text-[#71717A] tabular-nums">
                      Mostrando {filasVisibles.length.toLocaleString('es-CO')} de{' '}
                      {totalFiltradas.toLocaleString('es-CO')} filas.
                    </p>
                  )}
                </section>
              ) : (
                <div className="skeleton-shimmer h-24 rounded-xl" aria-busy="true" />
              )}
            </>
          )}

          {paso === 'resultado' && resultado && (
            <div className="text-center py-4 space-y-3">
              <div
                className={`w-12 h-12 rounded-xl mx-auto flex items-center justify-center border ${
                  resultado.insertados > 0
                    ? 'bg-[#F0FDF4] border-[#15803D]/25 text-[#15803D]'
                    : 'bg-[#F4F4F5] border-[#E4E4E7] text-[#52525B]'
                }`}
              >
                <CheckCircle2 size={22} />
              </div>
              <h3 className="m-0 text-lg font-bold text-[#111111] tabular-nums">
                {resultado.insertados > 0
                  ? `Se importaron ${contarConPlural(resultado.insertados, config.singular, config.plural)}`
                  : `No se importó ningún ${config.singular}`}
              </h3>
              {omitidas(resultado.resumen) && (
                <p className="m-0 text-sm text-[#52525B] tabular-nums">
                  No se importaron: {omitidas(resultado.resumen)}.
                </p>
              )}
              {config.mensajesResultado(resultado).map((mensaje) => (
                <p
                  key={mensaje}
                  className="m-0 max-w-md mx-auto text-xs text-[#52525B] leading-relaxed tabular-nums"
                >
                  {mensaje}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 sm:px-6 py-4 border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2 pb-safe">
          {paso === 'archivo' && (
            <button type="button" onClick={cerrar} className={`${CLASES_BOTON_SECUNDARIO} ml-auto`}>
              Cancelar
            </button>
          )}

          {paso === 'revision' && (
            <>
              <button
                type="button"
                onClick={reiniciar}
                disabled={importando}
                className={CLASES_BOTON_SECUNDARIO}
              >
                Cambiar archivo
              </button>
              <div className="flex flex-wrap items-center justify-end gap-3 ml-auto">
                {resumen && omitidas(resumen) && (
                  <span className="text-xs text-[#71717A] tabular-nums">
                    No se importarán: {omitidas(resumen)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={importar}
                  disabled={
                    importando || !resumen || resumen.importables === 0 || faltantes.length > 0
                  }
                  className={CLASES_BOTON_PRIMARIO}
                >
                  {importando
                    ? 'Importando…'
                    : `Importar ${contarConPlural(resumen?.importables ?? 0, config.singular, config.plural)}`}
                </button>
              </div>
            </>
          )}

          {paso === 'resultado' && (
            <button type="button" onClick={cerrar} className={`${CLASES_BOTON_PRIMARIO} ml-auto`}>
              Listo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Importadores ───────────────────────────────────────────────────────────

interface PropsImportadorCatalogo {
  abierto: boolean;
  onCerrar: () => void;
  organizationId: string;
  /** Especialidad principal y activas del estudio (#24). */
  contexto: ContextoEspecialidades;
  onImportado?: (resultado: ResultadoImportacionCatalogo) => void;
}

/** Servicios y tarifas: cada servicio nuevo con su especialidad, categoría y primera tarifa. */
export function ImportadorServiciosCsv({
  serviciosExistentes,
  contexto,
  ...props
}: PropsImportadorCatalogo & { serviciosExistentes: readonly ServicioExistenteImportacion[] }) {
  const config = useMemo(
    () => configuracionServicios(contexto, serviciosExistentes),
    [contexto, serviciosExistentes]
  );
  return <ImportadorCatalogoBase config={config} {...props} />;
}

/** Insumos y costos: cada insumo nuevo con su presentación y costo del envase. */
export function ImportadorInsumosCsv({
  insumosExistentes,
  contexto,
  ...props
}: PropsImportadorCatalogo & { insumosExistentes: readonly InsumoExistenteImportacion[] }) {
  const config = useMemo(
    () => configuracionInsumos(contexto, insumosExistentes),
    [contexto, insumosExistentes]
  );
  return <ImportadorCatalogoBase config={config} {...props} />;
}
