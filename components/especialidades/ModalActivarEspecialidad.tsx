'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Check, Layers, PlusCircle, Repeat } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { formatearPrecioCop, listarServiciosSalon, type ServicioSalon } from '@/lib/cotizador';
import { ESPECIALIDADES, type ContextoEspecialidades } from '@/lib/especialidades';
import type { VerticalSalon } from '@/lib/flags/verticales';
import { inferirCodigoCiudadColombia } from '@/lib/catalogos/referenciasMercadoColombia';
import { construirPackRecomendado } from '@/lib/hibridos/menuCatalogo';
import type { OpcionActivarEspecialidad } from '@/lib/hibridos/cambioGiro';
import {
  activarConServiciosRecomendados,
  cargarPlanCambioDeGiro,
  ejecutarCambioDeGiro,
  soloActivarEspecialidad,
  type DatosCambioGiro,
  type ResultadoEspecialidad,
} from '@/lib/hibridos/cliente';
import { contarConPlural } from '@/lib/utils';

interface ModalActivarEspecialidadProps {
  /** Especialidad a activar; `null` cierra el modal. */
  especialidad: VerticalSalon | null;
  organizationId: string;
  contexto: Required<Pick<ContextoEspecialidades, 'vertical'>> & ContextoEspecialidades;
  ciudad?: string | null;
  onCerrar: () => void;
  onAplicado: (resultado: ResultadoEspecialidad, opcion: OpcionActivarEspecialidad) => void;
}

const ICONOS: Record<OpcionActivarEspecialidad, React.ComponentType<{ size?: number; className?: string }>> = {
  agregar_recomendados: PlusCircle,
  cambiar_giro: Repeat,
  solo_activar: Layers,
};

function listaCorta(nombres: readonly string[], maximo = 4): string {
  if (nombres.length <= maximo) return nombres.join(', ');
  return `${nombres.slice(0, maximo).join(', ')} y ${nombres.length - maximo} más`;
}

/**
 * Modal guiado de 1 paso al activar una especialidad (#24 + #12):
 * 1. Agregar servicios recomendados (salón híbrido, sin tocar el menú actual).
 * 2. Cambiar de giro y reemplazar menú (archiva servicios previos sin cobros y
 *    los insumos semilla sin uso; nada se borra).
 * 3. Solo activar la especialidad.
 */
export default function ModalActivarEspecialidad({
  especialidad,
  organizationId,
  contexto,
  ciudad,
  onCerrar,
  onAplicado,
}: ModalActivarEspecialidadProps) {
  const [opcion, setOpcion] = useState<OpcionActivarEspecialidad>('agregar_recomendados');
  const [servicios, setServicios] = useState<ServicioSalon[] | null>(null);
  const [seleccion, setSeleccion] = useState<Record<string, boolean>>({});
  const [datosGiro, setDatosGiro] = useState<DatosCambioGiro | null>(null);
  const [cargandoGiro, setCargandoGiro] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Al abrir: menú actual para no repetir servicios y orden de alta.
  useEffect(() => {
    if (!especialidad) return;
    setOpcion('agregar_recomendados');
    setDatosGiro(null);
    setError(null);
    setServicios(null);
    let vivo = true;
    listarServiciosSalon({ soloActivos: false })
      .then((lista) => {
        if (vivo) setServicios(lista);
      })
      .catch(() => {
        if (vivo) setServicios([]);
      });
    return () => {
      vivo = false;
    };
  }, [especialidad]);

  const pack = useMemo(() => {
    if (!especialidad || !servicios) return [];
    return construirPackRecomendado({
      especialidad,
      cityCode: inferirCodigoCiudadColombia(ciudad),
      segmento: 'estandar',
      nombresExistentes: servicios.filter((s) => s.activo).map((s) => s.nombre),
    });
  }, [especialidad, servicios, ciudad]);

  // Todo el pack queda marcado de entrada.
  useEffect(() => {
    setSeleccion(Object.fromEntries(pack.map((item) => [item.id, true])));
  }, [pack]);

  // El resumen del cambio de giro se lee solo si se elige esa opción.
  useEffect(() => {
    if (!especialidad || opcion !== 'cambiar_giro' || datosGiro) return;
    let vivo = true;
    setCargandoGiro(true);
    cargarPlanCambioDeGiro({ nueva: especialidad, contexto })
      .then((datos) => {
        if (vivo) setDatosGiro(datos);
      })
      .catch((err) => {
        console.error('[especialidades.planGiro]', err);
        if (vivo) setError('No se pudo revisar tu menú actual. Intenta de nuevo.');
      })
      .finally(() => {
        if (vivo) setCargandoGiro(false);
      });
    return () => {
      vivo = false;
    };
  }, [especialidad, opcion, datosGiro, contexto]);

  if (!especialidad) return null;

  const nombre = ESPECIALIDADES[especialidad].nombre;
  const elegidos = pack.filter((item) => seleccion[item.id]);

  const opciones: Array<{ id: OpcionActivarEspecialidad; titulo: string; descripcion: string }> = [
    {
      id: 'agregar_recomendados',
      titulo: 'Agregar servicios recomendados',
      descripcion: `Ideal para salones con varias especialidades: suma ${nombre} y agrega su menú popular sin tocar tus servicios actuales.`,
    },
    {
      id: 'cambiar_giro',
      titulo: 'Cambiar de giro y reemplazar menú',
      descripcion: `${nombre} pasa a ser tu única especialidad. Archivamos los servicios anteriores sin cobros y los insumos semilla sin uso, y cargamos el menú de ${nombre}.`,
    },
    {
      id: 'solo_activar',
      titulo: 'Solo activar la especialidad',
      descripcion: `Suma ${nombre} sin agregar ni archivar servicios.`,
    },
  ];

  const aplicar = async () => {
    setAplicando(true);
    setError(null);
    try {
      let resultado: ResultadoEspecialidad;
      if (opcion === 'agregar_recomendados') {
        resultado = await activarConServiciosRecomendados({
          organizationId,
          contexto,
          nueva: especialidad,
          items: elegidos,
          servicios: servicios ?? [],
        });
      } else if (opcion === 'cambiar_giro') {
        if (!datosGiro) return;
        resultado = await ejecutarCambioDeGiro({
          organizationId,
          datos: datosGiro,
          items: pack,
        });
      } else {
        resultado = await soloActivarEspecialidad({
          organizationId,
          contexto,
          nueva: especialidad,
        });
      }
      onAplicado(resultado, opcion);
    } catch (err) {
      console.error('[especialidades.aplicar]', err);
      setError(
        err instanceof Error && err.message.startsWith('ESPECIALIDADES_NO_GUARDADAS')
          ? 'No se pudieron guardar las especialidades del estudio. Intenta de nuevo en un momento.'
          : 'No se pudo completar el cambio. Revisa tu conexión e intenta de nuevo.'
      );
    } finally {
      setAplicando(false);
    }
  };

  const textoBoton =
    opcion === 'agregar_recomendados'
      ? elegidos.length > 0
        ? `Activar y agregar ${contarConPlural(elegidos.length, 'servicio', 'servicios')}`
        : 'Activar sin agregar servicios'
      : opcion === 'cambiar_giro'
        ? 'Cambiar de giro'
        : 'Activar especialidad';

  return (
    <Modal open onClose={aplicando ? () => undefined : onCerrar} title={`Activar ${nombre}`} size="lg">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Cómo activar la especialidad">
          {opciones.map((op) => {
            const Icono = ICONOS[op.id];
            const activa = opcion === op.id;
            return (
              <button
                key={op.id}
                type="button"
                role="radio"
                aria-checked={activa}
                disabled={aplicando}
                onClick={() => setOpcion(op.id)}
                className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                  activa
                    ? 'bg-[#FAFAFA] border-[#111111]'
                    : 'bg-white border-[#E4E4E7] hover:bg-[#FAFAFA]'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                    activa ? 'bg-[#111111] border-[#111111] text-white' : 'bg-[#F4F4F5] border-[#E4E4E7] text-[#111111]'
                  }`}
                >
                  <Icono size={15} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-[#111111]">{op.titulo}</span>
                  <span className="block mt-0.5 text-xs text-[#52525B] leading-relaxed">
                    {op.descripcion}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {opcion === 'agregar_recomendados' && (
          <div className="space-y-2">
            <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
              Menú popular de {nombre}
            </span>
            {servicios === null ? (
              <div className="skeleton-shimmer h-12 w-full rounded-lg" aria-hidden />
            ) : pack.length === 0 ? (
              <p className="m-0 text-xs text-[#71717A]">
                Tu menú ya tiene los servicios recomendados de {nombre}.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E4E4E7] divide-y divide-[#F4F4F5]">
                {pack.map((item) => {
                  const marcado = Boolean(seleccion[item.id]);
                  return (
                    <label
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer hover:bg-[#FAFAFA]"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={marcado}
                          disabled={aplicando}
                          onChange={(e) =>
                            setSeleccion((prev) => ({ ...prev, [item.id]: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#111111] cursor-pointer shrink-0"
                        />
                        <span className="text-xs font-semibold text-[#111111] truncate">{item.nombre}</span>
                      </span>
                      <span className="text-xs text-[#52525B] tabular-nums shrink-0">
                        {formatearPrecioCop(item.precioBaseCop)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {opcion === 'cambiar_giro' && (
          <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-2 text-xs text-[#52525B] leading-relaxed">
            {cargandoGiro || !datosGiro ? (
              error ? null : <div className="skeleton-shimmer h-16 w-full rounded-lg" aria-hidden />
            ) : (
              <>
                <p className="m-0 flex items-start gap-2">
                  <Archive size={14} className="mt-0.5 shrink-0 text-[#111111]" />
                  <span>
                    {datosGiro.plan.serviciosArchivar.length > 0
                      ? `Se archivan ${contarConPlural(datosGiro.plan.serviciosArchivar.length, 'servicio sin cobros', 'servicios sin cobros')}: ${listaCorta(datosGiro.plan.serviciosArchivar.map((s) => s.nombre))}.`
                      : 'No hay servicios de otras especialidades para archivar.'}
                  </span>
                </p>
                {datosGiro.plan.serviciosConCobros.length > 0 && (
                  <p className="m-0 flex items-start gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-[#15803D]" />
                    <span>
                      Siguen activos {contarConPlural(datosGiro.plan.serviciosConCobros.length, 'servicio', 'servicios')} con cobros o por cobrar:{' '}
                      {listaCorta(datosGiro.plan.serviciosConCobros.map((s) => s.nombre))}. Puedes archivarlos tú desde Servicios y tarifas.
                    </span>
                  </p>
                )}
                <p className="m-0 flex items-start gap-2">
                  <Archive size={14} className="mt-0.5 shrink-0 text-[#111111]" />
                  <span>
                    {datosGiro.plan.insumosArchivar.length > 0
                      ? `Se archivan ${contarConPlural(datosGiro.plan.insumosArchivar.length, 'insumo semilla sin uso', 'insumos semilla sin uso')}: ${listaCorta(datosGiro.plan.insumosArchivar.map((p) => p.nombre), 3)}.`
                      : 'No hay insumos semilla sin uso para archivar.'}
                  </span>
                </p>
                <p className="m-0 flex items-start gap-2">
                  <PlusCircle size={14} className="mt-0.5 shrink-0 text-[#111111]" />
                  <span>
                    {pack.length > 0
                      ? `Se agregan ${contarConPlural(pack.length, 'servicio', 'servicios')} del menú popular de ${nombre}.`
                      : `Tu menú ya tiene los servicios recomendados de ${nombre}.`}
                  </span>
                </p>
                <p className="m-0 pt-1 border-t border-[#E4E4E7] text-[11px] text-[#71717A]">
                  Nada se borra: lo archivado se reactiva cuando quieras y tus cobros, precios y compras quedan intactos.
                </p>
              </>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-[#DC2626] text-xs font-medium leading-relaxed"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            disabled={aplicando}
            onClick={onCerrar}
            className="min-h-[44px] px-4 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#52525B] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={
              aplicando ||
              servicios === null ||
              (opcion === 'cambiar_giro' && (cargandoGiro || !datosGiro))
            }
            onClick={() => void aplicar()}
            className="min-h-[44px] px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer border-none"
          >
            <Check size={14} />
            <span>{aplicando ? 'Aplicando…' : textoBoton}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
