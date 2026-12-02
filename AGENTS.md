# AGENTS.md — Reglas Obligatorias de Ingeniería · Veli

Este documento define las reglas innegociables de arquitectura, calidad, diseño base, seguridad y flujo de trabajo para cualquier agente o desarrollador que intervenga en **Veli**. Ningún cambio puede contradecir estas directrices.

---

## Mapa rápido del repositorio actual

- **`proxy.ts`**: Punto de intercepción de sesión en **Next.js 16** (`@supabase/ssr`). Refresca cookies de sesión, protege rutas privadas redirigiendo a `/auth/login` y declara explícitamente las rutas públicas (`/auth/*`, `/legal/*`, `/icon*`, `/c`, `/c/*`, `/s`, `/s/*`, `/unirse` y `/unirse/*`), respetando `/auth/reset-password` en recuperación.
- **`app/layout.tsx`, `app/globals.css` y `DESIGN.md`**: Configuración global del sistema de diseño **Veli · Dirección «Aire»** (`DESIGN.md`) en Tailwind CSS v4 (`@import "tailwindcss"` + `@theme` + `@theme inline`), carga de fuentes variables (`Inter` con `axes: ['opsz']` y `JetBrains_Mono`) sin arreglo `weight` para compatibilidad con Turbopack en Next.js 16, metadatos centralizados con `APP_URL`, lienzo blanco `#FFFFFF` y bloques bento `#F7F7F5`.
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

## 2. Sistema de diseño · Veli · Dirección «Aire»

La única fuente de verdad visual de **Veli** es [`DESIGN.md`](./DESIGN.md) (**Dirección «Aire»**), implementada en `app/globals.css` (`@theme`, `@theme inline` y `@layer base`). Combina tres pilares bajo la **regla 90/10** (≥ 90% neutro; el color solo vive en la acción, el estado y el dato): **A · App operativa → Notion** (`#FFFFFF` + bento `#F7F7F5`, bordes de `1px`, cero sombras en contenido), **B · Vitrina pública `/s/[slug]` y reservas → Airbnb** (fotos `1:1` sin marco y color del estudio pasado por `marcaSegura`) y **C · Toques de color → Headspace** (calidez con propósito).

- **Neutros y superficies (el 90%)**:
  - **Lienzo y bloques**: blanco `#FFFFFF` (`--color-lienzo`) para página, tarjetas internas y campos; bento `#F7F7F5` (`--color-bento`, **siempre con borde de `1px`**); neutro `#EFEEEA` (`--color-neutro`) para hover, ítem activo, chip neutro, pista de medidor y foto faltante.
  - **Bordes (`1px`)**: `#E6E5E0` (`--color-borde`) exclusivamente decorativo (tarjetas, bento, filas y divisores); `#86857F` (`--color-borde-control`, ≥ 3:1) obligatorio en todo control tocable (inputs, checkbox, radio, toggle apagado, botón secundario, segmentado y chips tocables); `#C2C1BB` (`--color-eje`) para línea base de gráficos.
  - **Tinta**: `#191919` (`--color-tinta`) para texto principal, montos COP, horas, estados, nombres de cliente, íconos y foco; secundario `#61605B` (`--color-tinta-2`) para metadatos y placeholder (nunca lleva datos críticos; no existe tercer gris de texto).
- **Color firma Veli (Coral Terracota, sin labio táctil)**:
  - **Botón primario con texto blanco**: relleno `#CF4520` (`--color-coral-600`) y hover/presionado `#C2380F` (`--color-coral-700`), siempre con texto `#FFFFFF` de ≥ `14px` y peso ≥ `600` (estándar `16px/600`).
  - **Marcas no textuales**: `#D94E2A` (`--color-coral`) para línea/punto «Ahora», ícono activo, subrayado de pestaña activa, anillo de progreso y collar de mascota. Superficie de acento: `#FFEEEA` (`--color-coral-50`, nunca chip, texto en tinta).
  - **Cinco usos exclusivos**: 1 acción principal por vista, el «Ahora» en agenda/atención, navegación activa, progreso con Veli y marca. Nunca en datos del negocio, estados, toggles/checkbox ni vitrina pública; nunca como texto de lectura ni con texto tinta encima.
- **Estados semánticos y series de datos**:
  - **Chips y estados** (paso oscuro ≥ 7:1 para texto/ícono/borde + tinte suave, siempre con ícono y etiqueta, nunca solo color ni opacidad):
    - **Éxito**: `#005E42` sobre `#E1F9ED` (`--color-exito` / `--color-exito-50`) → *Completada*, *Cobrada*.
    - **Info**: `#174DAA` sobre `#ECF3FF` (`--color-info` / `--color-info-50`) → *Confirmada*, *Enviada*.
    - **Aviso**: `#7D4401` sobre `#FFF1E5` (`--color-aviso` / `--color-aviso-50`) → *Por confirmar*, advertencias operativas.
    - **Error**: `#9C1E34` sobre `#FFEEEE` (`--color-error` / `--color-error-50`) → **solo** errores reales y *No asistió* (`no_show`). Botón destructivo: contorno en reposo; relleno `#9C1E34` con texto blanco únicamente dentro del diálogo de confirmación.
    - **Neutro**: `#EFEEEA` con texto `#191919` o `#61605B` → *Borrador*, *Cancelada* y *Anulada* (cancelar o anular es una decisión, no un error).
    - **En atención** (`in_chair`): píldora en tinta `#191919` con texto blanco y punto coral `#D94E2A` de `8px`.
  - **Paleta categórica y color de equipo** (8 series en orden fijo sobre blanco, siempre con leyenda y «Ver tabla»): `#1D63DC`, `#C26D00`, `#83391E`, `#819808`, `#DF5DB5`, `#B91C3C`, `#369DD1`, `#0F7B58` (`--color-serie-1`..`--color-serie-8`).
- **Tipografías obligatorias** (`next/font/google` en `app/layout.tsx`, fuentes variables sin arreglo `weight`):
  - **`Inter`** (`axes: ['opsz']`, `--font-inter` → `--font-sans`): única familia para títulos (`700`–`800`, tracking `-0.025em` a `-0.03em`), interfaz, navegación, tablas, botones, **cifras COP y horas siempre con `tabular-nums`**.
  - **`JetBrains Mono`** (`--font-jetbrains` → `--font-mono`): exclusiva para códigos (reservas, cupones) y fórmulas químicas (`g`, `ml`, volúmenes, proporciones); las horas van en Inter tabular, nunca en mono.
  - Se retiran `Fredoka`, `Bricolage Grotesque` y `Plus Jakarta Sans`.
- **Geometría, elevación, foco y tacto**:
  - **Radios semánticos**: controles `8px` (`rounded-control`), tarjeta interna `12px` (`rounded-tarjeta`), bloque bento `16px` (`rounded-bento`), foto `1:1` `16px` (`rounded-foto`), hoja inferior `16px` (`rounded-t-hoja`) y cápsulas (`rounded-full`). Prohibido definir `--spacing-*`, redefinir `--radius-full` o usar `--color-*: initial` en Tailwind CSS v4.
  - **Elevación y tacto**: cero sombras en contenido de la app; `shadow-suave` y `shadow-flotante` solo para elementos flotantes. Se retiran cantos 3D y labios táctiles (`tactil`, `tactil-ficha` y radios heredados en `:root` permanecen solo temporalmente hasta completar la migración de pantallas).
  - **Foco y área táctil**: `:focus-visible` con anillo de `2px` sólido en `#191919` (`var(--color-tinta)`) y `2px` de separación; objetivo táctil ≥ `44×44px`.
  - **Prohibiciones estrictas**: cero gradientes de IA, cero tarjetas KPI negras, cero morado (`#7C3AED`), cero sombras pesadas (`shadow-xl` / `shadow-2xl`).
- **Shell**:
  - Escritorio: sidebar de `240px` en bento `#F7F7F5` con borde derecho de `1px` (grupos *Operación* y *Gestión*, `Configuración` al pie; ítem activo en neutro `#EFEEEA`, texto tinta `600` e ícono coral `#D94E2A`), cabecera blanca de `56px` con `Mi vitrina ↗` y CTA `Abrir atención` (una sola acción coral por vista).
  - Móvil: barra inferior blanca de `56px` + área segura con `5` ranuras para `owner`/`manager` (`Atención`, `Agenda`, `Clientes`, `Finanzas`, `Más`) o `4` para `specialist` (`Cuenta` en lugar de `Finanzas` y `Más`), y Drawer «Más» en hoja inferior (`rounded-t-hoja`, `shadow-flotante`) con filas de `56px` estilo menú de Notion.
- **Vistas públicas (`/s/[slug]` y `/c/[token]`)**:
  - Adoptan el color del estudio pasado siempre por `marcaSegura()` (`lib/organizations/marcaSegura.ts`), con preset **Tinta `#191919`** por defecto (`COLOR_RESPALDO_VITRINA_PUBLICA`) y 8 presets calibrados (≥ 7:1): Tinta `#191919`, Cacao `#4A3428`, Cobalto `#2348D1`, Bosque `#1F4D3A`, Chicle `#EF86AC`, Oro `#E9B949`, Cielo `#8EC3E6` y Salvia `#A9C2A1` (sugeridos por vertical según contexto visual, sin sesgo de género).
- **Prohibiciones visuales y de copy**:
  - **PROHIBIDO** usar colores o tipografías de sistemas retirados (`#3B0D1E`, `#FAF7F5`, `Fraunces`, `Comfortaa`, `#2457FF`, `#1438B8`, `#F7F6F2`, `Fredoka`, `Bricolage Grotesque`, `Plus Jakarta Sans` en vistas migradas), violetas o gradientes de estética IA (`#7C3AED`), opacidad para estados y texto blanco fijo sin `marcaSegura` sobre el color del estudio.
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
