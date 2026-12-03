'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Brush,
  Check,
  CircleCheck,
  Eye,
  FlaskConical,
  Hand,
  Leaf,
  MessageCircle,
  Ruler,
  Scissors,
  ShieldCheck,
  Sparkles,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BENTO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_BOTON_SECUNDARIO,
  CLASE_DESHABILITADO,
  CLASE_ETIQUETA_CAMPO,
  CLASE_TARJETA,
} from '@/components/aire/clases';
import { VeliWordmark } from '@/components/v2/VeliWordmark';
import { createClient } from '@/lib/supabase/client';
import { getProfile, updateProfile, COLOR_VELLI } from '@/lib/profile';
import type { VerticalSalon } from '@/lib/flags/verticales';
import {
  actualizarContextoOrganizacionCliente,
  obtenerContextoOrganizacionActivaCliente,
  sincronizarIdentidadEstudioCliente,
} from '@/lib/organizations';
import {
  formatearPrecioCop,
  listarPlantillasVigentes,
  listarServiciosSalon,
  sembrarBaseFinancieraSalon,
} from '@/lib/cotizador';
import {
  LISTA_ESPECIALIDADES,
  activarEspecialidad,
  desactivarEspecialidad,
} from '@/lib/especialidades';
import {
  crearServicioCatalogo,
  especialidadItemCatalogo,
  publicarPlantillaCatalogo,
} from '@/lib/hibridos/menuCatalogo';
import { showToast } from '@/lib/toast';
import { registrarEvento } from '@/lib/funnel';
import { obtenerPackPopularPorVertical } from '@/lib/catalogos/catalogoMaestroColombia';
import {
  CIUDADES_COLOMBIA,
  calcularPrecioContextualColombia,
  inferirCodigoCiudadColombia,
  type CodigoCiudadColombia,
  type SegmentoMercadoColombia,
} from '@/lib/catalogos/referenciasMercadoColombia';
import {
  GUIA_MEDICION_POR_VERTICAL,
  NIVELES_PRECISION_VELI,
} from '@/lib/datos/culturaDatos';
import SelectorCatalogoColombia, {
  mapearCategoriaCatalogoADb,
  type ItemCatalogoSeleccionado,
} from '@/components/catalogos/SelectorCatalogoColombia';

/** Set funcional neutro en género para las 5 verticales (DESIGN.md §1 y §6.2). */
const ICONOS_VERTICAL_ONBOARDING: Readonly<Record<VerticalSalon, LucideIcon>> = {
  hair_studio: Scissors,
  barber_studio: Brush,
  nail_bar: Hand,
  spa_estetica: Leaf,
  beauty_lounge: Eye,
};

const CLASE_INPUT_ONBOARDING =
  'w-full h-12 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2 transition-colors disabled:bg-bento disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed';

const CIRCUNFERENCIA_ANILLO = 125.6; // 2 * π * 20

function construirSeleccionPopularPorDefecto(
  verticales: readonly VerticalSalon[],
  cityCode: CodigoCiudadColombia,
  segmento: SegmentoMercadoColombia
): ItemCatalogoSeleccionado[] {
  return verticales
    .flatMap((vertical) => obtenerPackPopularPorVertical(vertical))
    .filter((p) => p.veli_guardrail_action !== 'restrict_require_reps_health_license')
    .map((proc) => {
      const ref = calcularPrecioContextualColombia({
        procedimiento: proc,
        cityCode,
        segmento,
      });
      return {
        id: proc.id,
        nombre: proc.nombre,
        especialidad: proc.vertical,
        categoriaDb: mapearCategoriaCatalogoADb(proc),
        precioBaseCop: ref.precioSugeridoCop,
        duracionMin: proc.duracion_min,
        usaSinBascula: proc.usa_sin_bascula,
        gramosBase: proc.gramos_base_sugeridos,
        unidadBase: proc.unidad_base,
        esPrecioDesde: proc.es_precio_desde,
        cicloRetornoDias: proc.ciclo_retorno_dias,
        costTrackingMode: proc.cost_tracking_mode,
      };
    });
}

export default function OnboardingExpressPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);

  // Paso 1 · Identidad, Ciudad y Canal de Cierre
  const [orgId, setOrgId] = useState<string | null>(null);
  const [orgSlugActual, setOrgSlugActual] = useState<string | null>(null);
  const [nombreSalon, setNombreSalon] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [whatsapp, setWhatsapp] = useState('');

  // Paso 2 · Contexto de Mercado Colombia y Menú Inicial
  // `vertical` es la especialidad principal; `verticalesActivas`, todas las
  // del estudio (#24); `verticalExplorada`, la pestaña abierta del catálogo.
  const [vertical, setVertical] = useState<VerticalSalon>('hair_studio');
  const [verticalesActivas, setVerticalesActivas] = useState<VerticalSalon[]>(['hair_studio']);
  const [verticalExplorada, setVerticalExplorada] = useState<VerticalSalon>('hair_studio');
  const [cityCode, setCityCode] = useState<CodigoCiudadColombia>('BOG');
  const [segmento, setSegmento] = useState<SegmentoMercadoColombia>('estandar');
  const [serviciosSeleccionados, setServiciosSeleccionados] = useState<
    ItemCatalogoSeleccionado[]
  >(() => construirSeleccionPopularPorDefecto(['hair_studio'], 'BOG', 'estandar'));

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      getProfile(),
      obtenerContextoOrganizacionActivaCliente(supabase).catch(() => null),
    ])
      .then(([p, orgCtx]) => {
        if (!p) {
          router.replace('/auth/login');
          return;
        }
        if (p.onboardingCompleted) {
          router.replace('/');
          return;
        }
        setNombreSalon(p.nombreSalon ?? '');
        const ciudadInicial = p.ciudad ?? orgCtx?.city ?? '';
        setCiudad(ciudadInicial);
        setWhatsapp(p.telefono ?? '');

        const codInferido = inferirCodigoCiudadColombia(ciudadInicial);
        setCityCode(codInferido);

        if (orgCtx) {
          if (orgCtx.role && orgCtx.role !== 'owner') {
            router.replace('/');
            return;
          }
          setOrgId(orgCtx.organizationId);
          setOrgSlugActual(orgCtx.slug || null);
          const activasIniciales = orgCtx.verticalesActivas ?? [orgCtx.vertical];
          setVertical(orgCtx.vertical);
          setVerticalesActivas(activasIniciales);
          setVerticalExplorada(orgCtx.vertical);
          setServiciosSeleccionados(
            construirSeleccionPopularPorDefecto(activasIniciales, codInferido, 'estandar')
          );
        }
        setChecking(false);
      })
      .catch(() => {
        setChecking(false);
      });
  }, [router]);

  const handleSelectionChange = useCallback((items: ItemCatalogoSeleccionado[]) => {
    setServiciosSeleccionados(items);
  }, []);

  const handleCambiarCityCodeEnSelector = useCallback((nuevoCode: CodigoCiudadColombia) => {
    setCityCode(nuevoCode);
    const encontrada = CIUDADES_COLOMBIA.find((c) => c.code === nuevoCode);
    if (encontrada && nuevoCode !== 'OTRA') {
      setCiudad(encontrada.nombre);
    }
  }, []);

  /** Activa o quita una especialidad del estudio; siempre queda al menos una (#24). */
  const alternarEspecialidadOnboarding = (especialidad: VerticalSalon) => {
    if (verticalesActivas.includes(especialidad)) {
      const resultado = desactivarEspecialidad({ vertical, verticalesActivas }, especialidad);
      if (!resultado) return;
      setVertical(resultado.vertical);
      setVerticalesActivas(resultado.verticalesActivas);
      if (verticalExplorada === especialidad) setVerticalExplorada(resultado.vertical);
      if (paso === 1) {
        setServiciosSeleccionados(
          construirSeleccionPopularPorDefecto(resultado.verticalesActivas, cityCode, segmento)
        );
      }
      return;
    }
    const resultado = activarEspecialidad({ vertical, verticalesActivas }, especialidad);
    setVerticalesActivas(resultado.verticalesActivas);
    setVerticalExplorada(especialidad);
    if (paso === 1) {
      setServiciosSeleccionados(
        construirSeleccionPopularPorDefecto(resultado.verticalesActivas, cityCode, segmento)
      );
    }
  };

  const persistirOrganizacionVerificada = async (patch: {
    vertical?: VerticalSalon;
    verticalesActivas?: VerticalSalon[];
    city?: string | null;
    name?: string;
    whatsappPhone?: string | null;
  }) => {
    const supabase = createClient();
    let targetOrgId = orgId;
    let slugBase = orgSlugActual;
    if (!targetOrgId) {
      const orgCtx = await obtenerContextoOrganizacionActivaCliente(supabase).catch(() => null);
      if (orgCtx?.organizationId) {
        targetOrgId = orgCtx.organizationId;
        slugBase = orgCtx.slug || null;
        setOrgId(orgCtx.organizationId);
        setOrgSlugActual(orgCtx.slug || null);
      }
    }
    if (!targetOrgId) return;
    await actualizarContextoOrganizacionCliente(supabase, {
      organizationId: targetOrgId,
      ...patch,
    });
    if (patch.name?.trim()) {
      const sync = await sincronizarIdentidadEstudioCliente(supabase, {
        organizationId: targetOrgId,
        displayName: patch.name.trim(),
        city: patch.city,
        whatsappPhone: patch.whatsappPhone,
        vertical: patch.vertical,
        currentSlug: slugBase,
        regenerarSlugSiPlaceholder: true,
      }).catch(() => ({ slugActualizado: undefined }));
      if (sync.slugActualizado) {
        setOrgSlugActual(sync.slugActualizado);
      }
    }
  };

  const persistirMenuCalibrado = async (
    items: ItemCatalogoSeleccionado[],
    verticalActiva: VerticalSalon
  ) => {
    const existentes = await listarServiciosSalon({ soloActivos: false }).catch(() => []);
    const plantillasVigentes = await listarPlantillasVigentes().catch(() => []);
    const conPlantilla = new Set(plantillasVigentes.map((p) => p.servicioId));
    const mapaExistentes = new Map(
      existentes.map((s) => [s.nombre.trim().toLowerCase(), s])
    );

    await Promise.allSettled(
      items.map(async (item, idx) => {
        const clave = item.nombre.trim().toLowerCase();
        // Cada servicio guarda la especialidad de su procedimiento (#24).
        const especialidad = especialidadItemCatalogo(item, verticalActiva);
        let srv = mapaExistentes.get(clave);
        if (!srv) {
          srv = await crearServicioCatalogo(item, {
            orden: existentes.length + idx,
            especialidad,
          });
        }
        if (!conPlantilla.has(srv.id)) {
          await publicarPlantillaCatalogo(srv, item, especialidad);
        }
      })
    );
  };

  const guardarPaso1 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombreSalon.trim()) {
      showToast('Ingresa el nombre de tu estudio para continuar.', 'error');
      return;
    }
    const cod = inferirCodigoCiudadColombia(ciudad);
    setCityCode(cod);

    setSaving(true);
    try {
      await updateProfile({
        nombreSalon: nombreSalon.trim(),
        ciudad: ciudad.trim(),
        telefono: whatsapp.trim(),
        colorPrimario: COLOR_VELLI,
      });
      await persistirOrganizacionVerificada({
        name: nombreSalon.trim(),
        city: ciudad.trim() || null,
        whatsappPhone: whatsapp.trim() || null,
        vertical,
        verticalesActivas,
      });
      setPaso(2);
    } catch (err) {
      console.error('[onboarding.paso1]', err);
      showToast('No se pudo guardar. Revisa tu conexión.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const guardarPaso2 = async () => {
    if (serviciosSeleccionados.length === 0) {
      showToast('Selecciona al menos un servicio para tu menú inicial.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        ciudad: ciudad.trim() || undefined,
        servicios: serviciosSeleccionados.map((s) => s.nombre),
        colorPrimario: COLOR_VELLI,
      });
      await persistirOrganizacionVerificada({
        vertical,
        verticalesActivas,
        city: ciudad.trim() || null,
      });
      setPaso(3);
    } catch (err) {
      console.error('[onboarding.paso2]', err);
      showToast('No se pudieron guardar tus servicios. Revisa tu conexión.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activarSalonYEmpezar = async () => {
    const activos =
      serviciosSeleccionados.length > 0
        ? serviciosSeleccionados
        : construirSeleccionPopularPorDefecto(verticalesActivas, cityCode, segmento);

    setSaving(true);
    try {
      await updateProfile({
        nombreSalon: nombreSalon.trim() || undefined,
        ciudad: ciudad.trim() || undefined,
        telefono: whatsapp.trim() || undefined,
        colorPrimario: COLOR_VELLI,
        servicios: activos.map((s) => s.nombre),
        onboardingCompleted: true,
      });

      await persistirOrganizacionVerificada({
        vertical,
        verticalesActivas,
        city: ciudad.trim() || null,
        ...(nombreSalon.trim() ? { name: nombreSalon.trim() } : {}),
        ...(whatsapp.trim() ? { whatsappPhone: whatsapp.trim() } : {}),
      });

      await Promise.all([
        persistirMenuCalibrado(activos, vertical),
        sembrarBaseFinancieraSalon({ vertical, verticalesActivas }).catch(() => null),
      ]);

      registrarEvento('onboarding_completado');
      router.replace('/');
    } catch (err) {
      console.error('[onboarding.activar]', err);
      showToast('No se pudo finalizar la activación. Revisa tu conexión.', 'error');
      setSaving(false);
    }
  };

  const completarDespues = async () => {
    const respaldo =
      serviciosSeleccionados.length > 0
        ? serviciosSeleccionados
        : construirSeleccionPopularPorDefecto(verticalesActivas, cityCode, segmento);

    setSaving(true);
    try {
      await persistirOrganizacionVerificada({
        vertical,
        verticalesActivas,
        ...(ciudad.trim() ? { city: ciudad.trim() } : {}),
        ...(nombreSalon.trim() ? { name: nombreSalon.trim() } : {}),
        ...(whatsapp.trim() ? { whatsappPhone: whatsapp.trim() } : {}),
      });
      await updateProfile({
        colorPrimario: COLOR_VELLI,
        servicios: respaldo.map((s) => s.nombre),
        onboardingCompleted: true,
      });
      await Promise.all([
        persistirMenuCalibrado(respaldo, vertical),
        sembrarBaseFinancieraSalon({ vertical, verticalesActivas }).catch(() => null),
      ]);
      registrarEvento('onboarding_completado');
      router.replace('/');
    } catch (err) {
      console.error('[onboarding.skip]', err);
      showToast('No se pudo continuar. Revisa tu conexión.', 'error');
      setSaving(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen w-full bg-lienzo text-tinta flex items-center justify-center">
        <span className="text-secundario text-tinta-2">Preparando tu estudio…</span>
      </div>
    );
  }

  const encabezados = {
    1: {
      titulo: 'Prepara tu estudio en tres minutos',
      subtitulo:
        'Cuéntanos cómo se llama tu negocio, qué servicios ofreces y el WhatsApp donde recibirás las confirmaciones de tus clientes.',
    },
    2: {
      titulo: 'Elige tus servicios iniciales',
      subtitulo:
        'Selecciona la especialidad, ciudad y segmento de tu estudio. Precargamos referencias reales de Colombia que puedes ajustar libremente.',
    },
    3: {
      titulo: 'Primeros pasos de tu estudio',
      subtitulo:
        'Dejamos lista tu base de servicios, insumos y comisión para que desde la primera atención conozcas tu ganancia real.',
    },
  }[paso];

  const pasosListos = paso === 2 ? 1 : paso === 3 ? 3 : 0;
  const porcentajeProgreso = paso === 2 ? 67 : paso === 3 ? 100 : 33;
  const offsetAnillo = Number(
    (CIRCUNFERENCIA_ANILLO * (1 - porcentajeProgreso / 100)).toFixed(2)
  );

  return (
    <div className="min-h-screen w-full bg-lienzo text-tinta flex flex-col justify-between pb-10">
      {/* Cabecera minimalista Dirección «Aire» */}
      <header className="bg-lienzo border-b border-borde px-4 sm:px-8 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <VeliWordmark size={24} />

          <div className="flex items-center gap-4">
            <span className="text-leyenda text-tinta-2 tabular-nums">
              Paso {paso} de 3
            </span>
            <button
              type="button"
              onClick={completarDespues}
              disabled={saving}
              aria-disabled={saving}
              className="min-h-[44px] inline-flex items-center px-1 bg-transparent border-0 text-secundario text-tinta underline underline-offset-[3px] cursor-pointer disabled:text-tinta-2 disabled:no-underline disabled:cursor-not-allowed"
            >
              Saltar configuración
            </button>
          </div>
        </div>
      </header>

      <main className="w-full max-w-2xl mx-auto px-4 sm:px-8 pt-6 flex-1 space-y-6">
        {/* Paso 1 · Bienvenida: una sola ilustración (96/120 px) + hero */}
        {paso === 1 ? (
          <div className="flex flex-col items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/illustrations/veli-gato-relajado.svg"
              alt=""
              aria-hidden="true"
              width={120}
              height={113}
              className="w-24 sm:w-[120px] h-auto block select-none fade-in"
            />
            <div className="space-y-1.5">
              <h1 className="m-0 text-titulo-pagina sm:text-display text-tinta text-balance">
                {encabezados.titulo}
              </h1>
              <p className="m-0 text-cuerpo text-tinta-2 text-pretty">
                {encabezados.subtitulo}
              </p>
            </div>
          </div>
        ) : (
          /* Pasos 2 y 3 · Banner de progreso en coral-50 con mascota de 64 px y anillo con pista blanca */
          <div className="space-y-5">
            <section
              aria-label="Progreso de lanzamiento"
              className="rounded-bento bg-coral-50 p-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    paso === 3
                      ? '/illustrations/Gato Veli · Celebrando.svg'
                      : '/illustrations/veli-gato-relajado.svg'
                  }
                  alt=""
                  aria-hidden="true"
                  width={64}
                  height={60}
                  className="w-16 h-auto shrink-0 select-none fade-in"
                />
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-subtitulo text-tinta truncate">
                    {nombreSalon.trim() || 'Tu estudio'}
                  </span>
                  <span className="text-secundario text-tinta-2 tabular-nums">
                    {paso === 3
                      ? '3 de 3 pasos listos para activar'
                      : `${pasosListos} de 3 pasos listos · Servicios iniciales`}
                  </span>
                </div>
              </div>

              <div
                className="relative w-12 h-12 flex items-center justify-center shrink-0"
                role="progressbar"
                aria-valuenow={porcentajeProgreso}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progreso de configuración: ${porcentajeProgreso}%`}
              >
                <svg viewBox="0 0 48 48" className="w-12 h-12 -rotate-90" aria-hidden="true">
                  <circle
                    cx="24"
                    cy="24"
                    r="20"
                    fill="none"
                    stroke="var(--color-lienzo)"
                    className="stroke-lienzo"
                    strokeWidth="4"
                  />
                  <circle
                    cx="24"
                    cy="24"
                    r="20"
                    fill="none"
                    stroke="var(--color-coral)"
                    className="stroke-coral"
                    strokeWidth="4"
                    strokeDasharray={CIRCUNFERENCIA_ANILLO}
                    strokeDashoffset={offsetAnillo}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute text-leyenda text-tinta tabular-nums">
                  {porcentajeProgreso}%
                </span>
              </div>
            </section>

            <div className="space-y-1.5">
              <h1 className="m-0 text-titulo-pagina text-tinta">
                {encabezados.titulo}
              </h1>
              <p className="m-0 text-cuerpo text-tinta-2">
                {encabezados.subtitulo}
              </p>
            </div>
          </div>
        )}

        {paso === 1 && (
          <form onSubmit={guardarPaso1} className="space-y-5">
            <section className={`${CLASE_BENTO} space-y-4`} aria-label="Datos del estudio">
              <div>
                <label htmlFor="onboarding-nombre-estudio" className={CLASE_ETIQUETA_CAMPO}>
                  Nombre de tu estudio *
                </label>
                <input
                  id="onboarding-nombre-estudio"
                  type="text"
                  value={nombreSalon}
                  onChange={(e) => setNombreSalon(e.target.value)}
                  placeholder="Ej. Casa Nativa · Estudio Norte"
                  autoFocus
                  className={CLASE_INPUT_ONBOARDING}
                />
              </div>

              <div>
                <label htmlFor="onboarding-ciudad" className={CLASE_ETIQUETA_CAMPO}>
                  Ciudad en Colombia
                </label>
                <input
                  id="onboarding-ciudad"
                  type="text"
                  value={ciudad}
                  onChange={(e) => setCiudad(e.target.value)}
                  placeholder="Ej. Bogotá, Medellín, Cali, Bucaramanga, Pereira…"
                  className={CLASE_INPUT_ONBOARDING}
                />
              </div>

              <div>
                <label htmlFor="onboarding-whatsapp" className={CLASE_ETIQUETA_CAMPO}>
                  WhatsApp oficial del estudio
                </label>
                <div className="relative">
                  <MessageCircle
                    size={18}
                    aria-hidden="true"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-tinta-2"
                  />
                  <input
                    id="onboarding-whatsapp"
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="+57 300 123 4567"
                    className={`${CLASE_INPUT_ONBOARDING} pl-10 tabular-nums`}
                  />
                </div>
                <div className={`${CLASE_TARJETA} mt-2.5 p-3.5 text-secundario text-tinta-2`}>
                  <strong className="font-semibold text-tinta">
                    Canal directo sin intermediarios:
                  </strong>{' '}
                  Aquí llegarán las reservas desde tu vitrina pública y las cotizaciones aprobadas por tus clientes.
                </div>
              </div>
            </section>

            {/* Selector de las 5 verticales (Bienvenida) */}
            <section className={`${CLASE_BENTO} space-y-3`} aria-label="Especialidades de tu estudio">
              <div className="space-y-1">
                <h2 className="m-0 text-subtitulo text-tinta">
                  Especialidades de tu estudio
                </h2>
                <p className="m-0 text-secundario text-tinta-2">
                  Elige una o varias. Con dos o más, tu espacio de trabajo se llama «Atención» y cada servicio conserva su especialidad.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {LISTA_ESPECIALIDADES.map((esp) => {
                  const activa = verticalesActivas.includes(esp.id);
                  const unica = activa && verticalesActivas.length === 1;
                  const principal = esp.id === vertical && verticalesActivas.length > 1;
                  const IconoVertical = ICONOS_VERTICAL_ONBOARDING[esp.id];
                  return (
                    <button
                      key={esp.id}
                      type="button"
                      aria-pressed={activa}
                      disabled={unica || saving}
                      aria-disabled={unica || saving}
                      title={unica ? 'Debe quedar al menos una especialidad activa' : undefined}
                      onClick={() => alternarEspecialidadOnboarding(esp.id)}
                      className={`h-12 px-3.5 rounded-control border border-borde-control flex items-center justify-between gap-3 text-left transition-colors duration-150 cursor-pointer disabled:cursor-default ${
                        activa
                          ? 'bg-neutro text-tinta text-etiqueta'
                          : 'bg-lienzo hover:bg-bento text-tinta text-secundario'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <IconoVertical
                          size={18}
                          aria-hidden="true"
                          className={activa ? 'text-tinta shrink-0' : 'text-tinta-2 shrink-0'}
                        />
                        <span className="truncate">{esp.nombre}</span>
                        {principal && (
                          <span className="px-2 py-0.5 rounded-full bg-lienzo border border-borde text-leyenda text-tinta shrink-0">
                            Principal
                          </span>
                        )}
                      </span>
                      {activa && <Check size={16} aria-hidden="true" className="text-tinta shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="pt-1">
              <button
                type="submit"
                disabled={saving}
                aria-disabled={saving}
                className={CLASE_BOTON_PRIMARIO_BLOQUE}
              >
                <span>{saving ? 'Guardando…' : 'Continuar a tu menú contextual'}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </form>
        )}

        {paso === 2 && (
          <div className="space-y-5">
            <section className={`${CLASE_BENTO} space-y-3`} aria-label="Especialidades activas">
              <div className="space-y-1">
                <span className="block text-secundario font-semibold text-tinta">
                  Especialidades de tu estudio
                </span>
                <p className="m-0 text-secundario text-tinta-2">
                  Activa o quita especialidades; precargamos los procedimientos más reservados de cada una.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {LISTA_ESPECIALIDADES.map((esp) => {
                  const activa = verticalesActivas.includes(esp.id);
                  const unica = activa && verticalesActivas.length === 1;
                  const principal = esp.id === vertical && verticalesActivas.length > 1;
                  const IconoVertical = ICONOS_VERTICAL_ONBOARDING[esp.id];
                  return (
                    <button
                      key={esp.id}
                      type="button"
                      aria-pressed={activa}
                      disabled={unica || saving}
                      aria-disabled={unica || saving}
                      title={unica ? 'Debe quedar al menos una especialidad activa' : undefined}
                      onClick={() => alternarEspecialidadOnboarding(esp.id)}
                      className={`min-h-[44px] px-3.5 rounded-full border inline-flex items-center gap-2 text-secundario transition-colors duration-150 cursor-pointer disabled:cursor-default ${
                        activa
                          ? 'bg-tinta border-tinta text-white font-semibold'
                          : 'bg-lienzo border-borde-control text-tinta font-medium hover:bg-neutro'
                      }`}
                    >
                      <IconoVertical size={16} aria-hidden="true" className="shrink-0" />
                      <span>{esp.nombre}</span>
                      {principal && (
                        <span className="px-2 py-0.5 rounded-full bg-lienzo text-tinta text-leyenda">
                          Principal
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            <SelectorCatalogoColombia
              modo="onboarding"
              vertical={verticalExplorada}
              onChangeVertical={setVerticalExplorada}
              especialidadesActivas={verticalesActivas}
              cityCode={cityCode}
              onChangeCityCode={handleCambiarCityCodeEnSelector}
              segmento={segmento}
              onChangeSegmento={setSegmento}
              onSelectionChange={handleSelectionChange}
            />

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setPaso(1)}
                disabled={saving}
                aria-disabled={saving}
                className={`${CLASE_BOTON_SECUNDARIO} h-12`}
              >
                <ArrowLeft size={18} aria-hidden="true" />
                <span>Atrás</span>
              </button>
              <button
                type="button"
                onClick={guardarPaso2}
                disabled={saving}
                aria-disabled={saving}
                className={`flex-1 h-12 px-5 rounded-control bg-coral-600 hover:bg-coral-700 border border-coral-600 hover:border-coral-700 text-white text-boton inline-flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 ${CLASE_DESHABILITADO}`}
              >
                <span>
                  {saving
                    ? 'Guardando…'
                    : `Continuar con ${serviciosSeleccionados.length} servicio(s)`}
                </span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {paso === 3 && (
          <div className="space-y-5">
            {/* Bloque bento con checklist (Primeros pasos) */}
            <section className={`${CLASE_BENTO} space-y-3`} aria-label="Resumen de configuración">
              {/* Tarjeta 1: Identidad del estudio */}
              <div className={`${CLASE_TARJETA} p-4 flex items-center justify-between gap-3`}>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-cuerpo font-medium text-tinta truncate">
                    {nombreSalon.trim() || 'Mi estudio'}
                  </span>
                  <span className="text-secundario text-tinta-2 truncate">
                    {[ciudad.trim() || 'Colombia', whatsapp.trim()].filter(Boolean).join(' · ')}
                  </span>
                </div>
                <ChipAire tono="exito" icono={CircleCheck}>
                  Listo
                </ChipAire>
              </div>

              {/* Tarjeta 2: Servicios iniciales */}
              <div className={`${CLASE_TARJETA} p-4 space-y-3`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-cuerpo font-medium text-tinta tabular-nums">
                      {serviciosSeleccionados.length}{' '}
                      {serviciosSeleccionados.length === 1
                        ? 'procedimiento en tu catálogo'
                        : 'procedimientos en tu catálogo'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPaso(2)}
                      className="self-start bg-transparent border-0 p-0 text-secundario text-tinta underline underline-offset-[3px] cursor-pointer"
                    >
                      Editar selección
                    </button>
                  </div>
                  <ChipAire tono="exito" icono={CircleCheck}>
                    Listo
                  </ChipAire>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {serviciosSeleccionados.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutro text-etiqueta text-tinta"
                    >
                      <span>{s.nombre}</span>
                      <strong className="font-semibold text-tinta tabular-nums">
                        {formatearPrecioCop(s.precioBaseCop)}
                      </strong>
                    </span>
                  ))}
                </div>
              </div>

              {/* Tarjeta 3: Niveles de precisión e insumos */}
              <div className={`${CLASE_TARJETA} p-4 space-y-3`}>
                <div className="flex items-center gap-2">
                  <Ruler size={18} aria-hidden="true" className="text-tinta shrink-0" />
                  <span className="text-cuerpo font-medium text-tinta">
                    Cómo calcula Veli tus insumos
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {NIVELES_PRECISION_VELI.map((niv) => (
                    <div
                      key={niv.id}
                      className="p-3 rounded-control bg-lienzo border border-borde space-y-1"
                    >
                      <strong className="text-secundario font-semibold text-tinta block">
                        {niv.etiqueta}
                      </strong>
                      <p className="m-0 text-secundario text-tinta-2">{niv.resumen}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tarjeta 4: Guía operativa según la vertical principal */}
              <div className={`${CLASE_TARJETA} p-4 flex items-start gap-3`}>
                <div className="w-9 h-9 rounded-control bg-neutro text-tinta flex items-center justify-center shrink-0">
                  <FlaskConical size={18} aria-hidden="true" />
                </div>
                <div className="flex-1 space-y-1.5 min-w-0">
                  <p className="m-0 text-cuerpo font-medium text-tinta">
                    {GUIA_MEDICION_POR_VERTICAL[vertical].titulo}
                  </p>
                  <p className="m-0 text-secundario text-tinta-2">
                    {GUIA_MEDICION_POR_VERTICAL[vertical].beneficioNegocio}
                  </p>
                  <ul className="m-0 pl-4 space-y-1 text-secundario text-tinta-2">
                    {GUIA_MEDICION_POR_VERTICAL[vertical].queMedir.map((punto, idx) => (
                      <li key={idx}>{punto}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Tarjeta 5: Especialista y comisión base */}
              <div className={`${CLASE_TARJETA} p-4 flex items-start gap-3`}>
                <div className="w-9 h-9 rounded-control bg-neutro text-tinta flex items-center justify-center shrink-0">
                  <UserCheck size={18} aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="m-0 text-cuerpo font-medium text-tinta tabular-nums">
                    Especialista principal y comisión base (40 % sobre neto)
                  </p>
                  <p className="m-0 mt-0.5 text-secundario text-tinta-2">
                    Activamos tu <strong className="font-semibold text-tinta">Especialista principal</strong>{' '}
                    descontando el costo de insumos del servicio antes de liquidar comisión.
                  </p>
                </div>
              </div>

              <p className="m-0 pt-1 text-secundario text-tinta-2 flex items-center gap-2">
                <ShieldCheck size={16} aria-hidden="true" className="text-exito shrink-0" />
                <span>
                  Puedes personalizar marcas, precios y reglas en cualquier momento desde Configuración.
                </span>
              </p>
            </section>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setPaso(2)}
                disabled={saving}
                aria-disabled={saving}
                className={`${CLASE_BOTON_SECUNDARIO} h-12`}
              >
                <ArrowLeft size={18} aria-hidden="true" />
                <span>Atrás</span>
              </button>
              <button
                type="button"
                onClick={activarSalonYEmpezar}
                disabled={saving}
                aria-disabled={saving}
                className={`flex-1 h-12 px-5 rounded-control bg-coral-600 hover:bg-coral-700 border border-coral-600 hover:border-coral-700 text-white text-boton inline-flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 ${CLASE_DESHABILITADO}`}
              >
                <Sparkles size={18} aria-hidden="true" />
                <span>{saving ? 'Activando estudio…' : 'Activar estudio y empezar'}</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
