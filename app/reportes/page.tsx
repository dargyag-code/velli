'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Copy,
  FlaskConical,
  MessageCircle,
  Package,
  Sparkles,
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
import GraficaBarrasEspecialistas from '@/components/finanzas/GraficaBarrasEspecialistas';
import { obtenerColorEquipoPorIndice } from '@/components/agenda/ChipEstadoCita';
import { resumirDuracionEstimadaVsReal } from '@/lib/medicion/consumo';
import { contarConPlural, fechaISODesdeValor, formatDateShort, todayISO } from '@/lib/utils';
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
  construirGeometriaSparkline,
  construirTopVentas,
  debeCompactarCifraMovil,
  formatearCopCompacto,
  formatearCopConMenosReal,
  formatearDeltaFinanzas,
  formatearFechaCorta,
  inicialesNombre,
  liquidacionesDelPeriodo,
  resolverPestanaFinanzas,
  type DeltaFormateadoFinanzas,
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
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta';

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

  // Costos operativos reales (insumos + comisiones) agrupados en los mismos
  // tramos de `evolucionIngresos` para la gráfica de 2 series y los sparklines.
  const costosPorTramo = useMemo(() => {
    const tramos = evolucionIngresos.tramos;
    const acumulador = tramos.map(() => 0);
    if (tramos.length === 0) return acumulador;

    for (const c of cobradasPeriodo) {
      const netos = calcularTotalesNetosCotizacionConAjustes(c, ajustesCotizaciones);
      const costoTotal = netos.costoInsumos + netos.comisionNeta;
      if (costoTotal <= 0) continue;
      const fecha = fechaISODesdeValor(c.cobradoAt || c.createdAt);
      let destino = tramos.length - 1;
      if (fecha && fecha < tramos[0].desde) destino = 0;
      else if (fecha) {
        const encontrado = tramos.findIndex((t) => fecha >= t.desde && fecha <= t.hasta);
        if (encontrado >= 0) destino = encontrado;
      }
      acumulador[destino] += costoTotal;
    }
    return acumulador;
  }, [evolucionIngresos.tramos, cobradasPeriodo, ajustesCotizaciones]);

  const seriesSparklineResumen = useMemo(() => {
    const tramos = evolucionIngresos.tramos;
    const expand12 = (arr: readonly number[]): number[] => {
      if (arr.length === 0) return Array(12).fill(0);
      if (arr.length >= 12) return arr.slice(-12);
      return Array.from({ length: 12 }, (_, idx) => {
        const pos = Math.floor((idx / 12) * arr.length);
        return arr[Math.min(arr.length - 1, pos)] ?? 0;
      });
    };

    const ingresosSerie = tramos.map((t) => t.totalCop);
    const utilidadSerie = tramos.map((t, i) => t.totalCop - (costosPorTramo[i] ?? 0));
    const costosSerie = costosPorTramo;

    const atencionesPorTramo = tramos.map(() => 0);
    if (tramos.length > 0) {
      for (const c of cobradasPeriodo) {
        const fecha = fechaISODesdeValor(c.cobradoAt || c.createdAt);
        let destino = tramos.length - 1;
        if (fecha && fecha < tramos[0].desde) destino = 0;
        else if (fecha) {
          const encontrado = tramos.findIndex((t) => fecha >= t.desde && fecha <= t.hasta);
          if (encontrado >= 0) destino = encontrado;
        }
        atencionesPorTramo[destino] += 1;
      }
    }

    // Delta entre la segunda mitad y la primera mitad de los tramos del periodo
    const calcularDeltaMitades = (serie: readonly number[]): number | null => {
      if (serie.length < 2) return null;
      const mitad = Math.floor(serie.length / 2);
      const previa = serie.slice(0, mitad).reduce((s, v) => s + v, 0);
      const reciente = serie.slice(mitad).reduce((s, v) => s + v, 0);
      if (previa <= 0) return null;
      return ((reciente - previa) / previa) * 100;
    };

    return {
      utilidad: expand12(utilidadSerie),
      costos: expand12(costosSerie),
      comisiones: expand12(costosSerie),
      atenciones: expand12(atencionesPorTramo),
      deltaUtilidad: formatearDeltaFinanzas(calcularDeltaMitades(ingresosSerie), true),
      deltaCostos: formatearDeltaFinanzas(calcularDeltaMitades(costosSerie), false),
      deltaAtenciones: formatearDeltaFinanzas(calcularDeltaMitades(atencionesPorTramo), true),
    };
  }, [evolucionIngresos.tramos, costosPorTramo, cobradasPeriodo]);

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

  const sinMovimientosEnPeriodo =
    !cargando && cobradasPeriodo.length === 0 && ventasTienda.cantidadPedidos === 0;
  const etiquetaPeriodoActual = OPCIONES_PERIODO.find((p) => p.key === periodo)?.label ?? 'Este mes';
  const textoDesvioDuracion =
    duracionReal.diferenciaMin === 0
      ? 'Igual al estimado'
      : `${duracionReal.diferenciaMin > 0 ? '+' : '\u2212'}${Math.abs(duracionReal.diferenciaMin)} min vs. est.`;
  const movimientosVisibles = movimientosFiltrados.slice(0, limiteMovimientos);

  return (
    <div className="min-h-screen bg-lienzo text-tinta font-sans pb-24 lg:pb-12">
      <VelvetTopHeader
        nombreSalon={nombreSalon}
        ciudadSalon={ciudadSalon}
        verticalOrganizacion={cargandoVertical ? undefined : verticalOrg}
        verticalesActivasOrganizacion={cargandoVertical ? undefined : verticalesOrg}
      />

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* ── Cabecera de Finanzas: título, pestañas con subrayado coral y fila de filtro ── */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h1 className="m-0 font-sans text-titulo-pagina text-tinta">
              Finanzas
            </h1>
            <Link
              href="/configuracion/precios"
              className={`min-h-[44px] h-11 px-3.5 inline-flex items-center gap-1.5 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-secundario font-medium text-tinta no-underline transition-colors shrink-0 ${FOCO_VISIBLE}`}
            >
              <span className="hidden sm:inline">Editar tarifas y comisiones</span>
              <span className="sm:hidden">Tarifas y comisiones</span>
              <ArrowUpRight size={15} aria-hidden />
            </Link>
          </div>

          <PestanasFinanzas activa={pestana} onCambiar={cambiarPestana} />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <SelectorPeriodoFinanzas periodo={periodo} onCambiar={cambiarPeriodo} />
            <span className="text-secundario text-tinta-2 tabular-nums">
              {describirRangoPeriodoReportes(periodo)} · Hora Bogotá
            </span>
            {kpis.cantidadPorCobrar > 0 && (
              <Link
                href="/?tab=cierre"
                className={`sm:ml-auto min-h-[44px] h-11 px-3.5 inline-flex items-center gap-1.5 rounded-control bg-lienzo border border-borde-control hover:bg-bento text-secundario font-semibold text-tinta no-underline transition-colors tabular-nums ${FOCO_VISIBLE}`}
              >
                <CheckCircle2 size={15} aria-hidden className="text-aviso" />
                {kpis.cantidadPorCobrar} por cobrar ({formatearPrecioCop(kpis.montoPorCobrar)})
                <ArrowUpRight size={14} aria-hidden />
              </Link>
            )}
          </div>
        </div>

        {/* ── Pestaña 1 · Resumen (cifra protagonista + Bento 4 KPIs + gráficos en blanco) ── */}
        {pestana === 'resumen' && (
          <section
            role="tabpanel"
            id={idPanelFinanzas('resumen')}
            aria-labelledby={idPestanaFinanzas('resumen')}
            className="space-y-5"
          >
            {/* 1. Cifra protagonista sobre blanco */}
            <TarjetaIngresosHero
              totalCop={ingresosTotales}
              serviciosCop={kpis.ingresosCobrados}
              tiendaCop={ventasTienda.totalCop}
              etiquetaPeriodo={etiquetaPeriodoActual}
              cargando={cargando}
            />

            {/* 2. Bento de 4 mosaicos KPI sobre `#F7F7F5` (`2×2` móvil · `4×1` escritorio) */}
            <div className="rounded-bento bg-bento border border-borde p-4 lg:p-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
                <MosaicoKpiFinanzas
                  titulo="Utilidad neta de servicios"
                  valorCop={kpis.utilidadNetaSalon}
                  cargando={cargando}
                  delta={seriesSparklineResumen.deltaUtilidad}
                  nota={
                    !kpis.tieneVentas
                      ? 'Sin ventas'
                      : `Margen estudio: ${kpis.margenPromedioPct}%`
                  }
                  tonoNota={
                    !kpis.tieneVentas
                      ? 'neutro'
                      : kpis.utilidadNetaSalon < 0
                        ? 'error'
                        : kpis.esOptimo
                          ? 'exito'
                          : 'aviso'
                  }
                  valoresSparkline={seriesSparklineResumen.utilidad}
                />

                <MosaicoKpiFinanzas
                  titulo={tieneServiciosSinBascula ? 'Química y comisiones' : 'Insumos y comisiones'}
                  valorCop={kpis.costoQuimicoMasNomina}
                  cargando={cargando}
                  delta={seriesSparklineResumen.deltaCostos}
                  nota={`${tieneServiciosSinBascula ? 'Química' : 'Insumos'} ${formatearCopCompacto(
                    kpis.inversionQuimica
                  )} (${kpis.pctQuimicaSobreVentas}%)`}
                  tonoNota="neutro"
                  valoresSparkline={seriesSparklineResumen.costos}
                />

                <MosaicoKpiFinanzas
                  titulo="Comisiones por liquidar"
                  valorCop={comisionesPorLiquidar.totalCop}
                  cargando={cargando}
                  delta={null}
                  nota={
                    comisionesPorLiquidar.especialistas > 0
                      ? contarConPlural(comisionesPorLiquidar.especialistas, 'pendiente', 'pendientes')
                      : 'Al día'
                  }
                  tonoNota={comisionesPorLiquidar.especialistas > 0 ? 'aviso' : 'exito'}
                  valoresSparkline={seriesSparklineResumen.comisiones}
                />

                <MosaicoKpiFinanzas
                  titulo="Atenciones cobradas"
                  valorTexto={cargando ? '…' : kpis.cantidadCerrados.toLocaleString('es-CO')}
                  cargando={cargando}
                  delta={seriesSparklineResumen.deltaAtenciones}
                  nota={
                    duracionReal.atencionesMedidas > 0
                      ? textoDesvioDuracion
                      : contarConPlural(ventasTienda.cantidadPedidos, 'pedido tienda', 'pedidos tienda')
                  }
                  tonoNota="neutro"
                  valoresSparkline={seriesSparklineResumen.atenciones}
                />
              </div>
            </div>

            {/* 3. Gráficos sobre blanco (`1px border-borde`) */}
            {sinMovimientosEnPeriodo ? (
              <section className="rounded-tarjeta border border-borde bg-lienzo p-8 sm:p-10 text-center">
                <div className="w-11 h-11 rounded-control bg-neutro text-tinta mx-auto flex items-center justify-center mb-4">
                  <Sparkles size={20} aria-hidden />
                </div>
                <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                  Aún no hay servicios cerrados en este periodo
                </h2>
                <p className="m-0 mt-2 text-secundario text-tinta-2 max-w-md mx-auto">
                  Cuando confirmes un cobro desde «Por cobrar», aquí verás tus ingresos, costos de insumos, liquidación por especialista y ganancia neta.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/"
                    className={`min-h-[44px] h-11 inline-flex items-center px-5 rounded-control bg-tinta hover:bg-tinta text-white text-secundario font-semibold no-underline ${FOCO_VISIBLE}`}
                  >
                    Ir a {etiquetaWorkspace.label}
                  </Link>
                  {kpis.cantidadPorCobrar > 0 && (
                    <Link
                      href="/?tab=cierre"
                      className={`min-h-[44px] h-11 inline-flex items-center px-5 rounded-control bg-lienzo border border-borde-control hover:bg-bento text-tinta text-secundario font-semibold no-underline transition-colors tabular-nums ${FOCO_VISIBLE}`}
                    >
                      Cerrar {contarConPlural(kpis.cantidadPorCobrar, 'pendiente', 'pendientes')}
                    </Link>
                  )}
                </div>
              </section>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <GraficaEvolucionIngresos
                  className="lg:col-span-7"
                  evolucion={evolucionIngresos}
                  costosPorTramo={costosPorTramo}
                  cargando={cargando}
                />
                <ListaTopVentas className="lg:col-span-5" items={topVentas} />
                <GraficaBarrasEspecialistas
                  className="lg:col-span-12"
                  items={liquidacionEspecialistas}
                />
              </div>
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
            <div className="rounded-bento bg-bento border border-borde p-4 lg:p-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <ModuloCifra
                  titulo="Servicios cobrados"
                  valor={cargando ? '…' : formatearCopConMenosReal(kpis.ingresosCobrados)}
                  valorCompactoMovil={
                    !cargando &&
                    debeCompactarCifraMovil(formatearCopConMenosReal(kpis.ingresosCobrados))
                      ? formatearCopCompacto(kpis.ingresosCobrados)
                      : undefined
                  }
                  pie={contarConPlural(kpis.cantidadCerrados, 'atención', 'atenciones')}
                />
                <ModuloCifra
                  titulo="Ventas de tienda"
                  valor={cargando ? '…' : formatearCopConMenosReal(ventasTienda.totalCop)}
                  valorCompactoMovil={
                    !cargando &&
                    debeCompactarCifraMovil(formatearCopConMenosReal(ventasTienda.totalCop))
                      ? formatearCopCompacto(ventasTienda.totalCop)
                      : undefined
                  }
                  pie={`${contarConPlural(ventasTienda.cantidadPedidos, 'pedido', 'pedidos')} · solo ventas efectivas`}
                />
                <ModuloCifra
                  titulo="Margen promedio"
                  valor={
                    cargando
                      ? '…'
                      : kpis.tieneVentas
                        ? `${kpis.margenPromedioPct < 0 ? '\u2212' : ''}${Math.abs(kpis.margenPromedioPct)} %`
                        : '—'
                  }
                  pie="Solo servicios"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Tipo de movimiento"
                className="inline-flex flex-wrap gap-1 p-1 rounded-control bg-neutro"
              >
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
                      className={`min-h-[44px] h-11 px-3.5 rounded-control text-secundario leading-none cursor-pointer transition-colors ${FOCO_VISIBLE} ${
                        activo
                          ? 'bg-lienzo border border-borde-control text-tinta font-semibold'
                          : 'bg-transparent border border-transparent text-tinta-2 font-medium hover:text-tinta'
                      }`}
                    >
                      {filtro.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-leyenda text-tinta-2 tabular-nums">
                {contarConPlural(movimientosFiltrados.length, 'movimiento', 'movimientos')} · COP
              </span>
            </div>

            <div className="rounded-tarjeta border border-borde bg-lienzo overflow-hidden">
              {cargando ? (
                <div className="p-5 space-y-3" aria-busy="true">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="skeleton-shimmer h-12 rounded-control" />
                  ))}
                </div>
              ) : movimientosFiltrados.length === 0 ? (
                <p className="m-0 p-8 text-center text-secundario text-tinta-2">
                  Sin movimientos en este periodo.
                </p>
              ) : (
                <>
                  {/* Móvil: lista limpia de filas de 64px (`DESIGN.md` §5.5) */}
                  <div className="md:hidden divide-y divide-borde">
                    {movimientosVisibles.map((mov) => (
                      <div
                        key={`m-${mov.tipo}-${mov.id}`}
                        className="min-h-16 px-4 py-3 flex items-start justify-between gap-3 hover:bg-bento transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-sans text-cuerpo font-medium text-tinta truncate">
                            {mov.cliente}
                          </div>
                          <div className="font-sans text-secundario text-tinta-2 truncate">
                            {mov.responsable} · {mov.detalle}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-leyenda text-tinta-2 tabular-nums">
                            <span>{formatDateShort(mov.fechaIso)}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold ${
                                mov.tipo === 'servicio'
                                  ? 'bg-info-50 text-info'
                                  : 'bg-neutro text-tinta'
                              }`}
                            >
                              {mov.tipo === 'servicio' ? 'Servicio' : 'Tienda'}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular-nums space-y-0.5">
                          <div className="font-sans text-boton text-tinta whitespace-nowrap">
                            {formatearCopConMenosReal(mov.montoCop)}
                          </div>
                          {mov.margenPct !== null && (
                            <div
                              className={`text-leyenda font-semibold ${
                                mov.margenPct < 0 ? 'text-error' : 'text-tinta-2'
                              }`}
                            >
                              {mov.margenPct < 0 ? `\u2212${Math.abs(mov.margenPct)}` : mov.margenPct} %
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Escritorio: tabla limpia con cabeceras `13px/600` y filas `48px` (`DESIGN.md` §5.5) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full min-w-[760px] border-collapse text-left">
                      <thead>
                        <tr className="h-10 border-b border-borde text-etiqueta text-tinta-2">
                          <th scope="col" className="px-5 py-2 font-semibold">Fecha</th>
                          <th scope="col" className="px-3 py-2 font-semibold">Cliente</th>
                          <th scope="col" className="px-3 py-2 font-semibold">Especialista / Canal</th>
                          <th scope="col" className="px-3 py-2 font-semibold">Tipo</th>
                          <th scope="col" className="px-3 py-2 font-semibold text-right">Monto</th>
                          <th scope="col" className="px-3 py-2 font-semibold text-right">Costo insumos</th>
                          <th scope="col" className="px-5 py-2 font-semibold text-right">Margen</th>
                        </tr>
                      </thead>
                      <tbody>
                        {movimientosVisibles.map((mov) => (
                          <tr
                            key={`${mov.tipo}-${mov.id}`}
                            className="h-12 border-b border-borde hover:bg-bento transition-colors"
                          >
                            <td className="px-5 text-secundario text-tinta tabular-nums whitespace-nowrap">
                              {formatDateShort(mov.fechaIso)}
                            </td>
                            <td className="px-3 text-secundario text-tinta">
                              <span className="block max-w-[180px] truncate">{mov.cliente}</span>
                            </td>
                            <td className="px-3 py-2">
                              <span className="block text-secundario leading-tight text-tinta">
                                {mov.responsable}
                              </span>
                              <span className="block max-w-[240px] truncate text-leyenda leading-tight text-tinta-2">
                                {mov.detalle}
                              </span>
                            </td>
                            <td className="px-3">
                              <span
                                className={`px-2.5 py-1 rounded-full text-leyenda font-semibold ${
                                  mov.tipo === 'servicio'
                                    ? 'bg-info-50 text-info'
                                    : 'bg-neutro text-tinta'
                                }`}
                              >
                                {mov.tipo === 'servicio' ? 'Servicio' : 'Tienda'}
                              </span>
                            </td>
                            <td className="px-3 text-secundario font-semibold text-tinta tabular-nums whitespace-nowrap text-right">
                              {formatearCopConMenosReal(mov.montoCop)}
                            </td>
                            <td className="px-3 text-secundario text-tinta tabular-nums whitespace-nowrap text-right">
                              {mov.costoInsumosCop === null
                                ? '—'
                                : formatearCopConMenosReal(mov.costoInsumosCop)}
                            </td>
                            <td
                              className={`px-5 text-secundario font-semibold tabular-nums whitespace-nowrap text-right ${
                                mov.margenPct !== null && mov.margenPct < 0
                                  ? 'text-error'
                                  : 'text-tinta'
                              }`}
                            >
                              {mov.margenPct === null
                                ? '—'
                                : `${mov.margenPct < 0 ? '\u2212' : ''}${Math.abs(mov.margenPct)} %`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {!cargando && movimientosFiltrados.length > movimientosVisibles.length && (
                <button
                  type="button"
                  onClick={() => setLimiteMovimientos((limite) => limite + MOVIMIENTOS_POR_PAGINA)}
                  className={`w-full min-h-[44px] h-11 border-0 border-t border-borde bg-lienzo hover:bg-bento text-secundario font-semibold text-tinta cursor-pointer transition-colors ${FOCO_VISIBLE}`}
                >
                  Ver más ({movimientosFiltrados.length - movimientosVisibles.length})
                </button>
              )}
            </div>

            <p className="m-0 text-leyenda text-tinta-2 leading-relaxed tabular-nums">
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
                  <div key={i} className="skeleton-shimmer h-56 rounded-tarjeta" />
                ))}
              </div>
            ) : liquidacionEspecialistas.length === 0 ? (
              <section className="rounded-tarjeta border border-borde bg-lienzo p-8 text-center">
                <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                  Sin atenciones cobradas en este periodo
                </h2>
                <p className="m-0 mt-2 text-secundario text-tinta-2 max-w-md mx-auto">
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
                  const colorEquipo = obtenerColorEquipoPorIndice(indice);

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
                      className="rounded-tarjeta border border-borde bg-lienzo p-5 flex flex-col gap-4 min-w-0"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-9 h-9 rounded-full bg-lienzo text-tinta flex items-center justify-center text-etiqueta ring-2 ${colorEquipo.anilloClass} shrink-0`}
                          >
                            {inicialesNombre(item.nombre)}
                          </span>
                          <div className="min-w-0">
                            <h3 className="m-0 font-sans text-titulo-tarjeta text-tinta truncate">
                              {item.nombre}
                            </h3>
                            <span className="block text-leyenda text-tinta-2 tabular-nums truncate">
                              {esSinEspecialistaAsignado
                                ? 'Atención directa del estudio'
                                : item.telefono
                                  ? `Especialista · ${item.telefono}`
                                  : 'Especialista · Sin WhatsApp'}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 px-2.5 py-1 rounded-full text-leyenda font-semibold tabular-nums ${
                            item.margenPct < 0
                              ? 'bg-error-50 text-error'
                              : optimo
                                ? 'bg-exito-50 text-exito'
                                : 'bg-aviso-50 text-aviso'
                          }`}
                        >
                          Margen estudio: {item.margenPct}%
                        </span>
                      </div>

                      <dl className="m-0 grid grid-cols-3 gap-3">
                        <div className="min-w-0">
                          <dt className="text-leyenda text-tinta-2">Atenciones</dt>
                          <dd className="m-0 mt-1 font-sans text-cifra-kpi text-tinta tabular-nums">
                            {item.serviciosCerrados.toLocaleString('es-CO')}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-leyenda text-tinta-2">Ventas generadas</dt>
                          <dd className="m-0 mt-1 font-sans text-cifra-kpi text-tinta tabular-nums truncate">
                            {formatearCopConMenosReal(item.totalFacturado)}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-leyenda text-tinta-2">Comisión acumulada</dt>
                          <dd className="m-0 mt-1 font-sans text-cifra-kpi text-tinta tabular-nums truncate">
                            {formatearCopConMenosReal(item.comisionTotalPeriodo)}
                          </dd>
                        </div>
                      </dl>

                      {/* Saldo pendiente vs. ya pagado (A12 · sin doble conteo) */}
                      <div className="rounded-control bg-bento border border-borde px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="block text-etiqueta text-tinta">
                            {esSinEspecialistaAsignado ? 'Retención directa del estudio' : 'Pendiente por liquidar'}
                          </span>
                          <span className="block text-leyenda text-tinta-2 tabular-nums">
                            {esSinEspecialistaAsignado
                              ? 'Servicios cobrados sin especialista comisionable asignado'
                              : todoPagado
                                ? 'Liquidación al día en este corte'
                                : `${contarConPlural(item.serviciosPendientes, 'servicio', 'servicios')} por liquidar`}
                          </span>
                        </div>
                        <span className="font-sans text-cifra-kpi tabular-nums text-tinta shrink-0">
                          {formatearCopConMenosReal(esSinEspecialistaAsignado ? 0 : item.comisionPendientePagar)}
                        </span>
                      </div>

                      {item.serviciosPagados > 0 && (
                        <div className="flex items-center justify-between gap-3 text-secundario tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-exito">
                            <CheckCircle2 size={14} aria-hidden />
                            Ya liquidado ({item.serviciosPagados})
                          </span>
                          <span className="font-semibold text-exito">
                            {formatearCopConMenosReal(item.comisionYaPagada)}
                          </span>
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
                              className={`min-h-[44px] h-11 px-4 rounded-control bg-tinta hover:bg-tinta text-white text-secundario font-semibold inline-flex items-center justify-center gap-2 cursor-pointer border-0 disabled:bg-neutro disabled:text-tinta-2 disabled:cursor-wait ${FOCO_VISIBLE}`}
                            >
                              {liquidandoEste ? 'Registrando liquidación…' : 'Registrar liquidación'}
                            </button>
                          )}

                        {!esSinEspecialistaAsignado &&
                          (telNormalizado ? (
                            <button
                              type="button"
                              onClick={enviarColillaWA}
                              className={`min-h-[44px] h-11 px-4 rounded-control bg-lienzo border border-borde-control hover:bg-bento text-tinta text-secundario font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${FOCO_VISIBLE}`}
                            >
                              <MessageCircle size={15} aria-hidden />
                              <span>Enviar comprobante por WhatsApp</span>
                            </button>
                          ) : (
                            // Sin WhatsApp no hay acción principal: enlace neutro para registrarlo.
                            <Link
                              href="/configuracion/precios?pestana=comisiones"
                              title={`Registra el WhatsApp de ${item.nombre} en Equipo y comisiones`}
                              className="min-h-[44px] h-11 px-4 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta-2 hover:text-tinta text-secundario font-semibold inline-flex items-center justify-center gap-1.5 no-underline transition-colors"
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
                            className={`ml-auto w-11 h-11 rounded-control bg-lienzo border border-borde-control hover:bg-bento text-tinta-2 hover:text-tinta inline-flex items-center justify-center cursor-pointer transition-colors ${FOCO_VISIBLE}`}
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
            <section className="rounded-tarjeta border border-borde bg-lienzo">
              <button
                type="button"
                onClick={() => setLiquidacionesAbiertas((abierto) => !abierto)}
                aria-expanded={liquidacionesAbiertas}
                aria-controls="finanzas-liquidaciones-anteriores"
                className={`w-full min-h-[56px] flex items-center justify-between gap-3 p-5 bg-transparent border-0 text-left cursor-pointer rounded-tarjeta ${FOCO_VISIBLE}`}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-titulo-tarjeta text-tinta">
                    Liquidaciones anteriores
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className={`transition-transform ${liquidacionesAbiertas ? 'rotate-180' : ''}`}
                    />
                  </span>
                  <span className="block mt-0.5 text-leyenda text-tinta-2 tabular-nums">
                    Total liquidado: {formatearPrecioCop(liquidacionesPeriodo.totalCop)} · Saldo pendiente:{' '}
                    {formatearPrecioCop(comisionesPorLiquidar.totalCop)}
                  </span>
                </span>
                <span className="shrink-0 px-2.5 py-1 rounded-full bg-neutro text-leyenda font-semibold text-tinta-2 tabular-nums">
                  {contarConPlural(liquidacionesPeriodo.registros.length, 'registro', 'registros')}
                </span>
              </button>

              {liquidacionesAbiertas && (
                <div id="finanzas-liquidaciones-anteriores" className="px-5 pb-4">
                  {liquidacionesPeriodo.registros.length === 0 ? (
                    <p className="m-0 py-3 border-t border-borde text-secundario text-tinta-2">
                      Sin liquidaciones registradas en {etiquetaPeriodoActual.toLowerCase()}.
                    </p>
                  ) : (
                    <ul className="m-0 p-0 list-none divide-y divide-borde border-t border-borde">
                      {liquidacionesPeriodo.registros.slice(0, LIQUIDACIONES_VISIBLES).map((registro) => (
                        <li
                          key={registro.id}
                          className="min-h-16 md:min-h-12 py-2.5 flex flex-wrap sm:grid sm:grid-cols-[110px_1fr_auto_auto] items-center justify-between gap-3"
                        >
                          <span className="text-leyenda text-tinta-2 tabular-nums">
                            {formatearFechaCorta(registro.fechaIso)}
                          </span>
                          <span className="min-w-0 truncate text-secundario font-semibold text-tinta">
                            {registro.especialista}
                          </span>
                          <span className="font-sans text-boton tabular-nums text-tinta">
                            {formatearCopConMenosReal(registro.totalComisionCop)}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-exito-50 text-exito text-leyenda font-semibold">
                            {registro.estado === 'pagada' ? 'Liquidado' : 'Registrado'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {liquidacionesPeriodo.registros.length > LIQUIDACIONES_VISIBLES && (
                    <p className="m-0 pt-2 text-leyenda text-tinta-2 tabular-nums">
                      Y{' '}
                      {contarConPlural(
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
            <section className="rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-control bg-info-50 text-info flex items-center justify-center shrink-0">
                    <IconoInsumos size={18} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                      Costos de insumos verificados
                    </h2>
                    <p className="m-0 mt-0.5 text-secundario text-tinta tabular-nums">
                      {insumosVerificados.total > 0
                        ? `${insumosVerificados.porcentaje} % · ${insumosVerificados.verificados} de ${insumosVerificados.total} activos verificados`
                        : 'Aún no hay insumos con costo en el catálogo'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/configuracion/precios?pestana=quimica"
                  className={`min-h-[44px] h-11 px-4 rounded-control bg-lienzo border border-borde-control hover:bg-bento text-secundario font-semibold text-tinta inline-flex items-center no-underline transition-colors shrink-0 ${FOCO_VISIBLE}`}
                >
                  Historial de compras
                </Link>
              </div>
              {/* Medidor lineal (`DESIGN.md` §2.4): relleno `bg-serie-1` sobre `bg-info-50` */}
              <div
                role="progressbar"
                aria-label="Costos de insumos verificados"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={insumosVerificados.porcentaje}
                className="h-2.5 rounded-full bg-info-50 overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-serie-1 transition-[width] duration-200"
                  style={{ width: `${insumosVerificados.porcentaje}%` }}
                />
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {duracionReal.atencionesMedidas > 0 ? (
                <TarjetaDuracionReal resumen={duracionReal} />
              ) : (
                <section className="rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6">
                  <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                    Duración estimada vs. real
                  </h2>
                  <p className="m-0 mt-2 text-secundario text-tinta-2 leading-relaxed">
                    Aparece cuando las atenciones cobradas registran su tiempo real en «Detallar insumos / tiempo».
                  </p>
                </section>
              )}

              <section className="rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 flex flex-col gap-4 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                      Consumo real medido vs. estimado
                    </h2>
                    <p className="m-0 mt-1 text-leyenda text-tinta-2">
                      Gramos por servicio · insumos por atención en COP
                    </p>
                  </div>
                  {(hairClinical.packActivo || tieneServiciosSinBascula) && serviciosConGramos.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-leyenda font-semibold tabular-nums ${
                          kpis.desvioGramos > 0 ? 'bg-aviso-50 text-aviso' : 'bg-exito-50 text-exito'
                        }`}
                      >
                        {kpis.desvioGramos === 0
                          ? 'Consumo 100% calibrado'
                          : kpis.desvioGramos > 0
                            ? `Desvío +${kpis.desvioGramos}g en silla`
                            : `Ahorro \u2212${Math.abs(kpis.desvioGramos)}g en silla`}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-leyenda font-semibold tabular-nums ${
                          kpis.ajusteNetoEnSilla < 0 ? 'bg-aviso-50 text-aviso' : 'bg-neutro text-tinta'
                        }`}
                      >
                        Caja vs. cotizado: {kpis.ajusteNetoEnSilla > 0 ? '+' : ''}
                        {formatearCopConMenosReal(kpis.ajusteNetoEnSilla)}
                      </span>
                    </div>
                  )}
                </div>

                {(hairClinical.packActivo || tieneServiciosSinBascula) && serviciosConGramos.length > 0 ? (
                  <>
                    {/* Lista móvil de 64px */}
                    <div className="md:hidden divide-y divide-borde border-t border-borde">
                      {serviciosConGramos.map((srv) => {
                        const diffG = srv.gramosReales - srv.gramosTeoricos;
                        return (
                          <div
                            key={`m-cal-${srv.servicioNombre}`}
                            className="min-h-16 py-3 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <span className="block text-cuerpo font-medium text-tinta truncate">
                                {srv.servicioNombre}
                              </span>
                              <span className="block text-secundario text-tinta-2">
                                <span className="font-mono text-codigo">{srv.gramosTeoricos} g</span>
                                {' → '}
                                <span className="font-mono text-codigo text-tinta">{srv.gramosReales} g</span>
                              </span>
                            </div>
                            <div className="text-right shrink-0 space-y-0.5 tabular-nums">
                              <span className="block text-boton text-tinta">
                                {formatearCopConMenosReal(
                                  srv.serviciosCerrados > 0
                                    ? srv.quimicaUtilizada / srv.serviciosCerrados
                                    : 0
                                )}
                              </span>
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-leyenda font-semibold ${
                                  diffG > 0
                                    ? 'bg-aviso-50 text-aviso'
                                    : diffG < 0
                                      ? 'bg-exito-50 text-exito'
                                      : 'bg-neutro text-tinta-2'
                                }`}
                              >
                                {diffG > 0 ? `+${diffG} g` : diffG < 0 ? `\u2212${Math.abs(diffG)} g` : '0 g'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Tabla escritorio */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full min-w-[440px] border-collapse text-left">
                        <thead>
                          <tr className="h-10 border-b border-borde text-etiqueta text-tinta-2">
                            <th scope="col" className="py-2 pr-3 font-semibold">Servicio</th>
                            <th scope="col" className="py-2 px-2 font-semibold text-right">Estimado</th>
                            <th scope="col" className="py-2 px-2 font-semibold text-right">Real</th>
                            <th scope="col" className="py-2 px-2 font-semibold text-right">Variación</th>
                            <th scope="col" className="py-2 pl-2 font-semibold text-right">Insumos / atención</th>
                          </tr>
                        </thead>
                        <tbody>
                          {serviciosConGramos.map((srv) => {
                            const diffG = srv.gramosReales - srv.gramosTeoricos;
                            const variacionPct =
                              srv.gramosTeoricos > 0
                                ? Math.round((diffG / srv.gramosTeoricos) * 1000) / 10
                                : null;
                            return (
                              <tr
                                key={`cal-${srv.servicioNombre}`}
                                className="h-12 border-b border-borde hover:bg-bento"
                              >
                                <td className="py-2 pr-3">
                                  <span className="block text-secundario font-semibold leading-tight text-tinta">
                                    {srv.servicioNombre}
                                  </span>
                                  <span className="block text-leyenda text-tinta-2 tabular-nums">
                                    {contarConPlural(srv.serviciosCerrados, 'aplicación', 'aplicaciones')}
                                  </span>
                                </td>
                                <td className="px-2 font-mono text-codigo text-tinta-2 text-right">
                                  {srv.gramosTeoricos} g
                                </td>
                                <td className="px-2 font-mono text-codigo font-semibold text-tinta text-right">
                                  {srv.gramosReales} g
                                </td>
                                <td className="px-2 text-right">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-leyenda font-semibold tabular-nums ${
                                      diffG > 0
                                        ? 'bg-aviso-50 text-aviso'
                                        : diffG < 0
                                          ? 'bg-exito-50 text-exito'
                                          : 'bg-neutro text-tinta-2'
                                    }`}
                                  >
                                    {variacionPct === null
                                      ? diffG > 0
                                        ? `+${diffG} g`
                                        : diffG < 0
                                          ? `\u2212${Math.abs(diffG)} g`
                                          : '0 g'
                                      : `${
                                          variacionPct > 0 ? '+' : variacionPct < 0 ? '\u2212' : ''
                                        }${Math.abs(variacionPct).toLocaleString('es-CO')} %`}
                                  </span>
                                </td>
                                <td className="pl-2 text-secundario font-semibold text-tinta tabular-nums whitespace-nowrap text-right">
                                  {formatearCopConMenosReal(
                                    srv.serviciosCerrados > 0
                                      ? srv.quimicaUtilizada / srv.serviciosCerrados
                                      : 0
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="m-0 text-secundario text-tinta-2 leading-relaxed">
                    Aún no hay consumo medido en este periodo. Aparece cuando las atenciones cobradas
                    registran gramos de mezcla al cerrar el servicio.
                  </p>
                )}
              </section>
            </div>

            {/* Rentabilidad por servicio (un solo azul `bg-serie-1` de mayor a menor · DESIGN.md §2.4) */}
            {rankingServicios.length > 0 && (
              <section className="rounded-tarjeta border border-borde bg-lienzo p-5 sm:p-6 flex flex-col gap-4">
                <div className="space-y-1">
                  <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                    Rentabilidad por servicio
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-leyenda text-tinta-2">
                    <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-serie-1 shrink-0" />
                    Utilidad neta acumulada · COP
                  </span>
                </div>

                <ol className="m-0 p-0 list-none flex flex-col gap-4">
                  {rankingServicios.map((srv, idx) => {
                    const anchoBarra =
                      srv.utilidadNetaTotal <= 0
                        ? 4
                        : Math.max(
                            6,
                            Math.min(100, Math.round((srv.utilidadNetaTotal / maxUtilidadServicio) * 100))
                          );
                    const optimo = srv.margenPct >= 30;
                    return (
                      <li key={srv.servicioNombre} className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-full bg-neutro text-tinta text-leyenda font-bold tabular-nums flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <h3 className="m-0 font-sans text-secundario font-semibold leading-tight text-tinta truncate">
                                {srv.servicioNombre}
                              </h3>
                              <p className="m-0 text-leyenda text-tinta-2 tabular-nums">
                                {contarConPlural(srv.serviciosCerrados, 'cierre', 'cierres')} · Utilidad promedio{' '}
                                <strong className="text-tinta">
                                  {formatearCopConMenosReal(srv.utilidadPromedioPorServicio)}
                                </strong>{' '}
                                / servicio
                              </p>
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div
                              className={`font-sans text-boton ${
                                srv.utilidadNetaTotal < 0
                                  ? 'text-error'
                                  : optimo
                                    ? 'text-exito'
                                    : 'text-tinta'
                              }`}
                            >
                              {formatearCopConMenosReal(srv.utilidadNetaTotal)} netos
                            </div>
                            <span className="text-leyenda text-tinta-2">
                              {srv.margenPct < 0 ? `\u2212${Math.abs(srv.margenPct)}` : srv.margenPct}% margen · Facturado{' '}
                              {formatearCopConMenosReal(srv.totalFacturado)}
                            </span>
                          </div>
                        </div>
                        <div className="h-3 rounded-r-[4px] bg-neutro overflow-hidden">
                          <div
                            className="h-full rounded-r-[4px] rounded-l-none bg-serie-1"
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

/** Mosaico KPI blanco dentro del contenedor Bento (`DESIGN.md` §3.3 y §5.7). */
function MosaicoKpiFinanzas({
  titulo,
  valorCop,
  valorTexto,
  cargando = false,
  delta,
  nota,
  tonoNota = 'neutro',
  valoresSparkline,
}: {
  titulo: string;
  valorCop?: number;
  valorTexto?: string;
  cargando?: boolean;
  delta: DeltaFormateadoFinanzas | null;
  nota: string;
  tonoNota?: 'exito' | 'aviso' | 'error' | 'neutro';
  valoresSparkline: readonly number[];
}) {
  const textoCompleto =
    valorTexto ?? (cargando ? '…' : formatearCopConMenosReal(valorCop ?? 0));
  const compactarMovil =
    !cargando && valorCop !== undefined && debeCompactarCifraMovil(textoCompleto);
  const spark = construirGeometriaSparkline(valoresSparkline, 88, 24);

  const claseNota =
    tonoNota === 'exito'
      ? 'text-exito font-semibold'
      : tonoNota === 'aviso'
        ? 'text-aviso font-semibold'
        : tonoNota === 'error'
          ? 'text-error font-semibold'
          : 'text-tinta-2';

  return (
    <article className="rounded-tarjeta border border-borde bg-lienzo p-4 flex flex-col justify-between gap-2.5 min-w-0">
      <h2 className="m-0 font-sans text-etiqueta text-tinta-2 truncate">{titulo}</h2>

      <div className="flex items-baseline justify-between gap-2 min-w-0">
        {compactarMovil && valorCop !== undefined ? (
          <>
            <span
              title={textoCompleto}
              className="sm:hidden font-sans text-cifra-kpi text-tinta tabular-nums truncate"
            >
              {formatearCopCompacto(valorCop)}
            </span>
            <span className="hidden sm:inline font-sans text-cifra-kpi sm:text-cifra-kpi-escritorio text-tinta tabular-nums truncate">
              {textoCompleto}
            </span>
          </>
        ) : (
          <span className="font-sans text-cifra-kpi sm:text-cifra-kpi-escritorio text-tinta tabular-nums truncate">
            {textoCompleto}
          </span>
        )}
      </div>

      <div className="flex items-end justify-between gap-2 pt-0.5">
        <div className="min-w-0 flex flex-col gap-0.5">
          {delta && (
            <span className={`font-sans text-leyenda font-semibold tabular-nums ${delta.claseColor}`}>
              {delta.texto}
            </span>
          )}
          <span className={`font-sans text-leyenda tabular-nums truncate ${claseNota}`}>
            {nota}
          </span>
        </div>

        <svg
          aria-hidden="true"
          viewBox="0 0 88 24"
          className="w-[72px] sm:w-[88px] h-6 shrink-0 overflow-visible"
        >
          <polyline
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={spark.puntosPolyline}
            className="stroke-borde-control"
          />
          <circle
            cx={spark.ultimoX}
            cy={spark.ultimoY}
            r="3"
            className="fill-serie-1"
          />
        </svg>
      </div>
    </article>
  );
}

/** Mosaico blanco dentro del Bento de Servicios y tienda (`DESIGN.md` §5.7). */
function ModuloCifra({
  titulo,
  valor,
  valorCompactoMovil,
  pie,
}: {
  titulo: string;
  valor: string;
  valorCompactoMovil?: string;
  pie: string;
}) {
  return (
    <article className="rounded-tarjeta border border-borde bg-lienzo p-4 sm:p-5 flex flex-col gap-1 min-w-0">
      <h2 className="m-0 font-sans text-etiqueta text-tinta-2">{titulo}</h2>
      {valorCompactoMovil ? (
        <>
          <span
            title={valor}
            className="sm:hidden font-sans text-cifra-kpi text-tinta tabular-nums truncate"
          >
            {valorCompactoMovil}
          </span>
          <span className="hidden sm:inline font-sans text-cifra-kpi-escritorio text-tinta tabular-nums truncate">
            {valor}
          </span>
        </>
      ) : (
        <span className="font-sans text-cifra-kpi sm:text-cifra-kpi-escritorio text-tinta tabular-nums truncate">
          {valor}
        </span>
      )}
      <span className="text-leyenda text-tinta-2 tabular-nums">{pie}</span>
    </article>
  );
}
