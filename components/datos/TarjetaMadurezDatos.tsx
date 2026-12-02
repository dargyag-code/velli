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
      ? 'bg-menta-suave text-menta'
      : 'bg-surface-subtle text-ink';

  return (
    <section
      aria-label="Avance de configuración de tu estudio"
      className="rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6 space-y-5 text-ink"
    >
      {/* Cabecera */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b-[1.5px] border-border">
        <div className="space-y-1">
          <h2 className="m-0 font-sans text-lg font-bold leading-tight text-ink">
            Avance de configuración de tu estudio
          </h2>
          <p className="m-0 font-sans text-xs text-ink-muted">
            Indicador orientativo de tarifas, costos de insumos y seguimiento de clientes (solo visible para administración).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${badgeClass}`}>
            {resultado.etiquetaNivel}
          </span>
          <div className="px-3 py-1 rounded-full bg-cielo text-cielo-ink font-display text-sm font-extrabold tabular-nums">
            {resultado.puntajeGlobal}%
          </div>
        </div>
      </div>

      {/* 5 dimensiones en barras horizontales (Estudio Pop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {resultado.dimensiones.map((dim) => (
          <div
            key={dim.clave}
            className="p-3.5 rounded-control bg-canvas space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-xs font-bold text-ink">
                {dim.etiqueta}
              </span>
              <span className="font-sans text-xs font-bold text-ink tabular-nums">
                {dim.puntaje}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.max(4, dim.puntaje)}%` }}
              />
            </div>
            <p className="m-0 font-sans text-[11px] text-ink-muted">{dim.resumenEstado}</p>
          </div>
        ))}
      </div>

      {/* Única recomendación prioritaria de mayor impacto */}
      <div className="p-4 rounded-control bg-cielo flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-cielo-ink block">
            Siguiente paso de mayor impacto
          </span>
          <p className="m-0 font-sans text-sm font-bold text-ink">
            {resultado.recomendacionPrioritaria.titulo}
          </p>
          <p className="m-0 font-sans text-xs text-ink-muted leading-relaxed">
            {resultado.recomendacionPrioritaria.descripcion}
          </p>
        </div>

        <Link
          href={resultado.recomendacionPrioritaria.accionHref}
          className="tactil min-h-[42px] px-4 py-2 rounded-full bg-primary border-primary-lip hover:bg-primary-hover text-primary-fg font-sans text-xs font-bold inline-flex items-center justify-center gap-1.5 no-underline shrink-0"
        >
          <span>{resultado.recomendacionPrioritaria.accionLabel}</span>
          <ArrowUpRight size={14} />
        </Link>
      </div>

      {/* Enlace desplegable a la guía práctica de medición de su vertical */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setMostrarGuia((v) => !v)}
          className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
        >
          <Ruler size={14} />
          <span>Guía práctica de medición · {guia.nombreVertical}</span>
          {mostrarGuia ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {mostrarGuia && (
          <div className="mt-3 p-4 rounded-control bg-canvas space-y-2.5 text-xs">
            <p className="m-0 font-bold text-ink">{guia.titulo}</p>
            <ul className="m-0 pl-4 space-y-1 text-ink-muted">
              {guia.queMedir.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <p className="m-0 text-ink-muted">
              <strong className="text-ink">Herramientas sencillas (opcionales):</strong>{' '}
              {guia.herramientasSimples.join(' · ')}.
            </p>
            <p className="m-0 text-[11px] text-ink-muted border-t border-border pt-2">
              {guia.notaTecnicaRigor}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
