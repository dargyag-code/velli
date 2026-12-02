'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  Clock,
  Info,
  LayoutGrid,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import {
  esColorMarcaProhibido,
  esSlugOrganizacionValido,
  guardarBrandSettingsOrganizacion,
  marcaSegura,
  normalizarHexVelvet,
  normalizarSlugOrganizacion,
  obtenerPresetsColorPorVertical,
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

const HEX_6_REGEX = /^#[0-9A-Fa-f]{6}$/;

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

  const presetsOrdenados = useMemo(
    () => obtenerPresetsColorPorVertical(org.vertical),
    [org.vertical]
  );

  const hexEntradaValida = useMemo(() => {
    const limpio = primaryColor.trim().toUpperCase();
    if (HEX_6_REGEX.test(limpio) && !esColorMarcaProhibido(limpio)) {
      return limpio;
    }
    return resolverColorAcentoVitrinaPublica(primaryColor);
  }, [primaryColor]);

  const marcaViva = useMemo(
    () => marcaSegura(hexEntradaValida),
    [hexEntradaValida]
  );

  const ajusteZonaMuerta = useMemo(() => {
    const limpio = primaryColor.trim().toUpperCase();
    if (!HEX_6_REGEX.test(limpio) || esColorMarcaProhibido(limpio)) return null;
    if (marcaViva.relleno !== limpio) {
      return {
        original: limpio,
        ajustado: marcaViva.relleno,
      };
    }
    return null;
  }, [primaryColor, marcaViva.relleno]);

  const claseBordeMarcaViva = marcaViva.bordeVisible
    ? 'border border-marca-trazo'
    : '';
  const claseRellenoMarcaViva =
    `bg-marca text-marca-texto ${claseBordeMarcaViva}`.trim();

  const estiloVariablesMarcaViva = useMemo(
    () =>
      ({
        '--marca-estudio': marcaViva.relleno,
        '--marca-estudio-texto': marcaViva.texto,
        '--marca-estudio-trazo': marcaViva.trazo,
      }) as React.CSSProperties,
    [marcaViva.relleno, marcaViva.texto, marcaViva.trazo]
  );

  const nombreVivo = displayName.trim() || org.name || 'Tu estudio';
  const inicialMonograma = (nombreVivo.charAt(0) || 'V').toUpperCase();
  const esloganVivo =
    publicTagline.trim() || 'Agenda en línea y atención personalizada';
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
    return lista.length > 0 ? lista : ['Corte', 'Color'];
  }, [itemsCatalogo]);

  const aplicarColorPrimario = (raw: string) => {
    if (esColorMarcaProhibido(raw)) {
      setPrimaryColor(COLOR_RESPALDO_VITRINA_PUBLICA);
      setAvisoColor(
        `Ese color no está disponible; se aplicó Tinta (${COLOR_RESPALDO_VITRINA_PUBLICA}).`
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
      showToast('Logotipo cargado. Pulsa Guardar cambios para publicarlo.', 'success');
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
        marcaViva.relleno,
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

  const guardadoDeshabilitado = estadoSlug.tipo === 'error';

  const chipVisibilidad = vitrinaVisible ? (
    <span className="h-6 px-2.5 rounded-full bg-exito-50 text-exito text-etiqueta inline-flex items-center gap-1.5 shrink-0">
      <CircleCheck size={14} aria-hidden="true" />
      <span>En vivo</span>
    </span>
  ) : (
    <span className="h-6 px-2.5 rounded-full bg-aviso-50 text-aviso text-etiqueta inline-flex items-center gap-1.5 shrink-0">
      <Clock size={14} aria-hidden="true" />
      <span>Pausada</span>
    </span>
  );

  const renderMuestraMarcaSegura = () => (
    <div style={estiloVariablesMarcaViva} className="space-y-4">
      {/* Cabecera de la vitrina simulada */}
      <div className="flex items-center gap-3">
        {logoUrl && !logoError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt=""
            onError={() => setLogoError(true)}
            className="w-10 h-10 rounded-control object-cover border border-borde shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-control bg-tinta text-lienzo text-etiqueta flex items-center justify-center shrink-0 select-none">
            {inicialMonograma}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="m-0 text-subtitulo text-tinta truncate">{nombreVivo}</p>
          <p className="m-0 text-leyenda text-tinta-2 truncate">
            {ciudadViva} · {esloganVivo}
          </p>
        </div>
      </div>

      {/* Cápsula de búsqueda con botón circular en marcaSegura */}
      <div className="h-14 pl-4 pr-1.5 rounded-full bg-lienzo border border-borde shadow-suave flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="block text-leyenda font-semibold text-tinta">Servicio</span>
          <span className="block text-secundario text-tinta-2 truncate">
            ¿Qué te quieres hacer?
          </span>
        </div>
        <span
          aria-label="Botón circular de búsqueda"
          className={`w-11 h-11 rounded-full inline-flex items-center justify-center shrink-0 ${claseRellenoMarcaViva}`}
        >
          <Search size={18} aria-hidden="true" />
        </span>
      </div>

      {/* Chip activo en marcaSegura + chips secundarios */}
      <div className="flex items-center gap-2 overflow-hidden">
        <span
          className={`h-11 px-4 rounded-full inline-flex items-center gap-1.5 text-secundario font-semibold shrink-0 ${claseRellenoMarcaViva}`}
        >
          <LayoutGrid size={16} aria-hidden="true" />
          <span>Todo</span>
        </span>
        {categoriasMuestra.map((cat) => (
          <span
            key={cat}
            className="h-11 px-3.5 rounded-full bg-lienzo border border-borde-control inline-flex items-center text-secundario text-tinta shrink-0"
          >
            {cat}
          </span>
        ))}
      </div>

      {/* Tarjeta de muestra sin marco + único botón Reservar en marcaSegura */}
      <div className="pt-2 border-t border-borde flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-14 h-14 rounded-foto bg-neutro flex items-center justify-center shrink-0">
            <Sparkles size={22} className="text-tinta-2" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="m-0 text-titulo-tarjeta text-tinta truncate">
              {servicioMuestra.nombre}
            </p>
            <p className="m-0 text-secundario text-tinta-2 tabular-nums">
              {servicioMuestra.etiquetaChip}
              {servicioMuestra.duracionMinutos
                ? ` · ${servicioMuestra.duracionMinutos} min`
                : ''}
            </p>
            <p className="m-0 text-titulo-tarjeta text-tinta tabular-nums">
              {formatearPrecioCop(servicioMuestra.precioCop)}
            </p>
          </div>
        </div>

        <span
          className={`h-12 px-5 rounded-control text-boton inline-flex items-center justify-center shrink-0 select-none ${claseRellenoMarcaViva}`}
        >
          Reservar
        </span>
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6 items-start">
      {/* ── Vista previa desplegable en móvil (< 1024px) ── */}
      <section
        aria-label="Vista previa móvil compacta"
        className="lg:hidden bg-bento rounded-bento border border-borde p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setVistaPreviaMovilAbierta((prev) => !prev)}
            aria-expanded={vistaPreviaMovilAbierta}
            className="min-h-[44px] flex-1 flex items-center justify-between gap-2 bg-transparent border-0 p-0 text-left cursor-pointer"
          >
            <span className="text-subtitulo text-tinta">Vista previa en vivo</span>
            <span className="inline-flex items-center gap-2 text-tinta-2">
              {vistaPreviaMovilAbierta ? (
                <ChevronUp size={18} aria-hidden="true" />
              ) : (
                <ChevronDown size={18} aria-hidden="true" />
              )}
            </span>
          </button>
          {chipVisibilidad}
        </div>

        {vistaPreviaMovilAbierta && (
          <div className="bg-lienzo rounded-tarjeta border border-borde p-4">
            {renderMuestraMarcaSegura()}
          </div>
        )}
      </section>

      {/* ── Columna izquierda: bloques bento del formulario ── */}
      <form onSubmit={guardarMarca} className="space-y-5">
        {/* Bloque 1 · Identidad visual y Color del estudio */}
        <section className="bg-bento rounded-bento border border-borde p-4 lg:p-6 space-y-5">
          <div className="space-y-1">
            <h3 className="m-0 text-titulo-seccion text-tinta">Identidad visual</h3>
            <p className="m-0 text-secundario text-tinta-2">
              Elige el logotipo y el color del estudio. Veli ajusta el contraste automáticamente para que los botones siempre se lean.
            </p>
          </div>

          {/* Logotipo */}
          <div className="bg-lienzo rounded-tarjeta border border-borde p-4 flex flex-wrap items-center gap-4">
            {logoUrl && !logoError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={`Logo de ${nombreVivo}`}
                onError={() => setLogoError(true)}
                className="w-16 h-16 rounded-control object-cover border border-borde shrink-0 bg-neutro"
              />
            ) : (
              <div className="w-16 h-16 rounded-control bg-tinta text-lienzo text-titulo-seccion flex items-center justify-center shrink-0 select-none">
                {inicialMonograma}
              </div>
            )}

            <div className="flex-1 min-w-[200px] space-y-2">
              <p className="m-0 text-secundario text-tinta truncate">
                Logo de {nombreVivo}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={subiendoLogo || guardando}
                  aria-disabled={subiendoLogo || guardando}
                  onClick={() => inputLogoRef.current?.click()}
                  className={`min-h-[44px] h-11 px-3.5 rounded-control text-secundario font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 ${
                    subiendoLogo || guardando
                      ? 'bg-bento text-tinta-2 border border-borde cursor-not-allowed'
                      : 'bg-lienzo hover:bg-bento border border-borde-control text-tinta cursor-pointer'
                  }`}
                >
                  <Upload size={16} aria-hidden="true" />
                  <span>
                    {subiendoLogo
                      ? 'Subiendo…'
                      : logoUrl
                        ? 'Cambiar logo'
                        : 'Subir logo'}
                  </span>
                </button>

                {logoUrl && (
                  <button
                    type="button"
                    disabled={guardando}
                    aria-disabled={guardando}
                    onClick={() => {
                      setLogoUrl(null);
                      setLogoError(false);
                    }}
                    className={`min-h-[44px] h-11 px-3.5 rounded-control text-secundario font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 ${
                      guardando
                        ? 'bg-bento text-tinta-2 border border-borde cursor-not-allowed'
                        : 'bg-lienzo hover:bg-error-50 border border-error text-error cursor-pointer'
                    }`}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    <span>Eliminar</span>
                  </button>
                )}

                <span className="text-leyenda text-tinta-2">Máx. 3 MB</span>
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

          {/* Color del estudio: 8 presets en grilla 4 × 2 + selector libre 16px */}
          <div className="space-y-4">
            <div className="space-y-1">
              <span className="block text-subtitulo text-tinta">Color del estudio</span>
              <span className="block text-secundario text-tinta-2">
                Sugeridos primero según tu especialidad visual; los 8 presets cumplen contraste reforzado.
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Presets de color"
              className="grid grid-cols-4 gap-3 max-w-md"
            >
              {presetsOrdenados.map((preset) => {
                const activo = hexEntradaValida === preset.hex;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    onClick={() => aplicarColorPrimario(preset.hex)}
                    className={`min-h-[44px] p-2 rounded-control bg-lienzo flex flex-col items-center gap-1.5 cursor-pointer transition-colors duration-150 ${
                      activo
                        ? 'border-2 border-tinta'
                        : 'border border-borde-control hover:bg-neutro'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-11 h-11 rounded-full border border-borde shrink-0"
                      style={{ backgroundColor: preset.hex }}
                    />
                    <span className="text-leyenda text-tinta">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Otro color + input hexadecimal a 16px (text-cuerpo font-mono) */}
            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div className="space-y-1.5">
                <label
                  htmlFor="vitrina-color-hex"
                  className="block text-secundario text-tinta"
                >
                  Otro color
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    aria-label="Elegir el color de acento del estudio en la paleta"
                    value={marcaViva.relleno.toLowerCase()}
                    onChange={(e) => aplicarColorPrimario(e.target.value.toUpperCase())}
                    className="w-12 h-12 p-1 shrink-0 rounded-control bg-lienzo border border-borde-control cursor-pointer"
                  />
                  <input
                    id="vitrina-color-hex"
                    type="text"
                    maxLength={7}
                    value={primaryColor}
                    onChange={(e) => aplicarColorPrimario(e.target.value)}
                    placeholder={COLOR_RESPALDO_VITRINA_PUBLICA}
                    aria-label="Código hexadecimal"
                    className="w-36 h-12 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo font-mono text-tinta placeholder:text-tinta-2"
                  />
                </div>
              </div>
            </div>

            {ajusteZonaMuerta && (
              <div
                role="status"
                className="rounded-tarjeta bg-aviso-50 border border-aviso p-3 flex items-center gap-2.5 text-secundario text-aviso"
              >
                <Info size={16} className="text-aviso shrink-0" aria-hidden="true" />
                <span>
                  Ajustamos tu color ({ajusteZonaMuerta.original} →{' '}
                  {ajusteZonaMuerta.ajustado}) para que el texto se lea con claridad.
                </span>
              </div>
            )}

            {avisoColor && (
              <div
                role="status"
                className="rounded-tarjeta bg-aviso-50 border border-aviso p-3 flex items-center gap-2.5 text-secundario text-aviso"
              >
                <Info size={16} className="text-aviso shrink-0" aria-hidden="true" />
                <span>{avisoColor}</span>
              </div>
            )}
          </div>
        </section>

        {/* Bloque 2 · Información pública */}
        <section className="bg-bento rounded-bento border border-borde p-4 lg:p-6 space-y-4">
          <h3 className="m-0 text-titulo-seccion text-tinta">Información pública</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="vitrina-nombre-comercial"
                className="block text-secundario text-tinta"
              >
                Nombre comercial
              </label>
              <input
                id="vitrina-nombre-comercial"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej. Casa Nativa"
                className="w-full h-12 sm:h-11 px-3.5 rounded-control border border-borde-control bg-lienzo text-cuerpo text-tinta placeholder:text-tinta-2"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vitrina-eslogan"
                className="block text-secundario text-tinta"
              >
                Eslogan
              </label>
              <input
                id="vitrina-eslogan"
                type="text"
                maxLength={180}
                value={publicTagline}
                onChange={(e) => setPublicTagline(e.target.value)}
                placeholder="Ej. Agenda en línea y atención personalizada"
                className="w-full h-12 sm:h-11 px-3.5 rounded-control border border-borde-control bg-lienzo text-cuerpo text-tinta placeholder:text-tinta-2"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vitrina-whatsapp-publico"
                className="block text-secundario text-tinta"
              >
                WhatsApp público
              </label>
              <input
                id="vitrina-whatsapp-publico"
                type="tel"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                placeholder="+57 300 000 0000"
                className="w-full h-12 sm:h-11 px-3.5 rounded-control border border-borde-control bg-lienzo text-cuerpo text-tinta tabular-nums placeholder:text-tinta-2"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vitrina-slug-input"
                className="block text-secundario text-tinta"
              >
                Enlace personalizado
              </label>
              <div
                className={`flex items-center h-12 sm:h-11 rounded-control bg-lienzo overflow-hidden ${
                  estadoSlug.tipo === 'error'
                    ? 'border border-error shadow-[inset_0_0_0_1px_var(--color-error)]'
                    : 'border border-borde-control'
                }`}
              >
                <span className="px-3 text-cuerpo font-mono text-tinta-2 border-r border-borde shrink-0">
                  /s/
                </span>
                <input
                  id="vitrina-slug-input"
                  type="text"
                  value={slug}
                  aria-invalid={estadoSlug.tipo === 'error'}
                  aria-describedby={
                    estadoSlug.mensaje ? 'vitrina-slug-feedback' : undefined
                  }
                  onChange={(e) => {
                    void validarSlugEnVivo(e.target.value);
                  }}
                  placeholder="tu-estudio"
                  className="flex-1 min-w-0 h-full px-3 bg-transparent border-0 outline-none text-cuerpo font-mono text-tinta placeholder:text-tinta-2"
                />
              </div>
              {estadoSlug.mensaje && (
                <p
                  id="vitrina-slug-feedback"
                  className={`m-0 text-secundario inline-flex items-center gap-1.5 ${
                    estadoSlug.tipo === 'error'
                      ? 'text-error'
                      : estadoSlug.tipo === 'ok'
                        ? 'text-exito'
                        : 'text-tinta-2'
                  }`}
                >
                  {estadoSlug.tipo === 'error' && (
                    <CircleAlert size={15} className="shrink-0" aria-hidden="true" />
                  )}
                  {estadoSlug.tipo === 'ok' && (
                    <CircleCheck size={15} className="shrink-0" aria-hidden="true" />
                  )}
                  <span>{estadoSlug.mensaje}</span>
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bloque 3 · Pie legal y visibilidad */}
        <section className="bg-bento rounded-bento border border-borde p-4 lg:p-6 space-y-4">
          <h3 className="m-0 text-titulo-seccion text-tinta">
            Pie legal y visibilidad
          </h3>

          <div className="space-y-1.5">
            <label
              htmlFor="vitrina-pie-legal"
              className="block text-secundario text-tinta"
            >
              Pie legal
            </label>
            <input
              id="vitrina-pie-legal"
              type="text"
              maxLength={280}
              value={legalFooter}
              onChange={(e) => setLegalFooter(e.target.value)}
              placeholder="Razón social y NIT (opcional)"
              className="w-full h-12 sm:h-11 px-3.5 rounded-control border border-borde-control bg-lienzo text-cuerpo text-tinta placeholder:text-tinta-2"
            />
          </div>

          <div className="bg-lienzo rounded-tarjeta border border-borde p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="m-0 text-cuerpo font-medium text-tinta">
                Vitrina visible al público
              </p>
              <p className="m-0 mt-0.5 text-secundario text-tinta-2">
                {vitrinaVisible
                  ? 'Tus clientes pueden abrir tu enlace y enviar solicitudes.'
                  : 'Tu enlace está pausado temporalmente para el público.'}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={vitrinaVisible}
              aria-label="Vitrina visible al público"
              disabled={guardandoVisibilidad}
              aria-disabled={guardandoVisibilidad}
              onClick={() => onCambiarVisibilidad(!vitrinaVisible)}
              className={`min-h-[44px] px-1 inline-flex items-center bg-transparent border-0 ${
                guardandoVisibilidad ? 'cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150 ${
                  guardandoVisibilidad
                    ? 'bg-bento border-borde'
                    : vitrinaVisible
                      ? 'bg-tinta border-tinta'
                      : 'bg-lienzo border-borde-control'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full transition-transform duration-150 ${
                    vitrinaVisible
                      ? 'translate-x-5 bg-lienzo'
                      : 'translate-x-0 bg-borde-control'
                  }`}
                />
              </span>
            </button>
          </div>
        </section>

        {/* Acciones de guardado: una sola acción coral en toda la vista */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          <button
            type="button"
            disabled={guardando}
            aria-disabled={guardando}
            onClick={cancelarCambios}
            className={`h-11 px-5 rounded-control text-boton transition-colors duration-150 ${
              guardando
                ? 'bg-bento text-tinta-2 border border-borde cursor-not-allowed'
                : 'bg-lienzo hover:bg-bento border border-borde-control text-tinta cursor-pointer'
            }`}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || guardadoDeshabilitado}
            aria-disabled={guardando || guardadoDeshabilitado}
            className={`h-11 px-6 rounded-control text-boton inline-flex items-center justify-center gap-2 transition-colors duration-150 ${
              guardadoDeshabilitado
                ? 'bg-bento text-tinta-2 border border-borde cursor-not-allowed'
                : 'bg-coral-600 hover:bg-coral-700 text-white border-0 cursor-pointer'
            }`}
          >
            {guardando ? (
              <>
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                <span>Guardando…</span>
              </>
            ) : (
              <span>Guardar cambios</span>
            )}
          </button>
        </div>
      </form>

      {/* ── Columna derecha: Vista previa en vivo sticky en escritorio ── */}
      <aside
        aria-label="Vista previa en vivo de la página pública"
        className="hidden lg:flex lg:sticky lg:top-24 bg-lienzo rounded-tarjeta border border-borde p-5 flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <div>
            <h3 className="m-0 text-subtitulo text-tinta">Vista previa en vivo</h3>
            <span className="text-leyenda text-tinta-2">
              Calculado con marcaSegura
            </span>
          </div>
          {chipVisibilidad}
        </div>

        <div className="bg-bento rounded-bento border border-borde p-4">
          <div className="bg-lienzo rounded-tarjeta border border-borde p-4">
            {renderMuestraMarcaSegura()}
          </div>
        </div>

        <p className="m-0 text-leyenda text-tinta-2">
          El acento del salón se aplica a su página pública, no a la interfaz de Veli.
        </p>
      </aside>
    </div>
  );
}
