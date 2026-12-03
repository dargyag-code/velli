'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Ban,
  CalendarCheck,
  CalendarPlus,
  Check,
  CircleCheck,
  Clock,
  ConciergeBell,
  Copy,
  Hourglass,
  MessageCircle,
  Package,
  PackageCheck,
  PackageX,
  Pencil,
  Plus,
  Share2,
  ShoppingBag,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import ChipAire, { type TonoChipAire } from '@/components/aire/ChipAire';
import {
  CLASE_BOTON_DESTRUCTIVO,
  CLASE_BOTON_FANTASMA,
  CLASE_BOTON_PRIMARIO,
  CLASE_BOTON_SECUNDARIO,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
} from '@/components/aire/clases';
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
  type ClasificacionPedidoVitrina,
  type FiltroEspecialidadCatalogo,
  type FiltroEstadoPedidoVitrina,
  type FiltroTipoPedidoVitrina,
  type ItemCatalogoPublicoVitrina,
  type OrganizacionPanelResumen,
  type PestanaVitrina,
  type PublicOrder,
  type PublicOrderStatus,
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
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta';

/** Estado del pedido (DESIGN.md §4): tono semántico + ícono, nunca solo color. */
const ESTADO_PEDIDO: Record<
  ClasificacionPedidoVitrina['etiquetaEstado'],
  { tono: TonoChipAire; icono: LucideIcon }
> = {
  Pendiente: { tono: 'aviso', icono: Clock },
  'En curso': { tono: 'info', icono: Hourglass },
  Agendado: { tono: 'info', icono: CalendarCheck },
  Completado: { tono: 'exito', icono: CircleCheck },
  Cobrado: { tono: 'exito', icono: CircleCheck },
  // Cancelar es una decisión, no un error: neutro.
  Cancelado: { tono: 'neutro', icono: Ban },
};

/** Botón de solo ícono, fantasma (44 × 44). */
const CLASE_ICONO_FANTASMA =
  'w-11 h-11 rounded-control bg-transparent hover:bg-neutro border border-transparent text-tinta inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors';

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
    <div className="min-h-screen bg-lienzo text-tinta font-sans pb-16">
      <VelvetTopHeader
        nombreSalon={marcaInicial?.displayName || org?.name}
        ciudadSalon={org?.city ?? undefined}
        rolOrganizacion={org?.role ?? null}
        verticalOrganizacion={org?.vertical ?? null}
        verticalesActivasOrganizacion={org?.verticalesActivas}
        // Una sola acción coral por vista: «Marca y enlace» guarda con la suya,
        // «Catálogo» publica con «Nuevo producto» / «Guardar producto» y el
        // estado vacío de pedidos invita con «Compartir mi vitrina». En esos
        // casos la cabecera pasa a secundario.
        accionPrimariaEnPagina={
          Boolean(org) &&
          !cargando &&
          ((pestanaEfectiva === 'marca' && Boolean(marcaInicial)) ||
            (pestanaEfectiva === 'catalogo' && esAdmin) ||
            (pestanaEfectiva === 'pedidos' && pedidosFiltrados.length === 0))
        }
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* ── 1. Cabecera unificada de Vitrina y pedidos ─────────────────── */}
        <header className="space-y-3">
          <h1 className="m-0 text-titulo-pagina text-tinta">
            Vitrina y pedidos
          </h1>

          {org && (
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 lg:gap-3">
              {/* Cápsula del enlace público */}
              <div className="h-11 px-3.5 rounded-control bg-bento border border-borde flex items-center min-w-0 lg:flex-1 lg:max-w-[600px]">
                <span className="text-secundario font-medium text-tinta truncate">
                  {textoEnlacePublico}
                </span>
              </div>

              {/* Estado + acciones rápidas */}
              <div className="flex items-center justify-between sm:justify-start gap-2 flex-wrap">
                {vitrinaVisible ? (
                  <ChipAire tono="exito" icono={CircleCheck} className="shrink-0">
                    En vivo
                  </ChipAire>
                ) : (
                  <ChipAire tono="aviso" icono={Clock} className="shrink-0">
                    Pausada
                  </ChipAire>
                )}

                <button
                  type="button"
                  onClick={copiarEnlaceVitrina}
                  aria-label="Copiar enlace público"
                  className={`shrink-0 ${CLASE_BOTON_SECUNDARIO_COMPACTO}`}
                >
                  <Copy size={16} aria-hidden="true" />
                  <span>Copiar</span>
                </button>

                <button
                  type="button"
                  onClick={compartirEnlaceVitrina}
                  className={`shrink-0 ${CLASE_BOTON_SECUNDARIO_COMPACTO}`}
                >
                  <Share2 size={16} aria-hidden="true" />
                  <span>Compartir</span>
                </button>

                <Link
                  href={`/s/${org.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`shrink-0 ${CLASE_BOTON_SECUNDARIO_COMPACTO}`}
                >
                  <span>Abrir</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}

          {/* Pestañas subrayadas: Pedidos · Catálogo · Marca y enlace */}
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
          <section className="bg-lienzo rounded-bento border border-borde p-8 text-center">
            <h2 className="m-0 text-titulo-seccion text-tinta">
              Tu página pública aún se está activando
            </h2>
            <p className="mt-2 mb-0 text-secundario text-tinta-2 max-w-md mx-auto">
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
                  className={`max-w-[190px] sm:max-w-[260px] cursor-pointer h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2 ${FOCO_VISIBLE}`}
                >
                  <option value="todos">Solicitudes y tienda</option>
                  <option value="servicio">Solicitudes de servicio</option>
                  <option value="tienda">Pedidos de tienda</option>
                </select>
              }
            />

            {resumenPuente.solicitudes > 0 && (
              <p className="m-0 text-secundario text-tinta-2 tabular-nums">
                Solicitudes de servicio:{' '}
                <strong className="text-tinta">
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
                      className="bg-lienzo rounded-bento border border-borde p-4 sm:p-5 space-y-3.5"
                    >
                      {/* Fila 1: Código + fecha en hora Bogotá y pill de estado */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="m-0 font-mono text-codigo text-tinta">
                            {order.orderCode}
                          </p>
                          <p className="m-0 mt-0.5 text-secundario text-tinta-2 tabular-nums">
                            {formatearFechaHoraBogotaPedido(order.createdAt)}
                          </p>
                        </div>

                        <ChipAire
                          tono={ESTADO_PEDIDO[clasificacion.etiquetaEstado].tono}
                          icono={ESTADO_PEDIDO[clasificacion.etiquetaEstado].icono}
                          className="shrink-0"
                        >
                          {clasificacion.etiquetaEstado}
                        </ChipAire>
                      </div>

                      {/* Pill de tipo en móvil */}
                      <div className="lg:hidden">
                        <ChipAire
                          tono="neutro-tinta"
                          icono={order.orderType === 'service_inquiry' ? ConciergeBell : ShoppingBag}
                        >
                          {clasificacion.etiquetaTipo}
                        </ChipAire>
                      </div>

                      {/* Fila 2: Cliente, ítems solicitados y total COP */}
                      <div className="flex flex-col lg:flex-row lg:items-start gap-3 lg:gap-6">
                        <div className="lg:w-[240px] shrink-0 min-w-0">
                          <h3 className="m-0 text-subtitulo text-tinta truncate">
                            {order.customerName}
                          </h3>
                          {chatClienteUrl ? (
                            <a
                              href={chatClienteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 min-h-[44px] text-secundario font-medium text-tinta-2 hover:text-tinta no-underline hover:underline underline-offset-2 tabular-nums"
                            >
                              <MessageCircle size={16} aria-hidden="true" />
                              <span>WhatsApp · {order.customerPhone}</span>
                            </a>
                          ) : (
                            <p className="m-0 mt-0.5 text-secundario font-medium text-tinta-2 tabular-nums">
                              WhatsApp · {order.customerPhone}
                            </p>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          {order.items.map((it, idx) => (
                            <p
                              key={`${order.id}-${idx}`}
                              className="m-0 text-secundario font-medium text-tinta"
                            >
                              <span className="font-semibold tabular-nums">
                                {it.quantity} ×
                              </span>{' '}
                              {it.name}
                              {it.variantLabel ? (
                                <span className="text-tinta-2"> ({it.variantLabel})</span>
                              ) : null}
                              {order.items.length > 1 ? (
                                <span className="text-tinta-2 tabular-nums">
                                  {' '}
                                  · {formatearPrecioCop(it.lineTotalCop)}
                                </span>
                              ) : null}
                            </p>
                          ))}
                          {order.notes && (
                            <p className="m-0 pt-1 text-secundario text-tinta-2">
                              <strong className="text-tinta">Nota:</strong> {order.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-baseline justify-between lg:flex-col lg:items-end lg:w-[160px] shrink-0 pt-1 lg:pt-0 border-t lg:border-t-0 border-borde">
                          <span className="lg:hidden text-secundario text-tinta-2">
                            Total · COP
                          </span>
                          <span className="text-cifra-kpi text-tinta tabular-nums sm:text-cifra-kpi-escritorio">
                            {formatearPrecioCop(order.totalCop)}
                          </span>
                          <span className="hidden lg:block text-secundario text-tinta-2">
                            COP
                          </span>
                        </div>
                      </div>

                      {/* Fila 3: Pill de tipo (desktop) + acciones o vínculo sin doble conteo */}
                      <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                          <span className="hidden lg:inline-flex shrink-0">
                            <ChipAire
                              tono="neutro-tinta"
                              icono={order.orderType === 'service_inquiry' ? ConciergeBell : ShoppingBag}
                            >
                              {clasificacion.etiquetaTipo}
                            </ChipAire>
                          </span>

                          {clasificacion.badgeConversion && (
                            <p className="m-0 text-secundario font-medium text-tinta-2">
                              {clasificacion.badgeConversion.nota}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2">
                          {clasificacion.badgeConversion ? (
                            <>
                              <Link
                                href={clasificacion.badgeConversion.href}
                                className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                              >
                                {clasificacion.badgeConversion.etiqueta}
                              </Link>
                              {esAdmin &&
                                puente?.estado === 'agendado' &&
                                puente.puedeAbrirAtencion && (
                                  <Link
                                    href={construirUrlAtencionPedido(order, citaPuente)}
                                    className={CLASE_BOTON_SECUNDARIO_COMPACTO}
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
                                  className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                                >
                                  <CalendarPlus size={16} aria-hidden="true" />
                                  <span>Agendar cita</span>
                                </Link>
                              )}
                              {puente.puedeAbrirAtencion && (
                                <Link
                                  href={construirUrlAtencionPedido(
                                    order,
                                    puente.atencionDesdeCita ? citaPuente : null
                                  )}
                                  className={CLASE_BOTON_SECUNDARIO_COMPACTO}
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
                                  className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                                >
                                  <Check size={16} aria-hidden="true" />
                                  <span>Confirmar pedido</span>
                                </button>
                              )}
                              {puedeTransicionarEstadoPedido(order.status, 'completed') && (
                                <button
                                  type="button"
                                  disabled={ocupado}
                                  onClick={() => cambiarEstadoPedido(order, 'completed')}
                                  className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                                >
                                  <CircleCheck size={16} aria-hidden="true" />
                                  <span>Marcar completado</span>
                                </button>
                              )}
                              {puedeTransicionarEstadoPedido(order.status, 'cancelled') && (
                                <button
                                  type="button"
                                  disabled={ocupado}
                                  onClick={() => cambiarEstadoPedido(order, 'cancelled')}
                                  className={CLASE_BOTON_DESTRUCTIVO}
                                >
                                  <Ban size={16} aria-hidden="true" />
                                  <span>Cancelar pedido</span>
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
                    className={`shrink-0 ${CLASE_BOTON_PRIMARIO}`}
                  >
                    <Plus size={18} aria-hidden="true" />
                    <span>Nuevo producto</span>
                  </button>
                ) : undefined
              }
            />

            {mostrarFormProducto && esAdmin && (
              <form
                onSubmit={guardarProducto}
                className="bg-bento rounded-bento border border-borde p-4 lg:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="m-0 text-titulo-seccion text-tinta">
                    {editandoId ? 'Editar producto' : 'Nuevo producto de tienda'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      limpiarFormularioProducto();
                      setMostrarFormProducto(false);
                    }}
                    aria-label="Cerrar formulario de producto"
                    className={`-mr-2 ${CLASE_ICONO_FANTASMA}`}
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <label className="block sm:col-span-2 space-y-1">
                    <span className="block text-secundario text-tinta">
                      Nombre comercial *
                    </span>
                    <input
                      type="text"
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="Ej. Kit de cuidado en casa"
                      className="w-full h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-secundario text-tinta">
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
                      className="w-full tabular-nums h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                  <label className="block space-y-1">
                    <span className="block text-secundario text-tinta">
                      Categoría
                    </span>
                    <input
                      type="text"
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      placeholder="Cuidado en casa, kits, accesorios…"
                      className="w-full h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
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
                  <span className="block text-secundario text-tinta">
                    Descripción breve
                  </span>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    placeholder="Beneficios principales y modo de uso en casa…"
                    className="w-full resize-none px-3.5 py-3 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
                  />
                </label>

                {/* Variantes opcionales */}
                <div className="p-4 rounded-tarjeta bg-lienzo border border-borde space-y-3">
                  <span className="block text-secundario text-tinta">
                    Variantes opcionales (ml / talla / aroma / presentación)
                  </span>

                  {prodVariants.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {prodVariants.map((v) => (
                        <span
                          key={v.id}
                          className="inline-flex items-center gap-1 h-11 pl-3.5 rounded-full bg-neutro text-secundario font-medium text-tinta tabular-nums"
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
                            className="w-11 h-11 rounded-full bg-transparent hover:bg-borde border-0 text-tinta inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 items-end">
                    <label className="block min-w-0 space-y-1">
                      <span className="block text-secundario text-tinta">Tipo de variante</span>
                      <select
                        value={varGroup}
                        onChange={(e) => setVarGroup(e.target.value as VariantGroupKind)}
                        className="w-full h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta"
                      >
                        <option value="ml">Mililitros (ml)</option>
                        <option value="presentacion">Presentación</option>
                        <option value="aroma">Aroma</option>
                        <option value="talla">Talla</option>
                      </select>
                    </label>
                    <label className="block min-w-0 space-y-1">
                      <span className="block text-secundario text-tinta">Variante</span>
                      <input
                        type="text"
                        value={varLabel}
                        onChange={(e) => setVarLabel(e.target.value)}
                        placeholder="Ej. 250 ml"
                        className="w-full h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
                      />
                    </label>
                    <label className="block min-w-0 space-y-1">
                      <span className="block text-secundario text-tinta">Precio COP (opcional)</span>
                      <input
                        type="number"
                        min={0}
                        value={varPriceOverride}
                        onChange={(e) => setVarPriceOverride(e.target.value)}
                        placeholder="Igual al del producto"
                        className="w-full tabular-nums h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={agregarVarianteForm}
                      className={CLASE_BOTON_SECUNDARIO}
                    >
                      <Plus size={18} aria-hidden="true" />
                      <span>Añadir variante</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-x-5 text-secundario font-medium text-tinta">
                    <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodInStock}
                        onChange={(e) => setProdInStock(e.target.checked)}
                        className="w-5 h-5 accent-tinta cursor-pointer"
                      />
                      <span>Disponible en stock</span>
                    </label>
                    <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodActive}
                        onChange={(e) => setProdActive(e.target.checked)}
                        className="w-5 h-5 accent-tinta cursor-pointer"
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
                      className={CLASE_BOTON_FANTASMA}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoProducto}
                      className={CLASE_BOTON_PRIMARIO}
                    >
                      {!guardandoProducto && <Check size={18} aria-hidden="true" />}
                      {guardandoProducto ? 'Guardando…' : 'Guardar producto'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {itemsCatalogoFiltrados.length === 0 ? (
              <section className="bg-bento rounded-bento border border-borde p-8 sm:p-10 text-center">
                <Package size={28} className="text-tinta-2 mx-auto mb-3" aria-hidden="true" />
                <h2 className="m-0 text-titulo-seccion text-tinta">
                  {itemsCatalogo.length === 0
                    ? 'Tu catálogo público está vacío'
                    : 'No encontramos servicios ni productos con ese filtro'}
                </h2>
                <p className="mt-1.5 mb-0 text-secundario text-tinta-2 max-w-sm mx-auto">
                  {itemsCatalogo.length === 0
                    ? 'Configura tus servicios en Catálogo y equipo o agrega productos de tienda para publicarlos en tu enlace.'
                    : 'Prueba con otra especialidad o limpia el texto del buscador.'}
                </p>
              </section>
            ) : (
              <section className="bg-lienzo rounded-bento border border-borde overflow-hidden">
                <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_140px_140px_100px_170px] gap-4 px-5 h-11 items-center bg-bento border-b border-borde text-etiqueta font-semibold text-tinta-2">
                  <span>Servicio o producto</span>
                  <span>Especialidad</span>
                  <span>Precio · COP</span>
                  <span>Duración</span>
                  <span>En la vitrina</span>
                </div>

                <div className="divide-y divide-borde">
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
                            <p className="m-0 text-secundario font-semibold text-tinta truncate">
                              {item.nombre}
                            </p>
                            {esProd && item.producto && esAdmin && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleStockRapido(item.producto!)}
                                  className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                                >
                                  {item.producto.inStock ? (
                                    <PackageCheck size={16} aria-hidden="true" />
                                  ) : (
                                    <PackageX size={16} aria-hidden="true" />
                                  )}
                                  <span>{item.producto.inStock ? 'En stock' : 'Activar stock'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => iniciarEdicionProducto(item.producto!)}
                                  aria-label={`Editar ${item.nombre}`}
                                  className={CLASE_ICONO_FANTASMA}
                                >
                                  <Pencil size={16} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => borrarProducto(item.producto!)}
                                  aria-label={`Eliminar ${item.nombre}`}
                                  className="w-11 h-11 rounded-control bg-lienzo hover:bg-error-50 border border-error text-error inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                                >
                                  <Trash2 size={16} aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                          {item.subtitulo && (
                            <p className="m-0 mt-0.5 text-secundario text-tinta-2 truncate">
                              {item.subtitulo}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between md:justify-start gap-2">
                          <ChipAire tono="neutro-tinta" icono={esProd ? ShoppingBag : ConciergeBell}>
                            {item.etiquetaChip}
                          </ChipAire>

                          <span className="md:hidden text-cifra-kpi text-tinta tabular-nums sm:text-cifra-kpi-escritorio">
                            {formatearPrecioCop(item.precioCop)}
                          </span>
                        </div>

                        <p className="hidden md:block m-0 text-cifra-kpi text-tinta tabular-nums sm:text-cifra-kpi-escritorio">
                          {formatearPrecioCop(item.precioCop)}
                        </p>

                        <p className="hidden md:block m-0 text-secundario font-medium text-tinta-2 tabular-nums">
                          {item.duracionMinutos ? `${item.duracionMinutos} min` : '—'}
                        </p>

                        <div className="flex items-center justify-between md:justify-start gap-2">
                          <span className="md:hidden text-secundario font-medium text-tinta-2 tabular-nums">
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

            <p className="m-0 text-secundario font-medium text-tinta-2">
              Los cambios de visibilidad se aplican a tu menú público ({textoEnlacePublico}).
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
