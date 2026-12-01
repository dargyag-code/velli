# Auditoría integral post-Paso 5 (pre-Ola D2)

- **Fecha:** 2026-12-01.
- **Alcance:** `main` en `1330af1` (PR #14 del Paso 5 fusionado). Auditoría de
  solo lectura del repositorio: rutas API, `proxy.ts`, `next.config.ts`,
  código frente al SQL de `supabase/`, aislamiento multi-especialidad, fechas,
  diseño, dependencias, arquitectura y documentación.
- **Producción:** Vanessa la verificó solo leyendo en Vercel y Supabase
  (sección «Cierre verificado en producción»).
- **Blindaje:** los hallazgos reales de código y de Security Advisor se cierran
  en la rama `fix/hardening-pre-d2` (columna «Estado»).

## Resumen

- **Crítico:** ninguno. El webhook en modo sandbox era el único candidato y
  dependía de configuración: `BOLD_SANDBOX` no existe en Vercel.
- **Alto:** 4 hallazgos. Dos se blindan en código (pagos y rate limit), uno
  queda documentado y pendiente (`schema.sql`) y uno quedó confirmado (los
  borradores del Paso 4 y 5 están aplicados).
- **Medio:** 6 hallazgos. Dos se cierran en esta rama, uno en parte (restos
  de IA) y tres pasan a la Ola D2.
- **Bajo / Higiene:** 13 hallazgos. Ocho se cierran en esta rama.

## Cierre verificado en producción

Vanessa lo verificó solo leyendo, el 2026-12-01.

| Verificación | Resultado | Qué significa |
|---|---|---|
| `BOLD_SANDBOX` en Vercel | No existe | El webhook de producción no acepta firmas con llave vacía |
| Upstash en Vercel | Configurado | El rate limit de producción no está en fail-open |
| Secretos en Git | 0 | Solo `.env.local.example` está versionado, con valores de ejemplo |
| Security Advisor · Errors | 0 | — |
| Tablas con RLS | 100 % | — |
| Security Advisor · Warnings | Funciones `SECURITY DEFINER` ejecutables por `anon`/`authenticated` y «Public Bucket Allows Listing» en `vitrina-media` | Se cierran con `supabase/migration-pre-d2-hardening-seguridad.sql` |

## Hallazgos por severidad

### Alto

| # | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| A1 | El webhook de pagos acepta firmas con llave vacía cuando `BOLD_SANDBOX=true`, y `procesar_evento_pago` no compara el monto | `lib/payments/bold.ts:117` (módulo congelado), `.env.local.example`, `supabase/schema.sql:255` | **Cerrado.** En producción el webhook responde 503 si el modo sandbox está activo (`lib/api/entorno.ts`) y descarta eventos `approved` sin monto. La migración compara el monto con `payments.amount`. `bold.ts` no se tocó. |
| A2 | El rate limit falla abierto si falta Upstash o si no responde | `lib/api/rateLimit.ts` (`checkRateLimit`) | **Cerrado.** `failClosedEnProduccion`: en producción, pedidos y citas de la vitrina, aceptar cotización y aceptar invitación responden 503 en lugar de quedar sin límite. |
| A3 | `schema.sql` (2026-08-04) no trae 25 tablas centrales (`organizations`, `cotizaciones`, `appointments`, `public_orders`…), que solo viven en migraciones sueltas | `supabase/schema.sql`, `supabase/README.md` | **Documentado.** `supabase/README.md` lista las migraciones aplicadas hasta el Paso 5, en orden. Pendiente: regenerar el dump (solo lectura) antes de D2. |
| A4 | El código de `main` depende de los borradores del Paso 4 y del Paso 5 | `supabase/migration-pre-d2-*.sql` | **Confirmado.** Vanessa confirmó que están aplicados. |

### Medio

| # | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| M1 | Archivos gigantes | `app/configuracion/precios/page.tsx` 3.324 líneas, `app/page.tsx` 2.797, `lib/cotizador/db.ts` 2.660, `app/agenda/page.tsx` 1.757, `app/configuracion/page.tsx` 1.554, `app/reportes/page.tsx` 1.315 | **Ola D2** (dividir páginas). |
| M2 | Código muerto de los módulos capilar y de IA: 46 exports sin ningún uso (0 archivos huérfanos) | 15 consultas de `lib/db.ts` (`getSatisfaccionPromedio` calcula el mes en UTC), `lib/diagnosticEngine.ts`, `lib/color/integracion.ts`, `lib/kb/marcas.ts`, `WIZARD_INITIAL_DATA`, `uploadFotos`, `analyzeLimiter`, `SettingsIconButton` (solo lo reexporta `components/v2/index.ts`) | **Ola D2.** |
| M3 | Funciones SQL expuestas que la app nunca llama | `agenda_disponibilidad_publica` y `public_brand_settings` (para `anon`), `resumen_utilidad_neta_org` e `ia_analisis_del_mes` | **Cerrado** en la migración: EXECUTE solo para `service_role`. |
| M4 | Restos del módulo de IA | Anthropic en la CSP, `camera=(self)`, `ANTHROPIC_API_KEY` en el ejemplo, `NEXT_PUBLIC_FEATURE_IA_FACIAL`, tabla `uso_ia` | **Cerrado en parte.** CSP, cámara y `.env.local.example` limpios. `NEXT_PUBLIC_FEATURE_IA_FACIAL` se conserva: la descripción del registro congelado (`lib/flags/registro.ts`) lo documenta como override vigente y no tiene efecto (todos los planes tienen `iaFacial: false`). Se retira junto con esa entrada al descongelar el módulo. La tabla `uso_ia` pasa a D2. |
| M5 | CSP con `script-src 'unsafe-inline'` | `next.config.ts` | **Ola D2** (nonces desde `proxy.ts`). |
| M6 | `/api/pagos/estado` sin rate limit; cada consulta pendiente llama a Bold | `app/api/pagos/estado/route.ts` | **Cerrado:** `estadoPagoLimiter`, 120 por hora por usuario. |

### Bajo / Higiene

| # | Hallazgo | Estado |
|---|---|---|
| B1 | `lib/supabase/admin.ts` sin `import 'server-only'` | **Cerrado.** |
| B2 | Dependencias sin uso: `html2canvas`, `uuid`, `@types/uuid` | **Cerrado.** `generateId()` usa `crypto.randomUUID()`, con respaldo para contextos no seguros. |
| B3 | `npm audit --omit=dev`: 2 moderadas (`glob` 13.0.6 y `minimatch` 10.2.6, solo al compilar, vía `@sentry/nextjs` → `@sentry/bundler-plugins`) | **Ola D2:** actualizar Sentry. |
| B4 | `DELETE /api/storage/vitrina` y `GET /api/equipo/miembros` sin rate limit | **Cerrado.** |
| B5 | `/api/cotizaciones/[token]/aceptar` sin `Cache-Control: no-store` | **Cerrado:** todas sus respuestas llevan `no-store`. |
| B6 | La vitrina no tiene estado de publicación: cualquier `organizations.slug` sirve vitrina y recibe reservas | **Ola D2:** confirmar si es intencional. |
| B7 | `components/clienta/SeguridadLegal.tsx` usaba `'es-ES'` | **Cerrado:** `es-CO`. |
| B8 | El parámetro `verticalOrganizacion` (`lib/cotizador/whatsapp.ts`) recibe la especialidad del servicio | **Ola D2** (nombre). |
| B9 | La URL `/clientas` sigue en femenino aunque el copy ya es neutro | **Ola D2** (renombrar con redirección). |
| B10 | `AGENTS.md` desactualizado (sin `/unirse`, piso de 390 pruebas, mapa de `lib/` incompleto, sin el build con webpack) | **Cerrado.** |
| B11 | `README.md` describía el análisis capilar con Claude Sonnet | **Cerrado.** |
| B12 | `supabase/README.md` remitía a `CONOCIMIENTO.md` y a `npm run kb:sql`, que no existen, y llegaba solo a octubre | **Cerrado.** |
| B13 | `package-lock.json` suelto en la carpeta de usuario de Windows (aviso del build) | **Entorno local:** lo revisa Vanessa. |

## Verificado sin hallazgos

- **APIs:** 16 rutas y 18 handlers.
  - Las 12 rutas autenticadas exigen sesión (`requireUser`/`requireOrgAccess`).
  - Las rutas con `[id]` filtran por la organización de la sesión, así que no hay acceso cruzado entre estudios.
  - Los importadores exigen owner o manager.
  - Las 4 rutas públicas validan la entrada. Las de vitrina y cotización limitan por IP, y el webhook verifica la firma HMAC (timing-safe) antes de procesar.
- **`service_role`:**
  - La llave solo aparece en `lib/supabase/admin.ts` y en un script local de `docs/`.
  - Sus 10 importadores corren en servidor.
  - Ninguna de las 8 variables `NEXT_PUBLIC_*` es secreta.
- **Headers:** CSP, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy` y `Permissions-Policy`. `/c` y `/unirse` llevan `no-store` y `noindex`.
- **Código vs. SQL:**
  - 191 `.from()` y 18 `.rpc()` sin tablas, columnas ni funciones inexistentes.
  - Las únicas alertas fueron falsas: el `organization_id` que agrega el bucle dinámico de `migration-multitenant-rbac.sql`.
- **Archivos protegidos:** `lib/payments/bold.ts` y `lib/payments/index.ts` no cambian desde el 2026-06-10, y `lib/flags/registro.ts` desde el 2026-10-23. En el pre-D2 solo se agregaron borradores SQL nuevos.
- **Multi-especialidad y fechas:**
  - Las 9 comparaciones con `'hair_studio'` están justificadas: helpers de `lib/especialidades.ts` y casos por especialidad de servicio.
  - No hay `toISOString().slice(0, 10)` fuera de `lib/utils.ts`.
- **Diseño y copy:**
  - Los tokens retirados solo aparecen en la lista que los bloquea (`lib/organizations/brand.ts`).
  - No hay `shadow-xl`, `capitalize` ni degradados.
  - El copy visible es neutro y el copy capilar está condicionado a la especialidad.
- **Rutas:** las 23 páginas son de producto; no hay rutas de depuración ni de demo.

## Decisiones del blindaje (`fix/hardening-pre-d2`)

1. **Webhook (`app/api/pagos/webhook/route.ts`).**
   - Con `VERCEL_ENV=production` y `BOLD_SANDBOX=true` responde 503 y avisa a Sentry antes de leer el cuerpo.
   - Los eventos `approved` sin monto se descartan (400).
   - Si la base devuelve `amount_mismatch`, responde 2xx para que Bold no reintente y queda en Sentry.
2. **Rate limit.**
   - Fallo cerrado solo en producción y solo en las 4 rutas públicas de escritura. La lectura pública de disponibilidad sigue en fail-open.
   - Límites nuevos: `/api/pagos/estado` y `GET /api/equipo/miembros` (120 por hora por usuario, cada una con su limitador). `DELETE /api/storage/vitrina` comparte el limitador de la subida.
3. **`server-only`.** Next.js lo resuelve internamente sin el paquete npm, y Vitest lo apunta al mismo módulo vacío.
4. **SQL de privilegios.**
   - Antes de revocar se revisó en el repo cómo se invoca cada función. Ninguna política RLS que use los helpers aplica a `anon` o `PUBLIC`, y ninguna política ni función vigente usa `salones_del_usuario`.
   - `vitrina_publica_por_slug` queda solo para `service_role`.
   - `cotizacion_publica` conserva `anon`: `/c/[token]` la llama con la llave anónima, y la función solo devuelve campos públicos.
   - Un barrido quita `anon` de cualquier otra función `SECURITY DEFINER`, conserva `authenticated` si ya lo tenía y excluye las funciones de extensiones (`btree_gist` no se toca).
5. **Storage.**
   - `vitrina-media` sigue público, así que las URLs de imágenes siguen funcionando. Solo pierde el listado: la política `SELECT` queda para owner y manager de la carpeta de su estudio, que Storage necesita para borrar y reemplazar.
   - `fotos` queda con un tope de 5 MB; el logo de marca se anuncia con un máximo de 3 MB.

## Salud

| Control | Auditoría (`1330af1`) | Tras el blindaje (`fix/hardening-pre-d2`) |
|---|---|---|
| `npm run typecheck` | 0 errores | 0 errores |
| `npm test` | 24 archivos, 729/729 | 25 archivos, 776/776 |
| `npx next build --webpack` | Compila | Compila |
| `npm audit --omit=dev` | 0 críticas · 0 altas · 2 moderadas | 0 críticas · 0 altas · 2 moderadas |
| Rutas API auditadas | 16 archivos · 18 handlers | 16 archivos · 18 handlers |
| Código vs. SQL | 0 faltantes | 0 faltantes |
| Archivos huérfanos | 0 (46 exports sin uso) | 0 (46 exports sin uso, para D2) |

La migración de blindaje se probó en un Postgres en memoria (PGlite 0.3.16):
se aplica dos veces sin error, valida el monto (distinto, exacto, replay y
reconciliación sin monto) y deja los privilegios y políticas esperados. Sus 10
consultas de verificación son SQL válido.

## Pendientes de Vanessa

1. Correr la consulta 7.0 de `supabase/migration-pre-d2-hardening-seguridad.sql`
   (antes de aplicar; esperado: 0 filas), aplicar la migración y correr de la
   7.1 a la 7.8.
2. Regenerar `schema.sql` desde producción (solo lectura) y archivar las
   migraciones que ya incluya.
3. Revisar el `package-lock.json` suelto en la carpeta de usuario de Windows.

## Para la Ola D2

- Dividir las páginas gigantes (M1) y retirar el código muerto (M2).
- CSP con nonces (M5).
- Retirar `ia_facial` del registro de flags al descongelarlo, junto con
  `NEXT_PUBLIC_FEATURE_IA_FACIAL`, la tabla `uso_ia` y su función.
- Actualizar `@sentry/nextjs` para cerrar las 2 moderadas (B3).
- Definir el estado de publicación de la vitrina (B6), el nombre de
  `verticalOrganizacion` (B8) y la URL `/clientas` (B9).
