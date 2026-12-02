import React from 'react';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';

// Tarjeta hero «Ingresos cobrados» (Figma, Finanzas · Resumen): Cobalto sólido,
// cifra en blanco, barra proporcional Lima (servicios) / Rosa (tienda) y dos
// sub-cápsulas azul noche con los montos por canal. Todo el texto va en blanco
// (o blanco al 85 %) sobre Cobalto.

function MuestrasPigmento() {
  // Dos siluetas redondeadas tipo muestra de color, en blanco al 7 %.
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 160"
      className="pointer-events-none absolute -bottom-6 -right-4 w-[180px] h-[160px] text-primary-fg opacity-[0.07]"
    >
      <rect x="28" y="34" width="104" height="104" rx="28" transform="rotate(-14 80 86)" fill="currentColor" />
      <rect x="92" y="62" width="84" height="84" rx="24" transform="rotate(12 134 104)" fill="currentColor" />
    </svg>
  );
}

export interface TarjetaIngresosHeroProps {
  /** Total cobrado del periodo: servicios + tienda. */
  totalCop: number;
  serviciosCop: number;
  tiendaCop: number;
  cargando?: boolean;
  className?: string;
}

export default function TarjetaIngresosHero({
  totalCop,
  serviciosCop,
  tiendaCop,
  cargando = false,
  className = '',
}: TarjetaIngresosHeroProps) {
  const pctServicios = totalCop > 0 ? Math.round((serviciosCop / totalCop) * 100) : 0;
  const monto = (valor: number) => (cargando ? '…' : formatearPrecioCop(valor));

  return (
    <article
      className={`relative overflow-hidden rounded-bento border-[1.5px] border-primary bg-primary text-primary-fg p-6 flex flex-col gap-3 ${className}`}
    >
      <MuestrasPigmento />

      <h2 className="relative m-0 text-xl font-bold leading-tight">Ingresos cobrados</h2>

      <p className="relative m-0 flex flex-wrap items-baseline gap-x-2">
        <span className="font-display text-[34px] sm:text-[40px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">
          {monto(totalCop)}
        </span>
        <span className="text-xs font-medium text-primary-fg/85">COP</span>
      </p>

      <div
        role="img"
        aria-label={
          totalCop > 0
            ? `Servicios ${pctServicios} % · Tienda ${100 - pctServicios} %`
            : 'Sin ingresos en el periodo'
        }
        className="relative flex gap-1 h-3"
      >
        {totalCop > 0 ? (
          <>
            {serviciosCop > 0 && (
              <span className="h-full min-w-3 rounded-full bg-lima" style={{ flexGrow: serviciosCop }} />
            )}
            {tiendaCop > 0 && (
              <span className="h-full min-w-3 rounded-full bg-rosa" style={{ flexGrow: tiendaCop }} />
            )}
          </>
        ) : (
          <span className="h-full w-full rounded-full bg-primary-fg/20" />
        )}
      </div>

      <div className="relative grid grid-cols-2 gap-3">
        <div className="rounded-control bg-hero-capsula p-4 flex flex-col gap-1 min-w-0">
          <span className="inline-flex items-center gap-2 text-[13px] font-medium leading-tight">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-lima shrink-0" />
            Servicios
          </span>
          <span className="font-display text-lg sm:text-xl font-extrabold leading-tight tabular-nums truncate">
            {monto(serviciosCop)}
          </span>
        </div>
        <div className="rounded-control bg-hero-capsula p-4 flex flex-col gap-1 min-w-0">
          <span className="inline-flex items-center gap-2 text-[13px] font-medium leading-tight">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-rosa shrink-0" />
            Tienda
          </span>
          <span className="font-display text-lg sm:text-xl font-extrabold leading-tight tabular-nums truncate">
            {monto(tiendaCop)}
          </span>
        </div>
      </div>

      <p className="relative m-0 mt-auto text-xs font-medium text-primary-fg/85">
        Solo cobros efectivos · COP
      </p>
    </article>
  );
}
