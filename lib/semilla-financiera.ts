// lib/semilla-financiera.ts
import { normalizarVerticalSalon, type VerticalSalon } from './flags/verticales';
import {
  FACTORES_CONSUMO_DEFECTO,
  calcularCostoProducto,
  type ConsumoPlantillaInput,
  type ProductoSalonCostoInput,
  type ResultadoCostoProducto,
} from './cotizador/costo';
import {
  calcularPrecioCotizacion,
  type AjustesPlantilla,
  type ResultadoPrecioCotizacion,
  type VariablesActivasServicio,
} from './cotizador/precio';
import type { VariablesCotizacion } from './cotizador/variables';
import { tieneEspecialidad, type ContextoEspecialidades } from './especialidades';

export type UnidadFisica = 'tubo_60g' | 'cazo_30g' | 'onza_30ml' | 'aplicacion_35g';

export interface ProductoQuimicoSemilla {
  codigo: string;
  nombre: string;
  categoria: 'decolorante' | 'tinte' | 'peroxido' | 'tratamiento' | 'alisado' | 'insumos';
  presentacionCantidad: number; // g o ml del envase cerrado
  unidadMedida: 'g' | 'ml' | 'kit';
  costoEnvaseCop: number; // Precio real distribuidora Colombia 2026
  costoUnitarioCop: number; // $/g o $/ml calculado automáticamente
  proporcionPeroxido: number; // Ej: 1.5 para 1:1.5, 1.0 para 1:1, 0 si no usa
  unidadFisica: UnidadFisica;
  gramosPorUnidadFisica: number;
}

export interface ServicioSalonSemilla {
  slug: string;
  nombre: string;
  categoria: 'COLORACIÓN' | 'TRATAMIENTO' | 'ALISADO Y FORMA' | 'SERVICIO';
  tarifaBaseCop: number;
  gramosBase: number; // Para cabello Corto / Base (1.0x); 0 en servicios no químicos
  costoGramoBaseCop: number; // $/g del químico principal; 0 en servicios no químicos
  ratioPeroxido: number; // Multiplicador de ml de peróxido por cada gramo
  costoMlPeroxidoCop: number; // $/ml de revelador ($32/ml estándar capilar)
  insumosFijosCop: number; // Insumos desechables base
  requiereQuimico: boolean;
  requierePruebaMechon: boolean;
  unidadFisica: UnidadFisica;
}

/**
 * 1. CATÁLOGO QUÍMICO SEMILLA (Exclusivo para `hair_studio` en Colombia 2026)
 */
export const CATALOGO_QUIMICO_SEMILLA: ProductoQuimicoSemilla[] = [
  {
    codigo: 'DEC-PRO-450',
    nombre: 'Polvo Decolorante Profesional (Ref. BlondMe / Vario Blond)',
    categoria: 'decolorante',
    presentacionCantidad: 450,
    unidadMedida: 'g',
    costoEnvaseCop: 144000,
    costoUnitarioCop: 320, // $320 / g
    proporcionPeroxido: 1.5,
    unidadFisica: 'cazo_30g',
    gramosPorUnidadFisica: 30,
  },
  {
    codigo: 'TIN-PRO-60',
    nombre: 'Tinte Permanente Profesional (Ref. Igora Royal / Evolution)',
    categoria: 'tinte',
    presentacionCantidad: 60,
    unidadMedida: 'g',
    costoEnvaseCop: 27900,
    costoUnitarioCop: 465, // $465 / g
    proporcionPeroxido: 1.0,
    unidadFisica: 'tubo_60g',
    gramosPorUnidadFisica: 60,
  },
  {
    codigo: 'MAT-PRO-60',
    nombre: 'Tinte Tono sobre Tono / Matizante (Ref. Vibrance / Color Wear)',
    categoria: 'tinte',
    presentacionCantidad: 60,
    unidadMedida: 'g',
    costoEnvaseCop: 26400,
    costoUnitarioCop: 440, // $440 / g
    proporcionPeroxido: 1.5,
    unidadFisica: 'tubo_60g',
    gramosPorUnidadFisica: 60,
  },
  {
    codigo: 'PER-PRO-1000',
    nombre: 'Loción Activadora / Peróxido 10V-20V-30V (Botella 1 Litro)',
    categoria: 'peroxido',
    presentacionCantidad: 1000,
    unidadMedida: 'ml',
    costoEnvaseCop: 32000,
    costoUnitarioCop: 32, // $32 / ml
    proporcionPeroxido: 0,
    unidadFisica: 'onza_30ml',
    gramosPorUnidadFisica: 30,
  },
  {
    codigo: 'ALI-ORG-1000',
    nombre: 'Alisado Orgánico / Aminoácidos sin Formol (1 Litro)',
    categoria: 'alisado',
    presentacionCantidad: 1000,
    unidadMedida: 'ml',
    costoEnvaseCop: 280000,
    costoUnitarioCop: 280, // $280 / ml
    proporcionPeroxido: 0,
    unidadFisica: 'onza_30ml',
    gramosPorUnidadFisica: 30,
  },
  {
    codigo: 'TRT-BACK-500',
    nombre: 'Máscara Capilar / Repolarizador Intensivo Backbar (500g)',
    categoria: 'tratamiento',
    presentacionCantidad: 500,
    unidadMedida: 'g',
    costoEnvaseCop: 90000,
    costoUnitarioCop: 180, // $180 / g
    proporcionPeroxido: 0,
    unidadFisica: 'aplicacion_35g',
    gramosPorUnidadFisica: 35,
  },
];

const CODIGOS_INSUMOS_SEMILLA_CAPILAR: ReadonlySet<string> = new Set(
  CATALOGO_QUIMICO_SEMILLA.map((item) => item.codigo)
);

/**
 * Especialidad a la que pertenece un insumo semilla según su código
 * (`perfil_extendido.codigo`), o `null` si lo creó el estudio. Hoy solo
 * `hair_studio` siembra insumos (`sembrarBaseFinancieraSalon`).
 */
export function especialidadInsumoSemilla(
  perfilExtendido?: Record<string, unknown> | null
): VerticalSalon | null {
  const codigo = perfilExtendido?.['codigo'];
  return typeof codigo === 'string' && CODIGOS_INSUMOS_SEMILLA_CAPILAR.has(codigo)
    ? 'hair_studio'
    : null;
}

/**
 * ¿Es un insumo semilla de una especialidad que el estudio no trabaja? Pasa
 * cuando un estudio cambia de especialidad: los tintes sembrados siguen en su
 * catálogo pero no describen sus costos reales (#12).
 */
export function esInsumoSemillaDeOtraEspecialidad(
  producto: { readonly perfilExtendido?: Record<string, unknown> | null },
  contexto: ContextoEspecialidades | null | undefined
): boolean {
  const especialidad = especialidadInsumoSemilla(producto.perfilExtendido);
  return especialidad !== null && !tieneEspecialidad(contexto, especialidad);
}

/**
 * 2. SERVICIOS BASE SEMILLA CAPILARES (Exclusivos para procedimientos capilares `hair_studio`)
 */
export const SERVICIOS_BASE_SEMILLA: ServicioSalonSemilla[] = [
  {
    slug: 'balayage',
    nombre: 'Balayage / diseño de rubios',
    categoria: 'COLORACIÓN',
    tarifaBaseCop: 210000,
    gramosBase: 60,
    costoGramoBaseCop: 320,
    ratioPeroxido: 1.5,
    costoMlPeroxidoCop: 32,
    insumosFijosCop: 9500,
    requiereQuimico: true,
    requierePruebaMechon: true,
    unidadFisica: 'cazo_30g',
  },
  {
    slug: 'tinte-global',
    nombre: 'Color global / cubrimiento total',
    categoria: 'COLORACIÓN',
    tarifaBaseCop: 120000,
    gramosBase: 60,
    costoGramoBaseCop: 465,
    ratioPeroxido: 1.0,
    costoMlPeroxidoCop: 32,
    insumosFijosCop: 3500,
    requiereQuimico: true,
    requierePruebaMechon: false,
    unidadFisica: 'tubo_60g',
  },
  {
    slug: 'alisado-organico',
    nombre: 'Alisado orgánico y brillo espejo',
    categoria: 'ALISADO Y FORMA',
    tarifaBaseCop: 190000,
    gramosBase: 60,
    costoGramoBaseCop: 280,
    ratioPeroxido: 0,
    costoMlPeroxidoCop: 0,
    insumosFijosCop: 5000,
    requiereQuimico: true,
    requierePruebaMechon: true,
    unidadFisica: 'onza_30ml',
  },
  {
    slug: 'hidratacion',
    nombre: 'Hidratación profunda / nutrición',
    categoria: 'TRATAMIENTO',
    tarifaBaseCop: 85000,
    gramosBase: 35,
    costoGramoBaseCop: 180,
    ratioPeroxido: 0,
    costoMlPeroxidoCop: 0,
    insumosFijosCop: 3500,
    requiereQuimico: false,
    requierePruebaMechon: false,
    unidadFisica: 'aplicacion_35g',
  },
];

/**
 * Fallback neutro sin química (`0 g`, `$0` costo químico) para cualquier
 * servicio no capilar o sin mezcla química sin báscula.
 */
export const SERVICIO_NEUTRO_SIN_QUIMICA: ServicioSalonSemilla = {
  slug: 'servicio-neutro',
  nombre: 'Servicio de estudio',
  categoria: 'SERVICIO',
  tarifaBaseCop: 45000,
  gramosBase: 0,
  costoGramoBaseCop: 0,
  ratioPeroxido: 0,
  costoMlPeroxidoCop: 0,
  insumosFijosCop: 0,
  requiereQuimico: false,
  requierePruebaMechon: false,
  unidadFisica: 'aplicacion_35g',
};

/**
 * 3. MULTIPLICADORES TÁCTILES DE SILLA (solo pack capilar activo)
 */
export const MULTIPLICADORES_DIAGNOSTICO = {
  longitud: {
    corto: { label: 'Corto', multGramos: 1.0, recargoCop: 0 },
    medio: { label: 'Medio', multGramos: 1.5, recargoCop: 20000 },
    largo: { label: 'Largo', multGramos: 2.0, recargoCop: 45000 },
    extra_largo: { label: 'Extra largo', multGramos: 2.5, recargoCop: 70000 },
  },
  densidad: {
    baja: { label: 'Baja', multAdicional: -0.15, recargoCop: 0 },
    media: { label: 'Media', multAdicional: 0.0, recargoCop: 0 },
    alta: { label: 'Alta', multAdicional: 0.25, recargoCop: 20000 },
  },
  porosidad: {
    baja: { label: 'Baja', multAdicional: 0.0 },
    media: { label: 'Media', multAdicional: 0.0 },
    alta: { label: 'Alta', multAdicional: 0.15 },
  },
} as const;

export function formatearEquivalenciaFisica(
  gramos: number,
  unidad: UnidadFisica = 'tubo_60g'
): string {
  if (unidad === 'cazo_30g') {
    const cazos = +(gramos / 30).toFixed(1);
    const tubos = +(gramos / 60).toFixed(1);
    return `≈ ${cazos} ${cazos === 1 ? 'cazo' : 'cazos'} (30g) / ${tubos} ${tubos === 1 ? 'tubo' : 'tubos'}`;
  }
  if (unidad === 'tubo_60g') {
    const tubos = +(gramos / 60).toFixed(1);
    return `≈ ${tubos} ${tubos === 1 ? 'tubo' : 'tubos'} (60g)`;
  }
  if (unidad === 'onza_30ml') {
    const onzas = +(gramos / 30).toFixed(1);
    return `≈ ${onzas} oz (${gramos}ml)`;
  }
  const porciones = +(gramos / 35).toFixed(1);
  return `≈ ${porciones} ${porciones === 1 ? 'aplicación' : 'aplicaciones'}`;
}

function normalizarClaveSemilla(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * 5. RESOLUTOR ÚNICO DE SEMILLA POR SERVICIO
 * Si el servicio no corresponde explícitamente a un proceso capilar de mezcla,
 * retorna `SERVICIO_NEUTRO_SIN_QUIMICA` (`0 g`, `$0` costo químico).
 */
export function obtenerSemillaServicio(
  srv?: {
    nombre?: string;
    categoria?: string;
    slug?: string;
    perfilExtendido?: Record<string, unknown> | null;
  } | null
): ServicioSalonSemilla {
  if (!srv) return SERVICIO_NEUTRO_SIN_QUIMICA;

  const slugExplicito =
    typeof srv.slug === 'string' && srv.slug.trim()
      ? srv.slug.trim().toLowerCase()
      : typeof srv.perfilExtendido?.['slugSemilla'] === 'string'
        ? (srv.perfilExtendido['slugSemilla'] as string).trim().toLowerCase()
        : '';

  if (slugExplicito) {
    const exacta = SERVICIOS_BASE_SEMILLA.find((s) => s.slug === slugExplicito);
    if (exacta) return exacta;
  }

  const trackingMode = srv.perfilExtendido?.['costTrackingMode'];
  if (typeof trackingMode === 'string' && trackingMode !== 'sin_bascula_mezcla') {
    return SERVICIO_NEUTRO_SIN_QUIMICA;
  }

  const n = normalizarClaveSemilla(srv.nombre ?? slugExplicito);
  const cat = normalizarClaveSemilla(srv.categoria ?? '');

  // Excluir de inmediato procedimientos de barbería, uñas, spa, estética, cejas, pestañas, corte o peinado
  if (
    n.includes('manicura') ||
    n.includes('pedicura') ||
    n.includes('una') ||
    n.includes('acrilic') ||
    n.includes('polygel') ||
    n.includes('esmalte') ||
    n.includes('semipermanente') ||
    n.includes('rubber') ||
    n.includes('barba') ||
    n.includes('fade') ||
    n.includes('afeitado') ||
    n.includes('facial') ||
    n.includes('corporal') ||
    n.includes('masaje') ||
    n.includes('depilac') ||
    n.includes('ceja') ||
    n.includes('pestana') ||
    n.includes('lifting') ||
    n.includes('laminado') ||
    n.includes('maquillaje') ||
    n.includes('novia') ||
    cat === 'corte' ||
    cat === 'peinado'
  ) {
    return SERVICIO_NEUTRO_SIN_QUIMICA;
  }

  if (
    n.includes('balayage') ||
    n.includes('mecha') ||
    n.includes('babylight') ||
    n.includes('rubio') ||
    n.includes('decolor') ||
    n.includes('correccion de color') ||
    cat === 'decoloracion'
  ) {
    return SERVICIOS_BASE_SEMILLA[0];
  }

  if (
    n.includes('alisado') ||
    n.includes('keratina') ||
    n.includes('aminoacido') ||
    cat === 'alisado'
  ) {
    return SERVICIOS_BASE_SEMILLA[2];
  }

  if (
    n.includes('hidratacion capilar') ||
    n.includes('hidratacion profunda') ||
    n.includes('nutricion capilar') ||
    n.includes('repolariz') ||
    n === 'hidratacion'
  ) {
    return SERVICIOS_BASE_SEMILLA[3];
  }

  if (
    n.includes('tinte') ||
    n.includes('color global') ||
    n.includes('cubrimiento') ||
    n.includes('retoque de raiz') ||
    n.includes('bano de color') ||
    cat === 'color'
  ) {
    return SERVICIOS_BASE_SEMILLA[1];
  }

  return SERVICIO_NEUTRO_SIN_QUIMICA;
}

/**
 * Determina si un servicio opera con dosificación de mezcla sin báscula (`g` / `ml`).
 * Lee primero `perfilExtendido.costTrackingMode === 'sin_bascula_mezcla'`.
 */
export function esModoSinBasculaServicio(
  srv?: {
    nombre?: string;
    categoria?: string;
    usaFormulaColor?: boolean;
    perfilExtendido?: Record<string, unknown> | null;
  } | null,
  plantilla?: { consumo?: Record<string, unknown> | null } | null,
  vertical?: VerticalSalon | string | null
): boolean {
  if (!srv) return false;

  const mode = srv.perfilExtendido?.['costTrackingMode'];
  if (typeof mode === 'string') {
    return mode === 'sin_bascula_mezcla';
  }

  const verticalEfectiva = normalizarVerticalSalon(vertical);
  if (verticalEfectiva !== 'hair_studio') {
    return false;
  }

  if (plantilla?.consumo && typeof plantilla.consumo['usaFormulaColor'] === 'boolean') {
    return Boolean(plantilla.consumo['usaFormulaColor']);
  }

  if (srv.usaFormulaColor === true) return true;
  const semilla = obtenerSemillaServicio(srv);
  return semilla.gramosBase > 0;
}

export const AJUSTES_VELVET_STUDIO_DEFECTO: AjustesPlantilla = {
  largo: {
    corto: { suma: 0, porcentaje: 0 },
    medio: { suma: 20000, porcentaje: 0 },
    largo: { suma: 45000, porcentaje: 0 },
    extra_largo: { suma: 70000, porcentaje: 0 },
  },
  densidad: {
    baja: { suma: 0, porcentaje: 0 },
    media: { suma: 0, porcentaje: 0 },
    alta: { suma: 20000, porcentaje: 0 },
  },
  estado: {
    sana: { suma: 0, porcentaje: 0 },
    procesada: { suma: 0, porcentaje: 0 },
    sensibilizada: { suma: 0, porcentaje: 0 },
  },
  canas: {
    '0_25': { suma: 0, porcentaje: 0 },
    '25_50': { suma: 0, porcentaje: 0 },
    '50_75': { suma: 0, porcentaje: 0 },
    '75_100': { suma: 0, porcentaje: 0 },
  },
};

/**
 * Normaliza los recargos de plantilla respetando la vertical y los recargos `$0`
 * configurados explícitamente por el negocio:
 * - Fuera de `hair_studio`: jamás inyecta recargos capilares (`+$20k/+$45k/+$70k`).
 * - En `hair_studio`: solo aplica `AJUSTES_VELVET_STUDIO_DEFECTO` cuando `ajustes` es
 *   `null`/`undefined` o proviene del descuento negativo legado (`corto.suma < 0`).
 *   Si el salón guardó recargos explícitos en `$0` (`{}` o valores `0`), se respetan intactos.
 */
export function normalizarAjustesVelvetStudio(
  ajustes?: AjustesPlantilla | null,
  vertical: VerticalSalon | string | null = 'hair_studio'
): AjustesPlantilla {
  const verticalEfectiva = normalizarVerticalSalon(vertical);

  if (verticalEfectiva !== 'hair_studio') {
    if (!ajustes) return {};
    const clon = structuredClone(ajustes);
    if (clon.largo?.corto && (clon.largo.corto.suma ?? 0) < 0) {
      clon.largo.corto.suma = 0;
    }
    return clon;
  }

  if (ajustes === null || ajustes === undefined) {
    return structuredClone(AJUSTES_VELVET_STUDIO_DEFECTO);
  }

  const cortoSuma = ajustes.largo?.corto?.suma ?? 0;
  if (cortoSuma < 0) {
    return structuredClone(AJUSTES_VELVET_STUDIO_DEFECTO);
  }

  return structuredClone(ajustes);
}

/**
 * Motor puro para cotizar un servicio en el Workspace respetando `vertical`,
 * `hairClinicalPackActivo` y `costTrackingMode`.
 */
export function cotizarServicioPorVertical(params: {
  vertical: VerticalSalon | string | null;
  hairPackActivo?: boolean;
  servicio: {
    nombre: string;
    categoria?: string;
    usaFormulaColor?: boolean;
    perfilExtendido?: Record<string, unknown> | null;
  };
  precioBaseCop: number;
  ajustesPlantilla?: AjustesPlantilla | null;
  consumoPlantilla?: ConsumoPlantillaInput | null;
  variablesActivas?: VariablesActivasServicio;
  variablesSeleccionadas?: VariablesCotizacion | null;
  productoPrincipal?: ProductoSalonCostoInput | null;
  productoOxidante?: ProductoSalonCostoInput | null;
  redondeo?: number;
}): {
  usaSinBascula: boolean;
  variablesAplicadas: VariablesCotizacion;
  precio: ResultadoPrecioCotizacion;
  costo: ResultadoCostoProducto;
} {
  const verticalEfectiva = normalizarVerticalSalon(params.vertical);
  const packCapilar =
    typeof params.hairPackActivo === 'boolean'
      ? params.hairPackActivo
      : verticalEfectiva === 'hair_studio';

  const usaSinBascula = esModoSinBasculaServicio(
    params.servicio,
    params.consumoPlantilla
      ? { consumo: params.consumoPlantilla as unknown as Record<string, unknown> }
      : null,
    verticalEfectiva
  );

  const variablesAplicadas: VariablesCotizacion = packCapilar
    ? (params.variablesSeleccionadas ?? {})
    : {};

  const ajustesEfectivos = packCapilar
    ? normalizarAjustesVelvetStudio(params.ajustesPlantilla, verticalEfectiva)
    : normalizarAjustesVelvetStudio(params.ajustesPlantilla ?? {}, verticalEfectiva);

  const precio = calcularPrecioCotizacion(
    {
      precioBase: params.precioBaseCop,
      ajustes: ajustesEfectivos,
      variablesActivas: packCapilar ? params.variablesActivas : [],
      redondeo: params.redondeo ?? 1000,
    },
    variablesAplicadas
  );

  if (!usaSinBascula) {
    const insumosFijos = Math.max(0, Math.round(params.consumoPlantilla?.insumosFijos ?? 0));
    const costo = calcularCostoProducto({
      variables: {},
      consumo: {
        usaFormulaColor: false,
        gramosTinteBase: 0,
        proporcionOxidante: 0,
        insumosFijos,
      },
    });
    return { usaSinBascula: false, variablesAplicadas, precio, costo };
  }

  const semilla = obtenerSemillaServicio(params.servicio);
  const gramosBase =
    params.consumoPlantilla?.gramosTinteBase && params.consumoPlantilla.gramosTinteBase > 0
      ? params.consumoPlantilla.gramosTinteBase
      : semilla.gramosBase;
  const proporcionOx =
    typeof params.consumoPlantilla?.proporcionOxidante === 'number'
      ? params.consumoPlantilla.proporcionOxidante
      : semilla.ratioPeroxido;
  const insumosFijos = Math.max(
    semilla.insumosFijosCop,
    Math.round(params.consumoPlantilla?.insumosFijos ?? 0)
  );

  const costo = calcularCostoProducto({
    variables: variablesAplicadas,
    consumo: {
      usaFormulaColor: true,
      gramosTinteBase: gramosBase,
      proporcionOxidante: proporcionOx,
      insumosFijos,
      factores: params.consumoPlantilla?.factores ?? FACTORES_CONSUMO_DEFECTO,
    },
    productoTinte: params.productoPrincipal ?? {
      nombre: semilla.nombre,
      precioUnitario: semilla.costoGramoBaseCop,
    },
    productoOxidante:
      proporcionOx > 0
        ? (params.productoOxidante ?? {
            nombre: 'Loción Activadora / Peróxido',
            precioUnitario: semilla.costoMlPeroxidoCop,
          })
        : { nombre: 'Sin peróxido', precioUnitario: 0 },
  });

  return { usaSinBascula: true, variablesAplicadas, precio, costo };
}
