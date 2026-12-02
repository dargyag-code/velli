'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Copy,
  FlaskConical,
  LayoutGrid,
  MessageCircle,
  Package,
  Sparkles,
  Users,
} from 'lucide-react';
import VelvetTopHeader, { obtenerIconoWorkspacePorVertical } from '@/components/v2/VelvetTopHeader';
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
  resumirInsumosVerificados,
  type ClienteMadurezSnapshot,
  type ProductoMadurezSnapshot,
} from '@/lib/datos/madurezDatos';
import TarjetaMadurezDatos from '@/components/datos/TarjetaMadurezDatos';
import TarjetaDuracionReal from '@/components/reportes/TarjetaDuracionReal';
import PestanasFinanzas, {
  idPanelFinanzas,
  idPestanaFinanzas,
} from '@/components/finanzas/PestanasFinanzas';
import SelectorPeriodoFinanzas from '@/components/finanzas/SelectorPeriodoFinanzas';
import TarjetaIngresosHero from '@/components/finanzas/TarjetaIngresosHero';
import GraficaEvolucionIngresos from '@/components/finanzas/GraficaEvolucionIngresos';
import ListaTopVentas from '@/components/finanzas/ListaTopVentas';
import { resumirDuracionEstimadaVsReal } from '@/lib/medicion/consumo';
import { contarConPlural, formatDateShort, todayISO } from '@/lib/utils';
import {
  OPCIONES_PERIODO_REPORTES as OPCIONES_PERIODO,
  describirRangoPeriodoReportes,
  estaEnPeriodoReportes,
  inicioPeriodoReportes,
  type PeriodoReportes as PeriodoFiltro,
} from '@/lib/reportes/periodos';
import { listarPedidosTiendaCompletados } from '@/lib/reportes/cliente';
import {
  pedidosTiendaDelPeriodo,
  resumirVentasTienda,
  type PedidoTiendaReporte,
} from '@/lib/reportes/tienda';
import {
  construirEvolucionIngresos,
  construirTopVentas,
  formatearFechaCorta,
  inicialesNombre,
  liquidacionesDelPeriodo,
  resolverPestanaFinanzas,
  type PestanaFinanzas,
} from '@/lib/reportes/finanzas';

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

type FiltroMovimientos = 'todos' | 'servicio' | 'tienda';

interface MovimientoFinanciero {
  id: string;
  tipo: 'servicio' | 'tienda';
  fechaIso: string;
  cliente: string;
  responsable: string;
  detalle: string;
  montoCop: number;
  costoInsumosCop: number | null;
  margenPct: number | null;
}

const FILTROS_MOVIMIENTOS: ReadonlyArray<{ key: FiltroMovimientos; label: string }> = [
  { key: 'todos', label: 'Todos' },
  { key: 'servicio', label: 'Servicios cobrados' },
  { key: 'tienda', label: 'Ventas de tienda' },
];

const MOVIMIENTOS_POR_PAGINA = 25;
const LIQUIDACIONES_VISIBLES = 8;

const FOCO_VISIBLE =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export default function ReportesBIPage() {
  const [periodo, setPeriodo] = useState<PeriodoFiltro>('mes_actual');
  const [pestana, setPestana] = useState<PestanaFinanzas>('resumen');
  const [filtroMovimientos, setFiltroMovimientos] = useState<FiltroMovimientos>('todos');
  const [limiteMovimientos, setLimiteMovimientos] = useState(MOVIMIENTOS_POR_PAGINA);
  const [liquidacionesAbiertas, setLiquidacionesAbiertas] = useState(true);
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
  // Nombres de los clientes de la tabla de movimientos, por id (#Finanzas).
  const [nombresClientes, setNombresClientes] = useState<Record<string, string>>({});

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

  // ── Pestaña en la URL (?pestana=equipo) para enlazar y recargar ──
  useEffect(() => {
    const pedida = new URLSearchParams(window.location.search).get('pestana');
    if (pedida) setPestana(resolverPestanaFinanzas(pedida));
  }, []);

  const cambiarPestana = (siguiente: PestanaFinanzas) => {
    setPestana(siguiente);
    try {
      const url = new URL(window.location.href);
      if (siguiente === 'resumen') url.searchParams.delete('pestana');
      else url.searchParams.set('pestana', siguiente);
      window.history.replaceState(window.history.state, '', url.toString());
    } catch {
      // Sin History API: la pestaña sigue funcionando en memoria.
    }
  };

  const cambiarPeriodo = (siguiente: PeriodoFiltro) => {
    setPeriodo(siguiente);
    setLimiteMovimientos(MOVIMIENTOS_POR_PAGINA);
  };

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
  // Los mismos pedidos uno por uno (tabla y evolución): suman `ventasTienda.totalCop`.
  const pedidosTiendaPeriodo = useMemo(
    () => pedidosTiendaDelPeriodo(pedidosTienda, inicioPeriodo),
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

  // ── Finanzas · Resumen: evolución de ingresos y top de ventas ──
  // Reparten los mismos cobros del periodo: la suma de los tramos es
  // `ingresosTotales` y cada servicio aporta su cobro neto (con ajustes).
  const evolucionIngresos = useMemo(
    () =>
      construirEvolucionIngresos(periodo, [
        ...cobradasPeriodo.map((c) => ({
          fechaIso: c.cobradoAt || c.createdAt,
          montoCop: calcularTotalesNetosCotizacionConAjustes(c, ajustesCotizaciones).precioCobradoNeto,
        })),
        ...pedidosTiendaPeriodo.map((p) => ({ fechaIso: p.fechaIso, montoCop: p.totalCop })),
      ]),
    [periodo, cobradasPeriodo, ajustesCotizaciones, pedidosTiendaPeriodo]
  );

  const topVentas = useMemo(
    () => construirTopVentas(rankingServicios, ventasTienda.productos),
    [rankingServicios, ventasTienda.productos]
  );

  // ── Comisiones pendientes del periodo (las mismas de Equipo y nómina) ──
  const comisionesPorLiquidar = useMemo(() => {
    const conPendiente = liquidacionEspecialistas.filter(
      (item) => item.estilistaId && item.comisionPendientePagar > 0
    );
    return {
      totalCop: conPendiente.reduce((suma, item) => suma + item.comisionPendientePagar, 0),
      especialistas: conPendiente.length,
    };
  }, [liquidacionEspecialistas]);

  const liquidacionesPeriodo = useMemo(
    () => liquidacionesDelPeriodo(liquidacionesNomina, estilistasLista, inicioPeriodo),
    [liquidacionesNomina, estilistasLista, inicioPeriodo]
  );

  // ── Servicios y tienda: cada cobro y cada pedido del periodo ──
  const movimientos = useMemo((): MovimientoFinanciero[] => {
    const nombresEstilistas = new Map(estilistasLista.map((e) => [e.id, e.nombre]));
    const filas: MovimientoFinanciero[] = cobradasPeriodo.map((c) => {
      const netos = calcularTotalesNetosCotizacionConAjustes(c, ajustesCotizaciones);
      return {
        id: c.id,
        tipo: 'servicio',
        fechaIso: c.cobradoAt || c.createdAt,
        cliente: c.clientaId ? nombresClientes[c.clientaId] || 'Cliente' : 'Cliente sin ficha',
        responsable:
          c.estilistaNombre?.trim() ||
          (c.estilistaId ? nombresEstilistas.get(c.estilistaId)?.trim() : undefined) ||
          'Estudio',
        detalle: c.servicioNombre.trim() || 'Servicio del estudio',
        montoCop: netos.precioCobradoNeto,
        costoInsumosCop: netos.costoInsumos,
        margenPct:
          netos.precioCobradoNeto > 0
            ? Math.round((netos.utilidadNeta / netos.precioCobradoNeto) * 100)
            : null,
      };
    });
    for (const pedido of pedidosTiendaPeriodo) {
      filas.push({
        id: pedido.id,
        tipo: 'tienda',
        fechaIso: pedido.fechaIso,
        // Los pedidos de tienda no leen datos del cliente final: se nombran por su código.
        cliente: `Pedido ${pedido.orderCode}`,
        responsable: 'Vitrina',
        detalle: pedido.productos.join(', '),
        montoCop: pedido.totalCop,
        costoInsumosCop: null,
        margenPct: null,
      });
    }
    const instante = (fila: MovimientoFinanciero) => {
      const ms = new Date(fila.fechaIso).getTime();
      return Number.isNaN(ms) ? 0 : ms;
    };
    return filas.sort((a, b) => instante(b) - instante(a));
  }, [cobradasPeriodo, ajustesCotizaciones, estilistasLista, nombresClientes, pedidosTiendaPeriodo]);

  const movimientosFiltrados = useMemo(
    () =>
      filtroMovimientos === 'todos'
        ? movimientos
        : movimientos.filter((m) => m.tipo === filtroMovimientos),
    [movimientos, filtroMovimientos]
  );

  // Nombres de los clientes del periodo: consulta acotada por id (RLS del estudio).
  useEffect(() => {
    const faltantes = [
      ...new Set(
        cobradasPeriodo
          .map((c) => c.clientaId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
      ),
    ]
      .filter((id) => !(id in nombresClientes))
      .slice(0, 400);
    if (faltantes.length === 0) return;
    let cancelado = false;
    (async () => {
      const supabase = createClient();
      const encontrados: Record<string, string> = {};
      for (let i = 0; i < faltantes.length; i += 100) {
        const { data } = await supabase
          .from('clientas')
          .select('id, nombre, apellido')
          .in('id', faltantes.slice(i, i + 100));
        for (const fila of (data ?? []) as Array<Record<string, unknown>>) {
          const nombre = [fila.nombre, fila.apellido]
            .filter((parte): parte is string => typeof parte === 'string' && parte.trim().length > 0)
            .join(' ')
            .trim();
          encontrados[String(fila.id)] = nombre;
        }
      }
      if (cancelado) return;
      setNombresClientes((previos) => {
        const siguientes = { ...previos, ...encontrados };
        // Los que no llegaron quedan vacíos para no volver a pedirlos.
        for (const id of faltantes) if (!(id in siguientes)) siguientes[id] = '';
        return siguientes;
      });
    })().catch((err) => console.warn('[reportes.clientes]', err));
    return () => {
      cancelado = true;
    };
  }, [cobradasPeriodo, nombresClientes]);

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

  // Insumos del estudio vistos por la madurez de datos: los mismos alimentan
  // «Costos de insumos verificados».
  const productosMadurez = useMemo(
    (): ProductoMadurezSnapshot[] =>
      productosSalon.map((p) => ({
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
    [productosSalon, verticalOrg, verticalesOrg]
  );

  const insumosVerificados = useMemo(
    () => resumirInsumosVerificados(productosMadurez),
    [productosMadurez]
  );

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
      productos: productosMadurez,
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
    productosMadurez,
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
  // Ícono de Atención según la especialidad; neutro en híbridos y mientras carga.
  const IconoAtencion =
    cargandoVertical || verticalesOrg.length > 1
      ? LayoutGrid
      : obtenerIconoWorkspacePorVertical(verticalOrg);

  const sinMovimientosEnPeriodo =
    !cargando && cobradasPeriodo.length === 0 && ventasTienda.cantidadPedidos === 0;
  const etiquetaPeriodoActual = OPCIONES_PERIODO.find((p) => p.key === periodo)?.label ?? 'Este mes';
  const textoDesvioDuracion =
    duracionReal.diferenciaMin === 0
      ? 'Igual al estimado'
      : `${duracionReal.diferenciaMin > 0 ? '+' : ''}${duracionReal.diferenciaMin} min vs. est.`;
  const movimientosVisibles = movimientosFiltrados.slice(0, limiteMovimientos);

  return (
    <div className="min-h-screen bg-canvas text-ink pb-10">
      <VelvetTopHeader
        nombreSalon={nombreSalon}
        ciudadSalon={ciudadSalon}
        verticalOrganizacion={cargandoVertical ? undefined : verticalOrg}
        verticalesActivasOrganizacion={cargandoVertical ? undefined : verticalesOrg}
      />

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* ── Cabecera de Finanzas: título, pestañas y periodo ───────────── */}
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <h1 className="m-0 font-display text-[28px] lg:text-[32px] font-extrabold leading-none tracking-[-0.02em] text-ink">
              Finanzas
            </h1>
            <Link
              href="/configuracion/precios"
              className={`inline-flex items-center gap-1 rounded-[8px] text-xs font-medium text-ink-muted hover:text-ink no-underline transition-colors shrink-0 ${FOCO_VISIBLE}`}
            >
              <span className="hidden sm:inline">Editar tarifas y comisiones</span>
              <span className="sm:hidden">Tarifas y comisiones</span>
              <ArrowUpRight size={13} aria-hidden />
            </Link>
          </div>

          <PestanasFinanzas activa={pestana} onCambiar={cambiarPestana} />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <SelectorPeriodoFinanzas periodo={periodo} onCambiar={cambiarPeriodo} />
            <span className="text-xs text-ink-muted tabular-nums">
              {describirRangoPeriodoReportes(periodo)} · Hora Bogotá
            </span>
            {kpis.cantidadPorCobrar > 0 && (
              <Link
                href="/?tab=cierre"
                className={`sm:ml-auto h-8 px-3 inline-flex items-center gap-1.5 rounded-full bg-surface border-[1.5px] border-border hover:bg-canvas text-xs font-semibold text-ink no-underline transition-colors tabular-nums ${FOCO_VISIBLE}`}
              >
                <CheckCircle2 size={14} aria-hidden />
                {kpis.cantidadPorCobrar} por cobrar ({formatearPrecioCop(kpis.montoPorCobrar)})
                <ArrowUpRight size={13} aria-hidden />
              </Link>
            )}
          </div>
        </div>

        {/* ── Pestaña 1 · Resumen (grilla Bento de 12 columnas) ─────────── */}
        {pestana === 'resumen' && (
          <section
            role="tabpanel"
            id={idPanelFinanzas('resumen')}
            aria-labelledby={idPestanaFinanzas('resumen')}
            className="grid grid-cols-1 lg:grid-cols-12 gap-4"
          >
            <TarjetaIngresosHero
              className="lg:col-span-7"
              totalCop={ingresosTotales}
              serviciosCop={kpis.ingresosCobrados}
              tiendaCop={ventasTienda.totalCop}
              cargando={cargando}
            />

            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <article className="col-span-2 rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6 flex flex-col gap-3 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="m-0 text-base font-bold leading-tight text-ink">
                    Utilidad neta de servicios
                  </h2>
                  <span className="w-9 h-9 rounded-control bg-cielo text-cielo-ink flex items-center justify-center shrink-0">
                    <BarChart3 size={18} aria-hidden />
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-[28px] font-extrabold leading-none tracking-[-0.02em] tabular-nums">
                    {cargando ? '…' : formatearPrecioCop(kpis.utilidadNetaSalon)}
                  </span>
                  {!kpis.tieneVentas ? (
                    <span className="px-3 py-1 rounded-full bg-surface-subtle text-xs font-semibold text-ink-muted">
                      Sin ventas
                    </span>
                  ) : (
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold tabular-nums ${
                        kpis.esOptimo ? 'bg-menta-suave text-menta' : 'bg-mantequilla-suave text-ink'
                      }`}
                    >
                      Margen estudio: {kpis.margenPromedioPct}%
                    </span>
                  )}
                </div>
                <p className="m-0 text-xs text-ink-muted tabular-nums leading-relaxed">
                  Solo servicios · {tieneServiciosSinBascula ? 'Química' : 'Insumos'}{' '}
                  {formatearPrecioCop(kpis.inversionQuimica)} ({kpis.pctQuimicaSobreVentas}%) ·
                  Comisiones {formatearPrecioCop(kpis.comisionesEspecialistas)}
                </p>
              </article>

              <article className="rounded-bento border-[1.5px] border-mantequilla-borde bg-mantequilla-suave p-4 sm:p-5 flex flex-col gap-2 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="m-0 text-[13px] font-semibold leading-tight text-ink">
                    Comisiones por liquidar
                  </h2>
                  <Users size={18} className="text-ink shrink-0" aria-hidden />
                </div>
                <span className="font-display text-2xl font-extrabold leading-none tabular-nums truncate">
                  {cargando ? '…' : formatearPrecioCop(comisionesPorLiquidar.totalCop)}
                </span>
                <span className="self-start px-2.5 py-1 rounded-full bg-mantequilla text-ink text-[11px] font-bold tabular-nums">
                  {comisionesPorLiquidar.especialistas > 0
                    ? contarConPlural(comisionesPorLiquidar.especialistas, 'pendiente', 'pendientes')
                    : 'Al día'}
                </span>
              </article>

              <article className="rounded-bento border-[1.5px] border-cielo-borde bg-cielo p-4 sm:p-5 flex flex-col gap-2 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="m-0 text-[13px] font-semibold leading-tight text-ink">
                    Atenciones cobradas
                  </h2>
                  <IconoAtencion size={18} className="text-primary shrink-0" />
                </div>
                <span className="font-display text-2xl font-extrabold leading-none tabular-nums">
                  {cargando ? '…' : kpis.cantidadCerrados.toLocaleString('es-CO')}
                </span>
                {duracionReal.atencionesMedidas > 0 && (
                  <span className="self-start text-[11px] font-bold text-cielo-ink tabular-nums">
                    {textoDesvioDuracion}
                  </span>
                )}
              </article>
            </div>

            {sinMovimientosEnPeriodo ? (
              <section className="lg:col-span-12 rounded-bento border-[1.5px] border-border bg-surface p-8 sm:p-10 text-center">
                <div className="w-12 h-12 rounded-control bg-cielo text-cielo-ink mx-auto flex items-center justify-center mb-4">
                  <Sparkles size={22} aria-hidden />
                </div>
                <h2 className="m-0 font-display text-xl font-extrabold tracking-tight text-ink">
                  Aún no hay servicios cerrados en este periodo
                </h2>
                <p className="m-0 mt-2 text-sm text-ink-muted max-w-md mx-auto">
                  Cuando confirmes un cobro desde «Por cobrar», aquí verás tus ingresos, costos de insumos, liquidación por especialista y ganancia neta.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/"
                    className={`tactil min-h-[44px] inline-flex items-center px-6 rounded-full bg-primary border-primary-lip hover:bg-primary-hover text-primary-fg text-[13px] font-bold no-underline ${FOCO_VISIBLE}`}
                  >
                    Ir a {etiquetaWorkspace.label}
                  </Link>
                  {kpis.cantidadPorCobrar > 0 && (
                    <Link
                      href="/?tab=cierre"
                      className={`min-h-[44px] inline-flex items-center px-6 rounded-full bg-surface border-[1.5px] border-border hover:bg-canvas text-ink text-[13px] font-bold no-underline transition-colors tabular-nums ${FOCO_VISIBLE}`}
                    >
                      Cerrar {contarConPlural(kpis.cantidadPorCobrar, 'pendiente', 'pendientes')}
                    </Link>
                  )}
                </div>
              </section>
            ) : (
              <>
                <GraficaEvolucionIngresos
                  className="lg:col-span-8"
                  evolucion={evolucionIngresos}
                  cargando={cargando}
                />
                <ListaTopVentas className="lg:col-span-4" items={topVentas} />
              </>
            )}
          </section>
        )}

        {/* ── Pestaña 2 · Servicios y tienda ─────────────────────────────── */}
        {pestana === 'servicios' && (
          <section
            role="tabpanel"
            id={idPanelFinanzas('servicios')}
            aria-labelledby={idPestanaFinanzas('servicios')}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <ModuloCifra
                tono="cielo"
                titulo="Servicios cobrados"
                valor={cargando ? '…' : formatearPrecioCop(kpis.ingresosCobrados)}
                pie={contarConPlural(kpis.cantidadCerrados, 'atención', 'atenciones')}
              />
              <ModuloCifra
                tono="rosa"
                titulo="Ventas de tienda"
                valor={cargando ? '…' : formatearPrecioCop(ventasTienda.totalCop)}
                pie={`${contarConPlural(ventasTienda.cantidadPedidos, 'pedido', 'pedidos')} · solo ventas efectivas`}
              />
              <ModuloCifra
                tono="menta"
                titulo="Margen promedio"
                valor={cargando ? '…' : kpis.tieneVentas ? `${kpis.margenPromedioPct} %` : '—'}
                pie="Solo servicios"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Tipo de movimiento" className="flex flex-wrap gap-2">
                {FILTROS_MOVIMIENTOS.map((filtro) => {
                  const activo = filtroMovimientos === filtro.key;
                  return (
                    <button
                      key={filtro.key}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => {
                        setFiltroMovimientos(filtro.key);
                        setLimiteMovimientos(MOVIMIENTOS_POR_PAGINA);
                      }}
                      className={`h-9 px-4 rounded-full text-[13px] leading-none cursor-pointer transition-colors ${FOCO_VISIBLE} ${
                        activo
                          ? 'tactil bg-primary border-primary-lip text-primary-fg font-semibold hover:bg-primary-hover'
                          : 'bg-surface border-[1.5px] border-border text-ink-muted font-medium hover:text-ink'
                      }`}
                    >
                      {filtro.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-ink-muted tabular-nums">
                {contarConPlural(movimientosFiltrados.length, 'movimiento', 'movimientos')} · COP
              </span>
            </div>

            <div className="rounded-bento border-[1.5px] border-border bg-surface overflow-hidden">
              {cargando ? (
                <div className="p-5 space-y-3" aria-busy="true">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="skeleton-shimmer h-10" />
                  ))}
                </div>
              ) : movimientosFiltrados.length === 0 ? (
                <p className="m-0 p-8 text-center text-sm text-ink-muted">
                  Sin movimientos en este periodo.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse text-left">
                    <thead>
                      <tr className="text-[11px] text-ink-muted">
                        <th scope="col" className="px-5 py-3 font-semibold">Fecha</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Cliente</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Especialista / Canal</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Tipo</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Monto</th>
                        <th scope="col" className="px-3 py-3 font-semibold">Costo insumos</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Margen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movimientosVisibles.map((mov) => (
                        <tr key={`${mov.tipo}-${mov.id}`} className="h-[52px] border-t border-surface-subtle">
                          <td className="px-5 text-[13px] text-ink tabular-nums whitespace-nowrap">
                            {formatDateShort(mov.fechaIso)}
                          </td>
                          <td className="px-3 text-[13px] text-ink">
                            <span className="block max-w-[180px] truncate">{mov.cliente}</span>
                          </td>
                          <td className="px-3 py-2">
                            <span className="block text-[13px] leading-tight text-ink">{mov.responsable}</span>
                            <span className="block max-w-[240px] truncate text-[11px] leading-tight text-ink-muted">
                              {mov.detalle}
                            </span>
                          </td>
                          <td className="px-3">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                mov.tipo === 'servicio' ? 'bg-cielo text-cielo-ink' : 'bg-rosa-suave text-ink'
                              }`}
                            >
                              {mov.tipo === 'servicio' ? 'Servicio' : 'Tienda'}
                            </span>
                          </td>
                          <td className="px-3 text-[13px] font-bold text-ink tabular-nums whitespace-nowrap">
                            {formatearPrecioCop(mov.montoCop)}
                          </td>
                          <td className="px-3 text-[13px] text-ink tabular-nums whitespace-nowrap">
                            {mov.costoInsumosCop === null ? '—' : formatearPrecioCop(mov.costoInsumosCop)}
                          </td>
                          <td
                            className={`px-5 text-[13px] font-bold tabular-nums whitespace-nowrap ${
                              mov.margenPct !== null && mov.margenPct < 0 ? 'text-carmesi' : 'text-cielo-ink'
                            }`}
                          >
                            {mov.margenPct === null ? '—' : `${mov.margenPct} %`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!cargando && movimientosFiltrados.length > movimientosVisibles.length && (
                <button
                  type="button"
                  onClick={() => setLimiteMovimientos((limite) => limite + MOVIMIENTOS_POR_PAGINA)}
                  className={`w-full h-11 border-0 border-t-[1.5px] border-border bg-surface hover:bg-canvas text-[13px] font-semibold text-primary cursor-pointer transition-colors ${FOCO_VISIBLE}`}
                >
                  Ver más ({movimientosFiltrados.length - movimientosVisibles.length})
                </button>
              )}
            </div>

            <p className="m-0 text-xs text-ink-muted leading-relaxed tabular-nums">
              Las ventas de tienda no generan comisiones de nómina.
              {ventasTienda.serviciosExcluidosCop > 0 &&
                ` Carrito mixto: los servicios del carrito (${formatearPrecioCop(
                  ventasTienda.serviciosExcluidosCop
                )}) se facturan en Atención. No se vuelven a sumar como ventas de tienda.`}
            </p>
          </section>
        )}

        {/* ── Pestaña 3 · Equipo y nómina ─────────────────────────────────── */}
        {pestana === 'equipo' && (
          <section
            role="tabpanel"
            id={idPanelFinanzas('equipo')}
            aria-labelledby={idPestanaFinanzas('equipo')}
            className="space-y-4"
          >
            {cargando ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" aria-busy="true">
                {[0, 1].map((i) => (
                  <div key={i} className="skeleton-shimmer h-56" />
                ))}
              </div>
            ) : liquidacionEspecialistas.length === 0 ? (
              <section className="rounded-bento border-[1.5px] border-border bg-surface p-8 text-center">
                <h2 className="m-0 font-display text-xl font-extrabold tracking-tight text-ink">
                  Sin atenciones cobradas en este periodo
                </h2>
                <p className="m-0 mt-2 text-sm text-ink-muted max-w-md mx-auto">
                  La liquidación por especialista aparece cuando el equipo cobra servicios en Atención.
                </p>
              </section>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {liquidacionEspecialistas.map((item, indice) => {
                  const optimo = item.margenPct >= 30;
                  const telNormalizado = item.telefono ? numeroWhatsApp(item.telefono) : null;
                  const liquidandoEste = liquidandoEstilistaId === item.estilistaId;
                  const esSinEspecialistaAsignado = !item.estilistaId;
                  const todoPagado = item.serviciosPendientes === 0 && item.serviciosPagados > 0;

                  const textoColilla = [
                    `*${nombreSalon}* · Resumen de liquidación (${etiquetaPeriodoActual})`,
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
                        `Registra primero el WhatsApp de ${item.nombre} en Catálogo y equipo → Equipo y comisiones`,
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
                      className="rounded-bento border-[1.5px] border-border bg-surface p-5 flex flex-col gap-4 min-w-0"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-[38px] h-[38px] rounded-full flex items-center justify-center text-[13px] font-bold shrink-0 ${
                              indice % 2 === 0 ? 'bg-cielo text-cielo-ink' : 'bg-mantequilla-suave text-ink'
                            }`}
                          >
                            {inicialesNombre(item.nombre)}
                          </span>
                          <div className="min-w-0">
                            <h3 className="m-0 text-base font-bold leading-tight text-ink truncate">
                              {item.nombre}
                            </h3>
                            <span className="block text-xs text-ink-muted tabular-nums truncate">
                              {esSinEspecialistaAsignado
                                ? 'Atención directa del estudio'
                                : item.telefono
                                  ? `Especialista · ${item.telefono}`
                                  : 'Especialista · Sin WhatsApp'}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                            optimo ? 'bg-menta-suave text-menta' : 'bg-mantequilla-suave text-ink'
                          }`}
                        >
                          Margen estudio: {item.margenPct}%
                        </span>
                      </div>

                      <dl className="m-0 grid grid-cols-3 gap-3">
                        <div className="min-w-0">
                          <dt className="text-[11px] font-medium text-ink-muted">Atenciones</dt>
                          <dd className="m-0 mt-1 font-display text-xl font-extrabold leading-none tabular-nums">
                            {item.serviciosCerrados.toLocaleString('es-CO')}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[11px] font-medium text-ink-muted">Ventas generadas</dt>
                          <dd className="m-0 mt-1 font-display text-xl font-extrabold leading-none tabular-nums truncate">
                            {formatearPrecioCop(item.totalFacturado)}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[11px] font-medium text-ink-muted">Comisión acumulada</dt>
                          <dd className="m-0 mt-1 font-display text-xl font-extrabold leading-none tabular-nums truncate">
                            {formatearPrecioCop(item.comisionTotalPeriodo)}
                          </dd>
                        </div>
                      </dl>

                      {/* Saldo pendiente vs. ya pagado (A12 · sin doble conteo) */}
                      <div className="rounded-control bg-mantequilla-suave px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="block text-xs font-semibold text-ink">
                            {esSinEspecialistaAsignado ? 'Retención directa del estudio' : 'Pendiente por liquidar'}
                          </span>
                          <span className="block text-[11px] text-ink-muted tabular-nums">
                            {esSinEspecialistaAsignado
                              ? 'Servicios cobrados sin especialista comisionable asignado'
                              : todoPagado
                                ? 'Liquidación al día en este corte'
                                : `${contarConPlural(item.serviciosPendientes, 'servicio', 'servicios')} por liquidar`}
                          </span>
                        </div>
                        <span className="font-display text-lg font-extrabold tabular-nums text-ink shrink-0">
                          {formatearPrecioCop(esSinEspecialistaAsignado ? 0 : item.comisionPendientePagar)}
                        </span>
                      </div>

                      {item.serviciosPagados > 0 && (
                        <div className="flex items-center justify-between gap-3 text-xs tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-menta">
                            <CheckCircle2 size={13} aria-hidden />
                            Ya liquidado ({item.serviciosPagados})
                          </span>
                          <span className="font-bold text-menta">{formatearPrecioCop(item.comisionYaPagada)}</span>
                        </div>
                      )}

                      {/* Liquidación y comprobante por WhatsApp */}
                      <div className="flex flex-wrap items-center gap-2">
                        {puedeRegistrarPagoNomina &&
                          item.estilistaId &&
                          item.cotizacionesPendientesIds.length > 0 && (
                            <button
                              type="button"
                              disabled={liquidandoEste}
                              onClick={() => handleRegistrarPagoLiquidacion(item)}
                              title={`Registra el pago de ${formatearPrecioCop(item.comisionPendientePagar)} a ${item.nombre}`}
                              className={`tactil min-h-[40px] px-4 rounded-full bg-primary border-primary-lip hover:bg-primary-hover text-primary-fg text-[13px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-wait ${FOCO_VISIBLE}`}
                            >
                              {liquidandoEste ? 'Registrando liquidación…' : 'Registrar liquidación'}
                            </button>
                          )}

                        {!esSinEspecialistaAsignado &&
                          (telNormalizado ? (
                            <button
                              type="button"
                              onClick={enviarColillaWA}
                              className={`min-h-[40px] px-4 rounded-full bg-surface border-[1.5px] border-border hover:bg-canvas text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${FOCO_VISIBLE}`}
                            >
                              <MessageCircle size={15} aria-hidden />
                              <span>Enviar comprobante por WhatsApp</span>
                            </button>
                          ) : (
                            // Sin WhatsApp no hay acción principal: enlace neutro para registrarlo.
                            <Link
                              href="/configuracion/precios?pestana=comisiones"
                              title={`Registra el WhatsApp de ${item.nombre} en Equipo y comisiones`}
                              className="min-h-[40px] px-4 rounded-full bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] hover:text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 no-underline transition-colors"
                            >
                              <span>Agregar WhatsApp</span>
                              <ArrowRight size={14} aria-hidden />
                            </Link>
                          ))}

                        {!esSinEspecialistaAsignado && (
                          <button
                            type="button"
                            onClick={copiarColilla}
                            aria-label={`Copiar resumen de ${item.nombre}`}
                            title="Copiar resumen de liquidación"
                            className={`ml-auto w-10 h-10 rounded-full bg-surface border-[1.5px] border-border hover:bg-canvas text-ink-muted hover:text-ink inline-flex items-center justify-center cursor-pointer transition-colors ${FOCO_VISIBLE}`}
                          >
                            <Copy size={15} aria-hidden />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Liquidaciones registradas en el periodo (bloque plegable) */}
            <section className="rounded-bento border-[1.5px] border-border bg-surface">
              <button
                type="button"
                onClick={() => setLiquidacionesAbiertas((abierto) => !abierto)}
                aria-expanded={liquidacionesAbiertas}
                aria-controls="finanzas-liquidaciones-anteriores"
                className={`w-full flex items-center justify-between gap-3 p-5 bg-transparent border-0 text-left cursor-pointer rounded-bento ${FOCO_VISIBLE}`}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-base font-bold text-ink">
                    Liquidaciones anteriores
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className={`transition-transform ${liquidacionesAbiertas ? 'rotate-180' : ''}`}
                    />
                  </span>
                  <span className="block mt-0.5 text-xs text-ink-muted tabular-nums">
                    Total liquidado: {formatearPrecioCop(liquidacionesPeriodo.totalCop)} · Saldo pendiente:{' '}
                    {formatearPrecioCop(comisionesPorLiquidar.totalCop)}
                  </span>
                </span>
                <span className="shrink-0 px-2.5 py-1 rounded-full bg-surface-subtle text-[11px] font-semibold text-ink-muted tabular-nums">
                  {contarConPlural(liquidacionesPeriodo.registros.length, 'registro', 'registros')}
                </span>
              </button>

              {liquidacionesAbiertas && (
                <div id="finanzas-liquidaciones-anteriores" className="px-5 pb-4">
                  {liquidacionesPeriodo.registros.length === 0 ? (
                    <p className="m-0 py-3 border-t border-surface-subtle text-xs text-ink-muted">
                      Sin liquidaciones registradas en {etiquetaPeriodoActual.toLowerCase()}.
                    </p>
                  ) : (
                    <ul className="m-0 p-0 list-none">
                      {liquidacionesPeriodo.registros.slice(0, LIQUIDACIONES_VISIBLES).map((registro) => (
                        <li
                          key={registro.id}
                          className="min-h-[52px] py-2 border-t border-surface-subtle grid grid-cols-[96px_1fr_auto_auto] items-center gap-3"
                        >
                          <span className="text-xs text-ink-muted tabular-nums">
                            {formatearFechaCorta(registro.fechaIso)}
                          </span>
                          <span className="min-w-0 truncate text-[13px] font-semibold text-ink">
                            {registro.especialista}
                          </span>
                          <span className="font-display text-base font-extrabold tabular-nums text-ink">
                            {formatearPrecioCop(registro.totalComisionCop)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-menta-suave text-menta text-[11px] font-bold">
                            {registro.estado === 'pagada' ? 'Liquidado' : 'Registrado'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {liquidacionesPeriodo.registros.length > LIQUIDACIONES_VISIBLES && (
                    <p className="m-0 pt-2 text-[11px] text-ink-muted tabular-nums">
                      Y {contarConPlural(
                        liquidacionesPeriodo.registros.length - LIQUIDACIONES_VISIBLES,
                        'liquidación más',
                        'liquidaciones más'
                      )}{' '}
                      en este periodo.
                    </p>
                  )}
                </div>
              )}
            </section>
          </section>
        )}

        {/* ── Pestaña 4 · Insumos y rentabilidad ──────────────────────────── */}
        {pestana === 'insumos' && (
          <section
            role="tabpanel"
            id={idPanelFinanzas('insumos')}
            aria-labelledby={idPestanaFinanzas('insumos')}
            className="space-y-4"
          >
            <section className="rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6 flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-control bg-menta-suave text-menta flex items-center justify-center shrink-0">
                    <IconoInsumos size={18} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="m-0 text-lg font-bold leading-tight text-ink">
                      Costos de insumos verificados
                    </h2>
                    <p className="m-0 mt-0.5 text-xs text-ink-muted tabular-nums">
                      {insumosVerificados.total > 0
                        ? `${insumosVerificados.porcentaje} % · ${insumosVerificados.verificados} de ${insumosVerificados.total} activos verificados`
                        : 'Aún no hay insumos con costo en el catálogo'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/configuracion/precios?pestana=quimica"
                  className={`h-9 px-4 rounded-full bg-surface border-[1.5px] border-border hover:bg-canvas text-[13px] font-semibold text-ink inline-flex items-center no-underline transition-colors shrink-0 ${FOCO_VISIBLE}`}
                >
                  Historial de compras
                </Link>
              </div>
              <div
                role="progressbar"
                aria-label="Costos de insumos verificados"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={insumosVerificados.porcentaje}
                className="h-2.5 rounded-full bg-surface-subtle overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-menta transition-[width] duration-200"
                  style={{ width: `${insumosVerificados.porcentaje}%` }}
                />
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {duracionReal.atencionesMedidas > 0 ? (
                <TarjetaDuracionReal resumen={duracionReal} />
              ) : (
                <section className="rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6">
                  <h2 className="m-0 text-lg font-bold leading-tight text-ink">Duración estimada vs. real</h2>
                  <p className="m-0 mt-2 text-xs text-ink-muted leading-relaxed">
                    Aparece cuando las atenciones cobradas registran su tiempo real en «Detallar insumos / tiempo».
                  </p>
                </section>
              )}

              <section className="rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6 flex flex-col gap-4 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="m-0 text-lg font-bold leading-tight text-ink">
                      Consumo real medido vs. estimado
                    </h2>
                    <p className="m-0 mt-1 text-xs text-ink-muted">
                      Gramos por servicio · insumos por atención en COP
                    </p>
                  </div>
                  {(hairClinical.packActivo || tieneServiciosSinBascula) && serviciosConGramos.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                          kpis.desvioGramos > 0 ? 'bg-mantequilla-suave text-ink' : 'bg-menta-suave text-menta'
                        }`}
                      >
                        {kpis.desvioGramos === 0
                          ? 'Consumo 100% calibrado'
                          : kpis.desvioGramos > 0
                            ? `Desvío +${kpis.desvioGramos}g en silla`
                            : `Ahorro ${kpis.desvioGramos}g en silla`}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                          kpis.ajusteNetoEnSilla < 0 ? 'bg-mantequilla-suave text-ink' : 'bg-surface-subtle text-ink'
                        }`}
                      >
                        Caja vs. cotizado: {kpis.ajusteNetoEnSilla > 0 ? '+' : ''}
                        {formatearPrecioCop(kpis.ajusteNetoEnSilla)}
                      </span>
                    </div>
                  )}
                </div>

                {(hairClinical.packActivo || tieneServiciosSinBascula) && serviciosConGramos.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[440px] border-collapse text-left">
                      <thead>
                        <tr className="text-[11px] text-ink-muted">
                          <th scope="col" className="py-2 pr-3 font-semibold">Servicio</th>
                          <th scope="col" className="py-2 px-2 font-semibold">Estimado</th>
                          <th scope="col" className="py-2 px-2 font-semibold">Real</th>
                          <th scope="col" className="py-2 px-2 font-semibold">Variación</th>
                          <th scope="col" className="py-2 pl-2 font-semibold">Insumos / atención</th>
                        </tr>
                      </thead>
                      <tbody>
                        {serviciosConGramos.map((srv) => {
                          const diffG = srv.gramosReales - srv.gramosTeoricos;
                          const variacionPct =
                            srv.gramosTeoricos > 0 ? Math.round((diffG / srv.gramosTeoricos) * 1000) / 10 : null;
                          return (
                            <tr key={`cal-${srv.servicioNombre}`} className="h-[52px] border-t border-surface-subtle">
                              <td className="py-2 pr-3">
                                <span className="block text-[13px] font-semibold leading-tight text-ink">
                                  {srv.servicioNombre}
                                </span>
                                <span className="block text-[11px] text-ink-muted tabular-nums">
                                  {contarConPlural(srv.serviciosCerrados, 'aplicación', 'aplicaciones')}
                                </span>
                              </td>
                              <td className="px-2 v-mono text-xs text-ink-muted">{srv.gramosTeoricos} g</td>
                              <td className="px-2 v-mono text-xs font-bold text-ink">{srv.gramosReales} g</td>
                              <td className="px-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                    diffG > 0
                                      ? 'bg-mantequilla-suave text-ink'
                                      : diffG < 0
                                        ? 'bg-menta-suave text-menta'
                                        : 'bg-surface-subtle text-ink-muted'
                                  }`}
                                >
                                  {variacionPct === null
                                    ? `${diffG > 0 ? '+' : ''}${diffG} g`
                                    : `${variacionPct > 0 ? '+' : ''}${variacionPct.toLocaleString('es-CO')} %`}
                                </span>
                              </td>
                              <td className="pl-2 text-[13px] font-bold text-ink tabular-nums whitespace-nowrap">
                                {formatearPrecioCop(
                                  srv.serviciosCerrados > 0 ? srv.quimicaUtilizada / srv.serviciosCerrados : 0
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="m-0 text-xs text-ink-muted leading-relaxed">
                    Aún no hay consumo medido en este periodo. Aparece cuando las atenciones cobradas
                    registran gramos de mezcla al cerrar el servicio.
                  </p>
                )}
              </section>
            </div>

            {/* Rentabilidad por servicio */}
            {rankingServicios.length > 0 && (
              <section className="rounded-bento border-[1.5px] border-border bg-surface p-5 sm:p-6 flex flex-col gap-4">
                <h2 className="m-0 text-lg font-bold leading-tight text-ink">Rentabilidad por servicio</h2>
                <ol className="m-0 p-0 list-none flex flex-col gap-4">
                  {rankingServicios.map((srv, idx) => {
                    const anchoBarra = Math.max(
                      6,
                      Math.min(100, Math.round((srv.utilidadNetaTotal / maxUtilidadServicio) * 100))
                    );
                    const optimo = srv.margenPct >= 30;
                    return (
                      <li key={srv.servicioNombre} className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-full bg-cielo text-cielo-ink text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <h3 className="m-0 text-[13px] font-bold leading-tight text-ink truncate">
                                {srv.servicioNombre}
                              </h3>
                              <p className="m-0 text-[11px] text-ink-muted tabular-nums">
                                {contarConPlural(srv.serviciosCerrados, 'cierre', 'cierres')} · Utilidad promedio{' '}
                                <strong className="text-ink">{formatearPrecioCop(srv.utilidadPromedioPorServicio)}</strong>{' '}
                                / servicio
                              </p>
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className={`font-display text-base font-extrabold ${optimo ? 'text-menta' : 'text-ink'}`}>
                              {formatearPrecioCop(srv.utilidadNetaTotal)} netos
                            </div>
                            <span className="text-[11px] text-ink-muted">
                              {srv.margenPct}% margen · Facturado {formatearPrecioCop(srv.totalFacturado)}
                            </span>
                          </div>
                        </div>
                        <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
                          <div
                            className={`h-full rounded-full ${optimo ? 'bg-menta' : 'bg-mantequilla'}`}
                            style={{ width: `${anchoBarra}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {/* ── Avance de configuración (exclusivo owner/manager) ─── */}
            {!cargando && <TarjetaMadurezDatos resultado={madurezDatos} vertical={verticalOrg} />}
          </section>
        )}
      </main>
    </div>
  );
}

/** Mini-módulo Bento con una cifra (Servicios y tienda). */
function ModuloCifra({
  tono,
  titulo,
  valor,
  pie,
}: {
  tono: 'cielo' | 'rosa' | 'menta';
  titulo: string;
  valor: string;
  pie: string;
}) {
  const fondo =
    tono === 'cielo'
      ? 'bg-cielo border-cielo-borde'
      : tono === 'rosa'
        ? 'bg-rosa-suave border-rosa/25'
        : 'bg-menta-suave border-menta/25';
  return (
    <article className={`rounded-bento border-[1.5px] p-4 sm:p-5 flex flex-col gap-1 min-w-0 ${fondo}`}>
      <h2 className="m-0 text-xs font-semibold text-ink-muted">{titulo}</h2>
      <span className="font-display text-[26px] font-extrabold leading-tight tabular-nums text-ink truncate">
        {valor}
      </span>
      <span className="text-[11px] text-ink-muted tabular-nums">{pie}</span>
    </article>
  );
}
