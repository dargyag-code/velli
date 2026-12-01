'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Ruler, X } from 'lucide-react';
import type { VerticalSalon } from '@/lib/flags/verticales';
import {
  CLAVE_GUIA_MEDICION_ATENCION_CERRADA,
  GUIA_MEDICION_POR_VERTICAL,
} from '@/lib/datos/culturaDatos';

/**
 * Guía de medición compacta de Atención (#26): una barra de una línea que se
 * despliega con los consejos de la especialidad y abre el detalle de insumos
 * y tiempo real del ticket. Cerrada, queda como chip y se recuerda en el
 * navegador.
 */
export default function BarraGuiaMedicion({
  vertical,
  onRegistrarMedicion,
}: {
  vertical: VerticalSalon;
  onRegistrarMedicion: () => void;
}) {
  // `null` mientras se lee el navegador: evita pintar la barra y quitarla.
  const [cerrada, setCerrada] = useState<boolean | null>(null);
  const [expandida, setExpandida] = useState(false);

  useEffect(() => {
    try {
      setCerrada(window.localStorage.getItem(CLAVE_GUIA_MEDICION_ATENCION_CERRADA) === '1');
    } catch {
      setCerrada(false);
    }
  }, []);

  const guardarCerrada = (valor: boolean) => {
    setCerrada(valor);
    setExpandida(false);
    try {
      if (valor) window.localStorage.setItem(CLAVE_GUIA_MEDICION_ATENCION_CERRADA, '1');
      else window.localStorage.removeItem(CLAVE_GUIA_MEDICION_ATENCION_CERRADA);
    } catch {
      // Sin almacenamiento: el estado vale solo para esta visita.
    }
  };

  if (cerrada === null) return null;

  if (cerrada) {
    return (
      <button
        type="button"
        onClick={() => guardarCerrada(false)}
        className="min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E4E4E7] hover:bg-[#F4F4F5] font-sans text-[11px] font-semibold text-[#52525B] cursor-pointer transition-colors"
      >
        <Ruler size={12} />
        <span>Guía de medición</span>
      </button>
    );
  }

  const guia = GUIA_MEDICION_POR_VERTICAL[vertical] ?? GUIA_MEDICION_POR_VERTICAL.hair_studio;

  return (
    <section className="bg-white rounded-xl border border-[#E4E4E7] px-3 py-2 text-[#111111]">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExpandida((v) => !v)}
          aria-expanded={expandida}
          className="flex-1 min-w-0 min-h-[32px] flex items-center gap-2 text-left bg-transparent border-0 p-0 cursor-pointer"
        >
          <Ruler size={14} className="shrink-0 text-[#111111]" />
          <span className="min-w-0 truncate font-sans text-xs font-semibold text-[#111111]">
            Precisión con datos · {guia.titulo}
          </span>
          {expandida ? (
            <ChevronUp size={14} className="shrink-0 text-[#52525B]" />
          ) : (
            <ChevronDown size={14} className="shrink-0 text-[#52525B]" />
          )}
        </button>
        <button
          type="button"
          onClick={onRegistrarMedicion}
          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] border border-[#E4E4E7] font-sans text-[11px] font-bold text-[#111111] cursor-pointer transition-colors"
        >
          Registrar medición en esta atención
        </button>
        <button
          type="button"
          onClick={() => guardarCerrada(true)}
          aria-label="Cerrar la guía de medición"
          className="w-8 h-8 rounded-lg text-[#71717A] hover:text-[#111111] hover:bg-[#F4F4F5] bg-transparent border-0 flex items-center justify-center cursor-pointer shrink-0"
        >
          <X size={14} />
        </button>
      </div>

      {expandida && (
        <div className="mt-2 pt-2.5 border-t border-[#E4E4E7] grid grid-cols-1 md:grid-cols-2 gap-3 font-sans text-xs">
          <div className="space-y-1">
            <strong className="block text-[#111111]">Qué conviene medir:</strong>
            <ul className="m-0 pl-4 space-y-0.5 text-[#52525B]">
              {guia.queMedir.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-1.5 text-[#52525B]">
            <p className="m-0">
              <strong className="text-[#111111]">Con qué:</strong>{' '}
              {guia.herramientasSimples.join(' · ')}.
            </p>
            <p className="m-0">
              <strong className="text-[#111111]">Para qué:</strong> {guia.beneficioNegocio}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
