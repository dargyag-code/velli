'use client';

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  CircleAlert,
  CircleCheck,
  Copy,
  Download,
  FileUp,
  Info,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import ChipAire, { type TonoChipAire } from '@/components/aire/ChipAire';
import {
  CLASE_AVISO,
  CLASE_BOTON_PRIMARIO,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
  claseChipOpcion,
} from '@/components/aire/clases';
import { getAllClientas } from '@/lib/db';
import { showToast } from '@/lib/toast';
import { contarConPlural, todayISO } from '@/lib/utils';
import {
  CAMPOS_IMPORTACION,
  COLUMNAS_PLANTILLA_CLIENTES,
  MAX_BYTES_ARCHIVO_CSV,
  MAX_FILAS_IMPORTACION,
  analizarImportacionClientes,
  decodificarArchivoCsv,
  extraerValoresFilas,
  generarPlantillaCsvClientes,
  mapearColumnasAutomatico,
  parsearCsv,
  type CampoImportacion,
  type CodificacionCsv,
  type ContactoExistente,
  type DelimitadorCsv,
  type EstadoFilaImportacion,
  type MapeoColumnasImportacion,
  type ResumenImportacion,
} from '@/lib/clientas/importarCsv';

type Paso = 'archivo' | 'revision' | 'resultado';
type FiltroFilas = 'todas' | EstadoFilaImportacion;

interface ArchivoLeido {
  nombre: string;
  encabezados: string[];
  filas: string[][];
  delimitador: DelimitadorCsv;
  codificacion: CodificacionCsv;
}

const ETIQUETA_DELIMITADOR: Record<DelimitadorCsv, string> = {
  ',': 'comas',
  ';': 'punto y coma',
  '\t': 'tabulaciones',
};

/** Estado de cada fila: chip semántico con ícono (DESIGN.md §5.5). */
const ESTADO_FILA: Record<
  EstadoFilaImportacion,
  { etiqueta: string; tono: TonoChipAire; icono: LucideIcon }
> = {
  valida: { etiqueta: 'Lista', tono: 'exito', icono: CircleCheck },
  advertencia: { etiqueta: 'Con advertencia', tono: 'aviso', icono: TriangleAlert },
  duplicada: { etiqueta: 'Duplicada', tono: 'neutro', icono: Copy },
  error: { etiqueta: 'Con error', tono: 'error', icono: CircleAlert },
};

const MAX_FILAS_VISTA_PREVIA = 100;

// La acción principal del diálogo (importar / listo) es la única coral de esta vista.
const CLASES_BOTON_SECUNDARIO = CLASE_BOTON_SECUNDARIO_COMPACTO;
const CLASES_BOTON_PRIMARIO = CLASE_BOTON_PRIMARIO;

/**
 * Importador de clientes en CSV (#02). Solo para owner / manager: la página
 * decide si lo muestra y el endpoint vuelve a exigir el permiso.
 */
export default function ImportadorClientesCsv({
  abierto,
  onCerrar,
  organizationId,
  clientesExistentes,
  onImportado,
}: {
  abierto: boolean;
  onCerrar: () => void;
  organizationId: string;
  /** Contactos ya cargados por la página; si faltan, se leen al abrir. */
  clientesExistentes?: readonly ContactoExistente[];
  onImportado?: (insertados: number) => void;
}) {
  const tituloId = useId();
  const inputId = useId();
  const [paso, setPaso] = useState<Paso>('archivo');
  const [archivo, setArchivo] = useState<ArchivoLeido | null>(null);
  const [mapeo, setMapeo] = useState<MapeoColumnasImportacion>({});
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [existentesLeidos, setExistentesLeidos] = useState<ContactoExistente[] | null>(null);
  const [filtro, setFiltro] = useState<FiltroFilas>('todas');
  const [importando, setImportando] = useState(false);
  const [resultado, setResultado] = useState<{
    insertados: number;
    resumen: ResumenImportacion;
  } | null>(null);

  const existentes = clientesExistentes ?? existentesLeidos;

  useEffect(() => {
    if (!abierto || clientesExistentes) return;
    let activo = true;
    getAllClientas()
      .then((lista) => {
        if (activo) {
          setExistentesLeidos(lista.map((c) => ({ telefono: c.telefono, email: c.email ?? null })));
        }
      })
      .catch(() => {
        // La vista previa sigue; el servidor revisa los duplicados al importar.
        if (activo) setExistentesLeidos([]);
      });
    return () => {
      activo = false;
    };
  }, [abierto, clientesExistentes]);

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
    () => (archivo ? extraerValoresFilas(archivo.filas, mapeo) : []),
    [archivo, mapeo]
  );

  const analisis = useMemo(() => {
    if (!archivo || !existentes) return null;
    return analizarImportacionClientes({ filas: valoresFilas, existentes, hoyYmd: todayISO() });
  }, [archivo, existentes, valoresFilas]);

  const filasVisibles = useMemo(() => {
    if (!analisis) return [];
    const lista =
      filtro === 'todas' ? analisis.filas : analisis.filas.filter((f) => f.estado === filtro);
    return lista.slice(0, MAX_FILAS_VISTA_PREVIA);
  }, [analisis, filtro]);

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
          'El archivo no trae clientes: deja los nombres de las columnas en la primera fila y un cliente por fila.'
        );
        return;
      }
      if (datos.length > MAX_FILAS_IMPORTACION) {
        setErrorArchivo(
          `El archivo trae ${datos.length.toLocaleString('es-CO')} clientes y el máximo por importación es ${MAX_FILAS_IMPORTACION.toLocaleString('es-CO')}. Divídelo en varios archivos.`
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
      setMapeo(mapearColumnasAutomatico(encabezados));
      setFiltro('todas');
      setPaso('revision');
    } catch {
      setErrorArchivo('No se pudo leer el archivo. Verifica que sea un CSV.');
    } finally {
      setLeyendo(false);
    }
  };

  const descargarPlantilla = () => {
    const blob = new Blob([generarPlantillaCsvClientes()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'plantilla-clientes-veli.csv';
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const cambiarMapeo = (campo: CampoImportacion, valor: string) => {
    setMapeo((previo) => {
      const siguiente: MapeoColumnasImportacion = { ...previo };
      if (valor === '') {
        delete siguiente[campo];
        return siguiente;
      }
      const indice = Number(valor);
      // Cada columna alimenta un solo dato.
      for (const otro of Object.keys(siguiente) as CampoImportacion[]) {
        if (siguiente[otro] === indice) delete siguiente[otro];
      }
      siguiente[campo] = indice;
      return siguiente;
    });
  };

  const importar = async () => {
    if (!analisis || analisis.resumen.importables === 0 || mapeo.nombre === undefined) return;
    if (importando) return;
    setImportando(true);
    try {
      const respuesta = await fetch('/api/clientas/importar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, filas: valoresFilas }),
      });
      const json = (await respuesta.json().catch(() => ({}))) as {
        error?: string;
        insertados?: number;
        resumen?: ResumenImportacion;
      };
      if (!respuesta.ok || !json.resumen) {
        showToast(json.error ?? 'No se pudo importar el archivo', 'error');
        return;
      }
      const insertados = json.insertados ?? 0;
      setResultado({ insertados, resumen: json.resumen });
      setPaso('resultado');
      onImportado?.(insertados);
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

  const omitidas = (r: ResumenImportacion) =>
    [
      r.duplicadas > 0 ? contarConPlural(r.duplicadas, 'fila duplicada', 'filas duplicadas') : null,
      r.errores > 0 ? contarConPlural(r.errores, 'fila con error', 'filas con error') : null,
    ]
      .filter(Boolean)
      .join(' y ');

  return (
    <div
      onClick={cerrar}
      className="fixed inset-0 z-50 bg-tinta/40 flex items-end sm:items-center justify-center p-0 sm:p-4 veli-fade-enter"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        onClick={(evento) => evento.stopPropagation()}
        className="w-full sm:max-w-3xl max-h-[92vh] flex flex-col bg-lienzo rounded-t-hoja sm:rounded-tarjeta border border-borde"
      >
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-borde">
          <div className="min-w-0">
            <h2 id={tituloId} className="m-0 font-sans text-titulo-seccion text-tinta">
              Importar clientes desde CSV
            </h2>
            <p className="m-0 mt-0.5 font-sans text-secundario text-tinta-2">
              {paso === 'archivo'
                ? 'Desde Excel o Google Sheets, sin tocar los clientes que ya tienes.'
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
            className="w-11 h-11 -mr-2 rounded-control bg-transparent hover:bg-neutro border border-transparent text-tinta flex items-center justify-center cursor-pointer shrink-0 transition-colors disabled:bg-bento disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 font-sans">
          {paso === 'archivo' && (
            <>
              <div className="rounded-tarjeta border border-borde bg-bento p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="m-0 text-secundario font-semibold text-tinta">1. Descarga la plantilla</p>
                  <p className="m-0 mt-0.5 text-secundario text-tinta-2">
                    Columnas: {COLUMNAS_PLANTILLA_CLIENTES.join(', ')}. Fechas en formato DD/MM/AAAA.
                    También sirve tu propio archivo: luego eliges qué columna es cada dato.
                  </p>
                </div>
                <button type="button" onClick={descargarPlantilla} className={CLASES_BOTON_SECUNDARIO}>
                  <Download size={14} />
                  Descargar plantilla
                </button>
              </div>

              <div>
                <p className="m-0 mb-2 text-secundario font-semibold text-tinta">2. Sube tu archivo</p>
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
                  className={`flex flex-col items-center justify-center gap-2 min-h-[150px] rounded-control border border-dashed px-4 py-6 text-center cursor-pointer transition-colors focus-within:border-tinta focus-within:bg-lienzo ${
                    arrastrando
                      ? 'border-tinta bg-neutro'
                      : 'border-borde bg-lienzo hover:bg-bento'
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
                  <FileUp size={22} className="text-tinta" />
                  <span className="text-secundario font-semibold text-tinta">
                    {leyendo ? 'Leyendo archivo…' : 'Elige o arrastra un archivo .csv'}
                  </span>
                  <span className="text-secundario text-tinta-2">
                    Hasta {MAX_FILAS_IMPORTACION.toLocaleString('es-CO')} clientes y 2 MB por archivo.
                  </span>
                </label>
                {errorArchivo && (
                  <p
                    role="alert"
                    className="m-0 mt-2.5 flex items-start gap-2 p-3 rounded-tarjeta bg-error-50 border border-error text-secundario text-error"
                  >
                    <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                    {errorArchivo}
                  </p>
                )}
              </div>

              <ul className="m-0 p-0 list-none space-y-2 text-secundario text-tinta-2">
                <li className="flex gap-2">
                  <Info size={16} aria-hidden="true" className="shrink-0 mt-0.5 text-tinta-2" />
                  Los clientes que ya tienes no se modifican: si el WhatsApp ya existe en el estudio,
                  esa fila no se importa.
                </li>
                <li className="flex gap-2">
                  <Info size={16} aria-hidden="true" className="shrink-0 mt-0.5 text-tinta-2" />
                  Los clientes importados quedan con el consentimiento pendiente: lo firman en su
                  primera visita.
                </li>
              </ul>
            </>
          )}

          {paso === 'revision' && archivo && (
            <>
              <p className="m-0 text-secundario text-tinta-2 tabular-nums">
                <span className="font-semibold text-tinta">{archivo.nombre}</span> ·{' '}
                {contarConPlural(archivo.filas.length, 'fila', 'filas')} · separado por{' '}
                {ETIQUETA_DELIMITADOR[archivo.delimitador]}
                {archivo.codificacion === 'windows-1252' ? ' · formato CSV clásico de Excel' : ''}
              </p>

              <section className="space-y-2.5">
                <h3 className="m-0 text-etiqueta font-semibold text-tinta-2">
                  Columnas del archivo
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CAMPOS_IMPORTACION.map((definicion) => (
                    <label key={definicion.campo} className="block min-w-0">
                      <span className="flex items-baseline justify-between gap-2 mb-1">
                        <span className="text-secundario font-semibold text-tinta">
                          {definicion.etiqueta}
                          {definicion.obligatorio ? ' *' : ''}
                        </span>
                        <span className="text-leyenda text-tinta-2 truncate">{definicion.ayuda}</span>
                      </span>
                      <select
                        value={mapeo[definicion.campo] ?? ''}
                        onChange={(evento) => cambiarMapeo(definicion.campo, evento.target.value)}
                        className="w-full h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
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
                {mapeo.nombre === undefined && (
                  <p role="alert" className={`m-0 ${CLASE_AVISO}`}>
                    <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                    Elige la columna del nombre para continuar.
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
                        className={`tabular-nums ${claseChipOpcion(filtro === opcion.clave)}`}
                      >
                        {opcion.etiqueta} · {opcion.conteo.toLocaleString('es-CO')}
                      </button>
                    ))}
                  </div>

                  {filasVisibles.length === 0 ? (
                    <p className="m-0 p-4 rounded-tarjeta border border-borde bg-bento text-secundario text-tinta-2 text-center">
                      Ninguna fila en este grupo.
                    </p>
                  ) : (
                    <ul className="m-0 p-0 list-none rounded-control border border-borde divide-y divide-borde overflow-hidden">
                      {filasVisibles.map((fila) => {
                        const crudos = valoresFilas[fila.numeroFila - 2] ?? {};
                        const nombre =
                          fila.cliente?.nombre ||
                          [crudos.nombre, crudos.apellido].filter(Boolean).join(' ').trim() ||
                          'Sin nombre';
                        const telefono = fila.cliente?.telefono ?? crudos.whatsapp?.trim();
                        const estado = ESTADO_FILA[fila.estado];
                        return (
                          <li key={fila.numeroFila} className="px-4 py-3 bg-lienzo space-y-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="m-0 text-secundario font-semibold text-tinta truncate">
                                  {nombre}
                                </p>
                                <p className="m-0 text-secundario text-tinta-2 tabular-nums truncate">
                                  Fila {fila.numeroFila}
                                  {telefono ? ` · ${telefono}` : ''}
                                  {fila.cliente && fila.cliente.edad > 0
                                    ? ` · ${fila.cliente.edad} años`
                                    : ''}
                                </p>
                              </div>
                              <ChipAire tono={estado.tono} icono={estado.icono}>
                                {estado.etiqueta}
                              </ChipAire>
                            </div>
                            {fila.mensajes.length > 0 && (
                              <p className="m-0 text-secundario text-tinta-2">
                                {fila.mensajes.join(' · ')}
                              </p>
                            )}
                            {fila.cliente?.notas && (
                              <p className="m-0 text-secundario text-tinta-2 truncate">
                                Notas: {fila.cliente.notas}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {totalFiltradas > filasVisibles.length && (
                    <p className="m-0 text-secundario text-tinta-2 tabular-nums">
                      Mostrando {filasVisibles.length.toLocaleString('es-CO')} de{' '}
                      {totalFiltradas.toLocaleString('es-CO')} filas.
                    </p>
                  )}
                </section>
              ) : (
                <div className="skeleton-shimmer h-24 rounded-control" aria-busy="true" />
              )}
            </>
          )}

          {paso === 'resultado' && resultado && (
            <div className="text-center py-4 space-y-3">
              <div
                className={`w-12 h-12 rounded-control mx-auto flex items-center justify-center border ${
                  resultado.insertados > 0
                    ? 'bg-exito-50 border-exito text-exito'
                    : 'bg-neutro border-borde text-tinta-2'
                }`}
              >
                <CircleCheck size={22} aria-hidden="true" />
              </div>
              <h3 className="m-0 text-cifra-kpi text-tinta tabular-nums sm:text-cifra-kpi-escritorio">
                {resultado.insertados > 0
                  ? `Se importaron ${contarConPlural(resultado.insertados, 'cliente', 'clientes')}`
                  : 'No se importó ningún cliente'}
              </h3>
              {omitidas(resultado.resumen) && (
                <p className="m-0 text-secundario text-tinta-2 tabular-nums">
                  No se importaron: {omitidas(resultado.resumen)}.
                </p>
              )}
              {resultado.insertados > 0 && (
                <p className="m-0 max-w-md mx-auto text-secundario text-tinta-2">
                  Su consentimiento queda pendiente: cada cliente firma sus autorizaciones en su
                  primera visita.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="px-5 sm:px-6 py-4 border-t border-borde flex flex-wrap items-center justify-between gap-2 pb-safe">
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
                  <span className="text-secundario text-tinta-2 tabular-nums">
                    No se importarán: {omitidas(resumen)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={importar}
                  disabled={
                    importando || !resumen || resumen.importables === 0 || mapeo.nombre === undefined
                  }
                  className={CLASES_BOTON_PRIMARIO}
                >
                  {importando
                    ? 'Importando…'
                    : `Importar ${contarConPlural(resumen?.importables ?? 0, 'cliente', 'clientes')}`}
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
