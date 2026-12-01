'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  MessageCircle,
  Package,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import VelvetTopHeader from '@/components/v2/VelvetTopHeader';
import VelvetImageUploader from '@/components/v2/VelvetImageUploader';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import { APP_URL } from '@/lib/sitio';
import { showToast } from '@/lib/toast';
import { contarConPlural, formatDate } from '@/lib/utils';
import { enlaceWhatsApp } from '@/lib/whatsapp';
import {
  actualizarCatalogProduct,
  actualizarEstadoPublicOrder,
  crearCatalogProduct,
  eliminarCatalogProduct,
  listarCatalogProductsOrg,
  listarPublicOrdersOrg,
  listarVinculosPedidos,
  obtenerOrganizacionActivaPanel,
  puedeTransicionarEstadoPedido,
  type CatalogProduct,
  type CatalogProductVariant,
  type OrganizacionPanelResumen,
  type PublicOrder,
  type PublicOrderStatus,
  type VariantGroupKind,
  type VinculosPedidosVitrina,
} from '@/lib/vitrina';
import {
  construirUrlAgendarPedido,
  construirUrlAtencionPedido,
  descripcionPuentePedido,
  resolverPuentePedido,
  resumirPuenteVitrina,
  textoFechaCitaPedido,
  type PuentePedido,
  type TonoPuentePedido,
  type VinculoCitaPedido,
} from '@/lib/vitrina/puente';

const CLASES_TONO_PUENTE: Record<TonoPuentePedido, string> = {
  neutro: 'bg-[#F4F4F5] text-[#111111] border-[#E4E4E7]',
  ok: 'bg-[#F0FDF4] text-[#15803D] border-[#15803D]/30',
  alerta: 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/30',
};

const SIN_VINCULOS: VinculosPedidosVitrina = { citas: {}, cotizaciones: {} };

const STATUS_META: Record<
  PublicOrderStatus,
  { label: string; classes: string }
> = {
  sent_to_whatsapp: {
    label: 'Enviado a WhatsApp',
    classes: 'bg-[#F4F4F5] text-[#111111] border-[#E4E4E7]',
  },
  confirmed: {
    label: 'Confirmado',
    classes: 'bg-[#F4F4F5] text-[#111111] border-[#E4E4E7]',
  },
  completed: {
    label: 'Completado',
    classes: 'bg-[#F0FDF4] text-[#15803D] border-[#15803D]/30',
  },
  cancelled: {
    label: 'Cancelado',
    classes: 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/30',
  },
};

export default function VitrinaPanelPage() {
  const [cargando, setCargando] = useState(true);
  const [org, setOrg] = useState<OrganizacionPanelResumen | null>(null);
  const [tab, setTab] = useState<'pedidos' | 'productos'>('pedidos');

  const [orders, setOrders] = useState<PublicOrder[]>([]);
  const [vinculos, setVinculos] = useState<VinculosPedidosVitrina>(SIN_VINCULOS);
  const [filtroEstado, setFiltroEstado] = useState<'todos' | PublicOrderStatus>('todos');
  const [actualizandoOrderId, setActualizandoOrderId] = useState<string | null>(null);

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [mostrarFormProducto, setMostrarFormProducto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [guardandoProducto, setGuardandoProducto] = useState(false);

  // Campos del formulario CRUD de `catalog_products`
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Cuidado en casa');
  const [prodPriceCop, setProdPriceCop] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodInStock, setProdInStock] = useState(true);
  const [prodActive, setProdActive] = useState(true);
  const [prodVariants, setProdVariants] = useState<CatalogProductVariant[]>([]);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  // Campos para agregar una variante rápida
  const [varLabel, setVarLabel] = useState('');
  const [varGroup, setVarGroup] = useState<VariantGroupKind>('ml');
  const [varPriceOverride, setVarPriceOverride] = useState('');

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    try {
      const orgActiva = await obtenerOrganizacionActivaPanel();
      setOrg(orgActiva);
      if (orgActiva) {
        const [listaPedidos, listaProductos] = await Promise.all([
          listarPublicOrdersOrg(orgActiva.id),
          listarCatalogProductsOrg(orgActiva.id),
        ]);
        setOrders(listaPedidos);
        setProducts(listaProductos);
        // Estado de las citas y atenciones vinculadas (#16): si no se puede
        // leer, cada tarjeta asume el vínculo activo y no ofrece duplicarlo.
        setVinculos(await listarVinculosPedidos(listaPedidos).catch(() => SIN_VINCULOS));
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

  const esAdmin = org?.role === 'owner' || org?.role === 'manager';
  const urlPublicaVitrina = org ? `${APP_URL}/s/${org.slug}` : null;

  const copiarEnlaceVitrina = async () => {
    if (!urlPublicaVitrina) return;
    try {
      await navigator.clipboard.writeText(urlPublicaVitrina);
      showToast('Enlace de tu vitrina copiado', 'success');
    } catch {
      showToast('No se pudo copiar el enlace', 'error');
    }
  };

  const pedidosFiltrados = useMemo(
    () =>
      filtroEstado === 'todos'
        ? orders
        : orders.filter((o) => o.status === filtroEstado),
    [orders, filtroEstado]
  );

  // Puente de solicitudes de servicio (#16): en qué va cada pedido con servicios.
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
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] font-sans pb-16">
      <VelvetTopHeader
        nombreSalon={org?.name}
        ciudadSalon={org?.city ?? undefined}
        rolOrganizacion={org?.role ?? null}
        verticalOrganizacion={org?.vertical ?? null}
        verticalesActivasOrganizacion={org?.verticalesActivas}
      />

      {/* Sub-header Vitrina y pedidos */}
      <div className="border-b border-[#E4E4E7]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="m-0 font-sans text-2xl md:text-3xl font-bold tracking-tight text-[#111111]">
              Vitrina y pedidos
            </h1>
          </div>

          {org && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copiarEnlaceVitrina}
                className="min-h-[42px] px-3.5 py-2 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-semibold text-[#111111] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Copy size={14} />
                <span>Copiar enlace público</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Selector de sección */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7]">
            <button
              type="button"
              onClick={() => setTab('pedidos')}
              className={`min-h-[42px] px-4 py-2 rounded-lg font-sans text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer border-none ${
                tab === 'pedidos'
                  ? 'bg-[#111111] text-white'
                  : 'bg-transparent text-[#52525B] hover:text-[#111111]'
              }`}
            >
              <MessageCircle size={14} />
              <span>Pedidos recibidos ({orders.length})</span>
            </button>

            {esAdmin && (
              <button
                type="button"
                onClick={() => setTab('productos')}
                className={`min-h-[42px] px-4 py-2 rounded-lg font-sans text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer border-none ${
                  tab === 'productos'
                    ? 'bg-[#111111] text-white'
                    : 'bg-transparent text-[#52525B] hover:text-[#111111]'
                }`}
              >
                <ShoppingBag size={14} />
                <span>Productos de tienda ({products.length})</span>
              </button>
            )}
          </div>

          {tab === 'productos' && esAdmin && !mostrarFormProducto && (
            <button
              type="button"
              onClick={() => {
                limpiarFormularioProducto();
                setMostrarFormProducto(true);
              }}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white font-sans text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border-none"
            >
              <Plus size={14} />
              <span>Nuevo producto</span>
            </button>
          )}
        </div>

        {cargando ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton-shimmer h-28 rounded-xl" />
            ))}
          </div>
        ) : !org ? (
          <section className="bg-white rounded-xl border border-[#E4E4E7] p-8 text-center">
            <h2 className="m-0 font-sans text-xl font-bold text-[#111111]">
              Tu página pública aún se está activando
            </h2>
            <p className="mt-2 mb-0 text-sm text-[#52525B] max-w-md mx-auto">
              Recarga la vista en unos segundos. Si este mensaje continúa, escríbenos a soporte para verificar tu estudio.
            </p>
          </section>
        ) : tab === 'pedidos' ? (
          <div className="space-y-4">
            {/* Filtros por estado */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'todos', label: 'Todos' },
                  { key: 'sent_to_whatsapp', label: 'Por confirmar' },
                  { key: 'confirmed', label: 'Confirmados' },
                  { key: 'completed', label: 'Completados' },
                  { key: 'cancelled', label: 'Cancelados' },
                ] as const
              ).map((f) => {
                const activo = filtroEstado === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFiltroEstado(f.key)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      activo
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {resumenPuente.solicitudes > 0 && (
              <p className="m-0 font-sans text-xs text-[#52525B] tabular-nums">
                Solicitudes de servicio:{' '}
                <strong className="text-[#111111]">
                  {contarConPlural(resumenPuente.porAgendar, 'por agendar', 'por agendar')}
                </strong>{' '}
                · {contarConPlural(resumenPuente.agendadas, 'agendada', 'agendadas')} ·{' '}
                {resumenPuente.enAtencion} en atención ·{' '}
                {contarConPlural(resumenPuente.cobradas, 'cobrada', 'cobradas')} en atención
              </p>
            )}

            {pedidosFiltrados.length === 0 ? (
              <section className="bg-white rounded-xl border border-[#E4E4E7] p-10 text-center">
                <MessageCircle size={26} className="text-[#71717A] mx-auto mb-3" />
                <h2 className="m-0 font-display text-xl font-semibold text-[#111111]">
                  Sin pedidos web en este filtro
                </h2>
                <p className="mt-1.5 mb-0 text-xs text-[#52525B] max-w-sm mx-auto leading-relaxed">
                  Comparte el enlace público de tu vitrina en Instagram o WhatsApp para recibir pedidos con código único y desglose automático.
                </p>
              </section>
            ) : (
              <div className="space-y-3.5">
                {pedidosFiltrados.map((order) => {
                  const meta = STATUS_META[order.status];
                  const chatClienteUrl = enlaceWhatsApp(
                    order.customerPhone,
                    `Hola ${order.customerName}, te escribimos de ${org.name} sobre tu pedido ${order.orderCode}.`
                  );
                  const ocupado = actualizandoOrderId === order.id;
                  const vinculoPuente = puentePorPedido.get(order.id);
                  const puente = vinculoPuente?.puente ?? null;
                  const citaPuente = vinculoPuente?.cita ?? null;
                  const descripcionPuente = puente
                    ? descripcionPuentePedido(
                        puente.estado,
                        textoFechaCitaPedido(citaPuente?.startsAt)
                      )
                    : null;
                  const muestraPuente =
                    puente !== null &&
                    puente.estado !== 'sin_servicios' &&
                    puente.estado !== 'cancelado';

                  return (
                    <article
                      key={order.id}
                      className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[#111111] tabular-nums">
                              {order.orderCode}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.classes}`}
                            >
                              {meta.label}
                            </span>
                            {muestraPuente && puente?.etiqueta && (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${CLASES_TONO_PUENTE[puente.tono]}`}
                              >
                                {puente.etiqueta}
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-[#71717A]">
                              ·{' '}
                              {order.orderType === 'service_inquiry'
                                ? 'Solicitud de servicio'
                                : 'Carrito de tienda'}
                            </span>
                          </div>

                          <h3 className="m-0 mt-2 font-sans text-base font-bold text-[#111111]">
                            {order.customerName}{' '}
                            <span className="font-mono text-xs font-normal text-[#52525B] tabular-nums">
                              · {order.customerPhone}
                            </span>
                          </h3>
                          <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                            {formatDate(order.createdAt)}
                          </span>
                        </div>

                        <div className="text-right">
                          <span className="font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B] block">
                            Total
                          </span>
                          <div className="font-display text-2xl font-bold text-[#111111] tabular-nums">
                            {formatearPrecioCop(order.totalCop)}
                          </div>
                        </div>
                      </div>

                      {/* Ítems del pedido */}
                      <div className="rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] p-3.5 space-y-1.5">
                        {order.items.map((it, idx) => (
                          <div
                            key={`${order.id}-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-[#111111] font-medium">
                              <strong className="font-mono tabular-nums">{it.quantity}×</strong>{' '}
                              {it.name}
                              {it.variantLabel && (
                                <span className="text-[#52525B]"> ({it.variantLabel})</span>
                              )}
                            </span>
                            <span className="font-mono font-semibold text-[#111111] tabular-nums shrink-0">
                              {formatearPrecioCop(it.lineTotalCop)}
                            </span>
                          </div>
                        ))}
                        {order.notes && (
                          <p className="m-0 pt-2 border-t border-[#E4E4E7] text-xs text-[#52525B]">
                            <strong className="text-[#111111]">Nota:</strong> {order.notes}
                          </p>
                        )}
                      </div>

                      {/* Puente de la solicitud de servicio (#16) */}
                      {muestraPuente && puente && (
                        <div className="rounded-xl border border-[#E4E4E7] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                          <p className="m-0 min-w-0 flex-1 basis-56 font-sans text-xs text-[#52525B] leading-relaxed">
                            {descripcionPuente}
                          </p>
                          {esAdmin && (
                            <div className="flex flex-wrap items-center gap-2">
                              {puente.puedeAgendar && (
                                <Link
                                  href={construirUrlAgendarPedido(order)}
                                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1.5 no-underline transition-colors"
                                >
                                  <Calendar size={14} />
                                  <span>Agendar cita</span>
                                </Link>
                              )}
                              {puente.puedeAbrirAtencion && (
                                <Link
                                  href={construirUrlAtencionPedido(
                                    order,
                                    puente.atencionDesdeCita ? citaPuente : null
                                  )}
                                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 no-underline transition-colors"
                                >
                                  <Sparkles size={14} />
                                  <span>Abrir en atención</span>
                                </Link>
                              )}
                              {puente.estado === 'en_atencion' && (
                                <Link
                                  href="/?tab=cierre"
                                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1.5 no-underline transition-colors"
                                >
                                  <span>Ir a Por cobrar</span>
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Acciones operativas */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {chatClienteUrl ? (
                          <a
                            href={chatClienteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1.5 no-underline transition-colors"
                          >
                            <MessageCircle size={14} />
                            <span>Responder en WhatsApp</span>
                          </a>
                        ) : (
                          <span />
                        )}

                        {esAdmin && (
                          <div className="flex flex-wrap items-center gap-2">
                            {puedeTransicionarEstadoPedido(order.status, 'confirmed') && (
                              <button
                                type="button"
                                disabled={ocupado}
                                onClick={() => cambiarEstadoPedido(order, 'confirmed')}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 border-none"
                              >
                                <Check size={14} />
                                <span>Confirmar</span>
                              </button>
                            )}
                            {puedeTransicionarEstadoPedido(order.status, 'completed') && (
                              <button
                                type="button"
                                disabled={ocupado}
                                onClick={() => cambiarEstadoPedido(order, 'completed')}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#15803D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 border-none"
                              >
                                <CheckCircle2 size={14} />
                                <span>Completado</span>
                              </button>
                            )}
                            {puedeTransicionarEstadoPedido(order.status, 'cancelled') && (
                              <button
                                type="button"
                                disabled={ocupado}
                                onClick={() => cambiarEstadoPedido(order, 'cancelled')}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFFBEB] hover:bg-[#F4F4F5] border border-[#B45309]/30 text-[#B45309] text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                Cancelar
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {mostrarFormProducto && esAdmin && (
              <form
                onSubmit={guardarProducto}
                className="bg-white rounded-xl border border-[#E4E4E7] p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="m-0 font-display text-xl font-semibold text-[#111111]">
                    {editandoId ? 'Editar producto' : 'Nuevo producto de tienda'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      limpiarFormularioProducto();
                      setMostrarFormProducto(false);
                    }}
                    className="w-8 h-8 rounded-full bg-[#FAFAFA] border border-[#E4E4E7] text-[#52525B] flex items-center justify-center cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <label className="block sm:col-span-2">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                      Nombre comercial *
                    </span>
                    <input
                      type="text"
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="Ej. Kit de cuidado en casa"
                      className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg px-3.5 py-2.5 text-sm text-[#111111]"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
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
                      className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#111111]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                  <label className="block">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                      Categoría
                    </span>
                    <input
                      type="text"
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      placeholder="Cuidado en casa, kits, accesorios…"
                      className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg px-3.5 py-2.5 text-sm text-[#111111]"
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

                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                    Descripción breve
                  </span>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    placeholder="Beneficios principales y modo de uso en casa…"
                    className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111] resize-none"
                  />
                </label>

                {/* Variantes opcionales */}
                <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-3">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B]">
                    Variantes opcionales (ml / talla / aroma / presentación)
                  </span>

                  {prodVariants.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {prodVariants.map((v) => (
                        <span
                          key={v.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-[#E4E4E7] font-mono text-xs text-[#111111] tabular-nums"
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
                            className="p-0.5 bg-transparent border-none text-[#71717A] hover:text-[#B45309] cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <select
                      value={varGroup}
                      onChange={(e) => setVarGroup(e.target.value as VariantGroupKind)}
                      className="min-w-0 bg-white border border-[#E4E4E7] rounded-lg px-3 py-2 text-xs text-[#111111]"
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
                      className="min-w-0 bg-white border border-[#E4E4E7] rounded-lg px-3 py-2 text-xs text-[#111111]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={varPriceOverride}
                      onChange={(e) => setVarPriceOverride(e.target.value)}
                      placeholder="Precio (opcional)"
                      className="min-w-0 bg-white border border-[#E4E4E7] rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-[#111111]"
                    />
                    <button
                      type="button"
                      onClick={agregarVarianteForm}
                      className="min-w-0 px-3 py-2 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] cursor-pointer"
                    >
                      + Añadir variante
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-4 text-xs font-semibold text-[#111111]">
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
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E4E4E7] text-xs font-bold text-[#52525B] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoProducto}
                      className="min-h-[42px] px-5 py-2 rounded-xl bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold cursor-pointer disabled:opacity-60 border-none"
                    >
                      {guardandoProducto ? 'Guardando…' : 'Guardar producto'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {products.length === 0 ? (
              <section className="bg-white rounded-xl border border-[#E4E4E7] p-10 text-center">
                <Package size={26} className="text-[#71717A] mx-auto mb-3" />
                <h2 className="m-0 font-sans text-xl font-bold text-[#111111]">
                  Tu catálogo de tienda está vacío
                </h2>
                <p className="mt-1.5 mb-0 text-xs text-[#52525B] max-w-sm mx-auto leading-relaxed">
                  Agrega productos de venta al público, kits o accesorios para recibir pedidos por WhatsApp desde tu página pública.
                </p>
              </section>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {products.map((prod) => (
                  <article
                    key={prod.id}
                    className="bg-white rounded-xl border border-[#E4E4E7] p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                          {prod.category}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              prod.inStock
                                ? 'bg-[#F0FDF4] text-[#15803D] border-[#15803D]/25'
                                : 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/30'
                            }`}
                          >
                            {prod.inStock ? 'En stock' : 'Agotado'}
                          </span>
                          {!prod.active && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAFAFA] text-[#71717A] border border-[#E4E4E7]">
                              Oculto
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5">
                        {prod.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            className="w-16 h-16 rounded-xl object-cover border border-[#E4E4E7] shrink-0 bg-[#FAFAFA]"
                          />
                        )}
                        <div className="min-w-0">
                          <h3 className="m-0 font-sans text-base font-bold text-[#111111]">
                            {prod.name}
                          </h3>
                          <div className="mt-1 font-display text-xl font-bold text-[#111111] tabular-nums">
                            {formatearPrecioCop(prod.priceCop)}
                          </div>
                        </div>
                      </div>

                      {prod.variants.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {prod.variants.map((v) => (
                            <span
                              key={v.id}
                              className="px-2 py-0.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] font-mono text-[11px] text-[#52525B] tabular-nums"
                            >
                              {v.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {esAdmin && (
                      <div className="pt-3 border-t border-[#E4E4E7] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleStockRapido(prod)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] cursor-pointer"
                        >
                          {prod.inStock ? 'Marcar agotado' : 'Activar stock'}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => iniciarEdicionProducto(prod)}
                            aria-label={`Editar ${prod.name}`}
                            className="w-9 h-9 rounded-xl bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => borrarProducto(prod)}
                            aria-label={`Eliminar ${prod.name}`}
                            className="w-9 h-9 rounded-xl bg-[#FFFBEB] hover:bg-[#F4F4F5] border border-[#B45309]/30 text-[#B45309] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
