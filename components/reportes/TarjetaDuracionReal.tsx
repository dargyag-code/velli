import React from 'react';
import { contarConPlural } from '@/lib/utils';
import type { ResumenDuracionReal } from '@/lib/medicion/consumo';

function textoDiferencia(minutos: number): string {
  if (minutos === 0) return 'igual al estimado';
  return minutos > 0 ? `+${minutos} min` : `${minutos} min`;
}

/** Chip del desvío por servicio: Mantequilla si tarda más, Menta si menos. */
function claseChipDiferencia(minutos: number): string {
  if (minutos > 0) return 'bg-mantequilla-suave text-ink';
  if (minutos < 0) return 'bg-menta-suave text-menta';
  return 'bg-surface-subtle text-ink-muted';
}

/**
 * Duración estimada (la del servicio) frente a la real medida en Atención
 * (#26), con el estilo de Finanzas · Insumos y rentabilidad: barras de
 * estimado (lavanda) y real (Cobalto) por servicio. Solo se muestra cuando hay
 * atenciones cobradas con tiempo real.
 */
export default function TarjetaDuracionReal({ resumen }: { resumen: ResumenDuracionReal }) {
  if (resumen.atencionesMedidas === 0) return null;
  // El desvío total conserva su tono de alerta cuando las atenciones tardan más.
  const tonoDiferencia =
    resumen.diferenciaMin > 0 ? 'text-[#B45309]' : resumen.diferenciaMin < 0 ? 'text-menta' : 'text-ink';
  const maximoMin = Math.max(
    1,
    ...resumen.servicios.map((s) => Math.max(s.promedioEstimadoMin, s.promedioRealMin))
  );
  const ancho = (minutos: number) => `${Math.max(4, Math.round((minutos / maximoMin) * 100))}%`;

  return (
    <section className="rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6 flex flex-col gap-4 min-w-0">
      <div>
        <h2 className="m-0 text-lg font-bold leading-tight text-ink">Duración estimada vs. real</h2>
        <p className="m-0 mt-1 text-xs text-ink-muted tabular-nums">
          {contarConPlural(resumen.atencionesMedidas, 'atención medida', 'atenciones medidas')} en el
          periodo · Lavanda: estimada · Cobalto: real
        </p>
      </div>

      <dl className="m-0 grid grid-cols-3 gap-2">
        <div className="rounded-control bg-canvas p-3">
          <dt className="text-[11px] font-semibold text-ink-muted">Estimado promedio</dt>
          <dd className="m-0 mt-0.5 font-display text-lg font-extrabold text-ink tabular-nums">
            {resumen.promedioEstimadoMin} min
          </dd>
        </div>
        <div className="rounded-control bg-canvas p-3">
          <dt className="text-[11px] font-semibold text-ink-muted">Real promedio</dt>
          <dd className="m-0 mt-0.5 font-display text-lg font-extrabold text-ink tabular-nums">
            {resumen.promedioRealMin} min
          </dd>
        </div>
        <div className="rounded-control bg-canvas p-3">
          <dt className="text-[11px] font-semibold text-ink-muted">Diferencia</dt>
          <dd className={`m-0 mt-0.5 font-display text-lg font-extrabold tabular-nums ${tonoDiferencia}`}>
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
        <ul className="m-0 p-0 list-none flex flex-col gap-4">
          {resumen.servicios.map((servicio) => (
            <li key={servicio.servicioId} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-[13px] font-semibold text-ink">{servicio.nombre}</span>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${claseChipDiferencia(
                    servicio.diferenciaMin
                  )}`}
                >
                  {textoDiferencia(servicio.diferenciaMin)}
                </span>
              </div>
              <span className="text-[11px] text-ink-muted tabular-nums">
                {servicio.promedioEstimadoMin} → {servicio.promedioRealMin} min · estimado → real
              </span>
              <div aria-hidden="true" className="flex flex-col gap-1">
                <span className="block h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-lavanda"
                    style={{ width: ancho(servicio.promedioEstimadoMin) }}
                  />
                </span>
                <span className="block h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: ancho(servicio.promedioRealMin) }}
                  />
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="m-0 text-xs text-ink-muted leading-relaxed">
        Sale de las atenciones cobradas con tiempo real registrado en «Detallar insumos / tiempo».
        Si el real supera al estimado, ajusta la duración del servicio en Catálogo y equipo para que
        la agenda no se cruce.
      </p>
    </section>
  );
}
