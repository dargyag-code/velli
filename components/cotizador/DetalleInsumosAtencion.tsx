'use client';

import React from 'react';
import Link from 'next/link';
import { Clock, Plus, X } from 'lucide-react';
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
        className="min-h-[32px] inline-flex items-center gap-1 px-0 py-1 bg-transparent border-0 font-sans text-[11px] font-bold text-[#52525B] hover:text-[#111111] cursor-pointer"
      >
        <Plus size={12} />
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
      className="mt-1 rounded-xl border border-[#E4E4E7] bg-white p-3 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans text-[11px] font-bold uppercase tracking-[0.06em] text-[#111111]">
          Detalle real de la atención
        </span>
        <button
          type="button"
          onClick={onQuitar}
          className="min-h-[28px] px-1 bg-transparent border-0 font-sans text-[11px] font-bold text-[#52525B] hover:text-[#111111] cursor-pointer"
        >
          Quitar detalle
        </button>
      </div>

      {cargandoInsumos ? (
        <p className="m-0 font-sans text-xs text-[#71717A]">Cargando insumos…</p>
      ) : insumos.length === 0 ? (
        <p className="m-0 font-sans text-xs text-[#52525B] leading-relaxed">
          Aún no hay insumos activos para elegir.
          {puedeEditarInsumos && (
            <>
              {' '}
              <Link
                href="/configuracion/precios"
                className="font-bold text-[#111111] hover:underline no-underline"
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
              <div key={linea.clave} className="flex items-center gap-1.5">
                <select
                  value={linea.productoId}
                  onChange={(e) => actualizarLinea(linea.clave, { productoId: e.target.value })}
                  aria-label="Insumo usado"
                  className="min-w-0 flex-1 min-h-[36px] px-2 py-1.5 rounded-lg border border-[#E4E4E7] bg-white font-sans text-xs text-[#111111]"
                >
                  <option value="">Elige un insumo…</option>
                  {insumos.map((opcion) => (
                    <option key={opcion.id} value={opcion.id}>
                      {opcion.nombre}
                      {opcion.marca ? ` · ${opcion.marca}` : ''} ({etiquetaUnidadInsumo(opcion.unidad)})
                    </option>
                  ))}
                </select>
                <div className="relative shrink-0">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={linea.cantidadTexto}
                    onChange={(e) => actualizarLinea(linea.clave, { cantidadTexto: e.target.value })}
                    placeholder="0"
                    aria-label={`Cantidad${unidad ? ` en ${unidad}` : ''}`}
                    aria-invalid={cantidadInvalida}
                    className={`w-24 min-h-[36px] pl-2 pr-9 py-1.5 rounded-lg border bg-white font-mono text-xs text-[#111111] tabular-nums ${
                      cantidadInvalida ? 'border-[#DC2626]' : 'border-[#E4E4E7]'
                    }`}
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[#71717A]">
                    {unidad}
                  </span>
                </div>
                {mostrarCostos && (
                  <span className="w-20 shrink-0 text-right font-mono text-[11px] font-semibold text-[#111111] tabular-nums">
                    {costoLinea !== null ? formatearPrecioCop(costoLinea) : '—'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onLineasChange(lineas.filter((l) => l.clave !== linea.clave))}
                  aria-label="Quitar insumo"
                  className="w-8 h-8 shrink-0 rounded-lg text-[#71717A] hover:text-[#111111] hover:bg-[#F4F4F5] bg-transparent border-0 flex items-center justify-center cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => onLineasChange([...lineas, nuevaLineaConsumo()])}
            disabled={lineas.length >= MAX_INSUMOS_MEDIDOS}
            className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] border border-[#E4E4E7] font-sans text-[11px] font-bold text-[#111111] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={12} />
            <span>Agregar insumo</span>
          </button>
        </div>
      )}

      <label className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E4E4E7]">
        <span className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-[#111111]">
          <Clock size={13} />
          Tiempo real
        </span>
        <span className="relative">
          <input
            type="text"
            inputMode="numeric"
            value={duracionTexto}
            onChange={(e) => onDuracionChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder={duracionEstimadaMin ? String(duracionEstimadaMin) : '0'}
            aria-label="Minutos reales de la atención"
            className="w-24 min-h-[36px] pl-2 pr-10 py-1.5 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs text-[#111111] tabular-nums"
          />
          <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[#71717A]">
            min
          </span>
        </span>
        {duracionEstimadaMin ? (
          <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
            Estimado {duracionEstimadaMin} min
          </span>
        ) : null}
      </label>

      {consumo.lineasInvalidas > 0 && (
        <p className="m-0 font-sans text-[11px] text-[#B45309]">
          {consumo.lineasInvalidas === 1
            ? '1 fila sin insumo o con cantidad inválida no se guarda.'
            : `${consumo.lineasInvalidas} filas sin insumo o con cantidad inválida no se guardan.`}{' '}
          Usa hasta 2 decimales.
        </p>
      )}

      {mostrarCostos ? (
        consumo.items.length > 0 && consumo.costoTotalCop !== null ? (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E4E7] text-xs">
            <span className="font-sans text-[#52525B]">
              Costo medido de insumos
              {typeof costoEstimadoCop === 'number' && (
                <span className="text-[#71717A]">
                  {' '}
                  · estimado {formatearPrecioCop(costoEstimadoCop)}
                </span>
              )}
            </span>
            <span className="font-mono font-bold text-[#111111] tabular-nums">
              -{formatearPrecioCop(consumo.costoTotalCop)}
            </span>
          </div>
        ) : (
          <p className="m-0 font-sans text-[11px] text-[#71717A]">
            Con insumos detallados, su costo reemplaza al estimado y recalcula comisión y utilidad.
          </p>
        )
      ) : (
        <p className="m-0 font-sans text-[11px] text-[#71717A]">
          Veli calcula el costo con los precios de compra del estudio.
        </p>
      )}
    </div>
  );
}
