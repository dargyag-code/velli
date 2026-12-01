'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  FlaskConical,
  Package,
  UserCheck,
  Sparkles,
  CheckCircle2,
  SlidersHorizontal,
  Award,
  Settings,
  ArrowUpRight,
  MessageCircle,
  Copy,
  ShoppingBag,
} from 'lucide-react';
import VelvetTopHeader from '@/components/v2/VelvetTopHeader';
import { getProfile } from '@/lib/profile';
import { enlaceWhatsApp } from '@/lib/whatsapp';
import { showToast } from '@/lib/toast';
import {
  listarCotizacionesSalon,
  listarAjustesCotizaciones,
  listarLiquidacionesNomina,
  registrarPagoLiquidacionNomina,
  calcularTotalesNetosCotizacionConAjustes,
  calcularResumenLiquidacionEspecialistas,
  listarEstilistas,
  listarServiciosSalon,
  listarPlantillasVigentes,
  listarProductosSalon,
  listarComisionesVigentes,
  formatearPrecioCop,
  type Cotizacion,
  type CotizacionAjuste,
  type LiquidacionNomina,
  type ResumenLiquidacionEspecialista,
  type EstilistaSalon,
  type ServicioSalon,
  type PlantillaPrecio,
  type ProductoSalon,
  type ComisionSalon,
} from '@/lib/cotizador';
import { createClient } from '@/lib/supabase/client';
import { type VerticalSalon } from '@/lib/flags';
import { useVerticalPacks } from '@/lib/flags/useVerticalPacks';
import {
  obtenerBrandSettingsOrganizacion,
  obtenerContextoOrganizacionActivaCliente,
  type OrgRole,
} from '@/lib/organizations';
import { numeroWhatsApp } from '@/lib/whatsapp';
import {
  esInsumoSemillaDeOtraEspecialidad,
  esModoSinBasculaServicio,
} from '@/lib/semilla-financiera';
import { especialidadDeServicio, tieneEspecialidad } from '@/lib/especialidades';
import {
  calcularMadurezDatosNegocio,
  type ClienteMadurezSnapshot,
} from '@/lib/datos/madurezDatos';
import TarjetaMadurezDatos from '@/components/datos/TarjetaMadurezDatos';
import TarjetaDuracionReal from '@/components/reportes/TarjetaDuracionReal';
import { resumirDuracionEstimadaVsReal } from '@/lib/medicion/consumo';
import { contarConPlural, todayISO } from '@/lib/utils';
import {
  OPCIONES_PERIODO_REPORTES as OPCIONES_PERIODO,
  describirInicioPeriodoReportes,
  estaEnPeriodoReportes,
  inicioPeriodoReportes,
  type PeriodoReportes as PeriodoFiltro,
} from '@/lib/reportes/periodos';
import { listarPedidosTiendaCompletados } from '@/lib/reportes/cliente';
import { resumirVentasTienda, type PedidoTiendaReporte } from '@/lib/reportes/tienda';

interface ResumenServicio {
  servicioNombre: string;
  serviciosCerrados: number;
  totalFacturado: number;
  quimicaUtilizada: number;
  comisionTotal: number;
  utilidadNetaTotal: number;
  utilidadPromedioPorServicio: number;
  margenPct: number;
  gramosTeoricos: number;
  gramosReales: number;
}

export default function ReportesBIPage() {
  const [periodo, setPeriodo] = useState<PeriodoFiltro>('mes_actual');
  const [cargando, setCargando] = useState(true);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [rolOrg, setRolOrg] = useState<OrgRole | null>(null);
  const [nombreSalon, setNombreSalon] = useState('Tu Estudio');
  const [ciudadSalon, setCiudadSalon] = useState('Colombia');
  // `undefined` hasta leer la organización: nada de peluquería mientras carga (#01).
  const [verticalCargada, setVerticalCargada] = useState<VerticalSalon | undefined>(undefined);
  const [verticalesCargadas, setVerticalesCargadas] = useState<VerticalSalon[] | undefined>(
    undefined
  );
  const { hairClinical, etiquetaWorkspace, verticalEfectiva, verticalesActivas, cargandoVertical } =
    useVerticalPacks({ vertical: verticalCargada, verticalesActivas: verticalesCargadas });
  const verticalOrg = verticalEfectiva;
  // Especialidades activas del salón (#24): un híbrido con peluquería conserva
  // la ficha técnica capilar y el matraz aunque su principal sea otra.
  const verticalesOrg = verticalesActivas;
  const [cotizaciones, setCotizaciones] = useState<Cotizacion[]>([]);
  const [ajustesCotizaciones, setAjustesCotizaciones] = useState<CotizacionAjuste[]>([]);
  const [liquidacionesNomina, setLiquidacionesNomina] = useState<LiquidacionNomina[]>([]);
  const [estilistasLista, setEstilistasLista] = useState<EstilistaSalon[]>([]);
  const [liquidandoEstilistaId, setLiquidandoEstilistaId] = useState<string | null>(null);
  const [serviciosSalon, setServiciosSalon] = useState<ServicioSalon[]>([]);
  const [plantillasSalon, setPlantillasSalon] = useState<PlantillaPrecio[]>([]);
  const [productosSalon, setProductosSalon] = useState<ProductoSalon[]>([]);
  const [comisionesSalon, setComisionesSalon] = useState<ComisionSalon[]>([]);
  const [clientesMadurez, setClientesMadurez] = useState<ClienteMadurezSnapshot[]>([]);
  const [citasCompletadasRecientes, setCitasCompletadasRecientes] = useState<number>(0);
  const [pedidosTienda, setPedidosTienda] = useState<PedidoTiendaReporte[]>([]);

  const cargarDashboard = useCallback(async () => {
    setCargando(true);
    try {
      const supabase = createClient();
      const hace45DiasIso = new Date(Date.now() - 45 * 86_400_000).toISOString();

      const [
        prof,
        orgCtx,
        cots,
        ajustes,
        liquidaciones,
        ests,
        svcs,
        plants,
        prods,
        coms,
        clientasRes,
        citasCountRes,
      ] = await Promise.all([
        getProfile().catch(() => null),
        obtenerContextoOrganizacionActivaCliente(supabase).catch(() => null),
        listarCotizacionesSalon({ estados: ['cobrada', 'enviada'] }).catch(
          () => [] as Cotizacion[]
        ),
        listarAjustesCotizaciones({ client: supabase }).catch(() => [] as CotizacionAjuste[]),
        listarLiquidacionesNomina({ client: supabase }).catch(() => [] as LiquidacionNomina[]),
        listarEstilistas({ soloActivas: false }).catch(() => [] as EstilistaSalon[]),
        listarServiciosSalon({ soloActivos: false }).catch(() => [] as ServicioSalon[]),
        listarPlantillasVigentes().catch(() => [] as PlantillaPrecio[]),
        listarProductosSalon({ soloActivos: false }).catch(() => [] as ProductoSalon[]),
        listarComisionesVigentes().catch(() => [] as ComisionSalon[]),
        supabase
          .from('clientas')
          .select('id, telefono, alergias, tipo_cabello_principal, ultima_visita, total_visitas')
          .limit(300)
          .then((r) => (Array.isArray(r.data) ? r.data : []), () => []),
        supabase
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'completed')
          .gte('starts_at', hace45DiasIso)
          .then((r) => r.count ?? 0, () => 0),
      ]);

      const verticalActiva: VerticalSalon = orgCtx?.vertical ?? 'hair_studio';
      const verticalesActivasCarga = orgCtx?.verticalesActivas ?? [verticalActiva];
      setVerticalCargada(verticalActiva);
      setVerticalesCargadas(verticalesActivasCarga);
      setOrgId(orgCtx?.id ?? null);
      setRolOrg(orgCtx?.role ?? null);

      let brandDisplayName: string | null = null;
      if (orgCtx?.id) {
        const [brand, ventasTienda] = await Promise.all([
          obtenerBrandSettingsOrganizacion(supabase, orgCtx.id).catch(() => null),
          listarPedidosTiendaCompletados(orgCtx.id, supabase).catch((err) => {
            console.warn('[reportes.tienda]', err);
            return [] as PedidoTiendaReporte[];
          }),
        ]);
        if (brand?.displayName?.trim() && brand.displayName.trim() !== 'Tu Salón') {
          brandDisplayName = brand.displayName.trim();
        }
        setPedidosTienda(ventasTienda);
      } else {
        setPedidosTienda([]);
      }

      // Siempre mostrar el nombre comercial de la organización activa, nunca el nombre personal del manager (M6)
      const nombreComercialEstudio =
        brandDisplayName ||
        (orgCtx?.name?.trim() ? orgCtx.name.trim() : null) ||
        (prof?.nombreSalon?.trim() ? prof.nombreSalon.trim() : null) ||
        'Tu Estudio';
      setNombreSalon(nombreComercialEstudio);

      if (orgCtx?.city?.trim()) {
        setCiudadSalon(orgCtx.city.trim());
      } else if (prof?.ciudad?.trim()) {
        setCiudadSalon(prof.ciudad.trim());
      }

      setEstilistasLista(ests);
      setCotizaciones(cots);
      setAjustesCotizaciones(ajustes);
      setLiquidacionesNomina(liquidaciones);
      setServiciosSalon(svcs);
      setPlantillasSalon(plants);
      setProductosSalon(prods);
      setComisionesSalon(coms);
      setCitasCompletadasRecientes(citasCountRes);
      setClientesMadurez(
        clientasRes.map((cl: Record<string, unknown>) => ({
          id: String(cl.id ?? ''),
          tieneContacto: Boolean(typeof cl.telefono === 'string' && cl.telefono.trim().length >= 7),
          tieneFichaONotasTecnicas: Boolean(
            (tieneEspecialidad(
              { vertical: verticalActiva, verticalesActivas: verticalesActivasCarga },
              'hair_studio'
            ) &&
              typeof cl.tipo_cabello_principal === 'string' &&
              cl.tipo_cabello_principal.trim()) ||
              (typeof cl.alergias === 'string' && cl.alergias.trim()) ||
              Number(cl.total_visitas ?? 0) > 0
          ),
          ultimaVisitaAt: typeof cl.ultima_visita === 'string' ? cl.ultima_visita : null,
        }))
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarDashboard();
  }, [cargarDashboard]);

  // ── Filtrado por periodo (00:00 de Bogotá; el mismo corte para servicios y tienda) ──
  const inicioPeriodo = useMemo(() => inicioPeriodoReportes(periodo), [periodo]);

  const { cobradasPeriodo, enviadasPendientes } = useMemo(() => {
    const cobradas: Cotizacion[] = [];
    const enviadas: Cotizacion[] = [];

    for (const c of cotizaciones) {
      if (c.estado === 'enviada') {
        enviadas.push(c);
        continue;
      }
      if (c.estado === 'cobrada' && estaEnPeriodoReportes(c.cobradoAt || c.createdAt, inicioPeriodo)) {
        cobradas.push(c);
      }
    }

    return { cobradasPeriodo: cobradas, enviadasPendientes: enviadas };
  }, [cotizaciones, inicioPeriodo]);

  // ── Ventas de tienda (`product_cart` completados; nunca `service_inquiry`) ──
  // Solo informan ingresos: no entran a la liquidación de comisiones.
  const ventasTienda = useMemo(
    () => resumirVentasTienda(pedidosTienda, inicioPeriodo),
    [pedidosTienda, inicioPeriodo]
  );

  // ── Duración estimada vs. real de las atenciones medidas (#26) ──
  const duracionReal = useMemo(
    () => resumirDuracionEstimadaVsReal(cobradasPeriodo, serviciosSalon),
    [cobradasPeriodo, serviciosSalon]
  );

  // ── Agregados Ejecutivos y KPIs (incluyendo eventos compensatorios C6) ──
  const kpis = useMemo(() => {
    let ingresosCobrados = 0;
    let totalCotizadoEnCerrados = 0;
    let inversionQuimica = 0;
    let comisionesEspecialistas = 0;
    let ajustesCompensatoriosNetos = 0;
    let gramosTeoricosTotales = 0;
    let gramosRealesTotales = 0;

    for (const c of cobradasPeriodo) {
      const netos = calcularTotalesNetosCotizacionConAjustes(c, ajustesCotizaciones);
      ingresosCobrados += netos.precioCobradoNeto;
      totalCotizadoEnCerrados += c.precioCotizado;
      inversionQuimica += netos.costoInsumos;
      comisionesEspecialistas += netos.comisionNeta;
      ajustesCompensatoriosNetos += netos.deltaCobro;

      const realesCot =
        typeof c.formula?.['gramosTinte'] === 'number'
          ? (c.formula['gramosTinte'] as number)
          : typeof c.costoDetalle?.gramosTinte === 'number'
            ? c.costoDetalle.gramosTinte
            : 0;

      const teoricosCot =
        typeof c.formula?.['gramosTeoricos'] === 'number'
          ? (c.formula['gramosTeoricos'] as number)
          : c.costoDetalle && c.costoDetalle.gramosBase > 0
            ? c.costoDetalle.gramosBase * (c.costoDetalle.factores?.total || 1)
            : realesCot;

      gramosRealesTotales += realesCot;
      gramosTeoricosTotales += teoricosCot;
    }

    const costoQuimicoMasNomina = inversionQuimica + comisionesEspecialistas;
    const utilidadNetaSalon = ingresosCobrados - costoQuimicoMasNomina;
    const tieneVentas = cobradasPeriodo.length > 0 && ingresosCobrados > 0;
    const margenPromedioPct = tieneVentas
      ? Math.round((utilidadNetaSalon / ingresosCobrados) * 100)
      : 0;
    const pctQuimicaSobreVentas = tieneVentas
      ? Math.round((inversionQuimica / ingresosCobrados) * 1000) / 10
      : 0;

    const ajusteNetoEnSilla = ingresosCobrados - totalCotizadoEnCerrados;
    const montoPorCobrar = enviadasPendientes.reduce(
      (acc, c) => acc + c.precioCotizado,
      0
    );

    const gTeoricos = Math.round(gramosTeoricosTotales);
    const gReales = Math.round(gramosRealesTotales);
    const desvioGramos = gReales - gTeoricos;

    return {
      ingresosCobrados,
      inversionQuimica,
      comisionesEspecialistas,
      costoQuimicoMasNomina,
      utilidadNetaSalon,
      tieneVentas,
      margenPromedioPct,
      esOptimo: tieneVentas && margenPromedioPct >= 30,
      pctQuimicaSobreVentas,
      gramosTeoricosTotales: gTeoricos,
      gramosRealesTotales: gReales,
      desvioGramos,
      ajusteNetoEnSilla,
      ajustesCompensatoriosNetos,
      cantidadCerrados: cobradasPeriodo.length,
      cantidadPorCobrar: enviadasPendientes.length,
      montoPorCobrar,
    };
  }, [cobradasPeriodo, enviadasPendientes, ajustesCotizaciones]);

  // Total cobrado del periodo. Costos, comisiones y utilidad siguen saliendo
  // solo de los servicios: la tienda aún no registra costo de compra.
  const ingresosTotales = kpis.ingresosCobrados + ventasTienda.totalCop;

  // ── Tarjetas de Liquidación por Especialista (sin doble conteo · A12) ──
  const liquidacionEspecialistas = useMemo(
    (): ResumenLiquidacionEspecialista[] =>
      calcularResumenLiquidacionEspecialistas({
        cotizacionesCobradasPeriodo: cobradasPeriodo,
        estilistas: estilistasLista,
        ajustes: ajustesCotizaciones,
        liquidaciones: liquidacionesNomina,
      }),
    [cobradasPeriodo, estilistasLista, ajustesCotizaciones, liquidacionesNomina]
  );

  // ── Ranking de Rentabilidad y Calibración de Gramos por Servicio ─────
  const rankingServicios = useMemo((): ResumenServicio[] => {
    const grupos = new Map<
      string,
      Omit<ResumenServicio, 'utilidadPromedioPorServicio' | 'margenPct'>
    >();

    for (const c of cobradasPeriodo) {
      const nombre = c.servicioNombre.trim() || 'Servicio del estudio';
      const clave = nombre.toLowerCase();

      const netos = calcularTotalesNetosCotizacionConAjustes(c, ajustesCotizaciones);
      const cobrado = netos.precioCobradoNeto;
      const quimica = netos.costoInsumos;
      const comision = netos.comisionNeta;
      const utilidad = netos.utilidadNeta;

      const realesCot =
        typeof c.formula?.['gramosTinte'] === 'number'
          ? (c.formula['gramosTinte'] as number)
          : typeof c.costoDetalle?.gramosTinte === 'number'
            ? c.costoDetalle.gramosTinte
            : 0;

      const teoricosCot =
        typeof c.formula?.['gramosTeoricos'] === 'number'
          ? (c.formula['gramosTeoricos'] as number)
          : c.costoDetalle && c.costoDetalle.gramosBase > 0
            ? c.costoDetalle.gramosBase * (c.costoDetalle.factores?.total || 1)
            : realesCot;

      const actual = grupos.get(clave) ?? {
        servicioNombre: nombre,
        serviciosCerrados: 0,
        totalFacturado: 0,
        quimicaUtilizada: 0,
        comisionTotal: 0,
        utilidadNetaTotal: 0,
        gramosTeoricos: 0,
        gramosReales: 0,
      };

      actual.serviciosCerrados += 1;
      actual.totalFacturado += cobrado;
      actual.quimicaUtilizada += quimica;
      actual.comisionTotal += comision;
      actual.utilidadNetaTotal += utilidad;
      actual.gramosTeoricos += Math.round(teoricosCot);
      actual.gramosReales += Math.round(realesCot);
      grupos.set(clave, actual);
    }

    return Array.from(grupos.values())
      .map((g) => ({
        ...g,
        utilidadPromedioPorServicio:
          g.serviciosCerrados > 0
            ? Math.round(g.utilidadNetaTotal / g.serviciosCerrados)
            : 0,
        margenPct:
          g.totalFacturado > 0
            ? Math.round((g.utilidadNetaTotal / g.totalFacturado) * 100)
            : 0,
      }))
      .sort((a, b) => b.utilidadNetaTotal - a.utilidadNetaTotal);
  }, [cobradasPeriodo, ajustesCotizaciones]);

  const puedeRegistrarPagoNomina =
    rolOrg === 'owner' || rolOrg === 'manager' || rolOrg === null;

  const handleRegistrarPagoLiquidacion = async (item: ResumenLiquidacionEspecialista) => {
    if (!item.estilistaId) {
      showToast(
        'Asigna un especialista registrado en las cotizaciones antes de registrar el pago.',
        'error'
      );
      return;
    }
    if (!orgId) {
      showToast('No se encontró la organización activa para registrar la liquidación.', 'error');
      return;
    }
    if (item.cotizacionesPendientesIds.length === 0) {
      showToast('Todos los servicios de este corte ya figuran pagados.', 'info');
      return;
    }

    setLiquidandoEstilistaId(item.estilistaId);
    try {
      const hoyYmd = todayISO();
      const creada = await registrarPagoLiquidacionNomina({
        organizationId: orgId,
        estilistaId: item.estilistaId,
        periodoInicio: item.rangoPendienteInicioYmd ?? hoyYmd,
        periodoFin: item.rangoPendienteFinYmd ?? hoyYmd,
        cotizacionesIds: item.cotizacionesPendientesIds,
        totalServiciosCop: item.totalFacturadoPendiente,
        totalComisionCop: item.comisionPendientePagar,
        notas: `Corte liquidado (${OPCIONES_PERIODO.find((p) => p.key === periodo)?.label ?? periodo})`,
      });
      setLiquidacionesNomina((prev) => [creada, ...prev]);
      showToast(
        `Pago de ${formatearPrecioCop(creada.totalComisionCop)} registrado para ${item.nombre}`,
        'success'
      );
    } catch (err) {
      console.error('[reportes.liquidar]', err);
      showToast(
        err instanceof Error ? err.message : 'No se pudo registrar el pago de liquidación',
        'error'
      );
    } finally {
      setLiquidandoEstilistaId(null);
    }
  };

  const maxUtilidadServicio = rankingServicios[0]?.utilidadNetaTotal || 1;
  const serviciosConGramos = useMemo(
    () => rankingServicios.filter((s) => s.gramosTeoricos > 0 || s.gramosReales > 0),
    [rankingServicios]
  );

  const tieneServiciosSinBascula = useMemo(() => {
    if (serviciosConGramos.length > 0) return true;
    const plantMap = new Map<string, PlantillaPrecio>();
    for (const p of plantillasSalon) {
      if (!p.vigenteHasta) plantMap.set(p.servicioId, p);
    }
    return serviciosSalon.some((s) =>
      esModoSinBasculaServicio(
        s,
        plantMap.get(s.id) ?? null,
        especialidadDeServicio(s, { vertical: verticalOrg })
      )
    );
  }, [serviciosConGramos.length, plantillasSalon, serviciosSalon, verticalOrg]);

  const madurezDatos = useMemo(() => {
    const plantMap = new Map<string, PlantillaPrecio>();
    for (const p of plantillasSalon) {
      if (!p.vigenteHasta) plantMap.set(p.servicioId, p);
    }

    return calcularMadurezDatosNegocio({
      vertical: verticalOrg,
      verticalesActivas: verticalesOrg,
      servicios: serviciosSalon.map((s) => {
        const pl = plantMap.get(s.id);
        return {
          id: s.id,
          activo: s.activo,
          duracionMinutos: s.duracionMinutos ?? null,
          tienePlantillaPrecio: Boolean(pl),
          precioBaseCop: pl?.precioBase ?? 0,
          usaQuimicaOSinBascula: esModoSinBasculaServicio(
            s,
            pl ?? null,
            especialidadDeServicio(s, { vertical: verticalOrg })
          ),
        };
      }),
      productos: productosSalon.map((p) => ({
        id: p.id,
        activo: p.activo,
        precioCompraCop: p.precioCompra,
        presentacionCantidad: p.presentacionCantidad,
        precioActualizadoAt: p.precioActualizadoAt,
        esSemillaSinRevisar: Boolean(
          p.perfilExtendido?.['codigo'] && p.precioActualizadoAt === p.createdAt
        ),
        esSemillaDeOtraEspecialidad: esInsumoSemillaDeOtraEspecialidad(p, {
          vertical: verticalOrg,
          verticalesActivas: verticalesOrg,
        }),
      })),
      cotizacionesCobradas: cotizaciones
        .filter((c) => c.estado === 'cobrada')
        .map((c) => ({
          id: c.id,
          cobradoAt: c.cobradoAt || c.createdAt,
          precioCobradoCop: c.precioCobrado ?? c.precioCotizado,
          costoProductoCop: c.costoProductoEstimado ?? 0,
          comisionCop: c.comisionEstimada ?? 0,
          registroConsumoEnSilla: Boolean(
            typeof c.formula?.['gramosTinte'] === 'number' ||
              (c.costoDetalle && c.costoDetalle.gramosTinte > 0)
          ),
        })),
      citasCompletadasRecientes,
      clientes: clientesMadurez,
      tieneReglaComisionActiva: comisionesSalon.length > 0,
    });
  }, [
    serviciosSalon,
    plantillasSalon,
    productosSalon,
    cotizaciones,
    citasCompletadasRecientes,
    clientesMadurez,
    comisionesSalon,
    verticalOrg,
    verticalesOrg,
  ]);

  // El matraz solo tiene sentido en peluquería; mientras carga, ícono neutro.
  const IconoInsumos =
    !cargandoVertical &&
    tieneEspecialidad({ vertical: verticalOrg, verticalesActivas: verticalesOrg }, 'hair_studio')
      ? FlaskConical
      : Package;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] pb-32 lg:pb-12">
      <VelvetTopHeader
        nombreSalon={nombreSalon}
        ciudadSalon={ciudadSalon}
        verticalOrganizacion={cargandoVertical ? undefined : verticalOrg}
        verticalesActivasOrganizacion={cargandoVertical ? undefined : verticalesOrg}
      />
      {/* ── Sub-header Reportes y liquidación ─────────────────────────── */}
      <div className="border-b border-[#E4E4E7]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="font-sans text-2xl md:text-3xl font-bold tracking-tight text-[#111111]">
              Reportes y liquidación · {nombreSalon}
            </h1>
          </div>

          <Link
            href="/configuracion/precios"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[#E4E4E7] hover:bg-[#F4F4F5] font-sans text-xs font-bold text-[#111111] no-underline transition-colors shrink-0"
          >
            <Settings size={14} />
            <span className="hidden sm:inline">Editar tarifas y comisiones</span>
            <span className="sm:hidden">Tarifas</span>
          </Link>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-8">
        {/* ── Barra de Periodo (Segmented Control) + Acceso a Por Cobrar ── */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7]">
              {OPCIONES_PERIODO.map((op) => {
                const activo = periodo === op.key;
                return (
                  <button
                    key={op.key}
                    type="button"
                    onClick={() => setPeriodo(op.key)}
                    aria-pressed={activo}
                    className={`min-h-[44px] px-4 py-2 rounded-lg font-sans text-xs font-bold transition-all cursor-pointer ${
                      activo
                        ? 'bg-[#111111] text-white'
                        : 'text-[#52525B] hover:text-[#111111]'
                    }`}
                  >
                    {op.label}
                  </button>
                );
              })}
            </div>
            <span className="font-sans text-xs text-[#71717A] tabular-nums">
              {describirInicioPeriodoReportes(periodo)} · hora Bogotá
            </span>
          </div>

          {kpis.cantidadPorCobrar > 0 && (
            <Link
              href="/?tab=cierre"
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[#E4E4E7] hover:bg-[#111111] text-[#111111] hover:text-white font-sans text-xs font-bold no-underline transition-colors tabular-nums"
            >
              <CheckCircle2 size={14} />
              {kpis.cantidadPorCobrar} por cobrar ({formatearPrecioCop(kpis.montoPorCobrar)})
              <ArrowUpRight size={13} />
            </Link>
          )}
        </div>

        {/* ── 1. Resumen Financiero Superior (3 Tarjetas Base Neutra blanca) ── */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Tarjeta 1: Ingresos cobrados (servicios + tienda) */}
          <article className="bg-white rounded-xl p-6 border border-[#E4E4E7] flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-semibold text-[#52525B]">
                Ingresos cobrados
              </span>
              <span className="w-9 h-9 rounded-lg bg-[#F0FDF4] text-[#15803D] flex items-center justify-center">
                <TrendingUp size={18} />
              </span>
            </div>

            <div>
              <div className="font-sans text-2xl md:text-3xl font-bold tabular-nums tracking-tight text-[#111111]">
                {cargando ? '…' : formatearPrecioCop(ingresosTotales)}
              </div>

              <div className="mt-3 pt-3 border-t border-[#E4E4E7] grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div>
                  <span className="text-[11px] text-[#52525B] block">
                    Servicios · {contarConPlural(kpis.cantidadCerrados, 'cobrado', 'cobrados')}
                  </span>
                  <span className="font-bold text-[#111111]">
                    {formatearPrecioCop(kpis.ingresosCobrados)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-[#52525B] block">
                    Tienda · {contarConPlural(ventasTienda.cantidadPedidos, 'pedido', 'pedidos')}
                  </span>
                  <span className="font-bold text-[#111111]">
                    {formatearPrecioCop(ventasTienda.totalCop)}
                  </span>
                </div>
              </div>

              <p className="font-sans text-xs text-[#71717A] mt-2 tabular-nums">
                {contarConPlural(kpis.cantidadPorCobrar, 'servicio pendiente', 'servicios pendientes')} en caja
              </p>
            </div>
          </article>

          {/* Tarjeta 2: Insumos y nómina */}
          <article className="bg-white rounded-xl p-6 border border-[#E4E4E7] flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-semibold text-[#52525B]">
                {tieneServiciosSinBascula ? 'Insumos químicos y nómina' : 'Insumos y nómina'}
              </span>
              <span className="w-9 h-9 rounded-lg bg-[#F4F4F5] text-[#111111] flex items-center justify-center">
                <IconoInsumos size={18} />
              </span>
            </div>

            <div>
              <div className="font-sans text-2xl md:text-3xl font-bold tabular-nums tracking-tight text-[#111111]">
                {cargando ? '…' : formatearPrecioCop(kpis.costoQuimicoMasNomina)}
              </div>

              <div className="mt-3 pt-3 border-t border-[#E4E4E7] grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div>
                  <span className="text-[11px] text-[#52525B] block">
                    {tieneServiciosSinBascula ? 'Química' : 'Insumos'} ({kpis.pctQuimicaSobreVentas}%)
                  </span>
                  <span className="font-bold text-[#111111]">
                    {formatearPrecioCop(kpis.inversionQuimica)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-[#52525B] block">Comisiones equipo</span>
                  <span className="font-bold text-[#111111]">
                    {formatearPrecioCop(kpis.comisionesEspecialistas)}
                  </span>
                </div>
              </div>
            </div>
          </article>

          {/* Tarjeta 3: Utilidad neta del estudio (Base Neutra blanca) */}
          <article className="bg-white rounded-xl p-6 border border-[#E4E4E7] text-[#111111] flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-xs font-semibold text-[#52525B]">
                Utilidad neta del estudio
              </span>
              {!kpis.tieneVentas ? (
                <span className="px-3 py-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] font-mono text-xs font-semibold text-[#52525B] tabular-nums">
                  Sin ventas
                </span>
              ) : (
                <span
                  className={`px-3 py-1 rounded-lg font-mono text-xs font-semibold tabular-nums ${
                    kpis.esOptimo
                      ? 'bg-[#F0FDF4] border border-[#15803D]/25 text-[#15803D]'
                      : 'bg-[#FFFBEB] border border-[#B45309]/30 text-[#B45309]'
                  }`}
                >
                  {kpis.margenPromedioPct}% margen
                </span>
              )}
            </div>

            <div>
              <div className="font-sans text-3xl md:text-4xl font-bold tabular-nums tracking-tight text-[#111111]">
                {cargando ? '…' : formatearPrecioCop(kpis.utilidadNetaSalon)}
              </div>
              <p className="font-sans text-xs text-[#52525B] mt-2 leading-relaxed">
                Dinero que queda para el estudio después de descontar insumos y comisiones (meta sugerida: 30 % o más).
                {ventasTienda.totalCop > 0 &&
                  ' Calculada sobre los servicios: los productos de tienda aún no tienen costo de compra registrado.'}
              </p>
            </div>
          </article>
        </section>

        {/* ── Ventas de tienda: pedidos `product_cart` completados en el periodo ── */}
        {!cargando && ventasTienda.cantidadPedidos > 0 && (
          <section className="bg-white rounded-xl border border-[#E4E4E7] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-[#F4F4F5] text-[#111111] flex items-center justify-center shrink-0">
                  <ShoppingBag size={18} />
                </span>
                <div className="min-w-0">
                  <h2 className="font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                    Ventas de tienda
                  </h2>
                  <p className="font-sans text-xs text-[#52525B] tabular-nums">
                    {contarConPlural(
                      ventasTienda.cantidadPedidos,
                      'pedido completado',
                      'pedidos completados'
                    )}{' '}
                    · {contarConPlural(ventasTienda.unidades, 'unidad', 'unidades')} · ticket
                    promedio {formatearPrecioCop(ventasTienda.ticketPromedioCop)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-sans text-xl font-bold tabular-nums tracking-tight text-[#111111]">
                  {formatearPrecioCop(ventasTienda.totalCop)}
                </span>
                <Link
                  href="/vitrina"
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E4E4E7] hover:bg-[#F4F4F5] font-sans text-xs font-bold text-[#111111] no-underline transition-colors"
                >
                  Ver pedidos
                  <ArrowUpRight size={13} />
                </Link>
              </div>
            </div>

            <ul className="m-0 p-0 list-none rounded-xl border border-[#E4E4E7] overflow-hidden divide-y divide-[#E4E4E7]">
              {ventasTienda.productos.slice(0, 5).map((producto) => (
                <li
                  key={producto.nombre}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#FAFAFA]"
                >
                  <span className="min-w-0 truncate font-sans text-sm font-semibold text-[#111111]">
                    {producto.nombre}
                  </span>
                  <span className="shrink-0 font-sans text-xs text-[#52525B] tabular-nums">
                    {contarConPlural(producto.unidades, 'unidad', 'unidades')} ·{' '}
                    <strong className="text-[#111111]">
                      {formatearPrecioCop(producto.totalCop)}
                    </strong>
                  </span>
                </li>
              ))}
            </ul>

            <p className="m-0 font-sans text-xs text-[#71717A] leading-relaxed tabular-nums">
              {ventasTienda.productos.length > 5 &&
                `Y ${contarConPlural(ventasTienda.productos.length - 5, 'producto más', 'productos más')}. `}
              Las ventas de tienda no generan comisiones de nómina.
              {ventasTienda.serviciosExcluidosCop > 0 &&
                ` Los servicios pedidos junto con productos (${formatearPrecioCop(
                  ventasTienda.serviciosExcluidosCop
                )}) no se suman aquí: se cobran al atenderlos.`}
            </p>
          </section>
        )}

        {/* ── Madurez de Datos del Negocio (exclusivo owner/manager) ─── */}
        {!cargando && (
          <TarjetaMadurezDatos resultado={madurezDatos} vertical={verticalOrg} />
        )}

        {/* ── Duración estimada vs. real (#26): solo con atenciones medidas ─── */}
        {!cargando && <TarjetaDuracionReal resumen={duracionReal} />}

        {cargando ? (
          <div className="space-y-5" aria-busy="true">
            {[0, 1].map((i) => (
              <div key={i} className="skeleton-shimmer h-40 rounded-xl" />
            ))}
          </div>
        ) : cobradasPeriodo.length === 0 ? (
          <section className="bg-white rounded-xl p-10 border border-[#E4E4E7] text-center ">
            <div className="w-12 h-12 rounded-xl bg-[#F4F4F5] text-[#111111] mx-auto flex items-center justify-center mb-4">
              <Sparkles size={22} />
            </div>
            <h2 className="font-sans text-xl font-bold tracking-tight text-[#111111]">
              Aún no hay servicios cerrados en este periodo
            </h2>
            <p className="font-sans text-sm text-[#52525B] mt-2 max-w-md mx-auto">
              Cuando confirmes un cobro desde «Por cobrar», aquí verás tus ingresos, costos de insumos, liquidación por especialista y ganancia neta.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/"
                className="min-h-[46px] inline-flex items-center px-6 py-3 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white font-sans text-xs font-bold no-underline transition-colors"
              >
                Ir a {etiquetaWorkspace.label}
              </Link>
              {kpis.cantidadPorCobrar > 0 && (
                <Link
                  href="/?tab=cierre"
                  className="min-h-[46px] inline-flex items-center px-6 py-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[#111111] font-sans text-xs font-bold no-underline hover:bg-[#F4F4F5] transition-colors tabular-nums"
                >
                  Cerrar {contarConPlural(kpis.cantidadPorCobrar, 'pendiente', 'pendientes')}
                </Link>
              )}
            </div>
          </section>
        ) : (
          <>
            {/* ── 2. Consumo estimado frente a consumo registrado ── */}
            {(hairClinical.packActivo || tieneServiciosSinBascula) && (
              <section className="bg-white rounded-xl border border-[#E4E4E7] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                    Consumo estimado frente a consumo registrado
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full font-mono text-xs font-semibold tabular-nums ${
                      kpis.desvioGramos > 0
                        ? 'bg-[#FFFBEB] border border-[#B45309]/40 text-[#B45309]'
                        : 'bg-[#F0FDF4] border border-[#15803D]/30 text-[#15803D]'
                    }`}
                  >
                    <SlidersHorizontal size={12} className="inline mr-1" />
                    {kpis.desvioGramos === 0
                      ? 'Consumo 100% calibrado'
                      : kpis.desvioGramos > 0
                        ? `Desvío +${kpis.desvioGramos}g en silla`
                        : `Ahorro ${kpis.desvioGramos}g en silla`}
                  </span>

                  <span
                    className={`px-3 py-1 rounded-full font-sans text-xs font-bold tabular-nums ${
                      kpis.ajusteNetoEnSilla < 0
                        ? 'bg-[#FFFBEB] text-[#B45309]'
                        : 'bg-[#F4F4F5] text-[#111111]'
                    }`}
                  >
                    Caja vs. cotizado:{' '}
                    {kpis.ajusteNetoEnSilla > 0 ? '+' : ''}
                    {formatearPrecioCop(kpis.ajusteNetoEnSilla)}
                  </span>
                </div>
              </div>

              {serviciosConGramos.length === 0 ? (
                <p className="font-sans text-xs text-[#52525B]">
                  Los servicios cerrados en este periodo no registraron fórmula de color en gramos.
                </p>
              ) : (
                <div className="space-y-4">
                  {serviciosConGramos.map((srv) => {
                    const maxG = Math.max(srv.gramosTeoricos, srv.gramosReales, 1);
                    const pctTeorico = Math.max(6, Math.round((srv.gramosTeoricos / maxG) * 100));
                    const pctReal = Math.max(6, Math.round((srv.gramosReales / maxG) * 100));
                    const diffG = srv.gramosReales - srv.gramosTeoricos;
                    const tieneSobreconsumo = diffG > 0;

                    return (
                      <div
                        key={`cal-${srv.servicioNombre}`}
                        className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-sans text-sm font-bold text-[#111111]">
                              {srv.servicioNombre}
                            </h3>
                            <span className="font-sans text-[11px] text-[#52525B] tabular-nums">
                              {srv.serviciosCerrados}{' '}
                              {srv.serviciosCerrados === 1 ? 'aplicación' : 'aplicaciones'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] font-mono text-xs font-semibold tabular-nums">
                              Teórico: {srv.gramosTeoricos}g
                            </span>
                            <span
                              className={`px-2.5 py-1 rounded-lg border font-mono text-xs font-semibold tabular-nums ${
                                tieneSobreconsumo
                                  ? 'bg-[#FFFBEB] border-[#B45309] text-[#B45309]'
                                  : 'bg-[#F0FDF4] border-[#15803D]/40 text-[#15803D]'
                              }`}
                            >
                              Real: {srv.gramosReales}g
                              {diffG !== 0
                                ? ` (${diffG > 0 ? `+${diffG}g` : `${diffG}g`})`
                                : ''}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center gap-3">
                            <span className="w-16 font-sans text-[11px] font-semibold text-[#52525B] shrink-0">
                              Teórico
                            </span>
                            <div className="flex-1 h-2.5 rounded-full bg-[#E4E4E7] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#111111]"
                                style={{ width: `${pctTeorico}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="w-16 font-sans text-[11px] font-semibold text-[#52525B] shrink-0">
                              Real silla
                            </span>
                            <div className="flex-1 h-2.5 rounded-full bg-[#E4E4E7] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  tieneSobreconsumo ? 'bg-[#B45309]' : 'bg-[#15803D]'
                                }`}
                                style={{ width: `${pctReal}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            )}

            {/* ── 3. Liquidación por especialista ─── */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                    Liquidación por especialista
                  </h2>
                </div>
                <span className="font-sans text-xs text-[#52525B]">
                  Calculado sobre servicios efectivamente cobrados
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {liquidacionEspecialistas.map((item) => {
                  const optimo = item.margenPct >= 30;
                  const etiquetaPeriodo =
                    OPCIONES_PERIODO.find((p) => p.key === periodo)?.label ?? 'Este mes';
                  const telNormalizado = item.telefono ? numeroWhatsApp(item.telefono) : null;
                  const liquidandoEste = liquidandoEstilistaId === item.estilistaId;
                  const esSinEspecialistaAsignado = !item.estilistaId;
                  const todoPagado = item.serviciosPendientes === 0 && item.serviciosPagados > 0;

                  const textoColilla = [
                    `*${nombreSalon}* · Resumen de liquidación (${etiquetaPeriodo})`,
                    ``,
                    `Especialista: *${item.nombre}*`,
                    `Servicios cerrados en periodo: ${item.serviciosCerrados}`,
                    `Total facturado: ${formatearPrecioCop(item.totalFacturado)} COP`,
                    `${tieneServiciosSinBascula ? 'Química empleada' : 'Insumos del servicio'}: ${formatearPrecioCop(item.quimicaUtilizada)} COP`,
                    `Comisión ya liquidada/pagada: ${formatearPrecioCop(item.comisionYaPagada)} COP (${item.serviciosPagados})`,
                    `*Saldo pendiente por pagar: ${formatearPrecioCop(item.comisionPendientePagar)} COP (${item.serviciosPendientes})*`,
                    ``,
                    `_Resumen generado con Veli_`,
                  ].join('\n');

                  const enviarColillaWA = () => {
                    if (!telNormalizado) {
                      showToast(
                        `Registra primero el WhatsApp de ${item.nombre} en Servicios y tarifas → Equipo y comisiones`,
                        'error'
                      );
                      return;
                    }
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(textoColilla).catch(() => {});
                    }
                    const url = enlaceWhatsApp(item.telefono ?? undefined, textoColilla);
                    window.open(url, '_blank', 'noopener,noreferrer');
                  };

                  const copiarColilla = async () => {
                    try {
                      await navigator.clipboard.writeText(textoColilla);
                      showToast(`Resumen de ${item.nombre} copiado`, 'success');
                    } catch {
                      showToast('No se pudo copiar al portapapeles', 'error');
                    }
                  };

                  return (
                    <article
                      key={item.clave}
                      className="bg-white rounded-xl p-6 border border-[#E4E4E7] flex flex-col justify-between gap-5"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-[#F4F4F5] text-[#111111] flex items-center justify-center shrink-0">
                              <UserCheck size={20} />
                            </div>
                            <div>
                              <h3 className="font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                                {item.nombre}
                              </h3>
                              <span className="font-sans text-xs text-[#52525B] tabular-nums">
                                {item.serviciosCerrados}{' '}
                                {item.serviciosCerrados === 1
                                  ? 'servicio cerrado'
                                  : 'servicios cerrados'}
                                {esSinEspecialistaAsignado
                                  ? ' · Atención directa del estudio'
                                  : item.telefono
                                    ? ` · ${item.telefono}`
                                    : ' · Sin WhatsApp'}
                              </span>
                            </div>
                          </div>

                          <span
                            className={`px-3 py-1 rounded-lg font-mono text-xs font-semibold tabular-nums ${
                              optimo
                                ? 'bg-[#F0FDF4] text-[#15803D]'
                                : 'bg-[#FFFBEB] text-[#B45309]'
                            }`}
                          >
                            Margen estudio: {item.margenPct}%
                          </span>
                        </div>

                        {/* Saldo Pendiente vs. Ya Pagado (A12 · sin doble conteo) */}
                        <div className="rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <span className="font-sans text-xs font-semibold text-[#52525B] block">
                                {esSinEspecialistaAsignado
                                  ? 'Retención directa del estudio'
                                  : 'Pendiente por pagar'}
                              </span>
                              <span className="font-sans text-xs text-[#71717A] tabular-nums">
                                {esSinEspecialistaAsignado
                                  ? 'Servicios cobrados sin especialista comisionable asignado'
                                  : todoPagado
                                    ? 'Liquidación al día en este corte'
                                    : `${contarConPlural(
                                        item.serviciosPendientes,
                                        'pendiente',
                                        'pendientes'
                                      )} de pago`}
                              </span>
                            </div>
                            <div
                              className={`font-sans text-2xl font-bold tabular-nums tracking-tight ${
                                esSinEspecialistaAsignado || todoPagado
                                  ? 'text-[#15803D]'
                                  : 'text-[#111111]'
                              }`}
                            >
                              {formatearPrecioCop(
                                esSinEspecialistaAsignado ? 0 : item.comisionPendientePagar
                              )}
                            </div>
                          </div>

                          {item.serviciosPagados > 0 && (
                            <div className="pt-2 border-t border-[#E4E4E7] flex items-center justify-between text-xs tabular-nums">
                              <span className="font-semibold text-[#15803D] inline-flex items-center gap-1">
                                <CheckCircle2 size={13} />
                                Ya liquidado y pagado ({item.serviciosPagados})
                              </span>
                              <span className="font-bold text-[#15803D]">
                                {formatearPrecioCop(item.comisionYaPagada)}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Desglose secundario */}
                        <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div className="p-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                            <span className="text-[11px] font-medium text-[#52525B] block">
                              Facturado
                            </span>
                            <span className="font-bold text-[#111111] mt-0.5 block">
                              {formatearPrecioCop(item.totalFacturado)}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#F4F4F5]/60 border border-[#E4E4E7]">
                            <span className="text-[11px] font-medium text-[#111111] block">
                              {tieneServiciosSinBascula ? 'Química' : 'Insumos'}
                            </span>
                            <span className="font-bold text-[#111111] mt-0.5 block">
                              {formatearPrecioCop(item.quimicaUtilizada)}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#F0FDF4]/70 border border-[#15803D]/20">
                            <span className="text-[11px] font-medium text-[#15803D] block">
                              Ganancia del estudio
                            </span>
                            <span
                              className={`font-bold mt-0.5 block ${
                                optimo ? 'text-[#15803D]' : 'text-[#B45309]'
                              }`}
                            >
                              {formatearPrecioCop(item.utilidadSalon)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Acciones de pago de nómina y envío por WhatsApp */}
                      <div className="space-y-2 pt-1">
                        {puedeRegistrarPagoNomina &&
                          item.estilistaId &&
                          item.cotizacionesPendientesIds.length > 0 && (
                            <button
                              type="button"
                              disabled={liquidandoEste}
                              onClick={() => handleRegistrarPagoLiquidacion(item)}
                              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#15803D] hover:opacity-95 text-white font-sans text-xs font-bold inline-flex items-center justify-center gap-2 transition-opacity cursor-pointer disabled:opacity-60 border-none tabular-nums"
                            >
                              <CheckCircle2 size={15} />
                              <span>
                                {liquidandoEste
                                  ? 'Registrando pago…'
                                  : `Registrar pago de comisión (${formatearPrecioCop(item.comisionPendientePagar)})`}
                              </span>
                            </button>
                          )}

                        {!esSinEspecialistaAsignado && (
                          <div className="flex items-center gap-2.5">
                            {telNormalizado ? (
                              <button
                                type="button"
                                onClick={enviarColillaWA}
                                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white font-sans text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer border-none"
                              >
                                <MessageCircle size={15} />
                                <span>Enviar por WhatsApp</span>
                              </button>
                            ) : (
                              // Sin WhatsApp no hay acción principal: enlace neutro para registrarlo.
                              <Link
                                href="/configuracion/precios?pestana=comisiones"
                                title={`Registra el WhatsApp de ${item.nombre} en Equipo y comisiones`}
                                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] hover:text-[#111111] font-sans text-xs font-semibold inline-flex items-center justify-center gap-2 no-underline transition-colors"
                              >
                                <MessageCircle size={15} className="text-[#71717A]" />
                                <span>Sin WhatsApp · agregarlo en Equipo</span>
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={copiarColilla}
                              aria-label={`Copiar resumen de ${item.nombre}`}
                              title="Copiar resumen de liquidación"
                              className="min-w-[44px] min-h-[44px] rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] hover:text-[#111111] inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Copy size={16} />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* ── 4. Rentabilidad por servicio ──────────────── */}
            <section className="bg-white rounded-xl border border-[#E4E4E7] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <div>
                  <h2 className="font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                    Rentabilidad por servicio
                  </h2>
                </div>
                <Award size={18} className="text-[#111111]" />
              </div>

              <div className="space-y-4">
                {rankingServicios.map((srv, idx) => {
                  const anchoBarra = Math.max(
                    8,
                    Math.min(100, Math.round((srv.utilidadNetaTotal / maxUtilidadServicio) * 100))
                  );
                  const optimo = srv.margenPct >= 30;

                  return (
                    <div
                      key={srv.servicioNombre}
                      className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] font-sans text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div>
                            <h3 className="font-sans font-bold text-base text-[#111111]">
                              {srv.servicioNombre}
                            </h3>
                            <p className="font-sans text-xs text-[#52525B] tabular-nums">
                              {srv.serviciosCerrados}{' '}
                              {srv.serviciosCerrados === 1 ? 'cierre' : 'cierres'} · Utilidad
                              promedio{' '}
                              <strong className="text-[#111111]">
                                {formatearPrecioCop(srv.utilidadPromedioPorServicio)}
                              </strong>{' '}
                              / servicio
                            </p>
                          </div>
                        </div>

                        <div className="text-right tabular-nums">
                          <div
                            className={`font-display text-lg font-bold ${
                              optimo ? 'text-[#15803D]' : 'text-[#B45309]'
                            }`}
                          >
                            {formatearPrecioCop(srv.utilidadNetaTotal)} netos
                          </div>
                          <span className="font-sans text-xs text-[#52525B]">
                            {srv.margenPct}% margen · Facturado{' '}
                            {formatearPrecioCop(srv.totalFacturado)}
                          </span>
                        </div>
                      </div>

                      <div className="w-full h-2.5 rounded-full bg-[#E4E4E7] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            optimo ? 'bg-[#15803D]' : 'bg-[#B45309]'
                          }`}
                          style={{ width: `${anchoBarra}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
