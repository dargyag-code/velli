// ── Planes y feature flags de Veli ─────────────────────────────────────────
// Fuente de verdad de precios y límites en código. Las constantes de días
// (trial 14, periodo 30, gracia 3) se espejan en
// supabase/migration-suscripciones.sql — mantener sincronizados ambos lados.

import { flagsActivos } from '@/lib/flags';

export type PlanId = 'basico' | 'pro' | 'pro_ia';

export interface PlanFeatures {
  /** null = ilimitados */
  maxClientas: number | null;
  reportes: boolean;
  /** Exportación a Excel (Pro+). El respaldo JSON de Configuración nunca se bloquea. */
  exportacionExcel: boolean;
  marcaPersonalizada: boolean;
  calculadoraColor: boolean;
  iaFacial: boolean;
  /** Cotizador ágil y plantillas de precio inmutables (todos los planes). */
  cotizador: boolean;
  /** Rentabilidad: costos de insumos, comisiones y margen por servicio (Pro+). */
  rentabilidad: boolean;
  /** Propiedad conservada en `false` por compatibilidad tras retiro del módulo de cámara IA. */
  diagnosticoIA: boolean;
  /** Tope conservado en `0` por compatibilidad de esquema. */
  topeAnalisisIAMensual: number;
  /** Comprobante público (/c/[token]) sin sello de marca Veli (Estudio Pro+). */
  cotizacionSinMarca: boolean;
}

export interface PlanDef {
  id: PlanId;
  nombre: string;
  precioCop: number; // por periodo de 30 días, sin decimales
  tagline: string;
  beneficios: string[];
  destacado?: boolean;
  features: PlanFeatures;
}

export const TRIAL_DIAS = 14;
export const PERIODO_DIAS = 30;
export const GRACIA_DIAS = 3;
export const LIMITE_CLIENTAS_BASICO = 50;

export const PLANES: Record<PlanId, PlanDef> = {
  basico: {
    id: 'basico',
    nombre: 'Básico',
    precioCop: 25_000,
    tagline: 'Para iniciar la operación digital de tu estudio',
    beneficios: [
      'Hasta 50 clientes registrados',
      'Cotizador ágil con enlace por WhatsApp',
      'Agenda e historial de visitas por cliente',
      'Ficha de sensibilidades y notas del servicio',
      'Respaldo completo de tus datos',
    ],
    features: {
      maxClientas: LIMITE_CLIENTAS_BASICO,
      reportes: false,
      exportacionExcel: false,
      marcaPersonalizada: false,
      calculadoraColor: false,
      iaFacial: false,
      cotizador: true,
      rentabilidad: false,
      diagnosticoIA: false,
      topeAnalisisIAMensual: 0,
      cotizacionSinMarca: false,
    },
  },
  pro: {
    id: 'pro',
    nombre: 'Studio BI',
    precioCop: 89_000,
    tagline: 'Control de precios, costos de insumos y rentabilidad real por servicio',
    beneficios: [
      'Cotizador ilimitado adaptado a tu giro',
      'Cierre financiero en 1 toque («Por Cobrar»)',
      'Comprobantes digitales por WhatsApp (/c/[token])',
      'Dashboard BI de Utilidad Neta y Liquidación de Especialistas',
      'Clientes ilimitados, vitrina pública /s/[slug] y agenda online',
    ],
    features: {
      maxClientas: null,
      reportes: true,
      exportacionExcel: true,
      marcaPersonalizada: true,
      calculadoraColor: true,
      iaFacial: false,
      cotizador: true,
      rentabilidad: true,
      diagnosticoIA: false,
      topeAnalisisIAMensual: 0,
      cotizacionSinMarca: false,
    },
  },
  pro_ia: {
    id: 'pro_ia',
    nombre: 'Estudio Pro+',
    precioCop: 149_000,
    tagline: 'Operación multi-especialista, marca blanca total y atención prioritaria',
    destacado: true,
    beneficios: [
      'Todo lo incluido en Plan Studio BI',
      'Comprobante público (/c/[token]) 100% marca blanca sin sello Veli',
      'Múltiples especialistas con reglas avanzadas de comisión',
      'Reactivación inteligente de clientes (30, 45 y 60 días) por WhatsApp',
      'Acompañamiento de calibración inicial y soporte prioritario',
    ],
    features: {
      maxClientas: null,
      reportes: true,
      exportacionExcel: true,
      marcaPersonalizada: true,
      calculadoraColor: true,
      iaFacial: false,
      cotizador: true,
      rentabilidad: true,
      diagnosticoIA: false,
      topeAnalisisIAMensual: 0,
      cotizacionSinMarca: true,
    },
  },
};

export const PLAN_IDS = Object.keys(PLANES) as PlanId[];

/** Planes activos comercialmente en Veli (sin plan básico legado). */
export const PLAN_IDS_COMERCIALES: readonly PlanId[] = ['pro', 'pro_ia'];

export function esPlanId(v: unknown): v is PlanId {
  return typeof v === 'string' && v in PLANES;
}

export function iaFacialHabilitada(): boolean {
  return flagsActivos().ia_facial;
}

export function formatearCop(monto: number): string {
  return `$${monto.toLocaleString('es-CO')}`;
}
