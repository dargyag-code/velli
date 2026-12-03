'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Ruler, X } from 'lucide-react';
import { CLASE_BOTON_SECUNDARIO_COMPACTO } from '@/components/aire/clases';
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
        className={CLASE_BOTON_SECUNDARIO_COMPACTO}
      >
        <Ruler size={16} aria-hidden="true" />
        <span>Guía de medición</span>
      </button>
    );
  }

  const guia = GUIA_MEDICION_POR_VERTICAL[vertical] ?? GUIA_MEDICION_POR_VERTICAL.hair_studio;

  return (
    <section className="bg-bento rounded-tarjeta border border-borde px-3 py-1.5 text-tinta">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExpandida((v) => !v)}
          aria-expanded={expandida}
          className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2 text-left bg-transparent border-0 p-0 cursor-pointer"
        >
          <Ruler size={16} aria-hidden="true" className="shrink-0 text-tinta" />
          <span className="min-w-0 truncate text-secundario font-semibold text-tinta">
            Precisión con datos · {guia.titulo}
          </span>
          {expandida ? (
            <ChevronUp size={16} aria-hidden="true" className="shrink-0 text-tinta-2" />
          ) : (
            <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-tinta-2" />
          )}
        </button>
        <button
          type="button"
          onClick={onRegistrarMedicion}
          className={CLASE_BOTON_SECUNDARIO_COMPACTO}
        >
          Registrar medición en esta atención
        </button>
        <button
          type="button"
          onClick={() => guardarCerrada(true)}
          aria-label="Cerrar la guía de medición"
          className="w-11 h-11 rounded-control text-tinta-2 hover:text-tinta hover:bg-neutro bg-transparent border-0 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {expandida && (
        <div className="mt-1.5 mb-1.5 pt-2.5 border-t border-borde grid grid-cols-1 md:grid-cols-2 gap-3 text-secundario">
          <div className="space-y-1">
            <strong className="block text-tinta">Qué conviene medir:</strong>
            <ul className="m-0 pl-4 space-y-0.5 text-tinta-2">
              {guia.queMedir.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-1.5 text-tinta-2">
            <p className="m-0">
              <strong className="text-tinta">Con qué:</strong>{' '}
              {guia.herramientasSimples.join(' · ')}.
            </p>
            <p className="m-0">
              <strong className="text-tinta">Para qué:</strong> {guia.beneficioNegocio}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
