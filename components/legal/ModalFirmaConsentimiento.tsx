'use client';
// Modal de firma digital de consentimientos por clienta (validación técnica
// 6.P3): muestra el documento completo (placeholder hasta el texto
// definitivo), exige el nombre completo tecleado + checkbox, y registra la
// firma con timestamp y versión en consentimientos_clienta.
// Se usa desde la ficha de la clienta y desde el gate de cámara del wizard.

import React, { useState } from 'react';
import { Check, TriangleAlert } from 'lucide-react';
import { CLASE_AVISO } from '@/components/aire/clases';
import Modal from '@/components/ui/Modal';
import Input from '@/components/ui/Input';
import { Btn } from '@/components/v2';
import { showToast } from '@/lib/toast';
import { CONSENTIMIENTO_VERSIONES, TipoConsentimiento } from '@/lib/legal';
import { firmarConsentimiento } from '@/lib/consentimientos';
import {
  ContenidoConsentimientoQuimico,
  ContenidoConsentimientoImagenes,
} from '@/components/legal/ConsentimientoContenido';

export const TITULOS_CONSENTIMIENTO: Record<TipoConsentimiento, string> = {
  consentimiento_quimico: 'Servicios químicos',
  consentimiento_imagenes: 'Imágenes y datos de salud',
};

export default function ModalFirmaConsentimiento({
  tipo, clientaId, clientaNombre, onClose, onFirmado,
}: {
  tipo: TipoConsentimiento;
  clientaId: string;
  clientaNombre: string;
  onClose: () => void;
  onFirmado: () => void;
}) {
  const [nombre, setNombre] = useState('');
  const [acepta, setAcepta] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const firmar = async () => {
    if (nombre.trim().length < 5 || !acepta) return;
    setGuardando(true);
    try {
      await firmarConsentimiento({ clientaId, tipo, nombreFirmante: nombre });
      showToast('Consentimiento firmado', 'success');
      onFirmado();
      onClose();
    } catch (e) {
      console.error('[consentimientos.firmar]', e);
      showToast('No se pudo registrar la firma. Intenta de nuevo.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Consentimiento · ${TITULOS_CONSENTIMIENTO[tipo]}`} size="lg">
      <div className="flex flex-col gap-4">
        <div role="note" className={CLASE_AVISO}>
          <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
          <p className="m-0">
            <strong className="font-semibold">Documento en revisión jurídica.</strong> Revisa las
            condiciones completas antes de registrar la firma. Versión:{' '}
            <code className="font-mono">{CONSENTIMIENTO_VERSIONES[tipo]}</code>
          </p>
        </div>

        <div className="max-h-[260px] overflow-y-auto border border-borde rounded-tarjeta">
          <div className="p-3">
            {tipo === 'consentimiento_quimico'
              ? <ContenidoConsentimientoQuimico />
              : <ContenidoConsentimientoImagenes />}
          </div>
        </div>

        <Input
          label="Nombre completo del cliente (firma digital) *"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder={clientaNombre}
        />

        <label className="min-h-[44px] flex items-start gap-3 text-secundario text-tinta cursor-pointer">
          <input
            type="checkbox"
            checked={acepta}
            onChange={(e) => setAcepta(e.target.checked)}
            className="mt-0.5 w-5 h-5 shrink-0 accent-tinta cursor-pointer"
          />
          <span>
            El cliente declara haber leído y aceptado este documento (versión{' '}
            {CONSENTIMIENTO_VERSIONES[tipo]}). La firma queda registrada con
            fecha y hora en su historial.
          </span>
        </label>

        <Btn
          variant="primary"
          size="lg"
          fullWidth
          disabled={nombre.trim().length < 5 || !acepta || guardando}
          onClick={firmar}
          icon={guardando ? undefined : <Check size={18} aria-hidden="true" />}
        >
          {guardando ? 'Registrando…' : 'Registrar firma'}
        </Btn>
      </div>
    </Modal>
  );
}
