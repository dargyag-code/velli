# AGENTS.md — Reglas Obligatorias de Ingeniería · Veli

Este documento define las reglas innegociables de arquitectura, calidad, diseño base, seguridad y flujo de trabajo para cualquier agente o desarrollador que intervenga en **Veli**. Ningún cambio puede contradecir estas directrices.

---

## Mapa rápido del repositorio actual

- **`proxy.ts`**: Punto de intercepción de sesión en **Next.js 16** (`@supabase/ssr`). Refresca cookies de sesión, protege rutas privadas redirigiendo a `/auth/login` y declara explícitamente las rutas públicas (`/auth/*`, `/legal/*`, `/icon*`, `/c`, `/c/*`, `/s`, `/s/*`, `/unirse` y `/unirse/*`), respetando `/auth/reset-password` en recuperación.
- **`app/layout.tsx` y `app/globals.css`**: Configuración global de la **Base Neutra Veli** en Tailwind CSS v4 (`@import "tailwindcss"` + `@theme`), carga de fuentes variables (`Plus_Jakarta_Sans`, `JetBrains_Mono`) sin arreglo `weight` para compatibilidad con Turbopack en Next.js 16, metadatos centralizados con `APP_URL` y lienzo limpio `#FAFAFA` / `#FFFFFF`.
- **`lib/`**:
  - `lib/supabase/` (`server.ts`, `client.ts`, `admin.ts`): Clientes Supabase SSR, navegador y `service_role` (exclusivo de servidor: `admin.ts` declara `import 'server-only'`).
  - `lib/api/` (`auth.ts`, `rateLimit.ts`, `entorno.ts`): Guardarraíles `requireUser()` / `requireOrgAccess()`, limitadores deslizantes con `@upstash/ratelimit` + `@upstash/redis` y detección del entorno de Vercel (`VERCEL_ENV`).
  - Motores de dominio puros y datos: `lib/cotizador/` (variables, precio, costo químico, comisión, WhatsApp, DB), `lib/color/`, `lib/kb/`, `lib/agenda/`, `lib/flags/`, `lib/organizations/`, `lib/vitrina/`, `lib/storage/`, `lib/payments/` (Bold), `lib/subscription/` y `lib/sitio.ts` (fuente única de `APP_URL` y `SOPORTE_EMAIL`).
  - Especialidades y operación: `lib/especialidades.ts` (especialidades canónicas y `tieneEspecialidad()`), `lib/hibridos/` (salones con varias especialidades), `lib/equipo/` (invitaciones, cupos por plan y equipo con acceso), `lib/medicion/` (insumos medidos y tiempo real de la atención), `lib/reportes/` (periodos y ventas de tienda) y `lib/datos/` (cultura y madurez de datos).
  - Catálogos e importación: `lib/csv/` (motor CSV compartido), `lib/clientas/` (importador de clientes y reactivación), `lib/catalogo/` (importador de servicios e insumos y tipos de insumo) y `lib/catalogos/` (catálogo maestro y referencias de mercado de Colombia).
- **`supabase/`**: Esquema y migraciones SQL idempotentes con RLS, funciones RPC acotadas y tablas de eventos append-only. Estado de cada migración en `supabase/README.md`.
- **`tests/`**: Suite automatizada en **Vitest** (`vitest.config.mts`, `tests/**/*.test.ts`, **>= 729 tests en verde**).

---

## 1. Stack y calidad obligatoria

- **Stack oficial**:
  - **Next.js 16** (App Router, `proxy.ts`, Turbopack) + **React 19** + **TypeScript 5** (`strict: true`, alias `@/*`).
  - **Tailwind CSS v4** (`@tailwindcss/postcss`, tokens semánticos en `@theme` dentro de `app/globals.css`).
  - **Supabase SSR / Postgres con RLS** (`@supabase/ssr`, `@supabase/supabase-js`).
  - **Upstash Ratelimit + Redis** (`@upstash/ratelimit`, `@upstash/redis` vía `lib/api/rateLimit.ts`).
- **Puerta de calidad (Definition of Done)**:
  - **Ninguna tarea se da por terminada** si `npx tsc --noEmit` (`npm run typecheck`) falla, si algún test existente se rompe al ejecutar `npm test` (`vitest run`) o si falla el build de producción con `npx next build --webpack`. En Windows el build local va con `--webpack`: Turbopack falla por un bloqueo de puertos de WinNAT.
  - **Base mínima obligatoria**: **729 tests pasando** (piso histórico >= 390). Toda nueva regla de negocio, cálculo financiero/inventario o validación de seguridad debe sumar pruebas automatizadas en `tests/`, nunca reducir la cobertura ni rebajar ese piso.
  - Prohibido introducir `any` injustificados, `@ts-ignore` o desactivar validaciones estrictas de TypeScript para forzar compilaciones.

---

## 2. Sistema de diseño · Base Neutra Veli (100% blanca y neutra)

La interfaz interna de **Veli** opera sobre una arquitectura **100% blanca, neutra y semántica**, lista para evolucionar desde Figma sin rehacer componentes ni arrastrar colores heredados:

- **Tokens semánticos obligatorios** (definidos en `app/globals.css` bajo `:root` y `@theme`):
  - `--color-canvas: #FAFAFA` (lienzo general)
  - `--color-surface: #FFFFFF` (paneles, tarjetas, sidebar, top bar y drawers)
  - `--color-surface-subtle: #F4F4F5` (fondos secundarios, estados hover e inactivos)
  - `--color-border: #E4E4E7` (bordes estructurales nítidos de `1px`)
  - `--color-ink: #111111` (texto primario y cifras)
  - `--color-ink-muted: #52525B` (texto secundario y etiquetas)
  - `--color-ink-subtle: #71717A` (metadatos y placeholders)
  - `--color-primary: #111111` (hover `#27272A`, texto `#FFFFFF`; en vistas públicas `/s/[slug]` y `/c/[token]` parametrizable vía `brand_settings.primary_color` con `#111111` como fallback seguro)
  - **Semánticos exclusivos para datos/estado real (jamás decoración)**:
    - Óptimo / Confirmado (`--color-ok`): `#15803D`
    - Alerta / Pendiente (`--color-alert`): `#B45309`
    - Error / Crítico (`--color-error`): `#DC2626`
- **Tipografías obligatorias** (`app/layout.tsx` y `app/globals.css`):
  - **`Plus Jakarta Sans`** (`--font-sans` / `font-sans`): UI operativa, navegación, títulos (`h1`–`h6`), formularios y cifras con **`tabular-nums`** (`font-variant-numeric: tabular-nums`).
  - **`JetBrains Mono`** (`--font-mono` / `font-mono` / `.v-mono`): **únicamente** para gramos (`g`), mililitros (`ml`), horarios y códigos técnicos (siempre con `tabular-nums`).
- **Geometría, radios y elevación**:
  - Radios consistentes: **`12px` (`rounded-xl`)** en paneles y tarjetas; **`8px` (`rounded-lg`)** en botones, inputs y badges.
  - Cero sombras pesadas (`shadow-xl` / `shadow-2xl`): jerarquía resuelta mediante bordes `1px solid #E4E4E7`.
- **Prohibiciones visuales y de copy**:
  - **PROHIBIDO** usar colores heredados de sistemas retirados (`#3B0D1E`, `#FAF7F5`, `Fraunces`, `Comfortaa`) o violetas/gradientes de estética IA (`#7C3AED`).
  - **Copy neutro en género** en la interfaz (*Cliente*, *Especialista*, *Estudio*).

---

## 3. Seguridad y arquitectura de datos

- **Multi-tenant con `organization_id` y RLS real**:
  - **Toda nueva tabla** debe incluir **`organization_id`** (`uuid NOT NULL` indexado) y **políticas reales de Row Level Security (`ENABLE ROW LEVEL SECURITY` + `CREATE POLICY`) en Supabase/Postgres** cubriendo lectura y escritura.
  - **Nunca confiar en filtros del frontend** como barrera de seguridad o aislamiento entre organizaciones/salones.
  - `createAdminClient()` (`service_role`, `lib/supabase/admin.ts`) jamás puede importarse en componentes cliente (`'use client'`) ni retornar registros completos sin seleccionar explícitamente las columnas permitidas. `admin.ts` declara `import 'server-only'`: importarlo desde código de cliente rompe el build.
  - Proteger Route Handlers autenticados con `requireUser()` / `requireOrgAccess()` (`lib/api/auth.ts`) y rutas expuestas o costosas con `checkRateLimit()` (`lib/api/rateLimit.ts`). Toda ruta **pública de escritura** usa `checkRateLimit(limiter, clave, { failClosedEnProduccion: true })`: en producción, si Upstash no está configurado o no responde, responde `503` en lugar de dejar pasar tráfico sin límite.
  - **Pagos**: el webhook rechaza cualquier evento si `BOLD_SANDBOX=true` en producción, y `procesar_evento_pago` solo aprueba cuando el monto del evento coincide con `payments.amount`.
  - **Funciones SQL nuevas**: en Supabase los privilegios por defecto dan EXECUTE directo a `anon` y `authenticated`, así que `REVOKE ... FROM PUBLIC` no basta. Revocar `anon` explícitamente, y también `authenticated` si la app no la llama con sesión. La única RPC pública con `anon` es `cotizacion_publica` (ver `supabase/migration-pre-d2-hardening-seguridad.sql`).
- **Enfoque operativo y política de IA**:
  - El antiguo módulo de análisis fotográfico capilar con IA (`CameraCapture`, `/api/analyze-hair`, `/api/validate-hair-photo`, `lib/ia/`) fue retirado por decisión de producto para enfocar **Veli** 100% en operación multi-vertical y rentabilidad financiera.
  - Si en el futuro se incorpora alguna capacidad asistida por IA, el proveedor exclusivo permitido es **Anthropic** sin adaptadores de respaldo ni fallback a terceros.
- **Inmutabilidad financiera y de inventario (Ledger / Append-Only)**:
  - **Todo movimiento de dinero** (cobros, pagos, anticipos, cierres de caja, liquidaciones, ajustes) **y todo movimiento de inventario** (compras/entradas, consumos por servicio o fórmula, mermas, ajustes de stock) **debe ser inmutable**.
  - Se modela mediante registro de eventos/movimientos append-only con trazabilidad (fecha, autor, motivo, referencia); **NUNCA sobrescribir ni mutar saldos, costos históricos, versiones de precios ni cobros manualmente**. Cualquier corrección se registra como un nuevo evento compensatorio.
- **Privacidad estricta en rutas públicas**:
  - Las rutas, páginas, metadatos y endpoints/RPCs públicos (como `/c/[token]` y `/s/[slug]`) **JAMÁS deben exponer costos internos, precios de compra de insumos, fórmulas químicas privadas, márgenes de ganancia ni reglas o montos de comisiones**, ni fotografías o datos clínicos sensibles.
  - Proyectar exclusivamente los campos públicos indispensables en servidor o vía funciones RPC dedicadas, manteniendo cabeceras `Cache-Control: no-store` y `noindex, nofollow` en rutas por token (`/c/[token]`).

---

## 4. Modo de trabajo

- **Plan previo y control de migraciones**:
  - Antes de editar código en **tareas grandes**, presentar un **plan corto de archivos a crear/modificar** indicando el objetivo de cada cambio.
  - **Esperar confirmación explícita** antes de escribir o ejecutar migraciones SQL destructivas (`DROP`, `TRUNCATE`, eliminación/renombrado de columnas o cambios incompatibles con datos existentes). Toda migración en `supabase/` debe escribirse de forma idempotente.
- **Producción, migraciones y publicación**:
  - **Producción se verifica solo leyendo**: ningún agente escribe ni ejecuta cambios sobre la base de datos, el despliegue ni la configuración de producción.
  - **Las migraciones SQL se dejan como borrador**: cada cambio de esquema va en un archivo nuevo en `supabase/`, aditivo e idempotente, y lo aplica Vanessa a mano.
  - **Cero `git push` sin aprobación expresa de Vanessa**: antes de publicar se presenta el resumen de commits y pruebas.
- **Cambios acotados y atómicos**:
  - Mantener los cambios estrictamente **acotados y atómicos**: resolver una responsabilidad a la vez sin mezclar refactors no solicitados, sin alterar módulos congelados (`lib/flags/registro.ts`), configuración de pasarela (`lib/payments/bold.ts`) ni dominios fijos fuera de `lib/sitio.ts`.
  - Verificar siempre `npx tsc --noEmit`, `npm test` y `npx next build --webpack` antes de dar cualquier tarea por completada.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
