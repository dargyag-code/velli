'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CreditCard,
  Database,
  Download,
  FileText,
  FileUp,
  Heart,
  LogOut,
  Mail,
  Palette,
  Shield,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import ImportadorClientesCsv from '@/components/clienta/ImportadorClientesCsv';
import VelvetTopHeader, {
  VeliLogoMark,
  actualizarCacheOrganizacionHeader,
} from '@/components/v2/VelvetTopHeader';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BOTON_DESTRUCTIVO,
  CLASE_BOTON_DESTRUCTIVO_CONFIRMAR,
  CLASE_BOTON_FANTASMA,
  CLASE_BOTON_PRIMARIO,
  CLASE_BOTON_SECUNDARIO,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
  CLASE_CAMPO,
  CLASE_TARJETA,
  clasePerillaInterruptor,
  clasePistaInterruptor,
} from '@/components/aire/clases';
import {
  getAllClientas,
  getAllConsultas,
  bulkUpsertClientas,
  bulkUpsertConsultas,
  clearAllData,
} from '@/lib/db';
import { getProfile, updateProfile, signOut } from '@/lib/profile';
import type { Profile } from '@/lib/profile';
import { getSuscripcionEfectiva, type SuscripcionEfectiva } from '@/lib/subscription/estado';
import { PLANES } from '@/lib/subscription/plans';
import {
  actualizarContextoOrganizacionCliente,
  canPerformOrgAction,
  obtenerBrandSettingsOrganizacion,
  obtenerEtiquetaWorkspace,
  obtenerEtiquetaWorkspacePorVertical,
  sincronizarIdentidadEstudioCliente,
} from '@/lib/organizations';
import { createClient } from '@/lib/supabase/client';
import { obtenerOrganizacionActivaPanel, type OrganizacionPanelResumen } from '@/lib/vitrina';
import { showToast } from '@/lib/toast';
import { friendlyError } from '@/lib/errors';
import { getInitials, todayISO } from '@/lib/utils';
import { APP_HOST, SOPORTE_EMAIL, enlaceSoporte } from '@/lib/sitio';
import { VERTICALES, type VerticalSalon } from '@/lib/flags';
import {
  ESPECIALIDADES,
  desactivarEspecialidad,
  especialidadesActivas,
  requiereConsentimientoQuimico,
  type EspecialidadesGuardadas,
} from '@/lib/especialidades';
import ModalActivarEspecialidad from '@/components/especialidades/ModalActivarEspecialidad';
import type { OpcionActivarEspecialidad } from '@/lib/hibridos/cambioGiro';
import type { ResultadoEspecialidad } from '@/lib/hibridos/cliente';

const MAILTO_SOPORTE = enlaceSoporte('Soporte Veli');

export default function ConfiguracionPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [nombre, setNombre] = useState('');
  const [nombreSalon, setNombreSalon] = useState('');
  const [telefono, setTelefono] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [saving, setSaving] = useState(false);

  const [logoError, setLogoError] = useState(false);

  const [exportLoading, setExportLoading] = useState(false);
  const [importMsg, setImportMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [importadorCsvAbierto, setImportadorCsvAbierto] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearingData, setClearingData] = useState(false);

  const [signingOut, setSigningOut] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);

  const [sub, setSub] = useState<SuscripcionEfectiva | null>(null);
  const [orgActiva, setOrgActiva] = useState<OrganizacionPanelResumen | null>(null);
  const [savingVertical, setSavingVertical] = useState(false);
  // #24: especialidad que se quiere activar (abre el modal de 3 opciones) y
  // la que espera confirmación para desactivarse.
  const [especialidadPorActivar, setEspecialidadPorActivar] = useState<VerticalSalon | null>(null);
  const [confirmandoDesactivar, setConfirmandoDesactivar] = useState<VerticalSalon | null>(null);
  const [seccionActiva, setSeccionActiva] = useState('perfil');

  const cargarCamposPerfil = (p: Profile) => {
    setNombre(p.nombre);
    setNombreSalon(p.nombreSalon ?? '');
    setTelefono(p.telefono ?? '');
    setCiudad(p.ciudad ?? '');
  };

  useEffect(() => {
    getSuscripcionEfectiva().then(setSub).catch(() => {});
    Promise.all([
      getProfile().catch(() => null),
      obtenerOrganizacionActivaPanel().catch(() => null),
    ])
      .then(async ([p, org]) => {
        setOrgActiva(org);
        let logoInicial = p?.logoUrl ?? null;

        if (org) {
          const brand = await obtenerBrandSettingsOrganizacion(createClient(), org.id, {
            organizationId: org.id,
            nombreSalon: p?.nombreSalon || org.name,
            logoUrl: p?.logoUrl,
            colorPrimario: p?.colorPrimario,
          }).catch(() => null);
          if (brand?.logoUrl) {
            logoInicial = brand.logoUrl;
          }
        }

        if (p) {
          setProfile({ ...p, logoUrl: logoInicial ?? p.logoUrl });
          cargarCamposPerfil(p);
        }
      })
      .finally(() => setProfileLoading(false));
  }, []);

  // Guardado explícito (DESIGN.md §5.10): la barra fija aparece solo cuando
  // los campos del perfil difieren de lo guardado.
  const hayCambiosSinGuardar =
    !profileLoading &&
    (nombre !== (profile?.nombre ?? '') ||
      nombreSalon !== (profile?.nombreSalon ?? '') ||
      telefono !== (profile?.telefono ?? '') ||
      ciudad !== (profile?.ciudad ?? ''));

  const descartarCambios = () => {
    if (profile) {
      cargarCamposPerfil(profile);
    } else {
      setNombre('');
      setNombreSalon('');
      setTelefono('');
      setCiudad('');
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      const nombreSalonLimpio = nombreSalon.trim();
      const ciudadLimpia = ciudad.trim();
      const telefonoLimpio = telefono.trim();
      const p = await updateProfile({
        nombre: nombre.trim() || 'Especialista',
        nombreSalon: nombreSalonLimpio,
        telefono: telefonoLimpio,
        ciudad: ciudadLimpia,
      });
      if (orgActiva && (orgActiva.role === 'owner' || orgActiva.role === 'manager')) {
        const syncRes = await sincronizarIdentidadEstudioCliente(createClient(), {
          organizationId: orgActiva.id,
          displayName: nombreSalonLimpio || undefined,
          city: ciudadLimpia || null,
          whatsappPhone: telefonoLimpio || null,
          currentSlug: orgActiva.slug,
          regenerarSlugSiPlaceholder: true,
        }).catch(() => ({ slugActualizado: undefined }));

        setOrgActiva((prev) =>
          prev
            ? {
                ...prev,
                ...(nombreSalonLimpio ? { name: nombreSalonLimpio } : {}),
                city: ciudadLimpia || null,
                whatsappPhone: telefonoLimpio || null,
                ...(syncRes.slugActualizado ? { slug: syncRes.slugActualizado } : {}),
              }
            : prev
        );
        if (syncRes.slugActualizado) {
          actualizarCacheOrganizacionHeader({ slug: syncRes.slugActualizado });
        }
      }
      setProfile((prev) => ({ ...p, logoUrl: prev?.logoUrl ?? p.logoUrl }));
      cargarCamposPerfil(p);
      showToast('Perfil e identidad sincronizados', 'success');
    } catch (e) {
      console.error('[profile.save]', e);
      showToast('No se pudo guardar el perfil', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setExportLoading(true);
    try {
      const [clientas, consultas] = await Promise.all([
        getAllClientas(),
        getAllConsultas(),
      ]);
      const data = {
        version: 2,
        exportadoEn: new Date().toISOString(),
        clientas,
        consultas,
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `veli-respaldo-estudio-${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Respaldo de datos del estudio descargado', 'success');
    } catch (e) {
      console.error('[backup.export]', e);
      showToast('No se pudo generar el respaldo de datos', 'error');
    } finally {
      setExportLoading(false);
    }
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);

        if (!data.clientas || !data.consultas) {
          setImportMsg({
            type: 'error',
            text: 'Archivo inválido: debe contener clientes e historial.',
          });
          return;
        }

        await bulkUpsertClientas(data.clientas);
        await bulkUpsertConsultas(data.consultas);

        setImportMsg({
          type: 'ok',
          text: `Importados ${data.clientas.length} clientes y ${data.consultas.length} consultas.`,
        });
        setTimeout(() => setImportMsg(null), 4000);
      } catch {
        setImportMsg({
          type: 'error',
          text: 'Error al leer el archivo. Verifica que sea un respaldo válido del estudio.',
        });
        setTimeout(() => setImportMsg(null), 4000);
      }
    };
    input.click();
  };

  const handleClearAll = async () => {
    if (clearingData) return;
    setClearingData(true);
    try {
      await clearAllData();
      setShowClearConfirm(false);
      showToast('Datos eliminados', 'success');
    } catch (e) {
      console.error('[data.clear]', e);
      setShowClearConfirm(false);
      showToast('No se pudieron eliminar los datos', 'error');
    } finally {
      setClearingData(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.push('/auth/login');
      router.refresh();
    } catch (e) {
      console.error('[auth.signOut]', e);
      setSigningOut(false);
      showToast(friendlyError(e), 'error');
    }
  };

  // Especialidades activas del estudio (#24), siempre con la principal.
  const especialidadesOrg = useMemo(
    () =>
      especialidadesActivas({
        vertical: orgActiva?.vertical ?? null,
        verticalesActivas: orgActiva?.verticalesActivas ?? null,
      }),
    [orgActiva?.vertical, orgActiva?.verticalesActivas]
  );
  const contextoEspecialidadesOrg = useMemo(
    () => ({
      vertical: orgActiva?.vertical ?? especialidadesOrg[0],
      verticalesActivas: especialidadesOrg,
    }),
    [orgActiva?.vertical, especialidadesOrg]
  );

  const aplicarEspecialidadesGuardadas = (guardadas: EspecialidadesGuardadas) => {
    setOrgActiva((prev) =>
      prev
        ? { ...prev, vertical: guardadas.vertical, verticalesActivas: guardadas.verticalesActivas }
        : prev
    );
    actualizarCacheOrganizacionHeader({
      vertical: guardadas.vertical,
      verticalesActivas: guardadas.verticalesActivas,
    });
  };

  /**
   * Una especialidad inactiva abre el modal de 3 opciones (agregar servicios
   * recomendados, cambiar de giro o solo activar); una activa pide confirmar
   * para desactivarse. Siempre queda al menos una activa.
   */
  const cambiarVerticalEstudio = (vertical: VerticalSalon) => {
    if (!orgActiva || orgActiva.role !== 'owner' || savingVertical) return;
    if (!especialidadesOrg.includes(vertical)) {
      setConfirmandoDesactivar(null);
      setEspecialidadPorActivar(vertical);
      return;
    }
    if (especialidadesOrg.length <= 1) return;
    setConfirmandoDesactivar(vertical);
  };

  const desactivarEspecialidadEstudio = async (vertical: VerticalSalon) => {
    if (!orgActiva) return;
    const objetivo = desactivarEspecialidad(contextoEspecialidadesOrg, vertical);
    if (!objetivo) return;
    setSavingVertical(true);
    try {
      const resultado = await actualizarContextoOrganizacionCliente(createClient(), {
        organizationId: orgActiva.id,
        vertical: objetivo.vertical,
        verticalesActivas: objetivo.verticalesActivas,
      });
      aplicarEspecialidadesGuardadas(resultado);
      setConfirmandoDesactivar(null);
      showToast(
        `${ESPECIALIDADES[vertical].nombre} desactivada. Sus servicios siguen en tu menú.`,
        'success'
      );
    } catch (e) {
      console.error('[configuracion.especialidades]', e);
      showToast(
        e instanceof Error ? e.message : 'No se pudo actualizar las especialidades del estudio',
        'error'
      );
    } finally {
      setSavingVertical(false);
    }
  };

  const alAplicarEspecialidad = (
    resultado: ResultadoEspecialidad,
    opcion: OpcionActivarEspecialidad
  ) => {
    aplicarEspecialidadesGuardadas(resultado.especialidades);
    const nombre = especialidadPorActivar ? ESPECIALIDADES[especialidadPorActivar].nombre : '';
    setEspecialidadPorActivar(null);
    if (opcion === 'cambiar_giro') {
      const info = obtenerEtiquetaWorkspacePorVertical(resultado.especialidades.vertical);
      showToast(
        `Giro actualizado a ${info.nombreGiro}: ${resultado.serviciosArchivados} servicios y ${resultado.insumosArchivados} insumos archivados, ${resultado.serviciosAgregados.length} servicios nuevos.`,
        'success'
      );
    } else if (opcion === 'agregar_recomendados') {
      showToast(
        `${nombre} activada con ${resultado.serviciosAgregados.length} servicios recomendados.`,
        'success'
      );
    } else {
      showToast(`${nombre} activada.`, 'success');
    }
  };

  const profileName = profile?.nombre || 'Tu nombre';
  const profileSub = orgActiva?.name?.trim() || profile?.nombreSalon?.trim() || 'Veli';
  const initials = profile?.nombre ? getInitials(profile.nombre) : '?';
  const headerSalon =
    orgActiva?.name?.trim() || profile?.nombreSalon?.trim() || profile?.nombre?.trim() || undefined;
  const headerCiudad = profile?.ciudad?.trim() || undefined;

  const esSpecialist = orgActiva?.role === 'specialist';
  const esOwner = orgActiva?.role === 'owner';
  const sincronizaVitrina = orgActiva?.role === 'owner' || orgActiva?.role === 'manager';
  // Importar clientes por CSV: solo owner / manager (#02).
  const puedeImportarClientes = Boolean(
    orgActiva &&
      canPerformOrgAction(
        { role: orgActiva.role, active: true, organizationId: orgActiva.id },
        'clients:import'
      )
  );
  const etiquetaRol =
    orgActiva?.role === 'owner'
      ? 'Titular'
      : orgActiva?.role === 'manager'
        ? 'Administración'
        : orgActiva?.role === 'specialist'
          ? 'Especialista'
          : 'Cuenta activa';
  const etiquetaWorkspace = obtenerEtiquetaWorkspace(
    orgActiva?.vertical,
    orgActiva?.verticalesActivas
  );
  // Solo las especialidades con servicios químicos o de parche lo necesitan.
  const mostrarConsentimientoQuimico =
    !profileLoading &&
    requiereConsentimientoQuimico({
      vertical: orgActiva?.vertical ?? null,
      verticalesActivas: orgActiva?.verticalesActivas ?? null,
    });

  // Índice de secciones (escritorio): solo las que este rol ve.
  const seccionesIndice: { id: string; etiqueta: string }[] = [
    { id: 'perfil', etiqueta: 'Perfil del estudio' },
    ...(esOwner && orgActiva ? [{ id: 'especialidades', etiqueta: 'Especialidades' }] : []),
    ...(!esSpecialist ? [{ id: 'datos', etiqueta: 'Respaldo y datos' }] : []),
    { id: 'privacidad', etiqueta: 'Privacidad' },
    { id: 'soporte', etiqueta: 'Soporte' },
    { id: 'sesion', etiqueta: 'Sesión' },
  ];
  const claveIndice = seccionesIndice.map((s) => s.id).join(',');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(
      (entradas) => {
        const visible = entradas
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setSeccionActiva(visible.target.id);
      },
      { rootMargin: '-15% 0px -70% 0px' }
    );
    for (const id of claveIndice.split(',')) {
      const el = document.getElementById(id);
      if (el) observador.observe(el);
    }
    return () => observador.disconnect();
  }, [claveIndice]);

  return (
    <div
      className={`min-h-screen bg-lienzo text-tinta ${hayCambiosSinGuardar ? 'pb-32' : 'pb-16'}`}
    >
      {/* Con cambios sin guardar, «Guardar cambios» es la acción coral de la vista. */}
      <VelvetTopHeader
        nombreSalon={headerSalon}
        ciudadSalon={headerCiudad}
        rolOrganizacion={orgActiva?.role ?? null}
        verticalOrganizacion={orgActiva?.vertical ?? null}
        verticalesActivasOrganizacion={orgActiva?.verticalesActivas}
        accionPrimariaEnPagina={hayCambiosSinGuardar}
      />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 lg:pt-8">
        <h1 className="m-0 text-titulo-pagina text-tinta">
          {esSpecialist ? 'Tu cuenta' : 'Configuración'}
        </h1>

        <div className="mt-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10 lg:items-start">
          {/* Índice de secciones a la izquierda (solo escritorio) */}
          <nav
            aria-label="Secciones de configuración"
            className="hidden lg:flex flex-col gap-1 sticky top-20"
          >
            {seccionesIndice.map(({ id, etiqueta }) => {
              const activa = seccionActiva === id;
              return (
                <a
                  key={id}
                  href={`#${id}`}
                  aria-current={activa ? 'true' : undefined}
                  onClick={() => setSeccionActiva(id)}
                  className={`min-h-[44px] px-3 rounded-control flex items-center text-secundario no-underline transition-colors ${
                    activa
                      ? 'bg-neutro text-tinta font-semibold'
                      : 'text-tinta-2 hover:bg-bento hover:text-tinta'
                  }`}
                >
                  {etiqueta}
                </a>
              );
            })}
          </nav>

          <div className="space-y-10 min-w-0">
            {/* ── Perfil del estudio ─────────────────────────────────────── */}
            <SectionVelvet id="perfil" titulo="Perfil del estudio">
              <div className="px-4 sm:px-5 py-4 flex items-center gap-4">
                {profile?.logoUrl && !logoError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.logoUrl}
                    alt="Logo del estudio"
                    onError={() => setLogoError(true)}
                    className="w-12 h-12 rounded-tarjeta object-cover border border-borde shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-neutro text-tinta text-subtitulo flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="m-0 text-subtitulo text-tinta truncate">{profileName}</p>
                  <p className="m-0 mt-0.5 text-secundario text-tinta-2 truncate">{profileSub}</p>
                </div>
                <ChipAire tono="neutro" icono={UserCheck}>
                  {etiquetaRol}
                </ChipAire>
              </div>

              {profileLoading ? (
                <div className="px-4 sm:px-5 py-4 space-y-3" aria-busy="true">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="skeleton-shimmer h-12 rounded-control" />
                  ))}
                </div>
              ) : (
                <>
                  <FieldVelvet
                    id="config-nombre"
                    label="Nombre"
                    descripcion="Cómo te identificas en Veli."
                    value={nombre}
                    onChange={setNombre}
                    placeholder="Tu nombre"
                    autoComplete="name"
                  />
                  <FieldVelvet
                    id="config-estudio"
                    label="Nombre del estudio"
                    descripcion={
                      sincronizaVitrina ? 'También actualiza el nombre de tu vitrina.' : undefined
                    }
                    value={nombreSalon}
                    onChange={setNombreSalon}
                    placeholder="Ej. Estudio Camila Norte"
                    autoComplete="organization"
                  />
                  <FieldVelvet
                    id="config-telefono"
                    label="Teléfono"
                    descripcion={
                      sincronizaVitrina ? 'WhatsApp del estudio para pedidos y reservas.' : undefined
                    }
                    value={telefono}
                    onChange={setTelefono}
                    placeholder="+57 ..."
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    tabular
                  />
                  <FieldVelvet
                    id="config-ciudad"
                    label="Ciudad"
                    value={ciudad}
                    onChange={setCiudad}
                    placeholder="Bogotá"
                    autoComplete="address-level2"
                  />
                </>
              )}
              {!esSpecialist && (
                <RowVelvet
                  icon={<Palette size={18} aria-hidden="true" />}
                  title="Marca y enlace"
                  sub={
                    orgActiva?.slug
                      ? `En Vitrina y pedidos · ${APP_HOST}/s/${orgActiva.slug}`
                      : 'Logotipo, color de acento, eslogan y enlace público en Vitrina y pedidos'
                  }
                  onClick={() => router.push('/vitrina?pestana=marca')}
                />
              )}
              {(esOwner || !orgActiva) && (
                <RowVelvet
                  icon={<CreditCard size={18} aria-hidden="true" />}
                  title="Tu plan"
                  sub={descripcionSuscripcion(sub)}
                  onClick={() => router.push('/planes')}
                  rightEl={
                    <span className="shrink-0 inline-flex items-center gap-1 text-secundario font-semibold text-tinta whitespace-nowrap">
                      Cambiar de plan
                      <ChevronRight size={18} aria-hidden="true" className="text-tinta-2" />
                    </span>
                  }
                />
              )}
            </SectionVelvet>

            {/* ── Especialidades del estudio (solo titular) ───────────────── */}
            {esOwner && orgActiva && (
              <SectionVelvet
                id="especialidades"
                titulo="Especialidades del estudio"
                descripcion={
                  <>
                    Activa una o varias: adaptan el espacio de trabajo ({etiquetaWorkspace.shortLabel}), los insumos, el directorio de clientes y las plantillas de reactivación a tu giro real. Con dos o más, cada servicio conserva su especialidad.
                    <span className="block mt-1">
                      Especialidad principal del estudio:{' '}
                      <strong className="text-tinta font-semibold">
                        {ESPECIALIDADES[orgActiva.vertical].nombre}
                      </strong>
                    </span>
                  </>
                }
              >
                <ul className="m-0 p-0 list-none divide-y divide-borde">
                  {VERTICALES.map((v) => {
                    const info = obtenerEtiquetaWorkspacePorVertical(v);
                    const activa = especialidadesOrg.includes(v);
                    const principal = orgActiva.vertical === v;
                    const unica = activa && especialidadesOrg.length === 1;
                    const idTitulo = `especialidad-${v}`;
                    return (
                      <li key={v} className="min-h-16 px-4 sm:px-5 py-3 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <p id={idTitulo} className="m-0 text-cuerpo font-medium text-tinta">
                            {info.nombreGiro}
                          </p>
                          <p className="m-0 mt-0.5 text-secundario text-tinta-2">
                            {principal
                              ? `Principal · ${info.shortLabel}`
                              : activa
                                ? `Activa · ${info.shortLabel}`
                                : 'Inactiva'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={activa}
                          aria-labelledby={idTitulo}
                          disabled={savingVertical || unica}
                          title={unica ? 'Debe quedar al menos una especialidad activa' : undefined}
                          onClick={() => cambiarVerticalEstudio(v)}
                          className="w-14 h-11 -mr-1 shrink-0 inline-flex items-center justify-center bg-transparent border-0 p-0 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <span
                            aria-hidden="true"
                            className={clasePistaInterruptor(activa, savingVertical)}
                          >
                            <span className={clasePerillaInterruptor(activa)} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {confirmandoDesactivar && (
                  <div
                    role="alertdialog"
                    aria-label="Desactivar especialidad"
                    className="px-4 sm:px-5 py-4 bg-bento flex flex-wrap items-center justify-between gap-3"
                  >
                    <span className="text-secundario text-tinta">
                      ¿Desactivar {ESPECIALIDADES[confirmandoDesactivar].nombre}? Sus servicios siguen en tu menú y nada se borra.
                    </span>
                    <span className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingVertical}
                        onClick={() => setConfirmandoDesactivar(null)}
                        className={CLASE_BOTON_FANTASMA}
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={savingVertical}
                        onClick={() => void desactivarEspecialidadEstudio(confirmandoDesactivar)}
                        className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                      >
                        {savingVertical ? 'Guardando…' : 'Desactivar'}
                      </button>
                    </span>
                  </div>
                )}
              </SectionVelvet>
            )}

            {/* ── Respaldo y datos del estudio (respaldo owner/manager; borrado exclusivo owner) ── */}
            {!esSpecialist && (
              <SectionVelvet id="datos" titulo="Respaldo y datos del estudio">
                <RowVelvet
                  icon={<Download size={18} aria-hidden="true" />}
                  title="Descargar respaldo de datos del estudio"
                  sub="Guarda una copia de seguridad de los clientes e historial de tu estudio"
                  onClick={handleExport}
                  rightEl={
                    exportLoading ? (
                      <span
                        aria-label="Generando respaldo"
                        className="w-4 h-4 rounded-full border-2 border-tinta border-t-transparent animate-spin inline-block shrink-0"
                      />
                    ) : undefined
                  }
                />
                <RowVelvet
                  icon={<Upload size={18} aria-hidden="true" />}
                  title="Restaurar respaldo de datos del estudio"
                  sub="Recupera una copia previa sin borrar los registros actuales"
                  onClick={handleImport}
                />
                {puedeImportarClientes && (
                  <RowVelvet
                    icon={<FileUp size={18} aria-hidden="true" />}
                    title="Importar clientes desde CSV"
                    sub="Desde Excel o Google Sheets, con plantilla y vista previa; los clientes actuales no se modifican"
                    onClick={() => setImportadorCsvAbierto(true)}
                  />
                )}
                {(esOwner || !orgActiva) && (
                  <div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                    <div className="flex-1 min-w-0">
                      <p className="m-0 text-cuerpo font-medium text-tinta">Borrar todos los datos</p>
                      <p className="m-0 mt-0.5 text-secundario text-tinta-2">
                        Elimina todos los clientes e historial del estudio (solo titular)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowClearConfirm(true)}
                      className={`self-start sm:self-auto ${CLASE_BOTON_DESTRUCTIVO}`}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      Borrar datos
                    </button>
                  </div>
                )}
                {importMsg && (
                  <div
                    role={importMsg.type === 'ok' ? 'status' : 'alert'}
                    className={`px-4 sm:px-5 py-3.5 flex items-start gap-2.5 text-secundario ${
                      importMsg.type === 'ok' ? 'bg-exito-50 text-exito' : 'bg-error-50 text-error'
                    }`}
                  >
                    {importMsg.type === 'ok' ? (
                      <CircleCheck size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                    ) : (
                      <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                    )}
                    <p className="m-0 font-semibold">{importMsg.text}</p>
                  </div>
                )}
              </SectionVelvet>
            )}

            {/* ── Privacidad ─────────────────────────────────────────────── */}
            <SectionVelvet id="privacidad" titulo="Privacidad">
              <RowVelvet
                icon={<Heart size={18} aria-hidden="true" />}
                title="Política de privacidad"
                sub="Cómo protegemos los datos de tus clientes"
                onClick={() => router.push('/legal/privacidad')}
              />
              <RowVelvet
                icon={<Shield size={18} aria-hidden="true" />}
                title="Tratamiento de datos"
                sub="Tratamiento de datos personales (Ley 1581) y consentimientos"
                onClick={() => router.push('/legal/privacidad')}
              />
              <RowVelvet
                icon={<FileText size={18} aria-hidden="true" />}
                title="Términos y condiciones"
                sub="Uso de la plataforma Veli"
                onClick={() => router.push('/legal/terminos')}
              />
              {mostrarConsentimientoQuimico && (
                <RowVelvet
                  icon={<FileText size={18} aria-hidden="true" />}
                  title="Consentimiento de servicios químicos"
                  sub="Lo firma cada cliente en su ficha antes de un procedimiento químico o con prueba de parche"
                  onClick={() => router.push('/legal/consentimiento-quimico')}
                />
              )}
              <RowVelvet
                icon={<FileText size={18} aria-hidden="true" />}
                title="Consentimiento de uso de imágenes"
                sub="Autorización para registro fotográfico en la ficha del cliente"
                onClick={() => router.push('/legal/consentimiento-imagenes')}
              />
            </SectionVelvet>

            {/* ── Soporte ────────────────────────────────────────────────── */}
            <SectionVelvet id="soporte" titulo="Soporte">
              {MAILTO_SOPORTE && (
                <RowVelvet
                  icon={<Mail size={18} aria-hidden="true" />}
                  title="Escribir a soporte"
                  sub={`Te respondemos por correo en ${SOPORTE_EMAIL}`}
                  onClick={() => {
                    window.location.href = MAILTO_SOPORTE;
                  }}
                />
              )}
              <RowVelvet
                icon={<Database size={18} aria-hidden="true" />}
                title="Versión de la app"
                sub="v1.0 · al día"
              />
              <div className="px-4 sm:px-5 py-6 text-center">
                <div className="mx-auto mb-3 flex items-center justify-center">
                  <VeliLogoMark collapsed size={48} />
                </div>
                <p className="m-0 text-subtitulo text-tinta">Veli</p>
                <p className="m-0 mt-1.5 text-secundario text-tinta-2 max-w-xs mx-auto">
                  Agenda conectada a WhatsApp, control de insumos y rentabilidad real por servicio.
                </p>
              </div>
            </SectionVelvet>

            {/* ── Sesión ─────────────────────────────────────────────────── */}
            <SectionVelvet id="sesion" titulo="Sesión">
              <div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                <div className="flex-1 min-w-0">
                  <p className="m-0 text-cuerpo font-medium text-tinta">Cerrar sesión</p>
                  <p className="m-0 mt-0.5 text-secundario text-tinta-2 truncate">
                    {profile ? `Sesión activa como ${profile.nombre}` : 'Sesión activa'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSignOutConfirm(true)}
                  className={`self-start sm:self-auto ${CLASE_BOTON_SECUNDARIO}`}
                >
                  <LogOut size={18} aria-hidden="true" />
                  Cerrar sesión
                </button>
              </div>
            </SectionVelvet>
          </div>
        </div>
      </main>

      {/* Barra fija de guardado: solo con cambios pendientes. En móvil va sobre la
          barra inferior (que ya cubre el área segura); en escritorio, al pie. */}
      {hayCambiosSinGuardar && (
        <div
          role="region"
          aria-label="Cambios sin guardar"
          className="fixed inset-x-0 bottom-[var(--veli-barra-movil-h)] lg:bottom-0 lg:left-[var(--veli-sidebar-w,240px)] z-40 bg-lienzo border-t border-borde shadow-flotante lg:pb-[env(safe-area-inset-bottom)] veli-fade-enter"
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <span className="text-secundario text-tinta-2 min-w-0">Tienes cambios sin guardar</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={descartarCambios}
                disabled={saving}
                className={CLASE_BOTON_FANTASMA}
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={saveProfile}
                disabled={saving}
                aria-disabled={saving}
                className={CLASE_BOTON_PRIMARIO}
              >
                {saving ? (
                  'Guardando…'
                ) : (
                  <>
                    <Check size={18} aria-hidden="true" />
                    Guardar cambios
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSignOutConfirm && (
        <ConfirmSheet
          icon={<LogOut size={22} aria-hidden="true" />}
          title="¿Cerrar sesión?"
          description="Volverás a la pantalla de inicio de sesión. Los cambios sin guardar se perderán."
          confirmLabel="Sí, cerrar sesión"
          confirmLabelCargando="Cerrando sesión…"
          tono="neutro"
          loading={signingOut}
          onCancel={() => !signingOut && setShowSignOutConfirm(false)}
          onConfirm={handleSignOut}
        />
      )}

      {showClearConfirm && (
        <ConfirmSheet
          icon={<Trash2 size={22} aria-hidden="true" />}
          title="¿Borrar todos los datos?"
          description="Se eliminarán todos tus clientes e historial. No se puede deshacer. Descarga un respaldo de datos del estudio antes si deseas conservarlos."
          confirmLabel="Sí, borrar todo"
          confirmLabelCargando="Borrando…"
          tono="destructivo"
          loading={clearingData}
          onCancel={() => !clearingData && setShowClearConfirm(false)}
          onConfirm={handleClearAll}
        />
      )}

      {esOwner && orgActiva && (
        <ModalActivarEspecialidad
          especialidad={especialidadPorActivar}
          organizationId={orgActiva.id}
          contexto={contextoEspecialidadesOrg}
          ciudad={orgActiva.city ?? null}
          onCerrar={() => setEspecialidadPorActivar(null)}
          onAplicado={alAplicarEspecialidad}
        />
      )}

      {puedeImportarClientes && orgActiva && (
        <ImportadorClientesCsv
          abierto={importadorCsvAbierto}
          onCerrar={() => setImportadorCsvAbierto(false)}
          organizationId={orgActiva.id}
        />
      )}
    </div>
  );
}

function descripcionSuscripcion(sub: SuscripcionEfectiva | null): string {
  if (!sub) return 'Suscripción, renovación y pagos';

  const nombre = sub.plan ? PLANES[sub.plan].nombre : null;
  const dias =
    sub.diasRestantes === null
      ? null
      : sub.diasRestantes === 0
        ? 'vence hoy'
        : sub.diasRestantes === 1
          ? '1 día restante'
          : `${sub.diasRestantes} días restantes`;

  switch (sub.estado) {
    case 'trialing':
      return `Prueba gratuita${dias ? ` · ${dias}` : ''}`;
    case 'active':
      return `Plan ${nombre ?? '—'}${dias ? ` · ${dias}` : ' · activo'}`;
    case 'past_due':
      return `Plan ${nombre ?? '—'} · en días de gracia${dias ? ` (${dias})` : ''}`;
    case 'canceled':
      return `Plan ${nombre ?? '—'} · no se renueva${dias ? ` · ${dias}` : ''}`;
    case 'expired':
      return 'Plan vencido · renueva para seguir creando registros';
  }
}

/** Sección tipo Notion: título, descripción opcional y filas separadas por divisores. */
function SectionVelvet({
  id,
  titulo,
  descripcion,
  children,
}: {
  id: string;
  titulo: string;
  descripcion?: React.ReactNode;
  children: React.ReactNode;
}) {
  const idTitulo = `${id}-titulo`;
  return (
    <section id={id} aria-labelledby={idTitulo} className="scroll-mt-20 space-y-3">
      <div>
        <h2 id={idTitulo} className="m-0 text-titulo-seccion text-tinta">
          {titulo}
        </h2>
        {descripcion && (
          <div className="m-0 mt-1 text-secundario text-tinta-2 max-w-2xl">{descripcion}</div>
        )}
      </div>
      <div className={`${CLASE_TARJETA} overflow-hidden divide-y divide-borde`}>{children}</div>
    </section>
  );
}

/** Fila de ajuste: título 16/500, descripción 14/500 en tinta-2 y control a la derecha. */
function RowVelvet({
  icon,
  title,
  sub,
  rightEl,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  rightEl?: React.ReactNode;
  onClick?: () => void;
}) {
  const contenido = (
    <>
      <span className="w-10 h-10 rounded-control bg-neutro text-tinta flex items-center justify-center shrink-0">
        {icon}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-cuerpo font-medium text-tinta">{title}</span>
        {sub && <span className="block text-secundario text-tinta-2 mt-0.5">{sub}</span>}
      </span>
      {rightEl ??
        (onClick ? (
          <ChevronRight size={18} aria-hidden="true" className="text-tinta-2 shrink-0" />
        ) : null)}
    </>
  );
  const base = 'w-full min-h-16 px-4 sm:px-5 py-3 flex items-center gap-3.5 text-left';
  if (!onClick) return <div className={base}>{contenido}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${base} bg-transparent border-0 hover:bg-bento cursor-pointer transition-colors`}
    >
      {contenido}
    </button>
  );
}

/** Campo en fila: etiqueta visible a la izquierda e input de 16 px a la derecha. */
function FieldVelvet({
  id,
  label,
  descripcion,
  value,
  onChange,
  placeholder,
  type = 'text',
  inputMode,
  autoComplete,
  tabular = false,
}: {
  id: string;
  label: string;
  descripcion?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: 'text' | 'tel';
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  autoComplete?: string;
  tabular?: boolean;
}) {
  return (
    <div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-6">
      <div className="sm:flex-1 min-w-0">
        <label htmlFor={id} className="block text-cuerpo font-medium text-tinta">
          {label}
        </label>
        {descripcion && <p className="m-0 mt-0.5 text-secundario text-tinta-2">{descripcion}</p>}
      </div>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${CLASE_CAMPO} sm:w-72 ${tabular ? 'tabular-nums' : ''}`}
      />
    </div>
  );
}

/**
 * Hoja de confirmación. Destructiva: relleno `error` con texto blanco, el
 * único lugar donde existe (DESIGN.md §3); sin coral en esta vista. Neutra
 * (cerrar sesión): contorno en tinta, sin color.
 */
function ConfirmSheet({
  icon,
  title,
  description,
  confirmLabel,
  confirmLabelCargando,
  tono,
  loading = false,
  onCancel,
  onConfirm,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  confirmLabelCargando: string;
  tono: 'destructivo' | 'neutro';
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const idTitulo = `confirmar-${tono}-titulo`;
  return (
    <div
      onClick={() => !loading && onCancel()}
      className="fixed inset-0 z-50 bg-tinta/40 flex items-end sm:items-center justify-center p-0 sm:p-4 veli-fade-enter"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-lienzo rounded-t-hoja sm:rounded-tarjeta border border-borde shadow-flotante p-6 sm:p-7 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="w-10 h-1 rounded-full bg-borde mx-auto mb-5 sm:hidden" />

        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3.5 ${
            tono === 'destructivo' ? 'bg-error-50 text-error' : 'bg-neutro text-tinta'
          }`}
        >
          {icon}
        </div>

        <h3 id={idTitulo} className="m-0 mb-2 text-center text-titulo-seccion text-tinta">
          {title}
        </h3>

        <p className="m-0 mb-6 text-center text-secundario text-tinta-2 max-w-xs mx-auto">
          {description}
        </p>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className={`flex-1 ${tono === 'destructivo' ? CLASE_BOTON_SECUNDARIO : CLASE_BOTON_FANTASMA}`}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            aria-disabled={loading}
            className={`flex-1 ${
              tono === 'destructivo' ? CLASE_BOTON_DESTRUCTIVO_CONFIRMAR : CLASE_BOTON_SECUNDARIO
            }`}
          >
            {loading ? confirmLabelCargando : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
