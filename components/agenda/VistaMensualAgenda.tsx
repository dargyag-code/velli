'use client';

import React from 'react';
import { Check } from 'lucide-react';
import {
  ENCABEZADOS_SEMANA_LUNES,
  describirDiaGrilla,
  resumirConteoCitas,
  type GrillaMensual,
} from '@/lib/agenda/vistaMensual';

/**
 * Grilla calendario del mes (#07): lunes a domingo, conteo de citas por día y
 * un clic en cualquier día abre la vista diaria de esa fecha.
 */
export default function VistaMensualAgenda({
  grilla,
  onSeleccionarDia,
}: {
  grilla: GrillaMensual;
  onSeleccionarDia: (fechaYmd: string) => void;
}) {
  const dias = grilla.semanas.flat();
  const totalCeldas = dias.length;
  const resumenMes = resumirConteoCitas({
    porAtender: grilla.totalPorAtender,
    completadas: grilla.totalCompletadas,
  });

  return (
    <section
      aria-label={`Calendario de ${grilla.titulo}`}
      className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 border-b border-[#E4E4E7]">
        <p className="m-0 font-sans text-xs text-[#52525B] tabular-nums">
          <span className="font-bold text-[#111111]">{grilla.titulo}:</span> {resumenMes}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-[11px] text-[#52525B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F4F4F5] border border-[#E4E4E7]" />
            Por atender
          </span>
          <span className="inline-flex items-center gap-1 text-[#15803D]">
            <Check size={12} />
            Completadas
          </span>
          <span className="text-[#71717A]">Sin canceladas ni no asistidas</span>
        </div>
      </div>

      <div className="grid grid-cols-7 bg-[#FAFAFA] border-b border-[#E4E4E7]">
        {ENCABEZADOS_SEMANA_LUNES.map((dia) => (
          <span
            key={dia}
            className="py-2 text-center font-sans text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B]"
          >
            {dia}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {dias.map((dia, indice) => {
          const ultimaColumna = indice % 7 === 6;
          const ultimaFila = indice >= totalCeldas - 7;
          return (
            <button
              key={dia.fechaYmd}
              type="button"
              onClick={() => onSeleccionarDia(dia.fechaYmd)}
              aria-label={describirDiaGrilla(dia)}
              aria-current={dia.esHoy ? 'date' : undefined}
              className={`min-w-0 min-h-[68px] sm:min-h-[96px] p-1 sm:p-2 flex flex-col items-start gap-1 text-left font-sans border-[#E4E4E7] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#111111] ${
                ultimaColumna ? '' : 'border-r'
              } ${ultimaFila ? '' : 'border-b'} ${
                dia.enMes ? 'bg-white hover:bg-[#F4F4F5]' : 'bg-[#FAFAFA] hover:bg-[#F4F4F5]'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-lg text-xs font-bold tabular-nums ${
                  dia.esHoy
                    ? 'bg-[#111111] text-white'
                    : dia.enMes
                      ? 'text-[#111111]'
                      : 'text-[#71717A]'
                }`}
              >
                {dia.diaMes}
              </span>

              {dia.porAtender > 0 && (
                <span className="max-w-full inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] sm:text-[11px] font-bold text-[#111111] tabular-nums leading-tight">
                  {dia.porAtender}
                  <span className="hidden sm:inline">&nbsp;por atender</span>
                </span>
              )}

              {dia.completadas > 0 && (
                <span className="max-w-full inline-flex items-center gap-0.5 px-0.5 text-[10px] sm:text-[11px] font-semibold text-[#15803D] tabular-nums leading-tight">
                  <Check size={11} className="shrink-0" />
                  {dia.completadas}
                  <span className="hidden sm:inline">
                    &nbsp;{dia.completadas === 1 ? 'completada' : 'completadas'}
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
