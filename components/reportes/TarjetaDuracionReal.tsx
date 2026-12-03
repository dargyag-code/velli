'use client';

import React, { useState } from 'react';
import { contarConPlural } from '@/lib/utils';
import type { ResumenDuracionReal } from '@/lib/medicion/consumo';

function textoDiferencia(minutos: number): string {
  if (minutos === 0) return 'igual al estimado';
  return minutos > 0 ? `+${minutos} min` : `\u2212${Math.abs(minutos)} min`;
}

function claseChipDiferencia(minutos: number): string {
  if (minutos > 0) return 'bg-aviso-50 text-aviso';
  if (minutos < 0) return 'bg-exito-50 text-exito';
  return 'bg-neutro text-tinta-2';
}

/**
 * Duración estimada frente a la real medida en Atención (#26) · Dirección «Aire»
 * (`DESIGN.md` §2.4 y §5.7): 2 series (`serie-2` estimada · `serie-1` real) con
 * leyenda y botón «Ver tabla» (≥44px).
 */
export default function TarjetaDuracionReal({ resumen }: { resumen: ResumenDuracionReal }) {
  const [verTabla, setVerTabla] = useState(false);
  if (resumen.atencionesMedidas === 0) return null;

  const tonoDiferencia =
    resumen.diferenciaMin > 0
      ? 'text-aviso'
      : resumen.diferenciaMin < 0
        ? 'text-exito'
        : 'text-tinta';
  const maximoMin = Math.max(
    1,
    ...resumen.servicios.map((s) => Math.max(s.promedioEstimadoMin, s.promedioRealMin))
  );
  const ancho = (minutos: number) => `${Math.max(4, Math.round((minutos / maximoMin) * 100))}%`;

  return (
    <section className="rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 flex flex-col gap-4 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
            Duración estimada vs. real
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-leyenda text-tinta-2 tabular-nums">
            <span>
              {contarConPlural(resumen.atencionesMedidas, 'atención medida', 'atenciones medidas')} en el periodo
            </span>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-2 shrink-0" />
              Estimada
            </span>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-1 shrink-0" />
              Real
            </span>
          </div>
        </div>

        {resumen.servicios.length > 0 && (
          <button
            type="button"
            onClick={() => setVerTabla((v) => !v)}
            aria-pressed={verTabla}
            className="min-h-[44px] h-11 px-3 rounded-control bg-lienzo hover:bg-bento border border-borde-control font-sans text-secundario font-medium text-tinta cursor-pointer transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta"
          >
            {verTabla ? 'Ver gráfico' : 'Ver tabla'}
          </button>
        )}
      </div>

      <dl className="m-0 grid grid-cols-3 gap-2.5">
        <div className="rounded-control bg-bento border border-borde p-3">
          <dt className="text-leyenda text-tinta-2">Estimado promedio</dt>
          <dd className="m-0 mt-0.5 font-sans text-cifra-kpi text-tinta tabular-nums">
            {resumen.promedioEstimadoMin} min
          </dd>
        </div>
        <div className="rounded-control bg-bento border border-borde p-3">
          <dt className="text-leyenda text-tinta-2">Real promedio</dt>
          <dd className="m-0 mt-0.5 font-sans text-cifra-kpi text-tinta tabular-nums">
            {resumen.promedioRealMin} min
          </dd>
        </div>
        <div className="rounded-control bg-bento border border-borde p-3">
          <dt className="text-leyenda text-tinta-2">Diferencia</dt>
          <dd className={`m-0 mt-0.5 font-sans text-cifra-kpi tabular-nums ${tonoDiferencia}`}>
            {textoDiferencia(resumen.diferenciaMin)}
            {resumen.diferenciaMin !== 0 && (
              <span className="ml-1 font-sans text-leyenda font-semibold">
                ({resumen.diferenciaPct > 0 ? '+' : '\u2212'}
                {Math.abs(resumen.diferenciaPct)}%)
              </span>
            )}
          </dd>
        </div>
      </dl>

      {resumen.servicios.length > 0 &&
        (verTabla ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="h-10 border-b border-borde text-etiqueta text-tinta-2">
                  <th scope="col" className="py-2 pr-3 font-semibold">Servicio</th>
                  <th scope="col" className="py-2 px-2 font-semibold text-right">Estimada</th>
                  <th scope="col" className="py-2 px-2 font-semibold text-right">Real</th>
                  <th scope="col" className="py-2 pl-2 font-semibold text-right">Desvío</th>
                </tr>
              </thead>
              <tbody>
                {resumen.servicios.map((servicio) => (
                  <tr key={servicio.servicioId} className="h-12 border-b border-borde hover:bg-bento">
                    <td className="py-2 pr-3 text-secundario text-tinta truncate max-w-[180px]">
                      {servicio.nombre}
                    </td>
                    <td className="py-2 px-2 text-secundario text-tinta-2 tabular-nums text-right">
                      {servicio.promedioEstimadoMin} min
                    </td>
                    <td className="py-2 px-2 text-secundario font-semibold text-tinta tabular-nums text-right">
                      {servicio.promedioRealMin} min
                    </td>
                    <td className="py-2 pl-2 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full text-leyenda font-semibold tabular-nums ${claseChipDiferencia(
                          servicio.diferenciaMin
                        )}`}
                      >
                        {textoDiferencia(servicio.diferenciaMin)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ul className="m-0 p-0 list-none flex flex-col gap-4">
            {resumen.servicios.map((servicio) => (
              <li key={servicio.servicioId} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-secundario font-semibold text-tinta">
                    {servicio.nombre}
                  </span>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-leyenda font-semibold tabular-nums ${claseChipDiferencia(
                      servicio.diferenciaMin
                    )}`}
                  >
                    {textoDiferencia(servicio.diferenciaMin)}
                  </span>
                </div>
                <span className="text-leyenda text-tinta-2 tabular-nums">
                  {servicio.promedioEstimadoMin} → {servicio.promedioRealMin} min · estimado → real
                </span>
                <div aria-hidden="true" className="flex flex-col gap-1">
                  <span className="block h-2 rounded-r-[4px] bg-neutro overflow-hidden">
                    <span
                      className="block h-full rounded-r-[4px] rounded-l-none bg-serie-2"
                      style={{ width: ancho(servicio.promedioEstimadoMin) }}
                    />
                  </span>
                  <span className="block h-2 rounded-r-[4px] bg-neutro overflow-hidden">
                    <span
                      className="block h-full rounded-r-[4px] rounded-l-none bg-serie-1"
                      style={{ width: ancho(servicio.promedioRealMin) }}
                    />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ))}

      <p className="m-0 text-leyenda text-tinta-2 leading-relaxed">
        Sale de las atenciones cobradas con tiempo real registrado en «Detallar insumos / tiempo».
        Si el real supera al estimado, ajusta la duración del servicio en Catálogo y equipo para que
        la agenda no se cruce.
      </p>
    </section>
  );
}
