'use client';

import React, { Suspense, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  MessageCircle,
  CalendarCheck,
  Check,
  ChevronDown,
  CircleCheck,
  FlaskConical,
  Search,
  ShieldCheck,
  Store,
  TriangleAlert,
  X,
} from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_AVISO,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
  CLASE_BOTON_FANTASMA,
  CLASE_CAMPO,
  CLASE_DESHABILITADO,
  CLASE_TITULO_SECCION,
  claseSegmento,
} from '@/components/aire/clases';
import type { Clienta, Consulta } from '@/lib/types';
import { getAllClientas, getConsultasByClienta, createClienta } from '@/lib/db';
import { getProfile } from '@/lib/profile';
import { getSuscripcionEfectiva } from '@/lib/subscription/estado';
import { diagnosticoDesdeConsulta, PORCENTAJE_CANAS_POR_TRAMO } from '@/lib/color/integracion';
import SelectorTramoCanas from '@/components/color/SelectorTramoCanas';
import ListaPorCobrar from '@/components/cotizador/ListaPorCobrar';
import PanelTicketAtencion, {
  type PestanaTicketAtencion,
} from '@/components/cotizador/PanelTicketAtencion';
import DetalleInsumosAtencion, {
  ID_DETALLE_MEDICION_ATENCION,
  nuevaLineaConsumo,
} from '@/components/cotizador/DetalleInsumosAtencion';
import BarraGuiaMedicion from '@/components/datos/BarraGuiaMedicion';
import VelvetTopHeader from '@/components/v2/VelvetTopHeader';
import FilterBar, { type OpcionFiltro } from '@/components/v2/FilterBar';
import { showToast } from '@/lib/toast';
import { type VerticalSalon } from '@/lib/flags';
import { useVerticalPacks } from '@/lib/flags/useVerticalPacks';
import {
  normalizarTextoBusqueda,
  obtenerPackPopularPorVertical,
} from '@/lib/catalogos/catalogoMaestroColombia';
import { mapearCategoriaCatalogoADb } from '@/components/catalogos/SelectorCatalogoColombia';
import {
  obtenerOrganizacionActivaPanel,
  vincularAtencionDeCitaVitrina,
  vincularPedidoVitrina,
  type OrganizacionPanelResumen,
} from '@/lib/vitrina';
import { leerPrefillPedidoVitrina, type PrefillPedidoVitrina } from '@/lib/vitrina/puente';
import {
  calcularConsumoMedido,
  construirCostoDetalleMedido,
  construirSolicitudMedicion,
  insumosMediblesDesdeProductos,
  normalizarDuracionReal,
  type InsumoMedible,
  type LineaConsumoBorrador,
} from '@/lib/medicion/consumo';
import { listarInsumosOperativosSilla, registrarMedicionAtencion } from '@/lib/medicion/cliente';
import { tieneMarcaBlancaPlan } from '@/lib/subscription/plans';
import { numeroWhatsApp } from '@/lib/whatsapp';
import {
  CATALOGO_VARIABLES,
  FACTORES_CONSUMO_DEFECTO,
  derivarVariablesDesdeConsulta,
  evaluarAvisosEstandar,
  evaluarBloqueoServicioCotizador,
  esServicioQuimico,
  esUuidValido,
  vincularCotizacionACitaLocal,
  calcularPrecioCotizacion,
  calcularCostoProducto,
  calcularPrecioUnitarioProducto,
  calcularComisionYMargen,
  seleccionarReglaComision,
  formatearPrecioCop,
  armarEnlaceWhatsAppCotizacion,
  sembrarServiciosDesdeOnboarding,
  sembrarBaseFinancieraSalon,
  listarServiciosSalon,
  listarPlantillasVigentes,
  publicarPlantillaPrecio,
  obtenerPlantillaVigente,
  listarEstilistas,
  listarProductosSalon,
  listarComisionesVigentes,
  listarCotizacionesPorCobrar,
  listarCotizacionesOperativasSilla,
  crearCotizacion,
  crearCotizacionOperativaSilla,
  enviarCotizacion,
  NOMBRE_ESPECIALISTA_SEMILLA,
  type ClaveVariable,
  type ValorLargo,
  type ValorDensidad,
  type ValorEstadoFibra,
  type ValorCanas,
  type VariablesCotizacion,
  type VariablesActivasServicio,
  type ServicioSalon,
  type PlantillaPrecio,
  type EstilistaSalon,
  type ProductoSalon,
  type ComisionSalon,
  type ConsumoPlantillaInput,
  type ProductoSalonCostoInput,
  type ReglaComision,
  type AjusteValorVariable,
} from '@/lib/cotizador';
import {
  AJUSTES_VELVET_STUDIO_DEFECTO,
  SERVICIOS_BASE_SEMILLA,
  esModoSinBasculaServicio,
  normalizarAjustesVelvetStudio,
  obtenerSemillaServicio,
} from '@/lib/semilla-financiera';
import { calcularTicketFinancieroVivo } from '@/lib/costo';
import {
  PORCENTAJE_COMISION_SALUDABLE_DEFECTO,
  REGLA_COMISION_SALUDABLE_DEFECTO,
} from '@/lib/comision';
import { contarConPlural, sumarDiasISO, todayISO } from '@/lib/utils';
import {
  aplicaFichaCapilar,
  categoriasServicioPresentes,
  claveCategoriaServicio,
  especialidadDeServicio,
  etiquetaCategoriaServicio,
  nombreCategoriaServicio,
  permiteDosificacionQuimica,
  tieneEspecialidad,
} from '@/lib/especialidades';

const STORAGE_ULTIMA_ESTILISTA = 'velli_ultima_estilista_id';

/** Servicios de respaldo sin conexión: el pack de cada especialidad activa (#24). */
function construirServiciosRespaldoLocal(verticales: readonly VerticalSalon[]): ServicioSalon[] {
  return verticales.flatMap((vertical) => construirRespaldoEspecialidad(vertical));
}

function construirRespaldoEspecialidad(vertical: VerticalSalon): ServicioSalon[] {
  if (vertical === 'hair_studio') {
    return SERVICIOS_BASE_SEMILLA.map((semilla, idx) => ({
      id: `local-${semilla.slug}`,
      userId: 'local',
      nombre: semilla.nombre,
      categoria:
        semilla.slug === 'balayage'
          ? 'decoloracion'
          : semilla.slug === 'tinte-global'
            ? 'color'
            : semilla.slug === 'alisado-organico'
              ? 'alisado'
              : 'tratamiento',
      especialidad: vertical,
      usaFormulaColor: semilla.requiereQuimico,
      duracionMinutos:
        semilla.slug === 'balayage'
          ? 240
          : semilla.slug === 'alisado-organico'
            ? 210
            : semilla.slug === 'tinte-global'
              ? 120
              : 75,
      activo: true,
      orden: idx,
      perfilExtendido: {
        slugSemilla: semilla.slug,
        costTrackingMode: 'sin_bascula_mezcla',
      },
      createdAt: '',
      updatedAt: '',
    }));
  }

  return obtenerPackPopularPorVertical(vertical)
    .filter((p) => p.veli_guardrail_action !== 'restrict_require_reps_health_license')
    .map((proc, idx) => ({
      id: `local-${proc.id}`,
      userId: 'local',
      nombre: proc.nombre,
      categoria: mapearCategoriaCatalogoADb(proc),
      especialidad: vertical,
      usaFormulaColor: proc.cost_tracking_mode === 'sin_bascula_mezcla',
      duracionMinutos: proc.duracion_min,
      activo: true,
      orden: idx,
      perfilExtendido: {
        marketProcedureId: proc.id,
        costTrackingMode: proc.cost_tracking_mode,
        unidadBase: proc.unidad_base,
        precioReferenciaCop: proc.precio_sugerido_cop,
      },
      createdAt: '',
      updatedAt: '',
    }));
}

const ETIQUETA_ESTADO_COMPACTA: Record<ValorEstadoFibra, string> = {
  sana: 'Baja',
  procesada: 'Media',
  sensibilizada: 'Alta',
};

const ETIQUETA_LARGO_TICKET: Record<ValorLargo, string> = {
  corto: 'Corto',
  medio: 'Medio',
  largo: 'Largo',
  extra_largo: 'Extra largo',
};

const ETIQUETA_DENSIDAD_TICKET: Record<ValorDensidad, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
};

function precioBaseSugeridoPorServicio(srv?: ServicioSalon | null): number {
  const refExt = srv?.perfilExtendido?.['precioReferenciaCop'];
  if (typeof refExt === 'number' && refExt > 0) return refExt;
  return obtenerSemillaServicio(srv).tarifaBaseCop;
}

function gramosBaseSugeridosPorServicio(srv?: ServicioSalon | null): number {
  return obtenerSemillaServicio(srv).gramosBase;
}

function formatearMontoCortoCop(monto: number): string {
  if (monto <= 0) return 'Base';
  if (monto >= 1_000) {
    const miles = Math.round(monto / 1_000);
    return `+$${miles}k`;
  }
  return `+$${Math.round(monto)}`;
}

function calcularMontoImpactoVariable(
  precioBase: number,
  ajuste?: AjusteValorVariable
): number {
  if (!ajuste) return 0;
  const suma = typeof ajuste.suma === 'number' ? ajuste.suma : 0;
  const pct = typeof ajuste.porcentaje === 'number' ? ajuste.porcentaje : 0;
  return Math.round(suma + (precioBase * pct) / 100);
}

function VelliWorkspaceInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabUrl = searchParams.get('tab');
  const appointmentIdUrl = searchParams.get('appointmentId');
  const clientaIdUrl = searchParams.get('clientaId');
  const estilistaIdUrl = searchParams.get('estilistaId') || searchParams.get('specialistId');
  const servicioIdUrl = searchParams.get('servicioId') || searchParams.get('serviceId');
  const customerNameUrl = searchParams.get('customerName');
  const customerPhoneUrl = searchParams.get('customerPhone');

  const [appointmentIdVinculada, setAppointmentIdVinculada] = useState<string | null>(() =>
    esUuidValido(appointmentIdUrl) ? appointmentIdUrl.trim() : null
  );

  useEffect(() => {
    if (esUuidValido(appointmentIdUrl)) {
      setAppointmentIdVinculada(appointmentIdUrl.trim());
    }
  }, [appointmentIdUrl]);

  // Solicitud de la vitrina abierta en atención (#16): la cotización que se
  // cree queda vinculada al pedido para no cobrar el servicio dos veces.
  const pedidoVitrinaUrl = useMemo(
    () => leerPrefillPedidoVitrina(searchParams.toString()),
    [searchParams]
  );
  const [pedidoVitrina, setPedidoVitrina] = useState<PrefillPedidoVitrina | null>(
    pedidoVitrinaUrl
  );

  useEffect(() => {
    if (pedidoVitrinaUrl) setPedidoVitrina(pedidoVitrinaUrl);
  }, [pedidoVitrinaUrl]);

  const tab: 'cotizar' | 'cierre' = tabUrl === 'cierre' ? 'cierre' : 'cotizar';

  const setTab = useCallback(
    (next: 'cotizar' | 'cierre') => {
      router.replace(next === 'cierre' ? '/?tab=cierre' : '/', { scroll: false });
    },
    [router]
  );

  const [cargando, setCargando] = useState(true);
  // Primera sincronización del estudio: hasta entonces solo se pinta un
  // esqueleto neutro, sin servicios ni ticket de ninguna especialidad (#01).
  const [datosListos, setDatosListos] = useState(false);
  const [guardandoModo, setGuardandoModo] = useState<'whatsapp' | 'cierre' | null>(null);
  const [refreshCierre, setRefreshCierre] = useState(0);
  const [porCobrarCount, setPorCobrarCount] = useState(0);

  const [nombreSalon, setNombreSalon] = useState('Mi estudio');
  const [ciudadSalon, setCiudadSalon] = useState('Colombia');
  // `undefined` hasta leer la organización: así la especialidad sale de la
  // caché de sesión o queda pendiente, nunca de un `hair_studio` por defecto.
  const [orgActiva, setOrgActiva] = useState<OrganizacionPanelResumen | null | undefined>(
    undefined
  );
  const [conMarcaVelli, setConMarcaVelli] = useState(true);

  const { verticalEfectiva, verticalesActivas, hairClinical, etiquetaWorkspace, cargandoVertical } =
    useVerticalPacks(orgActiva);

  const [servicios, setServicios] = useState<ServicioSalon[]>([]);
  const [plantillasPorServicio, setPlantillasPorServicio] = useState<
    Record<string, PlantillaPrecio>
  >({});
  const [estilistas, setEstilistas] = useState<EstilistaSalon[]>([]);
  const [productos, setProductos] = useState<ProductoSalon[]>([]);
  const [reglasComision, setReglasComision] = useState<ComisionSalon[]>([]);
  const [todasClientas, setTodasClientas] = useState<Clienta[]>([]);

  const [clientaSeleccionada, setClientaSeleccionada] = useState<Clienta | null>(null);
  const [modoClientaRapida, setModoClientaRapida] = useState(true);
  const [selectorClienteAbierto, setSelectorClienteAbierto] = useState(false);
  const selectorClienteRef = useRef<HTMLDivElement>(null);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [consultaVigente, setConsultaVigente] = useState<Consulta | null>(null);
  const [nombreClientaTexto, setNombreClientaTexto] = useState('');
  const [telefonoClientaTexto, setTelefonoClientaTexto] = useState('');
  const [estilistaId, setEstilistaId] = useState('');

  const [pestanaTicket, setPestanaTicket] = useState<PestanaTicketAtencion>('resumen');

  const [servicioId, setServicioId] = useState<string>('');
  const [busquedaServicio, setBusquedaServicio] = useState('');
  const [categoriaServicioFiltro, setCategoriaServicioFiltro] = useState<string>('todas');
  const [precioBaseRapido, setPrecioBaseRapido] = useState<string>('45000');

  const [manuales, setManuales] = useState<{
    largo?: ValorLargo;
    densidad?: ValorDensidad;
    estado?: ValorEstadoFibra;
    canas?: ValorCanas;
  }>({});
  const [desempateCanas, setDesempateCanas] = useState<'50_75' | '75_100' | undefined>(undefined);

  const [sospechaHennaSilla, setSospechaHennaSilla] = useState(false);
  const [elasticidadBajaSilla, setElasticidadBajaSilla] = useState(false);
  const [cueroIrritadoSilla, setCueroIrritadoSilla] = useState(false);
  const [pruebaMechonSuperada, setPruebaMechonSuperada] = useState(false);
  const [deltaGramosSilla, setDeltaGramosSilla] = useState<number>(0);

  // Detalle real de la atención (#26): opcional; sin abrirlo, el ticket
  // descuenta el estimado del servicio en 1 clic, como siempre.
  const [detalleMedicionAbierto, setDetalleMedicionAbierto] = useState(false);
  const [lineasConsumo, setLineasConsumo] = useState<LineaConsumoBorrador[]>([]);
  const [duracionRealTexto, setDuracionRealTexto] = useState('');
  const [insumosSilla, setInsumosSilla] = useState<InsumoMedible[] | null>(null);
  const [cargandoInsumosSilla, setCargandoInsumosSilla] = useState(false);

  const [mostrarAjusteComercial, setMostrarAjusteComercial] = useState(false);
  const [ajustePorcentaje, setAjustePorcentaje] = useState<number>(0);
  const [modoPrecioManual, setModoPrecioManual] = useState(false);
  const [precioManualTexto, setPrecioManualTexto] = useState('');
  const [motivoManual, setMotivoManual] = useState('');

  // Servicio elegido y su especialidad (#24). En un salón con peluquería, las
  // variables capilares, la ficha química y los guardarraíles aplican solo a
  // sus servicios de peluquería; si el pack capilar se encendió por flag en un
  // estudio sin peluquería, rige para todos sus servicios (piloto).
  const servicioElegido = useMemo(
    () => servicios.find((s) => s.id === servicioId) ?? servicios[0] ?? null,
    [servicios, servicioId]
  );
  const especialidadServicioActual = useMemo(
    () => especialidadDeServicio(servicioElegido, { vertical: verticalEfectiva }),
    [servicioElegido, verticalEfectiva]
  );
  const contextoEspecialidades = useMemo(
    () => ({ vertical: verticalEfectiva, verticalesActivas }),
    [verticalEfectiva, verticalesActivas]
  );
  const capilarActivo = aplicaFichaCapilar({
    packCapilarActivo: hairClinical.packActivo,
    especialidadServicio: especialidadServicioActual,
    contexto: contextoEspecialidades,
  });
  // En un salón híbrido, la dosificación química desaparece al elegir un
  // servicio de otra especialidad (uñas, barbería, spa o cejas).
  const dosificacionPermitida = permiteDosificacionQuimica({
    especialidadServicio: especialidadServicioActual,
    contexto: contextoEspecialidades,
  });

  // Inicializar variables capilares en `null`/vacío cuando `!hairClinical.packActivo`
  useEffect(() => {
    if (!hairClinical.packActivo) {
      setManuales({});
      setDesempateCanas(undefined);
      setSospechaHennaSilla(false);
      setElasticidadBajaSilla(false);
      setCueroIrritadoSilla(false);
      setDeltaGramosSilla(0);
    } else {
      setManuales((prev) =>
        Object.keys(prev).length > 0
          ? prev
          : {
              largo: 'medio',
              densidad: 'media',
              estado: 'sana',
              canas: '0_25',
            }
      );
    }
  }, [hairClinical.packActivo]);

  const cargarDatosSalon = useCallback(async () => {
    setCargando(true);
    let redirigiendo = false;
    try {
      const org = await obtenerOrganizacionActivaPanel().catch(() => null);
      setOrgActiva(org);
      const verticalCarga: VerticalSalon = org?.vertical ?? 'hair_studio';
      const verticalesCarga: VerticalSalon[] = org?.verticalesActivas ?? [verticalCarga];
      const contextoCarga = { vertical: verticalCarga, verticalesActivas: verticalesCarga };
      const esSpecialistCarga = org?.role === 'specialist';

      const [
        prof,
        sub,
        svcsIniciales,
        plantillas,
        ests,
        prods,
        coms,
        listaClientas,
        pendientesCobro,
      ] = await Promise.all([
        getProfile().catch(() => null),
        getSuscripcionEfectiva().catch(() => null),
        listarServiciosSalon({ soloActivos: true }).catch(() => [] as ServicioSalon[]),
        listarPlantillasVigentes().catch(() => [] as PlantillaPrecio[]),
        listarEstilistas({ soloActivas: true }).catch(() => [] as EstilistaSalon[]),
        esSpecialistCarga
          ? Promise.resolve([] as ProductoSalon[])
          : listarProductosSalon({ soloActivos: true }).catch(() => [] as ProductoSalon[]),
        esSpecialistCarga
          ? Promise.resolve([] as ComisionSalon[])
          : listarComisionesVigentes().catch(() => [] as ComisionSalon[]),
        getAllClientas().catch(() => [] as Clienta[]),
        esSpecialistCarga && org
          ? listarCotizacionesOperativasSilla(org.id, { soloPorCobrar: true }).catch(() => [])
          : listarCotizacionesPorCobrar().catch(() => []),
      ]);

      const puedeEjecutarOnboarding = !org || org.role === 'owner';
      if (puedeEjecutarOnboarding && prof && prof.onboardingCompleted === false) {
        redirigiendo = true;
        router.replace('/onboarding');
        return;
      }

      if (org?.name?.trim()) {
        setNombreSalon(org.name.trim());
      } else if (prof?.nombreSalon?.trim()) {
        setNombreSalon(prof.nombreSalon.trim());
      } else if (prof?.nombre?.trim()) {
        setNombreSalon(prof.nombre.trim());
      }
      if (org?.city?.trim()) {
        setCiudadSalon(org.city.trim());
      } else if (prof?.ciudad?.trim()) {
        setCiudadSalon(prof.ciudad.trim());
      }

      setConMarcaVelli(!tieneMarcaBlancaPlan(sub?.plan));
      setPorCobrarCount(pendientesCobro.length);

      let svcs = svcsIniciales;
      if (!esSpecialistCarga && svcs.length === 0) {
        const semilla =
          prof?.servicios && prof.servicios.length > 0
            ? prof.servicios
            : verticalesCarga.flatMap((v) => obtenerPackPopularPorVertical(v).map((p) => p.nombre));
        await sembrarServiciosDesdeOnboarding(semilla).catch(() => [] as ServicioSalon[]);
        svcs = await listarServiciosSalon({ soloActivos: true }).catch(
          () => [] as ServicioSalon[]
        );
      }
      const svcsFinales =
        svcs.length > 0 ? svcs : construirServiciosRespaldoLocal(verticalesCarga);
      setServicios(svcsFinales);
      if (servicioIdUrl) {
        const srvPre = svcsFinales.find((s) => s.id === servicioIdUrl);
        if (srvPre) {
          setServicioId(srvPre.id);
          setPrecioBaseRapido(String(precioBaseSugeridoPorServicio(srvPre)));
        }
      }

      let estsEfectivas = ests;
      let prodsEfectivos = prods;
      let comsEfectivas = coms;
      const requiereSembrarBase =
        !esSpecialistCarga &&
        (ests.length === 0 ||
          coms.length === 0 ||
          (tieneEspecialidad(contextoCarga, 'hair_studio') && prods.length === 0));

      if (requiereSembrarBase) {
        const sembrados = await sembrarBaseFinancieraSalon(contextoCarga).catch(() => null);
        if (sembrados) {
          if (prodsEfectivos.length === 0 && tieneEspecialidad(contextoCarga, 'hair_studio')) {
            prodsEfectivos = sembrados.productos;
          }
          if (estsEfectivas.length === 0) estsEfectivas = sembrados.estilistas;
          if (comsEfectivas.length === 0) comsEfectivas = sembrados.comisiones;
        }
      }

      const mapaPlantillas: Record<string, PlantillaPrecio> = {};
      for (const p of plantillas) {
        if (!p.vigenteHasta) mapaPlantillas[p.servicioId] = p;
      }
      setPlantillasPorServicio(mapaPlantillas);
      setEstilistas(estsEfectivas);
      setProductos(prodsEfectivos);
      setReglasComision(comsEfectivas);

      const nombresVistos = new Set<string>();
      const clientasUnicas: Clienta[] = [];
      for (const c of listaClientas) {
        const claveNombre = c.nombre.trim().toLowerCase();
        if (!claveNombre || nombresVistos.has(claveNombre)) continue;
        nombresVistos.add(claveNombre);
        clientasUnicas.push(c);
      }
      setTodasClientas(clientasUnicas);

      const estVinculadaMiembro =
        esSpecialistCarga && prof?.id
          ? estsEfectivas.find((e) => e.memberId === prof.id)
          : undefined;

      try {
        if (estilistaIdUrl && estsEfectivas.some((e) => e.id === estilistaIdUrl)) {
          setEstilistaId(estilistaIdUrl);
        } else if (estVinculadaMiembro) {
          setEstilistaId(estVinculadaMiembro.id);
        } else {
          const guardada = window.localStorage.getItem(STORAGE_ULTIMA_ESTILISTA);
          if (guardada && estsEfectivas.some((e) => e.id === guardada)) {
            setEstilistaId(guardada);
          } else if (estsEfectivas.length > 0) {
            setEstilistaId(estsEfectivas[0].id);
          }
        }
      } catch {
        if (estilistaIdUrl && estsEfectivas.some((e) => e.id === estilistaIdUrl)) {
          setEstilistaId(estilistaIdUrl);
        } else if (estVinculadaMiembro) {
          setEstilistaId(estVinculadaMiembro.id);
        } else if (estsEfectivas.length > 0) {
          setEstilistaId(estsEfectivas[0].id);
        }
      }

      const telCitaNormalizado = customerPhoneUrl ? numeroWhatsApp(customerPhoneUrl) : null;
      const preClienta =
        (clientaIdUrl ? listaClientas.find((c) => c.id === clientaIdUrl) : undefined) ??
        (telCitaNormalizado
          ? listaClientas.find((c) => numeroWhatsApp(c.telefono) === telCitaNormalizado)
          : undefined);

      if (preClienta) {
        setModoClientaRapida(false);
        setClientaSeleccionada(preClienta);
        setNombreClientaTexto(preClienta.nombre);
        setTelefonoClientaTexto(preClienta.telefono ?? '');
      } else if (customerNameUrl?.trim() || customerPhoneUrl?.trim()) {
        setModoClientaRapida(true);
        setClientaSeleccionada(null);
        setNombreClientaTexto(customerNameUrl?.trim() ?? '');
        setTelefonoClientaTexto(customerPhoneUrl?.trim() ?? '');
      } else {
        setModoClientaRapida(true);
        setClientaSeleccionada(null);
      }
    } finally {
      setCargando(false);
      if (!redirigiendo) setDatosListos(true);
    }
  }, [router, clientaIdUrl, estilistaIdUrl, servicioIdUrl, customerNameUrl, customerPhoneUrl]);

  useEffect(() => {
    cargarDatosSalon();
  }, [cargarDatosSalon]);

  useEffect(() => {
    if (!clientaSeleccionada || !hairClinical.packActivo) {
      setConsultaVigente(null);
      setPruebaMechonSuperada(false);
      return;
    }
    let cancelado = false;
    getConsultasByClienta(clientaSeleccionada.id)
      .then((cs) => {
        if (cancelado) return;
        const vigente = cs.find((c) => !c.esBorrador) ?? cs[0] ?? null;
        setConsultaVigente(vigente);
        setPruebaMechonSuperada(false);
        if (vigente) {
          setManuales((prev) => ({
            largo: prev.largo ?? 'medio',
            densidad: undefined,
            estado: undefined,
            canas: undefined,
          }));
        }
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [clientaSeleccionada, hairClinical.packActivo]);

  const derivacion = useMemo(
    () =>
      capilarActivo
        ? derivarVariablesDesdeConsulta(consultaVigente, {
            desempateCanas,
            manuales,
          })
        : {
            variables: {},
            canasPorPrecisar: false,
            faltantes: [],
          },
    [capilarActivo, consultaVigente, desempateCanas, manuales]
  );

  const variablesEfectivas: VariablesCotizacion = useMemo(() => {
    if (!capilarActivo) {
      return {};
    }
    return {
      largo: derivacion.variables.largo ?? { valor: 'medio', origen: 'manual' },
      densidad: derivacion.variables.densidad ?? { valor: 'media', origen: 'manual' },
      estado: derivacion.variables.estado ?? { valor: 'sana', origen: 'manual' },
      canas: derivacion.variables.canas ?? { valor: '0_25', origen: 'manual' },
    };
  }, [capilarActivo, derivacion.variables]);

  const diagnosticoColorBase = useMemo(
    () =>
      hairClinical.packActivo
        ? diagnosticoDesdeConsulta(consultaVigente ?? undefined, clientaSeleccionada ?? undefined)
        : {},
    [hairClinical.packActivo, consultaVigente, clientaSeleccionada]
  );

  const hennaActiva =
    capilarActivo &&
    (sospechaHennaSilla ||
      diagnosticoColorBase.hennaOMetales === 'si' ||
      diagnosticoColorBase.hennaOMetales === 'dudoso');
  const elasticidadActiva =
    capilarActivo &&
    (elasticidadBajaSilla || diagnosticoColorBase.elasticidad === 'baja');
  const cueroIrritadoActivo =
    capilarActivo &&
    (cueroIrritadoSilla || Boolean(diagnosticoColorBase.cueroCabelludoLesionado));

  const diagnosticoColor = useMemo(
    () => ({
      ...diagnosticoColorBase,
      ...(sospechaHennaSilla && !diagnosticoColorBase.hennaOMetales
        ? { hennaOMetales: 'dudoso' as const }
        : {}),
      ...(elasticidadBajaSilla
        ? { elasticidad: pruebaMechonSuperada ? ('media' as const) : ('baja' as const) }
        : {}),
      ...(cueroIrritadoSilla ? { cueroCabelludoLesionado: true } : {}),
      ...(pruebaMechonSuperada ? { pruebaMechonSuperada: true } : {}),
    }),
    [
      diagnosticoColorBase,
      sospechaHennaSilla,
      elasticidadBajaSilla,
      cueroIrritadoSilla,
      pruebaMechonSuperada,
    ]
  );

  const servicioActual = servicioElegido;

  useEffect(() => {
    if (servicios.length === 0) return;
    if (servicioId && servicios.some((s) => s.id === servicioId)) return;
    const primeroDisponible = hairClinical.packActivo
      ? servicios.find((s) => !evaluarBloqueoServicioCotizador(s, diagnosticoColorBase)) ??
        servicios[0]
      : servicios[0];
    if (primeroDisponible) {
      setServicioId(primeroDisponible.id);
      setPrecioBaseRapido(String(precioBaseSugeridoPorServicio(primeroDisponible)));
    }
  }, [servicios, servicioId, hairClinical.packActivo, diagnosticoColorBase]);

  const seleccionarServicio = (srv: ServicioSalon) => {
    setServicioId(srv.id);
    setDeltaGramosSilla(0);
    setPestanaTicket('resumen');
    const plant = plantillasPorServicio[srv.id];
    if (!plant) {
      setPrecioBaseRapido(String(precioBaseSugeridoPorServicio(srv)));
    }
  };

  const plantillaActual = servicioActual ? plantillasPorServicio[servicioActual.id] ?? null : null;
  const semillaActual = useMemo(() => obtenerSemillaServicio(servicioActual), [servicioActual]);
  const usaSinBasculaActual = useMemo(
    () =>
      dosificacionPermitida &&
      esModoSinBasculaServicio(servicioActual, plantillaActual, especialidadServicioActual),
    [dosificacionPermitida, servicioActual, plantillaActual, especialidadServicioActual]
  );

  const variablesActivasServicio = useMemo((): VariablesActivasServicio | undefined => {
    if (!capilarActivo) return [];
    const ext = servicioActual?.perfilExtendido?.['variablesActivas'];
    if (Array.isArray(ext)) return ext as ClaveVariable[];
    return undefined;
  }, [capilarActivo, servicioActual]);

  const avisosEstandar = useMemo(
    () =>
      capilarActivo
        ? evaluarAvisosEstandar({
            estado: variablesEfectivas.estado?.valor,
            canas: variablesEfectivas.canas?.valor,
            categoriaServicio: servicioActual?.categoria,
            usaFormulaColor: servicioActual?.usaFormulaColor,
          })
        : [],
    [
      capilarActivo,
      variablesEfectivas.estado?.valor,
      variablesEfectivas.canas?.valor,
      servicioActual,
    ]
  );

  const bloqueoServicioSeleccionado = useMemo(
    () =>
      capilarActivo && servicioActual
        ? evaluarBloqueoServicioCotizador(servicioActual, diagnosticoColor)
        : null,
    [capilarActivo, servicioActual, diagnosticoColor]
  );

  const esQuimicoActual = useMemo(
    () =>
      capilarActivo && servicioActual
        ? esServicioQuimico(servicioActual.categoria, servicioActual.usaFormulaColor)
        : false,
    [capilarActivo, servicioActual]
  );

  const requierePruebaMechonClinica = useMemo(() => {
    if (!capilarActivo) return false;
    if (bloqueoServicioSeleccionado?.codigo === 'henna_metales') return true;
    return avisosEstandar.some((a) => a.codigo === 'prueba_mechon_plex');
  }, [capilarActivo, bloqueoServicioSeleccionado, avisosEstandar]);

  const hayGuardarrailesActivos =
    capilarActivo &&
    esQuimicoActual &&
    (hennaActiva ||
      elasticidadActiva ||
      cueroIrritadoActivo ||
      Boolean(bloqueoServicioSeleccionado) ||
      requierePruebaMechonClinica);

  const precioBaseActual = useMemo(() => {
    if (!servicioActual) return 0;
    if (plantillaActual) {
      return plantillaActual.precioBase;
    }
    return Math.max(0, Number(precioBaseRapido.replace(/\D/g, '')) || 0);
  }, [servicioActual, plantillaActual, precioBaseRapido]);

  const ajustesActivos = useMemo(
    () => normalizarAjustesVelvetStudio(plantillaActual?.ajustes, especialidadServicioActual),
    [plantillaActual, especialidadServicioActual]
  );

  const factoresConsumoActivos = useMemo(() => {
    const f = (plantillaActual?.consumo as ConsumoPlantillaInput | undefined)?.factores;
    return {
      largo: { ...FACTORES_CONSUMO_DEFECTO.largo, ...(f?.largo ?? {}) },
      densidad: { ...FACTORES_CONSUMO_DEFECTO.densidad, ...(f?.densidad ?? {}) },
      canas: { ...FACTORES_CONSUMO_DEFECTO.canas, ...(f?.canas ?? {}) },
    };
  }, [plantillaActual]);

  const calculoPrecio = useMemo(() => {
    if (!servicioActual) return null;
    const redondeo = plantillaActual?.redondeo ?? 1000;

    return calcularPrecioCotizacion(
      {
        precioBase: precioBaseActual,
        ajustes: ajustesActivos,
        variablesActivas: variablesActivasServicio,
        redondeo,
      },
      variablesEfectivas
    );
  }, [
    servicioActual,
    precioBaseActual,
    ajustesActivos,
    variablesActivasServicio,
    plantillaActual,
    variablesEfectivas,
  ]);

  const precioCotizadoFinal = useMemo(() => {
    const baseCalculado = calculoPrecio?.precioCalculado ?? 0;
    const redondeo = plantillaActual?.redondeo ?? 1000;

    if (modoPrecioManual && precioManualTexto.trim()) {
      const limpio = Number(precioManualTexto.replace(/\D/g, ''));
      if (Number.isFinite(limpio) && limpio >= 0) return limpio;
    }

    if (ajustePorcentaje !== 0) {
      const ajustado = baseCalculado * (1 + ajustePorcentaje / 100);
      return Math.max(0, Math.round(ajustado / redondeo) * redondeo);
    }

    return baseCalculado;
  }, [calculoPrecio, plantillaActual, modoPrecioManual, precioManualTexto, ajustePorcentaje]);

  const recargosDiagnosticoCop = precioCotizadoFinal - precioBaseActual;

  const { calculoCostoTeorico, calculoCosto, costoPorGramoRef } = useMemo(() => {
    const srv = servicioActual;
    const semilla = semillaActual;
    const consumoPlantilla = (plantillaActual?.consumo ?? {}) as ConsumoPlantillaInput;

    if (!usaSinBasculaActual) {
      const insumosFijosLimpios = Math.max(0, Math.round(consumoPlantilla.insumosFijos ?? 0));
      const sinQuimica = calcularCostoProducto({
        variables: {},
        consumo: {
          usaFormulaColor: false,
          gramosTinteBase: 0,
          proporcionOxidante: 0,
          insumosFijos: insumosFijosLimpios,
        },
      });
      return {
        calculoCostoTeorico: sinQuimica,
        calculoCosto: sinQuimica,
        costoPorGramoRef: 0,
      };
    }

    const prodPrincipalReal = productos.find((p) => {
      if (semilla.slug === 'balayage') return p.tipo === 'decolorante';
      if (semilla.slug === 'tinte-global') {
        return p.tipo === 'tinte' && !p.nombre.toLowerCase().includes('estándar');
      }
      if (semilla.slug === 'alisado-organico') return p.unidad === 'ml' && p.tipo === 'tratamiento';
      if (semilla.slug === 'hidratacion') return p.unidad === 'g' && p.tipo === 'tratamiento';
      return false;
    });

    const prodOxidanteReal = productos.find(
      (p) => p.tipo === 'oxidante' && p.unidad === 'ml'
    );

    const prodPrincipalFallback: ProductoSalonCostoInput = {
      nombre: semilla.nombre,
      precioUnitario: semilla.costoGramoBaseCop,
    };

    const prodOxidanteFallback: ProductoSalonCostoInput = {
      nombre: 'Loción Activadora / Peróxido 10V-20V-30V (Botella 1 Litro)',
      presentacionCantidad: 1_000,
      unidad: 'ml',
      precioCompra: 32_000,
      precioUnitario: semilla.ratioPeroxido > 0 ? semilla.costoMlPeroxidoCop : 0,
    };

    const productoTinteUsado = prodPrincipalReal ?? prodPrincipalFallback;
    const productoOxidanteUsado =
      semilla.ratioPeroxido > 0
        ? prodOxidanteReal ?? prodOxidanteFallback
        : { nombre: 'Sin peróxido', precioUnitario: 0 };

    const unitarioGramo =
      calcularPrecioUnitarioProducto(productoTinteUsado) || semilla.costoGramoBaseCop;

    const estadoActual = variablesEfectivas.estado?.valor;
    const recargoEstadoInsumos =
      estadoActual === 'sensibilizada' ? 4_500 : estadoActual === 'procesada' ? 2_000 : 0;

    const gramosPlantilla = consumoPlantilla.gramosTinteBase;
    const gramosBaseEfectivos =
      typeof gramosPlantilla === 'number'
        ? Math.max(0, gramosPlantilla)
        : gramosBaseSugeridosPorServicio(srv);

    const propPlantilla = consumoPlantilla.proporcionOxidante;
    const proporcionEfectiva =
      typeof propPlantilla === 'number'
        ? Math.max(0, propPlantilla)
        : semilla.ratioPeroxido > 0
          ? semilla.ratioPeroxido
          : 0;

    const insumosBaseServicio =
      typeof consumoPlantilla.insumosFijos === 'number'
        ? Math.max(0, consumoPlantilla.insumosFijos)
        : semilla.insumosFijosCop;

    const consumoBase: ConsumoPlantillaInput = {
      ...consumoPlantilla,
      usaFormulaColor: true,
      gramosTinteBase: gramosBaseEfectivos,
      proporcionOxidante: proporcionEfectiva,
      insumosFijos: insumosBaseServicio + recargoEstadoInsumos,
    };

    const teorico = calcularCostoProducto({
      variables: variablesEfectivas,
      consumo: consumoBase,
      productoTinte: productoTinteUsado,
      productoOxidante: productoOxidanteUsado,
    });

    if (deltaGramosSilla === 0) {
      return {
        calculoCostoTeorico: teorico,
        calculoCosto: teorico,
        costoPorGramoRef: unitarioGramo,
      };
    }

    const gramosAjustados = Math.max(5, Math.round(teorico.gramosTinte) + deltaGramosSilla);
    const efectivo = calcularCostoProducto({
      variables: variablesEfectivas,
      consumo: consumoBase,
      formulaFinal: {
        componentes: [
          {
            descripcion: semilla.nombre,
            gramos: gramosAjustados,
          },
        ],
        proporcion: teorico.detalle.proporcionOxidante,
      },
      aplicarFactoresAFormula: false,
      productoTinte: productoTinteUsado,
      productoOxidante: productoOxidanteUsado,
    });

    return {
      calculoCostoTeorico: teorico,
      calculoCosto: efectivo,
      costoPorGramoRef: unitarioGramo,
    };
  }, [
    servicioActual,
    semillaActual,
    plantillaActual,
    usaSinBasculaActual,
    productos,
    variablesEfectivas,
    deltaGramosSilla,
  ]);

  const reglasComisionEfectivas: readonly ReglaComision[] = useMemo(
    () =>
      reglasComision.length > 0
        ? reglasComision
        : [REGLA_COMISION_SALUDABLE_DEFECTO],
    [reglasComision]
  );

  // ── Medición real de la atención (#26) ──
  // owner/manager eligen entre sus insumos (con precio de compra); un
  // especialista, entre los de `insumos_operativos_silla` (sin precios).
  const esSpecialistMedicion = orgActiva?.role === 'specialist';
  const insumosMedibles = useMemo<InsumoMedible[]>(
    () => (esSpecialistMedicion ? insumosSilla ?? [] : insumosMediblesDesdeProductos(productos)),
    [esSpecialistMedicion, insumosSilla, productos]
  );
  const consumoMedido = useMemo(
    () => calcularConsumoMedido(lineasConsumo, insumosMedibles),
    [lineasConsumo, insumosMedibles]
  );
  const duracionRealMin = normalizarDuracionReal(duracionRealTexto);
  // Con insumos detallados, su costo reemplaza al estimado y recalcula la
  // comisión y la utilidad del ticket.
  const usaCostoMedido =
    detalleMedicionAbierto &&
    !esSpecialistMedicion &&
    consumoMedido.items.length > 0 &&
    consumoMedido.costoTotalCop !== null;
  const costoInsumosEfectivo =
    usaCostoMedido && consumoMedido.costoTotalCop !== null
      ? consumoMedido.costoTotalCop
      : calculoCosto.costoTotal;

  useEffect(() => {
    if (!detalleMedicionAbierto || !esSpecialistMedicion || insumosSilla !== null || !orgActiva) {
      return;
    }
    let activo = true;
    setCargandoInsumosSilla(true);
    listarInsumosOperativosSilla(orgActiva.id)
      .catch(() => [] as InsumoMedible[])
      .then((lista) => {
        if (!activo) return;
        setInsumosSilla(lista);
        setCargandoInsumosSilla(false);
      });
    return () => {
      activo = false;
    };
  }, [detalleMedicionAbierto, esSpecialistMedicion, insumosSilla, orgActiva]);

  const abrirRegistroMedicion = useCallback(() => {
    if (usaSinBasculaActual) {
      setPestanaTicket('formula');
    }
    setDetalleMedicionAbierto(true);
    setLineasConsumo((previas) => (previas.length > 0 ? previas : [nuevaLineaConsumo()]));
    window.setTimeout(() => {
      document
        .getElementById(ID_DETALLE_MEDICION_ATENCION)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }, [usaSinBasculaActual]);

  const quitarRegistroMedicion = useCallback(() => {
    setDetalleMedicionAbierto(false);
    setLineasConsumo([]);
    setDuracionRealTexto('');
  }, []);

  const calculoComision = useMemo(
    () =>
      calcularComisionYMargen({
        precio: precioCotizadoFinal,
        costoProducto: costoInsumosEfectivo,
        reglas: reglasComisionEfectivas,
        estilistaId: estilistaId || null,
        servicioId: servicioActual?.id ?? null,
        umbralMargenMinimo: 30,
        redondeo: plantillaActual?.redondeo ?? 1000,
      }),
    [
      precioCotizadoFinal,
      costoInsumosEfectivo,
      reglasComisionEfectivas,
      estilistaId,
      servicioActual,
      plantillaActual,
    ]
  );

  const obtenerEtiquetaComisionEstilista = useCallback(
    (idEst: string) => {
      const sel = seleccionarReglaComision(reglasComisionEfectivas, {
        estilistaId: idEst,
        servicioId: servicioActual?.id ?? null,
      });
      if (!sel.regla) return `${PORCENTAJE_COMISION_SALUDABLE_DEFECTO}%`;
      if (sel.regla.tipo === 'porcentaje') {
        const pct =
          sel.regla.valor > 0 && sel.regla.valor <= 1 ? sel.regla.valor * 100 : sel.regla.valor;
        return `${Math.round(pct)}%`;
      }
      return formatearPrecioCop(sel.regla.valor);
    },
    [reglasComisionEfectivas, servicioActual]
  );

  const margenPctEntero = Math.round(calculoComision.margenPorcentaje);
  const esRentabilidadOptima =
    !calculoComision.alertaMargenBajo && calculoComision.margenPorcentaje >= 30;

  const ticketVivo = useMemo(() => {
    const pctComision =
      calculoComision.detalle.tipo === 'porcentaje'
        ? calculoComision.detalle.valor
        : PORCENTAJE_COMISION_SALUDABLE_DEFECTO;
    return calcularTicketFinancieroVivo({
      tarifaBaseCop: precioBaseActual,
      recargoVariablesCop: recargosDiagnosticoCop,
      gramosBase: usaSinBasculaActual
        ? calculoCostoTeorico.detalle.gramosBase || semillaActual.gramosBase
        : 0,
      multiplicadorTotal: usaSinBasculaActual
        ? calculoCostoTeorico.detalle.factores.total || 1
        : 1,
      ajusteManualGramos: usaSinBasculaActual ? deltaGramosSilla : 0,
      costoGramoCop: usaSinBasculaActual ? costoPorGramoRef : 0,
      ratioPeroxido: usaSinBasculaActual ? semillaActual.ratioPeroxido : 0,
      costoMlPeroxidoCop:
        usaSinBasculaActual && semillaActual.ratioPeroxido > 0
          ? semillaActual.costoMlPeroxidoCop
          : 0,
      insumosFijosCop: calculoCosto.insumosFijos,
      porcentajeComision: pctComision,
      comisionSobreNetoQuimico: true,
      unidadFisica: semillaActual.unidadFisica,
    });
  }, [
    precioBaseActual,
    recargosDiagnosticoCop,
    usaSinBasculaActual,
    calculoCostoTeorico,
    semillaActual,
    deltaGramosSilla,
    costoPorGramoRef,
    calculoCosto.insumosFijos,
    calculoComision.detalle,
  ]);

  // Con insumos medidos, la tarifa sugerida (35 % de margen) sale del costo
  // real con la misma fórmula del ticket vivo.
  const tarifaSugeridaTicket = useMemo(() => {
    if (!usaCostoMedido) return ticketVivo.tarifaCalibradaSugeridaCop;
    return calcularTicketFinancieroVivo({
      tarifaBaseCop: precioBaseActual,
      recargoVariablesCop: recargosDiagnosticoCop,
      gramosBase: 0,
      multiplicadorTotal: 1,
      ajusteManualGramos: 0,
      costoGramoCop: 0,
      ratioPeroxido: 0,
      costoMlPeroxidoCop: 0,
      insumosFijosCop: costoInsumosEfectivo,
      porcentajeComision:
        calculoComision.detalle.tipo === 'porcentaje'
          ? calculoComision.detalle.valor
          : PORCENTAJE_COMISION_SALUDABLE_DEFECTO,
      comisionSobreNetoQuimico: true,
    }).tarifaCalibradaSugeridaCop;
  }, [
    usaCostoMedido,
    ticketVivo.tarifaCalibradaSugeridaCop,
    precioBaseActual,
    recargosDiagnosticoCop,
    costoInsumosEfectivo,
    calculoComision.detalle,
  ]);

  const cambiarEstilista = (id: string) => {
    setEstilistaId(id);
    try {
      if (id) window.localStorage.setItem(STORAGE_ULTIMA_ESTILISTA, id);
      else window.localStorage.removeItem(STORAGE_ULTIMA_ESTILISTA);
    } catch {
      // localStorage no disponible
    }
  };

  useEffect(() => {
    if (!selectorClienteAbierto) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (selectorClienteRef.current && !selectorClienteRef.current.contains(e.target as Node)) {
        setSelectorClienteAbierto(false);
        setBusquedaCliente('');
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectorClienteAbierto(false);
        setBusquedaCliente('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectorClienteAbierto]);

  const elegirClientaExistente = (c: Clienta) => {
    if (appointmentIdVinculada && clientaIdUrl && c.id !== clientaIdUrl) {
      setAppointmentIdVinculada(null);
    }
    setModoClientaRapida(false);
    setSelectorClienteAbierto(false);
    setBusquedaCliente('');
    setClientaSeleccionada(c);
    setNombreClientaTexto(c.nombre);
    setTelefonoClientaTexto(c.telefono ?? '');
  };

  const activarClientaRapida = (nombrePrefill?: string) => {
    if (appointmentIdVinculada) {
      setAppointmentIdVinculada(null);
    }
    setModoClientaRapida(true);
    setSelectorClienteAbierto(false);
    setClientaSeleccionada(null);
    setConsultaVigente(null);
    setNombreClientaTexto(nombrePrefill?.trim() ?? '');
    setTelefonoClientaTexto('');
    setBusquedaCliente('');
  };

  const clientasFiltradas = useMemo(() => {
    const q = normalizarTextoBusqueda(busquedaCliente);
    const digitos = busquedaCliente.replace(/\D/g, '');
    if (!q && !digitos) return todasClientas;
    return todasClientas.filter((c) => {
      const coincideNombre = q ? normalizarTextoBusqueda(c.nombre).includes(q) : false;
      const coincideTel = digitos
        ? (c.telefono ?? '').replace(/\D/g, '').includes(digitos)
        : false;
      return coincideNombre || coincideTel;
    });
  }, [todasClientas, busquedaCliente]);

  // Píldoras de categoría a partir de los servicios activos reales del estudio y
  // con el nombre de su especialidad: en uñas, "peinado" es pedicura (#10).
  const categoriasServicio = useMemo(
    () => categoriasServicioPresentes(verticalEfectiva, servicios),
    [verticalEfectiva, servicios]
  );

  const opcionesCategoriaServicio = useMemo(
    (): OpcionFiltro[] => [
      { id: 'todas', etiqueta: 'Todos', conteo: servicios.length },
      ...categoriasServicio,
    ],
    [categoriasServicio, servicios.length]
  );

  // Si la categoría elegida ya no existe (por ejemplo, tras recargar), se vuelve a "Todos".
  const categoriaFiltroEfectiva = categoriasServicio.some((c) => c.id === categoriaServicioFiltro)
    ? categoriaServicioFiltro
    : 'todas';

  const serviciosVisibles = useMemo(() => {
    const q = normalizarTextoBusqueda(busquedaServicio);
    return servicios.filter((srv) => {
      if (
        categoriaFiltroEfectiva !== 'todas' &&
        claveCategoriaServicio(srv, verticalEfectiva) !== categoriaFiltroEfectiva
      ) {
        return false;
      }
      if (!q) return true;
      const etqCat = nombreCategoriaServicio(
        especialidadDeServicio(srv, { vertical: verticalEfectiva }),
        srv.categoria
      );
      return (
        normalizarTextoBusqueda(srv.nombre).includes(q) ||
        normalizarTextoBusqueda(etqCat).includes(q)
      );
    });
  }, [servicios, busquedaServicio, categoriaFiltroEfectiva, verticalEfectiva]);

  const tieneVariablesCapilaresActivas =
    capilarActivo &&
    (usaSinBasculaActual ||
      (Array.isArray(variablesActivasServicio) && variablesActivasServicio.length > 0));

  const handleConfirmarCotizacion = async (modo: 'whatsapp' | 'cierre') => {
    if (guardandoModo || !servicioActual || !calculoPrecio) return;

    if (bloqueoServicioSeleccionado) {
      showToast(bloqueoServicioSeleccionado.titulo, 'error');
      return;
    }

    const precioCalculado = Math.round(calculoPrecio.precioCalculado);
    const precioCotizado = Math.round(precioCotizadoFinal);
    const difierePrecio = precioCotizado !== precioCalculado;

    const motivoEfectivo =
      motivoManual.trim() ||
      (ajustePorcentaje !== 0
        ? `Ajuste comercial ${ajustePorcentaje > 0 ? `+${ajustePorcentaje}` : ajustePorcentaje}%`
        : difierePrecio
          ? 'Ajuste comercial en atención'
          : '');

    if (difierePrecio && motivoEfectivo.length < 3) {
      showToast('Indica brevemente la nota del ajuste comercial (mín. 3 caracteres)', 'error');
      return;
    }

    // Detalle real (#26): nunca se pierde una fila en silencio.
    if (detalleMedicionAbierto && consumoMedido.lineasInvalidas > 0) {
      showToast('Revisa los insumos detallados: elige el insumo y una cantidad con hasta 2 decimales', 'error');
      return;
    }
    if (detalleMedicionAbierto && duracionRealTexto.trim() !== '' && duracionRealMin === null) {
      showToast('El tiempo real va de 1 a 1.440 minutos', 'error');
      return;
    }

    setGuardandoModo(modo);
    try {
      let clientaFinal = clientaSeleccionada;
      const nombreLimpio = nombreClientaTexto.trim();
      const telLimpio = telefonoClientaTexto.trim();

      if (!clientaFinal && nombreLimpio.length >= 2) {
        const coincidencia = todasClientas.find(
          (c) => c.nombre.trim().toLowerCase() === nombreLimpio.toLowerCase()
        );
        if (coincidencia) {
          clientaFinal = coincidencia;
        } else {
          const nueva: Clienta = {
            id: crypto.randomUUID(),
            nombre: nombreLimpio,
            edad: 0,
            telefono: telLimpio,
            fechaRegistro: todayISO(),
            totalVisitas: 0,
          };
          try {
            await createClienta(nueva);
            clientaFinal = nueva;
            setClientaSeleccionada(nueva);
            setModoClientaRapida(false);
            setTodasClientas((prev) => [nueva, ...prev]);
          } catch {
            clientaFinal = null;
          }
        }
      }

      const esServicioReal = !servicioActual.id.startsWith('local-');
      let plantilla = plantillaActual;
      if (esServicioReal && !plantilla && orgActiva?.role !== 'specialist') {
        const baseNum = Math.max(0, Number(precioBaseRapido.replace(/\D/g, '')) || 0);
        try {
          await publicarPlantillaPrecio({
            servicioId: servicioActual.id,
            precioBase: baseNum,
            ajustes: capilarActivo ? AJUSTES_VELVET_STUDIO_DEFECTO : {},
            consumo: {
              usaFormulaColor: usaSinBasculaActual,
              gramosTinteBase: usaSinBasculaActual ? semillaActual.gramosBase : 0,
              proporcionOxidante: usaSinBasculaActual ? semillaActual.ratioPeroxido : 0,
              insumosFijos: usaSinBasculaActual ? semillaActual.insumosFijosCop : 0,
            },
            redondeo: 1000,
            vigenciaDias: 15,
          });
          plantilla = await obtenerPlantillaVigente(servicioActual.id);
          if (plantilla) {
            setPlantillasPorServicio((prev) => ({ ...prev, [servicioActual.id]: plantilla! }));
          }
        } catch {
          // Continúa con cálculo directo
        }
      }

      const vigenciaDias = plantilla?.vigenciaDias || 15;
      const vigenciaHasta = sumarDiasISO(todayISO(), vigenciaDias);

      const estObj = estilistas.find((e) => e.id === estilistaId);

      const esSpecialistActual = orgActiva?.role === 'specialist';
      const appointmentIdParaCotizacion = esUuidValido(appointmentIdVinculada)
        ? appointmentIdVinculada
        : null;
      let cotizacion =
        esSpecialistActual && orgActiva
          ? await crearCotizacionOperativaSilla(orgActiva.id, {
              clientaId: clientaFinal?.id ?? null,
              consultaId: capilarActivo ? (consultaVigente?.id ?? null) : null,
              estilistaId: estilistaId || null,
              estilistaNombre: estObj?.nombre ?? null,
              servicioId: esServicioReal ? servicioActual.id : null,
              plantillaId: plantilla?.id ?? null,
              plantillaVersion: plantilla?.version ?? 1,
              servicioNombre: servicioActual.nombre,
              variables: variablesEfectivas,
              precioCalculado,
              precioCotizado,
              ajusteManualMotivo: difierePrecio ? motivoEfectivo : null,
              vigenciaHasta,
              conMarcaVelli,
              appointmentId: appointmentIdParaCotizacion,
            })
          : await crearCotizacion({
              clientaId: clientaFinal?.id ?? null,
              consultaId: capilarActivo ? (consultaVigente?.id ?? null) : null,
              estilistaId: estilistaId || null,
              estilistaNombre: estObj?.nombre ?? null,
              servicioId: esServicioReal ? servicioActual.id : null,
              plantillaId: plantilla?.id ?? null,
              plantillaVersion: plantilla?.version ?? 1,
              servicioNombre: servicioActual.nombre,
              variables: variablesEfectivas,
              precioCalculado,
              precioCotizado,
              ajusteManualMotivo: difierePrecio ? motivoEfectivo : null,
              vigenciaHasta,
              estado: modo === 'whatsapp' ? 'borrador' : 'enviada',
              formula: {
                clientaNombre: clientaFinal?.nombre || nombreLimpio || undefined,
                enviadaPorWhatsApp: modo === 'whatsapp',
                ...(appointmentIdParaCotizacion
                  ? { appointmentId: appointmentIdParaCotizacion }
                  : {}),
                ...(usaSinBasculaActual
                  ? {
                      gramosTeoricos: Math.round(calculoCostoTeorico.gramosTinte),
                      gramosTinte: Math.round(calculoCosto.gramosTinte),
                      deltaGramosSilla,
                      mlOxidante: calculoCosto.mlOxidanteRedondeado,
                    }
                  : {}),
                insumosFijos: calculoCosto.insumosFijos,
                pruebaMechonSuperada:
                  capilarActivo && pruebaMechonSuperada ? true : undefined,
              },
              costoProductoEstimado: costoInsumosEfectivo,
              costoDetalle: usaCostoMedido
                ? construirCostoDetalleMedido(consumoMedido)
                : calculoCosto.detalle,
              comisionEstimada: calculoComision.comision,
              comisionDetalle: calculoComision.detalle,
              conMarcaVelli,
              ...(appointmentIdParaCotizacion
                ? { perfilExtendido: { appointmentId: appointmentIdParaCotizacion } }
                : {}),
            });

      if (appointmentIdParaCotizacion) {
        vincularCotizacionACitaLocal(cotizacion.id, appointmentIdParaCotizacion);
        setAppointmentIdVinculada(null);
      }

      // Puente de la vitrina (#16): la atención queda vinculada al pedido. Si
      // la atención sale de una cita, se vincula al pedido de esa cita (si lo
      // hay). La cotización ya quedó guardada aunque el vínculo falle.
      let avisoVinculoPedido: string | null = null;
      if (pedidoVitrina) {
        const pedido = pedidoVitrina;
        setPedidoVitrina(null);
        const vinculo = await vincularPedidoVitrina({
          pedidoId: pedido.pedidoId,
          cotizacionId: cotizacion.id,
        });
        if (!vinculo.ok && vinculo.motivo !== 'sin_migracion') {
          avisoVinculoPedido =
            vinculo.mensaje ?? 'no se pudo vincular a la solicitud de la vitrina';
        }
      } else if (appointmentIdParaCotizacion) {
        await vincularAtencionDeCitaVitrina(appointmentIdParaCotizacion, cotizacion.id);
      }

      // Medición real (#26): consumo de insumos y minutos reales, append-only.
      // El costo lo calcula la base; la cotización ya quedó guardada.
      let avisoMedicion: string | null = null;
      const solicitudMedicion = detalleMedicionAbierto
        ? construirSolicitudMedicion({
            cotizacionId: cotizacion.id,
            consumo: consumoMedido,
            duracionRealMin,
          })
        : null;
      if (solicitudMedicion) {
        const medicion = await registrarMedicionAtencion(solicitudMedicion);
        if (medicion.ok) {
          quitarRegistroMedicion();
        } else {
          avisoMedicion =
            medicion.motivo === 'sin_migracion'
              ? 'la medición detallada aún no está disponible en este estudio'
              : medicion.mensaje ?? 'no se pudo guardar la medición';
        }
      }

      if (modo === 'whatsapp') {
        if (!esSpecialistActual) {
          cotizacion = await enviarCotizacion(cotizacion.id);
        }
        const { urlWhatsApp } = armarEnlaceWhatsAppCotizacion({
          nombreClienta: clientaFinal?.nombre || nombreLimpio || 'cliente',
          telefonoClienta: clientaFinal?.telefono || telLimpio || null,
          servicioNombre: cotizacion.servicioNombre,
          salonNombre: nombreSalon,
          precio: cotizacion.precioCotizado,
          vigenciaHasta: cotizacion.vigenciaHasta,
          tokenPublico: cotizacion.tokenPublico,
        });
        window.open(urlWhatsApp, '_blank', 'noopener,noreferrer');
        setRefreshCierre((n) => n + 1);
        setPorCobrarCount((n) => n + 1);
        showToast('Cotización enviada por WhatsApp y guardada en por cobrar', 'success');
      } else {
        setRefreshCierre((n) => n + 1);
        setPorCobrarCount((n) => n + 1);
        showToast('Guardada en por cobrar', 'success');
        setTab('cierre');
      }
      const avisos = [avisoVinculoPedido, avisoMedicion].filter(Boolean);
      if (avisos.length > 0) {
        showToast(`La atención quedó guardada, pero ${avisos.join(' y ')}`, 'error');
      }
    } catch (err) {
      console.error('[cotizador.workspace]', err);
      showToast(
        err instanceof Error ? err.message : 'No se pudo guardar la cotización',
        'error'
      );
    } finally {
      setGuardandoModo(null);
    }
  };

  const estSeleccionadaObj = estilistas.find((e) => e.id === estilistaId);
  const etiquetaPctEstilistaActiva = estilistaId
    ? obtenerEtiquetaComisionEstilista(estilistaId)
    : calculoComision.detalle.tipo === 'porcentaje'
      ? `${Math.round(calculoComision.detalle.valor)}%`
      : formatearPrecioCop(calculoComision.detalle.valor);

  // Subtítulo del ticket: la categoría propia del servicio (por ejemplo
  // "Pedicura / spa de pies") y no el nombre de la especialidad del estudio.
  const categoriaServicioTicket =
    etiquetaCategoriaServicio(especialidadServicioActual, servicioActual?.categoria) ??
    etiquetaWorkspace.nombreGiro;

  const resumenVariablesTicket = capilarActivo
    ? `${ETIQUETA_LARGO_TICKET[variablesEfectivas.largo?.valor ?? 'medio']} · ${
        ETIQUETA_DENSIDAD_TICKET[variablesEfectivas.densidad?.valor ?? 'media']
      }`
    : categoriaServicioTicket;

  const esSpecialist = orgActiva?.role === 'specialist';

  // «+ Detallar insumos / tiempo» (#26), dentro de la caja de insumos o de
  // dosificación del ticket.
  const panelDetalleMedicion = (
    <DetalleInsumosAtencion
      abierto={detalleMedicionAbierto}
      onAbrir={abrirRegistroMedicion}
      onQuitar={quitarRegistroMedicion}
      insumos={insumosMedibles}
      cargandoInsumos={esSpecialistMedicion && cargandoInsumosSilla}
      lineas={lineasConsumo}
      onLineasChange={setLineasConsumo}
      duracionTexto={duracionRealTexto}
      onDuracionChange={setDuracionRealTexto}
      duracionEstimadaMin={servicioActual?.duracionMinutos ?? null}
      consumo={consumoMedido}
      mostrarCostos={!esSpecialistMedicion}
      costoEstimadoCop={calculoCosto.costoTotal}
      puedeEditarInsumos={!esSpecialistMedicion}
    />
  );

  // Atención tiene su propia acción coral («Enviar cotización por WhatsApp»):
  // la de la cabecera pasa a secundario (una sola acción coral por vista).
  const cabecera = (
    <VelvetTopHeader
      nombreSalon={nombreSalon}
      ciudadSalon={ciudadSalon}
      rolOrganizacion={orgActiva?.role}
      verticalOrganizacion={cargandoVertical ? undefined : verticalEfectiva}
      verticalesActivasOrganizacion={cargandoVertical ? undefined : verticalesActivas}
      accionPrimariaEnPagina
    />
  );

  // Fórmula estimada (DESIGN.md §3.4 y §5.8): una línea corta por componente
  // en JetBrains Mono. Solo vive en la app: nunca sale a rutas públicas.
  const unidadFormula = semillaActual.unidadFisica === 'onza_30ml' ? 'ml' : 'g';
  const etiquetaMezclaFormula =
    semillaActual.categoria === 'COLORACIÓN'
      ? 'Mezcla de color'
      : semillaActual.categoria === 'ALISADO Y FORMA'
        ? 'Producto alisador'
        : 'Producto principal';
  const lineasFormula: string[] = [
    `${etiquetaMezclaFormula} · ${Math.round(calculoCosto.gramosTinte)} ${unidadFormula}`,
    ...(semillaActual.ratioPeroxido > 0
      ? [
          `Oxidante · ${calculoCosto.mlOxidanteRedondeado} ml`,
          `Proporción 1:${semillaActual.ratioPeroxido.toLocaleString('es-CO', {
            maximumFractionDigits: 2,
          })}`,
        ]
      : []),
    ticketVivo.equivalenciaFisica,
  ];
  const copiarFormula = async () => {
    const texto = [`Fórmula · ${servicioActual?.nombre ?? 'Servicio'}`, ...lineasFormula].join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      showToast('Fórmula copiada', 'success');
    } catch {
      showToast('No se pudo copiar la fórmula', 'error');
    }
  };

  // Chip preventivo (henna, elasticidad, cuero): activo en tinte de aviso.
  const claseChipRiesgo = (activo: boolean) =>
    `min-h-[44px] px-3 py-1.5 rounded-full border text-etiqueta inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap ${
      activo
        ? 'bg-aviso-50 border-aviso text-aviso font-semibold'
        : 'bg-lienzo border-borde-control text-tinta font-medium hover:bg-neutro'
    }`;

  // Opción de variable capilar: activa en `bg-neutro border-borde-control`, inactiva en `bg-bento`.
  const claseOpcionVariable = (activo: boolean) =>
    `min-h-[44px] px-2.5 py-1.5 rounded-control border text-left cursor-pointer transition-colors duration-150 min-w-0 ${
      activo
        ? 'bg-neutro border-borde-control text-tinta font-semibold'
        : 'bg-bento border-transparent text-tinta-2 font-medium hover:bg-neutro hover:text-tinta'
    }`;

  // Chip compacto de especialista en la franja de Contexto (sin píldora negra).
  const claseChipEspecialista = (activo: boolean) =>
    `min-h-[44px] h-11 px-3 rounded-control border text-secundario inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${
      activo
        ? 'bg-lienzo border-borde-control text-tinta font-semibold'
        : 'bg-bento border-borde-control text-tinta-2 font-medium hover:bg-neutro hover:text-tinta'
    }`;

  const gramosFormulaEnteros = Math.round(calculoCosto.gramosTinte);
  const resumenSubtotalesQuimica = usaSinBasculaActual
    ? `Químico ${formatearPrecioCop(ticketVivo.subtotalQuimicoPrincipalCop)}${
        semillaActual.ratioPeroxido > 0
          ? ` + Peróxido ${formatearPrecioCop(ticketVivo.subtotalPeroxidoCop)}`
          : ''
      } + Insumos ${formatearPrecioCop(ticketVivo.costoInsumosCop)} · ${formatearPrecioCop(
        Math.round(costoPorGramoRef)
      )}/${unidadFormula}`
    : null;

  if (!datosListos) {
    return (
      <div className="min-h-screen bg-lienzo text-tinta pb-8 lg:pb-6">
        {cabecera}
        <main className="w-full max-w-[1360px] px-4 lg:px-8 py-4 lg:py-5">
          <EsqueletoAtencion
            titulo={cargandoVertical ? null : `Atención en ${etiquetaWorkspace.enMinuscula}`}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-lienzo text-tinta pb-8 lg:pb-6">
      {cabecera}

      <main className="w-full max-w-[1360px] px-4 lg:px-8 py-4 lg:py-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h1 className="m-0 text-titulo-pagina text-tinta">
              Atención en {etiquetaWorkspace.enMinuscula}
            </h1>
            {!cargandoVertical && tab === 'cotizar' && (
              <BarraGuiaMedicion
                vertical={especialidadServicioActual}
                onRegistrarMedicion={abrirRegistroMedicion}
              />
            )}
            {cargando && (
              <p className="m-0 text-secundario text-tinta-2 mt-1">Sincronizando estudio…</p>
            )}
          </div>

          <div
            role="group"
            aria-label="Vista de atención"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-control bg-neutro self-start shrink-0"
          >
            <button
              type="button"
              aria-pressed={tab === 'cotizar'}
              onClick={() => setTab('cotizar')}
              className={claseSegmento(tab === 'cotizar')}
            >
              Cotizar en {etiquetaWorkspace.enMinuscula}
            </button>
            <button
              type="button"
              aria-pressed={tab === 'cierre'}
              onClick={() => setTab('cierre')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap ${claseSegmento(
                tab === 'cierre'
              )}`}
            >
              <span>Por cobrar</span>
              <span className="tabular-nums text-tinta-2">({porCobrarCount})</span>
            </button>
          </div>
        </div>

        {tab === 'cierre' ? (
          <div className="space-y-6">
            <ListaPorCobrar
              refreshKey={refreshCierre}
              clientas={todasClientas}
              estilistas={estilistas}
              organizationId={orgActiva?.id}
              rolOrganizacion={orgActiva?.role ?? null}
              verticalOrganizacion={verticalEfectiva}
              verticalesActivasOrganizacion={verticalesActivas}
              mostrarVacio
              onIrACotizar={() => setTab('cotizar')}
              onCambio={() => cargarDatosSalon()}
              onCountChange={setPorCobrarCount}
            />
          </div>
        ) : (
          <div className="space-y-4">
            {/* ── FRANJA SUPERIOR COMPACTA DE CONTEXTO (4 columnas en escritorio) ── */}
            <section
              aria-label="Contexto de la atención"
              className="bg-bento border border-borde rounded-bento p-3 lg:p-4"
            >
              {(appointmentIdVinculada || pedidoVitrina) && (
                <div className="flex flex-wrap items-center gap-2 mb-3 pb-2.5 border-b border-borde">
                  {appointmentIdVinculada && (
                    <span className="inline-flex items-center gap-1">
                      <ChipAire tono="info" icono={CalendarCheck}>
                        Cita vinculada desde agenda
                      </ChipAire>
                      <button
                        type="button"
                        onClick={() => setAppointmentIdVinculada(null)}
                        className={CLASE_BOTON_FANTASMA}
                      >
                        Desvincular
                      </button>
                    </span>
                  )}
                  {pedidoVitrina && (
                    <span className="inline-flex items-center gap-1">
                      <ChipAire tono="neutro-tinta" icono={Store}>
                        Solicitud de la vitrina{' '}
                        <span className="font-mono">{pedidoVitrina.orderCode ?? ''}</span>
                      </ChipAire>
                      <button
                        type="button"
                        onClick={() => setPedidoVitrina(null)}
                        className={CLASE_BOTON_FANTASMA}
                      >
                        Desvincular
                      </button>
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
                {/* 1. Especialista */}
                <div className="min-w-0">
                  <div className="h-5 mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-etiqueta text-tinta">Especialista</span>
                    {!esSpecialist && (
                      <Link
                        href="/configuracion/precios"
                        className="min-h-[44px] -my-3 px-1 inline-flex items-center text-etiqueta font-semibold text-tinta underline underline-offset-[3px]"
                      >
                        Equipo
                      </Link>
                    )}
                  </div>

                  {estilistas.length === 0 ? (
                    <div className={claseChipEspecialista(true)}>
                      <Check size={14} aria-hidden="true" className="shrink-0 text-tinta" />
                      <span className="truncate">{NOMBRE_ESPECIALISTA_SEMILLA}</span>
                      {!esSpecialist && (
                        <span className="text-leyenda text-tinta-2 tabular-nums">40%</span>
                      )}
                    </div>
                  ) : (
                    <div className="v-noscroll flex items-center gap-1.5 overflow-x-auto">
                      {estilistas.map((est) => {
                        const activa = estilistaId === est.id;
                        const pctLabel = obtenerEtiquetaComisionEstilista(est.id);
                        return (
                          <button
                            key={est.id}
                            type="button"
                            aria-pressed={activa}
                            onClick={() => cambiarEstilista(est.id)}
                            className={claseChipEspecialista(activa)}
                          >
                            {activa && (
                              <Check size={14} aria-hidden="true" className="shrink-0 text-tinta" />
                            )}
                            <span className="truncate max-w-[110px]">{est.nombre}</span>
                            {!esSpecialist && (
                              <span className="text-leyenda text-tinta-2 tabular-nums">
                                {pctLabel}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2. Tipo de cliente */}
                <div ref={selectorClienteRef} className="min-w-0 relative">
                  <div className="h-5 mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="atencion-tipo-cliente" className="text-etiqueta text-tinta">
                      Tipo de cliente
                    </label>
                    <Link
                      href="/clientas/nueva"
                      className="min-h-[44px] -my-3 px-1 inline-flex items-center text-etiqueta font-semibold text-tinta underline underline-offset-[3px]"
                    >
                      + Nuevo
                    </Link>
                  </div>

                  <button
                    id="atencion-tipo-cliente"
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={selectorClienteAbierto}
                    onClick={() => setSelectorClienteAbierto((v) => !v)}
                    className="w-full h-12 sm:h-11 px-3.5 rounded-control bg-lienzo border border-borde-control text-cuerpo text-tinta flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-neutro"
                  >
                    <span className="truncate">
                      {!modoClientaRapida && clientaSeleccionada
                        ? clientaSeleccionada.nombre
                        : 'Cliente directo'}
                    </span>
                    <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-tinta-2" />
                  </button>

                  {selectorClienteAbierto && (
                    <div className="absolute left-0 right-0 sm:min-w-[280px] mt-1.5 rounded-tarjeta border border-borde bg-lienzo shadow-flotante z-30 p-2 space-y-1.5">
                      {todasClientas.length > 0 && (
                        <div className="relative">
                          <Search
                            size={16}
                            aria-hidden="true"
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-tinta-2 pointer-events-none"
                          />
                          <input
                            id="atencion-buscar-cliente"
                            type="search"
                            value={busquedaCliente}
                            onChange={(e) => setBusquedaCliente(e.target.value)}
                            placeholder={`Buscar entre ${contarConPlural(
                              todasClientas.length,
                              'cliente',
                              'clientes'
                            )}…`}
                            aria-label="Buscar cliente por nombre o teléfono"
                            className={`${CLASE_CAMPO} min-w-0 pl-9 pr-9`}
                          />
                          {busquedaCliente && (
                            <button
                              type="button"
                              onClick={() => setBusquedaCliente('')}
                              aria-label="Limpiar búsqueda de cliente"
                              className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-control inline-flex items-center justify-center text-tinta-2 hover:text-tinta hover:bg-neutro cursor-pointer"
                            >
                              <X size={15} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}

                      <div
                        role="listbox"
                        aria-label="Tipo de cliente"
                        className="max-h-56 overflow-y-auto divide-y divide-borde"
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={modoClientaRapida || !clientaSeleccionada}
                          onClick={() => activarClientaRapida(busquedaCliente)}
                          className={`w-full min-h-[44px] px-3 py-2 rounded-control text-left text-secundario flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            modoClientaRapida || !clientaSeleccionada
                              ? 'bg-neutro text-tinta font-semibold'
                              : 'bg-lienzo hover:bg-bento text-tinta font-medium'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            {(modoClientaRapida || !clientaSeleccionada) && (
                              <Check size={15} aria-hidden="true" className="shrink-0" />
                            )}
                            <span className="truncate">
                              {busquedaCliente.trim()
                                ? `Cliente directo: "${busquedaCliente.trim()}"`
                                : 'Cliente directo'}
                            </span>
                          </span>
                        </button>

                        {clientasFiltradas.slice(0, 40).map((c) => {
                          const seleccionada =
                            !modoClientaRapida && clientaSeleccionada?.id === c.id;
                          const texturaBadge = hairClinical.packActivo
                            ? c.tipoRizoPrincipal ||
                              (seleccionada ? consultaVigente?.tipoRizoPrincipal : undefined)
                            : undefined;

                          return (
                            <button
                              key={c.id}
                              type="button"
                              role="option"
                              aria-selected={seleccionada}
                              onClick={() => elegirClientaExistente(c)}
                              className={`w-full min-h-[44px] px-3 py-2 text-left text-secundario flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                seleccionada
                                  ? 'bg-neutro text-tinta font-semibold'
                                  : 'bg-lienzo hover:bg-bento text-tinta'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                {seleccionada && (
                                  <Check size={15} aria-hidden="true" className="shrink-0" />
                                )}
                                <span className="truncate">{c.nombre}</span>
                                {texturaBadge && (
                                  <span className="px-1.5 py-0.5 rounded-control font-mono text-leyenda bg-neutro text-tinta-2 shrink-0">
                                    {texturaBadge}
                                  </span>
                                )}
                              </span>
                              {c.telefono && (
                                <span className="text-leyenda text-tinta-2 tabular-nums shrink-0">
                                  {c.telefono}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Nombre (opcional) */}
                <div className="min-w-0">
                  <div className="h-5 mb-1.5 flex items-center">
                    <label htmlFor="atencion-nombre-rapido" className="text-etiqueta text-tinta">
                      Nombre (opcional)
                    </label>
                  </div>
                  <input
                    id="atencion-nombre-rapido"
                    type="text"
                    value={nombreClientaTexto}
                    onChange={(e) => {
                      const valor = e.target.value;
                      setNombreClientaTexto(valor);
                      if (
                        clientaSeleccionada &&
                        valor.trim() !== clientaSeleccionada.nombre.trim()
                      ) {
                        setClientaSeleccionada(null);
                        setModoClientaRapida(true);
                        setConsultaVigente(null);
                      }
                    }}
                    placeholder="Ej. Valentina Rojas"
                    className={`${CLASE_CAMPO} min-w-0`}
                  />
                </div>

                {/* 4. WhatsApp (opcional) */}
                <div className="min-w-0">
                  <div className="h-5 mb-1.5 flex items-center">
                    <label htmlFor="atencion-whatsapp-rapido" className="text-etiqueta text-tinta">
                      WhatsApp (opcional)
                    </label>
                  </div>
                  <input
                    id="atencion-whatsapp-rapido"
                    type="tel"
                    value={telefonoClientaTexto}
                    onChange={(e) => setTelefonoClientaTexto(e.target.value)}
                    placeholder="+57 300 123 4567"
                    className={`${CLASE_CAMPO} min-w-0 tabular-nums`}
                  />
                </div>
              </div>
            </section>

            {/* ── LAYOUT PRINCIPAL DE 2 COLUMNAS ─────────────────────────── */}
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px] gap-5 items-start">
              <div className="space-y-4 min-w-0">
                {/* ── BLOQUE 1 · 1. Procedimiento o servicio ─────────────── */}
                <section className="bg-bento border border-borde rounded-bento p-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 mb-3">
                    <h2 className={`${CLASE_TITULO_SECCION} shrink-0`}>
                      1. Procedimiento o servicio
                    </h2>

                    <FilterBar
                      compacta
                      busqueda={busquedaServicio}
                      onBusquedaChange={setBusquedaServicio}
                      placeholder="Buscar servicio…"
                      etiquetaBusqueda="Buscar servicio"
                      categorias={
                        categoriasServicio.length > 1 ? opcionesCategoriaServicio : undefined
                      }
                      categoriaActiva={categoriaFiltroEfectiva}
                      onCategoriaChange={setCategoriaServicioFiltro}
                      etiquetaCategorias="Categorías de servicio"
                    />
                  </div>

                  {serviciosVisibles.length === 0 ? (
                    <div className="p-4 rounded-tarjeta bg-lienzo border border-borde text-center space-y-3">
                      <p className="m-0 text-secundario text-tinta">
                        Ningún servicio coincide con el filtro actual.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setBusquedaServicio('');
                          setCategoriaServicioFiltro('todas');
                        }}
                        className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                      >
                        Mostrar todos los servicios
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {serviciosVisibles.map((srv) => {
                        const active = servicioActual?.id === srv.id;
                        const plant = plantillasPorServicio[srv.id];
                        const semSrv = obtenerSemillaServicio(srv);
                        const especialidadSrv = especialidadDeServicio(srv, {
                          vertical: verticalEfectiva,
                        });
                        const srvUsaSinBascula =
                          permiteDosificacionQuimica({
                            especialidadServicio: especialidadSrv,
                            contexto: contextoEspecialidades,
                          }) && esModoSinBasculaServicio(srv, plant ?? null, especialidadSrv);
                        const baseRef = plant
                          ? plant.precioBase
                          : precioBaseSugeridoPorServicio(srv);
                        const gramosPlant = (plant?.consumo as ConsumoPlantillaInput | undefined)
                          ?.gramosTinteBase;
                        const gramosBaseSrv = srvUsaSinBascula
                          ? typeof gramosPlant === 'number'
                            ? Math.max(0, gramosPlant)
                            : gramosBaseSugeridosPorServicio(srv)
                          : 0;
                        const sufijoUnidadSrv = semSrv.unidadFisica === 'onza_30ml' ? 'ml' : 'g';

                        return (
                          <button
                            key={srv.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => seleccionarServicio(srv)}
                            className={`bg-lienzo rounded-tarjeta p-3.5 text-tinta text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-2 border-tinta'
                                : 'border border-borde hover:border-borde-control'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="inline-flex items-start gap-1.5 min-w-0 text-titulo-tarjeta font-semibold text-tinta">
                                {active && (
                                  <Check
                                    size={16}
                                    strokeWidth={2.5}
                                    aria-hidden="true"
                                    className="shrink-0 mt-0.5 text-tinta"
                                  />
                                )}
                                <span className="leading-snug">{srv.nombre}</span>
                              </span>
                              <span className="text-titulo-tarjeta font-semibold tabular-nums shrink-0 text-tinta text-right">
                                {formatearPrecioCop(baseRef)}
                              </span>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span
                                className={`text-leyenda text-tinta-2 tabular-nums whitespace-nowrap ${
                                  srvUsaSinBascula ? 'font-mono' : ''
                                }`}
                              >
                                {srvUsaSinBascula
                                  ? `${gramosBaseSrv} ${sufijoUnidadSrv} base`
                                  : srv.duracionMinutos
                                    ? `${srv.duracionMinutos} min`
                                    : 'Tarifa base'}
                              </span>

                              {srvUsaSinBascula && (
                                <ChipAire
                                  tono="neutro-tinta"
                                  icono={FlaskConical}
                                  className="whitespace-nowrap"
                                >
                                  Dosificación {sufijoUnidadSrv}
                                </ChipAire>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* ── BLOQUE 2 · 2. Variables capilares ──────────────────── */}
                {tieneVariablesCapilaresActivas && (
                  <section className="bg-bento border border-borde rounded-bento p-4 space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className={CLASE_TITULO_SECCION}>2. Variables capilares</h2>
                      <span className="text-secundario text-tinta-2">
                        Ajusta dosis y tarifa en vivo
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Longitud (2 × 2) */}
                      <div className="bg-lienzo border border-borde rounded-tarjeta p-3 flex flex-col justify-between">
                        <span className="block text-etiqueta text-tinta mb-2">Longitud</span>
                        <div role="group" aria-label="Longitud" className="grid grid-cols-2 gap-1.5">
                          {CATALOGO_VARIABLES.largo.map((item) => {
                            const active = variablesEfectivas.largo?.valor === item.valor;
                            const deltaCop = calcularMontoImpactoVariable(
                              precioBaseActual,
                              ajustesActivos?.largo?.[item.valor]
                            );
                            const factor = factoresConsumoActivos.largo[item.valor] ?? 1;
                            return (
                              <button
                                key={item.valor}
                                type="button"
                                title={item.guia}
                                onClick={() =>
                                  setManuales((prev) => ({ ...prev, largo: item.valor }))
                                }
                                aria-pressed={active}
                                className={claseOpcionVariable(active)}
                              >
                                <div className="text-etiqueta leading-tight whitespace-nowrap truncate">
                                  {item.etiqueta}
                                </div>
                                <div className="mt-0.5 text-leyenda tabular-nums text-tinta-2 whitespace-nowrap">
                                  {formatearMontoCortoCop(deltaCop)} · {factor}x
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Densidad (3 columnas horizontales) */}
                      <div className="bg-lienzo border border-borde rounded-tarjeta p-3 flex flex-col justify-between">
                        <span className="block text-etiqueta text-tinta mb-2">Densidad</span>
                        <div role="group" aria-label="Densidad" className="grid grid-cols-3 gap-1.5">
                          {CATALOGO_VARIABLES.densidad.map((item) => {
                            const active = variablesEfectivas.densidad?.valor === item.valor;
                            const deltaCop = calcularMontoImpactoVariable(
                              precioBaseActual,
                              ajustesActivos?.densidad?.[item.valor]
                            );
                            const factor = factoresConsumoActivos.densidad[item.valor] ?? 1;
                            return (
                              <button
                                key={item.valor}
                                type="button"
                                title={item.guia}
                                onClick={() =>
                                  setManuales((prev) => ({ ...prev, densidad: item.valor }))
                                }
                                aria-pressed={active}
                                className={claseOpcionVariable(active)}
                              >
                                <div className="text-etiqueta leading-tight whitespace-nowrap truncate">
                                  {item.etiqueta}
                                </div>
                                <div className="mt-0.5 text-leyenda tabular-nums text-tinta-2 whitespace-nowrap">
                                  {formatearMontoCortoCop(deltaCop)} · {factor}x
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Porosidad (3 columnas horizontales) */}
                      <div className="bg-lienzo border border-borde rounded-tarjeta p-3 flex flex-col justify-between">
                        <span className="block text-etiqueta text-tinta mb-2">Porosidad</span>
                        <div role="group" aria-label="Porosidad" className="grid grid-cols-3 gap-1.5">
                          {CATALOGO_VARIABLES.estado.map((item) => {
                            const active = variablesEfectivas.estado?.valor === item.valor;
                            const deltaCop = calcularMontoImpactoVariable(
                              precioBaseActual,
                              ajustesActivos?.estado?.[item.valor]
                            );
                            const tagAditivo =
                              item.valor === 'sensibilizada'
                                ? '+Plex'
                                : item.valor === 'procesada'
                                  ? 'Sellante'
                                  : '1.0x';
                            return (
                              <button
                                key={item.valor}
                                type="button"
                                title={item.guia}
                                onClick={() =>
                                  setManuales((prev) => ({ ...prev, estado: item.valor }))
                                }
                                aria-pressed={active}
                                className={claseOpcionVariable(active)}
                              >
                                <div className="text-etiqueta leading-tight whitespace-nowrap truncate">
                                  {ETIQUETA_ESTADO_COMPACTA[item.valor]}
                                </div>
                                <div className="mt-0.5 text-leyenda tabular-nums text-tinta-2 whitespace-nowrap">
                                  {formatearMontoCortoCop(deltaCop)} · {tagAditivo}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Porcentaje de canas (2 × 2 sin partir porcentajes) */}
                      <div className="bg-lienzo border border-borde rounded-tarjeta p-3 flex flex-col justify-between gap-2">
                        <span className="block text-etiqueta text-tinta">Porcentaje de canas</span>

                        {derivacion.canasPorPrecisar && (
                          <div className="p-2.5 rounded-control bg-bento border border-borde">
                            <SelectorTramoCanas
                              valor={
                                desempateCanas === '50_75'
                                  ? PORCENTAJE_CANAS_POR_TRAMO.entre_50_75
                                  : desempateCanas === '75_100'
                                    ? PORCENTAJE_CANAS_POR_TRAMO.mas_75
                                    : null
                              }
                              onChange={(v) => {
                                const tramo =
                                  v === PORCENTAJE_CANAS_POR_TRAMO.mas_75 ? '75_100' : '50_75';
                                setDesempateCanas(tramo);
                                setManuales((prev) => ({ ...prev, canas: tramo }));
                              }}
                            />
                          </div>
                        )}

                        <div
                          role="group"
                          aria-label="Porcentaje de canas"
                          className="grid grid-cols-2 gap-1.5"
                        >
                          {CATALOGO_VARIABLES.canas.map((item) => {
                            const active = variablesEfectivas.canas?.valor === item.valor;
                            const deltaCop = calcularMontoImpactoVariable(
                              precioBaseActual,
                              ajustesActivos?.canas?.[item.valor]
                            );
                            const factor = factoresConsumoActivos.canas[item.valor] ?? 1;
                            const etiquetaCompacta = item.etiqueta.replace(' %', '%');
                            return (
                              <button
                                key={item.valor}
                                type="button"
                                title={item.guia}
                                onClick={() => {
                                  if (item.valor === '50_75' || item.valor === '75_100') {
                                    setDesempateCanas(item.valor);
                                  }
                                  setManuales((prev) => ({ ...prev, canas: item.valor }));
                                }}
                                aria-pressed={active}
                                className={claseOpcionVariable(active)}
                              >
                                <div className="text-etiqueta leading-tight tabular-nums whitespace-nowrap">
                                  {etiquetaCompacta}
                                </div>
                                <div className="mt-0.5 text-leyenda tabular-nums text-tinta-2 whitespace-nowrap">
                                  {formatearMontoCortoCop(deltaCop)} · {factor}x
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Control preventivo de colorimetría (fila horizontal de chips) */}
                    <div className="pt-3 border-t border-borde space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-etiqueta text-tinta mr-1">Control preventivo:</span>

                        <button
                          type="button"
                          aria-pressed={hennaActiva}
                          onClick={() => {
                            setSospechaHennaSilla((v) => !v);
                            if (sospechaHennaSilla) setPruebaMechonSuperada(false);
                          }}
                          className={claseChipRiesgo(hennaActiva)}
                        >
                          <TriangleAlert
                            size={14}
                            aria-hidden="true"
                            className={`shrink-0 ${hennaActiva ? 'text-aviso' : 'text-tinta-2'}`}
                          />
                          <span>Henna o sales metálicas</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={elasticidadActiva}
                          onClick={() => {
                            setElasticidadBajaSilla((v) => !v);
                            if (elasticidadBajaSilla) setPruebaMechonSuperada(false);
                          }}
                          className={claseChipRiesgo(elasticidadActiva)}
                        >
                          <TriangleAlert
                            size={14}
                            aria-hidden="true"
                            className={`shrink-0 ${elasticidadActiva ? 'text-aviso' : 'text-tinta-2'}`}
                          />
                          <span>Elasticidad baja</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={cueroIrritadoActivo}
                          onClick={() => {
                            setCueroIrritadoSilla((v) => !v);
                            if (cueroIrritadoSilla) setPruebaMechonSuperada(false);
                          }}
                          className={claseChipRiesgo(cueroIrritadoActivo)}
                        >
                          <TriangleAlert
                            size={14}
                            aria-hidden="true"
                            className={`shrink-0 ${cueroIrritadoActivo ? 'text-aviso' : 'text-tinta-2'}`}
                          />
                          <span>Cuero cabelludo irritado</span>
                        </button>
                      </div>

                      {hayGuardarrailesActivos && (
                        <div
                          className={`rounded-tarjeta p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            pruebaMechonSuperada && !bloqueoServicioSeleccionado
                              ? 'bg-exito-50 text-exito'
                              : 'bg-aviso-50 text-aviso'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {pruebaMechonSuperada && !bloqueoServicioSeleccionado ? (
                              <CircleCheck size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                            ) : (
                              <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                            )}
                            <div>
                              <p className="m-0 text-secundario font-semibold">
                                {bloqueoServicioSeleccionado
                                  ? bloqueoServicioSeleccionado.titulo
                                  : pruebaMechonSuperada
                                    ? 'Prueba de mechón registrada y superada en silla'
                                    : 'Protocolo preventivo activo en servicio químico'}
                              </p>
                              <p className="m-0 mt-0.5 text-secundario">
                                {bloqueoServicioSeleccionado
                                  ? bloqueoServicioSeleccionado.mensaje
                                  : pruebaMechonSuperada
                                    ? 'Resistencia elástica y térmica validada antes de aplicar fórmula.'
                                    : 'Valida resistencia térmica y elástica con prueba de mechón y aditivo Plex.'}
                              </p>
                            </div>
                          </div>

                          {bloqueoServicioSeleccionado?.codigo !== 'cuero_lesionado' &&
                            bloqueoServicioSeleccionado?.codigo !== 'bandera_medica' && (
                              <button
                                type="button"
                                aria-pressed={pruebaMechonSuperada}
                                onClick={() => setPruebaMechonSuperada((v) => !v)}
                                className={`inline-flex items-center justify-center gap-2 min-h-[44px] h-10 px-3 rounded-control border bg-lienzo text-etiqueta font-semibold shrink-0 cursor-pointer transition-colors duration-150 ${
                                  pruebaMechonSuperada
                                    ? 'border-exito text-exito'
                                    : 'border-borde-control text-tinta hover:bg-bento'
                                }`}
                              >
                                {pruebaMechonSuperada ? (
                                  <CircleCheck size={15} aria-hidden="true" />
                                ) : (
                                  <ShieldCheck size={15} aria-hidden="true" />
                                )}
                                <span>Prueba de mechón superada</span>
                              </button>
                            )}
                        </div>
                      )}

                      {!hayGuardarrailesActivos && avisosEstandar.length > 0 && (
                        <ul className="m-0 p-0 list-none space-y-2">
                          {avisosEstandar.map((av) => (
                            <li key={av.codigo} className={CLASE_AVISO}>
                              <TriangleAlert size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
                              <span>{av.mensaje}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </section>
                )}
              </div>

              {/* ══════════════════════════════════════════════════════════════
                  COLUMNA DERECHA FIJA (390 px): PANEL ÚNICO DE RESUMEN + FÓRMULA
                 ══════════════════════════════════════════════════════════════ */}
              <div className="xl:sticky xl:top-20 min-w-0">
                <PanelTicketAtencion
                  pestana={pestanaTicket}
                  onPestanaChange={setPestanaTicket}
                  usaDosificacionQuimica={usaSinBasculaActual}
                  tieneVariablesCapilaresActivas={tieneVariablesCapilaresActivas}
                  esSpecialist={esSpecialist}
                  nombreServicio={servicioActual?.nombre ?? 'Servicio'}
                  resumenSubtitulo={
                    tieneVariablesCapilaresActivas
                      ? resumenVariablesTicket
                      : categoriaServicioTicket
                  }
                  precioBaseActual={precioBaseActual}
                  precioCalculadoRef={calculoPrecio?.precioCalculado ?? 45000}
                  precioCotizadoFinal={precioCotizadoFinal}
                  recargosDiagnosticoCop={recargosDiagnosticoCop}
                  mostrarAjusteComercial={mostrarAjusteComercial}
                  onToggleAjusteComercial={() => setMostrarAjusteComercial((v) => !v)}
                  ajustePorcentaje={ajustePorcentaje}
                  onAjustePorcentajeChange={setAjustePorcentaje}
                  modoPrecioManual={modoPrecioManual}
                  onToggleModoPrecioManual={() => {
                    setModoPrecioManual((v) => !v);
                    if (modoPrecioManual) setPrecioManualTexto('');
                  }}
                  precioManualTexto={precioManualTexto}
                  onPrecioManualChange={setPrecioManualTexto}
                  motivoManual={motivoManual}
                  onMotivoManualChange={setMotivoManual}
                  gramosTinteEnteros={gramosFormulaEnteros}
                  unidadFormula={unidadFormula}
                  mlOxidante={
                    semillaActual.ratioPeroxido > 0 ? calculoCosto.mlOxidanteRedondeado : null
                  }
                  lineasFormula={lineasFormula}
                  deltaGramosSilla={deltaGramosSilla}
                  onRestarCincoGramos={() =>
                    setDeltaGramosSilla((prev) =>
                      Math.max(5 - Math.round(calculoCostoTeorico.gramosTinte), prev - 5)
                    )
                  }
                  onSumarCincoGramos={() => setDeltaGramosSilla((prev) => prev + 5)}
                  onRestablecerGramos={() => setDeltaGramosSilla(0)}
                  onCopiarFormula={copiarFormula}
                  resumenSubtotalesQuimica={resumenSubtotalesQuimica}
                  nombreEspecialista={estSeleccionadaObj?.nombre ?? NOMBRE_ESPECIALISTA_SEMILLA}
                  etiquetaPctEspecialista={etiquetaPctEstilistaActiva}
                  comisionCop={calculoComision.comision}
                  costoInsumosEfectivo={costoInsumosEfectivo}
                  usaCostoMedido={usaCostoMedido}
                  margenSalonCop={calculoComision.margenSalon}
                  margenPctEntero={margenPctEntero}
                  esRentabilidadOptima={esRentabilidadOptima}
                  tarifaSugeridaTicket={tarifaSugeridaTicket}
                  etiquetaInsumosSinQuimica="Insumos del servicio"
                  detalleMedicion={panelDetalleMedicion}
                  accionesPie={
                    <>
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => handleConfirmarCotizacion('whatsapp')}
                          disabled={guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)}
                          aria-disabled={
                            guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)
                          }
                          className={`bg-coral-600 hover:bg-coral-700 border border-coral-600 hover:border-coral-700 text-white text-boton h-12 min-h-[48px] px-4 rounded-control w-full font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors duration-150 ${CLASE_DESHABILITADO}`}
                        >
                          <MessageCircle size={18} aria-hidden="true" className="shrink-0" />
                          <span>
                            {guardandoModo === 'whatsapp'
                              ? 'Generando enlace…'
                              : 'Enviar por WhatsApp'}
                          </span>
                        </button>
                        <p className="m-0 text-leyenda text-tinta-2 text-center">
                          {esQuimicoActual
                            ? 'Envía cotización y enlace de consentimiento'
                            : 'Envía cotización y enlace de confirmación'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleConfirmarCotizacion('cierre')}
                        disabled={guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)}
                        aria-disabled={
                          guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)
                        }
                        className={`bg-lienzo hover:bg-bento border border-borde-control text-tinta text-boton h-11 min-h-[44px] px-4 rounded-control w-full font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors duration-150 ${CLASE_DESHABILITADO}`}
                      >
                        <CircleCheck size={18} aria-hidden="true" className="shrink-0" />
                        <span>
                          {guardandoModo === 'cierre' ? 'Guardando…' : 'Guardar en por cobrar'}
                        </span>
                      </button>
                    </>
                  }
                />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

/**
 * Esqueleto neutro de Atención mientras se sincroniza el estudio: sin
 * servicios semilla, sin ticket y sin textos de ninguna especialidad (#01).
 * El título solo aparece si la especialidad ya se conoce (caché de sesión).
 */
function EsqueletoAtencion({ titulo }: { titulo: string | null }) {
  return (
    <div aria-busy="true" data-testid="esqueleto-atencion">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
        <div>
          {titulo ? (
            <h1 className="m-0 text-titulo-pagina text-tinta">{titulo}</h1>
          ) : (
            <div className="skeleton-shimmer h-7 w-52 rounded-control" />
          )}
          <p className="m-0 text-secundario text-tinta-2 mt-1" role="status">
            Sincronizando estudio…
          </p>
        </div>
        <div className="skeleton-shimmer h-11 w-64 rounded-control self-start" />
      </div>

      <section className="bg-bento rounded-bento p-3 lg:p-4 border border-borde mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton-shimmer h-16 rounded-control" />
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px] gap-5 items-start">
        <div className="space-y-4">
          <section className="bg-bento rounded-bento p-4 border border-borde space-y-3">
            <div className="skeleton-shimmer h-8 rounded-control" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton-shimmer h-[72px] rounded-control" />
              ))}
            </div>
          </section>
        </div>
        <section className="bg-lienzo rounded-bento border border-borde p-4 lg:p-5 space-y-4">
          <div className="skeleton-shimmer h-4 w-28 rounded-control" />
          <div className="skeleton-shimmer h-9 w-40 rounded-control" />
          <div className="skeleton-shimmer h-28 rounded-control" />
          <div className="skeleton-shimmer h-12 rounded-control" />
        </section>
      </div>
    </div>
  );
}

export default function VelliVelvetStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-lienzo flex items-center justify-center font-sans text-secundario text-tinta-2">
          Cargando Veli…
        </div>
      }
    >
      <VelliWorkspaceInner />
    </Suspense>
  );
}
