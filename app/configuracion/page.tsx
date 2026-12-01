'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Edit3,
  Database,
  Download,
  Upload,
  Trash2,
  Heart,
  FileText,
  Shield,
  Mail,
  ChevronRight,
  Check,
  AlertCircle,
  LogOut,
  CreditCard,
  Palette,
  Calculator,
  Store,
  FileUp,
  Plus,
} from 'lucide-react';
import ImportadorClientesCsv from '@/components/clienta/ImportadorClientesCsv';
import VelvetTopHeader, {
  VeliLogoMark,
  actualizarCacheOrganizacionHeader,
} from '@/components/v2/VelvetTopHeader';
import VelvetImageUploader from '@/components/v2/VelvetImageUploader';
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
  PRESETS_COLOR_ACENTO_VELI,
  PRESETS_COLOR_PRIMARIO_VELI,
  VELI_DEFAULT_ACCENT_COLOR,
  VELI_DEFAULT_PRIMARY_COLOR,
  actualizarContextoOrganizacionCliente,
  canPerformOrgAction,
  esColorMarcaProhibido,
  esSlugOrganizacionValido,
  guardarBrandSettingsOrganizacion,
  normalizarHexVelvet,
  normalizarSlugOrganizacion,
  obtenerBrandSettingsOrganizacion,
  obtenerEtiquetaWorkspace,
  obtenerEtiquetaWorkspacePorVertical,
  sincronizarIdentidadEstudioCliente,
  verificarDisponibilidadSlugOrganizacion,
} from '@/lib/organizations';
import { createClient } from '@/lib/supabase/client';
import { obtenerOrganizacionActivaPanel, type OrganizacionPanelResumen } from '@/lib/vitrina';
import { uploadFoto } from '@/lib/storage';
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
  const [editingProfile, setEditingProfile] = useState(false);
  const [nombre, setNombre] = useState('');
  const [nombreSalon, setNombreSalon] = useState('');
  const [telefono, setTelefono] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [saveOk, setSaveOk] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editingMarca, setEditingMarca] = useState(false);
  const [marcaLogoPreview, setMarcaLogoPreview] = useState<string | null>(null);
  const [marcaLogoActual, setMarcaLogoActual] = useState<string | null>(null);
  const [marcaDisplayName, setMarcaDisplayName] = useState('');
  const [marcaPrimaryColor, setMarcaPrimaryColor] = useState(VELI_DEFAULT_PRIMARY_COLOR);
  const [marcaAccentColor, setMarcaAccentColor] = useState(VELI_DEFAULT_ACCENT_COLOR);
  const [marcaPublicTagline, setMarcaPublicTagline] = useState('');
  const [marcaLegalFooter, setMarcaLegalFooter] = useState('');
  const [marcaSlug, setMarcaSlug] = useState('');
  const [estadoSlug, setEstadoSlug] = useState<{
    tipo: 'idle' | 'ok' | 'error';
    mensaje?: string;
  }>({ tipo: 'idle' });
  const [avisoColorPrimario, setAvisoColorPrimario] = useState<string | null>(null);
  const [avisoColorAcento, setAvisoColorAcento] = useState<string | null>(null);
  const [brandInicial, setBrandInicial] = useState<{
    displayName: string;
    primaryColor: string;
    accentColor: string;
    publicTagline: string;
    legalFooter: string;
    slug: string;
    logoUrl: string | null;
  } | null>(null);
  const [savingMarca, setSavingMarca] = useState(false);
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

  useEffect(() => {
    getSuscripcionEfectiva().then(setSub).catch(() => {});
    Promise.all([
      getProfile().catch(() => null),
      obtenerOrganizacionActivaPanel().catch(() => null),
    ])
      .then(async ([p, org]) => {
        setOrgActiva(org);
        let logoInicial = p?.logoUrl ?? null;
        let displayInicial = org?.name || p?.nombreSalon || '';
        let primaryInicial = VELI_DEFAULT_PRIMARY_COLOR;
        let accentInicial = VELI_DEFAULT_ACCENT_COLOR;
        let taglineInicial = '';
        let footerInicial = '';
        const slugInicial = org?.slug ?? '';

        if (org) {
          setMarcaSlug(slugInicial);
          const brand = await obtenerBrandSettingsOrganizacion(createClient(), org.id, {
            organizationId: org.id,
            nombreSalon: p?.nombreSalon || org.name,
            logoUrl: p?.logoUrl,
            colorPrimario: p?.colorPrimario,
          }).catch(() => null);
          if (brand) {
            if (brand.logoUrl) {
              logoInicial = brand.logoUrl;
            }
            displayInicial = brand.displayName;
            primaryInicial = brand.primaryColor;
            accentInicial = brand.accentColor;
            taglineInicial = brand.publicTagline ?? '';
            footerInicial = brand.legalFooter ?? '';
            setMarcaDisplayName(displayInicial);
            setMarcaPrimaryColor(primaryInicial);
            setMarcaAccentColor(accentInicial);
            setMarcaPublicTagline(taglineInicial);
            setMarcaLegalFooter(footerInicial);
          } else {
            setMarcaDisplayName(displayInicial);
          }
        }

        if (p) {
          setProfile({ ...p, logoUrl: logoInicial ?? p.logoUrl });
          setNombre(p.nombre);
          setNombreSalon(p.nombreSalon ?? '');
          setTelefono(p.telefono ?? '');
          setCiudad(p.ciudad ?? '');
          setMarcaLogoActual(logoInicial);
        }

        setBrandInicial({
          displayName: displayInicial,
          primaryColor: primaryInicial,
          accentColor: accentInicial,
          publicTagline: taglineInicial,
          legalFooter: footerInicial,
          slug: slugInicial,
          logoUrl: logoInicial,
        });
      })
      .finally(() => setProfileLoading(false));
  }, []);

  // Color de marca desde el texto o desde la paleta: el bloqueo de colores
  // retirados (#3B0D1E y demás) aplica igual en ambos caminos.
  const aplicarColorPrimario = (raw: string) => {
    if (esColorMarcaProhibido(raw)) {
      setMarcaPrimaryColor(VELI_DEFAULT_PRIMARY_COLOR);
      setAvisoColorPrimario(
        'Ese color no está disponible; se aplicó negro (#111111) como color principal.'
      );
      return;
    }
    setAvisoColorPrimario(null);
    setMarcaPrimaryColor(raw);
  };

  const aplicarColorAcento = (raw: string) => {
    if (esColorMarcaProhibido(raw)) {
      setMarcaAccentColor(VELI_DEFAULT_ACCENT_COLOR);
      setAvisoColorAcento('Ese color no está disponible; se aplicó gris neutro (#F4F4F5).');
      return;
    }
    setAvisoColorAcento(null);
    setMarcaAccentColor(raw);
  };

  const validarSlugEnVivo = async (valorRaw: string) => {
    const limpio = normalizarSlugOrganizacion(valorRaw);
    setMarcaSlug(limpio);
    if (!orgActiva) return;
    if (!esSlugOrganizacionValido(limpio)) {
      setEstadoSlug({
        tipo: 'error',
        mensaje: 'Usa al menos 2 caracteres con letras minúsculas, números y guiones.',
      });
      return;
    }
    if (limpio === orgActiva.slug) {
      setEstadoSlug({ tipo: 'ok', mensaje: 'Enlace actual de tu página pública.' });
      return;
    }
    try {
      const disp = await verificarDisponibilidadSlugOrganizacion(
        createClient(),
        limpio,
        orgActiva.id
      );
      setEstadoSlug(
        disp.disponible
          ? { tipo: 'ok', mensaje: `Enlace disponible: ${APP_HOST}/s/${disp.slugNormalizado}` }
          : { tipo: 'error', mensaje: disp.motivo ?? 'No disponible' }
      );
    } catch {
      setEstadoSlug({ tipo: 'idle' });
    }
  };

  const guardarMarca = async () => {
    setSavingMarca(true);
    try {
      let logoUrl = marcaLogoActual ?? '';
      if (marcaLogoPreview) {
        logoUrl = await uploadFoto(marcaLogoPreview, 'branding/logo');
      }

      const colorPrimarioSeguro = normalizarHexVelvet(
        marcaPrimaryColor,
        VELI_DEFAULT_PRIMARY_COLOR
      );
      const colorAcentoSeguro = normalizarHexVelvet(
        marcaAccentColor,
        VELI_DEFAULT_ACCENT_COLOR
      );
      const nombreComercial =
        marcaDisplayName.trim() ||
        nombreSalon.trim() ||
        orgActiva?.name ||
        profile?.nombreSalon ||
        'Mi estudio';

      const updated = await updateProfile({
        logoUrl,
        nombreSalon: nombreComercial,
        colorPrimario: colorPrimarioSeguro,
      });

      let slugFinal = marcaSlug;
      let primarioFinal = colorPrimarioSeguro;
      let acentoFinal = colorAcentoSeguro;

      if (orgActiva) {
        const guardado = await guardarBrandSettingsOrganizacion(createClient(), {
          organizationId: orgActiva.id,
          displayName: nombreComercial,
          logoUrl: logoUrl || null,
          primaryColor: colorPrimarioSeguro,
          accentColor: colorAcentoSeguro,
          publicTagline: marcaPublicTagline,
          legalFooter: marcaLegalFooter,
          slug: marcaSlug,
          currentSlug: orgActiva.slug,
        });

        setOrgActiva((prev) =>
          prev
            ? {
                ...prev,
                name: nombreComercial,
                slug: guardado.slug ?? prev.slug,
              }
            : prev
        );
        if (guardado.slug) {
          slugFinal = guardado.slug;
          setMarcaSlug(guardado.slug);
          actualizarCacheOrganizacionHeader({ slug: guardado.slug });
        }
        primarioFinal = guardado.brand.primaryColor;
        acentoFinal = guardado.brand.accentColor;
        setMarcaPrimaryColor(primarioFinal);
        setMarcaAccentColor(acentoFinal);
      }

      setNombreSalon(nombreComercial);
      setProfile({ ...updated, logoUrl: logoUrl || undefined });
      setMarcaLogoActual(logoUrl || null);
      setMarcaLogoPreview(null);
      setBrandInicial({
        displayName: nombreComercial,
        primaryColor: primarioFinal,
        accentColor: acentoFinal,
        publicTagline: marcaPublicTagline,
        legalFooter: marcaLegalFooter,
        slug: slugFinal,
        logoUrl: logoUrl || null,
      });
      setAvisoColorPrimario(null);
      setAvisoColorAcento(null);
      setLogoError(false);
      setEditingMarca(false);
      showToast('Identidad de marca actualizada', 'success');
    } catch (e) {
      console.error('[marca.save]', e);
      showToast(
        e instanceof Error ? e.message : 'No se pudo guardar tu identidad de marca',
        'error'
      );
    } finally {
      setSavingMarca(false);
    }
  };

  const cancelarMarca = () => {
    if (savingMarca) return;
    setMarcaLogoPreview(null);
    if (brandInicial) {
      setMarcaDisplayName(brandInicial.displayName);
      setMarcaPrimaryColor(brandInicial.primaryColor);
      setMarcaAccentColor(brandInicial.accentColor);
      setMarcaPublicTagline(brandInicial.publicTagline);
      setMarcaLegalFooter(brandInicial.legalFooter);
      setMarcaSlug(brandInicial.slug);
      setMarcaLogoActual(brandInicial.logoUrl);
    } else {
      setMarcaLogoActual(profile?.logoUrl ?? null);
    }
    setAvisoColorPrimario(null);
    setAvisoColorAcento(null);
    setEstadoSlug({ tipo: 'idle' });
    setEditingMarca(false);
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
        if (nombreSalonLimpio) {
          setMarcaDisplayName(nombreSalonLimpio);
          setBrandInicial((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: nombreSalonLimpio,
                  ...(syncRes.slugActualizado ? { slug: syncRes.slugActualizado } : {}),
                }
              : prev
          );
        } else if (syncRes.slugActualizado) {
          setBrandInicial((prev) =>
            prev ? { ...prev, slug: syncRes.slugActualizado! } : prev
          );
        }
        if (syncRes.slugActualizado) {
          setMarcaSlug(syncRes.slugActualizado);
          actualizarCacheOrganizacionHeader({ slug: syncRes.slugActualizado });
        }
      }
      setProfile(p);
      setSaveOk(true);
      showToast('Perfil e identidad sincronizados', 'success');
      setTimeout(() => {
        setSaveOk(false);
        setEditingProfile(false);
      }, 1200);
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

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] font-sans pb-16">
      <VelvetTopHeader
        nombreSalon={headerSalon}
        ciudadSalon={headerCiudad}
        rolOrganizacion={orgActiva?.role ?? null}
        verticalOrganizacion={orgActiva?.vertical ?? null}
        verticalesActivasOrganizacion={orgActiva?.verticalesActivas}
      />

      {/* Sub-header Base Neutra Veli */}
      <div className="border-b border-[#E4E4E7]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#111111]">
              Tu cuenta
            </h1>
          </div>
        </div>
      </div>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 space-y-7">
        {/* Identity Card */}
        <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 flex items-center gap-4">
          {profile?.logoUrl && !logoError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.logoUrl}
              alt="Logo del estudio"
              onError={() => setLogoError(true)}
              className="w-12 h-12 rounded-xl object-cover border border-[#E4E4E7] shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] font-display text-xl font-semibold flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="font-display text-lg font-semibold text-[#111111] leading-tight truncate">
              {profileName}
            </div>
            <div className="font-sans text-xs text-[#52525B] mt-0.5 truncate">
              {profileSub}
            </div>
          </div>

          <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] font-sans text-[11px] font-bold shrink-0">
            {etiquetaRol}
          </span>
        </section>

        {/* Cuenta */}
        <SectionVelvet eyebrow="Cuenta">
          {profileLoading ? (
            <div className="p-4 flex items-center gap-3">
              <div className="skeleton-shimmer w-9 h-9 rounded-xl shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="skeleton-shimmer h-3 w-2/5 rounded-md" />
                <div className="skeleton-shimmer h-2.5 w-3/5 rounded-md" />
              </div>
            </div>
          ) : editingProfile ? (
            <div className="p-5 space-y-3.5">
              <FieldVelvet
                label="Nombre"
                value={nombre}
                onChange={setNombre}
                placeholder="Tu nombre"
              />
              <FieldVelvet
                label="Nombre del estudio"
                value={nombreSalon}
                onChange={setNombreSalon}
                placeholder="Ej. Estudio Camila Norte"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FieldVelvet
                  label="Teléfono"
                  value={telefono}
                  onChange={setTelefono}
                  placeholder="+57 ..."
                />
                <FieldVelvet
                  label="Ciudad"
                  value={ciudad}
                  onChange={setCiudad}
                  placeholder="Bogotá"
                />
              </div>
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (profile) {
                      setNombre(profile.nombre);
                      setNombreSalon(profile.nombreSalon ?? '');
                      setTelefono(profile.telefono ?? '');
                      setCiudad(profile.ciudad ?? '');
                    }
                    setEditingProfile(false);
                  }}
                  disabled={saving}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E4E4E7] text-[#52525B] hover:text-[#111111] font-sans text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={saveProfile}
                  disabled={saving}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-[#111111] hover:bg-[#27272A] text-white font-sans text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 border-none"
                >
                  {saveOk ? (
                    <>
                      <Check size={14} /> Guardado
                    </>
                  ) : saving ? (
                    'Guardando…'
                  ) : (
                    'Guardar'
                  )}
                </button>
              </div>
            </div>
          ) : (
            <RowVelvet
              icon={<Edit3 size={16} />}
              title="Perfil profesional"
              sub="Estudio, especialidades y contacto"
              onClick={() => setEditingProfile(true)}
            />
          )}

          {!esSpecialist && (
            // En escritorio la barra lateral ya lleva a Servicios y tarifas; en
            // móvil la barra inferior no lo incluye, así que aquí se conserva.
            <div className="lg:hidden">
              <RowVelvet
                icon={<Calculator size={16} />}
                title="Servicios y tarifas"
                sub="Tarifas por servicio, costos de insumos y reglas de comisión"
                onClick={() => router.push('/configuracion/precios')}
              />
            </div>
          )}

          {!esSpecialist &&
            (editingMarca ? (
              <div className="p-5 space-y-4">
                <div className="flex items-center gap-3.5">
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border bg-[#FAFAFA] border-[#E4E4E7] text-[#111111]">
                    <Palette size={16} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="m-0 font-sans text-sm font-semibold text-[#111111] leading-snug">
                      Tu marca
                    </h3>
                    <p className="m-0 mt-0.5 text-xs text-[#52525B] leading-relaxed">
                      Logotipo, colores, eslogan y pie legal de tu página pública y comprobantes
                    </p>
                  </div>
                </div>

                {orgActiva && (
                  <VelvetImageUploader
                    organizationId={orgActiva.id}
                    folder="brand"
                    shape="square"
                    label="Logotipo oficial del estudio"
                    helperText="JPG, PNG o WebP · máx. 3 MB · visible en tu página pública y comprobantes"
                    value={marcaLogoActual}
                    onChange={(nextUrl) => {
                      setMarcaLogoPreview(null);
                      setMarcaLogoActual(nextUrl);
                      setLogoError(false);
                    }}
                    disabled={savingMarca}
                  />
                )}

                <FieldVelvet
                  label="Nombre comercial público"
                  value={marcaDisplayName}
                  onChange={setMarcaDisplayName}
                  placeholder="Ej. Estudio Norte"
                />

                {orgActiva && (
                  <div>
                    <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                      Dirección de tu página pública
                    </label>
                    <div className="flex items-center rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] focus-within:bg-white overflow-hidden">
                      <span className="px-3 py-2.5 text-xs font-mono text-[#71717A] border-r border-[#E4E4E7] shrink-0">
                        {APP_HOST}/s/
                      </span>
                      <input
                        type="text"
                        value={marcaSlug}
                        onChange={(e) => {
                          void validarSlugEnVivo(e.target.value);
                        }}
                        placeholder="estudio-norte"
                        className="flex-1 min-w-0 min-h-[42px] px-3 py-2 bg-transparent font-mono text-xs font-semibold text-[#111111] outline-none"
                      />
                    </div>
                    {estadoSlug.mensaje && (
                      <p
                        className={`m-0 mt-1 text-[11px] font-medium ${
                          estadoSlug.tipo === 'error'
                            ? 'text-[#DC2626]'
                            : estadoSlug.tipo === 'ok'
                              ? 'text-[#15803D]'
                              : 'text-[#71717A]'
                        }`}
                      >
                        {estadoSlug.mensaje}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B]">
                      Color de marca (página pública y comprobantes)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESETS_COLOR_PRIMARIO_VELI.map((preset) => {
                        const sel =
                          marcaPrimaryColor.trim().toUpperCase() === preset.hex;
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            onClick={() => {
                              setMarcaPrimaryColor(preset.hex);
                              setAvisoColorPrimario(null);
                            }}
                            title={preset.label}
                            className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                              sel
                                ? 'border-[#111111] bg-[#F4F4F5] text-[#111111]'
                                : 'border-[#E4E4E7] bg-white text-[#52525B]'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-[#E4E4E7]"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="Elegir el color de marca en la paleta"
                        value={normalizarHexVelvet(
                          marcaPrimaryColor,
                          VELI_DEFAULT_PRIMARY_COLOR
                        ).toLowerCase()}
                        onChange={(e) => aplicarColorPrimario(e.target.value.toUpperCase())}
                        className="w-11 h-10 shrink-0 p-1 rounded-lg border border-[#E4E4E7] bg-white cursor-pointer"
                      />
                      <input
                        type="text"
                        maxLength={7}
                        value={marcaPrimaryColor}
                        onChange={(e) => aplicarColorPrimario(e.target.value)}
                        placeholder="#111111"
                        aria-label="Color de marca en hexadecimal"
                        className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] font-mono text-xs font-semibold text-[#111111]"
                      />
                    </div>
                    {avisoColorPrimario && (
                      <p className="m-0 text-[11px] text-[#B45309]">{avisoColorPrimario}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B]">
                      Color de acento suave
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESETS_COLOR_ACENTO_VELI.map((preset) => {
                        const sel =
                          marcaAccentColor.trim().toUpperCase() === preset.hex;
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            onClick={() => {
                              setMarcaAccentColor(preset.hex);
                              setAvisoColorAcento(null);
                            }}
                            title={preset.label}
                            className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                              sel
                                ? 'border-[#111111] bg-[#F4F4F5] text-[#111111]'
                                : 'border-[#E4E4E7] bg-white text-[#52525B]'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-[#E4E4E7]"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="Elegir el color de acento en la paleta"
                        value={normalizarHexVelvet(
                          marcaAccentColor,
                          VELI_DEFAULT_ACCENT_COLOR
                        ).toLowerCase()}
                        onChange={(e) => aplicarColorAcento(e.target.value.toUpperCase())}
                        className="w-11 h-10 shrink-0 p-1 rounded-lg border border-[#E4E4E7] bg-white cursor-pointer"
                      />
                      <input
                        type="text"
                        maxLength={7}
                        value={marcaAccentColor}
                        onChange={(e) => aplicarColorAcento(e.target.value)}
                        placeholder="#F4F4F5"
                        aria-label="Color de acento en hexadecimal"
                        className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] font-mono text-xs font-semibold text-[#111111]"
                      />
                    </div>
                    {avisoColorAcento && (
                      <p className="m-0 text-[11px] text-[#B45309]">{avisoColorAcento}</p>
                    )}
                  </div>
                </div>

                <FieldVelvet
                  label="Eslogan público"
                  value={marcaPublicTagline}
                  onChange={setMarcaPublicTagline}
                  placeholder="Ej. Agenda en línea, precisión técnica y atención personalizada"
                />

                <FieldVelvet
                  label="Pie legal (página pública y comprobantes)"
                  value={marcaLegalFooter}
                  onChange={setMarcaLegalFooter}
                  placeholder="Razón social y NIT (opcional)"
                />

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={cancelarMarca}
                    disabled={savingMarca}
                    className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-white hover:bg-[#FAFAFA] border border-[#E4E4E7] text-[#52525B] hover:text-[#111111] font-sans text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={guardarMarca}
                    disabled={savingMarca || estadoSlug.tipo === 'error'}
                    className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white font-sans text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 border-none"
                  >
                    {savingMarca ? 'Guardando…' : 'Guardar marca'}
                  </button>
                </div>
              </div>
            ) : (
              <RowVelvet
                icon={<Palette size={16} />}
                title="Tu marca"
                sub={
                  orgActiva?.slug
                    ? `Logotipo, colores, pie legal y enlace ${APP_HOST}/s/${orgActiva.slug}`
                    : 'Logotipo, colores, eslogan y pie legal de tu estudio'
                }
                onClick={() => setEditingMarca(true)}
                rightEl={
                  <span className="inline-flex items-center gap-2 shrink-0">
                    {marcaLogoActual && !logoError && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={marcaLogoActual}
                        alt=""
                        aria-hidden
                        onError={() => setLogoError(true)}
                        className="w-7 h-7 rounded-lg object-cover border border-[#E4E4E7]"
                      />
                    )}
                    <ChevronRight size={15} className="text-[#71717A]" />
                  </span>
                }
              />
            ))}

          {esOwner && orgActiva && (
            <div className="p-5 border-t border-[#F4F4F5] space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] flex items-center justify-center shrink-0">
                  <Store size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-sans text-sm font-bold text-[#111111]">
                    Especialidades del estudio
                  </div>
                  <p className="m-0 mt-0.5 text-xs text-[#52525B] leading-relaxed">
                    Activa una o varias: adaptan el espacio de trabajo ({etiquetaWorkspace.shortLabel}), los insumos, el directorio de clientes y las plantillas de reactivación a tu giro real. Con dos o más, cada servicio conserva su especialidad.
                  </p>
                  <p className="m-0 mt-1 text-xs text-[#52525B]">
                    Especialidad principal del estudio:{' '}
                    <strong className="text-[#111111]">
                      {ESPECIALIDADES[orgActiva.vertical].nombre}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {VERTICALES.map((v) => {
                  const info = obtenerEtiquetaWorkspacePorVertical(v);
                  const activa = especialidadesOrg.includes(v);
                  const principal = orgActiva.vertical === v;
                  const unica = activa && especialidadesOrg.length === 1;
                  return (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={activa}
                      disabled={savingVertical || unica}
                      title={unica ? 'Debe quedar al menos una especialidad activa' : undefined}
                      onClick={() => cambiarVerticalEstudio(v)}
                      className={`min-h-[44px] px-3.5 py-2.5 rounded-lg border text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default ${
                        activa
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-[#F4F4F5]'
                      } ${savingVertical ? 'opacity-60' : ''}`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {activa ? <Check size={13} className="shrink-0" /> : <Plus size={13} className="shrink-0" />}
                        <span className="truncate">{info.nombreGiro}</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-mono text-[10px] shrink-0 ${
                          activa
                            ? 'bg-white/15 text-white'
                            : 'bg-white border border-[#E4E4E7] text-[#52525B]'
                        }`}
                      >
                        {principal ? 'Principal' : activa ? info.shortLabel : 'Activar'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {confirmandoDesactivar && (
                <div
                  role="alertdialog"
                  aria-label="Desactivar especialidad"
                  className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="text-xs text-[#52525B] leading-relaxed">
                    ¿Desactivar {ESPECIALIDADES[confirmandoDesactivar].nombre}? Sus servicios siguen en tu menú y nada se borra.
                  </span>
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={savingVertical}
                      onClick={() => void desactivarEspecialidadEstudio(confirmandoDesactivar)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold cursor-pointer border-none disabled:opacity-60"
                    >
                      {savingVertical ? 'Guardando…' : 'Desactivar'}
                    </button>
                    <button
                      type="button"
                      disabled={savingVertical}
                      onClick={() => setConfirmandoDesactivar(null)}
                      className="min-h-[36px] px-3 rounded-lg bg-white border border-[#E4E4E7] text-xs font-bold text-[#52525B] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </span>
                </div>
              )}

              <ModalActivarEspecialidad
                especialidad={especialidadPorActivar}
                organizationId={orgActiva.id}
                contexto={contextoEspecialidadesOrg}
                ciudad={orgActiva.city ?? null}
                onCerrar={() => setEspecialidadPorActivar(null)}
                onAplicado={alAplicarEspecialidad}
              />
            </div>
          )}

          {(esOwner || !orgActiva) && (
            <RowVelvet
              icon={<CreditCard size={16} />}
              title="Tu plan"
              sub={descripcionSuscripcion(sub)}
              onClick={() => router.push('/planes')}
              rightEl={
                <span className="shrink-0 px-3 py-1.5 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] font-sans font-bold text-[11px] whitespace-nowrap">
                  Cambiar de plan
                </span>
              }
            />
          )}
        </SectionVelvet>

        {/* Respaldo y datos del estudio (respaldo owner/manager; borrado exclusivo owner) */}
        {!esSpecialist && (
          <SectionVelvet eyebrow="Respaldo y datos del estudio">
            <RowVelvet
              icon={<Download size={16} />}
              title="Descargar respaldo de datos del estudio"
              sub="Guarda una copia de seguridad de los clientes e historial de tu estudio"
              onClick={handleExport}
              rightEl={
                exportLoading ? (
                  <span className="w-4 h-4 rounded-full border-2 border-[#111111] border-t-transparent animate-spin inline-block shrink-0" />
                ) : undefined
              }
            />
            <RowVelvet
              icon={<Upload size={16} />}
              title="Restaurar respaldo de datos del estudio"
              sub="Recupera una copia previa sin borrar los registros actuales"
              onClick={handleImport}
            />
            {puedeImportarClientes && (
              <RowVelvet
                icon={<FileUp size={16} />}
                title="Importar clientes desde CSV"
                sub="Desde Excel o Google Sheets, con plantilla y vista previa; los clientes actuales no se modifican"
                onClick={() => setImportadorCsvAbierto(true)}
              />
            )}
            {(esOwner || !orgActiva) && (
              <RowVelvet
                icon={<Trash2 size={16} />}
                title="Borrar todos los datos"
                sub="Elimina todos los clientes e historial del estudio (solo titular)"
                onClick={() => setShowClearConfirm(true)}
                danger
              />
            )}
          </SectionVelvet>
        )}

        {importMsg && (
          <div
            className={`flex items-start gap-2.5 p-4 rounded-xl border text-xs leading-relaxed ${
              importMsg.type === 'ok'
                ? 'bg-[#F0FDF4] border-[#15803D]/30 text-[#15803D]'
                : 'bg-[#FFFBEB] border-[#B45309]/35 text-[#B45309]'
            }`}
          >
            {importMsg.type === 'ok' ? (
              <Check size={15} className="mt-0.5 shrink-0" />
            ) : (
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
            )}
            <p className="m-0 font-medium">{importMsg.text}</p>
          </div>
        )}

        {/* Privacidad */}
        <SectionVelvet eyebrow="Privacidad">
          <RowVelvet
            icon={<Heart size={16} />}
            title="Política de privacidad"
            sub="Cómo protegemos los datos de tus clientes"
            onClick={() => router.push('/legal/privacidad')}
          />
          <RowVelvet
            icon={<Shield size={16} />}
            title="Tratamiento de datos"
            sub="Tratamiento de datos personales (Ley 1581) y consentimientos"
            onClick={() => router.push('/legal/privacidad')}
          />
          <RowVelvet
            icon={<FileText size={16} />}
            title="Términos y condiciones"
            sub="Uso de la plataforma Veli"
            onClick={() => router.push('/legal/terminos')}
          />
          {mostrarConsentimientoQuimico && (
            <RowVelvet
              icon={<FileText size={16} />}
              title="Consentimiento de servicios químicos"
              sub="Lo firma cada cliente en su ficha antes de un procedimiento químico o con prueba de parche"
              onClick={() => router.push('/legal/consentimiento-quimico')}
            />
          )}
          <RowVelvet
            icon={<FileText size={16} />}
            title="Consentimiento de uso de imágenes"
            sub="Autorización para registro fotográfico en la ficha del cliente"
            onClick={() => router.push('/legal/consentimiento-imagenes')}
          />
        </SectionVelvet>

        {/* Soporte */}
        <SectionVelvet eyebrow="Soporte">
          {MAILTO_SOPORTE && (
            <RowVelvet
              icon={<Mail size={16} />}
              title="Escribir a soporte"
              sub={`Te respondemos por correo en ${SOPORTE_EMAIL}`}
              onClick={() => {
                window.location.href = MAILTO_SOPORTE;
              }}
            />
          )}
          <RowVelvet
            icon={<Database size={16} />}
            title="Versión de la app"
            sub="v1.0 · al día"
          />
        </SectionVelvet>

        {/* Acerca de Veli */}
        <section className="bg-white rounded-xl border border-[#E4E4E7] p-6 text-center">
          <div className="mx-auto mb-3 flex items-center justify-center">
            <VeliLogoMark collapsed size={48} />
          </div>
          <div className="text-lg font-bold text-[#111111] font-display tracking-tight">
            Veli
          </div>
          <p className="text-xs text-[#52525B] mt-2 max-w-xs mx-auto leading-relaxed">
            Agenda conectada a WhatsApp, control de insumos y rentabilidad real por servicio.
          </p>
        </section>

        {/* Cerrar sesión */}
        <section className="pt-1 pb-4">
          <button
            type="button"
            onClick={() => setShowSignOutConfirm(true)}
            className="w-full min-h-[48px] py-3.5 px-5 rounded-xl bg-[#FFFBEB] hover:bg-[#F4F4F5] border border-[#B45309]/35 text-[#B45309] font-sans font-bold text-sm inline-flex items-center justify-center gap-2.5 transition-all active:scale-[0.99] cursor-pointer"
          >
            <LogOut size={16} />
            <span>Cerrar sesión</span>
          </button>
          <div className="font-sans text-center mt-2.5 text-xs text-[#71717A]">
            {profile ? `Sesión activa como ${profile.nombre}` : 'Sesión activa'}
          </div>
        </section>
      </main>

      {showSignOutConfirm && (
        <ConfirmSheet
          icon={<LogOut size={22} />}
          title="¿Cerrar sesión?"
          description="Volverás a la pantalla de inicio de sesión. Los cambios sin guardar se perderán."
          confirmLabel="Sí, cerrar sesión"
          loading={signingOut}
          onCancel={() => !signingOut && setShowSignOutConfirm(false)}
          onConfirm={handleSignOut}
        />
      )}

      {showClearConfirm && (
        <ConfirmSheet
          icon={<Trash2 size={22} />}
          title="¿Borrar todos los datos?"
          description="Se eliminarán todos tus clientes e historial. No se puede deshacer. Descarga un respaldo de datos del estudio antes si deseas conservarlos."
          confirmLabel="Sí, borrar todo"
          loading={clearingData}
          onCancel={() => !clearingData && setShowClearConfirm(false)}
          onConfirm={handleClearAll}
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

function SectionVelvet({
  eyebrow,
  children,
}: {
  eyebrow: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2.5">
      <div className="px-1">
        <h2 className="m-0 font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
          {eyebrow}
        </h2>
      </div>
      <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden divide-y divide-[#E4E4E7]">
        {children}
      </div>
    </section>
  );
}

function RowVelvet({
  icon,
  title,
  sub,
  rightEl,
  onClick,
  danger = false,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  rightEl?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
}) {
  const interactive = Boolean(onClick);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!interactive}
      className={`w-full bg-transparent border-none flex items-center gap-3.5 min-h-[56px] px-5 py-3.5 text-left font-sans transition-colors ${
        interactive ? 'hover:bg-[#FAFAFA] cursor-pointer' : 'cursor-default'
      } ${danger ? 'text-[#B45309]' : 'text-[#111111]'}`}
    >
      <span
        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
          danger
            ? 'bg-[#FFFBEB] border-[#B45309]/25 text-[#B45309]'
            : 'bg-[#FAFAFA] border-[#E4E4E7] text-[#111111]'
        }`}
      >
        {icon}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold leading-snug">{title}</span>
        {sub && (
          <span className="block text-xs text-[#52525B] mt-0.5 font-normal leading-relaxed">
            {sub}
          </span>
        )}
      </span>
      {rightEl ??
        (interactive ? <ChevronRight size={15} className="text-[#71717A] shrink-0" /> : null)}
    </button>
  );
}

function FieldVelvet({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1.5">
        {label}
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111] font-sans placeholder-[#71717A]"
      />
    </label>
  );
}

function ConfirmSheet({
  icon,
  title,
  description,
  confirmLabel,
  loading = false,
  onCancel,
  onConfirm,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      onClick={() => !loading && onCancel()}
      className="fixed inset-0 z-50 bg-[#111111]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-xl border border-[#E4E4E7] p-6 sm:p-7 pb-safe"
      >
        <div className="w-10 h-1 rounded-full bg-[#E4E4E7] mx-auto mb-5 sm:hidden" />

        <div className="w-14 h-14 rounded-xl bg-[#FFFBEB] border border-[#B45309]/30 text-[#B45309] flex items-center justify-center mx-auto mb-3.5">
          {icon}
        </div>

        <h3 className="m-0 mb-2 text-center font-display text-2xl font-semibold tracking-tight text-[#111111]">
          {title}
        </h3>

        <p className="m-0 mb-6 text-center text-xs sm:text-sm text-[#52525B] leading-relaxed max-w-xs mx-auto">
          {description}
        </p>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 min-h-[46px] py-3 px-4 rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E4E4E7] text-[#111111] font-sans font-bold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 min-h-[46px] py-3 px-4 rounded-xl bg-[#B45309] hover:opacity-95 text-white font-sans font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-opacity cursor-pointer disabled:opacity-60 border-none"
          >
            {loading ? (
              <span className="w-4 h-4 rounded-full border-2 border-white/60 border-t-white animate-spin inline-block" />
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
