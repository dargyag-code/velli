// ── Features efectivas por suscripción (función pura) ──────────────────────
// Vive aparte de `estado.ts` porque ese módulo importa el cliente Supabase del
// navegador ('use client'): las rutas de servidor (invitaciones de equipo y
// topes por plan) necesitan esta misma regla sin arrastrar ese cliente.

import type { SuscripcionEfectiva } from './estado';
import { PLANES, iaFacialHabilitada, resolverPlanId, type PlanFeatures } from './plans';

/** Features cuando no hay plan vigente: las del plan Estudio sin premium. */
function featuresSinPlan(): PlanFeatures {
  return {
    maxClientas: PLANES.basico.features.maxClientas,
    maxEspecialistas: PLANES.basico.features.maxEspecialistas,
    reportes: false,
    respaldoJson: true,
    marcaPersonalizada: false,
    calculadoraColor: false,
    iaFacial: false,
    cotizador: true,
    rentabilidad: false,
    diagnosticoIA: false,
    topeAnalisisIAMensual: 0,
    cotizacionSinMarca: false,
    rolAdministrador: false,
  };
}

/** Features visibles según el estado efectivo. Durante el trial el estudio
 *  prueba la experiencia completa (Plan Corporativo). Vencida (expired) conserva
 *  lectura y respaldo JSON pero pierde features premium de UI. */
export function featuresEfectivas(
  sub: SuscripcionEfectiva | Pick<SuscripcionEfectiva, 'estado' | 'plan'> | null
): PlanFeatures {
  const sinPlan = featuresSinPlan();
  if (!sub) return sinPlan;

  let base: PlanFeatures;
  if (sub.estado === 'trialing') {
    base = PLANES.pro_ia.features;
  } else if (sub.estado === 'expired') {
    return sinPlan;
  } else {
    const planResuelto = resolverPlanId(sub.plan);
    base = planResuelto ? PLANES[planResuelto].features : sinPlan;
  }

  // IA facial exige además el flag global de rollout.
  return { ...base, iaFacial: base.iaFacial && iaFacialHabilitada() };
}
