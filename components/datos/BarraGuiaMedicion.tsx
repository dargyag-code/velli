'use client';

import React, { useEffect, useState } from 'react';
import { Ruler, X } from 'lucide-react';
import type { VerticalSalon } from '@/lib/flags/verticales';
import {
  CLAVE_GUIA_MEDICION_ATENCION_CERRADA,
  GUIA_MEDICION_POR_VERTICAL,
} from '@/lib/datos/culturaDatos';

/**
 * Guía de medición discreta de Atención (#26): una línea limpia bajo el título
 * de página sin caja estorbosa ni texto truncado, con enlace directo al
 * registro de insumos/tiempo real y opción de cerrar recordada en el navegador.
 */
export default function BarraGuiaMedicion({
  vertical,
  onRegistrarMedicion,
}: {
  vertical: VerticalSalon;
  onRegistrarMedicion: () => void;
}) {
  // `null` mientras se lee el navegador: evita pintar la línea y quitarla.
  const [cerrada, setCerrada] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      setCerrada(window.localStorage.getItem(CLAVE_GUIA_MEDICION_ATENCION_CERRADA) === '1');
    } catch {
      setCerrada(false);
    }
  }, []);

  const guardarCerrada = (valor: boolean) => {
    setCerrada(valor);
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
      <div className="mt-0.5 flex items-center">
        <button
          type="button"
          onClick={() => guardarCerrada(false)}
          className="min-h-[44px] -my-2.5 px-1 -ml-1 rounded-control inline-flex items-center gap-1.5 text-leyenda text-tinta-2 hover:text-tinta hover:bg-neutro bg-transparent border-0 cursor-pointer transition-colors"
        >
          <Ruler size={14} aria-hidden="true" className="shrink-0" />
          <span className="underline underline-offset-[3px]">Guía de medición</span>
        </button>
      </div>
    );
  }

  const guia = GUIA_MEDICION_POR_VERTICAL[vertical] ?? GUIA_MEDICION_POR_VERTICAL.hair_studio;

  return (
    <div
      title={`${guia.titulo} — ${guia.beneficioNegocio}`}
      className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-secundario text-tinta-2"
    >
      <span className="inline-flex items-center gap-1.5">
        <Ruler size={14} aria-hidden="true" className="shrink-0 text-tinta-2" />
        <span>Precisión con datos ·</span>
      </span>
      <button
        type="button"
        onClick={onRegistrarMedicion}
        className="min-h-[44px] -my-2.5 px-1 rounded-control inline-flex items-center gap-1 text-secundario font-semibold text-tinta underline underline-offset-[3px] hover:bg-neutro bg-transparent border-0 cursor-pointer transition-colors"
      >
        <span>Registrar medición en esta atención</span>
        <span aria-hidden="true">→</span>
      </button>
      <button
        type="button"
        onClick={() => guardarCerrada(true)}
        aria-label="Cerrar la guía de medición"
        className="w-11 h-11 -my-2.5 -ml-1 rounded-control text-tinta-2 hover:text-tinta hover:bg-neutro bg-transparent border-0 inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
