'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Store,
  Sparkles,
  FlaskConical,
  Check,
  ArrowRight,
  ArrowLeft,
  MessageCircle,
  UserCheck,
  ShieldCheck,
  Ruler,
} from 'lucide-react';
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
      return;
    }
    const resultado = activarEspecialidad({ vertical, verticalesActivas }, especialidad);
    setVerticalesActivas(resultado.verticalesActivas);
    setVerticalExplorada(especialidad);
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
      <div className="min-h-screen w-full bg-[#FAFAFA] flex items-center justify-center">
        <span className="text-sm font-semibold text-[#52525B]">Preparando tu estudio…</span>
      </div>
    );
  }

  const encabezados = {
    1: {
      titulo: 'Configura la identidad de tu estudio',
      subtitulo:
        'Estos datos encabezan tus comprobantes digitales y conectan el WhatsApp donde recibirás las confirmaciones de tus clientes.',
      icono: <Store size={18} />,
    },
    2: {
      titulo: 'Elige tus servicios iniciales',
      subtitulo:
        'Selecciona la especialidad, ciudad y segmento de tu estudio. Precargamos referencias reales de Colombia que puedes ajustar libremente.',
      icono: <Sparkles size={18} />,
    },
    3: {
      titulo: 'Configura tu equipo y comisión base',
      subtitulo:
        'Dejamos lista tu base de insumos y comisión para que desde la primera atención conozcas tu ganancia real.',
      icono: <FlaskConical size={18} />,
    },
  }[paso];

  const PASOS_INDICADOR = [
    { num: 1 as const, label: 'Datos del estudio' },
    { num: 2 as const, label: 'Servicios iniciales' },
    { num: 3 as const, label: 'Equipo y comisión' },
  ];

  return (
    <div className="min-h-screen w-full bg-[#FAFAFA] text-[#111111] flex flex-col justify-between pb-10">
      {/* Cabecera Base Neutra Veli */}
      <header className="bg-white border-b border-[#E4E4E7] pt-7 pb-6 px-5 sm:px-8">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="inline-flex items-center gap-2.5 select-none">
              <div className="w-9 h-9 rounded-lg bg-[#111111] text-white font-sans font-bold text-sm flex items-center justify-center">
                V
              </div>
              <span className="text-lg font-bold tracking-tight text-[#111111]">Veli</span>
            </div>

            <button
              type="button"
              onClick={completarDespues}
              disabled={saving}
              className="text-xs font-semibold text-[#52525B] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-50"
            >
              Saltar configuración →
            </button>
          </div>

          <h1 className="font-sans text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] leading-tight">
            {encabezados.titulo}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#52525B] leading-relaxed">
            {encabezados.subtitulo}
          </p>
        </div>
      </header>

      {/* Indicador de Progreso */}
      <div className="w-full max-w-2xl mx-auto px-5 sm:px-8 pt-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 bg-[#F4F4F5] p-1.5 rounded-xl border border-[#E4E4E7]">
          {PASOS_INDICADOR.map((item) => {
            const activo = paso === item.num;
            const completado = paso > item.num;
            return (
              <div
                key={item.num}
                className={`px-3 py-2 rounded-lg font-sans text-xs font-bold flex items-center justify-center gap-1.5 text-center transition-colors ${
                  activo
                    ? 'bg-[#111111] text-white'
                    : completado
                      ? 'bg-white text-[#15803D] border border-[#E4E4E7]'
                      : 'text-[#52525B]'
                }`}
              >
                {completado && <Check size={13} className="shrink-0" />}
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Contenido por Paso */}
      <main className="w-full max-w-2xl mx-auto px-5 sm:px-8 pt-5 flex-1">
        {paso === 1 && (
          <form
            onSubmit={guardarPaso1}
            className="bg-white rounded-xl p-6 sm:p-7 border border-[#E4E4E7] space-y-5"
          >
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                Nombre del estudio *
              </label>
              <input
                type="text"
                value={nombreSalon}
                onChange={(e) => setNombreSalon(e.target.value)}
                placeholder="Ej. Estudio Norte · Peluquería / Barbería / Spa"
                autoFocus
                className="w-full px-4 py-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-sm text-[#111111] placeholder-[#71717A] focus:bg-white focus:border-[#111111] outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                Ciudad en Colombia
              </label>
              <input
                type="text"
                value={ciudad}
                onChange={(e) => setCiudad(e.target.value)}
                placeholder="Ej. Bogotá, Medellín, Cali, Bucaramanga, Pereira…"
                className="w-full px-4 py-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-sm text-[#111111] placeholder-[#71717A] focus:bg-white focus:border-[#111111] outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                WhatsApp oficial del estudio
              </label>
              <div className="relative">
                <MessageCircle
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#15803D]"
                />
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+57 300 123 4567"
                  className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-sm text-[#111111] placeholder-[#71717A] focus:bg-white focus:border-[#111111] outline-none tabular-nums"
                />
              </div>
              <div className="mt-2.5 p-3 rounded-lg bg-[#F0FDF4] border border-[#15803D]/20 text-xs text-[#111111] leading-relaxed">
                <strong className="text-[#15803D]">Canal directo sin intermediarios:</strong>{' '}
                Aquí llegarán las reservas desde tu página pública y las cotizaciones aprobadas por tus clientes.
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 px-6 rounded-lg bg-[#111111] hover:bg-[#27272A] disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{saving ? 'Guardando…' : 'Continuar a tu menú contextual'}</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}

        {paso === 2 && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-[#E4E4E7] p-4 sm:p-5 space-y-3">
              <div>
                <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                  Especialidades de tu estudio
                </span>
                <p className="m-0 mt-1 text-xs text-[#52525B] leading-relaxed">
                  Elige una o varias. Con dos o más, tu espacio de trabajo se llama «Atención» y cada servicio conserva su especialidad.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LISTA_ESPECIALIDADES.map((esp) => {
                  const activa = verticalesActivas.includes(esp.id);
                  const unica = activa && verticalesActivas.length === 1;
                  const principal = esp.id === vertical && verticalesActivas.length > 1;
                  return (
                    <button
                      key={esp.id}
                      type="button"
                      aria-pressed={activa}
                      disabled={unica || saving}
                      title={unica ? 'Debe quedar al menos una especialidad activa' : undefined}
                      onClick={() => alternarEspecialidadOnboarding(esp.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-default ${
                        activa
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5]'
                      }`}
                    >
                      {activa && <Check size={13} />}
                      <span>{esp.nombre}</span>
                      {principal && (
                        <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-bold">
                          Principal
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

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

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPaso(1)}
                disabled={saving}
                className="px-5 py-3.5 rounded-lg bg-white border border-[#E4E4E7] text-[#52525B] hover:text-[#111111] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={14} /> Atrás
              </button>
              <button
                type="button"
                onClick={guardarPaso2}
                disabled={saving}
                className="flex-1 py-3.5 px-6 rounded-lg bg-[#111111] hover:bg-[#27272A] disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {saving
                    ? 'Guardando…'
                    : `Continuar con ${serviciosSeleccionados.length} servicio(s)`}
                </span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {paso === 3 && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl p-6 sm:p-7 border border-[#E4E4E7] space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E4E4E7]">
                <div>
                  <h2 className="text-lg font-bold text-[#111111]">
                    {nombreSalon.trim() || 'Mi estudio'} listo para empezar
                  </h2>
                  <p className="m-0 mt-0.5 text-xs text-[#52525B]">
                    Resumen de tu configuración inicial
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-3">
                <div className="flex items-center gap-2">
                  <Ruler size={16} className="text-[#111111]" />
                  <span className="text-xs font-bold text-[#111111]">
                    Cómo calcula Veli tus insumos
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {NIVELES_PRECISION_VELI.map((niv) => (
                    <div
                      key={niv.id}
                      className="p-3 rounded-lg bg-white border border-[#E4E4E7] space-y-1"
                    >
                      <strong className="text-[#111111] block">{niv.etiqueta}</strong>
                      <p className="m-0 text-[#52525B] leading-relaxed">{niv.resumen}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Guía operativa de medición según la vertical elegida */}
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white border border-[#E4E4E7] text-[#111111] flex items-center justify-center shrink-0">
                    <FlaskConical size={16} />
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <p className="m-0 font-bold text-[#111111] text-sm">
                      {GUIA_MEDICION_POR_VERTICAL[vertical].titulo}
                    </p>
                    <p className="m-0 text-[#52525B] leading-relaxed">
                      {GUIA_MEDICION_POR_VERTICAL[vertical].beneficioNegocio}
                    </p>
                    <ul className="m-0 pl-4 space-y-1 text-[11px] text-[#52525B]">
                      {GUIA_MEDICION_POR_VERTICAL[vertical].queMedir.map((punto, idx) => (
                        <li key={idx}>{punto}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white border border-[#E4E4E7] text-[#111111] flex items-center justify-center shrink-0">
                    <UserCheck size={16} />
                  </div>
                  <div className="flex-1">
                    <p className="m-0 font-bold text-[#111111] text-sm">
                      Especialista principal y comisión base (40 % sobre neto)
                    </p>
                    <p className="m-0 text-[#52525B] mt-0.5 leading-relaxed">
                      Activamos tu <strong className="text-[#111111]">Especialista principal</strong>{' '}
                      descontando el costo de insumos del servicio antes de liquidar comisión.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-[#111111] text-sm tabular-nums">
                      {serviciosSeleccionados.length}{' '}
                      {serviciosSeleccionados.length === 1
                        ? 'procedimiento listo'
                        : 'procedimientos listos'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPaso(2)}
                      className="text-[11px] font-bold text-[#111111] hover:underline cursor-pointer"
                    >
                      Editar selección
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {serviciosSeleccionados.map((s) => (
                      <span
                        key={s.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E4E4E7] text-[11px] text-[#111111]"
                      >
                        <span>{s.nombre}</span>
                        <strong className="text-[#111111] tabular-nums">
                          {formatearPrecioCop(s.precioBaseCop)}
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <p className="m-0 text-[11px] text-[#52525B] flex items-center gap-1.5 pt-1">
                <ShieldCheck size={14} className="text-[#15803D] shrink-0" />
                Puedes personalizar marcas, precios y reglas en cualquier momento desde Configuración → Precios.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPaso(2)}
                disabled={saving}
                className="px-5 py-3.5 rounded-lg bg-white border border-[#E4E4E7] text-[#52525B] hover:text-[#111111] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={14} /> Atrás
              </button>
              <button
                type="button"
                onClick={activarSalonYEmpezar}
                disabled={saving}
                className="flex-1 py-4 px-6 rounded-lg bg-[#111111] hover:bg-[#27272A] disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles size={16} />
                <span>{saving ? 'Activando estudio…' : 'Activar estudio y empezar'}</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
