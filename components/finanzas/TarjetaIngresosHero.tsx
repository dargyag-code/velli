import React from 'react';
import {
  debeCompactarCifraMovil,
  formatearCopCompacto,
  formatearCopConMenosReal,
} from '@/lib/reportes/finanzas';

// Cifra protagonista «Ingresos cobrados» · Dirección «Aire» (`DESIGN.md` §5.7):
// sobre lienzo blanco (`bg-lienzo border border-borde rounded-tarjeta`), cifra
// en Inter `48px / 800` (`text-cifra-hero tabular-nums text-tinta`), barra
// proporcional en series de datos (`serie-1` servicios · `serie-2` tienda) y
// cero tarjetas oscuras, cero Cobalto hero y cero coral en datos del negocio.

export interface TarjetaIngresosHeroProps {
  /** Total cobrado del periodo: servicios + tienda. */
  totalCop: number;
  serviciosCop: number;
  tiendaCop: number;
  etiquetaPeriodo?: string;
  cargando?: boolean;
  className?: string;
}

export default function TarjetaIngresosHero({
  totalCop,
  serviciosCop,
  tiendaCop,
  etiquetaPeriodo,
  cargando = false,
  className = '',
}: TarjetaIngresosHeroProps) {
  const pctServicios = totalCop > 0 ? Math.round((serviciosCop / totalCop) * 100) : 0;
  const montoCompleto = (valor: number) => (cargando ? '…' : formatearCopConMenosReal(valor));
  const textoTotal = montoCompleto(totalCop);
  const compactarTotalMovil = !cargando && debeCompactarCifraMovil(textoTotal);
  const textoServicios = montoCompleto(serviciosCop);
  const textoTienda = montoCompleto(tiendaCop);

  return (
    <article
      className={`rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 flex flex-col gap-4 ${className}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-sans text-secundario text-tinta-2">
          {etiquetaPeriodo ? `Ingresos cobrados · ${etiquetaPeriodo}` : 'Ingresos cobrados'}
        </h2>
        <span className="text-leyenda text-tinta-2">Solo cobros efectivos · COP</span>
      </div>

      <p className="m-0 flex flex-wrap items-baseline gap-x-2">
        {compactarTotalMovil ? (
          <>
            <span
              title={`${textoTotal} COP`}
              className="sm:hidden font-sans text-[36px] font-extrabold leading-none tracking-[-0.03em] text-tinta tabular-nums"
            >
              {formatearCopCompacto(totalCop)}
            </span>
            <span className="hidden sm:inline font-sans text-cifra-hero text-tinta tabular-nums">
              {textoTotal}
            </span>
          </>
        ) : (
          <span className="font-sans text-[36px] sm:text-cifra-hero font-extrabold leading-none tracking-[-0.03em] text-tinta tabular-nums">
            {textoTotal}
          </span>
        )}
        <span className="text-etiqueta text-tinta-2">COP</span>
      </p>

      <div
        role="img"
        aria-label={
          totalCop > 0
            ? `Servicios ${pctServicios} % · Tienda ${100 - pctServicios} %`
            : 'Sin ingresos en el periodo'
        }
        className="flex gap-0.5 h-2 rounded-full bg-neutro overflow-hidden"
      >
        {totalCop > 0 ? (
          <>
            {serviciosCop > 0 && (
              <span
                className="h-full min-w-2 bg-serie-1"
                style={{ flexGrow: serviciosCop }}
              />
            )}
            {tiendaCop > 0 && (
              <span
                className="h-full min-w-2 bg-serie-2"
                style={{ flexGrow: tiendaCop }}
              />
            )}
          </>
        ) : (
          <span className="h-full w-full bg-neutro" />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-tarjeta bg-bento border border-borde p-3.5 flex flex-col gap-1 min-w-0">
          <span className="inline-flex items-center gap-2 text-etiqueta text-tinta-2">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-1 shrink-0" />
            Servicios
          </span>
          <span
            title={textoServicios}
            className="font-sans text-cifra-kpi sm:text-cifra-kpi-escritorio text-tinta tabular-nums truncate"
          >
            {!cargando && debeCompactarCifraMovil(textoServicios) ? (
              <>
                <span className="sm:hidden">{formatearCopCompacto(serviciosCop)}</span>
                <span className="hidden sm:inline">{textoServicios}</span>
              </>
            ) : (
              textoServicios
            )}
          </span>
        </div>

        <div className="rounded-tarjeta bg-bento border border-borde p-3.5 flex flex-col gap-1 min-w-0">
          <span className="inline-flex items-center gap-2 text-etiqueta text-tinta-2">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-2 shrink-0" />
            Tienda
          </span>
          <span
            title={textoTienda}
            className="font-sans text-cifra-kpi sm:text-cifra-kpi-escritorio text-tinta tabular-nums truncate"
          >
            {!cargando && debeCompactarCifraMovil(textoTienda) ? (
              <>
                <span className="sm:hidden">{formatearCopCompacto(tiendaCop)}</span>
                <span className="hidden sm:inline">{textoTienda}</span>
              </>
            ) : (
              textoTienda
            )}
          </span>
        </div>
      </div>
    </article>
  );
}
