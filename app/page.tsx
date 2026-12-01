'use client';

import React, { Suspense, useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  MessageCircle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Info,
  RotateCcw,
  FlaskConical,
  SlidersHorizontal,
  Package,
  Search,
  X,
} from 'lucide-react';
import type { Clienta, Consulta } from '@/lib/types';
import { getAllClientas, getConsultasByClienta, createClienta } from '@/lib/db';
import { getProfile } from '@/lib/profile';
import { getSuscripcionEfectiva } from '@/lib/subscription/estado';
import { diagnosticoDesdeConsulta, PORCENTAJE_CANAS_POR_TRAMO } from '@/lib/color/integracion';
import SelectorTramoCanas from '@/components/color/SelectorTramoCanas';
import ListaPorCobrar from '@/components/cotizador/ListaPorCobrar';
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

const PASOS_AJUSTE_COMERCIAL = [-15, -10, -5, 0, 5, 10, 15] as const;

const ETIQUETA_ESTADO_COMPACTA: Record<ValorEstadoFibra, string> = {
  sana: 'Baja (sana)',
  procesada: 'Media (porosa)',
  sensibilizada: 'Alta (sensibilizada)',
};

const ETIQUETA_LARGO_TICKET: Record<ValorLargo, string> = {
  corto: 'Corto',
  medio: 'Medio',
  largo: 'Largo',
  extra_largo: 'Extra largo',
};

const ETIQUETA_DENSIDAD_TICKET: Record<ValorDensidad, string> = {
  baja: 'Densidad baja',
  media: 'Densidad media',
  alta: 'Densidad alta',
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
  const [modoClientaRapida, setModoClientaRapida] = useState(false);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [consultaVigente, setConsultaVigente] = useState<Consulta | null>(null);
  const [nombreClientaTexto, setNombreClientaTexto] = useState('');
  const [telefonoClientaTexto, setTelefonoClientaTexto] = useState('');
  const [estilistaId, setEstilistaId] = useState('');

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
      } else if (listaClientas.length > 0) {
        setClientaSeleccionada(listaClientas[0]);
        setNombreClientaTexto(listaClientas[0].nombre);
        setTelefonoClientaTexto(listaClientas[0].telefono ?? '');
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
    setDetalleMedicionAbierto(true);
    setLineasConsumo((previas) => (previas.length > 0 ? previas : [nuevaLineaConsumo()]));
    window.setTimeout(() => {
      document
        .getElementById(ID_DETALLE_MEDICION_ATENCION)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }, []);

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

  const elegirClientaExistente = (c: Clienta) => {
    if (appointmentIdVinculada && clientaIdUrl && c.id !== clientaIdUrl) {
      setAppointmentIdVinculada(null);
    }
    setModoClientaRapida(false);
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

  const cabecera = (
    <VelvetTopHeader
      nombreSalon={nombreSalon}
      ciudadSalon={ciudadSalon}
      rolOrganizacion={orgActiva?.role}
      verticalOrganizacion={cargandoVertical ? undefined : verticalEfectiva}
      verticalesActivasOrganizacion={cargandoVertical ? undefined : verticalesActivas}
    />
  );

  if (!datosListos) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] text-[#111111] pb-12">
        {cabecera}
        <main className="max-w-7xl mx-auto px-4 lg:px-8 py-6">
          <EsqueletoAtencion
            titulo={cargandoVertical ? null : `Atención en ${etiquetaWorkspace.enMinuscula}`}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] pb-12">
      {cabecera}

      <main className="max-w-7xl mx-auto px-4 lg:px-8 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl lg:text-2xl font-bold text-[#111111] tracking-tight font-display">
              Atención en {etiquetaWorkspace.enMinuscula}
            </h1>
            {cargando && (
              <p className="text-xs text-[#52525B] mt-0.5">Sincronizando estudio…</p>
            )}
          </div>

          <div className="inline-flex flex-wrap bg-white p-1.5 rounded-xl border border-[#E4E4E7] self-start">
            <button
              type="button"
              onClick={() => setTab('cotizar')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                tab === 'cotizar'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#52525B] hover:text-[#111111]'
              }`}
            >
              Cotizar en {etiquetaWorkspace.enMinuscula}
            </button>
            <button
              type="button"
              onClick={() => setTab('cierre')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                tab === 'cierre'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#52525B] hover:text-[#111111]'
              }`}
            >
              Por cobrar
              <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-[#B45309] text-white font-bold tabular-nums">
                {porCobrarCount}
              </span>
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-5">
              {/* Guía de medición compacta (#26): abre el detalle real del ticket */}
              {!cargandoVertical && (
                <BarraGuiaMedicion
                  vertical={especialidadServicioActual}
                  onRegistrarMedicion={abrirRegistroMedicion}
                />
              )}

              {/* ── TARJETA 1: Cliente, especialista y servicio ───────── */}
              <section className="bg-white rounded-xl p-5 border border-[#E4E4E7]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h2 className="font-sans text-base font-bold tracking-tight text-[#111111]">
                    Cliente, especialista y servicio
                  </h2>
                  {appointmentIdVinculada && (
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-semibold text-[#111111]">
                      <span>Cita vinculada desde agenda</span>
                      <button
                        type="button"
                        onClick={() => setAppointmentIdVinculada(null)}
                        className="text-[11px] font-bold text-[#52525B] hover:text-[#111111] cursor-pointer"
                      >
                        Desvincular
                      </button>
                    </span>
                  )}
                  {pedidoVitrina && (
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-semibold text-[#111111]">
                      <span>
                        Solicitud de la vitrina{' '}
                        <span className="font-mono tabular-nums">
                          {pedidoVitrina.orderCode ?? ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPedidoVitrina(null)}
                        className="text-[11px] font-bold text-[#52525B] hover:text-[#111111] cursor-pointer"
                      >
                        Desvincular
                      </button>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                  {/* Columna A: CLIENTE */}
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                        Cliente en {etiquetaWorkspace.enMinuscula}
                      </label>
                      <Link
                        href="/clientas/nueva"
                        className="font-sans text-[11px] font-bold text-[#111111] hover:underline no-underline"
                      >
                        + Nuevo cliente
                      </Link>
                    </div>

                    {todasClientas.length > 0 && (
                      <div className="relative">
                        <Search
                          size={14}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A] pointer-events-none"
                        />
                        <input
                          type="search"
                          value={busquedaCliente}
                          onChange={(e) => setBusquedaCliente(e.target.value)}
                          placeholder={`Buscar entre ${contarConPlural(
                            todasClientas.length,
                            'cliente',
                            'clientes'
                          )}…`}
                          aria-label="Buscar cliente por nombre o teléfono"
                          className="w-full min-w-0 min-h-[40px] pl-8 pr-8 py-1.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] font-sans text-xs text-[#111111] placeholder-[#71717A] outline-none focus:bg-white focus:border-[#111111]"
                        />
                        {busquedaCliente && (
                          <button
                            type="button"
                            onClick={() => setBusquedaCliente('')}
                            aria-label="Limpiar búsqueda de cliente"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#111111] cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    )}

                    {busquedaCliente.trim() ? (
                      <div className="rounded-lg border border-[#E4E4E7] bg-white max-h-48 overflow-y-auto divide-y divide-[#F4F4F5]">
                        {clientasFiltradas.slice(0, 30).map((c) => {
                          const seleccionada =
                            !modoClientaRapida && clientaSeleccionada?.id === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => elegirClientaExistente(c)}
                              className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                seleccionada
                                  ? 'bg-[#111111] text-white font-semibold'
                                  : 'bg-white hover:bg-[#FAFAFA] text-[#111111]'
                              }`}
                            >
                              <span className="truncate font-medium">{c.nombre}</span>
                              {c.telefono && (
                                <span
                                  className={`font-mono text-[11px] tabular-nums shrink-0 ${
                                    seleccionada ? 'text-[#E4E4E7]' : 'text-[#71717A]'
                                  }`}
                                >
                                  {c.telefono}
                                </span>
                              )}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => activarClientaRapida(busquedaCliente)}
                          className="w-full px-3 py-2 text-left text-xs font-semibold text-[#52525B] hover:text-[#111111] hover:bg-[#FAFAFA] cursor-pointer"
                        >
                          Atender sin ficha como &ldquo;{busquedaCliente.trim()}&rdquo;
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {todasClientas.slice(0, 5).map((c) => {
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
                              onClick={() => elegirClientaExistente(c)}
                              className={`px-3 py-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                                seleccionada
                                  ? 'bg-[#111111] text-white border-[#111111]'
                                  : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                              }`}
                            >
                              <span className="truncate max-w-[140px]">{c.nombre}</span>
                              {texturaBadge && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                                    seleccionada
                                      ? 'bg-white/20 text-white'
                                      : 'bg-[#E4E4E7]/80 text-[#52525B]'
                                  }`}
                                >
                                  {texturaBadge}
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {!modoClientaRapida &&
                          clientaSeleccionada &&
                          !todasClientas
                            .slice(0, 5)
                            .some((c) => c.id === clientaSeleccionada.id) && (
                            <button
                              type="button"
                              onClick={() => elegirClientaExistente(clientaSeleccionada)}
                              className="px-3 py-2 rounded-lg text-xs font-semibold border bg-[#111111] text-white border-[#111111] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="truncate max-w-[140px]">
                                {clientaSeleccionada.nombre}
                              </span>
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() => activarClientaRapida()}
                          className={`px-3 py-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                            modoClientaRapida || todasClientas.length === 0
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                          }`}
                        >
                          <span>
                            {todasClientas.length === 0
                              ? 'Cliente directo'
                              : 'Atención sin ficha'}
                          </span>
                        </button>
                      </div>
                    )}

                    {(modoClientaRapida || todasClientas.length === 0) && (
                      <div className="pt-1 grid grid-cols-1 gap-2">
                        <input
                          type="text"
                          value={nombreClientaTexto}
                          onChange={(e) => setNombreClientaTexto(e.target.value)}
                          placeholder="Nombre del cliente (opcional)"
                          className="w-full min-w-0 min-h-[40px] px-3 py-2 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] font-sans text-xs font-medium text-[#111111] placeholder-[#71717A] outline-none focus:bg-white focus:border-[#111111]"
                        />
                        <input
                          type="tel"
                          value={telefonoClientaTexto}
                          onChange={(e) => setTelefonoClientaTexto(e.target.value)}
                          placeholder="WhatsApp (opcional)"
                          className="w-full min-w-0 min-h-[40px] px-3 py-2 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] font-sans text-xs font-medium text-[#111111] placeholder-[#71717A] outline-none focus:bg-white focus:border-[#111111] tabular-nums"
                        />
                      </div>
                    )}
                  </div>

                  {/* Columna B: ESPECIALISTA */}
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <label className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                        Especialista
                      </label>
                      {!esSpecialist && (
                        <Link
                          href="/configuracion/precios"
                          className="font-sans text-[11px] font-bold text-[#52525B] hover:text-[#111111] no-underline"
                        >
                          Equipo
                        </Link>
                      )}
                    </div>

                    {estilistas.length === 0 ? (
                      <div className="px-3 py-2 rounded-lg bg-[#F4F4F5] text-[#111111] border border-[#E4E4E7] inline-flex items-center gap-1.5 text-xs font-semibold">
                        <span>{NOMBRE_ESPECIALISTA_SEMILLA}</span>
                        {!esSpecialist && (
                          <span className="font-mono text-[11px] bg-white border border-[#E4E4E7] text-[#52525B] px-1.5 py-0.5 rounded-md tabular-nums">
                            40%
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {estilistas.map((est) => {
                          const activa = estilistaId === est.id;
                          const pctLabel = obtenerEtiquetaComisionEstilista(est.id);
                          return (
                            <button
                              key={est.id}
                              type="button"
                              onClick={() => cambiarEstilista(est.id)}
                              className={`px-3 py-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                                activa
                                  ? 'bg-[#111111] text-white border-[#111111]'
                                  : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                              }`}
                            >
                              <span>{est.nombre}</span>
                              {!esSpecialist && (
                                <span
                                  className={`font-mono text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                                    activa
                                      ? 'bg-white/20 text-white'
                                      : 'bg-[#E4E4E7]/80 text-[#52525B]'
                                  }`}
                                >
                                  {pctLabel}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Fila Inferior: PROCEDIMIENTO / SERVICIO */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                      Procedimiento o servicio
                    </label>
                    <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                      {serviciosVisibles.length} de {servicios.length}
                    </span>
                  </div>

                  <FilterBar
                    busqueda={busquedaServicio}
                    onBusquedaChange={setBusquedaServicio}
                    placeholder="Buscar servicio o categoría…"
                    etiquetaBusqueda="Buscar servicio"
                    categorias={categoriasServicio.length > 1 ? opcionesCategoriaServicio : undefined}
                    categoriaActiva={categoriaFiltroEfectiva}
                    onCategoriaChange={setCategoriaServicioFiltro}
                    etiquetaCategorias="Categorías de servicio"
                  />

                  {serviciosVisibles.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-center space-y-2">
                      <p className="m-0 text-xs text-[#52525B]">
                        Ningún servicio coincide con el filtro actual.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setBusquedaServicio('');
                          setCategoriaServicioFiltro('todas');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-semibold text-[#111111] cursor-pointer"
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
                            onClick={() => seleccionarServicio(srv)}
                            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-sans font-bold text-sm leading-snug">
                                {srv.nombre}
                              </span>
                              <span
                                className={`font-sans text-sm font-bold tabular-nums shrink-0 ${
                                  active ? 'text-white' : 'text-[#111111]'
                                }`}
                              >
                                {formatearPrecioCop(baseRef)}
                              </span>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  active ? 'text-[#E4E4E7]' : 'text-[#52525B]'
                                }`}
                              >
                                {srvUsaSinBascula
                                  ? `${gramosBaseSrv}${sufijoUnidadSrv} base`
                                  : srv.duracionMinutos
                                    ? `${srv.duracionMinutos} min`
                                    : 'Tarifa base'}
                              </span>

                              {srvUsaSinBascula && (
                                <span
                                  className={`px-2 py-0.5 rounded-md font-sans text-[10px] font-bold ${
                                    active
                                      ? 'bg-white/15 text-[#E4E4E7]'
                                      : 'bg-[#F4F4F5] text-[#52525B]'
                                  }`}
                                >
                                  Dosificación {sufijoUnidadSrv}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* ── TARJETA 2: Variables capilares (solo cuando el servicio activo usa variables capilares) ── */}
              {tieneVariablesCapilaresActivas && (
                <section className="bg-white rounded-xl p-5 border border-[#E4E4E7] space-y-4">
                  <div>
                    <h2 className="font-sans text-base font-bold tracking-tight text-[#111111]">
                      Variables capilares
                    </h2>
                    <p className="font-sans text-xs text-[#52525B] mt-0.5">
                      Ajusta gramos, mililitros y tarifa según el cabello
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    {/* Longitud */}
                    <div>
                      <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                        Longitud
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                              onClick={() =>
                                setManuales((prev) => ({ ...prev, largo: item.valor }))
                              }
                              className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all text-left cursor-pointer ${
                                active
                                  ? 'bg-[#111111] text-white border-[#111111]'
                                  : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                              }`}
                            >
                              <div className="font-bold leading-tight truncate">
                                {item.etiqueta}
                              </div>
                              <div
                                className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                  active ? 'text-[#E4E4E7]' : 'text-[#52525B]'
                                }`}
                              >
                                {formatearMontoCortoCop(deltaCop)} · {factor}x
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Densidad */}
                    <div>
                      <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                        Densidad
                      </label>
                      <div className="grid grid-cols-3 gap-2">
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
                              onClick={() =>
                                setManuales((prev) => ({ ...prev, densidad: item.valor }))
                              }
                              className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all text-left cursor-pointer min-w-0 ${
                                active
                                  ? 'bg-[#111111] text-white border-[#111111]'
                                  : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                              }`}
                            >
                              <div className="font-bold leading-tight truncate">{item.etiqueta}</div>
                              <div
                                className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                  active ? 'text-[#E4E4E7]' : 'text-[#52525B]'
                                }`}
                              >
                                {formatearMontoCortoCop(deltaCop)} · {factor}x
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Porosidad */}
                    <div>
                      <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                        Porosidad
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                              onClick={() =>
                                setManuales((prev) => ({ ...prev, estado: item.valor }))
                              }
                              className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all text-left cursor-pointer min-w-0 ${
                                active
                                  ? 'bg-[#111111] text-white border-[#111111]'
                                  : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                              }`}
                            >
                              <div className="font-bold leading-tight truncate">
                                {ETIQUETA_ESTADO_COMPACTA[item.valor]}
                              </div>
                              <div
                                className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                  active ? 'text-[#E4E4E7]' : 'text-[#52525B]'
                                }`}
                              >
                                {formatearMontoCortoCop(deltaCop)} · {tagAditivo}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Canas */}
                    <div>
                      <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                        Porcentaje de canas
                      </label>

                      {derivacion.canasPorPrecisar && (
                        <div className="mb-2.5 p-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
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

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {CATALOGO_VARIABLES.canas.map((item) => {
                          const active = variablesEfectivas.canas?.valor === item.valor;
                          const deltaCop = calcularMontoImpactoVariable(
                            precioBaseActual,
                            ajustesActivos?.canas?.[item.valor]
                          );
                          const factor = factoresConsumoActivos.canas[item.valor] ?? 1;
                          return (
                            <button
                              key={item.valor}
                              type="button"
                              onClick={() => {
                                if (item.valor === '50_75' || item.valor === '75_100') {
                                  setDesempateCanas(item.valor);
                                }
                                setManuales((prev) => ({ ...prev, canas: item.valor }));
                              }}
                              className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all text-left cursor-pointer tabular-nums ${
                                active
                                  ? 'bg-[#111111] text-white border-[#111111]'
                                  : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                              }`}
                            >
                              <div className="font-bold leading-tight">{item.etiqueta}</div>
                              <div
                                className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                  active ? 'text-[#E4E4E7]' : 'text-[#52525B]'
                                }`}
                              >
                                {formatearMontoCortoCop(deltaCop)} · {factor}x
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Control preventivo de colorimetría */}
                  <div className="pt-3 border-t border-[#E4E4E7] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                        Control preventivo de colorimetría
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSospechaHennaSilla((v) => !v);
                          if (sospechaHennaSilla) setPruebaMechonSuperada(false);
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all text-left flex items-center justify-between gap-1.5 cursor-pointer ${
                          hennaActiva
                            ? 'bg-[#FFFBEB] border-[#B45309] text-[#B45309]'
                            : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                        }`}
                      >
                        <span className="leading-snug">Henna o sales metálicas</span>
                        <ShieldAlert
                          size={14}
                          className={`shrink-0 ${hennaActiva ? 'text-[#B45309]' : 'text-[#71717A]'}`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setElasticidadBajaSilla((v) => !v);
                          if (elasticidadBajaSilla) setPruebaMechonSuperada(false);
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all text-left flex items-center justify-between gap-1.5 cursor-pointer ${
                          elasticidadActiva
                            ? 'bg-[#FFFBEB] border-[#B45309] text-[#B45309]'
                            : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                        }`}
                      >
                        <span className="leading-snug">Elasticidad baja</span>
                        <ShieldAlert
                          size={14}
                          className={`shrink-0 ${
                            elasticidadActiva ? 'text-[#B45309]' : 'text-[#71717A]'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCueroIrritadoSilla((v) => !v);
                          if (cueroIrritadoSilla) setPruebaMechonSuperada(false);
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all text-left flex items-center justify-between gap-1.5 cursor-pointer ${
                          cueroIrritadoActivo
                            ? 'bg-[#FFFBEB] border-[#B45309] text-[#B45309]'
                            : 'bg-[#FAFAFA] text-[#111111] border-[#E4E4E7] hover:bg-white'
                        }`}
                      >
                        <span className="leading-snug">Cuero cabelludo irritado</span>
                        <ShieldAlert
                          size={14}
                          className={`shrink-0 ${
                            cueroIrritadoActivo ? 'text-[#B45309]' : 'text-[#71717A]'
                          }`}
                        />
                      </button>
                    </div>

                    {hayGuardarrailesActivos && (
                      <div
                        className={`rounded-xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          pruebaMechonSuperada && !bloqueoServicioSeleccionado
                            ? 'bg-[#F0FDF4] border-[#15803D]/40'
                            : 'bg-[#FFFBEB] border-[#B45309]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          {pruebaMechonSuperada && !bloqueoServicioSeleccionado ? (
                            <ShieldCheck size={18} className="text-[#15803D] shrink-0 mt-0.5" />
                          ) : (
                            <ShieldAlert size={18} className="text-[#B45309] shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p className="font-sans text-xs font-bold text-[#111111]">
                              {bloqueoServicioSeleccionado
                                ? bloqueoServicioSeleccionado.titulo
                                : pruebaMechonSuperada
                                  ? 'Prueba de mechón registrada y superada en silla'
                                  : 'Protocolo preventivo activo en servicio químico'}
                            </p>
                            <p className="font-sans text-[11px] text-[#52525B] mt-0.5 leading-relaxed">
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
                              onClick={() => setPruebaMechonSuperada((v) => !v)}
                              className={`px-3.5 py-2 rounded-lg font-sans text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                                pruebaMechonSuperada
                                  ? 'bg-[#15803D] text-white'
                                  : 'bg-white border border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4]'
                              }`}
                            >
                              <ShieldCheck size={14} />
                              <span>Prueba de mechón superada</span>
                            </button>
                          )}
                      </div>
                    )}

                    {!hayGuardarrailesActivos && avisosEstandar.length > 0 && (
                      <div className="space-y-1.5">
                        {avisosEstandar.map((av) => (
                          <div
                            key={av.codigo}
                            className="px-3 py-2 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex items-center gap-2 text-[11px] text-[#52525B]"
                          >
                            <Info size={13} className="text-[#111111] shrink-0" />
                            <span>{av.mensaje}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* ══════════════════════════════════════════════════════════════
                COLUMNA DERECHA (5 cols): TICKET FINANCIERO BASE NEUTRA
               ══════════════════════════════════════════════════════════════ */}
            <div className="lg:col-span-5 lg:sticky lg:top-24">
              <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
                <div className="bg-[#FAFAFA] border-b border-[#E4E4E7] p-5 sm:p-6 text-[#111111]">
                  <span className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] block">
                    Total estimado
                  </span>

                  <div className="mt-2 flex items-end justify-between gap-3">
                    <div className="font-display text-3xl font-bold tabular-nums tracking-tight text-[#111111]">
                      {formatearPrecioCop(precioCotizadoFinal)}
                    </div>

                    <div className="text-right min-w-0">
                      <p className="font-sans text-xs font-bold text-[#111111] truncate">
                        {servicioActual?.nombre ?? 'Servicio'}
                      </p>
                      <p className="font-sans text-[11px] text-[#52525B] truncate mt-0.5">
                        {tieneVariablesCapilaresActivas
                          ? resumenVariablesTicket
                          : categoriaServicioTicket}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[#52525B]">
                      <span>Tarifa base del servicio</span>
                      <span className="font-semibold text-[#111111] tabular-nums">
                        {formatearPrecioCop(precioBaseActual)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[#52525B] gap-2">
                      <span className="inline-flex items-center gap-1.5 flex-wrap">
                        <span>
                          {tieneVariablesCapilaresActivas
                            ? 'Ajuste por variables (longitud y densidad)'
                            : 'Ajuste comercial'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setMostrarAjusteComercial((v) => !v)}
                          title="Ajuste comercial opcional"
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            mostrarAjusteComercial || ajustePorcentaje !== 0 || modoPrecioManual
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:text-[#111111]'
                          }`}
                        >
                          <SlidersHorizontal size={10} />
                          <span>%</span>
                        </button>
                      </span>
                      <span className="font-semibold text-[#111111] tabular-nums shrink-0">
                        {recargosDiagnosticoCop >= 0 ? '+' : '-'}
                        {formatearPrecioCop(Math.abs(recargosDiagnosticoCop))}
                      </span>
                    </div>

                    {mostrarAjusteComercial && (
                      <div className="pt-2 pb-2 px-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                            Ajuste comercial
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setModoPrecioManual((v) => !v);
                              if (modoPrecioManual) setPrecioManualTexto('');
                            }}
                            className="font-sans text-[11px] font-bold text-[#111111] hover:underline cursor-pointer"
                          >
                            {modoPrecioManual ? 'Usar porcentaje' : 'Valor manual'}
                          </button>
                        </div>

                        {!modoPrecioManual ? (
                          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                            {PASOS_AJUSTE_COMERCIAL.map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => setAjustePorcentaje(pct)}
                                className={`min-h-[38px] py-1.5 rounded-lg border font-mono text-[10px] font-bold tabular-nums cursor-pointer ${
                                  ajustePorcentaje === pct
                                    ? 'bg-[#111111] text-white border-[#111111]'
                                    : 'bg-white text-[#52525B] border-[#E4E4E7]'
                                }`}
                              >
                                {pct > 0 ? `+${pct}%` : `${pct}%`}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={precioManualTexto}
                              onChange={(e) =>
                                setPrecioManualTexto(e.target.value.replace(/[^\d]/g, ''))
                              }
                              placeholder={String(calculoPrecio?.precioCalculado ?? 45000)}
                              className="min-w-0 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-[#E4E4E7] font-sans text-xs font-bold text-[#111111] outline-none tabular-nums"
                            />
                            <input
                              type="text"
                              value={motivoManual}
                              onChange={(e) => setMotivoManual(e.target.value)}
                              placeholder="Motivo del ajuste"
                              className="min-w-0 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-[#E4E4E7] font-sans text-xs text-[#111111] placeholder-[#71717A] outline-none"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Caja de dosificación vs. insumos del servicio */}
                  {usaSinBasculaActual ? (
                    <div className="bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-[#111111]">
                          <FlaskConical size={14} />
                          <span>
                            {esSpecialist
                              ? 'Dosificación en silla'
                              : 'Dosificación química'}
                          </span>
                        </span>
                      </div>

                      <div className="bg-white rounded-xl p-2.5 border border-[#E4E4E7] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="block font-sans text-[11px] text-[#52525B]">
                            Fórmula estimada (g / ml)
                          </span>
                          <div className="flex items-baseline flex-wrap gap-1.5 mt-0.5">
                            <span className="font-mono text-lg font-bold text-[#111111] tabular-nums">
                              {Math.round(calculoCosto.gramosTinte)}
                              {semillaActual.unidadFisica === 'onza_30ml' ? 'ml' : 'g'}
                            </span>
                            {semillaActual.ratioPeroxido > 0 && (
                              <span className="font-mono text-xs font-semibold text-[#52525B] tabular-nums">
                                + {calculoCosto.mlOxidanteRedondeado}ml
                              </span>
                            )}
                            {!esSpecialist && (
                              <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                                ({formatearPrecioCop(Math.round(costoPorGramoRef))}/
                                {semillaActual.unidadFisica === 'onza_30ml' ? 'ml' : 'g'})
                              </span>
                            )}
                            {deltaGramosSilla !== 0 && (
                              <button
                                type="button"
                                onClick={() => setDeltaGramosSilla(0)}
                                title="Restablecer gramos teóricos"
                                className="inline-flex items-center gap-0.5 font-mono text-[10px] font-bold text-[#B45309] hover:underline cursor-pointer tabular-nums"
                              >
                                <RotateCcw size={10} />
                                {deltaGramosSilla > 0
                                  ? `+${deltaGramosSilla}g`
                                  : `${deltaGramosSilla}g`}
                              </button>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-[#52525B] tabular-nums mt-1">
                            {Math.round(calculoCosto.gramosTinte)}
                            {semillaActual.unidadFisica === 'onza_30ml' ? 'ml' : 'g'} ·{' '}
                            {ticketVivo.equivalenciaFisica}
                          </p>
                          {!esSpecialist && (
                            <p className="font-mono text-[10px] text-[#111111] font-semibold tabular-nums mt-0.5">
                              Químico {formatearPrecioCop(ticketVivo.subtotalQuimicoPrincipalCop)}
                              {semillaActual.ratioPeroxido > 0
                                ? ` + Peróxido ${formatearPrecioCop(ticketVivo.subtotalPeroxidoCop)}`
                                : ''}
                              {` + Insumos ${formatearPrecioCop(ticketVivo.costoInsumosCop)}`}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setDeltaGramosSilla((prev) =>
                                Math.max(5 - Math.round(calculoCostoTeorico.gramosTinte), prev - 5)
                              )
                            }
                            aria-label="Restar 5 gramos"
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111111] font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer"
                          >
                            -5g
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeltaGramosSilla((prev) => prev + 5)}
                            aria-label="Sumar 5 gramos"
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111111] font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer"
                          >
                            +5g
                          </button>
                        </div>
                      </div>

                      {!esSpecialist && (
                        <div className="border-t border-[#E4E4E7] pt-2 flex items-center justify-between text-xs">
                          <span className="font-sans font-semibold text-[#111111]">
                            {usaCostoMedido ? 'Insumos medidos descontados' : 'Costo químico descontado'}
                          </span>
                          <span className="font-mono font-bold text-[#111111] tabular-nums">
                            -{formatearPrecioCop(costoInsumosEfectivo)}
                          </span>
                        </div>
                      )}

                      {panelDetalleMedicion}
                    </div>
                  ) : (
                    <div className="bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-[#111111]">
                          <Package size={14} />
                          <span>Insumos del servicio</span>
                        </span>
                      </div>

                      {esSpecialist ? (
                        <p className="m-0 font-sans text-xs text-[#52525B] leading-relaxed">
                          Procedimiento cotizado por servicio en {etiquetaWorkspace.enMinuscula}.
                        </p>
                      ) : (
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="font-sans text-[#52525B]">
                            {usaCostoMedido ? 'Insumos medidos descontados' : 'Materiales descontados'}
                          </span>
                          <span className="font-mono font-bold text-[#111111] tabular-nums">
                            {costoInsumosEfectivo > 0
                              ? `-${formatearPrecioCop(costoInsumosEfectivo)}`
                              : formatearPrecioCop(0)}
                          </span>
                        </div>
                      )}

                      {panelDetalleMedicion}
                    </div>
                  )}

                  {!esSpecialist && (
                    <>
                      <div className="px-1 py-1 flex justify-between items-center gap-3">
                        <div className="min-w-0">
                          <p className="font-sans text-xs font-bold text-[#111111] truncate">
                            Comisión de especialista (
                            {estSeleccionadaObj?.nombre ?? NOMBRE_ESPECIALISTA_SEMILLA} ·{' '}
                            {etiquetaPctEstilistaActiva})
                          </p>
                          <p className="font-sans text-[11px] text-[#52525B]">
                            {calculoComision.detalle.tipo === 'fijo'
                              ? 'Monto fijo por servicio'
                              : calculoComision.detalle.base === 'precio'
                                ? `${etiquetaPctEstilistaActiva} sobre valor cobrado`
                                : `${etiquetaPctEstilistaActiva} descontando ${
                                    usaSinBasculaActual ? 'química' : 'insumos'
                                  }`}
                          </p>
                        </div>
                        <span className="font-semibold text-[#52525B] tabular-nums text-xs sm:text-sm shrink-0">
                          -{formatearPrecioCop(calculoComision.comision)}
                        </span>
                      </div>

                      <div
                        className={`rounded-xl p-4 border flex items-center justify-between gap-3 ${
                          esRentabilidadOptima
                            ? 'bg-[#FAFAFA] border-[#E4E4E7]'
                            : 'bg-[#FFFBEB] border-[#B45309]/40'
                        }`}
                      >
                        <div>
                          <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B]">
                            Utilidad neta del estudio
                          </span>
                          <div className="font-display text-2xl font-bold tabular-nums mt-0.5 text-[#111111]">
                            {formatearPrecioCop(calculoComision.margenSalon)}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`inline-block font-mono text-xs font-bold tabular-nums ${
                              esRentabilidadOptima ? 'text-[#15803D]' : 'text-[#B45309]'
                            }`}
                          >
                            Margen neto: {margenPctEntero}%
                          </span>
                          {!esRentabilidadOptima && (
                            <span className="block font-sans text-[11px] text-[#B45309] font-semibold mt-1 tabular-nums">
                              Tarifa sugerida (35%):{' '}
                              {formatearPrecioCop(tarifaSugeridaTicket)}
                            </span>
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  <div className="pt-2 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => handleConfirmarCotizacion('whatsapp')}
                      disabled={guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)}
                      className="w-full min-h-[44px] py-3.5 px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] disabled:opacity-50 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <MessageCircle size={15} />
                      <span>
                        {guardandoModo === 'whatsapp'
                          ? 'Generando enlace…'
                          : esQuimicoActual
                            ? 'Enviar cotización y consentimiento por WhatsApp'
                            : 'Enviar cotización por WhatsApp'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleConfirmarCotizacion('cierre')}
                      disabled={guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)}
                      className="w-full min-h-[44px] py-3 px-4 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] disabled:opacity-50 text-[#111111] border border-[#E4E4E7] font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 size={15} className="text-[#15803D]" />
                      <span>
                        {guardandoModo === 'cierre'
                          ? 'Guardando…'
                          : 'Guardar en por cobrar'}
                      </span>
                    </button>
                  </div>
                </div>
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          {titulo ? (
            <h1 className="text-xl lg:text-2xl font-bold text-[#111111] tracking-tight font-display">
              {titulo}
            </h1>
          ) : (
            <div className="skeleton-shimmer h-7 w-52 rounded-lg" />
          )}
          <p className="text-xs text-[#52525B] mt-1" role="status">
            Sincronizando estudio…
          </p>
        </div>
        <div className="skeleton-shimmer h-11 w-64 rounded-xl self-start" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white rounded-xl p-5 border border-[#E4E4E7] space-y-4">
            <div className="skeleton-shimmer h-5 w-56 rounded-md" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="skeleton-shimmer h-24 rounded-lg" />
              <div className="skeleton-shimmer h-24 rounded-lg" />
            </div>
            <div className="skeleton-shimmer h-10 rounded-lg" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton-shimmer h-[72px] rounded-xl" />
              ))}
            </div>
          </section>
        </div>
        <div className="lg:col-span-5">
          <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4">
            <div className="skeleton-shimmer h-4 w-28 rounded-md" />
            <div className="skeleton-shimmer h-9 w-40 rounded-lg" />
            <div className="skeleton-shimmer h-24 rounded-xl" />
            <div className="skeleton-shimmer h-11 rounded-lg" />
          </section>
        </div>
      </div>
    </div>
  );
}

export default function VelliVelvetStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center font-sans text-sm text-[#52525B]">
          Cargando Veli…
        </div>
      }
    >
      <VelliWorkspaceInner />
    </Suspense>
  );
}
