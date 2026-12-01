'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Check,
  Sparkles,
  AlertTriangle,
  Users,
  Package,
  Percent,
  Calculator,
  Lock,
  Sliders,
  Edit3,
  Archive,
  RotateCcw,
  Clock,
  History,
  KeyRound,
  FileUp,
} from 'lucide-react';
import {
  Btn,
  SelectorBuscable,
  VelvetTopHeader,
  type OpcionFiltro,
  type OpcionSelectorBuscable,
} from '@/components/v2';
import { getProfile } from '@/lib/profile';
import { getSuscripcionEfectiva, type SuscripcionEfectiva } from '@/lib/subscription/estado';
import { showToast } from '@/lib/toast';
import {
  CATALOGO_VARIABLES,
  FACTORES_CONSUMO_DEFECTO,
  DURACIONES_SERVICIO_MINUTOS,
  esDuracionServicioValida,
  normalizarDuracionServicioMinutos,
  evaluarAvisosEstandar,
  calcularPrecioCotizacion,
  calcularCostoProducto,
  calcularPrecioUnitarioProducto,
  calcularComisionYMargen,
  formatearPrecioCop,
  listarServiciosSalon,
  sembrarServiciosDesdeOnboarding,
  sembrarBaseFinancieraSalon,
  crearServicioSalon,
  actualizarServicioSalon,
  listarPlantillasVigentes,
  obtenerPlantillaVigente,
  publicarPlantillaPrecio,
  listarEstilistas,
  crearEstilista,
  actualizarEstilista,
  listarProductosSalon,
  crearProductoSalon,
  actualizarProductoSalon,
  listarComisionesVigentes,
  crearReglaComision,
  cerrarReglaComision,
  reemplazarReglaComision,
  listarMovimientosCompraInsumos,
  historialComprasPorInsumo,
  variacionPrecioCompra,
  formatearPresentacionInsumo,
  type MovimientoCompraInsumo,
  type ClaveVariable,
  type CategoriaServicioDB,
  type ValorLargo,
  type ValorDensidad,
  type ValorEstadoFibra,
  type ValorCanas,
  type AjustesPlantilla,
  type AjusteValorVariable,
  type FactoresConsumoPlantilla,
  type BaseComision,
  type TipoComision,
  type TipoProductoSalon,
  type ServicioSalon,
  type PlantillaPrecio,
  type EstilistaSalon,
  type ProductoSalon,
  type ComisionSalon,
  type ConsumoPlantillaInput,
  type ReglaComision,
} from '@/lib/cotizador';
import {
  obtenerSemillaServicio,
  esModoSinBasculaServicio,
  normalizarAjustesVelvetStudio,
} from '@/lib/semilla-financiera';
import { REGLA_COMISION_SALUDABLE_DEFECTO } from '@/lib/comision';
import { createClient } from '@/lib/supabase/client';
import { formatDate } from '@/lib/utils';
import { type VerticalSalon } from '@/lib/flags';
import { useVerticalPacks } from '@/lib/flags/useVerticalPacks';
import {
  ESPECIALIDADES,
  aplicaFichaCapilar,
  categoriasServicioPresentes,
  claveCategoriaServicio,
  especialidadDeServicio,
  nombreCategoriaServicio,
  tieneEspecialidad,
} from '@/lib/especialidades';
import {
  crearServicioCatalogo,
  especialidadItemCatalogo,
  publicarPlantillaCatalogo,
} from '@/lib/hibridos/menuCatalogo';
import {
  listarMiembrosOrganizacionCliente,
  obtenerContextoOrganizacionActivaCliente,
  type MiembroOrganizacionConPerfil,
} from '@/lib/organizations';
import {
  normalizarTextoBusqueda,
  obtenerPackPopularPorVertical,
} from '@/lib/catalogos/catalogoMaestroColombia';
import {
  inferirCodigoCiudadColombia,
  validarTerminosRestringidosColombia,
  type CodigoCiudadColombia,
  type SegmentoMercadoColombia,
} from '@/lib/catalogos/referenciasMercadoColombia';
import SelectorCatalogoColombia, {
  type ItemCatalogoSeleccionado,
} from '@/components/catalogos/SelectorCatalogoColombia';
import PanelAccesoEquipo, { useResumenEquipo } from '@/components/equipo/PanelAccesoEquipo';
import ModalInvitacionEquipo, {
  type SolicitudInvitacion,
} from '@/components/equipo/ModalInvitacionEquipo';
import { codigoErrorDesdeSql, mensajeErrorInvitacion } from '@/lib/equipo/invitaciones';
import { describirCupoEspecialistas } from '@/lib/equipo/cupos';
import { canCalibrateCosts } from '@/lib/organizations/rbac';
import { tiposInsumoPorContexto } from '@/lib/catalogo/tiposInsumo';
import {
  ImportadorInsumosCsv,
  ImportadorServiciosCsv,
  type ResultadoImportacionCatalogo,
} from '@/components/catalogo/ImportadorCatalogoCsv';

type PestanaPrecios = 'servicios' | 'quimica' | 'comisiones';

/** Opción de «Cuenta de acceso» al crear un especialista: invitar por correo (#05). */
const CUENTA_INVITAR_POR_CORREO = '__invitar__';

/** Mensaje claro cuando la base rechaza un alta o reactivación por el tope del plan. */
function mensajeErrorEspecialista(err: unknown, porDefecto: string): string {
  const texto = err && typeof err === 'object' && 'message' in err ? String(err.message) : '';
  return codigoErrorDesdeSql(texto) === 'tope_especialistas'
    ? mensajeErrorInvitacion('tope_especialistas')
    : porDefecto;
}

const ORDEN_VARIABLES: ClaveVariable[] = ['largo', 'densidad', 'estado', 'canas'];

const ETIQUETAS_VARIABLE: Record<ClaveVariable, string> = {
  largo: 'Largo',
  densidad: 'Densidad',
  estado: 'Estado de la fibra',
  canas: 'Porcentaje de canas',
};

const OPCIONES_REDONDEO: Array<{ valor: number; etiqueta: string }> = [
  { valor: 1000, etiqueta: '$1.000' },
  { valor: 500, etiqueta: '$500' },
  { valor: 100, etiqueta: '$100' },
  { valor: 1, etiqueta: 'Exacto' },
];

export default function ConfiguracionPreciosPage() {
  const [pestana, setPestana] = useState<PestanaPrecios>('servicios');

  // Abre la pestaña pedida por enlace, p. ej. desde Reportes para registrar un WhatsApp.
  useEffect(() => {
    const pedida = new URLSearchParams(window.location.search).get('pestana');
    if (pedida === 'servicios' || pedida === 'quimica' || pedida === 'comisiones') {
      setPestana(pedida);
    }
  }, []);
  const [cargando, setCargando] = useState(true);
  const [, setSub] = useState<SuscripcionEfectiva | null>(null);

  const [servicios, setServicios] = useState<ServicioSalon[]>([]);
  const [plantillasMap, setPlantillasMap] = useState<Record<string, PlantillaPrecio>>({});
  const [estilistas, setEstilistas] = useState<EstilistaSalon[]>([]);
  const [productos, setProductos] = useState<ProductoSalon[]>([]);
  const [comisiones, setComisiones] = useState<ComisionSalon[]>([]);

  const [servicioId, setServicioId] = useState<string>('');
  const [creandoServicio, setCreandoServicio] = useState(false);
  const [importandoCatalogo, setImportandoCatalogo] = useState(false);
  const [guardandoImportacion, setGuardandoImportacion] = useState(false);
  // `undefined` hasta leer la organización: nada de peluquería mientras carga (#01).
  const [verticalCargada, setVerticalCargada] = useState<VerticalSalon | undefined>(undefined);
  const [verticalesCargadas, setVerticalesCargadas] = useState<VerticalSalon[] | undefined>(
    undefined
  );
  // Especialidad del servicio nuevo en un salón híbrido (`null` = la principal).
  const [nuevoServicioEspecialidad, setNuevoServicioEspecialidad] = useState<VerticalSalon | null>(
    null
  );
  const [servicioEspecialidadEdit, setServicioEspecialidadEdit] = useState<VerticalSalon | null>(
    null
  );
  const [verticalExplorador, setVerticalExplorador] = useState<VerticalSalon>('hair_studio');
  const [cityCodeCatalogo, setCityCodeCatalogo] = useState<CodigoCiudadColombia>('BOG');
  const [segmentoCatalogo, setSegmentoCatalogo] = useState<SegmentoMercadoColombia>('estandar');
  const [errorRestriccionServicio, setErrorRestriccionServicio] = useState<string | null>(null);
  const [errorRestriccionProd, setErrorRestriccionProd] = useState<string | null>(null);
  const [nuevoServicioNombre, setNuevoServicioNombre] = useState('');
  const [nuevoServicioCategoria, setNuevoServicioCategoria] =
    useState<CategoriaServicioDB>('tratamiento');
  const [nuevoServicioDuracion, setNuevoServicioDuracion] = useState<number>(60);

  const [servicioNombreEdit, setServicioNombreEdit] = useState('');
  const [servicioCategoriaEdit, setServicioCategoriaEdit] =
    useState<CategoriaServicioDB>('otro');
  const [servicioDuracionEdit, setServicioDuracionEdit] = useState<number>(60);
  const [errorEditServicio, setErrorEditServicio] = useState<string | null>(null);

  const [precioBase, setPrecioBase] = useState<number>(45000);
  const [redondeo, setRedondeo] = useState<number>(1000);
  const [vigenciaDias, setVigenciaDias] = useState<number>(15);
  const [variablesActivas, setVariablesActivas] = useState<ClaveVariable[]>([]);
  const [usaFormulaColor, setUsaFormulaColor] = useState<boolean>(false);
  const [ajustesEdit, setAjustesEdit] = useState<AjustesPlantilla>({});
  const [guardandoServicio, setGuardandoServicio] = useState(false);

  const [gramosTinteBase, setGramosTinteBase] = useState<number>(0);
  const [proporcionOxidante, setProporcionOxidante] = useState<number>(0);
  const [insumosFijos, setInsumosFijos] = useState<number>(0);
  const [factoresConsumo, setFactoresConsumo] =
    useState<FactoresConsumoPlantilla>(FACTORES_CONSUMO_DEFECTO);

  const [nuevaEstilistaNombre, setNuevaEstilistaNombre] = useState('');
  const [nuevaEstilistaTelefono, setNuevaEstilistaTelefono] = useState('');
  const [nuevaEstilistaMemberId, setNuevaEstilistaMemberId] = useState('');
  const [guardandoEstilista, setGuardandoEstilista] = useState(false);
  const [editEstId, setEditEstId] = useState<string | null>(null);
  const [editEstNombre, setEditEstNombre] = useState('');
  const [editEstTelefono, setEditEstTelefono] = useState('');
  const [editEstMemberId, setEditEstMemberId] = useState('');
  const [procesandoEstId, setProcesandoEstId] = useState<string | null>(null);
  const [miembrosOrg, setMiembrosOrg] = useState<MiembroOrganizacionConPerfil[]>([]);
  const [rolOrg, setRolOrg] = useState<MiembroOrganizacionConPerfil['role'] | null>(null);
  const [organizacionId, setOrganizacionId] = useState<string | null>(null);
  // Importador CSV abierto (#02 fase 2): servicios, insumos o ninguno.
  const [importadorCsv, setImportadorCsv] = useState<'servicios' | 'insumos' | null>(null);
  const [solicitudInvitacion, setSolicitudInvitacion] = useState<SolicitudInvitacion | null>(null);
  // Equipo con acceso (#05, #06): se lee al abrir «Equipo y comisiones».
  const {
    resumen: resumenEquipo,
    cargando: cargandoEquipo,
    error: errorEquipo,
    recargar: recargarEquipo,
  } = useResumenEquipo(pestana === 'comisiones');

  const [prodNombre, setProdNombre] = useState('');
  const [prodMarca, setProdMarca] = useState('');
  const [prodTipo, setProdTipo] = useState<TipoProductoSalon>('tratamiento');
  const [prodUnidad, setProdUnidad] = useState<'g' | 'ml' | 'unidad'>('unidad');
  const [prodCantidad, setProdCantidad] = useState<string>('1');
  const [prodCosto, setProdCosto] = useState<string>('25000');
  const [guardandoProd, setGuardandoProd] = useState(false);

  const [editProdId, setEditProdId] = useState<string | null>(null);
  const [editProdNombre, setEditProdNombre] = useState('');
  const [editProdMarca, setEditProdMarca] = useState('');
  const [editProdTipo, setEditProdTipo] = useState<TipoProductoSalon>('tratamiento');
  const [editProdUnidad, setEditProdUnidad] = useState<'g' | 'ml' | 'unidad'>('unidad');
  const [editProdCantidad, setEditProdCantidad] = useState<string>('1');
  const [editProdCosto, setEditProdCosto] = useState<string>('0');
  const [errorEditProd, setErrorEditProd] = useState<string | null>(null);
  const [procesandoProdId, setProcesandoProdId] = useState<string | null>(null);
  // Historial append-only de precio de compra (`movimientos_compra_insumos`):
  // se lee al abrir Insumos y costos y tras cambiar un costo.
  const [movimientosCompra, setMovimientosCompra] = useState<MovimientoCompraInsumo[] | null>(
    null
  );
  const [historialAbiertoId, setHistorialAbiertoId] = useState<string | null>(null);

  const [comEstilistaId, setComEstilistaId] = useState<string>('');
  const [comServicioId, setComServicioId] = useState<string>('');
  const [comTipo, setComTipo] = useState<TipoComision>('porcentaje');
  const [comValor, setComValor] = useState<string>('40');
  const [comBase, setComBase] = useState<BaseComision>('precio_menos_producto');
  const [editComReglaId, setEditComReglaId] = useState<string | null>(null);
  const [guardandoCom, setGuardandoCom] = useState(false);

  const [simLargo, setSimLargo] = useState<ValorLargo>('medio');
  const [simDensidad, setSimDensidad] = useState<ValorDensidad>('media');
  const [simEstado, setSimEstado] = useState<ValorEstadoFibra>('sana');
  const [simCanas, setSimCanas] = useState<ValorCanas>('0_25');
  const [simEstilistaId, setSimEstilistaId] = useState<string>('');
  const [simTinteId, setSimTinteId] = useState<string>('');
  const [simOxidanteId, setSimOxidanteId] = useState<string>('');

  const tienePlanPro = true;
  const { hairClinical, verticalEfectiva, verticalesActivas, esHibrido, cargandoVertical } =
    useVerticalPacks({
      vertical: verticalCargada,
      verticalesActivas: verticalesCargadas,
    });
  const verticalOrg = verticalEfectiva;
  const verticalesOrg = verticalesActivas;
  const contextoEspecialidadesOrg = useMemo(
    () => ({ vertical: verticalOrg, verticalesActivas: verticalesOrg }),
    [verticalOrg, verticalesOrg]
  );

  // Cada servicio usa las categorías de su especialidad (#24).
  const especialidadNuevoServicio = nuevoServicioEspecialidad ?? verticalOrg;
  const categoriasNuevoServicio = ESPECIALIDADES[especialidadNuevoServicio].categoriasServicio;
  const categoriasDisponibles =
    ESPECIALIDADES[servicioEspecialidadEdit ?? verticalOrg].categoriasServicio;
  // Misma lista que usa el importador CSV de insumos (#24, #02 fase 2).
  const tiposProductoDisponibles = useMemo(
    () => tiposInsumoPorContexto(contextoEspecialidadesOrg),
    [contextoEspecialidadesOrg]
  );

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    try {
      const supabase = createClient();
      const [prof, orgCtx, subEf, svcsIniciales, plantillas, ests, prods, coms] = await Promise.all([
        getProfile().catch(() => null),
        obtenerContextoOrganizacionActivaCliente(supabase).catch(() => null),
        getSuscripcionEfectiva().catch(() => null),
        listarServiciosSalon({ soloActivos: false }).catch(() => [] as ServicioSalon[]),
        listarPlantillasVigentes().catch(() => [] as PlantillaPrecio[]),
        listarEstilistas({ soloActivas: false }).catch(() => [] as EstilistaSalon[]),
        listarProductosSalon({ soloActivos: false }).catch(() => [] as ProductoSalon[]),
        listarComisionesVigentes().catch(() => [] as ComisionSalon[]),
      ]);

      const verticalActiva: VerticalSalon = orgCtx?.vertical ?? 'hair_studio';
      const verticalesActivasCarga: VerticalSalon[] = orgCtx?.verticalesActivas ?? [verticalActiva];
      const contextoCarga = { vertical: verticalActiva, verticalesActivas: verticalesActivasCarga };
      setVerticalCargada(verticalActiva);
      setVerticalesCargadas(verticalesActivasCarga);
      setVerticalExplorador(verticalActiva);
      setRolOrg(orgCtx?.role ?? null);
      setOrganizacionId(orgCtx?.id ?? null);
      if (orgCtx?.id) {
        listarMiembrosOrganizacionCliente(supabase, orgCtx.id)
          .then(setMiembrosOrg)
          .catch(() => setMiembrosOrg([]));
      }
      if (tieneEspecialidad(contextoCarga, 'hair_studio')) {
        setProdTipo('tinte');
        setProdUnidad('g');
        setProdCantidad('60');
      }
      setCityCodeCatalogo(inferirCodigoCiudadColombia(orgCtx?.city ?? prof?.ciudad));
      setSub(subEf);

      let svcs = svcsIniciales;
      if (svcs.length === 0) {
        const nombresSemilla =
          prof?.servicios && prof.servicios.length > 0
            ? prof.servicios
            : verticalesActivasCarga.flatMap((v) =>
                obtenerPackPopularPorVertical(v).map((p) => p.nombre)
              );
        await sembrarServiciosDesdeOnboarding(nombresSemilla).catch(
          () => [] as ServicioSalon[]
        );
        svcs = await listarServiciosSalon({ soloActivos: false }).catch(
          () => [] as ServicioSalon[]
        );
      }
      setServicios(svcs);

      let estsEfectivas = ests;
      let prodsEfectivos = prods;
      let comsEfectivas = coms;
      const requiereSembrar =
        ests.length === 0 ||
        coms.length === 0 ||
        (tieneEspecialidad(contextoCarga, 'hair_studio') && prods.length === 0);

      if (requiereSembrar) {
        const sembrados = await sembrarBaseFinancieraSalon(contextoCarga).catch(() => null);
        if (sembrados) {
          if (prodsEfectivos.length === 0 && tieneEspecialidad(contextoCarga, 'hair_studio')) {
            prodsEfectivos = sembrados.productos;
          }
          if (estsEfectivas.length === 0) estsEfectivas = sembrados.estilistas;
          if (comsEfectivas.length === 0) comsEfectivas = sembrados.comisiones;
        }
      }

      const pMap: Record<string, PlantillaPrecio> = {};
      for (const p of plantillas) {
        if (!p.vigenteHasta) pMap[p.servicioId] = p;
      }
      setPlantillasMap(pMap);
      setEstilistas(estsEfectivas);
      setProductos(prodsEfectivos);
      setComisiones(comsEfectivas);

      if (svcs.length > 0 && !servicioId) {
        setServicioId(svcs[0].id);
      }
      const primerTinte = prodsEfectivos.find((p) => p.unidad === 'g');
      const primerOx = prodsEfectivos.find((p) => p.unidad === 'ml');
      if (primerTinte) setSimTinteId(primerTinte.id);
      if (primerOx) setSimOxidanteId(primerOx.id);
    } finally {
      setCargando(false);
    }
  }, [servicioId]);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const cargarMovimientosCompra = useCallback(async () => {
    try {
      setMovimientosCompra(await listarMovimientosCompraInsumos());
    } catch (err) {
      console.error('[precios.historialCompras]', err);
      setMovimientosCompra([]);
    }
  }, []);

  useEffect(() => {
    if (pestana === 'quimica' && movimientosCompra === null) {
      void cargarMovimientosCompra();
    }
  }, [pestana, movimientosCompra, cargarMovimientosCompra]);

  const historialPorInsumo = useMemo(
    () => historialComprasPorInsumo(movimientosCompra ?? []),
    [movimientosCompra]
  );

  // Importar servicios e insumos por CSV (#02 fase 2): solo owner / manager.
  // La página ya es solo de administración y el endpoint vuelve a exigirlo.
  const puedeImportarCatalogo = Boolean(
    organizacionId &&
      rolOrg &&
      canCalibrateCosts({ role: rolOrg, active: true, organizationId: organizacionId })
  );

  const serviciosExistentesImportacion = useMemo(
    () =>
      servicios.map((s) => ({
        nombre: s.nombre,
        especialidad: especialidadDeServicio(s, contextoEspecialidadesOrg),
        activo: s.activo,
      })),
    [servicios, contextoEspecialidadesOrg]
  );

  const insumosExistentesImportacion = useMemo(
    () => productos.map((p) => ({ nombre: p.nombre, marca: p.marca ?? null, activo: p.activo })),
    [productos]
  );

  const recargarTrasImportar = useCallback(
    async (tipo: 'servicios' | 'insumos', resultado: ResultadoImportacionCatalogo) => {
      if (resultado.insertados === 0) return;
      try {
        if (tipo === 'servicios') {
          const [svcs, plantillas] = await Promise.all([
            listarServiciosSalon({ soloActivos: false }),
            listarPlantillasVigentes(),
          ]);
          const pMap: Record<string, PlantillaPrecio> = {};
          for (const p of plantillas) {
            if (!p.vigenteHasta) pMap[p.servicioId] = p;
          }
          setServicios(svcs);
          setPlantillasMap(pMap);
        } else {
          setProductos(await listarProductosSalon({ soloActivos: false }));
        }
      } catch (err) {
        console.error('[precios.importarCsv.recargar]', err);
        showToast('Importación lista. Recarga la página para ver los cambios.', 'info');
      }
    },
    []
  );

  const servicioActual = useMemo(
    () => servicios.find((s) => s.id === servicioId) ?? null,
    [servicios, servicioId]
  );

  // #24: el servicio elegido usa su especialidad. Las variables capilares y la
  // fórmula química aplican a sus servicios de peluquería (o a todos si el pack
  // capilar se encendió por flag en un estudio sin peluquería).
  const especialidadServicioActual = useMemo(
    () => especialidadDeServicio(servicioActual, { vertical: verticalOrg }),
    [servicioActual, verticalOrg]
  );
  const capilarServicioActual = aplicaFichaCapilar({
    packCapilarActivo: hairClinical.packActivo,
    especialidadServicio: especialidadServicioActual,
    contexto: contextoEspecialidadesOrg,
  });

  const servicioUsaSinBascula = useMemo(
    () =>
      esModoSinBasculaServicio(
        servicioActual,
        servicioActual ? plantillasMap[servicioActual.id] ?? null : null,
        especialidadServicioActual
      ),
    [servicioActual, plantillasMap, especialidadServicioActual]
  );

  const mostrarControlesCapilares = capilarServicioActual && servicioUsaSinBascula;

  useEffect(() => {
    if (!servicioActual) return;
    const semilla = obtenerSemillaServicio(servicioActual);
    const plant = plantillasMap[servicioActual.id];
    const esSinBasculaSrv = esModoSinBasculaServicio(
      servicioActual,
      plant ?? null,
      especialidadServicioActual
    );

    setServicioNombreEdit(servicioActual.nombre);
    setServicioEspecialidadEdit(especialidadServicioActual);
    setServicioCategoriaEdit(servicioActual.categoria);
    setServicioDuracionEdit(
      normalizarDuracionServicioMinutos(servicioActual.duracionMinutos, 60)
    );
    setErrorEditServicio(null);

    setUsaFormulaColor(esSinBasculaSrv);
    const varsExt = servicioActual.perfilExtendido?.['variablesActivas'];
    if (Array.isArray(varsExt)) {
      setVariablesActivas(capilarServicioActual ? (varsExt as ClaveVariable[]) : []);
    } else if (!capilarServicioActual || !esSinBasculaSrv) {
      setVariablesActivas([]);
    } else {
      setVariablesActivas(
        servicioActual.usaFormulaColor
          ? ['largo', 'densidad', 'estado', 'canas']
          : ['largo', 'densidad', 'estado']
      );
    }

    const prodMatch = productos.find((p) => {
      if (!p.activo) return false;
      if (semilla.slug === 'balayage') return p.tipo === 'decolorante';
      if (semilla.slug === 'tinte-global') return p.tipo === 'tinte';
      if (semilla.slug === 'alisado-organico') return p.unidad === 'ml' && p.tipo === 'tratamiento';
      if (semilla.slug === 'hidratacion') return p.unidad === 'g' && p.tipo === 'tratamiento';
      return false;
    });
    if (prodMatch) {
      setSimTinteId(prodMatch.id);
    }

    if (plant) {
      setPrecioBase(Math.max(0, plant.precioBase));
      setRedondeo(plant.redondeo || 1000);
      setVigenciaDias(plant.vigenciaDias || 15);
      setAjustesEdit(normalizarAjustesVelvetStudio(plant.ajustes, especialidadServicioActual));
      const cons = (plant.consumo ?? {}) as ConsumoPlantillaInput;

      if (!esSinBasculaSrv) {
        setGramosTinteBase(0);
        setProporcionOxidante(0);
        setInsumosFijos(Math.max(0, Math.round(cons.insumosFijos ?? 0)));
      } else {
        const gramosNorm =
          typeof cons.gramosTinteBase === 'number'
            ? Math.max(0, cons.gramosTinteBase)
            : semilla.gramosBase;
        setGramosTinteBase(gramosNorm);
        const propNorm =
          typeof cons.proporcionOxidante === 'number'
            ? Math.max(0, cons.proporcionOxidante)
            : semilla.ratioPeroxido;
        setProporcionOxidante(propNorm);
        setInsumosFijos(
          typeof cons.insumosFijos === 'number'
            ? Math.max(0, Math.round(cons.insumosFijos))
            : semilla.insumosFijosCop
        );
      }
      setFactoresConsumo({
        largo: { ...FACTORES_CONSUMO_DEFECTO.largo, ...(cons.factores?.largo ?? {}) },
        densidad: {
          ...FACTORES_CONSUMO_DEFECTO.densidad,
          ...(cons.factores?.densidad ?? {}),
        },
        canas: { ...FACTORES_CONSUMO_DEFECTO.canas, ...(cons.factores?.canas ?? {}) },
      });
    } else {
      setPrecioBase(semilla.tarifaBaseCop);
      setRedondeo(1000);
      setVigenciaDias(15);
      setAjustesEdit(
        esSinBasculaSrv && capilarServicioActual
          ? normalizarAjustesVelvetStudio(undefined, especialidadServicioActual)
          : {}
      );
      setGramosTinteBase(esSinBasculaSrv ? semilla.gramosBase : 0);
      setProporcionOxidante(esSinBasculaSrv ? semilla.ratioPeroxido : 0);
      setInsumosFijos(esSinBasculaSrv ? semilla.insumosFijosCop : 0);
      setFactoresConsumo(FACTORES_CONSUMO_DEFECTO);
    }
  }, [servicioActual, plantillasMap, productos, especialidadServicioActual, capilarServicioActual]);

  const toggleVariableActiva = (clave: ClaveVariable) => {
    setVariablesActivas((prev) =>
      prev.includes(clave) ? prev.filter((c) => c !== clave) : [...prev, clave]
    );
  };

  const cambiarAjusteOpcion = (
    variable: ClaveVariable,
    opcion: string,
    campo: 'suma' | 'porcentaje',
    nuevoValor: string
  ) => {
    const num = Number(nuevoValor) || 0;
    setAjustesEdit((prev) => {
      const grupoActual = { ...(prev[variable] ?? {}) } as Record<string, AjusteValorVariable>;
      const actual: AjusteValorVariable = grupoActual[opcion] ?? { suma: 0, porcentaje: 0 };
      return {
        ...prev,
        [variable]: {
          ...grupoActual,
          [opcion]: {
            ...actual,
            [campo]: num,
          },
        },
      };
    });
  };

  const handleCrearServicio = async () => {
    const nombreLimpio = nuevoServicioNombre.trim();
    if (!nombreLimpio) {
      showToast('Escribe el nombre del servicio', 'error');
      return;
    }
    if (!esDuracionServicioValida(nuevoServicioDuracion)) {
      showToast('Selecciona una duración válida en múltiplos de 15 minutos', 'error');
      return;
    }
    const validacion = validarTerminosRestringidosColombia(nombreLimpio);
    if (!validacion.permitido) {
      setErrorRestriccionServicio(validacion.orientacionPreventiva);
      showToast('Nombre bloqueado por lineamiento sanitario preventivo', 'error');
      return;
    }
    const duplicado = servicios.some(
      (s) =>
        s.activo && normalizarTextoBusqueda(s.nombre) === normalizarTextoBusqueda(nombreLimpio)
    );
    if (duplicado) {
      showToast('Ya tienes un servicio activo con ese nombre', 'error');
      return;
    }
    setErrorRestriccionServicio(null);
    try {
      const esColorCapilar =
        aplicaFichaCapilar({
          packCapilarActivo: hairClinical.packActivo,
          especialidadServicio: especialidadNuevoServicio,
          contexto: contextoEspecialidadesOrg,
        }) &&
        (nuevoServicioCategoria === 'color' || nuevoServicioCategoria === 'decoloracion');
      const creado = await crearServicioSalon({
        nombre: nombreLimpio,
        categoria: nuevoServicioCategoria,
        especialidad: especialidadNuevoServicio,
        usaFormulaColor: esColorCapilar,
        duracionMinutos: nuevoServicioDuracion,
        orden: servicios.length,
        perfilExtendido: {
          costTrackingMode: esColorCapilar ? 'sin_bascula_mezcla' : 'por_servicio_fijo',
        },
      });
      setServicios((prev) => [...prev, creado]);
      setServicioId(creado.id);
      setNuevoServicioNombre('');
      setNuevoServicioDuracion(60);
      setCreandoServicio(false);
      showToast('Servicio agregado al menú', 'success');
    } catch (err) {
      console.error('[precios.crearServicio]', err);
      showToast('No se pudo crear el servicio', 'error');
    }
  };

  const handleImportarDesdeCatalogo = async (items: ItemCatalogoSeleccionado[]) => {
    if (items.length === 0) return;
    setGuardandoImportacion(true);
    try {
      const nombresActuales = new Set(servicios.map((s) => normalizarTextoBusqueda(s.nombre)));
      const aCrear = items.filter((it) => !nombresActuales.has(normalizarTextoBusqueda(it.nombre)));
      if (aCrear.length === 0) {
        showToast('Todos los servicios seleccionados ya existen en tu menú.', 'info');
        return;
      }

      const nuevosServicios: ServicioSalon[] = [];
      const nuevasPlantillas: Record<string, PlantillaPrecio> = {};

      for (let i = 0; i < aCrear.length; i++) {
        const item = aCrear[i];
        // Cada servicio nace con la especialidad de su procedimiento (#24).
        const especialidad = especialidadItemCatalogo(item, verticalExplorador);
        const creado = await crearServicioCatalogo(item, {
          orden: servicios.length + i,
          especialidad,
        });
        await publicarPlantillaCatalogo(creado, item, especialidad);
        const vigente = await obtenerPlantillaVigente(creado.id);
        if (vigente) nuevasPlantillas[creado.id] = vigente;
        nuevosServicios.push(creado);
      }

      setServicios((prev) => [...prev, ...nuevosServicios]);
      setPlantillasMap((prev) => ({ ...prev, ...nuevasPlantillas }));
      if (nuevosServicios[0]) setServicioId(nuevosServicios[0].id);
      setImportandoCatalogo(false);
      showToast(
        `${nuevosServicios.length} servicio(s) agregados sin modificar tus tarifas existentes`,
        'success'
      );
    } catch (err) {
      console.error('[precios.importarCatalogo]', err);
      showToast('No se pudieron importar todos los servicios', 'error');
    } finally {
      setGuardandoImportacion(false);
    }
  };

  const handleGuardarServicio = async () => {
    if (!servicioActual) return;
    const nombreLimpio = servicioNombreEdit.trim();
    if (!nombreLimpio || nombreLimpio.length > 80) {
      showToast('Ingresa un nombre de servicio válido (1 a 80 caracteres)', 'error');
      return;
    }
    if (!esDuracionServicioValida(servicioDuracionEdit)) {
      showToast('La duración del servicio debe ser múltiplo de 15 minutos (15 a 720 min)', 'error');
      return;
    }
    const validacion = validarTerminosRestringidosColombia(nombreLimpio);
    if (!validacion.permitido) {
      setErrorEditServicio(validacion.orientacionPreventiva);
      showToast('Nombre bloqueado por lineamiento sanitario preventivo', 'error');
      return;
    }
    const duplicadoActivo = servicios.some(
      (s) =>
        s.id !== servicioActual.id &&
        s.activo &&
        normalizarTextoBusqueda(s.nombre) === normalizarTextoBusqueda(nombreLimpio)
    );
    if (duplicadoActivo) {
      showToast('Otro servicio activo ya usa ese nombre', 'error');
      return;
    }
    setErrorEditServicio(null);
    setGuardandoServicio(true);
    try {
      const especialidadGuardar = servicioEspecialidadEdit ?? especialidadServicioActual;
      const capilarGuardar = aplicaFichaCapilar({
        packCapilarActivo: hairClinical.packActivo,
        especialidadServicio: especialidadGuardar,
        contexto: contextoEspecialidadesOrg,
      });
      const esSinBasculaGuardar = capilarGuardar ? usaFormulaColor : false;
      const srvActualizado = await actualizarServicioSalon(servicioActual.id, {
        nombre: nombreLimpio,
        categoria: servicioCategoriaEdit,
        ...(esHibrido && especialidadGuardar !== especialidadServicioActual
          ? { especialidad: especialidadGuardar }
          : {}),
        duracionMinutos: servicioDuracionEdit,
        usaFormulaColor: esSinBasculaGuardar,
        perfilExtendido: {
          ...servicioActual.perfilExtendido,
          costTrackingMode: esSinBasculaGuardar ? 'sin_bascula_mezcla' : 'por_servicio_fijo',
          variablesActivas: capilarGuardar ? variablesActivas : [],
        },
      });
      setServicios((prev) =>
        prev.map((s) => (s.id === srvActualizado.id ? srvActualizado : s))
      );

      const consumoPayload: Record<string, unknown> = {
        usaFormulaColor: esSinBasculaGuardar,
        gramosTinteBase: esSinBasculaGuardar ? Math.max(0, gramosTinteBase) : 0,
        proporcionOxidante: esSinBasculaGuardar ? Math.max(0, proporcionOxidante) : 0,
        insumosFijos: Math.max(0, Math.round(insumosFijos)),
        factores: factoresConsumo,
      };

      await publicarPlantillaPrecio({
        servicioId: servicioActual.id,
        precioBase: Math.max(0, Math.round(precioBase)),
        ajustes: capilarGuardar ? ajustesEdit : {},
        consumo: consumoPayload,
        redondeo,
        vigenciaDias,
      });

      const vigente = await obtenerPlantillaVigente(servicioActual.id);
      if (vigente) {
        setPlantillasMap((prev) => ({ ...prev, [servicioActual.id]: vigente }));
      }
      showToast(`Cambios de ${srvActualizado.nombre} guardados`, 'success');
    } catch (err) {
      console.error('[precios.guardarServicio]', err);
      showToast('No se pudieron guardar los cambios del servicio', 'error');
    } finally {
      setGuardandoServicio(false);
    }
  };

  const handleToggleActivoServicio = async (srv: ServicioSalon) => {
    setGuardandoServicio(true);
    try {
      const actualizado = await actualizarServicioSalon(srv.id, { activo: !srv.activo });
      setServicios((prev) => prev.map((s) => (s.id === actualizado.id ? actualizado : s)));
      showToast(
        actualizado.activo ? 'Servicio reactivado en tu menú' : 'Servicio archivado del menú',
        'success'
      );
    } catch (err) {
      console.error('[precios.toggleServicio]', err);
      showToast('No se pudo actualizar el estado del servicio', 'error');
    } finally {
      setGuardandoServicio(false);
    }
  };

  const iniciarEdicionEstilista = (est: EstilistaSalon) => {
    setEditEstId(est.id);
    setEditEstNombre(est.nombre);
    setEditEstTelefono(est.telefono ?? '');
    setEditEstMemberId(est.memberId ?? '');
  };

  const handleGuardarEdicionEstilista = async () => {
    if (!editEstId) return;
    const nombreLimpio = editEstNombre.trim();
    if (!nombreLimpio || nombreLimpio.length > 80) {
      showToast('Ingresa un nombre válido para el especialista', 'error');
      return;
    }
    setProcesandoEstId(editEstId);
    try {
      const actualizada = await actualizarEstilista(editEstId, {
        nombre: nombreLimpio,
        telefono: editEstTelefono.trim() || null,
        memberId: editEstMemberId.trim() || null,
      });
      setEstilistas((prev) => prev.map((e) => (e.id === actualizada.id ? actualizada : e)));
      setEditEstId(null);
      setEditEstNombre('');
      setEditEstTelefono('');
      setEditEstMemberId('');
      showToast('Datos del especialista actualizados', 'success');
    } catch (err) {
      console.error('[precios.editarEstilista]', err);
      showToast('No se pudo actualizar el especialista', 'error');
    } finally {
      setProcesandoEstId(null);
    }
  };

  const handleToggleActivoEstilista = async (est: EstilistaSalon) => {
    // Soft cap (#05): reactivar exige lugar en el plan; desactivar, nunca.
    if (!est.activo && resumenEquipo?.cupo.lleno) {
      showToast(mensajeErrorInvitacion('tope_especialistas'), 'error');
      return;
    }
    setProcesandoEstId(est.id);
    try {
      const actualizada = await actualizarEstilista(est.id, { activo: !est.activo });
      setEstilistas((prev) => prev.map((e) => (e.id === actualizada.id ? actualizada : e)));
      showToast(
        actualizada.activo ? 'Especialista activado' : 'Especialista desactivado',
        'success'
      );
      void recargarEquipo();
    } catch (err) {
      console.error('[precios.toggleEstilista]', err);
      showToast(
        mensajeErrorEspecialista(err, 'No se pudo actualizar el estado del especialista'),
        'error'
      );
    } finally {
      setProcesandoEstId(null);
    }
  };

  const iniciarEdicionProducto = (prod: ProductoSalon) => {
    setEditProdId(prod.id);
    setEditProdNombre(prod.nombre);
    setEditProdMarca(prod.marca ?? '');
    setEditProdTipo(prod.tipo);
    setEditProdUnidad(prod.unidad);
    setEditProdCantidad(String(prod.presentacionCantidad));
    setEditProdCosto(String(prod.precioCompra));
    setErrorEditProd(null);
  };

  const handleGuardarEdicionProducto = async () => {
    if (!editProdId) return;
    const cant = Number(editProdCantidad);
    const costo = Number(editProdCosto.replace(/\D/g, ''));
    if (!editProdNombre.trim() || !(cant > 0) || !Number.isFinite(costo) || costo < 0) {
      showToast('Completa nombre, presentación (> 0) y costo válido', 'error');
      return;
    }
    const validacion = validarTerminosRestringidosColombia(
      `${editProdNombre} ${editProdMarca}`
    );
    if (!validacion.permitido) {
      setErrorEditProd(validacion.orientacionPreventiva);
      showToast('Insumo bloqueado por lineamiento sanitario preventivo', 'error');
      return;
    }
    setErrorEditProd(null);
    setProcesandoProdId(editProdId);
    const costoAnterior = productos.find((p) => p.id === editProdId)?.precioCompra;
    try {
      const actualizado = await actualizarProductoSalon(editProdId, {
        nombre: editProdNombre.trim(),
        marca: editProdMarca.trim() || null,
        tipo: editProdTipo,
        unidad: editProdUnidad,
        presentacionCantidad: cant,
        precioCompra: costo,
      });
      setProductos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
      setEditProdId(null);
      if (costoAnterior !== actualizado.precioCompra) {
        void cargarMovimientosCompra();
      }
      showToast('Insumo actualizado en el catálogo', 'success');
    } catch (err) {
      console.error('[precios.editarProducto]', err);
      showToast('No se pudo actualizar el insumo', 'error');
    } finally {
      setProcesandoProdId(null);
    }
  };

  const handleToggleActivoProducto = async (prod: ProductoSalon) => {
    setProcesandoProdId(prod.id);
    try {
      const actualizado = await actualizarProductoSalon(prod.id, { activo: !prod.activo });
      setProductos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
      if (editProdId === prod.id) setEditProdId(null);
      showToast(
        actualizado.activo ? 'Insumo reactivado en tu catálogo' : 'Insumo archivado',
        'success'
      );
    } catch (err) {
      console.error('[precios.toggleProducto]', err);
      showToast('No se pudo actualizar el estado del insumo', 'error');
    } finally {
      setProcesandoProdId(null);
    }
  };

  const handleAgregarEstilista = async () => {
    if (!nuevaEstilistaNombre.trim()) {
      showToast('Ingresa el nombre del especialista', 'error');
      return;
    }
    // Soft cap (#05): el plan define cuántos especialistas activos caben.
    if (resumenEquipo?.cupo.lleno) {
      showToast(mensajeErrorInvitacion('tope_especialistas'), 'error');
      return;
    }
    const invitarAlCrear = nuevaEstilistaMemberId === CUENTA_INVITAR_POR_CORREO;
    setGuardandoEstilista(true);
    try {
      const creada = await crearEstilista({
        nombre: nuevaEstilistaNombre.trim(),
        activo: true,
        telefono: nuevaEstilistaTelefono.trim() || null,
        memberId: invitarAlCrear ? null : nuevaEstilistaMemberId.trim() || null,
      });
      setEstilistas((prev) => [...prev, creada]);
      setNuevaEstilistaNombre('');
      setNuevaEstilistaTelefono('');
      setNuevaEstilistaMemberId('');
      showToast('Especialista agregado al equipo', 'success');
      void recargarEquipo();
      if (invitarAlCrear) {
        setSolicitudInvitacion({
          especialista: {
            id: creada.id,
            nombre: creada.nombre,
            telefono: creada.telefono ?? null,
            activo: creada.activo,
          },
        });
      }
    } catch (err) {
      console.error('[precios.estilista]', err);
      showToast(mensajeErrorEspecialista(err, 'No se pudo guardar el especialista'), 'error');
    } finally {
      setGuardandoEstilista(false);
    }
  };

  const handleAgregarProducto = async () => {
    const cant = Number(prodCantidad);
    const costo = Number(prodCosto.replace(/\D/g, ''));
    if (!prodNombre.trim() || !(cant > 0) || costo < 0) {
      showToast('Completa nombre, presentación (> 0) y costo', 'error');
      return;
    }
    const validacionProd = validarTerminosRestringidosColombia(
      `${prodNombre} ${prodMarca}`
    );
    if (!validacionProd.permitido) {
      setErrorRestriccionProd(validacionProd.orientacionPreventiva);
      showToast('Insumo bloqueado por lineamiento sanitario preventivo', 'error');
      return;
    }
    setErrorRestriccionProd(null);
    setGuardandoProd(true);
    try {
      const creado = await crearProductoSalon({
        nombre: prodNombre.trim(),
        marca: prodMarca.trim() || null,
        tipo: prodTipo,
        unidad: prodUnidad,
        presentacionCantidad: cant,
        precioCompra: costo,
        activo: true,
      });
      setProductos((prev) => [...prev, creado]);
      if (creado.unidad === 'g' && !simTinteId) setSimTinteId(creado.id);
      if (creado.unidad === 'ml' && !simOxidanteId) setSimOxidanteId(creado.id);
      setProdNombre('');
      setProdMarca('');
      showToast('Insumo guardado en el catálogo', 'success');
    } catch (err) {
      console.error('[precios.producto]', err);
      showToast('No se pudo guardar el insumo', 'error');
    } finally {
      setGuardandoProd(false);
    }
  };

  const iniciarEdicionReglaComision = (regla: ReglaComision) => {
    if (!regla.id || regla.id === 'regla-saludable-defecto') return;
    setEditComReglaId(regla.id);
    setComEstilistaId(regla.estilistaId ?? '');
    setComServicioId(regla.servicioId ?? '');
    setComTipo(regla.tipo);
    setComValor(String(regla.valor));
    setComBase(regla.base ?? 'precio_menos_producto');
  };

  const handleAgregarComision = async () => {
    const val = Number(comValor);
    if (!Number.isFinite(val) || val < 0) {
      showToast('Ingresa un valor de comisión válido', 'error');
      return;
    }
    setGuardandoCom(true);
    try {
      const alcanceCoincidente = comisiones.find(
        (c) =>
          (c.estilistaId ?? null) === (comEstilistaId || null) &&
          (c.servicioId ?? null) === (comServicioId || null)
      );
      const idACerrar = editComReglaId ?? alcanceCoincidente?.id ?? null;

      if (idACerrar) {
        const nuevaVersion = await reemplazarReglaComision(idACerrar, {
          estilistaId: comEstilistaId || null,
          servicioId: comServicioId || null,
          tipo: comTipo,
          valor: val,
          base: comBase,
        });
        setComisiones((prev) => [
          nuevaVersion,
          ...prev.filter((c) => c.id !== idACerrar && c.id !== alcanceCoincidente?.id),
        ]);
        setEditComReglaId(null);
        showToast('Nueva versión de comisión publicada (historial preservado)', 'success');
      } else {
        const creada = await crearReglaComision({
          estilistaId: comEstilistaId || null,
          servicioId: comServicioId || null,
          tipo: comTipo,
          valor: val,
          base: comBase,
        });
        setComisiones((prev) => [creada, ...prev]);
        showToast('Regla de comisión guardada', 'success');
      }
    } catch (err) {
      console.error('[precios.comision]', err);
      showToast('No se pudo guardar la regla de comisión', 'error');
    } finally {
      setGuardandoCom(false);
    }
  };

  const handleEliminarComision = async (id: string) => {
    try {
      await cerrarReglaComision(id);
      setComisiones((prev) => prev.filter((c) => c.id !== id));
      showToast('Regla desactivada. Los cobros anteriores conservan su comisión.', 'success');
    } catch {
      showToast('No se pudo desactivar la regla', 'error');
    }
  };

  const reglasComisionEfectivas: readonly ReglaComision[] = useMemo(
    () =>
      comisiones.length > 0
        ? comisiones
        : [REGLA_COMISION_SALUDABLE_DEFECTO],
    [comisiones]
  );

  const simulacion = useMemo(() => {
    const semillaSim = obtenerSemillaServicio(servicioActual);

    if (!mostrarControlesCapilares) {
      const resPrecio = calcularPrecioCotizacion(
        {
          precioBase: Math.max(0, precioBase),
          ajustes: {},
          variablesActivas: [],
          redondeo,
        },
        {}
      );
      const resCosto = calcularCostoProducto({
        variables: {},
        consumo: {
          usaFormulaColor: false,
          gramosTinteBase: 0,
          proporcionOxidante: 0,
          insumosFijos: Math.max(0, insumosFijos),
        },
      });
      const resComision = calcularComisionYMargen({
        precio: resPrecio.precioCalculado,
        costoProducto: resCosto.costoTotal,
        reglas: reglasComisionEfectivas,
        estilistaId: simEstilistaId || null,
        servicioId: servicioActual?.id ?? null,
        redondeo,
      });

      return {
        resPrecio,
        resCosto,
        resComision,
        avisos: [],
        usaOx: false,
      };
    }

    const resPrecio = calcularPrecioCotizacion(
      {
        precioBase: Math.max(0, precioBase),
        ajustes: normalizarAjustesVelvetStudio(ajustesEdit, especialidadServicioActual),
        variablesActivas,
        redondeo,
      },
      {
        largo: simLargo,
        densidad: simDensidad,
        estado: simEstado,
        canas: simCanas,
      }
    );

    const productosActivosSim = productos.filter((p) => p.activo);

    const prodTinteReal =
      productosActivosSim.find((p) => {
        if (semillaSim.slug === 'balayage') return p.tipo === 'decolorante';
        if (semillaSim.slug === 'tinte-global') return p.tipo === 'tinte';
        if (semillaSim.slug === 'alisado-organico') return p.unidad === 'ml' && p.tipo === 'tratamiento';
        if (semillaSim.slug === 'hidratacion') return p.unidad === 'g' && p.tipo === 'tratamiento';
        return p.id === simTinteId;
      }) ??
      productosActivosSim.find((p) => p.id === simTinteId) ??
      productosActivosSim.find((p) => p.unidad === 'g');

    const prodOxReal =
      productosActivosSim.find((p) => p.tipo === 'oxidante' && p.unidad === 'ml') ??
      productosActivosSim.find((p) => p.id === simOxidanteId) ??
      productosActivosSim.find((p) => p.unidad === 'ml');

    const prodTinteUsado = prodTinteReal ?? {
      nombre: semillaSim.nombre,
      precioUnitario: semillaSim.costoGramoBaseCop,
    };

    const usaOx = proporcionOxidante > 0;
    const prodOxUsado = usaOx
      ? prodOxReal ?? {
          nombre: 'Loción Activadora / Peróxido',
          precioUnitario: semillaSim.costoMlPeroxidoCop,
        }
      : { nombre: 'Sin peróxido', precioUnitario: 0 };

    const gramosEfectivos = Math.max(0, gramosTinteBase);
    const insumosEfectivos = Math.max(0, insumosFijos);

    const resCosto = calcularCostoProducto({
      variables: {
        largo: simLargo,
        densidad: simDensidad,
        canas: simCanas,
      },
      consumo: {
        usaFormulaColor: true,
        gramosTinteBase: gramosEfectivos,
        proporcionOxidante: usaOx ? proporcionOxidante || semillaSim.ratioPeroxido : 0,
        insumosFijos: insumosEfectivos,
        factores: factoresConsumo,
      },
      ...(!usaFormulaColor
        ? {
            formulaFinal: {
              componentes: [
                {
                  descripcion: semillaSim.nombre,
                  gramos: gramosEfectivos,
                },
              ],
              proporcion: 0,
            },
            aplicarFactoresAFormula: false,
          }
        : {}),
      productoTinte: prodTinteUsado,
      productoOxidante: prodOxUsado,
    });

    const resComision = calcularComisionYMargen({
      precio: resPrecio.precioCalculado,
      costoProducto: resCosto.costoTotal,
      reglas: reglasComisionEfectivas,
      estilistaId: simEstilistaId || null,
      servicioId: servicioActual?.id ?? null,
      redondeo,
    });

    const avisos = evaluarAvisosEstandar({
      estado: simEstado,
      canas: simCanas,
      categoriaServicio: servicioActual?.categoria,
      usaFormulaColor,
    });

    return {
      resPrecio,
      resCosto,
      resComision,
      avisos,
      usaOx,
    };
  }, [
    mostrarControlesCapilares,
    precioBase,
    ajustesEdit,
    verticalOrg,
    variablesActivas,
    simLargo,
    simDensidad,
    simEstado,
    simCanas,
    redondeo,
    productos,
    simTinteId,
    simOxidanteId,
    usaFormulaColor,
    gramosTinteBase,
    proporcionOxidante,
    insumosFijos,
    factoresConsumo,
    reglasComisionEfectivas,
    simEstilistaId,
    servicioActual,
  ]);

  const miembrosOcupadosSet = useMemo(
    () => new Set(estilistas.filter((e) => e.activo && e.memberId).map((e) => e.memberId!)),
    [estilistas]
  );

  // «Cuenta de acceso» con el correo real de cada cuenta (#06). Si el servidor
  // aún no respondió, se usa la lista anterior (nombre y rol).
  const cuentasDeAcceso = useMemo(
    (): Array<{ userId: string; displayLabel: string }> =>
      resumenEquipo
        ? resumenEquipo.miembros.map((m) => ({ userId: m.userId, displayLabel: m.etiqueta }))
        : miembrosOrg.map((m) => ({ userId: m.userId, displayLabel: m.displayLabel })),
    [resumenEquipo, miembrosOrg]
  );

  const invitacionPorEspecialista = useMemo(() => {
    const mapa = new Map<string, { expiresAt: string; vencida: boolean }>();
    for (const inv of resumenEquipo?.invitaciones ?? []) {
      if (inv.estilistaId) {
        mapa.set(inv.estilistaId, { expiresAt: inv.expiresAt, vencida: inv.estado === 'vencida' });
      }
    }
    return mapa;
  }, [resumenEquipo]);

  const especialistasInvitables = useMemo(
    () =>
      estilistas.map((e) => ({
        id: e.id,
        nombre: e.nombre,
        telefono: e.telefono ?? null,
        activo: e.activo,
      })),
    [estilistas]
  );

  // Servicios para los selectores buscables (#13, #18): activos primero, con
  // tarifa vigente, duración y la categoría con el nombre de la especialidad.
  const opcionesServicios = useMemo(
    (): OpcionSelectorBuscable[] =>
      [...servicios]
        .sort((a, b) => Number(b.activo) - Number(a.activo))
        .map((srv) => {
          const plant = plantillasMap[srv.id];
          const tarifa = plant ? plant.precioBase : obtenerSemillaServicio(srv).tarifaBaseCop;
          return {
            id: srv.id,
            etiqueta: srv.nombre,
            detalle: [
              formatearPrecioCop(tarifa),
              srv.duracionMinutos ? `${srv.duracionMinutos} min` : null,
            ]
              .filter(Boolean)
              .join(' · '),
            categoria: claveCategoriaServicio(srv, verticalOrg),
            textoBusqueda: nombreCategoriaServicio(
              especialidadDeServicio(srv, { vertical: verticalOrg }),
              srv.categoria
            ),
            insignia: srv.activo ? undefined : 'Inactivo',
            atenuada: !srv.activo,
          };
        }),
    [servicios, plantillasMap, verticalOrg]
  );

  const categoriasServicios = useMemo(
    () => categoriasServicioPresentes(verticalOrg, servicios),
    [verticalOrg, servicios]
  );

  const opcionesCategoriasServicios = useMemo(
    (): OpcionFiltro[] => [
      { id: 'todas', etiqueta: 'Todos', conteo: servicios.length },
      ...categoriasServicios,
    ],
    [categoriasServicios, servicios.length]
  );

  // Selector rápido de Insumos y costos: servicios agrupados por categoría.
  const gruposServiciosPorCategoria = useMemo(
    () =>
      categoriasServicios.map((cat) => ({
        ...cat,
        servicios: servicios.filter((srv) => claveCategoriaServicio(srv, verticalOrg) === cat.id),
      })),
    [categoriasServicios, servicios]
  );

  const costoUnitarioPreview = useMemo(() => {
    const cant = Number(prodCantidad);
    const costo = Number(prodCosto.replace(/\D/g, ''));
    return Math.round(
      calcularPrecioUnitarioProducto({
        presentacionCantidad: cant,
        precioCompra: costo,
      })
    );
  }, [prodCantidad, prodCosto]);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] font-sans pb-36 lg:pb-12">
      <VelvetTopHeader
        verticalOrganizacion={cargandoVertical ? undefined : verticalOrg}
        verticalesActivasOrganizacion={cargandoVertical ? undefined : verticalesOrg}
      />

      <div className="border-b border-[#E4E4E7] px-4 sm:px-6 pt-6 pb-4">
        <div className="max-w-5xl mx-auto flex items-center gap-3.5">
          <div className="min-w-0">
            {cargandoVertical ? (
              <div className="skeleton-shimmer h-8 w-72 max-w-full rounded-lg" aria-hidden />
            ) : (
              <h1 className="m-0 font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#111111] leading-tight truncate">
                {hairClinical.packActivo
                  ? 'Servicios, catálogo químico y comisiones'
                  : 'Servicios, insumos y comisiones'}
              </h1>
            )}
          </div>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1.5 rounded-xl bg-white border border-[#E4E4E7]">
          <button
            type="button"
            onClick={() => setPestana('servicios')}
            className={`min-h-[46px] px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none ${
              pestana === 'servicios'
                ? 'bg-[#111111] text-white'
                : 'bg-transparent text-[#52525B] hover:bg-[#FAFAFA] hover:text-[#111111]'
            }`}
          >
            Servicios y tarifas
          </button>

          <button
            type="button"
            onClick={() => setPestana('quimica')}
            className={`min-h-[46px] px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none inline-flex items-center justify-center gap-1.5 ${
              pestana === 'quimica'
                ? 'bg-[#111111] text-white'
                : 'bg-transparent text-[#52525B] hover:bg-[#FAFAFA] hover:text-[#111111]'
            }`}
          >
            <span>
              {hairClinical.packActivo
                ? 'Catálogo químico ($/g y $/ml)'
                : 'Insumos y costos'}
            </span>
            {!tienePlanPro && <Lock size={12} />}
          </button>

          <button
            type="button"
            onClick={() => setPestana('comisiones')}
            className={`min-h-[46px] px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none inline-flex items-center justify-center gap-1.5 ${
              pestana === 'comisiones'
                ? 'bg-[#111111] text-white'
                : 'bg-transparent text-[#52525B] hover:bg-[#FAFAFA] hover:text-[#111111]'
            }`}
          >
            <span>Equipo y comisiones</span>
            {!tienePlanPro && <Lock size={12} />}
          </button>
        </div>

        {pestana === 'servicios' && (
          <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 space-y-3.5">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <span className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                Servicios de tu estudio
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImportandoCatalogo((v) => {
                      const next = !v;
                      if (next) setVerticalExplorador(verticalOrg);
                      return next;
                    });
                    setCreandoServicio(false);
                  }}
                  className="min-h-[40px] px-3.5 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Sparkles size={13} /> Importar desde catálogo Colombia
                </button>
                {puedeImportarCatalogo && (
                  <button
                    type="button"
                    onClick={() => {
                      setImportadorCsv('servicios');
                      setImportandoCatalogo(false);
                      setCreandoServicio(false);
                    }}
                    disabled={cargando}
                    className="min-h-[40px] px-3.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <FileUp size={13} /> Importar CSV
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCreandoServicio((v) => !v);
                    setImportandoCatalogo(false);
                  }}
                  className="min-h-[40px] px-3.5 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7]/60 border border-[#E4E4E7] text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus size={14} /> Nuevo servicio
                </button>
              </div>
            </div>

            {importandoCatalogo && (
              <SelectorCatalogoColombia
                modo="importacion"
                vertical={verticalExplorador}
                onChangeVertical={setVerticalExplorador}
                cityCode={cityCodeCatalogo}
                onChangeCityCode={setCityCodeCatalogo}
                segmento={segmentoCatalogo}
                onChangeSegmento={setSegmentoCatalogo}
                nombresYaExistentes={servicios.map((s) => s.nombre)}
                onConfirmImport={handleImportarDesdeCatalogo}
                importando={guardandoImportacion}
              />
            )}

            {creandoServicio && (
              <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Nombre del servicio
                    </label>
                    <input
                      type="text"
                      value={nuevoServicioNombre}
                      onChange={(e) => setNuevoServicioNombre(e.target.value)}
                      placeholder={ESPECIALIDADES[especialidadNuevoServicio].ejemplos.servicio}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#111111] placeholder-[#71717A]"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Duración (múltiplo 15 min)
                    </label>
                    <select
                      value={nuevoServicioDuracion}
                      onChange={(e) => setNuevoServicioDuracion(Number(e.target.value))}
                      className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-white font-mono text-sm font-bold text-[#111111] tabular-nums"
                    >
                      {DURACIONES_SERVICIO_MINUTOS.map((min) => (
                        <option key={min} value={min}>
                          {min} min
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {esHibrido && (
                  <div>
                    <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Especialidad del servicio
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {verticalesOrg.map((esp) => {
                        const active = especialidadNuevoServicio === esp;
                        return (
                          <button
                            key={esp}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setNuevoServicioEspecialidad(esp);
                              setNuevoServicioCategoria(
                                ESPECIALIDADES[esp].categoriasServicio[0]?.valor ?? 'otro'
                              );
                            }}
                            className={`min-h-[42px] px-3.5 py-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                              active
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                            }`}
                          >
                            {ESPECIALIDADES[esp].nombre}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div>
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Categoría del servicio
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {categoriasNuevoServicio.map((cat) => {
                      const active = nuevoServicioCategoria === cat.valor;
                      return (
                        <button
                          key={`${cat.valor}-${cat.etiqueta}`}
                          type="button"
                          onClick={() => setNuevoServicioCategoria(cat.valor)}
                          className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                          }`}
                        >
                          {cat.etiqueta}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <Btn size="md" variant="primary" onClick={handleCrearServicio}>
                    Agregar servicio
                  </Btn>
                  <Btn size="md" variant="outline" onClick={() => setCreandoServicio(false)}>
                    Cancelar
                  </Btn>
                </div>
                {errorRestriccionServicio && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626]"
                  >
                    {errorRestriccionServicio}
                  </div>
                )}
              </div>
            )}

            {cargando ? (
              <div className="skeleton-shimmer h-12 rounded-xl" />
            ) : (
              <SelectorBuscable
                etiqueta="Servicio a editar"
                ocultarEtiqueta
                opciones={opcionesServicios}
                valor={servicioId}
                onChange={setServicioId}
                placeholder="Buscar servicio por nombre o categoría…"
                categorias={opcionesCategoriasServicios}
              />
            )}
          </section>
        )}

        {pestana === 'servicios' && servicioActual && (
          <div className="space-y-5">
            <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-5">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <div>
                  <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                    {servicioActual.nombre}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {plantillasMap[servicioActual.id] && servicioActual.activo && (
                    <span className="px-3 py-1 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] text-xs font-bold">
                      Tarifa vigente
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={guardandoServicio}
                    onClick={() => handleToggleActivoServicio(servicioActual)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#52525B] hover:text-[#111111] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {servicioActual.activo ? (
                      <>
                        <Archive size={13} />
                        <span>Desactivar</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw size={13} />
                        <span>Reactivar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Edición de nombre, categoría y duración en agenda */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                <div className="md:col-span-5">
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Nombre del servicio
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={servicioNombreEdit}
                    onChange={(e) => {
                      setServicioNombreEdit(e.target.value);
                      if (errorEditServicio) setErrorEditServicio(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2 rounded-lg border border-[#E4E4E7] bg-white text-sm font-semibold text-[#111111]"
                  />
                </div>

                {esHibrido && (
                  <div className="md:col-span-12">
                    <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Especialidad
                    </label>
                    <select
                      value={servicioEspecialidadEdit ?? especialidadServicioActual}
                      onChange={(e) => {
                        const esp = e.target.value as VerticalSalon;
                        setServicioEspecialidadEdit(esp);
                        if (
                          !ESPECIALIDADES[esp].categoriasServicio.some(
                            (c) => c.valor === servicioCategoriaEdit
                          )
                        ) {
                          setServicioCategoriaEdit(
                            ESPECIALIDADES[esp].categoriasServicio[0]?.valor ?? 'otro'
                          );
                        }
                      }}
                      className="w-full sm:max-w-sm min-h-[46px] px-3.5 py-2 rounded-lg border border-[#E4E4E7] bg-white text-sm font-semibold text-[#111111]"
                    >
                      {verticalesOrg.map((esp) => (
                        <option key={esp} value={esp}>
                          {ESPECIALIDADES[esp].nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="md:col-span-4">
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Categoría
                  </label>
                  <select
                    value={servicioCategoriaEdit}
                    onChange={(e) =>
                      setServicioCategoriaEdit(e.target.value as CategoriaServicioDB)
                    }
                    className="w-full min-h-[46px] px-3.5 py-2 rounded-lg border border-[#E4E4E7] bg-white text-sm font-semibold text-[#111111]"
                  >
                    {categoriasDisponibles.map((cat) => (
                      <option key={`${cat.valor}-${cat.etiqueta}`} value={cat.valor}>
                        {cat.etiqueta}
                      </option>
                    ))}
                    {!categoriasDisponibles.some((c) => c.valor === servicioCategoriaEdit) && (
                      <option value={servicioCategoriaEdit}>{servicioCategoriaEdit}</option>
                    )}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Duración en agenda
                  </label>
                  <div className="relative">
                    <Clock
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A] pointer-events-none"
                    />
                    <select
                      value={servicioDuracionEdit}
                      onChange={(e) => setServicioDuracionEdit(Number(e.target.value))}
                      className="w-full min-h-[46px] pl-8 pr-3 py-2 rounded-lg border border-[#E4E4E7] bg-white font-mono text-sm font-bold text-[#111111] tabular-nums"
                    >
                      {DURACIONES_SERVICIO_MINUTOS.map((min) => (
                        <option key={min} value={min}>
                          {min} min
                        </option>
                      ))}
                      {!DURACIONES_SERVICIO_MINUTOS.includes(
                        servicioDuracionEdit as (typeof DURACIONES_SERVICIO_MINUTOS)[number]
                      ) && <option value={servicioDuracionEdit}>{servicioDuracionEdit} min</option>}
                    </select>
                  </div>
                </div>
              </div>

              {errorEditServicio && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626]"
                >
                  {errorEditServicio}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Precio base ($ COP)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={precioBase}
                    onChange={(e) => setPrecioBase(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-base font-bold text-[#111111] tabular-nums"
                  />
                </div>

                <div>
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Redondeo comercial
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {OPCIONES_REDONDEO.map((op) => {
                      const active = redondeo === op.valor;
                      return (
                        <button
                          key={op.valor}
                          type="button"
                          onClick={() => setRedondeo(op.valor)}
                          aria-pressed={active}
                          className={`min-h-[48px] px-2 rounded-xl text-xs font-bold tabular-nums border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:text-[#111111]'
                          }`}
                        >
                          {op.etiqueta}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Vigencia de cotización (días)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={vigenciaDias}
                    onChange={(e) => setVigenciaDias(Math.max(1, Number(e.target.value) || 15))}
                    className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-base font-bold text-[#111111] tabular-nums"
                  />
                </div>
              </div>

              {mostrarControlesCapilares && (
                <>
                  <div>
                    <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-2">
                      Factores capilares que ajustan el precio en silla
                    </span>
                    <div className="flex gap-2 flex-wrap">
                      {ORDEN_VARIABLES.map((clave) => {
                        const activa = variablesActivas.includes(clave);
                        return (
                          <button
                            key={clave}
                            type="button"
                            onClick={() => toggleVariableActiva(clave)}
                            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              activa
                                ? 'bg-[#F4F4F5] text-[#111111] border-[#111111]'
                                : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:border-[#E4E4E7] hover:text-[#111111]'
                            }`}
                          >
                            {activa ? '✓ ' : '+ '}
                            {ETIQUETAS_VARIABLE[clave]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    {ORDEN_VARIABLES.filter((c) => variablesActivas.includes(c)).map((clave) => {
                      const opciones = CATALOGO_VARIABLES[clave];
                      const grupo = (ajustesEdit[clave] ?? {}) as Record<
                        string,
                        AjusteValorVariable | undefined
                      >;
                      return (
                        <div
                          key={clave}
                          className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-3"
                        >
                          <h3 className="m-0 font-sans text-sm font-bold text-[#111111]">
                            {ETIQUETAS_VARIABLE[clave]}
                          </h3>
                          <div className="space-y-2.5">
                            {opciones.map((op) => {
                              const aj = grupo[op.valor] ?? { suma: 0, porcentaje: 0 };
                              return (
                                <div
                                  key={op.valor}
                                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-white p-3 rounded-xl border border-[#E4E4E7]"
                                >
                                  <div className="sm:col-span-5">
                                    <div className="text-xs font-bold text-[#111111]">
                                      {op.etiqueta}
                                    </div>
                                    <div className="text-[11px] text-[#71717A]">{op.guia}</div>
                                  </div>
                                  <div className="sm:col-span-4">
                                    <label className="block font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1">
                                      + Suma ($ COP)
                                    </label>
                                    <input
                                      type="number"
                                      step={1000}
                                      value={aj.suma ?? 0}
                                      onChange={(e) =>
                                        cambiarAjusteOpcion(clave, op.valor, 'suma', e.target.value)
                                      }
                                      className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-xs font-bold text-[#111111] text-right tabular-nums"
                                    />
                                  </div>
                                  <div className="sm:col-span-3">
                                    <label className="block font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1">
                                      + Porcentaje (%)
                                    </label>
                                    <input
                                      type="number"
                                      step={1}
                                      value={aj.porcentaje ?? 0}
                                      onChange={(e) =>
                                        cambiarAjusteOpcion(
                                          clave,
                                          op.valor,
                                          'porcentaje',
                                          e.target.value
                                        )
                                      }
                                      className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-xs font-bold text-[#111111] text-right tabular-nums"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="pt-2">
                <Btn
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={guardandoServicio}
                  onClick={handleGuardarServicio}
                  icon={guardandoServicio ? <Sparkles size={16} /> : <Check size={16} />}
                >
                  {guardandoServicio
                    ? 'Guardando cambios…'
                    : `Guardar cambios de ${servicioActual.nombre}`}
                </Btn>
              </div>
            </section>
          </div>
        )}

        {pestana === 'quimica' && (
          <div className="space-y-5">
            {servicioActual && (
              <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                    <Sliders size={17} className="text-[#111111]" />
                  </div>
                  <div>
                    <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                      {capilarServicioActual
                        ? `Consumo base · ${servicioActual.nombre}`
                        : `Insumos del servicio · ${servicioActual.nombre}`}
                    </h2>
                  </div>
                </div>

                <label className="block">
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Servicio
                  </span>
                  <select
                    value={servicioId}
                    onChange={(e) => setServicioId(e.target.value)}
                    aria-label="Elegir el servicio cuyos insumos quieres editar"
                    className="w-full sm:max-w-md min-h-[44px] px-3.5 py-2 rounded-lg border border-[#E4E4E7] bg-white text-sm font-semibold text-[#111111]"
                  >
                    {gruposServiciosPorCategoria.map((grupo) => (
                      <optgroup key={grupo.id} label={grupo.etiqueta}>
                        {grupo.servicios.map((srv) => (
                          <option key={srv.id} value={srv.id}>
                            {srv.nombre}
                            {srv.activo ? '' : ' (inactivo)'}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>

                {capilarServicioActual ? (
                  <>
                    <label className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center gap-3 text-xs font-bold text-[#111111] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={usaFormulaColor}
                        onChange={(e) => setUsaFormulaColor(e.target.checked)}
                        className="w-5 h-5 accent-[#111111] cursor-pointer"
                      />
                      <span>Este servicio consume tinte / decolorante + oxidante</span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                          Gramos base (g)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={gramosTinteBase}
                          onChange={(e) => setGramosTinteBase(Number(e.target.value) || 0)}
                          className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white font-mono text-sm font-bold text-[#111111] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                          Prop. oxidante (1:X)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          value={proporcionOxidante}
                          onChange={(e) => setProporcionOxidante(Number(e.target.value) || 0)}
                          className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white font-mono text-sm font-bold text-[#111111] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                          Insumos fijos ($)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={insumosFijos}
                          onChange={(e) => setInsumosFijos(Number(e.target.value) || 0)}
                          className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm font-bold text-[#111111] tabular-nums"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Costo estimado de insumos o kit por servicio ($ COP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={insumosFijos}
                      onChange={(e) => setInsumosFijos(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="w-full max-w-sm min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm font-bold text-[#111111] tabular-nums"
                    />
                    <p className="m-0 mt-1.5 text-xs text-[#71717A] leading-relaxed">
                      Opcional. Si lo dejas en $0, el servicio se cotiza sobre su tarifa base limpia y puedes afinarlo cuando quieras.
                    </p>
                  </div>
                )}

                <div>
                  <Btn
                    size="md"
                    variant="primary"
                    disabled={guardandoServicio}
                    onClick={handleGuardarServicio}
                  >
                    {guardandoServicio
                      ? 'Guardando…'
                      : `Guardar insumos de ${servicioActual.nombre}`}
                  </Btn>
                </div>
              </section>
            )}

            <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                    <Package size={17} className="text-[#111111]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                      {hairClinical.packActivo
                        ? 'Catálogo químico ($/g y $/ml)'
                        : 'Catálogo de insumos del estudio'}
                    </h2>
                  </div>
                </div>
                {puedeImportarCatalogo && (
                  <button
                    type="button"
                    onClick={() => setImportadorCsv('insumos')}
                    disabled={cargando}
                    className="min-h-[40px] px-3.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <FileUp size={13} /> Importar CSV
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Nombre del insumo
                  </label>
                  <input
                    type="text"
                    value={prodNombre}
                    onChange={(e) => setProdNombre(e.target.value)}
                    placeholder={ESPECIALIDADES[verticalOrg].ejemplos.insumo}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm text-[#111111] placeholder-[#71717A]"
                  />
                </div>
                <div>
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Marca comercial
                  </label>
                  <input
                    type="text"
                    value={prodMarca}
                    onChange={(e) => setProdMarca(e.target.value)}
                    placeholder={ESPECIALIDADES[verticalOrg].ejemplos.marca}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm text-[#111111] placeholder-[#71717A]"
                  />
                </div>
              </div>

              <div>
                <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                  Tipo de insumo
                </span>
                <div className="flex flex-wrap gap-2">
                  {tiposProductoDisponibles.map((t) => {
                    const active = prodTipo === t.valor;
                    return (
                      <button
                        key={`${t.valor}-${t.etiqueta}`}
                        type="button"
                        onClick={() => setProdTipo(t.valor)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                        }`}
                      >
                        {t.etiqueta}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Unidad de medida
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { v: 'g', label: 'g' },
                        { v: 'ml', label: 'ml' },
                        { v: 'unidad', label: 'Und.' },
                      ] as const
                    ).map(({ v, label }) => {
                      const active = prodUnidad === v;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setProdUnidad(v)}
                          aria-pressed={active}
                          className={`min-h-[46px] rounded-xl font-mono text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:text-[#111111]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Presentación ({prodUnidad})
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={prodCantidad}
                    onChange={(e) => setProdCantidad(e.target.value)}
                    placeholder="Ej. 15"
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white font-mono text-sm font-bold text-[#111111] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Costo envase ($ COP)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={prodCosto}
                    onChange={(e) => setProdCosto(e.target.value)}
                    placeholder="Ej. 28000"
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm font-bold text-[#111111] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center flex-wrap gap-3 p-4 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7]">
                <span className="text-xs font-semibold text-[#52525B]">
                  Costo unitario calculado:{' '}
                  <strong className="font-mono text-sm font-bold text-[#111111] tabular-nums">
                    {formatearPrecioCop(costoUnitarioPreview)} / {prodUnidad}
                  </strong>
                </span>
                <Btn
                  size="md"
                  variant="primary"
                  disabled={guardandoProd}
                  onClick={handleAgregarProducto}
                >
                  Agregar insumo
                </Btn>
              </div>

              {errorRestriccionProd && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626]"
                >
                  {errorRestriccionProd}
                </div>
              )}

              {productos.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {productos.map((p) => {
                    const unitario = Math.round(calcularPrecioUnitarioProducto(p));
                    const enEdicionProd = editProdId === p.id;
                    const ocupadoProd = procesandoProdId === p.id;

                    if (enEdicionProd) {
                      return (
                        <div
                          key={p.id}
                          className="p-4 rounded-xl bg-[#FAFAFA] border border-[#111111] space-y-3"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1">
                                Nombre del insumo
                              </label>
                              <input
                                type="text"
                                value={editProdNombre}
                                onChange={(e) => {
                                  setEditProdNombre(e.target.value);
                                  if (errorEditProd) setErrorEditProd(null);
                                }}
                                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white text-xs font-semibold text-[#111111]"
                              />
                            </div>
                            <div>
                              <label className="block font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1">
                                Marca comercial
                              </label>
                              <input
                                type="text"
                                value={editProdMarca}
                                onChange={(e) => {
                                  setEditProdMarca(e.target.value);
                                  if (errorEditProd) setErrorEditProd(null);
                                }}
                                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#111111]"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1">
                                Unidad
                              </label>
                              <select
                                value={editProdUnidad}
                                onChange={(e) =>
                                  setEditProdUnidad(e.target.value as 'g' | 'ml' | 'unidad')
                                }
                                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs font-bold text-[#111111]"
                              >
                                <option value="g">g (gramos)</option>
                                <option value="ml">ml (mililitros)</option>
                                <option value="unidad">unidad</option>
                              </select>
                            </div>
                            <div>
                              <label className="block font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1">
                                Presentación ({editProdUnidad})
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={editProdCantidad}
                                onChange={(e) => setEditProdCantidad(e.target.value)}
                                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs font-bold text-[#111111] tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1">
                                Costo compra ($ COP)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={500}
                                value={editProdCosto}
                                onChange={(e) => setEditProdCosto(e.target.value)}
                                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white text-xs font-bold text-[#111111] tabular-nums"
                              />
                            </div>
                          </div>

                          {errorEditProd && (
                            <div
                              role="alert"
                              className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626]"
                            >
                              {errorEditProd}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={ocupadoProd}
                                onClick={handleGuardarEdicionProducto}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Check size={14} />
                                <span>Guardar cambios</span>
                              </button>
                              <button
                                type="button"
                                disabled={ocupadoProd}
                                onClick={() => {
                                  setEditProdId(null);
                                  setErrorEditProd(null);
                                }}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-bold text-[#52525B] cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={ocupadoProd}
                              onClick={() => handleToggleActivoProducto(p)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-bold text-[#B45309] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Archive size={13} />
                              <span>{p.activo ? 'Desactivar insumo' : 'Reactivar insumo'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    }

                    const historial = historialPorInsumo[p.id] ?? [];
                    const historialAbierto = historialAbiertoId === p.id && historial.length > 0;

                    return (
                      <div
                        key={p.id}
                        className={`rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] ${
                          !p.activo ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex flex-wrap justify-between items-center gap-3 p-3.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-[#111111] truncate">
                                {p.nombre}
                                {p.marca ? (
                                  <span className="font-normal text-[#52525B]"> · {p.marca}</span>
                                ) : null}
                              </span>
                              {!p.activo && (
                                <span className="px-2 py-0.5 rounded-md bg-[#F4F4F5] border border-[#E4E4E7] text-[10px] font-bold text-[#52525B]">
                                  Archivado
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#71717A] tabular-nums mt-0.5">
                              Presentación:{' '}
                              <span className="font-mono font-semibold">
                                {p.presentacionCantidad}
                                {p.unidad}
                              </span>{' '}
                              · Compra: {formatearPrecioCop(p.precioCompra)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-3 py-1 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] font-mono text-xs font-semibold tabular-nums">
                              {formatearPrecioCop(unitario)} / {p.unidad}
                            </span>
                            {historial.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setHistorialAbiertoId(historialAbierto ? null : p.id)}
                                aria-expanded={historialAbierto}
                                aria-label={`Historial de precio de compra de ${p.nombre}`}
                                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#52525B] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <History size={13} />
                                <span className="tabular-nums">Historial ({historial.length})</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={ocupadoProd}
                              onClick={() => iniciarEdicionProducto(p)}
                              aria-label={`Editar ${p.nombre}`}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 size={13} />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              disabled={ocupadoProd}
                              onClick={() => handleToggleActivoProducto(p)}
                              aria-label={p.activo ? `Desactivar ${p.nombre}` : `Reactivar ${p.nombre}`}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#52525B] inline-flex items-center gap-1 cursor-pointer"
                            >
                              {p.activo ? <Archive size={13} /> : <RotateCcw size={13} />}
                              <span>{p.activo ? 'Archivar' : 'Activar'}</span>
                            </button>
                          </div>
                        </div>

                        {historialAbierto && (
                          <div className="border-t border-[#E4E4E7] px-3.5 py-3 space-y-2">
                            <p className="m-0 font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                              Historial de precio de compra
                            </p>
                            <ul className="m-0 p-0 list-none space-y-1.5">
                              {historial.map((mov) => {
                                const variacion = variacionPrecioCompra(mov);
                                return (
                                  <li
                                    key={mov.id}
                                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs"
                                  >
                                    <span className="text-[#52525B] tabular-nums">
                                      {formatDate(mov.createdAt)}
                                    </span>
                                    <span className="font-semibold text-[#111111] tabular-nums">
                                      {formatearPrecioCop(mov.precioCompraAnterior)} →{' '}
                                      {formatearPrecioCop(mov.precioCompraNuevo)}
                                      {variacion && (
                                        <span className="font-normal text-[#71717A]">
                                          {' '}
                                          ({variacion})
                                        </span>
                                      )}
                                    </span>
                                    <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                                      {formatearPresentacionInsumo(
                                        mov.presentacionCantidad,
                                        mov.unidad
                                      )}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                            <p className="m-0 text-[11px] text-[#71717A]">
                              Cada cambio de costo queda registrado; no se edita ni se borra.
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {pestana === 'comisiones' && (
          <div className="space-y-5">
            <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                  <Users size={17} className="text-[#111111]" />
                </div>
                <div>
                  <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                    Equipo de especialistas
                  </h2>
                  {resumenEquipo && (
                    <p className="m-0 text-xs text-[#52525B] tabular-nums">
                      {describirCupoEspecialistas(resumenEquipo.cupo)}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2.5 items-end">
                <label className="block min-w-0">
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Nombre
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    value={nuevaEstilistaNombre}
                    onChange={(e) => setNuevaEstilistaNombre(e.target.value)}
                    placeholder="Nombre del especialista"
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm text-[#111111] placeholder-[#71717A]"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    WhatsApp
                  </span>
                  <input
                    type="tel"
                    maxLength={32}
                    value={nuevaEstilistaTelefono}
                    onChange={(e) => setNuevaEstilistaTelefono(e.target.value)}
                    placeholder="300 123 4567"
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white font-mono text-sm tabular-nums text-[#111111] placeholder-[#71717A]"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Cuenta de acceso
                  </span>
                  <select
                    value={nuevaEstilistaMemberId}
                    onChange={(e) => setNuevaEstilistaMemberId(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm text-[#111111]"
                  >
                    <option value="">Sin cuenta vinculada (solo nómina)</option>
                    <option value={CUENTA_INVITAR_POR_CORREO}>Invitar por correo al guardar…</option>
                    {cuentasDeAcceso.map((m) => {
                      const ocupada = miembrosOcupadosSet.has(m.userId);
                      return (
                        <option key={m.userId} value={m.userId} disabled={ocupada}>
                          {m.displayLabel}
                          {ocupada ? ' · ya vinculada' : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={guardandoEstilista}
                  onClick={handleAgregarEstilista}
                  className="min-h-[46px] px-4 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer border-none transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <Plus size={14} />
                  <span>{guardandoEstilista ? 'Agregando…' : 'Agregar especialista'}</span>
                </button>
              </div>

              {estilistas.length > 0 ? (
                <div className="space-y-2">
                  {estilistas.map((e) => {
                    const enEdicionEst = editEstId === e.id;
                    const ocupadoEst = procesandoEstId === e.id;
                    const miembroVinculado = cuentasDeAcceso.find((m) => m.userId === e.memberId);
                    const invitacionAbierta = invitacionPorEspecialista.get(e.id);

                    if (enEdicionEst) {
                      return (
                        <div
                          key={e.id}
                          className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#111111] space-y-2.5"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                            <input
                              type="text"
                              maxLength={80}
                              value={editEstNombre}
                              onChange={(ev) => setEditEstNombre(ev.target.value)}
                              placeholder="Nombre del especialista"
                              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-bold text-[#111111]"
                            />
                            <input
                              type="tel"
                              maxLength={32}
                              value={editEstTelefono}
                              onChange={(ev) => setEditEstTelefono(ev.target.value)}
                              placeholder="WhatsApp (ej. 300 123 4567)"
                              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] font-mono text-xs tabular-nums text-[#111111]"
                            />
                            <select
                              value={editEstMemberId}
                              onChange={(ev) => setEditEstMemberId(ev.target.value)}
                              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs text-[#111111]"
                            >
                              <option value="">Sin cuenta vinculada</option>
                              {cuentasDeAcceso.map((m) => {
                                const ocupadaPorOtro = estilistas.some(
                                  (otro) =>
                                    otro.id !== e.id &&
                                    otro.activo &&
                                    otro.memberId === m.userId
                                );
                                return (
                                  <option
                                    key={m.userId}
                                    value={m.userId}
                                    disabled={ocupadaPorOtro}
                                  >
                                    {m.displayLabel}
                                    {ocupadaPorOtro ? ' · ya vinculada' : ''}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={ocupadoEst}
                              onClick={handleGuardarEdicionEstilista}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer border-none"
                            >
                              <Check size={13} />
                              <span>Guardar cambios</span>
                            </button>
                            <button
                              type="button"
                              disabled={ocupadoEst}
                              onClick={() => {
                                setEditEstId(null);
                                setEditEstNombre('');
                                setEditEstTelefono('');
                                setEditEstMemberId('');
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-bold text-[#52525B] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={e.id}
                        className={`p-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2 ${
                          !e.activo ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold text-[#111111] truncate">
                              {e.nombre}
                            </span>
                            {!e.activo && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7]">
                                Inactivo
                              </span>
                            )}
                            {miembroVinculado && (
                              <span className="px-2 py-0.5 rounded-md bg-white border border-[#E4E4E7] text-[10px] font-semibold text-[#111111]">
                                Cuenta vinculada: {miembroVinculado.displayLabel}
                              </span>
                            )}
                            {!miembroVinculado && invitacionAbierta && (
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold tabular-nums ${
                                  invitacionAbierta.vencida
                                    ? 'bg-[#FEF2F2] border-[#DC2626]/30 text-[#DC2626]'
                                    : 'bg-[#FFFBEB] border-[#B45309]/30 text-[#B45309]'
                                }`}
                              >
                                {invitacionAbierta.vencida
                                  ? 'Invitación vencida'
                                  : `Invitación pendiente · vence ${formatDate(invitacionAbierta.expiresAt)}`}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#71717A] mt-0.5 font-mono tabular-nums">
                            {e.telefono ? `WA: ${e.telefono}` : 'Sin WhatsApp registrado'}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!miembroVinculado && (
                            <button
                              type="button"
                              disabled={ocupadoEst}
                              onClick={() =>
                                setSolicitudInvitacion({
                                  especialista: {
                                    id: e.id,
                                    nombre: e.nombre,
                                    telefono: e.telefono ?? null,
                                    activo: e.activo,
                                  },
                                })
                              }
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <KeyRound size={13} />
                              <span>{invitacionAbierta ? 'Nuevo enlace' : 'Dar acceso'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={ocupadoEst}
                            onClick={() => iniciarEdicionEstilista(e)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 size={13} />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            disabled={ocupadoEst}
                            onClick={() => handleToggleActivoEstilista(e)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#52525B] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {e.activo ? <Archive size={13} /> : <RotateCcw size={13} />}
                            <span>{e.activo ? 'Desactivar' : 'Activar'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="m-0 text-xs text-[#71717A]">
                  Agrega tus especialistas para liquidar comisiones automáticamente en Reportes y nómina.
                </p>
              )}
            </section>

            <PanelAccesoEquipo
              resumen={resumenEquipo}
              cargando={cargandoEquipo}
              error={errorEquipo}
              especialistas={especialistasInvitables}
              esTitular={rolOrg === 'owner'}
              onInvitar={setSolicitudInvitacion}
              onActualizar={recargarEquipo}
            />

            <section className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                  <Percent size={17} className="text-[#111111]" />
                </div>
                <div>
                  <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                    Reglas de comisión
                  </h2>
                </div>
              </div>
              <p className="m-0 text-xs text-[#52525B] leading-relaxed">
                Prioridad automática: regla por especialista + servicio → por especialista → por servicio → regla general del estudio.
              </p>
              <p className="m-0 text-xs text-[#52525B] leading-relaxed">
                <strong className="text-[#111111]">Nueva versión</strong> reemplaza la regla desde hoy: los cobros anteriores conservan la comisión con la que se calcularon.{' '}
                <strong className="text-[#111111]">Desactivar</strong> la cierra sin borrar su historial.
              </p>

              <div>
                <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                  Especialista aplicable
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setComEstilistaId('')}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      comEstilistaId === ''
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                    }`}
                  >
                    Todo el equipo (regla general)
                  </button>
                  {estilistas.map((e) => {
                    const active = comEstilistaId === e.id;
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => setComEstilistaId(e.id)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                        }`}
                      >
                        {e.nombre}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SelectorBuscable
                etiqueta="Servicio aplicable"
                opciones={opcionesServicios}
                valor={comServicioId}
                onChange={setComServicioId}
                placeholder="Buscar servicio…"
                opcionGeneral={{ id: '', etiqueta: 'Todos los servicios', detalle: 'Regla general' }}
                categorias={opcionesCategoriasServicios}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div>
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Modalidad
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { v: 'porcentaje', label: 'Porcentaje (%)' },
                        { v: 'fijo', label: 'Fijo ($ COP)' },
                      ] as const
                    ).map(({ v, label }) => {
                      const active = comTipo === v;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setComTipo(v)}
                          className={`min-h-[46px] px-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:text-[#111111]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Valor ({comTipo === 'porcentaje' ? '%' : '$ COP'})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={comValor}
                    onChange={(e) => setComValor(e.target.value)}
                    placeholder="Ej. 40"
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] focus:bg-white text-sm font-bold text-[#111111] tabular-nums"
                  />
                </div>

                <div>
                  <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                    Base de liquidación
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { v: 'precio', label: 'Sobre cobrado' },
                        {
                          v: 'precio_menos_producto',
                          label: hairClinical.packActivo ? 'Menos química' : 'Menos insumos',
                        },
                      ] as const
                    ).map(({ v, label }) => {
                      const active = comBase === v;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setComBase(v)}
                          className={`min-h-[46px] px-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:text-[#111111]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Btn
                  size="md"
                  variant="primary"
                  disabled={guardandoCom}
                  onClick={handleAgregarComision}
                >
                  {editComReglaId
                    ? 'Publicar nueva versión de comisión'
                    : 'Guardar regla de comisión'}
                </Btn>
                {editComReglaId && (
                  <button
                    type="button"
                    disabled={guardandoCom}
                    onClick={() => setEditComReglaId(null)}
                    className="min-h-[42px] px-3.5 py-2 rounded-lg bg-white border border-[#E4E4E7] text-xs font-bold text-[#52525B] cursor-pointer"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              {reglasComisionEfectivas.length > 0 && (
                <div className="space-y-2 pt-2">
                  {reglasComisionEfectivas.map((c) => {
                    const nomEst =
                      estilistas.find((e) => e.id === c.estilistaId)?.nombre ??
                      'Todo el equipo';
                    const nomSrv =
                      servicios.find((s) => s.id === c.servicioId)?.nombre ?? 'Todos los servicios';
                    const vigenteDesde =
                      'vigenteDesde' in c && typeof c.vigenteDesde === 'string' && c.vigenteDesde
                        ? formatDate(c.vigenteDesde)
                        : null;
                    return (
                      <div
                        key={c.id ?? 'regla-general'}
                        className="flex justify-between items-center gap-3 p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs"
                      >
                        <div className="min-w-0">
                          <strong className="text-[#111111]">{nomEst}</strong>{' '}
                          <span className="text-[#52525B]">· {nomSrv} →</span>{' '}
                          <span className="font-bold text-[#111111] tabular-nums">
                            {c.tipo === 'porcentaje' ? `${c.valor}%` : formatearPrecioCop(c.valor)}
                          </span>{' '}
                          <span className="text-[#71717A]">
                            (
                            {c.base === 'precio_menos_producto'
                              ? hairClinical.packActivo
                                ? 'Menos química'
                                : 'Menos insumos'
                              : 'Sobre cobrado'}
                            )
                          </span>
                          <span className="block mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                            {c.id
                              ? vigenteDesde
                                ? `Versión vigente desde ${vigenteDesde}`
                                : 'Versión vigente'
                              : 'Regla sugerida por Veli · aún sin guardar'}
                          </span>
                        </div>
                        {c.id && c.id !== 'regla-saludable-defecto' && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => iniciarEdicionReglaComision(c)}
                              aria-label="Publicar una nueva versión de esta regla"
                              className="min-h-[38px] px-2.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 size={13} />
                              <span>Nueva versión</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEliminarComision(c.id!)}
                              aria-label="Desactivar regla (se conserva su historial)"
                              className="min-h-[38px] px-2.5 rounded-lg bg-white hover:bg-[#FFFBEB] border border-[#E4E4E7] text-xs font-bold text-[#B45309] inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Archive size={13} />
                              <span>Desactivar</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 text-[#111111] space-y-4">
              <div className="flex justify-between items-center gap-3">
                <div>
                  <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                    Simulador de rentabilidad
                  </h2>
                  <p className="m-0 mt-0.5 text-xs text-[#52525B]">
                    {servicioActual?.nombre ?? 'Selecciona un servicio'}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                  <Calculator size={18} className="text-[#111111]" />
                </div>
              </div>

              <SelectorBuscable
                etiqueta="Servicio a simular"
                opciones={opcionesServicios}
                valor={servicioId}
                onChange={setServicioId}
                placeholder="Buscar servicio…"
                categorias={opcionesCategoriasServicios}
              />

              <div>
                <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                  Especialista
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSimEstilistaId('')}
                    className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      simEstilistaId === ''
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                    }`}
                  >
                    Regla general del estudio
                  </button>
                  {estilistas.map((e) => {
                    const active = simEstilistaId === e.id;
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => setSimEstilistaId(e.id)}
                        className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                        }`}
                      >
                        {e.nombre}
                      </button>
                    );
                  })}
                </div>
              </div>

              {mostrarControlesCapilares && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Largo
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CATALOGO_VARIABLES.largo.map((o) => {
                        const active = simLargo === o.valor;
                        return (
                          <button
                            key={o.valor}
                            type="button"
                            onClick={() => setSimLargo(o.valor)}
                            className={`min-h-[42px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              active
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                            }`}
                          >
                            {o.etiqueta}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Densidad
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {CATALOGO_VARIABLES.densidad.map((o) => {
                        const active = simDensidad === o.valor;
                        return (
                          <button
                            key={o.valor}
                            type="button"
                            onClick={() => setSimDensidad(o.valor)}
                            className={`min-h-[42px] px-2 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              active
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                            }`}
                          >
                            {o.etiqueta}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Estado de la fibra
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CATALOGO_VARIABLES.estado.map((o) => {
                        const active = simEstado === o.valor;
                        return (
                          <button
                            key={o.valor}
                            type="button"
                            onClick={() => setSimEstado(o.valor)}
                            className={`min-h-[42px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              active
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                            }`}
                          >
                            {o.etiqueta}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] mb-1.5">
                      Porcentaje de canas
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CATALOGO_VARIABLES.canas.map((o) => {
                        const active = simCanas === o.valor;
                        return (
                          <button
                            key={o.valor}
                            type="button"
                            onClick={() => setSimCanas(o.valor)}
                            className={`min-h-[42px] px-2.5 py-1.5 rounded-xl text-xs font-bold tabular-nums border transition-all cursor-pointer ${
                              active
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5] hover:text-[#111111]'
                            }`}
                          >
                            {o.etiqueta}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                  <div className="font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                    Precio al público
                  </div>
                  <div className="font-display text-xl md:text-2xl font-bold text-[#111111] tabular-nums tracking-tight mt-1">
                    {formatearPrecioCop(simulacion.resPrecio.precioCalculado)}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                  <div className="font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                    {mostrarControlesCapilares ? 'Química estimada' : 'Insumos estimados'}
                  </div>
                  <div className="font-display text-xl md:text-2xl font-bold text-[#111111] tabular-nums tracking-tight mt-1">
                    {formatearPrecioCop(simulacion.resCosto.costoTotal)}
                  </div>
                  {mostrarControlesCapilares && simulacion.resCosto.gramosTinte > 0 && (
                    <div className="font-mono text-[11px] font-semibold text-[#52525B] tabular-nums mt-1">
                      {simulacion.resCosto.gramosTinte}g
                      {simulacion.usaOx
                        ? ` · ${simulacion.resCosto.mlOxidanteRedondeado}ml`
                        : ` · +${formatearPrecioCop(simulacion.resCosto.insumosFijos)} insumos`}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                  <div className="font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                    Comisión especialista
                  </div>
                  <div className="font-display text-xl md:text-2xl font-bold text-[#111111] tabular-nums tracking-tight mt-1">
                    {formatearPrecioCop(simulacion.resComision.comision)}
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded-xl border ${
                    simulacion.resComision.alertaMargenBajo
                      ? 'bg-[#FFFBEB] border-[#B45309]/40'
                      : 'bg-[#FAFAFA] border-[#E4E4E7]'
                  }`}
                >
                  <div className="font-sans text-[10px] font-bold uppercase tracking-[0.08em] text-[#52525B]">
                    Utilidad neta del estudio
                  </div>
                  <div className="font-display text-xl md:text-2xl font-bold text-[#111111] tabular-nums tracking-tight mt-1">
                    {formatearPrecioCop(simulacion.resComision.margenSalon)}
                  </div>
                  <div
                    className={`font-mono text-xs font-semibold tabular-nums mt-0.5 ${
                      simulacion.resComision.alertaMargenBajo
                        ? 'text-[#B45309]'
                        : 'text-[#15803D]'
                    }`}
                  >
                    Margen: {simulacion.resComision.margenPorcentaje}%
                  </div>
                </div>
              </div>

              {simulacion.resComision.alertaMargenBajo && (
                <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#B45309]/40 text-[#111111] text-xs leading-relaxed space-y-1">
                  <div className="flex items-center gap-2 font-bold text-[#B45309]">
                    <AlertTriangle size={15} /> Margen neto inferior al 20%
                  </div>
                  {Number.isFinite(simulacion.resComision.precioSugeridoProteccion) && (
                    <div>
                      • Precio sugerido para proteger un margen mínimo del 20%:{' '}
                      <strong className="tabular-nums text-[#111111]">
                        {formatearPrecioCop(simulacion.resComision.precioSugeridoProteccion)}
                      </strong>
                      .
                    </div>
                  )}
                  <div>
                    • Si liquidas la comisión descontando primero los insumos, al estudio le quedarían{' '}
                    <strong className="tabular-nums text-[#111111]">
                      {formatearPrecioCop(simulacion.resComision.margenConComisionNeta)}
                    </strong>
                    .
                  </div>
                </div>
              )}

              {mostrarControlesCapilares && simulacion.avisos.length > 0 && (
                <div className="text-xs text-[#52525B] leading-relaxed">
                  {simulacion.avisos.map((a) => a.mensaje).join(' · ')}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <ModalInvitacionEquipo
        solicitud={solicitudInvitacion}
        onCerrar={() => setSolicitudInvitacion(null)}
        permiteAdministradores={resumenEquipo?.permiteAdministradores ?? false}
        gestionaAdministradores={rolOrg === 'owner'}
        cupoLleno={resumenEquipo?.cupo.lleno ?? false}
        onInvitado={() => void recargarEquipo()}
      />

      {puedeImportarCatalogo && organizacionId && (
        <>
          <ImportadorServiciosCsv
            abierto={importadorCsv === 'servicios'}
            onCerrar={() => setImportadorCsv(null)}
            organizationId={organizacionId}
            contexto={contextoEspecialidadesOrg}
            serviciosExistentes={serviciosExistentesImportacion}
            onImportado={(resultado) => void recargarTrasImportar('servicios', resultado)}
          />
          <ImportadorInsumosCsv
            abierto={importadorCsv === 'insumos'}
            onCerrar={() => setImportadorCsv(null)}
            organizationId={organizacionId}
            contexto={contextoEspecialidadesOrg}
            insumosExistentes={insumosExistentesImportacion}
            onImportado={(resultado) => void recargarTrasImportar('insumos', resultado)}
          />
        </>
      )}
    </div>
  );
}
