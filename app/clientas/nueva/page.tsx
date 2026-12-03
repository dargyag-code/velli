'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Calculator, Check, CircleAlert, FileText, ShieldAlert } from 'lucide-react';
import VelvetTopHeader from '@/components/v2/VelvetTopHeader';
import Input from '@/components/ui/Input';
import {
  CLASE_BENTO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_BOTON_SECUNDARIO_BLOQUE,
  CLASE_ETIQUETA_CAMPO,
  CLASE_TITULO_SECCION,
  claseSegmento,
} from '@/components/aire/clases';
import { createClienta } from '@/lib/db';
import { useVerticalPacks } from '@/lib/flags/useVerticalPacks';
import { Clienta } from '@/lib/types';
import { generateId, todayISO } from '@/lib/utils';
import { showToast } from '@/lib/toast';
import { friendlyError } from '@/lib/errors';
import { obtenerOrganizacionActivaPanel, type OrganizacionPanelResumen } from '@/lib/vitrina';

const MENSAJE_NOMBRE_OBLIGATORIO = 'El nombre del cliente es obligatorio';

export default function NuevaClientaPage() {
  const router = useRouter();
  const [orgActiva, setOrgActiva] = useState<OrganizacionPanelResumen | null | undefined>(
    undefined
  );
  const { hairClinical, etiquetaWorkspace } = useVerticalPacks(orgActiva);

  const [nombre, setNombre] = useState('');
  const [edad, setEdad] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');

  // Datos de salud capilar (hair_studio) o sensibilidades y notas (todas las verticales)
  const [nivelEstres, setNivelEstres] = useState<'bajo' | 'medio' | 'alto' | ''>('');
  const [embarazo, setEmbarazo] = useState(false);
  const [alergias, setAlergias] = useState('');
  const [condicionesMedicas, setCondicionesMedicas] = useState('');
  const [medicamentos, setMedicamentos] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorNombre, setErrorNombre] = useState('');
  const [errorGuardado, setErrorGuardado] = useState('');

  useEffect(() => {
    obtenerOrganizacionActivaPanel()
      .then((org) => setOrgActiva(org))
      .catch(() => setOrgActiva(null));
  }, []);

  const guardarClienta = async (irDirectoACotizar: boolean) => {
    if (!nombre.trim()) {
      setErrorNombre(MENSAJE_NOMBRE_OBLIGATORIO);
      return;
    }
    setErrorNombre('');
    setErrorGuardado('');
    setSaving(true);
    try {
      const nueva: Clienta = {
        id: generateId(),
        nombre: nombre.trim(),
        edad: parseInt(edad, 10) || 0,
        telefono: telefono.trim(),
        email: email.trim() || undefined,
        fechaRegistro: todayISO(),
        nivelEstres: hairClinical.packActivo && nivelEstres ? nivelEstres : undefined,
        embarazo: hairClinical.packActivo && embarazo ? true : undefined,
        alergias: alergias.trim() || undefined,
        condicionesMedicas: condicionesMedicas.trim() || undefined,
        medicamentos: medicamentos.trim() || undefined,
        totalVisitas: 0,
      };

      await createClienta(nueva);
      showToast('Cliente registrado en tu estudio', 'success');
      if (irDirectoACotizar) {
        router.push(`/?clientaId=${nueva.id}`);
      } else {
        router.push(`/clientas/${nueva.id}`);
      }
    } catch (e) {
      console.error('[clientas.create]', e);
      setErrorGuardado(friendlyError(e));
      showToast('No se pudo guardar el cliente', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-lienzo text-tinta pb-16">
      {/* «Guardar y cotizar» es la acción coral de la vista: la cabecera va en secundario. */}
      <VelvetTopHeader
        rolOrganizacion={orgActiva?.role ?? null}
        verticalOrganizacion={orgActiva?.vertical ?? null}
        verticalesActivasOrganizacion={orgActiva?.verticalesActivas}
        accionPrimariaEnPagina
      />

      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 space-y-5">
        {/* Cabecera contextual */}
        <div className="flex items-start gap-2">
          <Link
            href="/clientas"
            aria-label="Volver a clientes"
            className="w-11 h-11 -ml-2 shrink-0 rounded-control inline-flex items-center justify-center text-tinta hover:bg-neutro transition-colors no-underline"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <h1 className="m-0 text-titulo-pagina text-tinta">Nuevo cliente</h1>
            <p className="m-0 mt-1 text-secundario text-tinta-2">
              {hairClinical.packActivo
                ? 'Datos de contacto y salud capilar'
                : 'Datos de contacto y notas'}
            </p>
          </div>
        </div>

        {/* ── 1. Datos de contacto ──────────────────────────────────────── */}
        <section className={`${CLASE_BENTO} space-y-4`} aria-labelledby="nueva-contacto">
          <h2 id="nueva-contacto" className={CLASE_TITULO_SECCION}>
            Datos de contacto
          </h2>

          <Input
            id="nueva-nombre"
            label="Nombre completo"
            required
            autoComplete="name"
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value);
              if (errorNombre && e.target.value.trim()) setErrorNombre('');
            }}
            placeholder="Ej. Valentina Gómez / Andrés Mejía"
            error={errorNombre || undefined}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="nueva-telefono"
              label="WhatsApp / Celular"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="+57 300 123 4567"
              className="tabular-nums"
            />
            <Input
              id="nueva-edad"
              label="Edad (opcional)"
              type="number"
              inputMode="numeric"
              min={0}
              max={120}
              value={edad}
              onChange={(e) => setEdad(e.target.value)}
              placeholder="Años"
              className="tabular-nums"
            />
          </div>

          <Input
            id="nueva-email"
            label="Correo electrónico (opcional)"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="cliente@ejemplo.co"
          />
        </section>

        {/* ── 2. Bloque clínico capilar (solo hair_studio) vs. Sensibilidades y Notas (todas) ── */}
        {hairClinical.packActivo ? (
          <section className={`${CLASE_BENTO} space-y-4`} aria-labelledby="nueva-salud">
            <div className="flex items-start gap-2.5">
              <ShieldAlert size={20} aria-hidden="true" className="text-tinta shrink-0 mt-0.5" />
              <div>
                <h2 id="nueva-salud" className={CLASE_TITULO_SECCION}>
                  Antecedentes y salud capilar
                </h2>
                <p className="m-0 mt-0.5 text-secundario text-tinta-2">
                  Se sincronizan automáticamente al cotizar procedimientos químicos.
                </p>
              </div>
            </div>

            <div>
              <span id="nueva-embarazo" className={CLASE_ETIQUETA_CAMPO}>
                ¿Embarazo o lactancia?
              </span>
              <div
                role="group"
                aria-labelledby="nueva-embarazo"
                className="grid grid-cols-2 gap-1 p-1 rounded-control bg-neutro"
              >
                {(
                  [
                    { v: false, label: 'No' },
                    { v: true, label: 'Sí' },
                  ] as const
                ).map(({ v, label }) => {
                  const activo = embarazo === v;
                  return (
                    <button
                      key={String(v)}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => setEmbarazo(v)}
                      className={claseSegmento(activo)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span id="nueva-estres" className={CLASE_ETIQUETA_CAMPO}>
                Nivel de estrés reportado
              </span>
              <div
                role="group"
                aria-labelledby="nueva-estres"
                className="grid grid-cols-3 gap-1 p-1 rounded-control bg-neutro"
              >
                {(['bajo', 'medio', 'alto'] as const).map((nivel) => {
                  const activo = nivelEstres === nivel;
                  return (
                    <button
                      key={nivel}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => setNivelEstres(activo ? '' : nivel)}
                      className={claseSegmento(activo)}
                    >
                      {nivel.charAt(0).toUpperCase() + nivel.slice(1)}
                    </button>
                  );
                })}
              </div>
            </div>

            <Input
              id="nueva-alergias"
              label="Alergias o sensibilidad química"
              value={alergias}
              onChange={(e) => setAlergias(e.target.value)}
              placeholder="Opcional — ej. PPD, amoníaco, persulfatos…"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="nueva-condiciones"
                label="Condiciones relevantes"
                value={condicionesMedicas}
                onChange={(e) => setCondicionesMedicas(e.target.value)}
                placeholder="Dermatitis, sensibilidad, etc."
              />
              <Input
                id="nueva-medicamentos"
                label="Medicamentos o notas adicionales"
                value={medicamentos}
                onChange={(e) => setMedicamentos(e.target.value)}
                placeholder="Opcional"
              />
            </div>
          </section>
        ) : (
          <section className={`${CLASE_BENTO} space-y-4`} aria-labelledby="nueva-notas">
            <div className="flex items-start gap-2.5">
              <FileText size={20} aria-hidden="true" className="text-tinta shrink-0 mt-0.5" />
              <div>
                <h2 id="nueva-notas" className={CLASE_TITULO_SECCION}>
                  Sensibilidades, alergias y notas del servicio
                </h2>
                <p className="m-0 mt-0.5 text-secundario text-tinta-2">
                  Registra preferencias, sensibilidades de piel o cuidados especiales para futuras visitas.
                </p>
              </div>
            </div>

            <Input
              id="nueva-alergias"
              label="Sensibilidades o alergias conocidas"
              value={alergias}
              onChange={(e) => setAlergias(e.target.value)}
              placeholder="Opcional — ej. acrilatos, látex, adhesivos, fragancias…"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="nueva-condiciones"
                label="Antecedentes o cuidados especiales"
                value={condicionesMedicas}
                onChange={(e) => setCondicionesMedicas(e.target.value)}
                placeholder="Piel sensible, rosácea, etc."
              />
              <Input
                id="nueva-medicamentos"
                label="Preferencias y notas del servicio"
                value={medicamentos}
                onChange={(e) => setMedicamentos(e.target.value)}
                placeholder="Tono favorito, acabado, presión…"
              />
            </div>
          </section>
        )}

        {errorGuardado && (
          <div
            role="alert"
            className="rounded-tarjeta bg-error-50 text-error p-3.5 flex items-start gap-2.5 text-secundario"
          >
            <CircleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
            <p className="m-0 font-semibold">{errorGuardado}</p>
          </div>
        )}

        {/* ── Acciones de guardado: una sola acción coral ─────────────────── */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            disabled={saving}
            aria-disabled={saving}
            onClick={() => guardarClienta(true)}
            className={`sm:flex-1 ${CLASE_BOTON_PRIMARIO_BLOQUE}`}
          >
            <Calculator size={18} aria-hidden="true" />
            <span>
              {saving
                ? 'Guardando…'
                : `Guardar y cotizar en ${etiquetaWorkspace.enMinuscula}`}
            </span>
          </button>

          <button
            type="button"
            disabled={saving}
            aria-disabled={saving}
            onClick={() => guardarClienta(false)}
            className={`sm:w-auto ${CLASE_BOTON_SECUNDARIO_BLOQUE}`}
          >
            <Check size={18} aria-hidden="true" />
            <span>Solo guardar ficha</span>
          </button>
        </div>
      </main>
    </div>
  );
}
