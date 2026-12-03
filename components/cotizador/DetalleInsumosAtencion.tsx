'use client';

import React from 'react';
import Link from 'next/link';
import { Clock, Plus, TriangleAlert, X } from 'lucide-react';
import {
  CLASE_BOTON_FANTASMA,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
  CLASE_CAMPO,
  CLASE_CAMPO_INVALIDO,
} from '@/components/aire/clases';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import {
  MAX_INSUMOS_MEDIDOS,
  costoLineaConsumo,
  costoUnitarioSnapshot,
  etiquetaUnidadInsumo,
  normalizarCantidadConsumo,
  type ConsumoMedido,
  type InsumoMedible,
  type LineaConsumoBorrador,
} from '@/lib/medicion/consumo';

export const ID_DETALLE_MEDICION_ATENCION = 'detalle-medicion-atencion';

let contadorLineas = 0;

/** Fila vacía nueva con clave estable para React. */
export function nuevaLineaConsumo(productoId = ''): LineaConsumoBorrador {
  contadorLineas += 1;
  return { clave: `linea-${Date.now().toString(36)}-${contadorLineas}`, productoId, cantidadTexto: '' };
}

/**
 * Detalle opcional de la atención (#26): insumos reales con su cantidad en
 * g, ml o und. y minutos reales. El flujo rápido no cambia: sin abrir este
 * detalle, el ticket descuenta el estimado del servicio.
 *
 * Un especialista ve los insumos sin precios: el costo lo calcula la base con
 * los precios de compra del estudio.
 */
export default function DetalleInsumosAtencion({
  abierto,
  onAbrir,
  onQuitar,
  insumos,
  cargandoInsumos = false,
  lineas,
  onLineasChange,
  duracionTexto,
  onDuracionChange,
  duracionEstimadaMin,
  consumo,
  mostrarCostos,
  costoEstimadoCop,
  puedeEditarInsumos,
}: {
  abierto: boolean;
  onAbrir: () => void;
  /** Vuelve al flujo rápido: borra filas y minutos. */
  onQuitar: () => void;
  insumos: readonly InsumoMedible[];
  cargandoInsumos?: boolean;
  lineas: readonly LineaConsumoBorrador[];
  onLineasChange: (lineas: LineaConsumoBorrador[]) => void;
  duracionTexto: string;
  onDuracionChange: (texto: string) => void;
  duracionEstimadaMin?: number | null;
  consumo: ConsumoMedido;
  mostrarCostos: boolean;
  costoEstimadoCop?: number;
  /** owner/manager: enlace para crear insumos si no hay ninguno. */
  puedeEditarInsumos?: boolean;
}) {
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={onAbrir}
        className={CLASE_BOTON_FANTASMA}
      >
        <Plus size={16} aria-hidden="true" />
        <span>Detallar insumos / tiempo</span>
      </button>
    );
  }

  const porId = new Map(insumos.map((insumo) => [insumo.id, insumo]));

  const actualizarLinea = (clave: string, cambio: Partial<LineaConsumoBorrador>) => {
    onLineasChange(lineas.map((linea) => (linea.clave === clave ? { ...linea, ...cambio } : linea)));
  };

  return (
    <div
      id={ID_DETALLE_MEDICION_ATENCION}
      className="rounded-tarjeta border border-borde bg-bento p-3 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-etiqueta text-tinta">Detalle real de la atención</span>
        <button type="button" onClick={onQuitar} className={CLASE_BOTON_FANTASMA}>
          Quitar detalle
        </button>
      </div>

      {cargandoInsumos ? (
        <p className="m-0 text-secundario text-tinta-2" role="status">Cargando insumos…</p>
      ) : insumos.length === 0 ? (
        <p className="m-0 text-secundario text-tinta-2">
          Aún no hay insumos activos para elegir.
          {puedeEditarInsumos && (
            <>
              {' '}
              <Link
                href="/configuracion/precios"
                className="font-semibold text-tinta underline underline-offset-[3px]"
              >
                Agrégalos en Insumos y costos
              </Link>
              .
            </>
          )}
        </p>
      ) : (
        <div className="space-y-2">
          {lineas.map((linea) => {
            const insumo = porId.get(linea.productoId);
            const unidad = insumo ? etiquetaUnidadInsumo(insumo.unidad) : '';
            const cantidad = normalizarCantidadConsumo(linea.cantidadTexto);
            const cantidadInvalida = linea.cantidadTexto.trim() !== '' && cantidad === null;
            const costoUnitario = insumo ? costoUnitarioSnapshot(insumo) : null;
            const costoLinea =
              cantidad !== null && costoUnitario !== null
                ? costoLineaConsumo(cantidad, costoUnitario)
                : null;
            return (
              <div key={linea.clave} className="flex flex-wrap items-center gap-2">
                <select
                  value={linea.productoId}
                  onChange={(e) => actualizarLinea(linea.clave, { productoId: e.target.value })}
                  aria-label="Insumo usado"
                  className={`${CLASE_CAMPO} min-w-0 basis-full sm:flex-1`}
                >
                  <option value="">Elige un insumo…</option>
                  {insumos.map((opcion) => (
                    <option key={opcion.id} value={opcion.id}>
                      {opcion.nombre}
                      {opcion.marca ? ` · ${opcion.marca}` : ''} ({etiquetaUnidadInsumo(opcion.unidad)})
                    </option>
                  ))}
                </select>
                <div className="relative shrink-0 w-28">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={linea.cantidadTexto}
                    onChange={(e) => actualizarLinea(linea.clave, { cantidadTexto: e.target.value })}
                    placeholder="0"
                    aria-label={`Cantidad${unidad ? ` en ${unidad}` : ''}`}
                    aria-invalid={cantidadInvalida}
                    className={`${cantidadInvalida ? CLASE_CAMPO_INVALIDO : CLASE_CAMPO} pr-11 font-mono tabular-nums`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-secundario text-tinta-2 pointer-events-none">
                    {unidad}
                  </span>
                </div>
                {mostrarCostos && (
                  <span className="flex-1 sm:flex-none sm:w-24 text-right text-secundario font-semibold text-tinta tabular-nums">
                    {costoLinea !== null ? formatearPrecioCop(costoLinea) : '—'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onLineasChange(lineas.filter((l) => l.clave !== linea.clave))}
                  aria-label="Quitar insumo"
                  className="w-11 h-11 shrink-0 rounded-control text-tinta-2 hover:text-tinta hover:bg-neutro bg-transparent border-0 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => onLineasChange([...lineas, nuevaLineaConsumo()])}
            disabled={lineas.length >= MAX_INSUMOS_MEDIDOS}
            aria-disabled={lineas.length >= MAX_INSUMOS_MEDIDOS}
            className={CLASE_BOTON_SECUNDARIO_COMPACTO}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Agregar insumo</span>
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-borde">
        <label
          htmlFor={`${ID_DETALLE_MEDICION_ATENCION}-minutos`}
          className="inline-flex items-center gap-1.5 text-secundario text-tinta"
        >
          <Clock size={16} aria-hidden="true" />
          Tiempo real
        </label>
        <span className="relative block shrink-0 w-28">
          <input
            id={`${ID_DETALLE_MEDICION_ATENCION}-minutos`}
            type="text"
            inputMode="numeric"
            value={duracionTexto}
            onChange={(e) => onDuracionChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder={duracionEstimadaMin ? String(duracionEstimadaMin) : '0'}
            aria-describedby={duracionEstimadaMin ? `${ID_DETALLE_MEDICION_ATENCION}-estimado` : undefined}
            className={`${CLASE_CAMPO} pr-12 tabular-nums`}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-secundario text-tinta-2 pointer-events-none">
            min
          </span>
        </span>
        {duracionEstimadaMin ? (
          <span
            id={`${ID_DETALLE_MEDICION_ATENCION}-estimado`}
            className="text-secundario text-tinta-2 tabular-nums"
          >
            Estimado {duracionEstimadaMin} min
          </span>
        ) : null}
      </div>

      {consumo.lineasInvalidas > 0 && (
        <p className="m-0 flex items-start gap-1.5 text-secundario text-aviso">
          <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
          <span>
          {consumo.lineasInvalidas === 1
            ? '1 fila sin insumo o con cantidad inválida no se guarda.'
            : `${consumo.lineasInvalidas} filas sin insumo o con cantidad inválida no se guardan.`}{' '}
          Usa hasta 2 decimales.
          </span>
        </p>
      )}

      {mostrarCostos ? (
        consumo.items.length > 0 && consumo.costoTotalCop !== null ? (
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-borde text-secundario">
            <span className="text-tinta-2">
              Costo medido de insumos
              {typeof costoEstimadoCop === 'number' && (
                <span className="text-tinta-2">
                  {' '}
                  · estimado {formatearPrecioCop(costoEstimadoCop)}
                </span>
              )}
            </span>
            <span className="font-semibold text-tinta tabular-nums">
              -{formatearPrecioCop(consumo.costoTotalCop)}
            </span>
          </div>
        ) : (
          <p className="m-0 text-leyenda text-tinta-2">
            Con insumos detallados, su costo reemplaza al estimado y recalcula comisión y utilidad.
          </p>
        )
      ) : (
        <p className="m-0 text-leyenda text-tinta-2">
          Veli calcula el costo con los precios de compra del estudio.
        </p>
      )}
    </div>
  );
}
