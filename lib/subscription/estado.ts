import { obtenerMembresiaActiva } from '@/lib/organizations';
import { createClient } from '@/lib/supabase/client';
import { resolverPlanId, type PlanId } from './plans';

// ── Estado efectivo de la suscripción (lado cliente) ───────────────────────
// Envuelve la RPC public.suscripcion_efectiva(): el estado REAL considerando
// fechas (past_due/expired), no la columna status cruda. La DB es la fuente
// de verdad — esto solo es para pintar UI (banners, gates de features); el
// enforcement duro vive en los triggers de la migración.

export type EstadoSuscripcion = 'trialing' | 'active' | 'past_due' | 'expired' | 'canceled';

export interface SuscripcionEfectiva {
  estado: EstadoSuscripcion;
  plan: PlanId | null;
  /** ISO timestamp del vencimiento (trial o periodo pagado). */
  vence: string | null;
  diasRestantes: number | null;
}

export async function getSuscripcionEfectiva(): Promise<SuscripcionEfectiva | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('suscripcion_efectiva');
  if (error) {
    // Sin red o migración no aplicada: no bloquear la UI por el banner.
    console.warn('[suscripcion] no se pudo consultar el estado:', error.message);
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;

  const base: SuscripcionEfectiva = {
    estado: row.estado as EstadoSuscripcion,
    plan: resolverPlanId(row.plan),
    vence: (row.vence as string | null) ?? null,
    diasRestantes: (row.dias_restantes as number | null) ?? null,
  };

  // Defensa en profundidad multi-tenant (A7): si la RPC devolvió `expired` sin fechas
  // para un `manager` o `specialist`, respaldar con `organizations.plan` de su estudio activo.
  if (base.estado === 'expired' && base.vence === null) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const mem = await obtenerMembresiaActiva(supabase, user.id);
        if (mem && mem.role !== 'owner') {
          const { data: orgRow } = await supabase
            .from('organizations')
            .select('plan')
            .eq('id', mem.organizationId)
            .maybeSingle();
          const orgPlan = (orgRow as { plan?: string | null } | null)?.plan;
          if (orgPlan === 'trialing') {
            return {
              estado: 'trialing',
              plan: null,
              vence: null,
              diasRestantes: null,
            };
          }
          const planResuelto = resolverPlanId(orgPlan);
          if (planResuelto) {
            return {
              estado: 'active',
              plan: planResuelto,
              vence: null,
              diasRestantes: null,
            };
          }
        }
      }
    } catch {
      // Conservar resultado primario de la RPC
    }
  }

  return base;
}

// La regla vive en `features.ts` (pura, apta para rutas de servidor).
export { featuresEfectivas } from './features';
