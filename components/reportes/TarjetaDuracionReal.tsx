import React from 'react';
import { Clock } from 'lucide-react';
import { contarConPlural } from '@/lib/utils';
import type { ResumenDuracionReal } from '@/lib/medicion/consumo';

function textoDiferencia(minutos: number): string {
  if (minutos === 0) return 'igual al estimado';
  return minutos > 0 ? `+${minutos} min` : `${minutos} min`;
}

/**
 * Duración estimada (la del servicio) frente a la real medida en Atención
 * (#26). Solo se muestra cuando hay atenciones cobradas con tiempo real.
 */
export default function TarjetaDuracionReal({ resumen }: { resumen: ResumenDuracionReal }) {
  if (resumen.atencionesMedidas === 0) return null;
  const tonoDiferencia =
    resumen.diferenciaMin > 0 ? 'text-[#B45309]' : resumen.diferenciaMin < 0 ? 'text-[#15803D]' : 'text-[#111111]';

  return (
    <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center shrink-0">
            <Clock size={16} className="text-[#111111]" />
          </span>
          <div className="min-w-0">
            <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
              Duración estimada vs. real
            </h2>
            <p className="m-0 font-sans text-xs text-[#52525B] tabular-nums">
              {contarConPlural(resumen.atencionesMedidas, 'atención medida', 'atenciones medidas')} en
              el periodo
            </p>
          </div>
        </div>
      </div>

      <dl className="m-0 grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3">
          <dt className="font-sans text-[11px] font-semibold text-[#52525B]">Estimado promedio</dt>
          <dd className="m-0 mt-0.5 font-mono text-lg font-bold text-[#111111] tabular-nums">
            {resumen.promedioEstimadoMin} min
          </dd>
        </div>
        <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3">
          <dt className="font-sans text-[11px] font-semibold text-[#52525B]">Real promedio</dt>
          <dd className="m-0 mt-0.5 font-mono text-lg font-bold text-[#111111] tabular-nums">
            {resumen.promedioRealMin} min
          </dd>
        </div>
        <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3">
          <dt className="font-sans text-[11px] font-semibold text-[#52525B]">Diferencia</dt>
          <dd className={`m-0 mt-0.5 font-mono text-lg font-bold tabular-nums ${tonoDiferencia}`}>
            {textoDiferencia(resumen.diferenciaMin)}
            {resumen.diferenciaMin !== 0 && (
              <span className="ml-1 font-sans text-xs font-semibold">
                ({resumen.diferenciaPct > 0 ? '+' : ''}
                {resumen.diferenciaPct}%)
              </span>
            )}
          </dd>
        </div>
      </dl>

      {resumen.servicios.length > 0 && (
        <ul className="m-0 p-0 list-none rounded-xl border border-[#E4E4E7] overflow-hidden divide-y divide-[#E4E4E7]">
          {resumen.servicios.map((servicio) => (
            <li
              key={servicio.servicioId}
              className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#FAFAFA]"
            >
              <span className="min-w-0 truncate font-sans text-sm font-semibold text-[#111111]">
                {servicio.nombre}
              </span>
              <span className="shrink-0 font-mono text-xs text-[#52525B] tabular-nums">
                {servicio.promedioEstimadoMin} → {servicio.promedioRealMin} min ·{' '}
                <strong className="text-[#111111]">{textoDiferencia(servicio.diferenciaMin)}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}

      <p className="m-0 font-sans text-xs text-[#71717A] leading-relaxed">
        Sale de las atenciones cobradas con tiempo real registrado en «Detallar insumos / tiempo».
        Si el real supera al estimado, ajusta la duración del servicio en Configuración para que la
        agenda no se cruce.
      </p>
    </section>
  );
}
