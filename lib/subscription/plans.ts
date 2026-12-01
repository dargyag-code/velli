// ── Planes y feature flags de Veli ─────────────────────────────────────────
// Fuente de verdad de precios, límites y beneficios multi-vertical en código.
// Los identificadores canónicos de base de datos ('basico' | 'pro' | 'pro_ia')
// se conservan intactos para compatibilidad total con CHECK constraints y RPCs
// existentes sin migraciones SQL:
//   - 'basico'  → Plan Estudio ($99.000 COP / 30 días · 1–2 especialistas)
//   - 'pro'     → Plan Salón ($179.000 COP / 30 días · hasta 6 especialistas · Más elegido)
//   - 'pro_ia'  → Plan Corporativo ($299.000 COP / 30 días · especialistas ilimitados + marca blanca)

import { flagsActivos } from '@/lib/flags';
import type { SuscripcionEfectiva } from './estado';

export type PlanId = 'basico' | 'pro' | 'pro_ia';

export type PlanCodigoComercial = 'estudio' | 'salon' | 'corporativo';

export type PlanAliasCompatible =
  | PlanId
  | PlanCodigoComercial
  | 'studio_bi'
  | 'salon_pro'
  | 'salon_pro_ia'
  | 'estudio_pro';

export interface PlanFeatures {
  /** null = clientes ilimitados */
  maxClientas: number | null;
  /** null = especialistas ilimitados */
  maxEspecialistas: number | null;
  reportes: boolean;
  /** Respaldo completo en JSON desde Configuración (disponible en todos los planes). */
  respaldoJson: boolean;
  marcaPersonalizada: boolean;
  calculadoraColor: boolean;
  iaFacial: boolean;
  /** Cotizador ágil y plantillas de precio inmutables (todos los planes). */
  cotizador: boolean;
  /** Rentabilidad: costos de insumos, comisiones y margen por servicio (Plan Salón+). */
  rentabilidad: boolean;
  /** Propiedad conservada en `false` por compatibilidad tras retiro del módulo de cámara IA. */
  diagnosticoIA: boolean;
  /** Tope conservado en `0` por compatibilidad de esquema. */
  topeAnalisisIAMensual: number;
  /** Vitrina (/s/[slug]) y comprobante público (/c/[token]) 100% marca blanca sin sello Veli (Corporativo). */
  cotizacionSinMarca: boolean;
  /** Rol `manager` (Administración) para el equipo: desde el plan Salón (#05). */
  rolAdministrador: boolean;
}

export interface PlanDef {
  id: PlanId;
  codigoComercial: PlanCodigoComercial;
  nombre: string;
  etiquetaCapacidad: string;
  precioCop: number; // por periodo de 30 días, sin decimales
  tagline: string;
  beneficios: string[];
  destacado?: boolean;
  features: PlanFeatures;
}

export const TRIAL_DIAS = 14;
export const PERIODO_DIAS = 30;
export const GRACIA_DIAS = 3;
/** Constante conservada por compatibilidad con mensajes de triggers históricos. */
export const LIMITE_CLIENTAS_BASICO = 50;

export const PLANES: Record<PlanId, PlanDef> = {
  basico: {
    id: 'basico',
    codigoComercial: 'estudio',
    nombre: 'Estudio',
    etiquetaCapacidad: '1–2 especialistas',
    precioCop: 99_000,
    tagline: 'Agenda en línea, página pública y cotizaciones claras sin comisión por cita',
    beneficios: [
      '1 a 2 especialistas activos y clientes ilimitados',
      'Agenda en línea 24/7 con 0 % de comisión por cita',
      'Página pública de servicios, reservas y productos',
      'Cotizaciones rápidas y comprobantes digitales por WhatsApp',
      'Fichas de clientes, sensibilidades y copia de seguridad descargable',
    ],
    features: {
      maxClientas: null,
      maxEspecialistas: 2,
      reportes: false,
      respaldoJson: true,
      marcaPersonalizada: true,
      calculadoraColor: true,
      iaFacial: false,
      cotizador: true,
      rentabilidad: false,
      diagnosticoIA: false,
      topeAnalisisIAMensual: 0,
      cotizacionSinMarca: false,
      rolAdministrador: false,
    },
  },
  pro: {
    id: 'pro',
    codigoComercial: 'salon',
    nombre: 'Salón',
    etiquetaCapacidad: 'Hasta 6 especialistas',
    precioCop: 179_000,
    tagline: 'Control de insumos, ganancia neta por servicio y liquidación de comisiones al día',
    destacado: true,
    beneficios: [
      'Todo lo incluido en el plan Estudio, hasta 6 especialistas',
      'Reportes de ingresos, margen real y ticket promedio',
      'Cálculo de costo de insumos por servicio o por mezcla aplicada',
      'Liquidación automática de comisiones por especialista',
      'Permisos diferenciados para administración y especialistas',
    ],
    features: {
      maxClientas: null,
      maxEspecialistas: 6,
      reportes: true,
      respaldoJson: true,
      marcaPersonalizada: true,
      calculadoraColor: true,
      iaFacial: false,
      cotizador: true,
      rentabilidad: true,
      diagnosticoIA: false,
      topeAnalisisIAMensual: 0,
      cotizacionSinMarca: false,
      rolAdministrador: true,
    },
  },
  pro_ia: {
    id: 'pro_ia',
    codigoComercial: 'corporativo',
    nombre: 'Corporativo',
    etiquetaCapacidad: 'Especialistas ilimitados',
    precioCop: 299_000,
    tagline: 'Operación sin límite de especialistas, marca propia completa y soporte prioritario',
    beneficios: [
      'Todo lo incluido en el plan Salón con especialistas ilimitados',
      'Marca propia sin sello de Veli en tu página pública y comprobantes',
      'Reglas avanzadas de comisión por servicio, especialista y rol',
      'Recordatorios de reactivación de clientes (30, 45 y 60 días) por WhatsApp',
      'Acompañamiento inicial de configuración y atención prioritaria',
    ],
    features: {
      maxClientas: null,
      maxEspecialistas: null,
      reportes: true,
      respaldoJson: true,
      marcaPersonalizada: true,
      calculadoraColor: true,
      iaFacial: false,
      cotizador: true,
      rentabilidad: true,
      diagnosticoIA: false,
      topeAnalisisIAMensual: 0,
      cotizacionSinMarca: true,
      rolAdministrador: true,
    },
  },
};

export const PLAN_IDS = Object.keys(PLANES) as PlanId[];

/** Los 3 planes comerciales activos multi-vertical: Estudio ($99k), Salón ($179k) y Corporativo ($299k). */
export const PLAN_IDS_COMERCIALES: readonly PlanId[] = ['basico', 'pro', 'pro_ia'];

/**
 * Mapa bidireccional de códigos comerciales actuales y códigos históricos hacia
 * el `PlanId` canónico persistido en Postgres (`payments`, `subscriptions`, `organizations`).
 */
export const MAPA_CODIGOS_PLAN: Readonly<Record<string, PlanId>> = {
  // Códigos canónicos DB
  basico: 'basico',
  pro: 'pro',
  pro_ia: 'pro_ia',
  // Códigos comerciales actuales
  estudio: 'basico',
  salon: 'pro',
  corporativo: 'pro_ia',
  // Alias históricos (suscripciones activas previas a Ola C1)
  studio_bi: 'pro',
  salon_pro: 'pro_ia',
  salon_pro_ia: 'pro_ia',
  estudio_pro: 'pro_ia',
};

export function esPlanId(v: unknown): v is PlanId {
  return typeof v === 'string' && v in PLANES;
}

/**
 * Normaliza cualquier código de plan (canónico DB, comercial o alias legado)
 * al `PlanId` válido en base de datos, o `null` si no existe.
 */
export interface InsigniaPlan {
  readonly texto: string;
  /** `plan`: pagado y al día · `prueba`: prueba gratuita · `alerta`: vence pronto o venció. */
  readonly tono: 'plan' | 'prueba' | 'alerta';
}

/** Días de prueba desde los que la insignia pasa a tono de alerta (igual que el aviso superior). */
export const DIAS_AVISO_FIN_PRUEBA = 5;

/**
 * Insignia del plan en la barra lateral (#09): la prueba gratuita se ve como
 * "Prueba · 5 d" y no como un plan contratado. Sin suscripción conocida no
 * devuelve nada, para no pintar un plan que luego cambia.
 */
export function insigniaPlanSidebar(
  sub: Pick<SuscripcionEfectiva, 'estado' | 'plan' | 'diasRestantes'> | null | undefined
): InsigniaPlan | null {
  if (!sub) return null;
  if (sub.estado === 'trialing') {
    const dias = sub.diasRestantes;
    const conDias = typeof dias === 'number' && Number.isFinite(dias) && dias >= 0;
    return {
      texto: conDias ? `Prueba · ${dias} d` : 'Prueba',
      tono: conDias && dias <= DIAS_AVISO_FIN_PRUEBA ? 'alerta' : 'prueba',
    };
  }
  if (sub.estado === 'expired') return { texto: 'Vencido', tono: 'alerta' };
  const planId = resolverPlanId(sub.plan);
  if (!planId) return null;
  return { texto: PLANES[planId].nombre, tono: sub.estado === 'past_due' ? 'alerta' : 'plan' };
}

export function resolverPlanId(v: unknown): PlanId | null {
  if (typeof v !== 'string') return null;
  const limpio = v.trim().toLowerCase();
  if (!limpio) return null;
  return MAPA_CODIGOS_PLAN[limpio] ?? null;
}

export function obtenerPlanPorCodigo(v: unknown): PlanDef | null {
  const id = resolverPlanId(v);
  return id ? PLANES[id] : null;
}

export function tieneMarcaBlancaPlan(v: unknown): boolean {
  const def = obtenerPlanPorCodigo(v);
  return Boolean(def?.features.cotizacionSinMarca);
}

export function iaFacialHabilitada(): boolean {
  return flagsActivos().ia_facial;
}

export function formatearCop(monto: number): string {
  return `$${monto.toLocaleString('es-CO')}`;
}
