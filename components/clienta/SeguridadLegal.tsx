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
  ShieldCheck, ShieldAlert, FlaskConical, ExternalLink, Plus,
} from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Input from '@/components/ui/Input';
import { Btn, Chip } from '@/components/v2';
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
  return new Date(iso).toLocaleDateString('es-ES', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA_HORARIA_NEGOCIO,
  });
}

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', {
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          Parche cutáneo en la nuca baja. El servicio de color solo se puede
          confirmar con un resultado <strong>sin reacción</strong> aplicado al
          menos {PARCHE_MIN_HORAS} horas antes de la cita (validez{' '}
          {PARCHE_VALIDEZ_DIAS} días).
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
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
          <p className="v-caps" style={{ marginBottom: 8 }}>Resultado de la lectura</p>
          <div style={{ display: 'flex', gap: 6 }}>
            {([
              { v: 'negativo' as const, label: 'Sin reacción (negativo)' },
              { v: 'positivo' as const, label: 'Con reacción (positivo)' },
            ]).map(({ v, label }) => {
              const on = resultado === v;
              const esAlerta = v === 'positivo';
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setResultado(v)}
                  style={{
                    flex: 1,
                    padding: '10px 8px',
                    borderRadius: 12,
                    fontSize: 12,
                    fontWeight: 600,
                    fontFamily: 'var(--font-sans)',
                    background: on
                      ? esAlerta ? '#FEF2F2' : '#F4F4F5'
                      : '#FFFFFF',
                    color: on
                      ? esAlerta ? '#DC2626' : '#111111'
                      : '#52525B',
                    border: `1px solid ${
                      on
                        ? esAlerta ? 'rgba(220,38,38,0.35)' : '#111111'
                        : '#E4E4E7'
                    }`,
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        {resultado === 'positivo' && (
          <p
            style={{
              margin: 0, padding: '10px 12px', borderRadius: 12,
              background: '#FEF2F2', border: '1px solid rgba(220,38,38,0.2)',
              fontSize: 11.5, color: '#DC2626', lineHeight: 1.45,
            }}
          >
            Con reacción positiva el procedimiento químico queda suspendido: sugiere
            valoración médica al cliente y no apliques el producto.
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
      <article className="v-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <ShieldCheck size={14} style={{ color: 'var(--primary)' }} />
          <div className="v-caps">Consentimientos digitales</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {(Object.keys(DOCS) as TipoConsentimiento[]).map((tipo) => {
            const vigente = tieneConsentimientoVigente(consentimientos, tipo);
            const ultima = consentimientos.find((c) => c.tipo === tipo);
            return (
              <div
                key={tipo}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  paddingBottom: 10,
                  borderBottom: '1px solid var(--border-soft)',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, color: 'var(--text-main)', fontWeight: 600 }}>
                    {DOCS[tipo].titulo}
                    <Link
                      href={DOCS[tipo].href}
                      aria-label={`Ver documento: ${DOCS[tipo].titulo}`}
                      style={{ marginLeft: 6, color: 'var(--text-tertiary)', verticalAlign: 'middle' }}
                    >
                      <ExternalLink size={11} style={{ display: 'inline' }} />
                    </Link>
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)', marginTop: 2 }}>
                    {vigente && ultima
                      ? `Firmado por ${ultima.nombreFirmante} · ${fechaCorta(ultima.firmadoAt)} · v. ${ultima.versionAceptada}`
                      : ultima
                        ? `Firma de versión anterior (${ultima.versionAceptada}) — se requiere re-firma`
                        : 'Sin firma registrada'}
                  </div>
                </div>
                {vigente ? (
                  <Chip tone="green" dot>Vigente</Chip>
                ) : (
                  <Btn variant="soft" size="sm" onClick={() => setFirmando(tipo)}>
                    Firmar
                  </Btn>
                )}
              </div>
            );
          })}
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 10.5, color: 'var(--text-tertiary)', lineHeight: 1.45 }}>
          El registro fotográfico de evolución requiere el consentimiento de imágenes vigente, y los procedimientos de decoloración requieren el consentimiento químico firmado.
        </p>
      </article>

      {/* ── Seguridad química ───────────────────────────────────────────── */}
      <article className="v-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <FlaskConical size={14} style={{ color: '#111111' }} />
          <div className="v-caps">Seguridad química</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {([
            { campo: 'nuevaEnColor' as const, label: 'Primera vez en color', sub: 'Primer servicio de color en el estudio' },
            { campo: 'cambioMarcaQuimica' as const, label: 'Cambio de marca química', sub: 'Se cambió la marca del producto químico' },
          ]).map(({ campo, label, sub }) => {
            const on = !!clienta[campo];
            return (
              <button
                key={campo}
                type="button"
                onClick={() => toggleFlag(campo)}
                disabled={guardandoFlag === campo}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 12px', borderRadius: 12, textAlign: 'left',
                  background: on ? '#F4F4F5' : '#FFFFFF',
                  border: `1px solid ${on ? '#111111' : '#E4E4E7'}`,
                  cursor: 'pointer',
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: '#111111' }}>
                    {label}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#71717A', marginTop: 1 }}>{sub}</div>
                </div>
                <span
                  aria-hidden
                  style={{
                    width: 34, height: 20, borderRadius: 999, position: 'relative',
                    background: on ? '#111111' : '#E4E4E7',
                    transition: 'background 0.15s ease', flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      position: 'absolute', top: 2, left: on ? 16 : 2,
                      width: 16, height: 16, borderRadius: '50%',
                      background: '#fff', transition: 'left 0.15s ease',
                    }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        {marcada && (
          <div
            style={{
              display: 'flex', gap: 8, alignItems: 'flex-start',
              margin: '10px 0 0', padding: '10px 12px', borderRadius: 12,
              background: '#FFFBEB',
              border: '1px solid rgba(180, 83, 9, 0.25)',
            }}
          >
            <ShieldAlert size={14} style={{ color: '#B45309', flexShrink: 0, marginTop: 1 }} />
            <p style={{ margin: 0, fontSize: 11, color: '#B45309', lineHeight: 1.45 }}>
              Los servicios de color para este cliente requieren una prueba de
              sensibilidad negativa aplicada al menos {PARCHE_MIN_HORAS} h antes
              de la cita. La agenda bloquea la confirmación sin ese registro.
            </p>
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="v-caps">Pruebas de sensibilidad</span>
            <Btn
              variant="soft"
              size="sm"
              icon={<Plus size={12} />}
              onClick={() => setRegistrandoParche(true)}
            >
              Registrar parche
            </Btn>
          </div>
          {pruebas.length === 0 ? (
            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-tertiary)' }}>
              Sin pruebas registradas.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {pruebas.slice(0, 5).map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    fontSize: 11.5, color: 'var(--text-main)',
                  }}
                >
                  <Chip tone={p.resultado === 'negativo' ? 'green' : 'gold'}>
                    {p.resultado === 'negativo' ? 'Sin reacción' : 'Con reacción'}
                  </Chip>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--text-secondary)' }}>
                    {fechaHora(p.aplicadoAt)}
                  </span>
                  {p.notas && (
                    <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      · {p.notas}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </article>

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
