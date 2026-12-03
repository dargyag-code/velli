'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import {
  Calculator,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  Droplets,
  FilePen,
  MessageCircle,
  Star,
  Tag,
  TriangleAlert,
  Waves,
} from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import { CLASE_AVISO, CLASE_BOTON_SECUNDARIO_COMPACTO } from '@/components/aire/clases';
import { Clienta, Consulta, SatisfaccionNivel } from '@/lib/types';
import { formatDate, getRizoLabel } from '@/lib/utils';
import { generateConsultaPDF } from '@/lib/pdfGenerator';
import { updateConsulta } from '@/lib/db';
import { enlaceWhatsApp } from '@/lib/whatsapp';
import { useFlags } from '@/lib/flags/useFlags';

interface Props {
  consultas: Consulta[];
  clienta: Clienta;
  onCotizacionCreada?: () => void;
}

function buildWhatsAppUrl(clienta: Clienta, consulta: Consulta): string {
  const { resultado } = consulta;
  const lines = [
    `*Veli · Resumen de diagnóstico capilar*`,
    ``,
    `Hola *${clienta.nombre}*! Aquí está tu diagnóstico:`,
    ``,
    `📋 *Tipo de cabello:* ${consulta.tipoRizoPrincipal || '—'}`,
    consulta.porosidad ? `💧 *Porosidad:* ${consulta.porosidad}` : null,
    `🎯 *Tu tratamiento:* ${resultado.tratamientoPrincipal}`,
    ``,
    `📅 *Cronograma del mes:*`,
    `Sem 1: ${resultado.cronograma.semana1}`,
    `Sem 2: ${resultado.cronograma.semana2}`,
    `Sem 3: ${resultado.cronograma.semana3}`,
    `Sem 4: ${resultado.cronograma.semana4}`,
    ``,
    `✂️ *Técnica recomendada:* ${resultado.tecnicaDefinicion}`,
    ``,
    `🏠 *Para casa:*`,
    ...resultado.cuidadoCasa.diaLavado.slice(0, 2).map((t) => `• ${t}`),
    ...resultado.cuidadoCasa.nocturno.slice(0, 1).map((t) => `• ${t}`),
    ``,
    `Tu PDF completo te lo envío por aquí 📄`,
    ``,
    `_Generado con Veli_`,
  ]
    .filter((l) => l !== null)
    .join('\n');

  return enlaceWhatsApp(clienta.telefono, lines);
}

function ConsultaItem({
  consulta,
  clienta,
  index,
  cotizadorActivo,
}: {
  consulta: Consulta;
  clienta: Clienta;
  onCotizacionCreada?: () => void;
  index: number;
  cotizadorActivo?: boolean;
  onCotizar?: (consulta: Consulta) => void;
}) {
  const [expanded, setExpanded] = useState(index === 0);
  const [downloading, setDownloading] = useState(false);

  // Satisfacción 1–5, captura de un toque al cerrar la visita: si la
  // consulta aún no tiene calificación, las estrellas son tocables y
  // persisten de inmediato (optimista, con rollback si falla).
  const [sat, setSat] = useState<SatisfaccionNivel | undefined>(consulta.satisfaccion);
  const [savingSat, setSavingSat] = useState(false);

  const calificar = async (n: SatisfaccionNivel) => {
    if (sat || savingSat) return;
    setSat(n);
    setSavingSat(true);
    try {
      await updateConsulta({ ...consulta, satisfaccion: n });
    } catch (e) {
      console.error('[HistorialTimeline] satisfaccion error:', e);
      setSat(undefined);
    } finally {
      setSavingSat(false);
    }
  };

  const handleDownloadPDF = async () => {
    setDownloading(true);
    try {
      await generateConsultaPDF(clienta, consulta);
    } catch (e) {
      console.error('[HistorialTimeline] PDF error:', e);
    } finally {
      setDownloading(false);
    }
  };

  const { resultado } = consulta;

  return (
    <div className="relative pl-9 mb-4">
      {/* Punto de la línea de tiempo: número de visita en Inter tabular */}
      <div className="absolute left-0 top-4 w-7 h-7 rounded-full flex items-center justify-center bg-lienzo border border-borde-control z-10">
        <span className="text-leyenda font-semibold text-tinta tabular-nums">
          {consulta.numeroConsulta}
        </span>
      </div>
      {/* Línea de tiempo */}
      <div className="absolute left-3.5 top-11 bottom-0 w-px bg-borde" />

      <div className="bg-lienzo rounded-tarjeta border border-borde overflow-hidden">
        {/* Encabezado */}
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="w-full min-h-[56px] flex items-center justify-between gap-3 p-4 text-left bg-transparent border-none hover:bg-bento transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <Calendar size={16} aria-hidden="true" className="text-tinta-2" />
              <span className="text-secundario font-semibold text-tinta tabular-nums">
                {formatDate(consulta.fecha)}
              </span>
              {consulta.esBorrador && (
                <ChipAire tono="neutro" icono={FilePen}>
                  Borrador
                </ChipAire>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <ChipAire tono="neutro-tinta" icono={Droplets}>
                {resultado.tratamientoPrincipal}
              </ChipAire>
              {consulta.tipoRizoPrincipal && (
                <ChipAire tono="neutro" icono={Waves}>
                  {getRizoLabel(consulta.tipoRizoPrincipal)}
                </ChipAire>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {consulta.proximaCita && (
              <span className="text-leyenda text-tinta-2 tabular-nums">
                Próx.: {formatDate(consulta.proximaCita)}
              </span>
            )}
            {expanded ? (
              <ChevronUp size={18} aria-hidden="true" className="text-tinta-2" />
            ) : (
              <ChevronDown size={18} aria-hidden="true" className="text-tinta-2" />
            )}
          </div>
        </button>

        {/* Detalle */}
        {expanded && (
          <div className="px-4 pb-4 flex flex-col gap-3 border-t border-borde veli-fade-enter">
            {consulta.esBorrador && (
              <div className={`mt-3 ${CLASE_AVISO}`}>
                <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                <p className="m-0 font-semibold">Diagnóstico rápido · detalles por completar</p>
              </div>
            )}

            {/* Mediciones */}
            <dl className="m-0 grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
              {[
                { label: 'Porosidad', value: consulta.porosidad || '—' },
                { label: 'Densidad', value: consulta.densidad || '—' },
                { label: 'Grosor', value: consulta.grosor || '—' },
                { label: 'Elasticidad', value: consulta.elasticidad || '—' },
              ].map(({ label, value }) => (
                <div
                  key={label}
                  className="bg-bento border border-borde rounded-tarjeta px-3 py-2.5"
                >
                  <dt className="text-leyenda text-tinta-2">{label}</dt>
                  <dd className="m-0 mt-0.5 text-secundario font-semibold text-tinta">
                    {value === '—' ? value : value.charAt(0).toUpperCase() + value.slice(1)}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Técnica */}
            <div className="bg-bento border border-borde rounded-tarjeta p-3">
              <p className="m-0 text-leyenda text-tinta-2 mb-1">Técnica sugerida</p>
              <p className="m-0 text-secundario font-semibold text-tinta">
                {resultado.tecnicaDefinicion}
              </p>
            </div>

            {/* Problemas */}
            {consulta.problemas.length > 0 && (
              <div>
                <p className="m-0 text-leyenda text-tinta-2 mb-1.5">Condiciones tratadas</p>
                <div className="flex flex-wrap gap-1.5">
                  {consulta.problemas.map((p) => (
                    <ChipAire key={p} tono="neutro" icono={Tag}>
                      {p}
                    </ChipAire>
                  ))}
                </div>
              </div>
            )}

            {/* Notas */}
            {consulta.notasEstilista && (
              <div className="bg-bento border border-borde rounded-tarjeta p-3">
                <p className="m-0 text-leyenda text-tinta-2 mb-1">Notas de silla</p>
                <p className="m-0 text-secundario text-tinta">{consulta.notasEstilista}</p>
              </div>
            )}

            {/* Satisfacción 1–5 */}
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="text-secundario font-semibold text-tinta">
                {sat ? 'Satisfacción:' : 'Satisfacción del cliente'}
              </span>
              <div className="flex gap-0.5">
                {([1, 2, 3, 4, 5] as SatisfaccionNivel[]).map((n) => {
                  const llena = Boolean(sat && n <= sat);
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={!!sat || savingSat}
                      onClick={() => calificar(n)}
                      aria-label={`Calificar ${n} de 5`}
                      className={`min-w-[44px] min-h-[44px] rounded-control flex items-center justify-center bg-transparent border-none ${
                        sat ? 'cursor-default' : 'hover:bg-neutro transition-colors cursor-pointer'
                      }`}
                    >
                      <Star
                        size={18}
                        aria-hidden="true"
                        fill={llena ? 'currentColor' : 'none'}
                        className={llena ? 'text-tinta' : 'text-borde-control'}
                      />
                    </button>
                  );
                })}
              </div>
              {sat && (
                <span className="text-secundario font-semibold text-tinta tabular-nums">{sat}/5</span>
              )}
              {!sat && <span className="text-leyenda text-tinta-2">(opcional)</span>}
            </div>

            {/* Acciones */}
            <div className="flex gap-2 flex-wrap pt-1">
              {cotizadorActivo && (
                <Link href={`/?clientaId=${clienta.id}`} className={CLASE_BOTON_SECUNDARIO_COMPACTO}>
                  <Calculator size={16} aria-hidden="true" />
                  Cotizar servicio
                </Link>
              )}

              <button
                type="button"
                onClick={handleDownloadPDF}
                disabled={downloading}
                aria-disabled={downloading}
                className={CLASE_BOTON_SECUNDARIO_COMPACTO}
              >
                <Download size={16} aria-hidden="true" />
                {downloading ? 'Generando…' : 'Descargar PDF'}
              </button>

              {clienta.telefono && (
                <a
                  href={buildWhatsAppUrl(clienta, consulta)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  Enviar por WhatsApp
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function HistorialTimeline({ consultas, clienta }: Props) {
  const flags = useFlags();
  if (!consultas.length) {
    return (
      <div className="text-center py-10 px-5 bg-bento rounded-bento border border-borde">
        <div className="w-12 h-12 bg-neutro text-tinta rounded-full mx-auto mb-3 flex items-center justify-center">
          <Calendar size={22} aria-hidden="true" />
        </div>
        <p className="m-0 text-secundario font-semibold text-tinta">Sin consultas registradas</p>
        <p className="m-0 text-secundario text-tinta-2 mt-1">
          Las fichas técnicas previas aparecerán en esta línea de tiempo.
        </p>
      </div>
    );
  }

  return (
    <div className="relative">
      {[...consultas].reverse().map((c, i) => (
        <ConsultaItem
          key={c.id}
          consulta={c}
          clienta={clienta}
          index={i}
          cotizadorActivo={flags.cotizador}
        />
      ))}
    </div>
  );
}
