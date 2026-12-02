# AGENTS.md — Reglas Obligatorias de Ingeniería · Veli

Este documento define las reglas innegociables de arquitectura, calidad, diseño base, seguridad y flujo de trabajo para cualquier agente o desarrollador que intervenga en **Veli**. Ningún cambio puede contradecir estas directrices.

---

## Mapa rápido del repositorio actual

- **`proxy.ts`**: Punto de intercepción de sesión en **Next.js 16** (`@supabase/ssr`). Refresca cookies de sesión, protege rutas privadas redirigiendo a `/auth/login` y declara explícitamente las rutas públicas (`/auth/*`, `/legal/*`, `/icon*`, `/c`, `/c/*`, `/s`, `/s/*`, `/unirse` y `/unirse/*`), respetando `/auth/reset-password` en recuperación.
- **`app/layout.tsx` y `app/globals.css`**: Configuración global del sistema **Veli · Estudio Pop** en Tailwind CSS v4 (`@import "tailwindcss"` + `@theme`), carga de fuentes variables (`Fredoka`, `Bricolage_Grotesque`, `Plus_Jakarta_Sans`, `JetBrains_Mono`) sin arreglo `weight` para compatibilidad con Turbopack en Next.js 16, metadatos centralizados con `APP_URL`, lienzo Papel Piedra `#F7F6F2` y utilidades táctiles `tactil` / `tactil-ficha`.
- **Shell autenticado** (`components/v2/VelvetTopHeader.tsx`, `components/v2/VeliWordmark.tsx`, `components/v2/DrawerMas.tsx`, `components/v2/InsigniaPlanEstudio.tsx`): sidebar de escritorio, cabecera, barra inferior móvil y Drawer «Más». Las pestañas, grupos y ranuras por rol salen de `lib/organizations/navegacion.ts`.
- **Finanzas** (`app/reportes/page.tsx` + `components/finanzas/`): 4 pestañas (*Resumen*, *Servicios y tienda*, *Equipo y nómina*, *Insumos y rentabilidad*) sobre los mismos cálculos de cobros, comisiones y liquidación; `lib/reportes/finanzas.ts` reparte los cobros del periodo en tramos en hora Bogotá (la suma de los tramos es siempre el total) y arma el top de ventas.
- **`lib/`**:
  - `lib/supabase/` (`server.ts`, `client.ts`, `admin.ts`): Clientes Supabase SSR, navegador y `service_role` (exclusivo de servidor: `admin.ts` declara `import 'server-only'`).
  - `lib/api/` (`auth.ts`, `rateLimit.ts`, `entorno.ts`): Guardarraíles `requireUser()` / `requireOrgAccess()`, limitadores deslizantes con `@upstash/ratelimit` + `@upstash/redis` y detección del entorno de Vercel (`VERCEL_ENV`).
  - Motores de dominio puros y datos: `lib/cotizador/` (variables, precio, costo químico, comisión, WhatsApp, DB), `lib/color/`, `lib/kb/`, `lib/agenda/`, `lib/flags/`, `lib/organizations/`, `lib/vitrina/`, `lib/storage/`, `lib/payments/` (Bold), `lib/subscription/` y `lib/sitio.ts` (fuente única de `APP_URL` y `SOPORTE_EMAIL`).
  - Especialidades y operación: `lib/especialidades.ts` (especialidades canónicas y `tieneEspecialidad()`), `lib/hibridos/` (salones con varias especialidades), `lib/equipo/` (invitaciones, cupos por plan y equipo con acceso), `lib/medicion/` (insumos medidos y tiempo real de la atención), `lib/reportes/` (periodos, ventas de tienda y Finanzas) y `lib/datos/` (cultura y madurez de datos).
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

## 2. Sistema de diseño · Veli · Estudio Pop (Pop-Bento táctil)

La interfaz interna de **Veli** usa el sistema oficial **«Veli · Estudio Pop»**: lienzo cálido, superficies blancas tipo Bento, un color firma Cobalto y swatches funcionales que siempre significan algo. La fuente de verdad visual es la colección de variables de Figma *Veli · Estudio Pop · Oficial*, replicada en `app/globals.css` (`:root` para CSS y estilos en línea, `@theme` para las utilidades de Tailwind).

- **Tokens semánticos obligatorios**:
  - **Color firma**: Cobalto Estudio `#2457FF` (`--color-primary`) para CTA, pestaña activa y tarjeta hero. Labio táctil inferior de `3px` y hover: `#1438B8` (`--color-primary-lip`, `--color-primary-hover`). Sobre Cobalto el texto es **siempre blanco `#FFFFFF`** (`--color-primary-fg`), nunca negro.
  - **Lienzo**: Papel Piedra `#F7F6F2` (`--color-canvas`).
  - **Superficies**: `#FFFFFF` (`--color-surface`) con borde `1.5px #E5E2DC` (`--color-border`); fondo neutro secundario `#F0EFEA` (`--color-surface-subtle`) para hover, inactivos y carriles.
  - **Tinta**: Obsidiana `#151828` (`--color-ink`) para texto principal y montos COP; secundario `#5C6075` (`--color-ink-muted`, también `--color-ink-subtle`).
  - **Ítem activo suave**: Cielo Cobalto `#EBF0FF` (`--color-cielo`) con texto e ícono `#1B44D6` (`--color-cielo-ink`).
  - **Swatches funcionales (cero gradientes, nunca decoración)**:
    - Lima `#D2FA64` (`--color-lima`), siempre con texto `#151828`.
    - Rosa Esmalte `#FF6699` (`--color-rosa`), suave `#FFF0F5` (`--color-rosa-suave`).
    - Menta Viva `#12A16B` (`--color-menta`, `--color-ok`), suave `#E4F9F0`: cobrado, confirmado, en vivo.
    - Mantequilla `#FFE57F` (`--color-mantequilla`, `--color-alert`), suave `#FFF9DB`: pendiente, prueba, por liquidar; el texto va en tinta.
    - Carmesí `#D92D4B` (`--color-carmesi`, `--color-error`), suave `#FDECEE`: **solo** errores y cancelaciones.
- **Tipografías obligatorias** (`next/font/google` en `app/layout.tsx`, fuentes variables sin arreglo `weight`):
  - **`Fredoka`** (700 · `--font-brand` / `font-brand`): exclusiva del wordmark `Veli` y de micro-stickers.
  - **`Bricolage Grotesque`** (700–800 · `--font-display` / `font-display`): títulos de pantalla y cifras KPI en COP con **`tabular-nums`**.
  - **`Plus Jakarta Sans`** (400–700 · `--font-sans` / `font-sans`): interfaz, navegación, tablas, etiquetas y botones.
  - **`JetBrains Mono`** (`--font-mono` / `.v-mono`): complementaria, **solo** para gramos (`g`), mililitros (`ml`), horarios y códigos técnicos.
  - Los estilos por defecto de `h1`–`h6` viven en `@layer base`: las utilidades (`font-display`, `font-extrabold`, `tracking-*`) siempre mandan sobre ellos.
- **Reglas táctiles, geometría y elevación**:
  - Botones primarios: Cobalto en píldora con borde inferior sólido de `3px` `#1438B8`. La utilidad `tactil` aplica `border-b-[3px] active:translate-y-[1px] active:border-b-[2px]`.
  - Fichas clicables: labio inferior sutil de `3px` `#DDD9D0` con `tactil-ficha`.
  - Radios: módulos Bento de `20px–22px` (`rounded-bento`), ítems activos y cajas de ícono de `14px` (`rounded-control`), insignias y botones en píldora (`rounded-full`).
  - Cero gradientes de IA, cero tarjetas KPI negras, cero morado y cero sombras pesadas (`shadow-xl` / `shadow-2xl`).
  - Los radios heredados (`rounded-lg` / `rounded-xl` = `12px`) siguen en `:root` para las pantallas que aún no se migran.
- **Shell**: sidebar de escritorio de `240px` (grupos *Operación* y *Gestión*, `Configuración` al pie), cabecera con `Mi vitrina ↗` y CTA `Abrir atención`, barra inferior móvil de 5 ranuras para `owner`/`manager` (`Atención`, `Agenda`, `Clientes`, `Finanzas`, `Más`) o 4 para `specialist` (`Cuenta` en lugar de `Finanzas` y `Más`) y Drawer «Más» en bottom sheet con grilla Bento `2×2`.
- **Vistas públicas**: `/s/[slug]` y `/c/[token]` adoptan la marca del estudio vía `brand_settings.primary_color`, con `#111111` como fallback seguro.
- **Prohibiciones visuales y de copy**:
  - **PROHIBIDO** usar colores heredados de sistemas retirados (`#3B0D1E`, `#FAF7F5`, `Fraunces`, `Comfortaa`), violetas o gradientes de estética IA (`#7C3AED`) y texto negro sobre Cobalto.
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
