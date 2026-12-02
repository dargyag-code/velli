'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  MessageCircle,
  Package,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import FilterBar from '@/components/v2/FilterBar';
import VelvetImageUploader from '@/components/v2/VelvetImageUploader';
import VelvetTopHeader from '@/components/v2/VelvetTopHeader';
import EstadoVacioPedidosVitrina from '@/components/vitrina/EstadoVacioPedidosVitrina';
import InterruptorEstudioPop from '@/components/vitrina/InterruptorEstudioPop';
import PanelMarcaEnlaceVitrina, {
  type EstadoInicialMarcaVitrina,
} from '@/components/vitrina/PanelMarcaEnlaceVitrina';
import PestanasVitrina, {
  idPanelVitrina,
  idPestanaVitrina,
} from '@/components/vitrina/PestanasVitrina';
import {
  actualizarServicioSalon,
  formatearPrecioCop,
  listarPlantillasVigentes,
  listarServiciosSalon,
  type PlantillaPrecio,
  type ServicioSalon,
} from '@/lib/cotizador';
import {
  VELI_DEFAULT_ACCENT_COLOR,
  obtenerBrandSettingsOrganizacion,
} from '@/lib/organizations';
import { getProfile } from '@/lib/profile';
import { APP_HOST, APP_URL } from '@/lib/sitio';
import { createClient } from '@/lib/supabase/client';
import { showToast } from '@/lib/toast';
import { contarConPlural } from '@/lib/utils';
import {
  COLOR_RESPALDO_VITRINA_PUBLICA,
  actualizarCatalogProduct,
  actualizarEstadoPublicOrder,
  actualizarVisibilidadVitrinaOrganizacion,
  clasificarPedidoVitrina,
  construirChipsEstadoPedidos,
  construirFiltrosEspecialidadCatalogo,
  construirItemsCatalogoPublico,
  construirPerfilVisibilidadServicio,
  crearCatalogProduct,
  eliminarCatalogProduct,
  esVitrinaPublicaVisible,
  filtrarItemsCatalogoPublico,
  filtrarPedidosVitrina,
  formatearFechaHoraBogotaPedido,
  listarCatalogProductsOrg,
  listarPublicOrdersOrg,
  listarVinculosPedidos,
  obtenerOrganizacionActivaPanel,
  puedeTransicionarEstadoPedido,
  resolverColorAcentoVitrinaPublica,
  resolverPestanaVitrina,
  type CatalogProduct,
  type CatalogProductVariant,
  type FiltroEspecialidadCatalogo,
  type FiltroEstadoPedidoVitrina,
  type FiltroTipoPedidoVitrina,
  type ItemCatalogoPublicoVitrina,
  type OrganizacionPanelResumen,
  type PestanaVitrina,
  type PublicOrder,
  type PublicOrderStatus,
  type TonoEstadoPedidoVitrina,
  type VariantGroupKind,
  type VinculosPedidosVitrina,
} from '@/lib/vitrina';
import {
  construirUrlAgendarPedido,
  construirUrlAtencionPedido,
  resolverPuentePedido,
  resumirPuenteVitrina,
  type PuentePedido,
  type VinculoCitaPedido,
} from '@/lib/vitrina/puente';
import { enlaceWhatsApp } from '@/lib/whatsapp';

const SIN_VINCULOS: VinculosPedidosVitrina = { citas: {}, cotizaciones: {} };

const FOCO_VISIBLE =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

const CLASES_TONO_ESTADO: Record<TonoEstadoPedidoVitrina, string> = {
  mantequilla: 'bg-mantequilla-suave text-ink',
  cielo: 'bg-cielo text-cielo-ink',
  menta: 'bg-menta-suave text-ink',
  carmesi: 'bg-carmesi-suave text-carmesi',
};

export default function VitrinaPanelPage() {
  const [cargando, setCargando] = useState(true);
  const [org, setOrg] = useState<OrganizacionPanelResumen | null>(null);
  const [pestana, setPestana] = useState<PestanaVitrina>('pedidos');

  // ── Estado Pestaña 1 · Pedidos y solicitudes ────────────────────────────
  const [orders, setOrders] = useState<PublicOrder[]>([]);
  const [vinculos, setVinculos] = useState<VinculosPedidosVitrina>(SIN_VINCULOS);
  const [busquedaPedidos, setBusquedaPedidos] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstadoPedidoVitrina>('todos');
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipoPedidoVitrina>('todos');
  const [actualizandoOrderId, setActualizandoOrderId] = useState<string | null>(null);

  // ── Estado Pestaña 2 · Catálogo público ─────────────────────────────────
  const [servicios, setServicios] = useState<ServicioSalon[]>([]);
  const [plantillas, setPlantillas] = useState<PlantillaPrecio[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');
  const [filtroEspecialidad, setFiltroEspecialidad] =
    useState<FiltroEspecialidadCatalogo>('todas');
  const [actualizandoItemKey, setActualizandoItemKey] = useState<string | null>(null);

  const [mostrarFormProducto, setMostrarFormProducto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [guardandoProducto, setGuardandoProducto] = useState(false);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Cuidado en casa');
  const [prodPriceCop, setProdPriceCop] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodInStock, setProdInStock] = useState(true);
  const [prodActive, setProdActive] = useState(true);
  const [prodVariants, setProdVariants] = useState<CatalogProductVariant[]>([]);
  const [varLabel, setVarLabel] = useState('');
  const [varGroup, setVarGroup] = useState<VariantGroupKind>('ml');
  const [varPriceOverride, setVarPriceOverride] = useState('');

  // ── Estado Pestaña 3 · Marca y enlace + visibilidad global ──────────────
  const [marcaInicial, setMarcaInicial] = useState<EstadoInicialMarcaVitrina | null>(null);
  const [vitrinaVisible, setVitrinaVisible] = useState(true);
  const [guardandoVisibilidad, setGuardandoVisibilidad] = useState(false);

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    try {
      const supabase = createClient();
      const [orgActiva, perfil] = await Promise.all([
        obtenerOrganizacionActivaPanel(supabase),
        getProfile().catch(() => null),
      ]);
      setOrg(orgActiva);

      if (orgActiva) {
        setVitrinaVisible(esVitrinaPublicaVisible(orgActiva.featureFlags));

        const [
          listaPedidos,
          listaProductos,
          listaServicios,
          listaPlantillas,
          brandResuelto,
        ] = await Promise.all([
          listarPublicOrdersOrg(orgActiva.id, supabase),
          listarCatalogProductsOrg(orgActiva.id, supabase),
          listarServiciosSalon({ soloActivos: true, client: supabase }).catch(
            () => [] as ServicioSalon[]
          ),
          listarPlantillasVigentes(supabase).catch(() => [] as PlantillaPrecio[]),
          obtenerBrandSettingsOrganizacion(supabase, orgActiva.id, {
            organizationId: orgActiva.id,
            nombreSalon: perfil?.nombreSalon || orgActiva.name,
            logoUrl: perfil?.logoUrl,
            colorPrimario: perfil?.colorPrimario,
          }).catch(() => null),
        ]);

        setOrders(listaPedidos);
        setProducts(listaProductos);
        setServicios(listaServicios);
        setPlantillas(listaPlantillas);
        setVinculos(
          await listarVinculosPedidos(listaPedidos, supabase).catch(() => SIN_VINCULOS)
        );

        setMarcaInicial({
          displayName: brandResuelto?.displayName ?? orgActiva.name ?? 'Mi estudio',
          primaryColor: resolverColorAcentoVitrinaPublica(brandResuelto?.primaryColor),
          accentColor: brandResuelto?.accentColor ?? VELI_DEFAULT_ACCENT_COLOR,
          publicTagline: brandResuelto?.publicTagline ?? '',
          legalFooter: brandResuelto?.legalFooter ?? '',
          whatsappPhone: orgActiva.whatsappPhone ?? perfil?.telefono ?? '',
          slug: orgActiva.slug,
          logoUrl: brandResuelto?.logoUrl ?? perfil?.logoUrl ?? null,
        });
      } else {
        setMarcaInicial(null);
      }
    } catch (err) {
      console.error('[vitrina.panel]', err);
      showToast('No se pudo cargar la vitrina', 'error');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  // ── Sincronización de pestaña en la URL (?pestana=catalogo | marca) ─────
  useEffect(() => {
    const pedida = new URLSearchParams(window.location.search).get('pestana');
    if (pedida) setPestana(resolverPestanaVitrina(pedida));
  }, []);

  const cambiarPestana = (siguiente: PestanaVitrina) => {
    setPestana(siguiente);
    try {
      const url = new URL(window.location.href);
      if (siguiente === 'pedidos') url.searchParams.delete('pestana');
      else url.searchParams.set('pestana', siguiente);
      window.history.replaceState(window.history.state, '', url.toString());
    } catch {
      // Sin History API: la pestaña sigue funcionando en memoria.
    }
  };

  const esAdmin = org?.role === 'owner' || org?.role === 'manager';
  const pestanaEfectiva: PestanaVitrina = !esAdmin ? 'pedidos' : pestana;
  const urlPublicaVitrina = org ? `${APP_URL}/s/${org.slug}` : null;
  const textoEnlacePublico = org ? `${APP_HOST}/s/${org.slug}` : `${APP_HOST}/s/tu-estudio`;

  const copiarEnlaceVitrina = async () => {
    if (!urlPublicaVitrina) return;
    try {
      await navigator.clipboard.writeText(urlPublicaVitrina);
      showToast('Enlace de tu vitrina copiado', 'success');
    } catch {
      showToast('No se pudo copiar el enlace', 'error');
    }
  };

  const compartirEnlaceVitrina = async () => {
    if (!urlPublicaVitrina) return;
    const nombreEstudio = marcaInicial?.displayName?.trim() || org?.name || 'nuestro estudio';
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: nombreEstudio,
          text: `Agenda tu cita o conoce nuestros servicios en ${nombreEstudio}:`,
          url: urlPublicaVitrina,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await copiarEnlaceVitrina();
  };

  const cambiarVisibilidadGlobal = async (siguiente: boolean) => {
    if (!org || !esAdmin || guardandoVisibilidad) return;
    const previo = vitrinaVisible;
    setVitrinaVisible(siguiente);
    setGuardandoVisibilidad(true);
    try {
      const confirmado = await actualizarVisibilidadVitrinaOrganizacion(org.id, siguiente);
      setVitrinaVisible(confirmado);
      setOrg((actual) =>
        actual
          ? {
              ...actual,
              featureFlags: {
                ...actual.featureFlags,
                vitrina_publica_visible: confirmado,
              },
            }
          : actual
      );
      showToast(
        confirmado
          ? 'Tu vitrina está en vivo para tus clientes'
          : 'Vitrina pausada temporalmente',
        'success'
      );
    } catch (err) {
      setVitrinaVisible(previo);
      showToast(
        err instanceof Error ? err.message : 'No se pudo cambiar la visibilidad',
        'error'
      );
    } finally {
      setGuardandoVisibilidad(false);
    }
  };

  // ── Puente de solicitudes de servicio (#16 · cero doble conteo) ─────────
  const puentePorPedido = useMemo(() => {
    const mapa = new Map<string, { puente: PuentePedido; cita: VinculoCitaPedido | null }>();
    for (const order of orders) {
      const cita = order.appointmentId ? vinculos.citas[order.appointmentId] ?? null : null;
      const cotizacion = order.cotizacionId
        ? vinculos.cotizaciones[order.cotizacionId] ?? null
        : null;
      mapa.set(order.id, { puente: resolverPuentePedido(order, { cita, cotizacion }), cita });
    }
    return mapa;
  }, [orders, vinculos]);

  const resumenPuente = useMemo(
    () => resumirPuenteVitrina([...puentePorPedido.values()].map((v) => v.puente.estado)),
    [puentePorPedido]
  );

  const chipsEstadoPedidos = useMemo(
    () => construirChipsEstadoPedidos(orders, puentePorPedido),
    [orders, puentePorPedido]
  );

  const pedidosFiltrados = useMemo(
    () =>
      filtrarPedidosVitrina(orders, puentePorPedido, {
        busqueda: busquedaPedidos,
        estado: filtroEstado,
        tipo: filtroTipo,
      }),
    [orders, puentePorPedido, busquedaPedidos, filtroEstado, filtroTipo]
  );

  const hayFiltrosPedidosActivos =
    Boolean(busquedaPedidos.trim()) || filtroEstado !== 'todos' || filtroTipo !== 'todos';

  const cambiarEstadoPedido = async (order: PublicOrder, next: PublicOrderStatus) => {
    if (!esAdmin || !puedeTransicionarEstadoPedido(order.status, next)) return;
    setActualizandoOrderId(order.id);
    try {
      const actualizado = await actualizarEstadoPublicOrder(order.id, next);
      setOrders((prev) => prev.map((o) => (o.id === actualizado.id ? actualizado : o)));
      showToast(`Pedido ${order.orderCode} actualizado`, 'success');
    } catch (err) {
      console.error('[vitrina.order.status]', err);
      showToast('No se pudo actualizar el estado del pedido', 'error');
    } finally {
      setActualizandoOrderId(null);
    }
  };

  // ── Catálogo público unificado (servicios + productos) ──────────────────
  const contextoEspecialidades = useMemo(
    () =>
      org
        ? { vertical: org.vertical, verticalesActivas: org.verticalesActivas }
        : null,
    [org]
  );

  const itemsCatalogo = useMemo(
    () =>
      construirItemsCatalogoPublico({
        servicios,
        plantillas,
        productos: products,
        contextoEspecialidades,
      }),
    [servicios, plantillas, products, contextoEspecialidades]
  );

  const filtrosCatalogo = useMemo(
    () => construirFiltrosEspecialidadCatalogo(itemsCatalogo, contextoEspecialidades),
    [itemsCatalogo, contextoEspecialidades]
  );

  const itemsCatalogoFiltrados = useMemo(
    () =>
      filtrarItemsCatalogoPublico(itemsCatalogo, {
        busqueda: busquedaCatalogo,
        especialidad: filtroEspecialidad,
      }),
    [itemsCatalogo, busquedaCatalogo, filtroEspecialidad]
  );

  const alternarVisibilidadItemCatalogo = async (
    item: ItemCatalogoPublicoVitrina,
    siguienteVisible: boolean
  ) => {
    if (!esAdmin || actualizandoItemKey) return;
    setActualizandoItemKey(item.key);
    try {
      if (item.tipo === 'servicio' && item.servicio) {
        const srv = item.servicio;
        const actualizado = await actualizarServicioSalon(srv.id, {
          perfilExtendido: construirPerfilVisibilidadServicio(
            srv.perfilExtendido,
            siguienteVisible
          ),
        });
        setServicios((prev) => prev.map((s) => (s.id === actualizado.id ? actualizado : s)));
        showToast(
          siguienteVisible
            ? `${srv.nombre} visible en tu vitrina`
            : `${srv.nombre} pausado en tu vitrina`,
          'success'
        );
      } else if (item.tipo === 'producto' && item.producto) {
        const prod = item.producto;
        const actualizado = await actualizarCatalogProduct(prod.id, {
          active: siguienteVisible,
        });
        setProducts((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
        showToast(
          siguienteVisible
            ? `${prod.name} visible en tu vitrina`
            : `${prod.name} pausado en tu vitrina`,
          'success'
        );
      }
    } catch (err) {
      console.error('[vitrina.catalogo.toggle]', err);
      showToast('No se pudo cambiar la visibilidad en la vitrina', 'error');
    } finally {
      setActualizandoItemKey(null);
    }
  };

  // ── CRUD de productos de tienda (`catalog_products`) ────────────────────
  const limpiarFormularioProducto = () => {
    setEditandoId(null);
    setProdName('');
    setProdCategory('Cuidado en casa');
    setProdPriceCop('');
    setProdDescription('');
    setProdImageUrl('');
    setProdInStock(true);
    setProdActive(true);
    setProdVariants([]);
    setVarLabel('');
    setVarPriceOverride('');
  };

  const iniciarEdicionProducto = (prod: CatalogProduct) => {
    setEditandoId(prod.id);
    setProdName(prod.name);
    setProdCategory(prod.category);
    setProdPriceCop(String(prod.priceCop));
    setProdDescription(prod.description ?? '');
    setProdImageUrl(prod.imageUrl ?? '');
    setProdInStock(prod.inStock);
    setProdActive(prod.active);
    setProdVariants(prod.variants);
    setMostrarFormProducto(true);
  };

  const agregarVarianteForm = () => {
    const etiqueta = varLabel.trim();
    if (!etiqueta) return;
    const precioNum = Number(varPriceOverride.replace(/\D/g, ''));
    const nueva: CatalogProductVariant = {
      id: `var-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: etiqueta,
      group: varGroup,
      ...(varPriceOverride.trim() && Number.isFinite(precioNum) && precioNum >= 0
        ? { priceOverrideCop: precioNum }
        : {}),
      inStock: true,
    };
    setProdVariants((prev) => [...prev, nueva]);
    setVarLabel('');
    setVarPriceOverride('');
  };

  const guardarProducto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org || !esAdmin || guardandoProducto) return;

    const nombreLimpio = prodName.trim();
    const precioLimpio = Number(prodPriceCop.replace(/\D/g, ''));
    if (!nombreLimpio) {
      showToast('Escribe el nombre del producto', 'error');
      return;
    }
    if (!Number.isFinite(precioLimpio) || precioLimpio < 0) {
      showToast('Ingresa un precio válido en COP', 'error');
      return;
    }

    setGuardandoProducto(true);
    try {
      if (editandoId) {
        const actualizado = await actualizarCatalogProduct(editandoId, {
          name: nombreLimpio,
          category: prodCategory,
          priceCop: precioLimpio,
          description: prodDescription,
          imageUrl: prodImageUrl,
          inStock: prodInStock,
          active: prodActive,
          variants: prodVariants,
        });
        setProducts((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
        showToast('Producto actualizado', 'success');
      } else {
        const creado = await crearCatalogProduct({
          organizationId: org.id,
          name: nombreLimpio,
          category: prodCategory,
          priceCop: precioLimpio,
          description: prodDescription,
          imageUrl: prodImageUrl,
          inStock: prodInStock,
          active: prodActive,
          variants: prodVariants,
          sortOrder: products.length,
        });
        setProducts((prev) => [creado, ...prev]);
        showToast('Producto publicado en tu vitrina', 'success');
      }
      limpiarFormularioProducto();
      setMostrarFormProducto(false);
    } catch (err) {
      console.error('[vitrina.product.save]', err);
      showToast('No se pudo guardar el producto', 'error');
    } finally {
      setGuardandoProducto(false);
    }
  };

  const toggleStockRapido = async (prod: CatalogProduct) => {
    if (!esAdmin) return;
    try {
      const actualizado = await actualizarCatalogProduct(prod.id, {
        inStock: !prod.inStock,
      });
      setProducts((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
      showToast(actualizado.inStock ? 'Marcado en stock' : 'Marcado agotado', 'success');
    } catch {
      showToast('No se pudo cambiar el stock', 'error');
    }
  };

  const borrarProducto = async (prod: CatalogProduct) => {
    if (!esAdmin || eliminandoId) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`¿Eliminar "${prod.name}" del catálogo público?`)
    ) {
      return;
    }
    setEliminandoId(prod.id);
    try {
      await eliminarCatalogProduct(prod.id);
      setProducts((prev) => prev.filter((p) => p.id !== prod.id));
      showToast('Producto eliminado del catálogo', 'success');
    } catch {
      showToast('No se pudo eliminar el producto', 'error');
    } finally {
      setEliminandoId(null);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink font-sans pb-16">
      <VelvetTopHeader
        nombreSalon={marcaInicial?.displayName || org?.name}
        ciudadSalon={org?.city ?? undefined}
        rolOrganizacion={org?.role ?? null}
        verticalOrganizacion={org?.vertical ?? null}
        verticalesActivasOrganizacion={org?.verticalesActivas}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* ── 1. Cabecera unificada de Vitrina y pedidos ─────────────────── */}
        <header className="space-y-3">
          <h1 className="m-0 font-display text-[30px] lg:text-[34px] font-extrabold leading-[1.2] tracking-[-0.03em] text-ink">
            Vitrina y pedidos
          </h1>

          {org && (
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 lg:gap-3">
              {/* Cápsula del enlace público */}
              <div className="h-10 sm:h-11 px-4 rounded-full bg-surface border-[1.5px] border-border flex items-center min-w-0 lg:flex-1 lg:max-w-[600px]">
                <span className="font-sans text-xs sm:text-[13px] font-medium text-ink-muted truncate">
                  {textoEnlacePublico}
                </span>
              </div>

              {/* Estado + acciones rápidas */}
              <div className="flex items-center justify-between sm:justify-start gap-2 flex-wrap">
                <span
                  className={`h-10 sm:h-11 px-4 rounded-full inline-flex items-center justify-center text-xs font-semibold shrink-0 ${
                    vitrinaVisible
                      ? 'bg-menta-suave text-ink'
                      : 'bg-mantequilla-suave text-ink'
                  }`}
                >
                  {vitrinaVisible ? 'En vivo' : 'Pausada'}
                </span>

                <button
                  type="button"
                  onClick={copiarEnlaceVitrina}
                  aria-label="Copiar enlace público"
                  className={`h-10 sm:h-11 px-4 rounded-full bg-surface hover:bg-surface-subtle border-[1.5px] border-border font-sans text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 ${FOCO_VISIBLE}`}
                >
                  <Copy size={13} aria-hidden />
                  <span>Copiar</span>
                </button>

                <button
                  type="button"
                  onClick={compartirEnlaceVitrina}
                  className={`h-10 sm:h-11 px-4 rounded-full bg-surface hover:bg-surface-subtle border-[1.5px] border-border font-sans text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 ${FOCO_VISIBLE}`}
                >
                  <Share2 size={13} aria-hidden />
                  <span>Compartir</span>
                </button>

                <Link
                  href={`/s/${org.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`h-10 sm:h-11 px-4 rounded-full bg-surface hover:bg-surface-subtle border-[1.5px] border-border font-sans text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center justify-center gap-1 no-underline transition-colors shrink-0 ${FOCO_VISIBLE}`}
                >
                  <span>Abrir</span>
                  <ArrowUpRight size={14} aria-hidden />
                </Link>
              </div>
            </div>
          )}

          {/* Control segmentado de las 3 pestañas */}
          {org && (
            <PestanasVitrina
              activa={pestanaEfectiva}
              onCambiar={cambiarPestana}
              soloPedidos={!esAdmin}
            />
          )}
        </header>

        {cargando ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton-shimmer h-32 rounded-bento" />
            ))}
          </div>
        ) : !org ? (
          <section className="bg-surface rounded-bento border-[1.5px] border-border p-8 text-center">
            <h2 className="m-0 font-display text-xl font-extrabold text-ink">
              Tu página pública aún se está activando
            </h2>
            <p className="mt-2 mb-0 text-sm text-ink-muted max-w-md mx-auto">
              Recarga la vista en unos segundos. Si este mensaje continúa, escríbenos a soporte para verificar tu estudio.
            </p>
          </section>
        ) : pestanaEfectiva === 'pedidos' ? (
          /* ── PESTAÑA 1 · PEDIDOS Y SOLICITUDES ─────────────────────────── */
          <div
            role="tabpanel"
            id={idPanelVitrina('pedidos')}
            aria-labelledby={idPestanaVitrina('pedidos')}
            className="space-y-4"
          >
            <FilterBar
              busqueda={busquedaPedidos}
              onBusquedaChange={setBusquedaPedidos}
              placeholder="Buscar pedido o cliente"
              categorias={chipsEstadoPedidos}
              categoriaActiva={filtroEstado}
              onCategoriaChange={setFiltroEstado}
              etiquetaCategorias="Estado de pedidos"
              acciones={
                <select
                  aria-label="Tipo de pedido"
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value as FiltroTipoPedidoVitrina)}
                  className={`h-8 max-w-[190px] sm:max-w-[260px] px-2.5 rounded-control bg-canvas border border-border font-sans text-xs font-semibold text-ink cursor-pointer ${FOCO_VISIBLE}`}
                >
                  <option value="todos">Solicitudes y tienda</option>
                  <option value="servicio">Solicitudes de servicio</option>
                  <option value="tienda">Pedidos de tienda</option>
                </select>
              }
            />

            {resumenPuente.solicitudes > 0 && (
              <p className="m-0 font-sans text-xs text-ink-muted tabular-nums">
                Solicitudes de servicio:{' '}
                <strong className="text-ink">
                  {contarConPlural(resumenPuente.porAgendar, 'por agendar', 'por agendar')}
                </strong>{' '}
                · {contarConPlural(resumenPuente.agendadas, 'agendada', 'agendadas')} ·{' '}
                {resumenPuente.enAtencion} en atención ·{' '}
                {contarConPlural(resumenPuente.cobradas, 'cobrada', 'cobradas')} en atención
              </p>
            )}

            {pedidosFiltrados.length === 0 ? (
              <EstadoVacioPedidosVitrina
                tieneFiltrosActivos={orders.length > 0 && hayFiltrosPedidosActivos}
                onCompartirVitrina={compartirEnlaceVitrina}
                onLimpiarFiltros={() => {
                  setBusquedaPedidos('');
                  setFiltroEstado('todos');
                  setFiltroTipo('todos');
                }}
              />
            ) : (
              <div className="space-y-3.5">
                {pedidosFiltrados.map((order) => {
                  const vinculoPuente = puentePorPedido.get(order.id);
                  const puente = vinculoPuente?.puente ?? null;
                  const citaPuente = vinculoPuente?.cita ?? null;
                  const clasificacion = clasificarPedidoVitrina(order, puente, citaPuente);
                  const ocupado = actualizandoOrderId === order.id;

                  const chatClienteUrl = enlaceWhatsApp(
                    order.customerPhone,
                    `Hola ${order.customerName}, te escribimos de ${marcaInicial?.displayName || org.name} sobre tu solicitud ${order.orderCode}.`
                  );

                  const mostrarBotonesConversion =
                    esAdmin &&
                    clasificacion.badgeConversion === null &&
                    puente !== null &&
                    (puente.puedeAgendar || puente.puedeAbrirAtencion);

                  return (
                    <article
                      key={order.id}
                      className="bg-surface rounded-bento border-[1.5px] border-border p-4 sm:p-5 space-y-3.5"
                    >
                      {/* Fila 1: Código + fecha en hora Bogotá y pill de estado */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="m-0 v-mono text-xs font-bold text-ink tabular-nums">
                            {order.orderCode}
                          </p>
                          <p className="m-0 mt-0.5 font-sans text-[11px] font-medium text-ink-muted tabular-nums">
                            {formatearFechaHoraBogotaPedido(order.createdAt)}
                          </p>
                        </div>

                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${CLASES_TONO_ESTADO[clasificacion.tonoEstado]}`}
                        >
                          {clasificacion.etiquetaEstado}
                        </span>
                      </div>

                      {/* Pill de tipo en móvil */}
                      <div className="lg:hidden">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold text-ink ${
                            order.orderType === 'service_inquiry'
                              ? 'bg-cielo'
                              : 'bg-rosa-suave'
                          }`}
                        >
                          {clasificacion.etiquetaTipo}
                        </span>
                      </div>

                      {/* Fila 2: Cliente, ítems solicitados y total COP */}
                      <div className="flex flex-col lg:flex-row lg:items-start gap-3 lg:gap-6">
                        <div className="lg:w-[240px] shrink-0 min-w-0">
                          <h3 className="m-0 font-sans text-[15px] font-semibold text-ink truncate">
                            {order.customerName}
                          </h3>
                          {chatClienteUrl ? (
                            <a
                              href={chatClienteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 mt-0.5 font-sans text-xs font-medium text-ink-muted hover:text-cielo-ink no-underline tabular-nums"
                            >
                              <MessageCircle size={12} aria-hidden />
                              <span>WhatsApp · {order.customerPhone}</span>
                            </a>
                          ) : (
                            <p className="m-0 mt-0.5 font-sans text-xs font-medium text-ink-muted tabular-nums">
                              WhatsApp · {order.customerPhone}
                            </p>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          {order.items.map((it, idx) => (
                            <p
                              key={`${order.id}-${idx}`}
                              className="m-0 font-sans text-[13px] font-medium text-ink leading-snug"
                            >
                              <span className="v-mono font-semibold tabular-nums">
                                {it.quantity} ×
                              </span>{' '}
                              {it.name}
                              {it.variantLabel ? (
                                <span className="text-ink-muted"> ({it.variantLabel})</span>
                              ) : null}
                              {order.items.length > 1 ? (
                                <span className="text-ink-muted tabular-nums">
                                  {' '}
                                  · {formatearPrecioCop(it.lineTotalCop)}
                                </span>
                              ) : null}
                            </p>
                          ))}
                          {order.notes && (
                            <p className="m-0 pt-1 text-xs text-ink-muted">
                              <strong className="text-ink">Nota:</strong> {order.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-baseline justify-between lg:flex-col lg:items-end lg:w-[160px] shrink-0 pt-1 lg:pt-0 border-t lg:border-t-0 border-surface-subtle">
                          <span className="lg:hidden font-sans text-[11px] font-medium text-ink-muted">
                            Total · COP
                          </span>
                          <span className="font-display text-2xl lg:text-[22px] font-extrabold tracking-[-0.03em] text-ink tabular-nums">
                            {formatearPrecioCop(order.totalCop)}
                          </span>
                          <span className="hidden lg:block font-sans text-[10px] font-medium text-ink-muted">
                            COP
                          </span>
                        </div>
                      </div>

                      {/* Fila 3: Pill de tipo (desktop) + acciones o vínculo sin doble conteo */}
                      <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                          <span
                            className={`hidden lg:inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold text-ink shrink-0 ${
                              order.orderType === 'service_inquiry'
                                ? 'bg-cielo'
                                : 'bg-rosa-suave'
                            }`}
                          >
                            {clasificacion.etiquetaTipo}
                          </span>

                          {clasificacion.badgeConversion && (
                            <p className="m-0 font-sans text-xs font-medium text-ink-muted">
                              {clasificacion.badgeConversion.nota}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2">
                          {clasificacion.badgeConversion ? (
                            <>
                              <Link
                                href={clasificacion.badgeConversion.href}
                                className={`px-3.5 py-1.5 rounded-full bg-menta-suave font-sans text-xs font-bold text-ink inline-flex items-center justify-center no-underline hover:opacity-90 ${FOCO_VISIBLE}`}
                              >
                                {clasificacion.badgeConversion.etiqueta}
                              </Link>
                              {esAdmin &&
                                puente?.estado === 'agendado' &&
                                puente.puedeAbrirAtencion && (
                                  <Link
                                    href={construirUrlAtencionPedido(order, citaPuente)}
                                    className={`h-9 px-4 rounded-full bg-surface hover:bg-surface-subtle border-[1.5px] border-border font-sans text-xs font-semibold text-ink inline-flex items-center justify-center no-underline transition-colors ${FOCO_VISIBLE}`}
                                  >
                                    <span>Abrir en atención</span>
                                  </Link>
                                )}
                            </>
                          ) : mostrarBotonesConversion && puente ? (
                            <>
                              {puente.puedeAgendar && (
                                <Link
                                  href={construirUrlAgendarPedido(order)}
                                  className={`tactil h-10 px-5 rounded-full bg-primary hover:bg-primary-hover border-primary-lip font-sans text-[13px] font-bold text-primary-fg inline-flex items-center justify-center no-underline ${FOCO_VISIBLE}`}
                                >
                                  <span>Agendar cita</span>
                                </Link>
                              )}
                              {puente.puedeAbrirAtencion && (
                                <Link
                                  href={construirUrlAtencionPedido(
                                    order,
                                    puente.atencionDesdeCita ? citaPuente : null
                                  )}
                                  className={`h-10 px-5 rounded-full bg-surface hover:bg-surface-subtle border-[1.5px] border-border font-sans text-[13px] font-semibold text-ink inline-flex items-center justify-center no-underline transition-colors ${FOCO_VISIBLE}`}
                                >
                                  <span>Abrir en atención</span>
                                </Link>
                              )}
                            </>
                          ) : esAdmin && order.orderType === 'product_cart' ? (
                            <>
                              {puedeTransicionarEstadoPedido(order.status, 'confirmed') && (
                                <button
                                  type="button"
                                  disabled={ocupado}
                                  onClick={() => cambiarEstadoPedido(order, 'confirmed')}
                                  className={`tactil h-10 px-4 rounded-full bg-primary hover:bg-primary-hover border-primary-lip font-sans text-xs font-bold text-primary-fg inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${FOCO_VISIBLE}`}
                                >
                                  <Check size={14} aria-hidden />
                                  <span>Confirmar pedido</span>
                                </button>
                              )}
                              {puedeTransicionarEstadoPedido(order.status, 'completed') && (
                                <button
                                  type="button"
                                  disabled={ocupado}
                                  onClick={() => cambiarEstadoPedido(order, 'completed')}
                                  className={`h-10 px-4 rounded-full bg-menta-suave hover:opacity-90 border-0 font-sans text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${FOCO_VISIBLE}`}
                                >
                                  <CheckCircle2 size={14} aria-hidden />
                                  <span>Marcar completado</span>
                                </button>
                              )}
                              {puedeTransicionarEstadoPedido(order.status, 'cancelled') && (
                                <button
                                  type="button"
                                  disabled={ocupado}
                                  onClick={() => cambiarEstadoPedido(order, 'cancelled')}
                                  className={`h-10 px-3.5 rounded-full bg-carmesi-suave border-0 font-sans text-xs font-bold text-carmesi inline-flex items-center justify-center cursor-pointer disabled:opacity-50 ${FOCO_VISIBLE}`}
                                >
                                  Cancelar
                                </button>
                              )}
                            </>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : pestanaEfectiva === 'catalogo' ? (
          /* ── PESTAÑA 2 · CATÁLOGO PÚBLICO ──────────────────────────────── */
          <div
            role="tabpanel"
            id={idPanelVitrina('catalogo')}
            aria-labelledby={idPestanaVitrina('catalogo')}
            className="space-y-4"
          >
            <FilterBar
              busqueda={busquedaCatalogo}
              onBusquedaChange={setBusquedaCatalogo}
              placeholder="Buscar servicio o producto"
              categorias={filtrosCatalogo}
              categoriaActiva={filtroEspecialidad}
              onCategoriaChange={setFiltroEspecialidad}
              etiquetaCategorias="Especialidades del catálogo"
              acciones={
                esAdmin && !mostrarFormProducto ? (
                  <button
                    type="button"
                    onClick={() => {
                      limpiarFormularioProducto();
                      setMostrarFormProducto(true);
                    }}
                    className={`tactil h-8 px-3.5 rounded-full bg-primary hover:bg-primary-hover border-primary-lip font-sans text-xs font-bold text-primary-fg inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${FOCO_VISIBLE}`}
                  >
                    <Plus size={14} aria-hidden />
                    <span>Nuevo producto</span>
                  </button>
                ) : undefined
              }
            />

            {mostrarFormProducto && esAdmin && (
              <form
                onSubmit={guardarProducto}
                className="bg-surface rounded-bento border-[1.5px] border-border p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="m-0 font-display text-xl font-extrabold text-ink">
                    {editandoId ? 'Editar producto' : 'Nuevo producto de tienda'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      limpiarFormularioProducto();
                      setMostrarFormProducto(false);
                    }}
                    aria-label="Cerrar formulario de producto"
                    className={`w-8 h-8 rounded-full bg-canvas border border-border text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer ${FOCO_VISIBLE}`}
                  >
                    <X size={15} aria-hidden />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <label className="block sm:col-span-2 space-y-1">
                    <span className="block text-[11px] font-semibold text-ink-muted">
                      Nombre comercial *
                    </span>
                    <input
                      type="text"
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="Ej. Kit de cuidado en casa"
                      className="w-full h-10 bg-surface border-[1.5px] border-border rounded-[12px] px-3.5 text-sm text-ink"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-[11px] font-semibold text-ink-muted">
                      Precio público COP *
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      required
                      value={prodPriceCop}
                      onChange={(e) => setProdPriceCop(e.target.value)}
                      placeholder="65000"
                      className="w-full h-10 bg-surface border-[1.5px] border-border rounded-[12px] px-3.5 text-sm v-mono tabular-nums text-ink"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-semibold text-ink-muted">
                      Categoría
                    </span>
                    <input
                      type="text"
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      placeholder="Cuidado en casa, kits, accesorios…"
                      className="w-full h-10 bg-surface border-[1.5px] border-border rounded-[12px] px-3.5 text-sm text-ink"
                    />
                  </label>

                  <VelvetImageUploader
                    organizationId={org.id}
                    folder="products"
                    label="Fotografía del producto"
                    helperText="JPG, PNG o WebP · máx. 3 MB"
                    shape="landscape"
                    value={prodImageUrl || null}
                    onChange={(nextUrl) => setProdImageUrl(nextUrl ?? '')}
                    disabled={guardandoProducto}
                  />
                </div>

                <label className="block space-y-1">
                  <span className="block text-[11px] font-semibold text-ink-muted">
                    Descripción breve
                  </span>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    placeholder="Beneficios principales y modo de uso en casa…"
                    className="w-full bg-surface border-[1.5px] border-border rounded-[12px] px-3.5 py-2.5 text-sm text-ink resize-none"
                  />
                </label>

                {/* Variantes opcionales */}
                <div className="p-4 rounded-control bg-canvas border border-border space-y-3">
                  <span className="block text-[11px] font-semibold text-ink-muted">
                    Variantes opcionales (ml / talla / aroma / presentación)
                  </span>

                  {prodVariants.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {prodVariants.map((v) => (
                        <span
                          key={v.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-border v-mono text-xs text-ink tabular-nums"
                        >
                          {v.label}
                          {v.priceOverrideCop !== undefined &&
                            ` · ${formatearPrecioCop(v.priceOverrideCop)}`}
                          <button
                            type="button"
                            onClick={() =>
                              setProdVariants((prev) => prev.filter((x) => x.id !== v.id))
                            }
                            aria-label={`Quitar variante ${v.label}`}
                            className="p-0.5 bg-transparent border-0 text-ink-muted hover:text-carmesi cursor-pointer"
                          >
                            <X size={12} aria-hidden />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <select
                      value={varGroup}
                      onChange={(e) => setVarGroup(e.target.value as VariantGroupKind)}
                      className="min-w-0 h-9 bg-surface border border-border rounded-[10px] px-3 text-xs text-ink"
                    >
                      <option value="ml">Mililitros (ml)</option>
                      <option value="presentacion">Presentación</option>
                      <option value="aroma">Aroma</option>
                      <option value="talla">Talla</option>
                    </select>
                    <input
                      type="text"
                      value={varLabel}
                      onChange={(e) => setVarLabel(e.target.value)}
                      placeholder="Ej. 250 ml"
                      className="min-w-0 h-9 bg-surface border border-border rounded-[10px] px-3 text-xs text-ink"
                    />
                    <input
                      type="number"
                      min={0}
                      value={varPriceOverride}
                      onChange={(e) => setVarPriceOverride(e.target.value)}
                      placeholder="Precio (opcional)"
                      className="min-w-0 h-9 bg-surface border border-border rounded-[10px] px-3 text-xs v-mono tabular-nums text-ink"
                    />
                    <button
                      type="button"
                      onClick={agregarVarianteForm}
                      className="min-w-0 h-9 px-3 rounded-full bg-surface hover:bg-surface-subtle border border-border text-xs font-semibold text-ink cursor-pointer"
                    >
                      + Añadir variante
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-4 text-xs font-semibold text-ink">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodInStock}
                        onChange={(e) => setProdInStock(e.target.checked)}
                      />
                      <span>Disponible en stock</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodActive}
                        onChange={(e) => setProdActive(e.target.checked)}
                      />
                      <span>Visible en vitrina</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        limpiarFormularioProducto();
                        setMostrarFormProducto(false);
                      }}
                      className={`h-10 px-5 rounded-full bg-surface border-[1.5px] border-border text-xs font-semibold text-ink cursor-pointer ${FOCO_VISIBLE}`}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoProducto}
                      className={`tactil h-10 px-6 rounded-full bg-primary hover:bg-primary-hover border-primary-lip text-xs font-bold text-primary-fg cursor-pointer disabled:opacity-60 ${FOCO_VISIBLE}`}
                    >
                      {guardandoProducto ? 'Guardando…' : 'Guardar producto'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {itemsCatalogoFiltrados.length === 0 ? (
              <section className="bg-surface rounded-bento border-[1.5px] border-border p-10 text-center">
                <Package size={26} className="text-ink-muted mx-auto mb-3" aria-hidden />
                <h2 className="m-0 font-display text-xl font-extrabold text-ink">
                  {itemsCatalogo.length === 0
                    ? 'Tu catálogo público está vacío'
                    : 'No encontramos servicios ni productos con ese filtro'}
                </h2>
                <p className="mt-1.5 mb-0 text-xs text-ink-muted max-w-sm mx-auto leading-relaxed">
                  {itemsCatalogo.length === 0
                    ? 'Configura tus servicios en Catálogo y equipo o agrega productos de tienda para publicarlos en tu enlace.'
                    : 'Prueba con otra especialidad o limpia el texto del buscador.'}
                </p>
              </section>
            ) : (
              <section className="bg-surface rounded-bento border-[1.5px] border-border overflow-hidden">
                <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_140px_140px_100px_170px] gap-4 px-5 h-11 items-center bg-crema border-b border-surface-subtle text-[11px] font-semibold text-ink-muted">
                  <span>Servicio o producto</span>
                  <span>Especialidad</span>
                  <span>Precio · COP</span>
                  <span>Duración</span>
                  <span>En la vitrina</span>
                </div>

                <div className="divide-y divide-surface-subtle">
                  {itemsCatalogoFiltrados.map((item) => {
                    const bloqueado = actualizandoItemKey === item.key;
                    const esProd = item.tipo === 'producto';
                    return (
                      <div
                        key={item.key}
                        className="px-4 sm:px-5 py-3.5 flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_140px_140px_100px_170px] gap-2.5 md:gap-4 md:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="m-0 font-sans text-sm font-semibold text-ink truncate">
                              {item.nombre}
                            </p>
                            {esProd && item.producto && esAdmin && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => toggleStockRapido(item.producto!)}
                                  className="h-6 px-2 rounded-full bg-canvas hover:bg-surface-subtle border border-border text-[10px] font-semibold text-ink cursor-pointer"
                                >
                                  {item.producto.inStock ? 'En stock' : 'Activar stock'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => iniciarEdicionProducto(item.producto!)}
                                  aria-label={`Editar ${item.nombre}`}
                                  className="w-6 h-6 rounded-full bg-canvas hover:bg-surface-subtle border border-border text-ink inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Edit3 size={11} aria-hidden />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => borrarProducto(item.producto!)}
                                  aria-label={`Eliminar ${item.nombre}`}
                                  className="w-6 h-6 rounded-full bg-carmesi-suave border-0 text-carmesi inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 size={11} aria-hidden />
                                </button>
                              </div>
                            )}
                          </div>
                          {item.subtitulo && (
                            <p className="m-0 mt-0.5 font-sans text-[11px] font-medium text-ink-muted truncate">
                              {item.subtitulo}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between md:justify-start gap-2">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold text-ink ${
                              esProd ? 'bg-rosa-suave' : 'bg-cielo'
                            }`}
                          >
                            {item.etiquetaChip}
                          </span>

                          <span className="md:hidden font-display text-lg font-extrabold tracking-[-0.03em] text-ink tabular-nums">
                            {formatearPrecioCop(item.precioCop)}
                          </span>
                        </div>

                        <p className="hidden md:block m-0 font-display text-xl font-extrabold tracking-[-0.03em] text-ink tabular-nums">
                          {formatearPrecioCop(item.precioCop)}
                        </p>

                        <p className="hidden md:block m-0 font-sans text-[13px] font-medium text-ink-muted tabular-nums">
                          {item.duracionMinutos ? `${item.duracionMinutos} min` : '—'}
                        </p>

                        <div className="flex items-center justify-between md:justify-start gap-2">
                          <span className="md:hidden text-xs font-medium text-ink-muted tabular-nums">
                            {item.duracionMinutos ? `${item.duracionMinutos} min` : 'Tienda'}
                          </span>
                          <InterruptorEstudioPop
                            activo={item.visibleEnVitrina}
                            disabled={!esAdmin || bloqueado}
                            etiquetaAria={`Visibilidad en vitrina de ${item.nombre}`}
                            textoVisible="Visible"
                            textoOculto="Oculto"
                            onCambiar={(sig) => void alternarVisibilidadItemCatalogo(item, sig)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <p className="m-0 font-sans text-xs font-medium text-ink-muted">
              Los cambios de visibilidad se aplican a tu menú público ({COLOR_RESPALDO_VITRINA_PUBLICA === '#151828' ? textoEnlacePublico : ''}).
            </p>
          </div>
        ) : (
          /* ── PESTAÑA 3 · MARCA Y ENLACE ────────────────────────────────── */
          <div
            role="tabpanel"
            id={idPanelVitrina('marca')}
            aria-labelledby={idPestanaVitrina('marca')}
          >
            {marcaInicial && (
              <PanelMarcaEnlaceVitrina
                org={org}
                inicial={marcaInicial}
                vitrinaVisible={vitrinaVisible}
                guardandoVisibilidad={guardandoVisibilidad}
                onCambiarVisibilidad={(sig) => void cambiarVisibilidadGlobal(sig)}
                onMarcaGuardada={({ brand, slug, nombreComercial, whatsappPhone }) => {
                  setMarcaInicial(brand);
                  setOrg((prev) =>
                    prev
                      ? {
                          ...prev,
                          name: nombreComercial,
                          slug,
                          whatsappPhone,
                        }
                      : prev
                  );
                }}
                itemsCatalogo={itemsCatalogo}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
