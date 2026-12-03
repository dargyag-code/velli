'use client';
// ══════════════════════════════════════════════════════════════════════════
// Ficha de la clienta · capa legal y de seguridad química (validación técnica).
//
// 1) Consentimientos digitales versionados (6.P3): firma = nombre completo
//    tecleado + checkbox + timestamp + versión. Sin consentimiento_imagenes
//    vigente la cámara queda bloqueada en el módulo de alopecia y en el
//    registro fotográfico de servicios químicos; sin consentimiento_quimico
//    vigente no se confirman decoloraciones.
// 2) Seguridad química (6.P7): banderas "nueva en color" / "cambio de marca
//    química" + registro del parche de prueba de sensibilidad (fecha/hora y
//    resultado). Con bandera activa y sin parche negativo dentro de la
//    ventana de 48 h, la confirmación del servicio de color se bloquea
//    (UI + trigger citas_guard_legal en la DB).
// ══════════════════════════════════════════════════════════════════════════

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CircleCheck, ExternalLink, FlaskConical, Plus, ShieldCheck, TriangleAlert,
} from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Input from '@/components/ui/Input';
import { Btn } from '@/components/v2';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_AVISO,
  CLASE_DESHABILITADO,
  CLASE_TARJETA,
  clasePerillaInterruptor,
  clasePistaInterruptor,
} from '@/components/aire/clases';
import { Clienta } from '@/lib/types';
import { updateClienta } from '@/lib/db';
import { showToast } from '@/lib/toast';
import {
  ZONA_HORARIA_NEGOCIO,
  horaEnZonaNegocio,
  instanteDesdeFechaHoraNegocio,
  todayISO,
} from '@/lib/utils';
import { TipoConsentimiento } from '@/lib/legal';
import {
  ConsentimientoClienta,
  listarConsentimientos,
  listarPruebasSensibilidad,
  registrarPruebaSensibilidad,
  tieneConsentimientoVigente,
} from '@/lib/consentimientos';
import {
  PruebaSensibilidad,
  PARCHE_MIN_HORAS,
  PARCHE_VALIDEZ_DIAS,
} from '@/lib/agenda/guardarrailesCapilares';
import ModalFirmaConsentimiento, {
  TITULOS_CONSENTIMIENTO,
} from '@/components/legal/ModalFirmaConsentimiento';

const DOCS: Record<TipoConsentimiento, { titulo: string; href: string }> = {
  consentimiento_quimico: {
    titulo: TITULOS_CONSENTIMIENTO.consentimiento_quimico,
    href: '/legal/consentimiento-quimico',
  },
  consentimiento_imagenes: {
    titulo: TITULOS_CONSENTIMIENTO.consentimiento_imagenes,
    href: '/legal/consentimiento-imagenes',
  },
};

function fechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA_HORARIA_NEGOCIO,
  });
}

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    timeZone: ZONA_HORARIA_NEGOCIO,
  });
}

// ── Modal de parche ────────────────────────────────────────────────────────

function ModalParche({
  clienta, onClose, onRegistrado,
}: {
  clienta: Clienta;
  onClose: () => void;
  onRegistrado: () => void;
}) {
  // Fecha, hora e interpretación en la misma zona (Bogotá): antes la fecha
  // salía en UTC y la hora del dispositivo, y desde las 7 p. m. el parche
  // quedaba registrado un día en el futuro.
  const [fecha, setFecha] = useState(() => todayISO());
  const [hora, setHora] = useState(() => horaEnZonaNegocio());
  const [resultado, setResultado] = useState<'negativo' | 'positivo' | ''>('');
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);

  const registrar = async () => {
    if (!fecha || !hora || !resultado) return;
    setGuardando(true);
    try {
      const aplicadoAt = instanteDesdeFechaHoraNegocio(fecha, hora);
      await registrarPruebaSensibilidad({
        clientaId: clienta.id,
        aplicadoAt,
        resultado,
        notas: notas.trim() || undefined,
      });
      showToast('Prueba de sensibilidad registrada', 'success');
      onRegistrado();
      onClose();
    } catch (e) {
      console.error('[pruebas.registrar]', e);
      showToast('No se pudo registrar la prueba. Intenta de nuevo.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Registrar prueba de sensibilidad">
      <div className="flex flex-col gap-4">
        <p className="m-0 text-secundario text-tinta-2">
          Parche cutáneo en la nuca baja. El servicio de color solo se puede
          confirmar con un resultado <strong className="text-tinta">sin reacción</strong> aplicado al
          menos {PARCHE_MIN_HORAS} horas antes de la cita (validez{' '}
          {PARCHE_VALIDEZ_DIAS} días).
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Fecha de aplicación *"
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
          <Input
            label="Hora *"
            type="time"
            value={hora}
            onChange={(e) => setHora(e.target.value)}
          />
        </div>
        <div>
          <span className="block text-secundario text-tinta mb-1.5">Resultado de la lectura</span>
          <div
            role="group"
            aria-label="Resultado de la lectura"
            className="grid grid-cols-2 gap-1 p-1 rounded-control bg-neutro"
          >
            {([
              { v: 'negativo' as const, label: 'Sin reacción (negativo)' },
              { v: 'positivo' as const, label: 'Con reacción (positivo)' },
            ]).map(({ v, label }) => {
              const on = resultado === v;
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setResultado(v)}
                  className={`min-h-[44px] px-2.5 py-2 rounded-control border text-secundario text-center cursor-pointer transition-colors duration-150 ${
                    on
                      ? 'bg-lienzo border-borde-control text-tinta font-semibold'
                      : 'bg-transparent border-transparent text-tinta-2 font-medium hover:text-tinta'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        {resultado === 'positivo' && (
          <p className={`m-0 ${CLASE_AVISO}`}>
            <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
            <span>
              Con reacción positiva el procedimiento químico queda suspendido: sugiere
              valoración médica al cliente y no apliques el producto.
            </span>
          </p>
        )}
        <Input
          label="Notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          placeholder="Opcional — producto probado, zona, observaciones…"
        />
        <Btn
          variant="primary"
          size="lg"
          fullWidth
          disabled={!fecha || !hora || !resultado || guardando}
          onClick={registrar}
        >
          {guardando ? 'Guardando…' : 'Registrar parche'}
        </Btn>
      </div>
    </Modal>
  );
}

// ── Componente principal ───────────────────────────────────────────────────

export default function SeguridadLegal({
  clienta,
  onClientaChange,
}: {
  clienta: Clienta;
  onClientaChange: (c: Clienta) => void;
}) {
  const [consentimientos, setConsentimientos] = useState<ConsentimientoClienta[]>([]);
  const [pruebas, setPruebas] = useState<PruebaSensibilidad[]>([]);
  const [firmando, setFirmando] = useState<TipoConsentimiento | null>(null);
  const [registrandoParche, setRegistrandoParche] = useState(false);
  const [guardandoFlag, setGuardandoFlag] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [cs, ps] = await Promise.all([
        listarConsentimientos(clienta.id),
        listarPruebasSensibilidad(clienta.id),
      ]);
      setConsentimientos(cs);
      setPruebas(ps);
    } catch (e) {
      console.error('[seguridadLegal.cargar]', e);
    }
  }, [clienta.id]);

  useEffect(() => { recargar(); }, [recargar]);

  const toggleFlag = async (campo: 'nuevaEnColor' | 'cambioMarcaQuimica') => {
    setGuardandoFlag(campo);
    try {
      const updated: Clienta = { ...clienta, [campo]: !clienta[campo] };
      await updateClienta(updated);
      onClientaChange(updated);
    } catch (e) {
      console.error('[seguridadLegal.flag]', e);
      showToast('No se pudo guardar el cambio', 'error');
    } finally {
      setGuardandoFlag(null);
    }
  };

  const marcada = !!clienta.nuevaEnColor || !!clienta.cambioMarcaQuimica;

  return (
    <>
      {/* ── Consentimientos ─────────────────────────────────────────────── */}
      <section className={`${CLASE_TARJETA} p-4 sm:p-5`} aria-labelledby="seguridad-consentimientos">
        <h2
          id="seguridad-consentimientos"
          className="m-0 mb-1 inline-flex items-center gap-2 text-subtitulo text-tinta"
        >
          <ShieldCheck size={18} aria-hidden="true" />
          Consentimientos digitales
        </h2>
        <ul className="m-0 p-0 list-none">
          {(Object.keys(DOCS) as TipoConsentimiento[]).map((tipo) => {
            const vigente = tieneConsentimientoVigente(consentimientos, tipo);
            const ultima = consentimientos.find((c) => c.tipo === tipo);
            return (
              <li
                key={tipo}
                className="min-h-16 py-3 flex items-center gap-2 border-b border-borde last:border-b-0"
              >
                <div className="flex-1 min-w-0">
                  <p className="m-0 text-secundario font-semibold text-tinta">
                    {DOCS[tipo].titulo}
                  </p>
                  <p className="m-0 mt-0.5 text-leyenda text-tinta-2 tabular-nums">
                    {vigente && ultima
                      ? `Firmado por ${ultima.nombreFirmante} · ${fechaCorta(ultima.firmadoAt)} · v. ${ultima.versionAceptada}`
                      : ultima
                        ? `Firma de versión anterior (${ultima.versionAceptada}) — se requiere re-firma`
                        : 'Sin firma registrada'}
                  </p>
                </div>
                <Link
                  href={DOCS[tipo].href}
                  aria-label={`Ver documento: ${DOCS[tipo].titulo}`}
                  className="w-11 h-11 shrink-0 rounded-control inline-flex items-center justify-center text-tinta-2 hover:text-tinta hover:bg-neutro transition-colors"
                >
                  <ExternalLink size={16} aria-hidden="true" />
                </Link>
                {vigente ? (
                  <ChipAire tono="exito" icono={CircleCheck}>
                    Vigente
                  </ChipAire>
                ) : (
                  <Btn variant="soft" size="sm" onClick={() => setFirmando(tipo)}>
                    Firmar
                  </Btn>
                )}
              </li>
            );
          })}
        </ul>
        <p className="m-0 mt-2 text-leyenda text-tinta-2">
          El registro fotográfico de evolución requiere el consentimiento de imágenes vigente, y los procedimientos de decoloración requieren el consentimiento químico firmado.
        </p>
      </section>

      {/* ── Seguridad química ───────────────────────────────────────────── */}
      <section className={`${CLASE_TARJETA} p-4 sm:p-5`} aria-labelledby="seguridad-quimica">
        <h2
          id="seguridad-quimica"
          className="m-0 mb-3 inline-flex items-center gap-2 text-subtitulo text-tinta"
        >
          <FlaskConical size={18} aria-hidden="true" />
          Seguridad química
        </h2>

        <div className="flex flex-col gap-2">
          {([
            { campo: 'nuevaEnColor' as const, label: 'Primera vez en color', sub: 'Primer servicio de color en el estudio' },
            { campo: 'cambioMarcaQuimica' as const, label: 'Cambio de marca química', sub: 'Se cambió la marca del producto químico' },
          ]).map(({ campo, label, sub }) => {
            const on = !!clienta[campo];
            const guardando = guardandoFlag === campo;
            return (
              <button
                key={campo}
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => toggleFlag(campo)}
                disabled={guardando}
                aria-disabled={guardando}
                className={`w-full min-h-[56px] px-3.5 py-2.5 rounded-control border border-borde-control bg-lienzo hover:bg-bento flex items-center gap-3 text-left cursor-pointer transition-colors ${CLASE_DESHABILITADO}`}
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-secundario font-semibold text-tinta">{label}</span>
                  <span className="block text-leyenda text-tinta-2 mt-0.5">{sub}</span>
                </span>
                <span aria-hidden="true" className={clasePistaInterruptor(on, guardando)}>
                  <span className={clasePerillaInterruptor(on)} />
                </span>
              </button>
            );
          })}
        </div>

        {marcada && (
          <div className={`mt-3 ${CLASE_AVISO}`}>
            <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
            <p className="m-0">
              Los servicios de color para este cliente requieren una prueba de
              sensibilidad negativa aplicada al menos {PARCHE_MIN_HORAS} h antes
              de la cita. La agenda bloquea la confirmación sin ese registro.
            </p>
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-borde">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="m-0 text-secundario font-semibold text-tinta">Pruebas de sensibilidad</h3>
            <Btn
              variant="soft"
              size="sm"
              icon={<Plus size={16} aria-hidden="true" />}
              onClick={() => setRegistrandoParche(true)}
            >
              Registrar parche
            </Btn>
          </div>
          {pruebas.length === 0 ? (
            <p className="m-0 text-secundario text-tinta-2">Sin pruebas registradas.</p>
          ) : (
            <ul className="m-0 p-0 list-none flex flex-col gap-2">
              {pruebas.slice(0, 5).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 text-secundario text-tinta">
                  {p.resultado === 'negativo' ? (
                    <ChipAire tono="exito" icono={CircleCheck}>
                      Sin reacción
                    </ChipAire>
                  ) : (
                    <ChipAire tono="aviso" icono={TriangleAlert}>
                      Con reacción
                    </ChipAire>
                  )}
                  <span className="text-tinta-2 tabular-nums">{fechaHora(p.aplicadoAt)}</span>
                  {p.notas && (
                    <span className="min-w-0 text-tinta-2 truncate">· {p.notas}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {firmando && (
        <ModalFirmaConsentimiento
          tipo={firmando}
          clientaId={clienta.id}
          clientaNombre={clienta.nombre}
          onClose={() => setFirmando(null)}
          onFirmado={recargar}
        />
      )}
      {registrandoParche && (
        <ModalParche
          clienta={clienta}
          onClose={() => setRegistrandoParche(false)}
          onRegistrado={recargar}
        />
      )}
    </>
  );
}
