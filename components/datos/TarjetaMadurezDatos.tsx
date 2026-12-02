'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, ChevronUp, Ruler } from 'lucide-react';
import type { VerticalSalon } from '@/lib/flags/verticales';
import { GUIA_MEDICION_POR_VERTICAL } from '@/lib/datos/culturaDatos';
import type { ResultadoMadurezDatosNegocio } from '@/lib/datos/madurezDatos';

interface TarjetaMadurezDatosProps {
  resultado: ResultadoMadurezDatosNegocio;
  vertical: VerticalSalon;
}

export default function TarjetaMadurezDatos({
  resultado,
  vertical,
}: TarjetaMadurezDatosProps) {
  const [mostrarGuia, setMostrarGuia] = useState(false);
  const guia = GUIA_MEDICION_POR_VERTICAL[vertical] ?? GUIA_MEDICION_POR_VERTICAL.hair_studio;

  const badgeClass =
    resultado.nivel === 'avanzado' || resultado.nivel === 'calibrado'
      ? 'bg-exito-50 text-exito'
      : 'bg-neutro text-tinta';

  return (
    <section
      aria-label="Avance de configuración de tu estudio"
      className="rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 space-y-5 text-tinta"
    >
      {/* Cabecera */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-borde">
        <div className="space-y-1">
          <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
            Avance de configuración de tu estudio
          </h2>
          <p className="m-0 font-sans text-leyenda text-tinta-2">
            Indicador orientativo de tarifas, costos de insumos y seguimiento de clientes (solo visible para administración).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className={`px-3 py-1 rounded-full text-leyenda font-semibold ${badgeClass}`}>
            {resultado.etiquetaNivel}
          </span>
          <div className="px-3 py-1 rounded-full bg-info-50 text-info font-sans text-secundario font-bold tabular-nums">
            {resultado.puntajeGlobal}%
          </div>
        </div>
      </div>

      {/* 5 dimensiones en medidores lineales (`bg-serie-1` sobre `bg-info-50` · DESIGN.md §2.4) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {resultado.dimensiones.map((dim) => (
          <div
            key={dim.clave}
            className="p-3.5 rounded-tarjeta bg-bento border border-borde space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-etiqueta text-tinta">
                {dim.etiqueta}
              </span>
              <span className="font-sans text-etiqueta text-tinta tabular-nums">
                {dim.puntaje}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-info-50 overflow-hidden">
              <div
                className="h-full rounded-full bg-serie-1 transition-all"
                style={{ width: `${Math.max(4, dim.puntaje)}%` }}
              />
            </div>
            <p className="m-0 font-sans text-leyenda text-tinta-2">{dim.resumenEstado}</p>
          </div>
        ))}
      </div>

      {/* Única recomendación prioritaria de mayor impacto */}
      <div className="p-4 rounded-tarjeta bg-bento border border-borde flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="text-leyenda font-semibold text-tinta-2 block">
            Siguiente paso de mayor impacto
          </span>
          <p className="m-0 font-sans text-titulo-tarjeta text-tinta">
            {resultado.recomendacionPrioritaria.titulo}
          </p>
          <p className="m-0 font-sans text-secundario text-tinta-2 leading-relaxed">
            {resultado.recomendacionPrioritaria.descripcion}
          </p>
        </div>

        <Link
          href={resultado.recomendacionPrioritaria.accionHref}
          className="min-h-[44px] h-11 px-4 rounded-control bg-lienzo hover:bg-neutro border border-borde-control text-tinta font-sans text-secundario font-semibold inline-flex items-center justify-center gap-1.5 no-underline shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta"
        >
          <span>{resultado.recomendacionPrioritaria.accionLabel}</span>
          <ArrowUpRight size={15} />
        </Link>
      </div>

      {/* Enlace desplegable a la guía práctica de medición de su vertical */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setMostrarGuia((v) => !v)}
          className="min-h-[44px] inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-secundario font-semibold text-tinta-2 hover:text-tinta cursor-pointer"
        >
          <Ruler size={15} />
          <span>Guía práctica de medición · {guia.nombreVertical}</span>
          {mostrarGuia ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>

        {mostrarGuia && (
          <div className="mt-3 p-4 rounded-tarjeta bg-bento border border-borde space-y-2.5 text-secundario">
            <p className="m-0 font-semibold text-tinta">{guia.titulo}</p>
            <ul className="m-0 pl-4 space-y-1 text-tinta-2">
              {guia.queMedir.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <p className="m-0 text-tinta-2">
              <strong className="text-tinta">Herramientas sencillas (opcionales):</strong>{' '}
              {guia.herramientasSimples.join(' · ')}.
            </p>
            <p className="m-0 text-leyenda text-tinta-2 border-t border-borde pt-2">
              {guia.notaTecnicaRigor}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
