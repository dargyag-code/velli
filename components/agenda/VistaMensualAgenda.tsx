'use client';

import React from 'react';
import { CircleCheck } from 'lucide-react';
import {
  ENCABEZADOS_SEMANA_LUNES,
  describirDiaGrilla,
  resumirConteoCitas,
  type GrillaMensual,
} from '@/lib/agenda/vistaMensual';

/**
 * Grilla calendario del mes · Dirección «Aire» (`DESIGN.md` §5.6):
 * 7 columnas con bordes `1px border-borde`, hoy en círculo `bg-tinta text-white`,
 * días fuera del mes en `bg-bento` y conteo en `text-leyenda text-tinta-2 tabular-nums`.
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
      className="bg-lienzo rounded-tarjeta border border-borde overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 border-b border-borde">
        <p className="m-0 font-sans text-secundario text-tinta-2 tabular-nums">
          <span className="font-semibold text-tinta">{grilla.titulo}:</span> {resumenMes}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-leyenda text-tinta-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-neutro border border-borde" />
            Por atender
          </span>
          <span className="inline-flex items-center gap-1 text-exito">
            <CircleCheck size={13} aria-hidden="true" />
            Completadas
          </span>
          <span className="text-tinta-2">Sin canceladas ni no asistidas</span>
        </div>
      </div>

      <div className="grid grid-cols-7 bg-bento border-b border-borde">
        {ENCABEZADOS_SEMANA_LUNES.map((dia) => (
          <span
            key={dia}
            className="py-2.5 text-center font-sans text-etiqueta text-tinta-2"
          >
            {dia}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {dias.map((dia, indice) => {
          const ultimaColumna = indice % 7 === 6;
          const ultimaFila = indice >= totalCeldas - 7;
          const totalCitasDia = dia.porAtender + dia.completadas;
          return (
            <button
              key={dia.fechaYmd}
              type="button"
              onClick={() => onSeleccionarDia(dia.fechaYmd)}
              aria-label={describirDiaGrilla(dia)}
              aria-current={dia.esHoy ? 'date' : undefined}
              className={`min-w-0 min-h-[76px] sm:min-h-[108px] p-1.5 sm:p-2.5 flex flex-col items-start justify-between gap-1.5 text-left font-sans border-borde cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-tinta ${
                ultimaColumna ? '' : 'border-r'
              } ${ultimaFila ? '' : 'border-b'} ${
                dia.enMes ? 'bg-lienzo hover:bg-bento' : 'bg-bento hover:bg-neutro'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-etiqueta tabular-nums ${
                  dia.esHoy
                    ? 'bg-tinta text-white'
                    : dia.enMes
                      ? 'text-tinta'
                      : 'text-tinta-2'
                }`}
              >
                {dia.diaMes}
              </span>

              <div className="w-full flex flex-col items-start gap-1">
                {totalCitasDia > 0 && (
                  <span className="text-leyenda text-tinta-2 tabular-nums leading-tight">
                    {totalCitasDia} {totalCitasDia === 1 ? 'cita' : 'citas'}
                  </span>
                )}

                {dia.porAtender > 0 && (
                  <span className="hidden sm:inline-flex max-w-full items-center px-2 py-0.5 rounded-full bg-neutro text-leyenda font-semibold text-tinta tabular-nums leading-tight truncate">
                    {dia.porAtender} por atender
                  </span>
                )}

                {dia.completadas > 0 && (
                  <span className="hidden sm:inline-flex max-w-full items-center gap-1 text-leyenda font-semibold text-exito tabular-nums leading-tight truncate">
                    <CircleCheck size={12} aria-hidden="true" className="shrink-0" />
                    {dia.completadas} {dia.completadas === 1 ? 'completada' : 'completadas'}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
