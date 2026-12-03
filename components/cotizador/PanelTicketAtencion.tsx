'use client';

import React from 'react';
import {
  Copy,
  FlaskConical,
  Package,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BOTON_FANTASMA,
  CLASE_CAMPO,
  CLASE_ETIQUETA_CAMPO,
  claseSegmento,
} from '@/components/aire/clases';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';

export type PestanaTicketAtencion = 'resumen' | 'formula';

const PASOS_AJUSTE_COMERCIAL = [-15, -10, -5, 0, 5, 10, 15] as const;

/** Formatea una deducción con signo menos real U+2212 (`DESIGN.md` §3.3). */
export function formatearDeduccionCop(monto: number): string {
  const entero = Math.round(Math.abs(monto));
  if (entero === 0) return formatearPrecioCop(0);
  return `\u2212${formatearPrecioCop(entero)}`;
}

export interface PanelTicketAtencionProps {
  pestana: PestanaTicketAtencion;
  onPestanaChange: (pestana: PestanaTicketAtencion) => void;
  usaDosificacionQuimica: boolean;
  tieneVariablesCapilaresActivas: boolean;
  esSpecialist: boolean;

  nombreServicio: string;
  resumenSubtitulo: string;
  precioBaseActual: number;
  precioCalculadoRef: number;
  precioCotizadoFinal: number;
  recargosDiagnosticoCop: number;

  // Ajuste comercial (%)
  mostrarAjusteComercial: boolean;
  onToggleAjusteComercial: () => void;
  ajustePorcentaje: number;
  onAjustePorcentajeChange: (pct: number) => void;
  modoPrecioManual: boolean;
  onToggleModoPrecioManual: () => void;
  precioManualTexto: string;
  onPrecioManualChange: (texto: string) => void;
  motivoManual: string;
  onMotivoManualChange: (texto: string) => void;

  // Fórmula química
  gramosTinteEnteros: number;
  unidadFormula: 'g' | 'ml';
  mlOxidante: number | null;
  lineasFormula: readonly string[];
  deltaGramosSilla: number;
  onRestarCincoGramos: () => void;
  onSumarCincoGramos: () => void;
  onRestablecerGramos: () => void;
  onCopiarFormula: () => void;
  resumenSubtotalesQuimica?: string | null;

  // Rentabilidad interna
  nombreEspecialista: string;
  etiquetaPctEspecialista: string;
  comisionCop: number;
  costoInsumosEfectivo: number;
  usaCostoMedido: boolean;
  margenSalonCop: number;
  margenPctEntero: number;
  esRentabilidadOptima: boolean;
  tarifaSugeridaTicket: number;

  // Slots compuestos desde `app/page.tsx`
  etiquetaInsumosSinQuimica: string;
  detalleMedicion: React.ReactNode;
  accionesPie: React.ReactNode;
}

export default function PanelTicketAtencion({
  pestana,
  onPestanaChange,
  usaDosificacionQuimica,
  tieneVariablesCapilaresActivas,
  esSpecialist,
  nombreServicio,
  resumenSubtitulo,
  precioBaseActual,
  precioCalculadoRef,
  precioCotizadoFinal,
  recargosDiagnosticoCop,
  mostrarAjusteComercial,
  onToggleAjusteComercial,
  ajustePorcentaje,
  onAjustePorcentajeChange,
  modoPrecioManual,
  onToggleModoPrecioManual,
  precioManualTexto,
  onPrecioManualChange,
  motivoManual,
  onMotivoManualChange,
  gramosTinteEnteros,
  unidadFormula,
  mlOxidante,
  lineasFormula,
  deltaGramosSilla,
  onRestarCincoGramos,
  onSumarCincoGramos,
  onRestablecerGramos,
  onCopiarFormula,
  resumenSubtotalesQuimica,
  nombreEspecialista,
  etiquetaPctEspecialista,
  comisionCop,
  costoInsumosEfectivo,
  usaCostoMedido,
  margenSalonCop,
  margenPctEntero,
  esRentabilidadOptima,
  tarifaSugeridaTicket,
  etiquetaInsumosSinQuimica,
  detalleMedicion,
  accionesPie,
}: PanelTicketAtencionProps) {
  const pestanaEfectiva: PestanaTicketAtencion = usaDosificacionQuimica ? pestana : 'resumen';
  const ajusteActivo = mostrarAjusteComercial || ajustePorcentaje !== 0 || modoPrecioManual;

  return (
    <section
      aria-label="Resumen de la atención"
      className="bg-lienzo border border-borde rounded-bento p-4 lg:p-5 flex flex-col gap-4"
    >
      {usaDosificacionQuimica && (
        <div
          role="tablist"
          aria-label="Vista del panel de atención"
          className="bg-neutro p-1 rounded-control grid grid-cols-2 gap-1"
        >
          <button
            type="button"
            role="tab"
            id="tab-atencion-resumen"
            aria-selected={pestanaEfectiva === 'resumen'}
            aria-controls="panel-atencion-resumen"
            onClick={() => onPestanaChange('resumen')}
            className={claseSegmento(pestanaEfectiva === 'resumen')}
          >
            Resumen
          </button>
          <button
            type="button"
            role="tab"
            id="tab-atencion-formula"
            aria-selected={pestanaEfectiva === 'formula'}
            aria-controls="panel-atencion-formula"
            onClick={() => onPestanaChange('formula')}
            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${claseSegmento(
              pestanaEfectiva === 'formula'
            )}`}
          >
            <FlaskConical size={16} aria-hidden="true" className="shrink-0" />
            <span className="tabular-nums">
              Fórmula · {gramosTinteEnteros} {unidadFormula}
            </span>
          </button>
        </div>
      )}

      {pestanaEfectiva === 'resumen' ? (
        <div
          id="panel-atencion-resumen"
          role={usaDosificacionQuimica ? 'tabpanel' : undefined}
          aria-labelledby={usaDosificacionQuimica ? 'tab-atencion-resumen' : undefined}
          className="flex flex-col gap-3.5"
        >
          {/* 1. Total al cliente (protagonista único) */}
          <div>
            <span className="block text-etiqueta text-tinta-2">Total al cliente</span>
            <div className="mt-0.5 text-titulo-pagina tabular-nums text-tinta">
              {formatearPrecioCop(precioCotizadoFinal)}
            </div>
            <p className="m-0 mt-0.5 text-secundario text-tinta-2 truncate">
              {nombreServicio} · {resumenSubtitulo}
            </p>
          </div>

          {/* 2. Desglose compacto */}
          <div className="pt-3 border-t border-borde space-y-2 text-secundario">
            <div className="flex items-center justify-between gap-2 text-tinta-2">
              <span>Tarifa base</span>
              <span className="font-semibold text-tinta tabular-nums">
                {formatearPrecioCop(precioBaseActual)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-tinta-2">
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                <span>
                  {tieneVariablesCapilaresActivas ? 'Ajuste por variables' : 'Ajuste comercial'}
                </span>
                <button
                  type="button"
                  onClick={onToggleAjusteComercial}
                  aria-expanded={mostrarAjusteComercial}
                  aria-label="Ajuste comercial opcional"
                  title="Ajuste comercial opcional"
                  className={`min-h-[44px] min-w-[44px] -my-2 px-2 rounded-control border border-borde-control inline-flex items-center justify-center gap-1 text-etiqueta cursor-pointer transition-colors duration-150 ${
                    ajusteActivo
                      ? 'bg-neutro text-tinta font-semibold'
                      : 'bg-lienzo text-tinta font-medium hover:bg-bento'
                  }`}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span aria-hidden="true">%</span>
                </button>
              </span>
              <span className="font-semibold text-tinta tabular-nums shrink-0">
                {recargosDiagnosticoCop >= 0
                  ? `+${formatearPrecioCop(recargosDiagnosticoCop)}`
                  : `\u2212${formatearPrecioCop(Math.abs(recargosDiagnosticoCop))}`}
              </span>
            </div>

            {mostrarAjusteComercial && (
              <div className="p-3 rounded-tarjeta bg-bento border border-borde space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-etiqueta text-tinta">Ajuste comercial</span>
                  <button
                    type="button"
                    onClick={onToggleModoPrecioManual}
                    className={CLASE_BOTON_FANTASMA}
                  >
                    {modoPrecioManual ? 'Usar porcentaje' : 'Valor manual'}
                  </button>
                </div>

                {!modoPrecioManual ? (
                  <div
                    role="group"
                    aria-label="Porcentaje de ajuste comercial"
                    className="grid grid-cols-4 sm:grid-cols-7 gap-1 p-1 rounded-control bg-neutro"
                  >
                    {PASOS_AJUSTE_COMERCIAL.map((pct) => {
                      const activo = ajustePorcentaje === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          aria-pressed={activo}
                          onClick={() => onAjustePorcentajeChange(pct)}
                          className={`min-h-[44px] h-10 px-1 rounded-control border text-leyenda tabular-nums cursor-pointer transition-colors duration-150 ${
                            activo
                              ? 'bg-lienzo border-borde-control text-tinta font-semibold'
                              : 'bg-transparent border-transparent text-tinta-2 font-medium hover:text-tinta'
                          }`}
                        >
                          {pct > 0 ? `+${pct}%` : `${pct}%`}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label htmlFor="atencion-precio-manual" className={CLASE_ETIQUETA_CAMPO}>
                        Valor manual (COP)
                      </label>
                      <input
                        id="atencion-precio-manual"
                        type="text"
                        inputMode="numeric"
                        value={precioManualTexto}
                        onChange={(e) => onPrecioManualChange(e.target.value.replace(/[^\d]/g, ''))}
                        placeholder={String(precioCalculadoRef)}
                        className={`${CLASE_CAMPO} min-w-0 tabular-nums`}
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="atencion-motivo-ajuste" className={CLASE_ETIQUETA_CAMPO}>
                        Motivo del ajuste
                      </label>
                      <input
                        id="atencion-motivo-ajuste"
                        type="text"
                        value={motivoManual}
                        onChange={(e) => onMotivoManualChange(e.target.value)}
                        placeholder="Ej. cliente frecuente"
                        className={`${CLASE_CAMPO} min-w-0`}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Acceso rápido a fórmula (si aplica química) o insumos de servicio */}
          {usaDosificacionQuimica ? (
            <button
              type="button"
              onClick={() => onPestanaChange('formula')}
              className="w-full min-h-[44px] bg-bento hover:bg-neutro border border-borde rounded-control px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors duration-150"
            >
              <span className="font-mono text-leyenda text-tinta tabular-nums truncate">
                Mezcla {gramosTinteEnteros} {unidadFormula}
                {mlOxidante !== null ? ` · Oxidante ${mlOxidante} ml` : ''}
              </span>
              <span className="text-etiqueta font-semibold text-tinta whitespace-nowrap shrink-0">
                Ver fórmula →
              </span>
            </button>
          ) : (
            <div className="bg-bento border border-borde rounded-tarjeta px-3 py-2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-etiqueta text-tinta">
                  <Package size={15} aria-hidden="true" className="shrink-0 text-tinta-2" />
                  <span>{etiquetaInsumosSinQuimica}</span>
                </span>
                {!esSpecialist && costoInsumosEfectivo > 0 && (
                  <span className="text-etiqueta font-semibold text-tinta tabular-nums">
                    {formatearDeduccionCop(costoInsumosEfectivo)}
                  </span>
                )}
              </div>
              <div>{detalleMedicion}</div>
            </div>
          )}

          {/* 4. Rentabilidad interna (jerarquía secundaria, oculta a specialist) */}
          {!esSpecialist && (
            <div className="bg-bento border border-borde rounded-tarjeta p-3 flex flex-col gap-1.5 text-secundario">
              <div className="flex items-center justify-between gap-2">
                <span className="text-tinta-2 min-w-0 truncate">
                  Comisión especialista · {nombreEspecialista} ({etiquetaPctEspecialista})
                </span>
                <span className="font-semibold text-tinta tabular-nums shrink-0">
                  {formatearDeduccionCop(comisionCop)}
                </span>
              </div>

              {(usaDosificacionQuimica || costoInsumosEfectivo > 0) && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-tinta-2">
                    {usaCostoMedido
                      ? 'Insumos medidos'
                      : usaDosificacionQuimica
                        ? 'Costo químico'
                        : 'Costo de insumos'}
                  </span>
                  <span className="font-semibold text-tinta tabular-nums shrink-0">
                    {formatearDeduccionCop(costoInsumosEfectivo)}
                  </span>
                </div>
              )}

              <div className="pt-2 mt-0.5 border-t border-borde flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-leyenda text-tinta-2">Utilidad neta del estudio</span>
                  <div className="text-subtitulo font-bold tabular-nums text-tinta">
                    {margenSalonCop < 0
                      ? `\u2212${formatearPrecioCop(Math.abs(margenSalonCop))}`
                      : formatearPrecioCop(margenSalonCop)}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <ChipAire
                    tono={esRentabilidadOptima ? 'exito' : 'aviso'}
                    icono={esRentabilidadOptima ? TrendingUp : TriangleAlert}
                    className="tabular-nums"
                  >
                    Margen {margenPctEntero}%
                  </ChipAire>
                  {!esRentabilidadOptima && (
                    <span className="block text-leyenda text-aviso mt-1 tabular-nums">
                      Sugerida (35%): {formatearPrecioCop(tarifaSugeridaTicket)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          id="panel-atencion-formula"
          role="tabpanel"
          aria-labelledby="tab-atencion-formula"
          className="flex flex-col gap-3.5"
        >
          {/* 1. Encabezado limpio: steppers -5 g / +5 g + botón Copiar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onRestarCincoGramos}
                aria-label="Restar 5 gramos"
                className="min-h-[44px] h-10 px-3 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta font-mono text-secundario font-semibold tabular-nums cursor-pointer transition-colors duration-150"
              >
                -5 {unidadFormula}
              </button>
              <button
                type="button"
                onClick={onSumarCincoGramos}
                aria-label="Sumar 5 gramos"
                className="min-h-[44px] h-10 px-3 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta font-mono text-secundario font-semibold tabular-nums cursor-pointer transition-colors duration-150"
              >
                +5 {unidadFormula}
              </button>
              {deltaGramosSilla !== 0 && (
                <button
                  type="button"
                  onClick={onRestablecerGramos}
                  title="Restablecer gramos teóricos"
                  aria-label="Restablecer gramos teóricos"
                  className={CLASE_BOTON_FANTASMA}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    {deltaGramosSilla > 0
                      ? `+${deltaGramosSilla} ${unidadFormula}`
                      : `${deltaGramosSilla} ${unidadFormula}`}
                  </span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onCopiarFormula}
              aria-label="Copiar fórmula estimada"
              className="min-h-[44px] h-10 px-3 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta text-secundario font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150"
            >
              <Copy size={15} aria-hidden="true" />
              <span>Copiar</span>
            </button>
          </div>

          {/* 2. Caja de fórmula en mono */}
          <div className="bg-bento border border-borde rounded-tarjeta p-3.5 font-mono text-codigo text-tinta">
            <ul aria-label="Fórmula estimada" className="m-0 p-0 list-none space-y-1 tabular-nums">
              {lineasFormula.map((linea, i) => (
                <li key={`${i}-${linea}`}>{linea}</li>
              ))}
            </ul>
          </div>

          {/* 3. Desglose de costo químico + DetalleInsumosAtencion */}
          <div className="space-y-2.5">
            {!esSpecialist && resumenSubtotalesQuimica && (
              <p className="m-0 text-leyenda text-tinta-2 tabular-nums">
                {resumenSubtotalesQuimica}
              </p>
            )}

            {!esSpecialist && (
              <div className="pt-2.5 border-t border-borde flex items-center justify-between gap-2 text-secundario">
                <span className="font-semibold text-tinta">
                  {usaCostoMedido ? 'Insumos medidos descontados' : 'Costo químico descontado'}
                </span>
                <span className="font-semibold text-tinta tabular-nums">
                  {formatearDeduccionCop(costoInsumosEfectivo)}
                </span>
              </div>
            )}

            {detalleMedicion}
          </div>
        </div>
      )}

      {/* Acciones fijas al pie del panel derecho (visibles en ambas pestañas) */}
      <div className="pt-3 border-t border-borde flex flex-col gap-2">
        {accionesPie}
      </div>
    </section>
  );
}
