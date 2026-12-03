'use client';

import React, { Suspense, useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  MessageCircle,
  CalendarCheck,
  Check,
  CircleCheck,
  Copy,
  RotateCcw,
  FlaskConical,
  SlidersHorizontal,
  Package,
  Search,
  ShieldCheck,
  Store,
  TrendingUp,
  TriangleAlert,
  X,
} from 'lucide-react';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_AVISO,
  CLASE_BENTO,
  CLASE_BOTON_PRIMARIO_BLOQUE,
  CLASE_BOTON_SECUNDARIO_BLOQUE,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
  CLASE_BOTON_FANTASMA,
  CLASE_CAMPO,
  CLASE_ETIQUETA_CAMPO,
  CLASE_TITULO_SECCION,
  claseChipOpcion,
  claseSegmento,
} from '@/components/aire/clases';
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

  // Conmutador de riesgo (henna, elasticidad, cuero): activo en tinte de aviso.
  const claseConmutadorRiesgo = (activo: boolean) =>
    `min-h-[44px] px-3.5 py-2.5 rounded-control border text-secundario text-left flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150 ${
      activo
        ? 'bg-aviso-50 border-aviso text-aviso font-semibold'
        : 'bg-lienzo border-borde-control text-tinta font-medium hover:bg-bento'
    }`;

  // Segmento de dos líneas (opción + impacto) sobre pista neutro (§5.3).
  const claseSegmentoVariable = (activo: boolean) =>
    `min-h-[52px] px-3 py-2 rounded-control border text-left cursor-pointer transition-colors duration-150 min-w-0 ${
      activo
        ? 'bg-lienzo border-borde-control text-tinta'
        : 'bg-transparent border-transparent text-tinta-2 hover:text-tinta'
    }`;

  if (!datosListos) {
    return (
      <div className="min-h-screen bg-lienzo text-tinta pb-12">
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
    <div className="min-h-screen bg-lienzo text-tinta pb-12">
      {cabecera}

      <main className="max-w-7xl mx-auto px-4 lg:px-8 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="m-0 text-titulo-pagina text-tinta">
              Atención en {etiquetaWorkspace.enMinuscula}
            </h1>
            {cargando && (
              <p className="m-0 text-secundario text-tinta-2 mt-1">Sincronizando estudio…</p>
            )}
          </div>

          <div
            role="group"
            aria-label="Vista de atención"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-control bg-neutro self-start"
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
              className={`inline-flex items-center gap-2 ${claseSegmento(tab === 'cierre')}`}
            >
              Por cobrar
              <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-tinta text-white text-leyenda font-semibold tabular-nums inline-flex items-center justify-center">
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
              <section className={CLASE_BENTO}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h2 className={CLASE_TITULO_SECCION}>
                    1. Cliente, especialista y servicio
                  </h2>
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                  {/* Columna A: CLIENTE */}
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="atencion-buscar-cliente" className="text-secundario text-tinta">
                        Cliente en {etiquetaWorkspace.enMinuscula}
                      </label>
                      <Link
                        href="/clientas/nueva"
                        className="min-h-[44px] inline-flex items-center text-secundario font-semibold text-tinta underline underline-offset-[3px]"
                      >
                        + Nuevo cliente
                      </Link>
                    </div>

                    {todasClientas.length > 0 && (
                      <div className="relative">
                        <Search
                          size={18}
                          aria-hidden="true"
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-tinta-2 pointer-events-none"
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
                          className={`${CLASE_CAMPO} min-w-0 pl-11 pr-11`}
                        />
                        {busquedaCliente && (
                          <button
                            type="button"
                            onClick={() => setBusquedaCliente('')}
                            aria-label="Limpiar búsqueda de cliente"
                            className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-control inline-flex items-center justify-center text-tinta-2 hover:text-tinta hover:bg-neutro cursor-pointer"
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}

                    {busquedaCliente.trim() ? (
                      <div className="rounded-tarjeta border border-borde bg-lienzo max-h-56 overflow-y-auto divide-y divide-borde">
                        {clientasFiltradas.slice(0, 30).map((c) => {
                          const seleccionada =
                            !modoClientaRapida && clientaSeleccionada?.id === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              aria-pressed={seleccionada}
                              onClick={() => elegirClientaExistente(c)}
                              className={`w-full min-h-[48px] px-3.5 py-2 text-left text-cuerpo flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                seleccionada
                                  ? 'bg-neutro text-tinta font-semibold'
                                  : 'bg-lienzo hover:bg-bento text-tinta'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                {seleccionada && <Check size={16} aria-hidden="true" className="shrink-0" />}
                                <span className="truncate">{c.nombre}</span>
                              </span>
                              {c.telefono && (
                                <span className="text-secundario text-tinta-2 tabular-nums shrink-0">
                                  {c.telefono}
                                </span>
                              )}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => activarClientaRapida(busquedaCliente)}
                          className="w-full min-h-[48px] px-3.5 py-2 text-left text-secundario font-semibold text-tinta hover:bg-bento cursor-pointer"
                        >
                          Atender sin ficha como &ldquo;{busquedaCliente.trim()}&rdquo;
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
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
                              aria-pressed={seleccionada}
                              onClick={() => elegirClientaExistente(c)}
                              className={claseChipOpcion(seleccionada)}
                            >
                              <span className="truncate max-w-[140px]">{c.nombre}</span>
                              {texturaBadge && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-control font-mono text-leyenda ${
                                    seleccionada ? 'bg-lienzo text-tinta' : 'bg-neutro text-tinta-2'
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
                              aria-pressed
                              onClick={() => elegirClientaExistente(clientaSeleccionada)}
                              className={claseChipOpcion(true)}
                            >
                              <span className="truncate max-w-[140px]">
                                {clientaSeleccionada.nombre}
                              </span>
                            </button>
                          )}

                        <button
                          type="button"
                          aria-pressed={modoClientaRapida || todasClientas.length === 0}
                          onClick={() => activarClientaRapida()}
                          className={claseChipOpcion(modoClientaRapida || todasClientas.length === 0)}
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
                      <div className="pt-1 grid grid-cols-1 gap-3">
                        <div>
                          <label htmlFor="atencion-nombre-rapido" className={CLASE_ETIQUETA_CAMPO}>
                            Nombre del cliente (opcional)
                          </label>
                          <input
                            id="atencion-nombre-rapido"
                            type="text"
                            value={nombreClientaTexto}
                            onChange={(e) => setNombreClientaTexto(e.target.value)}
                            placeholder="Ej. Valentina Rojas"
                            className={`${CLASE_CAMPO} min-w-0`}
                          />
                        </div>
                        <div>
                          <label htmlFor="atencion-whatsapp-rapido" className={CLASE_ETIQUETA_CAMPO}>
                            WhatsApp (opcional)
                          </label>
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
                    )}
                  </div>

                  {/* Columna B: ESPECIALISTA */}
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-secundario text-tinta">Especialista</span>
                      {!esSpecialist && (
                        <Link
                          href="/configuracion/precios"
                          className="min-h-[44px] inline-flex items-center text-secundario font-semibold text-tinta underline underline-offset-[3px]"
                        >
                          Equipo
                        </Link>
                      )}
                    </div>

                    {estilistas.length === 0 ? (
                      <div className="min-h-[44px] px-4 rounded-full bg-lienzo text-tinta border border-borde inline-flex items-center gap-2 text-secundario font-semibold">
                        <span>{NOMBRE_ESPECIALISTA_SEMILLA}</span>
                        {!esSpecialist && (
                          <span className="text-leyenda bg-neutro text-tinta-2 px-1.5 py-0.5 rounded-control tabular-nums">
                            40%
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {estilistas.map((est) => {
                          const activa = estilistaId === est.id;
                          const pctLabel = obtenerEtiquetaComisionEstilista(est.id);
                          return (
                            <button
                              key={est.id}
                              type="button"
                              aria-pressed={activa}
                              onClick={() => cambiarEstilista(est.id)}
                              className={claseChipOpcion(activa)}
                            >
                              <span>{est.nombre}</span>
                              {!esSpecialist && (
                                <span
                                  className={`text-leyenda tabular-nums px-1.5 py-0.5 rounded-control ${
                                    activa ? 'bg-lienzo text-tinta' : 'bg-neutro text-tinta-2'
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
                    <span className="block text-secundario text-tinta">
                      Procedimiento o servicio
                    </span>
                    <span className="text-leyenda text-tinta-2 tabular-nums">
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
                            className={`p-3.5 rounded-tarjeta border bg-lienzo text-tinta text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-tinta shadow-[inset_0_0_0_1px_var(--color-tinta)]'
                                : 'border-borde-control hover:bg-bento'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="inline-flex items-start gap-1.5 min-w-0 text-cuerpo font-semibold">
                                {active && (
                                  <CircleCheck size={18} aria-hidden="true" className="shrink-0 mt-0.5" />
                                )}
                                <span>{srv.nombre}</span>
                              </span>
                              <span className="text-cuerpo font-semibold tabular-nums shrink-0 text-tinta">
                                {formatearPrecioCop(baseRef)}
                              </span>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span
                                className={`text-secundario text-tinta-2 tabular-nums ${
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
                                <ChipAire tono="neutro-tinta" icono={FlaskConical}>
                                  Dosificación {sufijoUnidadSrv}
                                </ChipAire>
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
                <section className={`${CLASE_BENTO} space-y-4`}>
                  <div>
                    <h2 className={CLASE_TITULO_SECCION}>
                      2. Variables capilares
                    </h2>
                    <p className="m-0 text-secundario text-tinta-2 mt-1">
                      Ajusta gramos, mililitros y tarifa según el cabello
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    {/* Longitud */}
                    <div>
                      <label className="block font-sans text-secundario text-tinta mb-1.5">
                        Longitud
                      </label>
                      <div role="group" aria-label="Longitud" className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-control bg-neutro">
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
                              aria-pressed={active}
                              className={claseSegmentoVariable(active)}
                            >
                              <div className="text-secundario font-semibold truncate">
                                {item.etiqueta}
                              </div>
                              <div
                                className="mt-0.5 text-leyenda tabular-nums text-tinta-2"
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
                      <label className="block font-sans text-secundario text-tinta mb-1.5">
                        Densidad
                      </label>
                      <div role="group" aria-label="Densidad" className="grid grid-cols-3 gap-1 p-1 rounded-control bg-neutro">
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
                              aria-pressed={active}
                              className={claseSegmentoVariable(active)}
                            >
                              <div className="text-secundario font-semibold truncate">{item.etiqueta}</div>
                              <div
                                className="mt-0.5 text-leyenda tabular-nums text-tinta-2"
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
                      <label className="block font-sans text-secundario text-tinta mb-1.5">
                        Porosidad
                      </label>
                      <div role="group" aria-label="Porosidad" className="grid grid-cols-3 gap-1 p-1 rounded-control bg-neutro">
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
                              aria-pressed={active}
                              className={claseSegmentoVariable(active)}
                            >
                              <div className="text-secundario font-semibold truncate">
                                {ETIQUETA_ESTADO_COMPACTA[item.valor]}
                              </div>
                              <div
                                className="mt-0.5 text-leyenda tabular-nums text-tinta-2"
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
                      <label className="block font-sans text-secundario text-tinta mb-1.5">
                        Porcentaje de canas
                      </label>

                      {derivacion.canasPorPrecisar && (
                        <div className="mb-2.5 p-3 rounded-tarjeta bg-lienzo border border-borde">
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

                      <div role="group" aria-label="Porcentaje de canas" className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-control bg-neutro">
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
                              aria-pressed={active}
                              className={claseSegmentoVariable(active)}
                            >
                              <div className="text-secundario font-semibold truncate">{item.etiqueta}</div>
                              <div
                                className="mt-0.5 text-leyenda tabular-nums text-tinta-2"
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
                  <div className="pt-4 border-t border-borde space-y-3">
                    <h3 className="m-0 text-subtitulo text-tinta">
                      Control preventivo de colorimetría
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        aria-pressed={hennaActiva}
                        onClick={() => {
                          setSospechaHennaSilla((v) => !v);
                          if (sospechaHennaSilla) setPruebaMechonSuperada(false);
                        }}
                        className={claseConmutadorRiesgo(hennaActiva)}
                      >
                        <span>Henna o sales metálicas</span>
                        <TriangleAlert
                          size={16}
                          aria-hidden="true"
                          className={`shrink-0 ${hennaActiva ? 'text-aviso' : 'text-tinta-2'}`}
                        />
                      </button>

                      <button
                        type="button"
                        aria-pressed={elasticidadActiva}
                        onClick={() => {
                          setElasticidadBajaSilla((v) => !v);
                          if (elasticidadBajaSilla) setPruebaMechonSuperada(false);
                        }}
                        className={claseConmutadorRiesgo(elasticidadActiva)}
                      >
                        <span>Elasticidad baja</span>
                        <TriangleAlert
                          size={16}
                          aria-hidden="true"
                          className={`shrink-0 ${elasticidadActiva ? 'text-aviso' : 'text-tinta-2'}`}
                        />
                      </button>

                      <button
                        type="button"
                        aria-pressed={cueroIrritadoActivo}
                        onClick={() => {
                          setCueroIrritadoSilla((v) => !v);
                          if (cueroIrritadoSilla) setPruebaMechonSuperada(false);
                        }}
                        className={claseConmutadorRiesgo(cueroIrritadoActivo)}
                      >
                        <span>Cuero cabelludo irritado</span>
                        <TriangleAlert
                          size={16}
                          aria-hidden="true"
                          className={`shrink-0 ${cueroIrritadoActivo ? 'text-aviso' : 'text-tinta-2'}`}
                        />
                      </button>
                    </div>

                    {hayGuardarrailesActivos && (
                      <div
                        className={`rounded-tarjeta p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          pruebaMechonSuperada && !bloqueoServicioSeleccionado
                            ? 'bg-exito-50 text-exito'
                            : 'bg-aviso-50 text-aviso'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          {pruebaMechonSuperada && !bloqueoServicioSeleccionado ? (
                            <CircleCheck size={18} aria-hidden="true" className="shrink-0 mt-0.5" />
                          ) : (
                            <TriangleAlert size={18} aria-hidden="true" className="shrink-0 mt-0.5" />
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
                              className={`inline-flex items-center justify-center gap-2 min-h-[44px] h-11 px-3.5 rounded-control border bg-lienzo text-secundario font-semibold shrink-0 cursor-pointer transition-colors duration-150 ${
                                pruebaMechonSuperada
                                  ? 'border-exito text-exito'
                                  : 'border-borde-control text-tinta hover:bg-bento'
                              }`}
                            >
                              {pruebaMechonSuperada ? (
                                <CircleCheck size={16} aria-hidden="true" />
                              ) : (
                                <ShieldCheck size={16} aria-hidden="true" />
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
                COLUMNA DERECHA (5 cols): TICKET FINANCIERO BASE NEUTRA
               ══════════════════════════════════════════════════════════════ */}
            <div className="lg:col-span-5 lg:sticky lg:top-20">
              <section aria-labelledby="atencion-ticket-titulo" className={`${CLASE_BENTO} space-y-4`}>
                <h2 id="atencion-ticket-titulo" className={CLASE_TITULO_SECCION}>
                  3. Ticket de la atención
                </h2>

                <div className="bg-lienzo border border-borde rounded-tarjeta p-4">
                  <span className="block text-etiqueta text-tinta-2">Total estimado</span>

                  <div className="mt-1 flex items-end justify-between gap-3">
                    <div className="text-cifra-kpi tabular-nums text-tinta sm:text-cifra-kpi-escritorio">
                      {formatearPrecioCop(precioCotizadoFinal)}
                    </div>

                    <div className="text-right min-w-0">
                      <p className="m-0 text-secundario font-semibold text-tinta truncate">
                        {servicioActual?.nombre ?? 'Servicio'}
                      </p>
                      <p className="m-0 text-leyenda text-tinta-2 truncate mt-0.5">
                        {tieneVariablesCapilaresActivas
                          ? resumenVariablesTicket
                          : categoriaServicioTicket}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-borde space-y-2 text-secundario">
                    <div className="flex items-center justify-between gap-2 text-tinta-2">
                      <span>Tarifa base del servicio</span>
                      <span className="font-semibold text-tinta tabular-nums">
                        {formatearPrecioCop(precioBaseActual)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-tinta-2 gap-2">
                      <span className="inline-flex items-center gap-2 flex-wrap">
                        <span>
                          {tieneVariablesCapilaresActivas
                            ? 'Ajuste por variables (longitud y densidad)'
                            : 'Ajuste comercial'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setMostrarAjusteComercial((v) => !v)}
                          aria-expanded={mostrarAjusteComercial}
                          aria-label="Ajuste comercial opcional"
                          title="Ajuste comercial opcional"
                          className={`min-h-[44px] min-w-[44px] px-2.5 rounded-control border inline-flex items-center justify-center gap-1 text-secundario font-semibold cursor-pointer transition-colors duration-150 ${
                            mostrarAjusteComercial || ajustePorcentaje !== 0 || modoPrecioManual
                              ? 'bg-tinta border-tinta text-white'
                              : 'bg-lienzo border-borde-control text-tinta hover:bg-bento'
                          }`}
                        >
                          <SlidersHorizontal size={16} aria-hidden="true" />
                          <span aria-hidden="true">%</span>
                        </button>
                      </span>
                      <span className="font-semibold text-tinta tabular-nums shrink-0">
                        {recargosDiagnosticoCop >= 0 ? '+' : '-'}
                        {formatearPrecioCop(Math.abs(recargosDiagnosticoCop))}
                      </span>
                    </div>

                    {mostrarAjusteComercial && (
                      <div className="p-3 rounded-tarjeta bg-bento border border-borde space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-etiqueta text-tinta">Ajuste comercial</span>
                          <button
                            type="button"
                            onClick={() => {
                              setModoPrecioManual((v) => !v);
                              if (modoPrecioManual) setPrecioManualTexto('');
                            }}
                            className={CLASE_BOTON_FANTASMA}
                          >
                            {modoPrecioManual ? 'Usar porcentaje' : 'Valor manual'}
                          </button>
                        </div>

                        {!modoPrecioManual ? (
                          <div
                            role="group"
                            aria-label="Porcentaje de ajuste comercial"
                            className="grid grid-cols-4 sm:grid-cols-7 gap-1 p-1 rounded-control bg-neutro"
                          >
                            {PASOS_AJUSTE_COMERCIAL.map((pct) => {
                              const activo = ajustePorcentaje === pct;
                              return (
                                <button
                                  key={pct}
                                  type="button"
                                  aria-pressed={activo}
                                  onClick={() => setAjustePorcentaje(pct)}
                                  className={`min-h-[44px] h-11 px-1 rounded-control border text-secundario tabular-nums cursor-pointer transition-colors duration-150 ${
                                    activo
                                      ? 'bg-lienzo border-borde-control text-tinta font-semibold'
                                      : 'bg-transparent border-transparent text-tinta-2 font-medium hover:text-tinta'
                                  }`}
                                >
                                  {pct > 0 ? `+${pct}%` : `${pct}%`}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="min-w-0">
                              <label htmlFor="atencion-precio-manual" className={CLASE_ETIQUETA_CAMPO}>
                                Valor manual (COP)
                              </label>
                              <input
                                id="atencion-precio-manual"
                                type="text"
                                inputMode="numeric"
                                value={precioManualTexto}
                                onChange={(e) =>
                                  setPrecioManualTexto(e.target.value.replace(/[^\d]/g, ''))
                                }
                                placeholder={String(calculoPrecio?.precioCalculado ?? 45000)}
                                className={`${CLASE_CAMPO} min-w-0 tabular-nums`}
                              />
                            </div>
                            <div className="min-w-0">
                              <label htmlFor="atencion-motivo-ajuste" className={CLASE_ETIQUETA_CAMPO}>
                                Motivo del ajuste
                              </label>
                              <input
                                id="atencion-motivo-ajuste"
                                type="text"
                                value={motivoManual}
                                onChange={(e) => setMotivoManual(e.target.value)}
                                placeholder="Ej. cliente frecuente"
                                className={`${CLASE_CAMPO} min-w-0`}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Fórmula y dosificación vs. insumos del servicio */}
                {usaSinBasculaActual ? (
                  <div className="bg-lienzo border border-borde rounded-tarjeta p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="m-0 inline-flex items-center gap-2 text-subtitulo text-tinta">
                        <FlaskConical size={18} aria-hidden="true" className="shrink-0" />
                        <span>
                          {esSpecialist ? 'Dosificación en silla' : 'Dosificación química'}
                        </span>
                      </h3>
                      <button
                        type="button"
                        onClick={copiarFormula}
                        aria-label="Copiar fórmula estimada"
                        className={CLASE_BOTON_SECUNDARIO_COMPACTO}
                      >
                        <Copy size={16} aria-hidden="true" />
                        <span>Copiar</span>
                      </button>
                    </div>

                    <div>
                      <span className="block text-leyenda text-tinta-2">Fórmula estimada</span>
                      <ul aria-label="Fórmula estimada" className="m-0 mt-1.5 p-0 list-none space-y-1">
                        {lineasFormula.map((linea, i) => (
                          <li key={`${i}-${linea}`} className="font-mono text-codigo text-tinta tabular-nums">
                            {linea}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDeltaGramosSilla((prev) =>
                            Math.max(5 - Math.round(calculoCostoTeorico.gramosTinte), prev - 5)
                          )
                        }
                        aria-label="Restar 5 gramos"
                        className={`${CLASE_BOTON_SECUNDARIO_COMPACTO} font-mono tabular-nums`}
                      >
                        -5 {unidadFormula}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeltaGramosSilla((prev) => prev + 5)}
                        aria-label="Sumar 5 gramos"
                        className={`${CLASE_BOTON_SECUNDARIO_COMPACTO} font-mono tabular-nums`}
                      >
                        +5 {unidadFormula}
                      </button>
                      {deltaGramosSilla !== 0 && (
                        <button
                          type="button"
                          onClick={() => setDeltaGramosSilla(0)}
                          title="Restablecer gramos teóricos"
                          aria-label="Restablecer gramos teóricos"
                          className={CLASE_BOTON_FANTASMA}
                        >
                          <RotateCcw size={16} aria-hidden="true" />
                          <span className="font-mono tabular-nums">
                            {deltaGramosSilla > 0
                              ? `+${deltaGramosSilla} ${unidadFormula}`
                              : `${deltaGramosSilla} ${unidadFormula}`}
                          </span>
                        </button>
                      )}
                    </div>

                    {!esSpecialist && (
                      <p className="m-0 text-leyenda text-tinta-2 tabular-nums">
                        Químico {formatearPrecioCop(ticketVivo.subtotalQuimicoPrincipalCop)}
                        {semillaActual.ratioPeroxido > 0
                          ? ` + Peróxido ${formatearPrecioCop(ticketVivo.subtotalPeroxidoCop)}`
                          : ''}
                        {` + Insumos ${formatearPrecioCop(ticketVivo.costoInsumosCop)}`}
                        {` · ${formatearPrecioCop(Math.round(costoPorGramoRef))}/${unidadFormula}`}
                      </p>
                    )}

                    {!esSpecialist && (
                      <div className="border-t border-borde pt-3 flex items-center justify-between gap-2 text-secundario">
                        <span className="font-semibold text-tinta">
                          {usaCostoMedido ? 'Insumos medidos descontados' : 'Costo químico descontado'}
                        </span>
                        <span className="font-semibold text-tinta tabular-nums">
                          -{formatearPrecioCop(costoInsumosEfectivo)}
                        </span>
                      </div>
                    )}

                    {panelDetalleMedicion}
                  </div>
                ) : (
                  <div className="bg-lienzo border border-borde rounded-tarjeta p-4 space-y-2.5">
                    <h3 className="m-0 inline-flex items-center gap-2 text-subtitulo text-tinta">
                      <Package size={18} aria-hidden="true" className="shrink-0" />
                      <span>Insumos del servicio</span>
                    </h3>

                    {esSpecialist ? (
                      <p className="m-0 text-secundario text-tinta-2">
                        Procedimiento cotizado por servicio en {etiquetaWorkspace.enMinuscula}.
                      </p>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-secundario pt-1">
                        <span className="text-tinta-2">
                          {usaCostoMedido ? 'Insumos medidos descontados' : 'Materiales descontados'}
                        </span>
                        <span className="font-semibold text-tinta tabular-nums">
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
                  <div className="bg-lienzo border border-borde rounded-tarjeta p-4 space-y-3">
                    <div className="flex justify-between items-start gap-3">
                      <div className="min-w-0">
                        <p className="m-0 text-secundario font-semibold text-tinta">
                          Comisión de especialista (
                          {estSeleccionadaObj?.nombre ?? NOMBRE_ESPECIALISTA_SEMILLA} ·{' '}
                          {etiquetaPctEstilistaActiva})
                        </p>
                        <p className="m-0 mt-0.5 text-leyenda text-tinta-2">
                          {calculoComision.detalle.tipo === 'fijo'
                            ? 'Monto fijo por servicio'
                            : calculoComision.detalle.base === 'precio'
                              ? `${etiquetaPctEstilistaActiva} sobre valor cobrado`
                              : `${etiquetaPctEstilistaActiva} descontando ${
                                  usaSinBasculaActual ? 'química' : 'insumos'
                                }`}
                        </p>
                      </div>
                      <span className="text-secundario font-semibold text-tinta tabular-nums shrink-0">
                        -{formatearPrecioCop(calculoComision.comision)}
                      </span>
                    </div>

                    <div className="pt-3 border-t border-borde flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <span className="block text-etiqueta text-tinta-2">
                          Utilidad neta del estudio
                        </span>
                        <div className="text-cifra-kpi tabular-nums mt-0.5 text-tinta sm:text-cifra-kpi-escritorio">
                          {formatearPrecioCop(calculoComision.margenSalon)}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <ChipAire
                          tono={esRentabilidadOptima ? 'exito' : 'aviso'}
                          icono={esRentabilidadOptima ? TrendingUp : TriangleAlert}
                          className="tabular-nums"
                        >
                          Margen neto: {margenPctEntero}%
                        </ChipAire>
                        {!esRentabilidadOptima && (
                          <span className="block text-etiqueta text-aviso mt-1.5 tabular-nums">
                            Tarifa sugerida (35%):{' '}
                            {formatearPrecioCop(tarifaSugeridaTicket)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => handleConfirmarCotizacion('whatsapp')}
                    disabled={guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)}
                    aria-disabled={guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)}
                    className={CLASE_BOTON_PRIMARIO_BLOQUE}
                  >
                    <MessageCircle size={18} aria-hidden="true" className="shrink-0" />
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
                    aria-disabled={guardandoModo !== null || Boolean(bloqueoServicioSeleccionado)}
                    className={CLASE_BOTON_SECUNDARIO_BLOQUE}
                  >
                    <CircleCheck size={18} aria-hidden="true" className="shrink-0" />
                    <span>
                      {guardandoModo === 'cierre'
                        ? 'Guardando…'
                        : 'Guardar en por cobrar'}
                    </span>
                  </button>
                </div>
              </section>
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
            <h1 className="m-0 text-titulo-pagina text-tinta">
              {titulo}
            </h1>
          ) : (
            <div className="skeleton-shimmer h-7 w-52 rounded-control" />
          )}
          <p className="m-0 text-secundario text-tinta-2 mt-1" role="status">
            Sincronizando estudio…
          </p>
        </div>
        <div className="skeleton-shimmer h-11 w-64 rounded-control self-start" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-bento rounded-bento p-4 lg:p-6 border border-borde space-y-4">
            <div className="skeleton-shimmer h-5 w-56 rounded-control" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="skeleton-shimmer h-24 rounded-control" />
              <div className="skeleton-shimmer h-24 rounded-control" />
            </div>
            <div className="skeleton-shimmer h-10 rounded-control" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton-shimmer h-[72px] rounded-control" />
              ))}
            </div>
          </section>
        </div>
        <div className="lg:col-span-5">
          <section className="bg-bento rounded-bento border border-borde p-4 lg:p-6 space-y-4">
            <div className="skeleton-shimmer h-4 w-28 rounded-control" />
            <div className="skeleton-shimmer h-9 w-40 rounded-control" />
            <div className="skeleton-shimmer h-24 rounded-control" />
            <div className="skeleton-shimmer h-11 rounded-control" />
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
        <div className="min-h-screen bg-lienzo flex items-center justify-center font-sans text-secundario text-tinta-2">
          Cargando Veli…
        </div>
      }
    >
      <VelliWorkspaceInner />
    </Suspense>
  );
}
