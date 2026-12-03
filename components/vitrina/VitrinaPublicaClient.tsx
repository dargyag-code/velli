'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bath,
  Brush,
  CalendarHeart,
  CircleAlert,
  CircleCheck,
  Clock,
  Droplets,
  Eye,
  Flower2,
  Gem,
  Hand,
  LayoutGrid,
  Leaf,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Paintbrush,
  Palette,
  Plus,
  Scissors,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wind,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  formatearFechaBogotaYmd,
  sumarDiasYmd,
  type AvailableSlot,
} from '@/lib/agenda/disponibilidad';
import { formatearPrecioCop } from '@/lib/cotizador/whatsapp';
import { marcaSegura, type MarcaSegura } from '@/lib/organizations/marcaSegura';
import {
  formatearCategoriaPublica,
  formatearCategoriaVitrinaPorVertical,
  obtenerIconoCategoriaVitrina,
  obtenerPlaceholderBusquedaVitrina,
  obtenerPlaceholderNotasReservaVitrina,
  resolverPrecioVariante,
  type NombreIconoCategoriaVitrina,
} from '@/lib/vitrina/motor';
import { resolverColorAcentoVitrinaPublica } from '@/lib/vitrina/panel';
import { COPY_VITRINA_PUBLICA } from '@/lib/vitrina/puente';
import type {
  CatalogProductVariant,
  PublicCatalogProduct,
  PublicOrderType,
  PublicServiceItem,
  PublicStorefrontData,
} from '@/lib/vitrina/tipos';
import { numeroWhatsApp } from '@/lib/whatsapp';

interface CartEntry {
  key: string;
  kind: 'product' | 'service';
  itemId: string;
  name: string;
  variantId?: string;
  variantLabel?: string;
  unitPriceCop: number;
  quantity: number;
}

interface SpecialistDisponibilidad {
  id: string;
  name: string;
  slots: AvailableSlot[];
}

const ICONOS_CATEGORIA_LUCIDE: Record<NombreIconoCategoriaVitrina, LucideIcon> = {
  LayoutGrid,
  Scissors,
  Palette,
  Wind,
  Sparkles,
  CalendarHeart,
  Brush,
  Hand,
  Paintbrush,
  Gem,
  Droplets,
  Leaf,
  Bath,
  Flower2,
  Eye,
  Package,
};

function inicialesNombre(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'E';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] ?? ''}${partes[1][0] ?? ''}`.toUpperCase();
}

export interface VitrinaPublicaClientProps {
  data: PublicStorefrontData;
  appHost?: string;
  marca?: MarcaSegura;
}

export default function VitrinaPublicaClient({
  data,
  appHost,
  marca,
}: VitrinaPublicaClientProps) {
  void appHost;
  const inputBusquedaDesktopRef = useRef<HTMLInputElement | null>(null);
  const inputBusquedaMovilRef = useRef<HTMLInputElement | null>(null);

  const servicios = useMemo(
    () => (Array.isArray(data.services) ? data.services : []),
    [data.services]
  );
  const productos = useMemo(
    () => (Array.isArray(data.products) ? data.products : []),
    [data.products]
  );
  const tieneServicios = servicios.length > 0;
  const tieneProductos = productos.length > 0;

  const [tab, setTab] = useState<'servicios' | 'tienda'>(
    tieneServicios ? 'servicios' : tieneProductos ? 'tienda' : 'servicios'
  );
  const [busqueda, setBusqueda] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState<string>('todas');
  const [variantePorProducto, setVariantePorProducto] = useState<Record<string, string>>({});

  // Carrito y hoja de resumen a WhatsApp
  const [carrito, setCarrito] = useState<CartEntry[]>([]);
  const [drawerAbierto, setDrawerAbierto] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [erroresCamposPedido, setErroresCamposPedido] = useState<{
    nombre?: string;
    telefono?: string;
  }>({});
  const [enviando, setEnviando] = useState(false);
  const [errorCheckout, setErrorCheckout] = useState<string | null>(null);
  const [pedidoConfirmado, setPedidoConfirmado] = useState<{
    orderCode: string;
    totalCop: number;
    whatsappUrl: string;
  } | null>(null);

  // Detalle de servicio y flujo de reserva (Servicio → Detalle → Especialista/Horario/Datos → Confirmación)
  const [servicioAgendando, setServicioAgendando] = useState<PublicServiceItem | null>(null);
  const [pasoModalServicio, setPasoModalServicio] = useState<'detalle' | 'reserva'>('detalle');
  const [fechaCita, setFechaCita] = useState<string>(() =>
    sumarDiasYmd(formatearFechaBogotaYmd(new Date()), 1)
  );
  const [cargandoSlots, setCargandoSlots] = useState(false);
  const [especialistasAgenda, setEspecialistasAgenda] = useState<SpecialistDisponibilidad[]>([]);
  const [specialistIdElegida, setSpecialistIdElegida] = useState<string>('');
  const [horaElegida, setHoraElegida] = useState<string>('');
  const [citaNombre, setCitaNombre] = useState('');
  const [citaTelefono, setCitaTelefono] = useState('');
  const [citaNotas, setCitaNotas] = useState('');
  const [erroresCamposCita, setErroresCamposCita] = useState<{
    nombre?: string;
    telefono?: string;
  }>({});
  const [guardandoCita, setGuardandoCita] = useState(false);
  const [errorCita, setErrorCita] = useState<string | null>(null);
  const [citaConfirmada, setCitaConfirmada] = useState<{
    whatsappUrl: string;
    serviceName: string;
    specialistName: string;
    dateLabel: string;
    timeLabel: string;
  } | null>(null);

  const m = useMemo(
    () =>
      marca ??
      marcaSegura(resolverColorAcentoVitrinaPublica(data.brand.primaryColor ?? '#191919')),
    [marca, data.brand.primaryColor]
  );

  const claseBordeMarcaCondicional = m.bordeVisible ? 'border border-marca-trazo' : '';
  const claseRellenoMarca = `bg-marca text-marca-texto ${claseBordeMarcaCondicional}`.trim();

  const verticalVitrina = data.organization.vertical;
  const placeholderServicios = obtenerPlaceholderBusquedaVitrina(verticalVitrina);
  const placeholderNotasCita = obtenerPlaceholderNotasReservaVitrina(verticalVitrina);
  const etiquetaCategoriaServicio = (srv: PublicServiceItem) =>
    formatearCategoriaVitrinaPorVertical(srv.category, verticalVitrina, srv.name);

  const iconoCategoria = (categoria: string, esProducto = false): LucideIcon => {
    const nombreIcono = obtenerIconoCategoriaVitrina(categoria, verticalVitrina, {
      esProducto,
    });
    return ICONOS_CATEGORIA_LUCIDE[nombreIcono];
  };

  const cambiarTab = (next: 'servicios' | 'tienda') => {
    setTab(next);
    setCategoriaActiva('todas');
    setBusqueda('');
  };

  // Cargar especialistas y horarios reales cuando se abre un servicio o cambia la fecha
  useEffect(() => {
    if (!servicioAgendando) return;
    let vivo = true;
    setCargandoSlots(true);
    setErrorCita(null);
    setHoraElegida('');

    const qs = new URLSearchParams({
      slug: data.organization.slug,
      date: fechaCita,
      serviceId: servicioAgendando.id,
    });

    fetch(`/api/public/appointments?${qs.toString()}`)
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          specialists?: SpecialistDisponibilidad[];
          error?: string;
        };
        if (!vivo) return;
        if (!res.ok || !json.ok) {
          setEspecialistasAgenda([]);
          setErrorCita(json.error ?? 'No se pudo consultar la disponibilidad');
          return;
        }
        const lista = json.specialists ?? [];
        setEspecialistasAgenda(lista);
        setSpecialistIdElegida((prev) =>
          lista.some((s) => s.id === prev) ? prev : (lista[0]?.id ?? '')
        );
      })
      .catch(() => {
        if (vivo) {
          setEspecialistasAgenda([]);
          setErrorCita('Sin conexión para consultar horarios.');
        }
      })
      .finally(() => {
        if (vivo) setCargandoSlots(false);
      });

    return () => {
      vivo = false;
    };
  }, [servicioAgendando, fechaCita, data.organization.slug]);

  const especialistaActual = useMemo(
    () => especialistasAgenda.find((s) => s.id === specialistIdElegida) ?? null,
    [especialistasAgenda, specialistIdElegida]
  );

  const abrirDetalleServicio = (srv: PublicServiceItem) => {
    setCitaConfirmada(null);
    setErrorCita(null);
    setErroresCamposCita({});
    setHoraElegida('');
    setPasoModalServicio('detalle');
    setServicioAgendando(srv);
  };

  const cerrarModalServicio = () => {
    if (guardandoCita) return;
    setServicioAgendando(null);
    setPasoModalServicio('detalle');
    setCitaConfirmada(null);
    setErrorCita(null);
    setErroresCamposCita({});
  };

  const confirmarSolicitudCita = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!servicioAgendando || !especialistaActual || !horaElegida || guardandoCita) return;

    const nuevosErrores: { nombre?: string; telefono?: string } = {};
    if (citaNombre.trim().replace(/\s+/g, ' ').length < 2) {
      nuevosErrores.nombre = 'Escribe tu nombre completo (mínimo 2 caracteres).';
    }
    if (!numeroWhatsApp(citaTelefono)) {
      nuevosErrores.telefono = 'Ingresa un número de WhatsApp válido.';
    }
    if (nuevosErrores.nombre || nuevosErrores.telefono) {
      setErroresCamposCita(nuevosErrores);
      return;
    }

    setErroresCamposCita({});
    setErrorCita(null);
    setGuardandoCita(true);

    try {
      const res = await fetch('/api/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationSlug: data.organization.slug,
          serviceId: servicioAgendando.id,
          specialistId: especialistaActual.id,
          date: fechaCita,
          time: horaElegida,
          customerName: citaNombre,
          customerPhone: citaTelefono,
          notes: citaNotas.trim() || null,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        whatsappUrl?: string;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.whatsappUrl) {
        setErrorCita(json.error ?? 'No se pudo agendar la cita');
        setGuardandoCita(false);
        return;
      }

      const [yyyy, mm, dd] = fechaCita.split('-');
      setCitaConfirmada({
        whatsappUrl: json.whatsappUrl,
        serviceName: servicioAgendando.name,
        specialistName: especialistaActual.name,
        dateLabel: `${dd}/${mm}/${yyyy}`,
        timeLabel: horaElegida,
      });
      setGuardandoCita(false);
      window.open(json.whatsappUrl, '_blank', 'noopener,noreferrer');
    } catch {
      setErrorCita('Sin conexión a internet. Intenta de nuevo.');
      setGuardandoCita(false);
    }
  };

  const tabActiva: 'servicios' | 'tienda' =
    tab === 'tienda' && !tieneProductos && tieneServicios ? 'servicios' : tab;

  const categoriasDisponibles = useMemo(() => {
    const origen =
      tabActiva === 'servicios'
        ? servicios.map((s) =>
            formatearCategoriaVitrinaPorVertical(s.category, verticalVitrina, s.name)
          )
        : productos.map((p) => formatearCategoriaPublica(p.category, { conservarResto: true }));
    return Array.from(new Set(origen.filter(Boolean)));
  }, [tabActiva, servicios, productos, verticalVitrina]);

  const serviciosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return servicios.filter((s) => {
      const catLabel = formatearCategoriaVitrinaPorVertical(
        s.category,
        verticalVitrina,
        s.name
      );
      if (categoriaActiva !== 'todas' && catLabel !== categoriaActiva) return false;
      if (q && !s.name.toLowerCase().includes(q) && !catLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [servicios, busqueda, categoriaActiva, verticalVitrina]);

  const productosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos.filter((p) => {
      if (
        categoriaActiva !== 'todas' &&
        formatearCategoriaPublica(p.category, { conservarResto: true }) !== categoriaActiva
      ) {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.description ?? '').toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [productos, busqueda, categoriaActiva]);

  const obtenerVarianteSeleccionada = (
    prod: PublicCatalogProduct
  ): CatalogProductVariant | undefined => {
    const variantes = Array.isArray(prod.variants) ? prod.variants : [];
    if (variantes.length === 0) return undefined;
    const elegidaId = variantePorProducto[prod.id];
    return (
      variantes.find((v) => v.id === elegidaId) ??
      variantes.find((v) => v.inStock !== false) ??
      variantes[0]
    );
  };

  const agregarProducto = (prod: PublicCatalogProduct) => {
    if (!prod.inStock) return;
    const variante = obtenerVarianteSeleccionada(prod);
    if (variante && variante.inStock === false) return;

    const unitPriceCop = resolverPrecioVariante(prod.priceCop, variante);
    const key = `product:${prod.id}:${variante?.id ?? 'base'}`;

    setCarrito((prev) => {
      const existente = prev.find((it) => it.key === key);
      if (existente) {
        return prev.map((it) =>
          it.key === key ? { ...it, quantity: Math.min(50, it.quantity + 1) } : it
        );
      }
      return [
        ...prev,
        {
          key,
          kind: 'product',
          itemId: prod.id,
          name: prod.name,
          variantId: variante?.id,
          variantLabel: variante?.label,
          unitPriceCop,
          quantity: 1,
        },
      ];
    });
  };

  const agregarServicio = (srv: PublicServiceItem) => {
    const key = `service:${srv.id}`;
    setCarrito((prev) => {
      const existente = prev.find((it) => it.key === key);
      if (existente) {
        return prev.map((it) =>
          it.key === key ? { ...it, quantity: Math.min(50, it.quantity + 1) } : it
        );
      }
      return [
        ...prev,
        {
          key,
          kind: 'service',
          itemId: srv.id,
          name: srv.name,
          unitPriceCop: srv.priceCop,
          quantity: 1,
        },
      ];
    });
  };

  const cambiarCantidad = (key: string, delta: number) => {
    setCarrito((prev) =>
      prev
        .map((it) => (it.key === key ? { ...it, quantity: it.quantity + delta } : it))
        .filter((it) => it.quantity > 0 && it.quantity <= 50)
    );
  };

  const totalUnidades = useMemo(
    () => carrito.reduce((acc, it) => acc + it.quantity, 0),
    [carrito]
  );

  const totalCarritoCop = useMemo(
    () => carrito.reduce((acc, it) => acc + it.unitPriceCop * it.quantity, 0),
    [carrito]
  );

  const tipoPedidoInferido: PublicOrderType = useMemo(() => {
    const hayProductos = carrito.some((it) => it.kind === 'product');
    return hayProductos ? 'product_cart' : 'service_inquiry';
  }, [carrito]);

  const confirmarPedidoWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enviando || carrito.length === 0) return;

    const nuevosErrores: { nombre?: string; telefono?: string } = {};
    if (customerName.trim().replace(/\s+/g, ' ').length < 2) {
      nuevosErrores.nombre = 'Escribe tu nombre completo (mínimo 2 caracteres).';
    }
    if (!numeroWhatsApp(customerPhone)) {
      nuevosErrores.telefono = 'Ingresa un número de WhatsApp válido.';
    }
    if (nuevosErrores.nombre || nuevosErrores.telefono) {
      setErroresCamposPedido(nuevosErrores);
      return;
    }

    setErroresCamposPedido({});
    setErrorCheckout(null);
    setEnviando(true);

    try {
      const res = await fetch('/api/public/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationSlug: data.organization.slug,
          customerName,
          customerPhone,
          orderType: tipoPedidoInferido,
          notes: notes.trim() || null,
          items: carrito.map((it) => ({
            kind: it.kind,
            itemId: it.itemId,
            variantId: it.variantId ?? null,
            quantity: it.quantity,
          })),
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        orderCode?: string;
        totalCop?: number;
        whatsappUrl?: string;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.orderCode || !json.whatsappUrl) {
        setErrorCheckout(json.error ?? 'No se pudo procesar tu solicitud');
        setEnviando(false);
        return;
      }

      setPedidoConfirmado({
        orderCode: json.orderCode,
        totalCop: json.totalCop ?? totalCarritoCop,
        whatsappUrl: json.whatsappUrl,
      });
      setCarrito([]);
      setNotes('');
      setEnviando(false);

      window.open(json.whatsappUrl, '_blank', 'noopener,noreferrer');
    } catch {
      setErrorCheckout('Sin conexión a internet. Verifica tu red e intenta nuevamente.');
      setEnviando(false);
    }
  };

  const hoyBogota = useMemo(() => formatearFechaBogotaYmd(new Date()), []);
  const monogramaEstudio = inicialesNombre(data.brand.displayName);

  const textoPrecioServicio = (srv: PublicServiceItem): string => {
    if (srv.priceCop <= 0) return 'Tarifa por consultar';
    return srv.esPrecioDesde === true
      ? `Desde ${formatearPrecioCop(srv.priceCop)}`
      : formatearPrecioCop(srv.priceCop);
  };

  const enCarritoServicioActual = servicioAgendando
    ? carrito.find((it) => it.key === `service:${servicioAgendando.id}`)
    : undefined;

  const IconoDetalleServicio = servicioAgendando
    ? iconoCategoria(etiquetaCategoriaServicio(servicioAgendando), false)
    : Sparkles;

  const citaListaParaEnviar = Boolean(especialistaActual && horaElegida && !guardandoCita);

  return (
    <div
      className="min-h-screen bg-lienzo text-tinta font-sans flex flex-col"
      style={
        {
          '--marca-estudio': m.relleno,
          '--marca-estudio-texto': m.texto,
          '--marca-estudio-trazo': m.trazo,
        } as React.CSSProperties
      }
    >
      {/* ── Cabecera Escritorio (≥ 1024px): 80px + cápsula flotante + fila de categorías ── */}
      <header className="hidden lg:block border-b border-borde bg-lienzo">
        <div className="max-w-[1760px] mx-auto px-10 2xl:px-20 h-20 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            {data.brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.brand.logoUrl}
                alt={data.brand.displayName}
                className="w-10 h-10 rounded-control object-cover border border-borde shrink-0"
              />
            ) : (
              <span className="w-10 h-10 rounded-control bg-tinta text-lienzo text-etiqueta flex items-center justify-center shrink-0 select-none">
                {monogramaEstudio}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="m-0 text-subtitulo font-bold text-tinta truncate">
                {data.brand.displayName}
              </h1>
              {data.organization.city && (
                <span className="inline-flex items-center gap-1 text-leyenda text-tinta-2 truncate">
                  <MapPin size={12} aria-hidden="true" />
                  <span>{data.organization.city}</span>
                </span>
              )}
            </div>
          </div>

          {/* Cápsula de búsqueda flotante de 64px */}
          <div className="h-16 pl-6 pr-2 rounded-full bg-lienzo border border-borde shadow-suave flex items-center gap-4 max-w-2xl w-full">
            <div className="flex-1 flex flex-col text-left min-w-0 pr-3 border-r border-borde">
              <label
                htmlFor="vitrina-busqueda-escritorio"
                className="text-leyenda font-semibold text-tinta"
              >
                {tabActiva === 'tienda' ? 'Producto' : 'Servicio'}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="vitrina-busqueda-escritorio"
                  ref={inputBusquedaDesktopRef}
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder={
                    tabActiva === 'servicios'
                      ? placeholderServicios
                      : 'Buscar producto, línea o beneficio…'
                  }
                  className="w-full min-w-0 bg-transparent border-0 p-0 text-cuerpo text-tinta placeholder:text-tinta-2 focus:outline-none"
                />
                {busqueda && (
                  <button
                    type="button"
                    onClick={() => setBusqueda('')}
                    aria-label="Limpiar búsqueda"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-tinta-2 hover:bg-neutro hover:text-tinta cursor-pointer shrink-0"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {tabActiva === 'servicios' && (
              <>
                <div className="hidden xl:flex flex-col text-left min-w-0 pr-3 border-r border-borde">
                  <span className="text-leyenda font-semibold text-tinta">Especialista</span>
                  <span className="text-secundario text-tinta-2 truncate">
                    Cualquier especialista
                  </span>
                </div>
                <div className="flex flex-col text-left min-w-0 pr-2">
                  <span className="text-leyenda font-semibold text-tinta">Categoría</span>
                  <span className="text-secundario text-tinta-2 truncate">
                    {categoriaActiva === 'todas' ? 'Todo el menú' : categoriaActiva}
                  </span>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => inputBusquedaDesktopRef.current?.focus()}
              aria-label="Buscar en el catálogo"
              className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 ${claseRellenoMarca}`}
            >
              <Search size={20} aria-hidden="true" />
            </button>
          </div>

          {/* Derecha: selector Servicios / Tienda (solo si existen ambos) y acceso rápido a solicitud */}
          <div className="flex items-center gap-2.5 shrink-0">
            {tieneServicios && tieneProductos && (
              <div
                role="tablist"
                aria-label="Secciones de la vitrina"
                className="bg-neutro p-1 rounded-control inline-flex items-center gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tabActiva === 'servicios'}
                  onClick={() => cambiarTab('servicios')}
                  className={`h-9 px-3 rounded-control text-secundario inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 ${
                    tabActiva === 'servicios'
                      ? 'bg-lienzo border border-borde-control text-tinta font-semibold'
                      : 'bg-transparent border border-transparent text-tinta-2 hover:text-tinta'
                  }`}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Servicios</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tabActiva === 'tienda'}
                  onClick={() => cambiarTab('tienda')}
                  className={`h-9 px-3 rounded-control text-secundario inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 ${
                    tabActiva === 'tienda'
                      ? 'bg-lienzo border border-borde-control text-tinta font-semibold'
                      : 'bg-transparent border border-transparent text-tinta-2 hover:text-tinta'
                  }`}
                >
                  <ShoppingBag size={15} aria-hidden="true" />
                  <span>Tienda</span>
                </button>
              </div>
            )}

            {totalUnidades > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPedidoConfirmado(null);
                  setErrorCheckout(null);
                  setDrawerAbierto(true);
                }}
                className="h-11 px-3.5 rounded-control bg-lienzo border border-borde-control hover:bg-bento text-secundario text-tinta inline-flex items-center gap-2 cursor-pointer tabular-nums transition-colors duration-150"
              >
                <ShoppingBag size={16} aria-hidden="true" />
                <span>Solicitud ({totalUnidades})</span>
              </button>
            )}
          </div>
        </div>

        {/* Fila horizontal de categorías con ícono Lucide y subrayado activo de 2px en marca-trazo */}
        {categoriasDisponibles.length > 0 && (
          <nav
            aria-label="Categorías de la vitrina"
            className="max-w-[1760px] mx-auto px-10 2xl:px-20 h-[72px] flex items-center gap-8 overflow-x-auto v-noscroll border-t border-borde"
          >
            {['todas', ...categoriasDisponibles].map((cat) => {
              const activa = categoriaActiva === cat;
              const IconoCat = iconoCategoria(cat, tabActiva === 'tienda' && cat !== 'todas');
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={activa}
                  onClick={() => setCategoriaActiva(cat)}
                  className={`h-full min-w-[48px] px-1 flex flex-col items-center justify-center gap-1.5 border-b-2 shrink-0 cursor-pointer bg-transparent transition-colors duration-150 ${
                    activa
                      ? 'border-marca-trazo text-tinta font-semibold'
                      : 'border-transparent text-tinta-2 hover:text-tinta'
                  }`}
                >
                  <IconoCat size={24} aria-hidden="true" />
                  <span className="text-leyenda whitespace-nowrap">
                    {cat === 'todas' ? 'Todo' : cat}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* ── Cabecera Móvil (< 1024px): identidad + cápsula fija arriba + chips de categoría ── */}
      <header className="lg:hidden sticky top-0 z-20 bg-lienzo border-b border-borde px-4 pt-3 pb-3 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {data.brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.brand.logoUrl}
                alt={data.brand.displayName}
                className="w-9 h-9 rounded-control object-cover border border-borde shrink-0"
              />
            ) : (
              <span className="w-9 h-9 rounded-control bg-tinta text-lienzo text-etiqueta flex items-center justify-center shrink-0 select-none">
                {monogramaEstudio}
              </span>
            )}
            <div className="min-w-0">
              <p className="m-0 text-subtitulo font-bold text-tinta truncate">
                {data.brand.displayName}
              </p>
              {data.organization.city && (
                <p className="m-0 text-leyenda text-tinta-2 truncate">
                  {data.organization.city}
                </p>
              )}
            </div>
          </div>

          {tieneServicios && tieneProductos && (
            <div
              role="tablist"
              aria-label="Secciones de la vitrina móvil"
              className="bg-neutro p-1 rounded-control inline-flex items-center gap-1 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tabActiva === 'servicios'}
                onClick={() => cambiarTab('servicios')}
                className={`min-h-[36px] px-2.5 rounded-control text-etiqueta cursor-pointer transition-colors duration-150 ${
                  tabActiva === 'servicios'
                    ? 'bg-lienzo border border-borde-control text-tinta font-semibold'
                    : 'bg-transparent border border-transparent text-tinta-2'
                }`}
              >
                Servicios
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tabActiva === 'tienda'}
                onClick={() => cambiarTab('tienda')}
                className={`min-h-[36px] px-2.5 rounded-control text-etiqueta cursor-pointer transition-colors duration-150 ${
                  tabActiva === 'tienda'
                    ? 'bg-lienzo border border-borde-control text-tinta font-semibold'
                    : 'bg-transparent border border-transparent text-tinta-2'
                }`}
              >
                Tienda
              </button>
            </div>
          )}
        </div>

        {/* Cápsula flotante móvil */}
        <div className="h-14 pl-4 pr-2 rounded-full bg-lienzo border border-borde shadow-suave flex items-center gap-2.5">
          <Search size={20} className="text-tinta shrink-0" aria-hidden="true" />
          <input
            ref={inputBusquedaMovilRef}
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            aria-label="Buscar en la vitrina"
            placeholder={
              tabActiva === 'servicios'
                ? placeholderServicios
                : 'Buscar producto, línea o beneficio…'
            }
            className="flex-1 min-w-0 bg-transparent border-0 p-0 text-cuerpo text-tinta placeholder:text-tinta-2 focus:outline-none"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              aria-label="Limpiar búsqueda móvil"
              className="w-11 h-11 rounded-full flex items-center justify-center text-tinta-2 hover:bg-neutro hover:text-tinta cursor-pointer shrink-0"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => inputBusquedaMovilRef.current?.focus()}
            aria-label="Enfocar búsqueda"
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${claseRellenoMarca}`}
          >
            <Search size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Chips horizontales de categoría (área táctil ≥ 44px) */}
        {categoriasDisponibles.length > 0 && (
          <div
            role="group"
            aria-label="Categorías"
            className="flex items-center gap-2 overflow-x-auto v-noscroll snap-x py-0.5"
          >
            {['todas', ...categoriasDisponibles].map((cat) => {
              const activa = categoriaActiva === cat;
              const IconoCat = iconoCategoria(cat, tabActiva === 'tienda' && cat !== 'todas');
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={activa}
                  onClick={() => setCategoriaActiva(cat)}
                  className={`min-h-[44px] h-11 px-3.5 rounded-full snap-start shrink-0 inline-flex items-center gap-1.5 text-secundario whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                    activa
                      ? `font-semibold ${claseRellenoMarca}`
                      : 'bg-lienzo border border-borde-control text-tinta hover:bg-bento'
                  }`}
                >
                  <IconoCat size={18} aria-hidden="true" />
                  <span>{cat === 'todas' ? 'Todo' : cat}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* ── Contenido principal: grilla responsiva hasta 1760px sin marcos ── */}
      <main className="flex-1 w-full max-w-[1760px] mx-auto px-4 md:px-6 lg:px-10 2xl:px-20 py-6 lg:py-8 pb-28">
        {data.brand.publicTagline && (
          <p className="m-0 mb-6 text-secundario text-tinta-2 max-w-[720px]">
            {data.brand.publicTagline}
          </p>
        )}

        {tabActiva === 'servicios' ? (
          serviciosFiltrados.length === 0 ? (
            <section className="max-w-md mx-auto bg-lienzo rounded-tarjeta border border-borde p-8 text-center space-y-2">
              <Sparkles size={24} className="text-tinta-2 mx-auto" aria-hidden="true" />
              <h2 className="m-0 text-subtitulo text-tinta">
                No hay servicios para mostrar
              </h2>
              <p className="m-0 text-secundario text-tinta-2">
                Ajusta el término de búsqueda o cambia la categoría seleccionada.
              </p>
            </section>
          ) : (
            <section aria-label="Catálogo de servicios">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-x-3 gap-y-6 md:gap-x-6 md:gap-y-10">
                {serviciosFiltrados.map((srv) => {
                  const etiquetaCat = etiquetaCategoriaServicio(srv);
                  const IconoSrv = iconoCategoria(etiquetaCat, false);
                  const enCarrito = carrito.find((it) => it.key === `service:${srv.id}`);

                  return (
                    <article key={srv.id} className="relative flex flex-col">
                      <button
                        type="button"
                        onClick={() => abrirDetalleServicio(srv)}
                        className="w-full text-left flex flex-col gap-3 bg-transparent border-0 p-0 rounded-foto cursor-pointer group"
                      >
                        <div className="relative aspect-square w-full rounded-foto overflow-hidden bg-neutro flex items-center justify-center transition-colors duration-150 group-hover:bg-bento">
                          <IconoSrv
                            size={32}
                            className="text-tinta-2"
                            aria-hidden="true"
                          />
                          {enCarrito && (
                            <span className="absolute top-3 left-3 h-6 px-2.5 rounded-full bg-lienzo shadow-suave text-leyenda font-semibold text-tinta inline-flex items-center tabular-nums">
                              En solicitud ({enCarrito.quantity})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col gap-0.5 min-w-0">
                          <h2 className="m-0 text-titulo-tarjeta text-tinta truncate">
                            {srv.name}
                          </h2>
                          <p className="m-0 text-secundario text-tinta-2 truncate tabular-nums">
                            {etiquetaCat}
                            {srv.durationMinutes ? ` · ${srv.durationMinutes} min` : ''}
                          </p>
                          <p className="m-0 text-titulo-tarjeta text-tinta tabular-nums">
                            {textoPrecioServicio(srv)}
                          </p>
                        </div>
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          )
        ) : productosFiltrados.length === 0 ? (
          <section className="max-w-md mx-auto bg-lienzo rounded-tarjeta border border-borde p-8 text-center space-y-2">
            <Package size={24} className="text-tinta-2 mx-auto" aria-hidden="true" />
            <h2 className="m-0 text-subtitulo text-tinta">
              Aún no hay productos publicados en tienda
            </h2>
            <p className="m-0 text-secundario text-tinta-2">
              Explora nuestros servicios o cambia la categoría seleccionada.
            </p>
          </section>
        ) : (
          <section aria-label="Productos de tienda">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-x-3 gap-y-6 md:gap-x-6 md:gap-y-10">
              {productosFiltrados.map((prod) => {
                const varianteActual = obtenerVarianteSeleccionada(prod);
                const precioActual = resolverPrecioVariante(prod.priceCop, varianteActual);
                const keyCarrito = `product:${prod.id}:${varianteActual?.id ?? 'base'}`;
                const enCarrito = carrito.find((it) => it.key === keyCarrito);
                const agotado = !prod.inStock || varianteActual?.inStock === false;
                const categoriaProd = formatearCategoriaPublica(prod.category, {
                  conservarResto: true,
                });

                return (
                  <article key={prod.id} className="relative flex flex-col gap-3">
                    <div className="relative aspect-square w-full rounded-foto overflow-hidden bg-neutro flex items-center justify-center">
                      {prod.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package size={32} className="text-tinta-2" aria-hidden="true" />
                      )}

                      {agotado && (
                        <span className="absolute top-3 left-3 h-6 px-2.5 rounded-full bg-aviso-50 border border-aviso text-aviso text-etiqueta inline-flex items-center gap-1 shadow-suave">
                          <CircleAlert size={14} aria-hidden="true" />
                          <span>Agotado</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-0.5 min-w-0">
                      <h2 className="m-0 text-titulo-tarjeta text-tinta truncate">
                        {prod.name}
                      </h2>
                      <p className="m-0 text-secundario text-tinta-2 truncate">
                        {categoriaProd}
                        {prod.description ? ` · ${prod.description}` : ''}
                      </p>
                      <p className="m-0 text-titulo-tarjeta text-tinta tabular-nums">
                        {formatearPrecioCop(precioActual)}
                      </p>
                    </div>

                    {prod.variants.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {prod.variants.map((v) => {
                          const activa = varianteActual?.id === v.id;
                          const sinStockVar = v.inStock === false;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              disabled={sinStockVar}
                              aria-disabled={sinStockVar}
                              onClick={() =>
                                setVariantePorProducto((prev) => ({
                                  ...prev,
                                  [prod.id]: v.id,
                                }))
                              }
                              className={`min-h-[44px] px-3 py-1.5 rounded-control font-mono text-codigo tabular-nums transition-colors duration-150 ${
                                sinStockVar
                                  ? 'bg-bento text-tinta-2 border border-borde cursor-not-allowed'
                                  : activa
                                    ? 'bg-neutro text-tinta border-2 border-tinta cursor-pointer'
                                    : 'bg-lienzo text-tinta border border-borde-control hover:bg-bento cursor-pointer'
                              }`}
                            >
                              {sinStockVar ? `${v.label} · Agotado` : v.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div>
                      {enCarrito ? (
                        <div className="h-11 rounded-control bg-bento border border-borde inline-flex items-center gap-1.5 p-1">
                          <button
                            type="button"
                            onClick={() => cambiarCantidad(keyCarrito, -1)}
                            aria-label="Restar unidad"
                            className="w-9 h-9 rounded-control bg-lienzo border border-borde-control text-tinta hover:bg-neutro flex items-center justify-center cursor-pointer"
                          >
                            <Minus size={14} aria-hidden="true" />
                          </button>
                          <span className="min-w-[28px] text-center text-secundario font-semibold tabular-nums text-tinta">
                            {enCarrito.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => cambiarCantidad(keyCarrito, 1)}
                            aria-label="Sumar unidad"
                            className="w-9 h-9 rounded-control bg-lienzo border border-borde-control text-tinta hover:bg-neutro flex items-center justify-center cursor-pointer"
                          >
                            <Plus size={14} aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={agotado}
                          aria-disabled={agotado}
                          onClick={() => agregarProducto(prod)}
                          className={`min-h-[44px] h-11 w-full px-4 rounded-control text-secundario font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                            agotado
                              ? 'bg-bento text-tinta-2 border border-borde cursor-not-allowed'
                              : 'bg-lienzo text-tinta border border-borde-control hover:bg-bento cursor-pointer'
                          }`}
                        >
                          {agotado ? (
                            <span>Producto agotado</span>
                          ) : (
                            <>
                              <Plus size={16} aria-hidden="true" />
                              <span>Agregar al pedido</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* ── Pie minimalista de la vitrina pública ── */}
      <footer className="border-t border-borde py-6 px-4 lg:px-10 2xl:px-20 text-center space-y-1.5">
        {data.brand.legalFooter && (
          <p className="m-0 text-leyenda text-tinta-2">
            {data.brand.legalFooter}
          </p>
        )}
        {data.organization.conMarcaVelli && (
          <p className="m-0 text-leyenda text-tinta-2">Reservas con Veli</p>
        )}
      </footer>

      {/* ── Barra fija inferior de carrito / solicitud WhatsApp ── */}
      {totalUnidades > 0 && !drawerAbierto && !servicioAgendando && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-lienzo border-t border-borde px-4 pt-3 pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-lg mx-auto pb-3">
            <button
              type="button"
              onClick={() => {
                setPedidoConfirmado(null);
                setErrorCheckout(null);
                setErroresCamposPedido({});
                setDrawerAbierto(true);
              }}
              className={`w-full min-h-[48px] h-12 px-5 rounded-control text-boton flex items-center justify-between gap-3 cursor-pointer transition-colors duration-150 ${claseRellenoMarca}`}
            >
              <span className="inline-flex items-center gap-2 truncate tabular-nums">
                <ShoppingBag size={18} aria-hidden="true" />
                <span>Ver resumen ({totalUnidades})</span>
              </span>
              <span className="tabular-nums shrink-0">
                {formatearPrecioCop(totalCarritoCop)}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ── Detalle de servicio y flujo de reserva en línea ── */}
      {servicioAgendando && (
        <div
          onClick={cerrarModalServicio}
          className="fixed inset-0 z-50 bg-[rgb(25_25_25/0.4)] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={servicioAgendando.name}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] bg-lienzo rounded-t-hoja sm:rounded-bento border border-borde shadow-flotante flex flex-col overflow-hidden veli-sheet-enter"
          >
            {citaConfirmada ? (
              <>
                <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-borde flex items-center justify-between gap-3 shrink-0">
                  <h2 className="m-0 text-subtitulo text-tinta truncate">
                    Solicitud registrada
                  </h2>
                  <button
                    type="button"
                    onClick={cerrarModalServicio}
                    aria-label="Cerrar reserva"
                    className="w-11 h-11 rounded-full bg-lienzo border border-borde-control hover:bg-bento text-tinta flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-4 text-center">
                  <span className="h-6 px-3 rounded-full bg-exito-50 text-exito text-etiqueta inline-flex items-center gap-1.5 mx-auto">
                    <CircleCheck size={14} aria-hidden="true" />
                    <span>Cita reservada</span>
                  </span>

                  <div className="space-y-1">
                    <h3 className="m-0 text-titulo-seccion text-tinta">
                      {citaConfirmada.serviceName}
                    </h3>
                    <p className="m-0 text-cuerpo text-tinta tabular-nums">
                      {citaConfirmada.specialistName} · {citaConfirmada.dateLabel} ·{' '}
                      {citaConfirmada.timeLabel}
                    </p>
                    <p className="m-0 pt-1 text-secundario text-tinta-2">
                      Tu cita quedó reservada en el estudio. Confírmala por WhatsApp a continuación.
                    </p>
                  </div>
                </div>

                <div className="bg-lienzo border-t border-borde px-4 sm:px-6 pt-3 pb-[env(safe-area-inset-bottom)] shrink-0">
                  <div className="pb-3">
                    <a
                      href={citaConfirmada.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-full h-12 px-5 rounded-control text-boton inline-flex items-center justify-center gap-2 no-underline ${claseRellenoMarca}`}
                    >
                      <MessageCircle size={18} aria-hidden="true" />
                      <span>Confirmar cita por WhatsApp</span>
                    </a>
                  </div>
                </div>
              </>
            ) : pasoModalServicio === 'detalle' ? (
              <>
                <div className="px-4 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-3 shrink-0">
                  <span className="text-secundario text-tinta-2 truncate">
                    {etiquetaCategoriaServicio(servicioAgendando)}
                  </span>
                  <button
                    type="button"
                    onClick={cerrarModalServicio}
                    aria-label="Cerrar detalle"
                    className="w-11 h-11 rounded-full bg-lienzo border border-borde-control hover:bg-bento text-tinta flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-6 space-y-5">
                  {/* Mosaico 1:1 / 4:3 sin marco */}
                  <div className="aspect-square sm:aspect-[4/3] w-full rounded-foto bg-neutro flex items-center justify-center">
                    <IconoDetalleServicio
                      size={40}
                      className="text-tinta-2"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="space-y-2">
                    <h2 className="m-0 text-titulo-pagina text-tinta">
                      {servicioAgendando.name}
                    </h2>
                    {servicioAgendando.durationMinutes && (
                      <p className="m-0 inline-flex items-center gap-1.5 text-secundario text-tinta-2 tabular-nums">
                        <Clock size={15} aria-hidden="true" />
                        <span>Duración aproximada: {servicioAgendando.durationMinutes} min</span>
                      </p>
                    )}
                    <p className="m-0 text-secundario text-tinta-2">
                      {COPY_VITRINA_PUBLICA.ayudaServicios}
                    </p>
                  </div>

                  {/* Especialistas reales del estudio (borde neutro border-borde) */}
                  <section
                    aria-label="Especialistas disponibles"
                    className="border-t border-borde pt-4 space-y-3"
                  >
                    <h3 className="m-0 text-titulo-seccion text-tinta">Especialistas</h3>
                    {cargandoSlots ? (
                      <div className="skeleton-shimmer h-14 rounded-tarjeta" />
                    ) : especialistasAgenda.length === 0 ? (
                      <p className="m-0 text-secundario text-tinta-2">
                        Puedes pedir cotización por WhatsApp o elegir otra fecha al reservar.
                      </p>
                    ) : (
                      <ul className="m-0 p-0 list-none space-y-2.5">
                        {especialistasAgenda.map((sp) => (
                          <li
                            key={sp.id}
                            className="flex items-center justify-between gap-3 p-3 rounded-tarjeta border border-borde bg-lienzo"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-10 h-10 rounded-full bg-neutro border border-borde flex items-center justify-center text-etiqueta text-tinta shrink-0">
                                {inicialesNombre(sp.name)}
                              </span>
                              <span className="text-subtitulo text-tinta truncate">
                                {sp.name}
                              </span>
                            </div>
                            <span className="text-titulo-tarjeta text-tinta tabular-nums shrink-0">
                              {textoPrecioServicio(servicioAgendando)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* Acción secundaria: sumar servicio a solicitud por WhatsApp sin horario */}
                  <div className="border-t border-borde pt-4">
                    {enCarritoServicioActual ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-secundario text-tinta">
                          En tu solicitud por WhatsApp
                        </span>
                        <div className="h-11 rounded-control bg-bento border border-borde inline-flex items-center gap-1.5 p-1">
                          <button
                            type="button"
                            onClick={() =>
                              cambiarCantidad(enCarritoServicioActual.key, -1)
                            }
                            aria-label="Disminuir servicio"
                            className="w-9 h-9 rounded-control bg-lienzo border border-borde-control text-tinta hover:bg-neutro flex items-center justify-center cursor-pointer"
                          >
                            <Minus size={14} aria-hidden="true" />
                          </button>
                          <span className="min-w-[24px] text-center text-secundario font-semibold tabular-nums text-tinta">
                            {enCarritoServicioActual.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              cambiarCantidad(enCarritoServicioActual.key, 1)
                            }
                            aria-label="Aumentar servicio"
                            className="w-9 h-9 rounded-control bg-lienzo border border-borde-control text-tinta hover:bg-neutro flex items-center justify-center cursor-pointer"
                          >
                            <Plus size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => agregarServicio(servicioAgendando)}
                        className="w-full min-h-[44px] h-11 px-4 rounded-control bg-lienzo border border-borde-control hover:bg-bento text-tinta text-boton inline-flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150"
                      >
                        <Plus size={16} aria-hidden="true" />
                        <span>{COPY_VITRINA_PUBLICA.agregarServicioSolicitud}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Barra fija inferior del detalle con el único CTA bg-marca */}
                <div className="bg-lienzo border-t border-borde px-4 sm:px-6 pt-3 pb-[env(safe-area-inset-bottom)] shrink-0">
                  <div className="pb-3 flex items-center justify-between gap-4">
                    <div className="flex flex-col min-w-0">
                      <span className="text-boton text-tinta tabular-nums truncate">
                        {textoPrecioServicio(servicioAgendando)}
                      </span>
                      {servicioAgendando.durationMinutes && (
                        <span className="text-secundario text-tinta-2 tabular-nums">
                          {servicioAgendando.durationMinutes} min
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPasoModalServicio('reserva')}
                      className={`h-12 px-6 rounded-control text-boton inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 ${claseRellenoMarca}`}
                    >
                      Reservar
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <form
                noValidate
                onSubmit={confirmarSolicitudCita}
                className="flex flex-col flex-1 min-h-0"
              >
                <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-borde flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setPasoModalServicio('detalle')}
                      aria-label="Volver al detalle del servicio"
                      className="w-11 h-11 -ml-2 rounded-control bg-transparent hover:bg-bento text-tinta flex items-center justify-center cursor-pointer shrink-0 border-0"
                    >
                      <ArrowLeft size={20} aria-hidden="true" />
                    </button>
                    <div className="min-w-0">
                      <h2 className="m-0 text-subtitulo text-tinta truncate">
                        Reservar cita
                      </h2>
                      <p className="m-0 text-leyenda text-tinta-2 truncate tabular-nums">
                        {servicioAgendando.name}
                        {servicioAgendando.durationMinutes
                          ? ` · ${servicioAgendando.durationMinutes} min`
                          : ''}{' '}
                        · {textoPrecioServicio(servicioAgendando)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={cerrarModalServicio}
                    aria-label="Cerrar reserva"
                    className="w-11 h-11 rounded-full bg-lienzo border border-borde-control hover:bg-bento text-tinta flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6">
                  {/* Paso 1: Especialista */}
                  <section aria-label="Elegir especialista" className="space-y-3">
                    <h3 className="m-0 text-titulo-seccion text-tinta">1. Especialista</h3>
                    {cargandoSlots ? (
                      <div className="skeleton-shimmer h-12 rounded-control" />
                    ) : especialistasAgenda.length === 0 ? (
                      <p className="m-0 p-3 rounded-tarjeta bg-bento border border-borde text-secundario text-tinta-2">
                        No hay especialistas disponibles para agendar en línea en este momento.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {especialistasAgenda.map((sp) => {
                          const activa = specialistIdElegida === sp.id;
                          return (
                            <button
                              key={sp.id}
                              type="button"
                              aria-pressed={activa}
                              onClick={() => {
                                setSpecialistIdElegida(sp.id);
                                setHoraElegida('');
                              }}
                              className={`min-h-[48px] h-12 px-3 rounded-control flex items-center gap-2.5 text-secundario cursor-pointer transition-colors duration-150 ${
                                activa
                                  ? `font-semibold ${claseRellenoMarca}`
                                  : 'bg-lienzo border border-borde-control text-tinta hover:bg-bento'
                              }`}
                            >
                              <span className="w-7 h-7 rounded-full bg-neutro border border-borde flex items-center justify-center text-leyenda text-tinta shrink-0">
                                {inicialesNombre(sp.name)}
                              </span>
                              <span className="truncate">{sp.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Paso 2: Fecha y horario */}
                  <section aria-label="Elegir día y horario" className="space-y-3">
                    <h3 className="m-0 text-titulo-seccion text-tinta">2. Horario</h3>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="cita-fecha"
                        className="block text-secundario text-tinta"
                      >
                        Fecha de la cita
                      </label>
                      <input
                        id="cita-fecha"
                        type="date"
                        min={hoyBogota}
                        value={fechaCita}
                        onChange={(e) => setFechaCita(e.target.value)}
                        className="w-full h-12 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta tabular-nums"
                      />
                    </div>

                    {especialistaActual && (
                      <div className="space-y-1.5 pt-1">
                        <span className="block text-secundario text-tinta">
                          Horarios disponibles
                        </span>
                        {especialistaActual.slots.length === 0 ? (
                          <p className="m-0 p-3 rounded-tarjeta bg-bento border border-borde text-secundario text-tinta-2">
                            Sin cupos disponibles en esta fecha. Prueba seleccionando otro día.
                          </p>
                        ) : (
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                            {especialistaActual.slots.map((slot) => {
                              const activo = horaElegida === slot.label;
                              return (
                                <button
                                  key={slot.label}
                                  type="button"
                                  aria-pressed={activo}
                                  onClick={() => setHoraElegida(slot.label)}
                                  className={`min-h-[44px] h-11 px-2 rounded-control tabular-nums cursor-pointer transition-colors duration-150 ${
                                    activo
                                      ? `text-etiqueta ${claseRellenoMarca}`
                                      : 'bg-lienzo border border-borde-control text-secundario text-tinta hover:bg-bento'
                                  }`}
                                >
                                  {slot.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </section>

                  {/* Paso 3: Datos de contacto (inputs de 16px y validación accesible) */}
                  <section aria-label="Datos de contacto" className="space-y-4">
                    <h3 className="m-0 text-titulo-seccion text-tinta">3. Tus datos</h3>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="cita-nombre-cliente"
                        className="block text-secundario text-tinta"
                      >
                        Nombre completo
                      </label>
                      <input
                        id="cita-nombre-cliente"
                        type="text"
                        required
                        minLength={2}
                        value={citaNombre}
                        onChange={(e) => {
                          setCitaNombre(e.target.value);
                          if (erroresCamposCita.nombre) {
                            setErroresCamposCita((prev) => ({ ...prev, nombre: undefined }));
                          }
                        }}
                        placeholder="Ej. Valentina Rojas"
                        aria-invalid={Boolean(erroresCamposCita.nombre)}
                        aria-describedby={
                          erroresCamposCita.nombre ? 'error-cita-nombre' : undefined
                        }
                        className={`w-full h-12 px-3.5 rounded-control bg-lienzo text-cuerpo text-tinta placeholder:text-tinta-2 ${
                          erroresCamposCita.nombre
                            ? 'border border-error shadow-[inset_0_0_0_1px_var(--color-error)]'
                            : 'border border-borde-control'
                        }`}
                      />
                      {erroresCamposCita.nombre && (
                        <p
                          id="error-cita-nombre"
                          className="m-0 text-secundario text-error inline-flex items-center gap-1.5"
                        >
                          <CircleAlert size={16} aria-hidden="true" />
                          <span>{erroresCamposCita.nombre}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="cita-whatsapp-cliente"
                        className="block text-secundario text-tinta"
                      >
                        WhatsApp
                      </label>
                      <input
                        id="cita-whatsapp-cliente"
                        type="tel"
                        required
                        value={citaTelefono}
                        onChange={(e) => {
                          setCitaTelefono(e.target.value);
                          if (erroresCamposCita.telefono) {
                            setErroresCamposCita((prev) => ({
                              ...prev,
                              telefono: undefined,
                            }));
                          }
                        }}
                        placeholder="300 123 4567"
                        aria-invalid={Boolean(erroresCamposCita.telefono)}
                        aria-describedby={
                          erroresCamposCita.telefono ? 'error-cita-telefono' : undefined
                        }
                        className={`w-full h-12 px-3.5 rounded-control bg-lienzo text-cuerpo text-tinta tabular-nums placeholder:text-tinta-2 ${
                          erroresCamposCita.telefono
                            ? 'border border-error shadow-[inset_0_0_0_1px_var(--color-error)]'
                            : 'border border-borde-control'
                        }`}
                      />
                      {erroresCamposCita.telefono && (
                        <p
                          id="error-cita-telefono"
                          className="m-0 text-secundario text-error inline-flex items-center gap-1.5"
                        >
                          <CircleAlert size={16} aria-hidden="true" />
                          <span>{erroresCamposCita.telefono}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="cita-notas-cliente"
                        className="block text-secundario text-tinta"
                      >
                        Comentario opcional
                      </label>
                      <input
                        id="cita-notas-cliente"
                        type="text"
                        maxLength={300}
                        value={citaNotas}
                        onChange={(e) => setCitaNotas(e.target.value)}
                        placeholder={placeholderNotasCita}
                        className="w-full h-12 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2"
                      />
                    </div>

                    {errorCita && (
                      <div
                        role="alert"
                        className="p-3 rounded-tarjeta bg-error-50 border border-error flex items-center gap-2 text-secundario text-error"
                      >
                        <CircleAlert size={16} className="shrink-0" aria-hidden="true" />
                        <span>{errorCita}</span>
                      </div>
                    )}
                  </section>
                </div>

                {/* Barra fija inferior con el único CTA bg-marca */}
                <div className="bg-lienzo border-t border-borde px-4 sm:px-6 pt-3 pb-[env(safe-area-inset-bottom)] shrink-0">
                  <div className="pb-3 space-y-2">
                    {(!especialistaActual || !horaElegida) && !guardandoCita && (
                      <p className="m-0 text-leyenda text-tinta-2 text-center">
                        Selecciona especialista y horario disponible para continuar.
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={!citaListaParaEnviar}
                      aria-disabled={!citaListaParaEnviar}
                      className={`w-full h-12 px-5 rounded-control text-boton inline-flex items-center justify-center gap-2 transition-colors duration-150 ${
                        citaListaParaEnviar
                          ? `cursor-pointer ${claseRellenoMarca}`
                          : 'bg-bento text-tinta-2 border border-borde cursor-not-allowed'
                      }`}
                    >
                      {guardandoCita ? (
                        <>
                          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                          <span>Guardando…</span>
                        </>
                      ) : (
                        <span>Confirmar reserva</span>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── Hoja de resumen de carrito / solicitud y envío a WhatsApp ── */}
      {(drawerAbierto || pedidoConfirmado) && (
        <div
          onClick={() => {
            if (!enviando) {
              setDrawerAbierto(false);
              setPedidoConfirmado(null);
            }
          }}
          className="fixed inset-0 z-50 bg-[rgb(25_25_25/0.4)] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Resumen de solicitud"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] bg-lienzo rounded-t-hoja sm:rounded-bento border border-borde shadow-flotante flex flex-col overflow-hidden veli-sheet-enter"
          >
            <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-borde flex items-center justify-between gap-3 shrink-0">
              <div>
                <span className="text-leyenda text-tinta-2 block">
                  {pedidoConfirmado ? 'Pedido registrado' : 'Resumen de solicitud'}
                </span>
                <h2 className="m-0 text-subtitulo text-tinta">
                  {pedidoConfirmado ? 'Listo para enviar' : data.brand.displayName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawerAbierto(false);
                  setPedidoConfirmado(null);
                }}
                aria-label="Cerrar resumen"
                className="w-11 h-11 rounded-full bg-lienzo border border-borde-control hover:bg-bento text-tinta flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {pedidoConfirmado ? (
              <>
                <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-4 text-center">
                  <span className="h-6 px-3 rounded-full bg-exito-50 text-exito text-etiqueta inline-flex items-center gap-1.5 mx-auto">
                    <CircleCheck size={14} aria-hidden="true" />
                    <span>Solicitud registrada</span>
                  </span>

                  <div>
                    <span className="inline-block font-mono text-codigo px-3 py-1 rounded-control bg-neutro text-tinta">
                      {pedidoConfirmado.orderCode}
                    </span>
                    <p className="mt-3 mb-0 text-cuerpo text-tinta-2">
                      Registramos tu solicitud por{' '}
                      <strong className="text-tinta tabular-nums">
                        {formatearPrecioCop(pedidoConfirmado.totalCop)}
                      </strong>
                      . Si WhatsApp no se abrió automáticamente, continúa con el botón inferior.
                    </p>
                  </div>
                </div>

                <div className="bg-lienzo border-t border-borde px-4 sm:px-6 pt-3 pb-[env(safe-area-inset-bottom)] shrink-0">
                  <div className="pb-3">
                    <a
                      href={pedidoConfirmado.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-full h-12 px-5 rounded-control text-boton inline-flex items-center justify-center gap-2 no-underline ${claseRellenoMarca}`}
                    >
                      <MessageCircle size={18} aria-hidden="true" />
                      <span>Abrir conversación en WhatsApp</span>
                    </a>
                  </div>
                </div>
              </>
            ) : (
              <form
                noValidate
                onSubmit={confirmarPedidoWhatsApp}
                className="flex flex-col flex-1 min-h-0"
              >
                <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
                  <div className="space-y-2.5">
                    {carrito.map((it) => (
                      <div
                        key={it.key}
                        className="p-3.5 rounded-tarjeta bg-bento border border-borde flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-titulo-tarjeta text-tinta truncate">
                            {it.name}
                          </p>
                          <p className="m-0 mt-0.5 text-secundario text-tinta-2 tabular-nums">
                            {it.variantLabel ? `${it.variantLabel} · ` : ''}
                            {formatearPrecioCop(it.unitPriceCop)} c/u
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => cambiarCantidad(it.key, -1)}
                            aria-label="Restar ítem"
                            className="w-9 h-9 rounded-control bg-lienzo border border-borde-control text-tinta hover:bg-neutro flex items-center justify-center cursor-pointer"
                          >
                            {it.quantity === 1 ? (
                              <Trash2 size={14} aria-hidden="true" />
                            ) : (
                              <Minus size={14} aria-hidden="true" />
                            )}
                          </button>
                          <span className="min-w-[24px] text-center text-secundario font-semibold tabular-nums text-tinta">
                            {it.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => cambiarCantidad(it.key, 1)}
                            aria-label="Sumar ítem"
                            className="w-9 h-9 rounded-control bg-lienzo border border-borde-control text-tinta hover:bg-neutro flex items-center justify-center cursor-pointer"
                          >
                            <Plus size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="p-4 rounded-tarjeta bg-bento border border-borde flex items-center justify-between gap-3">
                    <span className="text-secundario text-tinta-2">
                      {tipoPedidoInferido === 'service_inquiry'
                        ? 'Total orientativo'
                        : 'Total del pedido'}
                    </span>
                    <span className="text-cifra-kpi text-tinta tabular-nums">
                      {formatearPrecioCop(totalCarritoCop)}
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pedido-nombre-cliente"
                        className="block text-secundario text-tinta"
                      >
                        Nombre completo
                      </label>
                      <input
                        id="pedido-nombre-cliente"
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          if (erroresCamposPedido.nombre) {
                            setErroresCamposPedido((prev) => ({
                              ...prev,
                              nombre: undefined,
                            }));
                          }
                        }}
                        placeholder="Ej. Valentina Gómez"
                        aria-invalid={Boolean(erroresCamposPedido.nombre)}
                        aria-describedby={
                          erroresCamposPedido.nombre ? 'error-pedido-nombre' : undefined
                        }
                        className={`w-full h-12 px-3.5 rounded-control bg-lienzo text-cuerpo text-tinta placeholder:text-tinta-2 ${
                          erroresCamposPedido.nombre
                            ? 'border border-error shadow-[inset_0_0_0_1px_var(--color-error)]'
                            : 'border border-borde-control'
                        }`}
                      />
                      {erroresCamposPedido.nombre && (
                        <p
                          id="error-pedido-nombre"
                          className="m-0 text-secundario text-error inline-flex items-center gap-1.5"
                        >
                          <CircleAlert size={16} aria-hidden="true" />
                          <span>{erroresCamposPedido.nombre}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="pedido-whatsapp-cliente"
                        className="block text-secundario text-tinta"
                      >
                        WhatsApp
                      </label>
                      <input
                        id="pedido-whatsapp-cliente"
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => {
                          setCustomerPhone(e.target.value);
                          if (erroresCamposPedido.telefono) {
                            setErroresCamposPedido((prev) => ({
                              ...prev,
                              telefono: undefined,
                            }));
                          }
                        }}
                        placeholder="300 123 4567"
                        aria-invalid={Boolean(erroresCamposPedido.telefono)}
                        aria-describedby={
                          erroresCamposPedido.telefono ? 'error-pedido-telefono' : undefined
                        }
                        className={`w-full h-12 px-3.5 rounded-control bg-lienzo text-cuerpo text-tinta tabular-nums placeholder:text-tinta-2 ${
                          erroresCamposPedido.telefono
                            ? 'border border-error shadow-[inset_0_0_0_1px_var(--color-error)]'
                            : 'border border-borde-control'
                        }`}
                      />
                      {erroresCamposPedido.telefono && (
                        <p
                          id="error-pedido-telefono"
                          className="m-0 text-secundario text-error inline-flex items-center gap-1.5"
                        >
                          <CircleAlert size={16} aria-hidden="true" />
                          <span>{erroresCamposPedido.telefono}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="pedido-notas-cliente"
                        className="block text-secundario text-tinta"
                      >
                        Notas opcionales (día sugerido, dirección o comentario)
                      </label>
                      <textarea
                        id="pedido-notas-cliente"
                        rows={2}
                        maxLength={500}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Opcional…"
                        className="w-full px-3.5 py-2.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta placeholder:text-tinta-2 resize-none"
                      />
                    </div>
                  </div>

                  {errorCheckout && (
                    <div
                      role="alert"
                      className="p-3 rounded-tarjeta bg-error-50 border border-error flex items-center gap-2 text-secundario text-error"
                    >
                      <CircleAlert size={16} className="shrink-0" aria-hidden="true" />
                      <span>{errorCheckout}</span>
                    </div>
                  )}
                </div>

                <div className="bg-lienzo border-t border-borde px-4 sm:px-6 pt-3 pb-[env(safe-area-inset-bottom)] shrink-0">
                  <div className="pb-3">
                    <button
                      type="submit"
                      disabled={enviando || carrito.length === 0}
                      aria-disabled={enviando || carrito.length === 0}
                      className={`w-full h-12 px-5 rounded-control text-boton inline-flex items-center justify-center gap-2 transition-colors duration-150 ${
                        enviando || carrito.length === 0
                          ? 'bg-bento text-tinta-2 border border-borde cursor-not-allowed'
                          : `cursor-pointer ${claseRellenoMarca}`
                      }`}
                    >
                      {enviando ? (
                        <>
                          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                          <span>Guardando…</span>
                        </>
                      ) : (
                        <>
                          <MessageCircle size={18} aria-hidden="true" />
                          <span>Confirmar y enviar por WhatsApp</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
