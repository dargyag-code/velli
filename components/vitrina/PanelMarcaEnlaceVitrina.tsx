'use client';

import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Upload } from 'lucide-react';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import {
  PRESETS_COLOR_PRIMARIO_VELI,
  esColorMarcaProhibido,
  esSlugOrganizacionValido,
  guardarBrandSettingsOrganizacion,
  normalizarHexVelvet,
  normalizarSlugOrganizacion,
  sincronizarIdentidadEstudioCliente,
  verificarDisponibilidadSlugOrganizacion,
  VELI_DEFAULT_ACCENT_COLOR,
} from '@/lib/organizations';
import { actualizarCacheOrganizacionHeader } from '@/components/v2/VelvetTopHeader';
import { updateProfile } from '@/lib/profile';
import { APP_HOST } from '@/lib/sitio';
import {
  ALLOWED_VITRINA_MIMES,
  validarArchivoImagenVitrina,
} from '@/lib/storage/vitrinaMedia';
import { createClient } from '@/lib/supabase/client';
import { showToast } from '@/lib/toast';
import {
  COLOR_RESPALDO_VITRINA_PUBLICA,
  resolverColorAcentoVitrinaPublica,
  type ItemCatalogoPublicoVitrina,
  type OrganizacionPanelResumen,
} from '@/lib/vitrina';
import InterruptorEstudioPop from './InterruptorEstudioPop';

const FOCO_VISIBLE =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export interface EstadoInicialMarcaVitrina {
  displayName: string;
  primaryColor: string;
  accentColor: string;
  publicTagline: string;
  legalFooter: string;
  whatsappPhone: string;
  slug: string;
  logoUrl: string | null;
}

export interface PanelMarcaEnlaceVitrinaProps {
  org: OrganizacionPanelResumen;
  inicial: EstadoInicialMarcaVitrina;
  vitrinaVisible: boolean;
  guardandoVisibilidad: boolean;
  onCambiarVisibilidad: (siguiente: boolean) => void;
  onMarcaGuardada: (actualizado: {
    brand: EstadoInicialMarcaVitrina;
    slug: string;
    nombreComercial: string;
    whatsappPhone: string | null;
  }) => void;
  itemsCatalogo: readonly ItemCatalogoPublicoVitrina[];
}

export default function PanelMarcaEnlaceVitrina({
  org,
  inicial,
  vitrinaVisible,
  guardandoVisibilidad,
  onCambiarVisibilidad,
  onMarcaGuardada,
  itemsCatalogo,
}: PanelMarcaEnlaceVitrinaProps) {
  const inputLogoRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(inicial.displayName);
  const [primaryColor, setPrimaryColor] = useState(
    resolverColorAcentoVitrinaPublica(inicial.primaryColor)
  );
  const [accentColor] = useState(inicial.accentColor || VELI_DEFAULT_ACCENT_COLOR);
  const [publicTagline, setPublicTagline] = useState(inicial.publicTagline);
  const [legalFooter, setLegalFooter] = useState(inicial.legalFooter);
  const [whatsappPhone, setWhatsappPhone] = useState(inicial.whatsappPhone);
  const [slug, setSlug] = useState(inicial.slug);
  const [logoUrl, setLogoUrl] = useState<string | null>(inicial.logoUrl);
  const [logoError, setLogoError] = useState(false);
  const [subiendoLogo, setSubiendoLogo] = useState(false);

  const [avisoColor, setAvisoColor] = useState<string | null>(null);
  const [estadoSlug, setEstadoSlug] = useState<{
    tipo: 'idle' | 'ok' | 'error';
    mensaje?: string;
  }>({ tipo: 'idle' });
  const [guardando, setGuardando] = useState(false);
  const [vistaPreviaMovilAbierta, setVistaPreviaMovilAbierta] = useState(true);

  const colorSalonVivo = useMemo(
    () => resolverColorAcentoVitrinaPublica(primaryColor),
    [primaryColor]
  );

  const nombreVivo = displayName.trim() || org.name || 'Tu estudio';
  const inicialMonograma = (nombreVivo.charAt(0) || 'V').toUpperCase();
  const esloganVivo = publicTagline.trim() || 'Agenda en línea y atención personalizada';
  const ciudadViva = org.city?.trim() || 'Colombia';

  const servicioMuestra = useMemo(() => {
    const visible = itemsCatalogo.find(
      (i) => i.tipo === 'servicio' && i.visibleEnVitrina
    );
    return (
      visible ?? {
        etiquetaChip: 'Servicio',
        duracionMinutos: 60,
        nombre: 'Atención personalizada',
        precioCop: 85000,
      }
    );
  }, [itemsCatalogo]);

  const categoriasMuestra = useMemo(() => {
    const vistas = new Set<string>();
    for (const item of itemsCatalogo) {
      if (!item.visibleEnVitrina) continue;
      vistas.add(item.etiquetaChip);
      if (vistas.size >= 2) break;
    }
    const lista = [...vistas];
    return lista.length > 0 ? lista : ['Servicios', 'Tienda'];
  }, [itemsCatalogo]);

  const aplicarColorPrimario = (raw: string) => {
    if (esColorMarcaProhibido(raw)) {
      setPrimaryColor(COLOR_RESPALDO_VITRINA_PUBLICA);
      setAvisoColor(
        `Ese color no está disponible; se aplicó Obsidiana (${COLOR_RESPALDO_VITRINA_PUBLICA}).`
      );
      return;
    }
    setAvisoColor(null);
    setPrimaryColor(raw);
  };

  const validarSlugEnVivo = async (valorRaw: string) => {
    const limpio = normalizarSlugOrganizacion(valorRaw);
    setSlug(limpio);
    if (!esSlugOrganizacionValido(limpio)) {
      setEstadoSlug({
        tipo: 'error',
        mensaje: 'Usa al menos 2 caracteres con letras minúsculas, números y guiones.',
      });
      return;
    }
    if (limpio === org.slug) {
      setEstadoSlug({ tipo: 'ok', mensaje: 'Enlace actual de tu página pública.' });
      return;
    }
    try {
      const disp = await verificarDisponibilidadSlugOrganizacion(
        createClient(),
        limpio,
        org.id
      );
      setEstadoSlug(
        disp.disponible
          ? { tipo: 'ok', mensaje: `Disponible: ${APP_HOST}/s/${disp.slugNormalizado}` }
          : { tipo: 'error', mensaje: disp.motivo ?? 'No disponible' }
      );
    } catch {
      setEstadoSlug({ tipo: 'idle' });
    }
  };

  const manejarArchivoLogo = async (file?: File | null) => {
    if (!file || subiendoLogo || guardando) return;

    const validacion = validarArchivoImagenVitrina({
      mimeType: file.type,
      sizeBytes: file.size,
    });
    if (!validacion.ok) {
      showToast(validacion.error, 'error');
      return;
    }

    setSubiendoLogo(true);
    try {
      const formData = new FormData();
      formData.append('organizationId', org.id);
      formData.append('folder', 'brand');
      formData.append('file', file);
      if (logoUrl?.trim()) {
        formData.append('previousUrl', logoUrl.trim());
      }

      const res = await fetch('/api/storage/vitrina', {
        method: 'POST',
        body: formData,
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !payload.ok || !payload.url) {
        throw new Error(payload.error ?? 'No se pudo subir el logotipo');
      }

      setLogoUrl(payload.url);
      setLogoError(false);
      showToast('Logotipo cargado. Pulsa Guardar marca para publicarlo.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo subir el logotipo',
        'error'
      );
    } finally {
      setSubiendoLogo(false);
      if (inputLogoRef.current) inputLogoRef.current.value = '';
    }
  };

  const cancelarCambios = () => {
    if (guardando) return;
    setDisplayName(inicial.displayName);
    setPrimaryColor(resolverColorAcentoVitrinaPublica(inicial.primaryColor));
    setPublicTagline(inicial.publicTagline);
    setLegalFooter(inicial.legalFooter);
    setWhatsappPhone(inicial.whatsappPhone);
    setSlug(inicial.slug);
    setLogoUrl(inicial.logoUrl);
    setLogoError(false);
    setAvisoColor(null);
    setEstadoSlug({ tipo: 'idle' });
  };

  const guardarMarca = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando || estadoSlug.tipo === 'error') return;

    setGuardando(true);
    try {
      const supabase = createClient();
      const colorPrimarioSeguro = normalizarHexVelvet(
        primaryColor,
        COLOR_RESPALDO_VITRINA_PUBLICA
      );
      const colorAcentoSeguro = normalizarHexVelvet(
        accentColor,
        VELI_DEFAULT_ACCENT_COLOR
      );
      const nombreComercial = displayName.trim() || org.name || 'Mi estudio';
      const whatsappLimpio = whatsappPhone.trim();

      await updateProfile({
        logoUrl: logoUrl ?? '',
        nombreSalon: nombreComercial,
        colorPrimario: colorPrimarioSeguro,
        ...(whatsappLimpio ? { telefono: whatsappLimpio } : {}),
      }).catch(() => null);

      const guardado = await guardarBrandSettingsOrganizacion(supabase, {
        organizationId: org.id,
        displayName: nombreComercial,
        logoUrl: logoUrl || null,
        primaryColor: colorPrimarioSeguro,
        accentColor: colorAcentoSeguro,
        publicTagline,
        legalFooter,
        slug,
        currentSlug: org.slug,
      });

      if (whatsappLimpio !== inicial.whatsappPhone.trim()) {
        await sincronizarIdentidadEstudioCliente(supabase, {
          organizationId: org.id,
          whatsappPhone: whatsappLimpio || null,
        }).catch(() => null);
      }

      const slugFinal = guardado.slug ?? org.slug;
      actualizarCacheOrganizacionHeader({ slug: slugFinal });

      const nuevoEstado: EstadoInicialMarcaVitrina = {
        displayName: nombreComercial,
        primaryColor: guardado.brand.primaryColor,
        accentColor: guardado.brand.accentColor,
        publicTagline,
        legalFooter,
        whatsappPhone: whatsappLimpio,
        slug: slugFinal,
        logoUrl: logoUrl || null,
      };

      setPrimaryColor(resolverColorAcentoVitrinaPublica(guardado.brand.primaryColor));
      setSlug(slugFinal);
      setAvisoColor(null);
      setEstadoSlug({ tipo: 'idle' });
      onMarcaGuardada({
        brand: nuevoEstado,
        slug: slugFinal,
        nombreComercial,
        whatsappPhone: whatsappLimpio || null,
      });
      showToast('Marca y enlace actualizados', 'success');
    } catch (err) {
      console.error('[vitrina.marca.save]', err);
      showToast(
        err instanceof Error ? err.message : 'No se pudo guardar tu marca y enlace',
        'error'
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6 items-start">
      {/* ── Vista previa compacta en móvil (< 1024px) ───────────────────── */}
      <section
        aria-label="Vista previa móvil compacta"
        className="lg:hidden rounded-bento border-[1.5px] border-border p-4 space-y-3"
        style={{ backgroundColor: '#EFECE6' }}
      >
        <button
          type="button"
          onClick={() => setVistaPreviaMovilAbierta((prev) => !prev)}
          aria-expanded={vistaPreviaMovilAbierta}
          className={`w-full flex items-center justify-between gap-2 bg-transparent border-0 p-0 text-left cursor-pointer ${FOCO_VISIBLE}`}
        >
          <span className="font-sans text-xs font-semibold text-ink">
            Vista previa en vivo
          </span>
          <span className="inline-flex items-center gap-2 text-ink-muted">
            <span className="text-[11px] font-bold text-ink">
              {vitrinaVisible ? 'En vivo' : 'Pausada'}
            </span>
            {vistaPreviaMovilAbierta ? (
              <ChevronUp size={16} aria-hidden />
            ) : (
              <ChevronDown size={16} aria-hidden />
            )}
          </span>
        </button>

        {vistaPreviaMovilAbierta && (
          <div className="bg-surface rounded-[16px] border border-border p-3.5 space-y-2.5">
            <div className="flex items-center gap-2.5">
              {logoUrl && !logoError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt=""
                  onError={() => setLogoError(true)}
                  className="w-9 h-9 rounded-control object-cover border border-border shrink-0"
                />
              ) : (
                <div
                  className="w-9 h-9 rounded-control flex items-center justify-center font-display text-lg font-extrabold text-white shrink-0"
                  style={{ backgroundColor: colorSalonVivo }}
                >
                  {inicialMonograma}
                </div>
              )}
              <div className="min-w-0">
                <p className="m-0 font-display text-lg font-extrabold leading-tight text-ink truncate">
                  {nombreVivo}
                </p>
                <p className="m-0 text-[11px] font-medium text-ink-muted truncate">
                  {esloganVivo}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-hidden">
              <span
                className="h-7 px-3 rounded-full inline-flex items-center text-[10px] font-semibold text-white shrink-0"
                style={{ backgroundColor: colorSalonVivo }}
              >
                Todas
              </span>
              {categoriasMuestra.map((cat) => (
                <span
                  key={cat}
                  className="h-7 px-3 rounded-full bg-surface border border-border inline-flex items-center text-[10px] font-semibold text-ink-muted shrink-0"
                >
                  {cat}
                </span>
              ))}
            </div>

            <div
              className="h-9 rounded-full flex items-center justify-center font-sans text-xs font-bold text-white"
              style={{ backgroundColor: colorSalonVivo }}
            >
              Agendar cita
            </div>
          </div>
        )}
      </section>

      {/* ── Columna izquierda (60%): Bloques Bento del formulario ───────── */}
      <form onSubmit={guardarMarca} className="space-y-4">
        {/* Bloque 1 · Identidad visual */}
        <section className="bg-surface rounded-bento border-[1.5px] border-border p-5 space-y-4">
          <h3 className="m-0 font-sans text-lg font-semibold text-ink">
            Identidad visual
          </h3>

          <div className="flex items-center gap-4">
            {logoUrl && !logoError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={`Logo de ${nombreVivo}`}
                onError={() => setLogoError(true)}
                className="w-16 h-16 rounded-control object-cover border border-border shrink-0 bg-canvas"
              />
            ) : (
              <div
                className="w-16 h-16 rounded-control flex items-center justify-center font-display text-[28px] font-extrabold text-white shrink-0 select-none"
                style={{ backgroundColor: colorSalonVivo }}
              >
                {inicialMonograma}
              </div>
            )}

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-sans text-xs font-semibold text-ink truncate">
                  Logo de {nombreVivo}
                </span>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoUrl(null);
                      setLogoError(false);
                    }}
                    className={`bg-transparent border-0 p-0 text-[11px] font-semibold text-ink-muted hover:text-carmesi cursor-pointer ${FOCO_VISIBLE}`}
                  >
                    Eliminar
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={subiendoLogo || guardando}
                  onClick={() => inputLogoRef.current?.click()}
                  className={`h-8 px-3 rounded-full bg-canvas hover:bg-surface-subtle border border-border text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${FOCO_VISIBLE}`}
                >
                  <Upload size={13} aria-hidden />
                  <span>{subiendoLogo ? 'Subiendo…' : logoUrl ? 'Cambiar logo' : 'Subir logo'}</span>
                </button>
                <span className="text-[11px] font-medium text-ink-muted">
                  Máx. 3 MB
                </span>
              </div>

              <input
                ref={inputLogoRef}
                type="file"
                accept={ALLOWED_VITRINA_MIMES.join(',')}
                className="hidden"
                onChange={(e) => void manejarArchivoLogo(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="vitrina-color-hex"
              className="block font-sans text-[11px] font-semibold text-ink-muted"
            >
              Color de acento del estudio
            </label>

            <div className="flex items-center h-11 rounded-[12px] border-[1.5px] border-border bg-surface overflow-hidden p-1 gap-2">
              <input
                type="color"
                aria-label="Elegir el color de acento del estudio en la paleta"
                value={colorSalonVivo.toLowerCase()}
                onChange={(e) => aplicarColorPrimario(e.target.value.toUpperCase())}
                className="w-9 h-9 shrink-0 p-0 border-0 rounded-[8px] bg-transparent cursor-pointer"
              />
              <input
                id="vitrina-color-hex"
                type="text"
                maxLength={7}
                value={primaryColor}
                onChange={(e) => aplicarColorPrimario(e.target.value)}
                placeholder={COLOR_RESPALDO_VITRINA_PUBLICA}
                className="flex-1 min-w-0 h-full px-2 bg-transparent border-0 outline-none v-mono text-[13px] font-semibold text-ink"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                { hex: COLOR_RESPALDO_VITRINA_PUBLICA, label: 'Obsidiana' },
                ...PRESETS_COLOR_PRIMARIO_VELI.filter((p) => p.hex !== '#111111'),
              ].map((preset) => {
                const activo = colorSalonVivo === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => aplicarColorPrimario(preset.hex)}
                    className={`h-7 px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${FOCO_VISIBLE} ${
                      activo
                        ? 'bg-cielo border-cielo-borde text-cielo-ink'
                        : 'bg-surface border-border text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full border border-border"
                      style={{ backgroundColor: preset.hex }}
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {avisoColor && (
              <p className="m-0 text-[11px] font-medium text-ink">
                {avisoColor}
              </p>
            )}
          </div>
        </section>

        {/* Bloque 2 · Información pública */}
        <section className="bg-surface rounded-bento border-[1.5px] border-border p-5 space-y-4">
          <h3 className="m-0 font-sans text-lg font-semibold text-ink">
            Información pública
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="block font-sans text-[11px] font-semibold text-ink-muted">
                Nombre comercial
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej. Olfatto"
                className="w-full h-10 px-3 rounded-[12px] border-[1.5px] border-border bg-surface font-sans text-xs font-medium text-ink"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block font-sans text-[11px] font-semibold text-ink-muted">
                Eslogan
              </span>
              <input
                type="text"
                maxLength={180}
                value={publicTagline}
                onChange={(e) => setPublicTagline(e.target.value)}
                placeholder="Ej. Agenda en línea y atención personalizada"
                className="w-full h-10 px-3 rounded-[12px] border-[1.5px] border-border bg-surface font-sans text-xs font-medium text-ink"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block font-sans text-[11px] font-semibold text-ink-muted">
                WhatsApp público
              </span>
              <input
                type="tel"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                placeholder="+57 300 000 0000"
                className="w-full h-10 px-3 rounded-[12px] border-[1.5px] border-border bg-surface v-mono text-xs font-medium text-ink"
              />
            </label>

            <div className="space-y-1.5">
              <label
                htmlFor="vitrina-slug-input"
                className="block font-sans text-[11px] font-semibold text-ink-muted"
              >
                Enlace personalizado
              </label>
              <div className="flex items-center h-10 rounded-[12px] border-[1.5px] border-border bg-surface overflow-hidden">
                <span className="px-2.5 text-xs v-mono text-ink-muted border-r border-border shrink-0">
                  /s/
                </span>
                <input
                  id="vitrina-slug-input"
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    void validarSlugEnVivo(e.target.value);
                  }}
                  placeholder="tu-estudio"
                  className="flex-1 min-w-0 h-full px-2.5 bg-transparent border-0 outline-none v-mono text-xs font-semibold text-ink"
                />
              </div>
              {estadoSlug.mensaje && (
                <p
                  className={`m-0 text-[11px] font-medium ${
                    estadoSlug.tipo === 'error'
                      ? 'text-carmesi'
                      : estadoSlug.tipo === 'ok'
                        ? 'text-menta'
                        : 'text-ink-muted'
                  }`}
                >
                  {estadoSlug.mensaje}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bloque 3 · Pie legal y visibilidad */}
        <section className="bg-surface rounded-bento border-[1.5px] border-border p-5 space-y-4">
          <h3 className="m-0 font-sans text-lg font-semibold text-ink">
            Pie legal y visibilidad
          </h3>

          <label className="block space-y-1.5">
            <span className="block font-sans text-[11px] font-semibold text-ink-muted">
              Pie legal
            </span>
            <input
              type="text"
              maxLength={280}
              value={legalFooter}
              onChange={(e) => setLegalFooter(e.target.value)}
              placeholder="Razón social y NIT (opcional)"
              className="w-full h-10 px-3 rounded-[12px] border-[1.5px] border-border bg-surface font-sans text-xs font-medium text-ink"
            />
          </label>

          <div className="pt-1 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="m-0 font-sans text-[13px] font-semibold text-ink">
                Vitrina visible al público
              </p>
              <p className="m-0 mt-0.5 text-[11px] font-medium text-ink-muted">
                {vitrinaVisible
                  ? 'Tus clientes pueden abrir tu enlace y enviar solicitudes.'
                  : 'Tu enlace está pausado temporalmente para el público.'}
              </p>
            </div>
            <InterruptorEstudioPop
              activo={vitrinaVisible}
              disabled={guardandoVisibilidad}
              etiquetaAria="Vitrina visible al público"
              onCambiar={onCambiarVisibilidad}
            />
          </div>
        </section>

        {/* Acciones de guardado */}
        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            disabled={guardando}
            onClick={cancelarCambios}
            className={`h-11 px-6 rounded-full bg-surface hover:bg-surface-subtle border-[1.5px] border-border font-sans text-[13px] font-semibold text-ink cursor-pointer transition-colors disabled:opacity-50 ${FOCO_VISIBLE}`}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || estadoSlug.tipo === 'error'}
            className={`tactil h-11 px-7 rounded-full bg-primary hover:bg-primary-hover border-primary-lip font-sans text-[13px] font-bold text-primary-fg cursor-pointer disabled:opacity-60 ${FOCO_VISIBLE}`}
          >
            {guardando ? 'Guardando…' : 'Guardar marca'}
          </button>
        </div>
      </form>

      {/* ── Columna derecha (40%): Vista previa sticky en escritorio ───── */}
      <aside
        aria-label="Vista previa en vivo de la página pública"
        className="hidden lg:flex lg:sticky lg:top-24 rounded-bento border-[1.5px] border-border p-6 flex-col gap-4"
        style={{ backgroundColor: '#EFECE6' }}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <h3 className="m-0 font-sans text-base font-semibold text-ink">
            Vista previa en vivo
          </h3>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              vitrinaVisible
                ? 'bg-menta-suave text-ink'
                : 'bg-mantequilla-suave text-ink'
            }`}
          >
            {vitrinaVisible ? 'En vivo' : 'Pausada'}
          </span>
        </div>

        {/* Marco limpio de teléfono */}
        <div className="mx-auto w-full max-w-[332px] bg-surface rounded-[30px] border-[1.5px] border-border p-5 flex flex-col items-center gap-3.5">
          <div className="h-4 flex items-start justify-center w-full" aria-hidden="true">
            <span className="block w-[52px] h-1 rounded-full bg-border" />
          </div>

          {logoUrl && !logoError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt=""
              onError={() => setLogoError(true)}
              className="w-12 h-12 rounded-control object-cover border border-border shrink-0"
            />
          ) : (
            <div
              className="w-12 h-12 rounded-control flex items-center justify-center font-display text-[26px] font-extrabold text-white shrink-0 select-none"
              style={{ backgroundColor: colorSalonVivo }}
            >
              {inicialMonograma}
            </div>
          )}

          <div className="text-center space-y-1 w-full">
            <p className="m-0 font-display text-[24px] font-extrabold leading-tight text-ink truncate">
              {nombreVivo}
            </p>
            <p className="m-0 font-sans text-xs font-medium text-ink-muted line-clamp-2">
              {esloganVivo}
            </p>
            <p className="m-0 font-sans text-[10px] font-semibold text-ink-muted">
              {ciudadViva}
            </p>
          </div>

          <div className="w-full h-9 px-3 rounded-[12px] bg-canvas flex items-center text-xs font-medium text-ink-muted">
            Buscar servicio…
          </div>

          <div className="w-full flex items-center gap-2 overflow-hidden">
            <span
              className="h-7 px-3.5 rounded-full inline-flex items-center text-[10px] font-semibold text-white shrink-0"
              style={{ backgroundColor: colorSalonVivo }}
            >
              Todas
            </span>
            {categoriasMuestra.map((cat) => (
              <span
                key={cat}
                className="h-7 px-3.5 rounded-full bg-surface border border-border inline-flex items-center text-[10px] font-semibold text-ink-muted shrink-0"
              >
                {cat}
              </span>
            ))}
          </div>

          <div className="w-full rounded-bento border-[1.5px] border-border bg-surface p-4 space-y-2 text-left">
            <p className="m-0 text-[10px] font-semibold text-ink-muted">
              {servicioMuestra.etiquetaChip}
              {servicioMuestra.duracionMinutos
                ? ` · ${servicioMuestra.duracionMinutos} min`
                : ''}
            </p>
            <p className="m-0 font-sans text-[15px] font-semibold leading-snug text-ink line-clamp-2">
              {servicioMuestra.nombre}
            </p>
            <p className="m-0 font-display text-xl font-extrabold tracking-[-0.03em] text-ink tabular-nums">
              {formatearPrecioCop(servicioMuestra.precioCop)} COP
            </p>
            <div
              className="h-10 w-full rounded-full flex items-center justify-center font-sans text-xs font-bold text-white"
              style={{ backgroundColor: colorSalonVivo }}
            >
              Agendar cita
            </div>
          </div>

          <p
            className="m-0 pt-1 text-[11px] font-semibold"
            style={{ color: colorSalonVivo }}
          >
            Escríbenos por WhatsApp
          </p>
        </div>

        <p className="m-0 text-xs font-medium leading-relaxed text-ink-muted">
          El acento del salón se aplica a su página pública, no a la interfaz de Veli.
        </p>
      </aside>
    </div>
  );
}
