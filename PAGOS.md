# PAGOS.md — Suscripciones y pagos en Veli

Sistema de suscripciones **prepago** con [Bold](https://bold.co) (Colombia):
PSE, Nequi y tarjetas, vía checkout hospedado (nunca capturamos datos de pago) y **0% comisión por cita agendada**.

## Modelo comercial multi-vertical

- **Trial de 14 días sin tarjeta** al registrarse, con experiencia completa del Plan Corporativo.
- **Prepago por periodo:** cada pago aprobado suma **30 días** desde
  `max(ahora, vencimiento actual)`. Sin cobro automático ni renovación
  recurrente — el estudio paga cuando decide continuar.
- **Gracia de 3 días** tras vencer (`past_due`): todo sigue operando,
  con banner de aviso.
- **Vencida la gracia (`expired`): bloqueo suave.** El estudio puede consultar y respaldar sus
  datos en JSON, pero no crear nuevos registros operativos. Enforced a nivel de DB
  (triggers), no solo de UI. Los datos nunca se borran.
- **Planes multi-vertical** (fuente de verdad: `lib/subscription/plans.ts`):

  | Plan comercial | Código DB (`PlanId`) | Precio COP / 30d | Capacidad y alcance |
  |---|---|---:|---|
  | **Plan Estudio** | `basico` (alias `estudio`) | $99.000 | 1–2 especialistas · Agenda online 24/7 (0% comisión), Vitrina `/s/[slug]`, Cotizador en silla, CRM y respaldo JSON |
  | **Plan Salón** *(Más elegido)* | `pro` (alias `salon`, `studio_bi`) | $179.000 | Hasta 6 especialistas · Todo Estudio + BI de utilidad neta, costos de insumos / Sin Báscula, liquidación de comisiones y roles |
  | **Plan Corporativo** | `pro_ia` (alias `corporativo`, `salon_pro`, `estudio_pro`) | $299.000 | Especialistas ilimitados · Todo Salón + marca blanca 100% sin sello Veli en `/s/[slug]` y `/c/[token]`, reactivación CRM y soporte prioritario |

  > **Compatibilidad sin migración destructiva:** los códigos canónicos `basico`, `pro` y `pro_ia` se mantienen en `subscriptions.plan`, `payments.plan` y `organizations.plan`, mientras `resolverPlanId()` traduce de forma transparente tanto los códigos comerciales nuevos (`estudio`, `salon`, `corporativo`) como los códigos históricos (`studio_bi`, `salon_pro`, `estudio_pro`).
  >
  > Las constantes `14 / 30 / 3` días se espejan en `supabase/migration-suscripciones.sql`.

## Arquitectura

```
lib/payments/types.ts       Interfaz PaymentProvider (agnóstica)
lib/payments/bold.ts        Implementación Bold (link de pagos + webhook HMAC)
lib/payments/index.ts       Registro de proveedores (env PAYMENT_PROVIDER)
lib/subscription/plans.ts   Planes multi-vertical, alias retrocompatibles y feature flags
lib/subscription/estado.ts  RPC suscripcion_efectiva() desde el navegador
lib/supabase/admin.ts       Cliente service_role (solo servidor)

app/api/pagos/checkout      POST: resuelve plan/alias, crea payment pending + link Bold → { url }
app/api/pagos/webhook       POST público: verifica firma → RPC procesar_evento_pago
app/api/pagos/estado        GET: estado del pago propio + reconciliación activa

app/planes                  Tarjetas de los 3 planes + estado actual + botón pagar
app/planes/confirmacion     Retorno del checkout (polling + reconciliación)
components/subscription/SubscriptionBanner.tsx  Banner global de aviso

supabase/migration-suscripciones.sql  Tablas, RLS, triggers, RPCs, backfill
```

**Flujo de pago:**

1. El estudio elige un plan → `POST /api/pagos/checkout` resuelve el código con `resolverPlanId()`, inserta el
   `payment` (`pending`, monto leído exclusivamente desde `plans.ts` — el cliente nunca envía monto)
   y crea el link de Bold → redirección al checkout hospedado.
2. Bold notifica al **webhook** (`SALE_APPROVED` / `SALE_REJECTED` /
   `VOID_APPROVED`) → se verifica la firma HMAC y se llama la RPC
   `procesar_evento_pago` (idempotente: reintentos = no-op).
3. Al volver, `/planes/confirmacion` hace polling de `/api/pagos/estado`,
   que **reconcilia directamente contra Bold** si el webhook aún no llegó
   (misma RPC idempotente: si ambos caminos corren, el segundo no hace nada).
4. Un pago aprobado pone `subscriptions.status = active` y extiende
   `current_period_end` +30 días.

**Seguridad:** tablas de pagos con RLS de solo lectura del propio tenant;
toda escritura pasa por `service_role` en el backend. El webhook valida HMAC
timing-safe antes de tocar la DB. Los triggers de la DB lanzan códigos
estables (`SUSCRIPCION_VENCIDA`, `LIMITE_CLIENTAS_BASICO`) que
`lib/errors.ts` traduce a mensajes claros.

## Setup

1. **Aplicar la migración** `supabase/migration-suscripciones.sql` en el SQL
   Editor de Supabase (es idempotente). Después regenerar `schema.sql` según
   `supabase/README.md`.
2. **Llaves de Bold:** crear cuenta en [bold.co](https://bold.co) →
   Integraciones → API. Hay par de llaves de **prueba** y de **producción**
   (identidad + secreta). La misma URL base sirve para ambas: el ambiente lo
   determina la llave.
3. **`.env.local`** (y en Vercel para deploy):

   ```bash
   BOLD_API_KEY=...                 # llave de identidad
   BOLD_SECRET_KEY=...              # llave secreta (firma webhooks)
   BOLD_SANDBOX=true                # true con llaves de prueba
   PAYMENT_PROVIDER=bold            # opcional (default bold)
   SUPABASE_SERVICE_ROLE_KEY=...    # Project Settings → API → service_role
   ```

4. **Webhook en Bold:** en el panel de Bold configurar la URL
   `https://<dominio>/api/pagos/webhook`. Para probar en local usar un túnel
   (p. ej. `ngrok http 3000`). Sin webhook el sistema igual funciona vía la
   reconciliación de `/planes/confirmacion`, pero el webhook es el camino
   principal.

## Probar en sandbox

1. `BOLD_SANDBOX=true` con llaves de prueba.
2. Ir a `/planes`, elegir un plan → checkout de prueba de Bold
   (tarjetas de prueba en [developers.bold.co](https://developers.bold.co)).
3. Verificar: fila en `payments` pasa a `approved`, `subscriptions` queda
   `active` con `current_period_end` +30 días, y `/planes` muestra "Suscripción activa".
4. Simular vencimiento en SQL Editor:
   ```sql
   UPDATE subscriptions SET current_period_end = now() - interval '5 days'
   WHERE user_id = '<uid>';
   ```
   → crear un cliente nuevo debe fallar con `SUSCRIPCION_VENCIDA` y el banner
   debe mostrar "Tu plan venció".

## Pendiente (fases futuras)

- Suscripción y facturación consolidadas a nivel `organization_id` (Ola C2).
- Notificaciones de renovación (`subscription_notifications`): la tabla y el
  dedupe ya existen; falta el cron que las genere y la campana que las lea.
- Email/WhatsApp de recordatorio (mismo esquema, otro `canal`).
- Facturación electrónica si se requiere (Bold emite comprobante de pago).
