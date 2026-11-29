# Auditoría Integral v2 Post-Ola C2 · QA Técnico, Pulido Anti-IA y Arquitectura de Producto · Veli

**Fecha de corte:** Post-merge de Olas A, B, A2, C1 y C2 en `main` (`d241f42`).  
**Alcance inspeccionado (solo lectura, `0` modificaciones de código):** Todas las rutas activas (`/`, `/agenda`, `/clientas`, `/clientas/nueva`, `/clientas/[id]`, `/vitrina`, `/reportes`, `/configuracion`, `/configuracion/precios`, `/planes`, `/planes/confirmacion`, `/onboarding`, `/auth/login`, `/auth/registro`, `/auth/recuperar`, `/auth/reset-password`, `/s/[slug]`, `/c/[token]` y `/legal/*`), evaluadas en **Desktop (`1440px`)** y **Móvil (`390px`)** desde tres lentes especializadas:
1. **Auditoría Técnica y QA Funcional (Post-Ola C2)**
2. **Auditoría de Copy, Micro-UX y Detección "Hecho con IA" (Anti-AI Slop)**
3. **Arquitectura de Información, Diseño de Producto (UX/IA) y Preparación para Figma**

---

## 1. Resumen Ejecutivo

### 1.1 Conteo consolidado de hallazgos por categoría

| Categoría | Total de hallazgos | Desglose por subcategoría y severidad |
| :--- | ---: | :--- |
| **`QA/Bug`** | **32** | **6 Críticos** (RLS en validación de `slug`, orden divergente de membresía activa SQL vs TS, pérdida de `appointmentId` al cotizar como `specialist`, historial/borrado roto en `/clientas/[id]` para `specialist`, éxito falso en `/c/[token]`, caché global sin limpiar en `VelvetTopHeader`) · **5 Altos** (validación de citas públicas pasadas/sin horario, `manager` redirigido a `/onboarding`, tablas Ola C2 sin UI de consulta/ajuste, colisión `member_id`, residuos `#E8CFC8`) · **21 Medios/Higiene** (`390px` truncamientos/grids, botones Cancelar sin revertir estado, ícono `Scissors` fijo en 5 verticales, SVGs/PWA con `#3B0D1E`, sombras `rgba(59,13,30,...)`, archivos huérfanos y **16 monolitos > 600 LOC**). |
| **`Copy/Anti-IA`** | **148** | **24** numeraciones decorativas (`01 ·`, `02 ·`, `1.`, `2.`, círculos numerados) · **50** fugas técnicas/rutas/jerga SaaS (`/c/token`, `/s/[slug]`, `Workspace`, `BI & Nómina`, `Calibración $`, `JSON`, `multi-tenant`, `Base Neutra Veli`, `migration-*.sql`, `Sin Báscula`, `en 1 toque`, cita motivacional repetida en 3 vistas) · **15** usos de CSS `capitalize` que rompen la ortografía en español (`"Baño De Acrílico O Gel..."`) · **28** bloques de *Title Case* anglosajón en UI/catálogos · **31** restos de género femenino (`clienta`, `activas`), marca antigua (`Velli`) o sesgo capilar en vistas multi-vertical. |
| **`Micro-UX`** | **32** | **13** grupos de *eyebrows* redundantes en mayúsculas (`uppercase tracking-[0.08em]`) · **9** píldoras/badges repetitivos que saturan la vista (`Servicio` en cada tarjeta, `Activo` en cada fila activa, `PRECIO PÚBLICO SUGERIDO`, `Rentabilidad saludable`, `Sin Báscula` suelto en login) · **6** bloques oscuros invertidos (`bg-[#111111] text-white`) que rompen la Base Neutra 100% blanca · **4** patrones de puntos decorativos simétricos (`· sesión activa como ... ·`) y bloques de texto redundantes. |
| **`Arquitectura/Diseño`** | **16** *(+ Kit Figma de 8 primitivas)* | **4** colisiones de navegación global y móvil (`Calibración $` amputado en `390px` por `.slice(0, 5)`, cuádruple botón a vitrina, CTA superior mutante) · **4** cuellos de botella en Atención `/` (`slice(0, 6)` clientes sin buscador, servicios sin filtro, variables capilares fijas, cobro presencial en 2 pasos) · **8** reubicaciones modulares (*Catálogo y Equipo*, *Vitrina y Marca*, *Finanzas en 4 pestañas*, banners educativos con persistencia/drawer) + **8 componentes Base Neutra Veli** listos para Figma. |
| **TOTAL AUDITADO** | **228** | Base accionable dividida en **Ola D1** (pulido quirúrgico y bugs QA con `0` cambios de rutas) y **Ola D2** (navegación, reubicación modular y kit Figma). |

---

## 2. Inventario Completo de Pulido Rápido (Copy, Anti-IA y Micro-UX)

### 2.1 Numeraciones decorativas de IA (`01 ·`, `02 ·`, `1.`, `2.` y círculos numerados)

| Archivo:línea | Texto/Patrón actual | Por qué delata IA o genera fricción | Propuesta exacta de reemplazo |
| :--- | :--- | :--- | :--- |
| `app/page.tsx:1268-1270` | Círculo negro `<span>1</span>` antes de `Cliente, Especialista y Servicio` | Numerar tarjetas en una vista operativa única imita plantillas IA y deja el `1` huérfano cuando el bloque `2` se oculta. | Eliminar el `<span>1</span>` circular y dejar el encabezado `Datos de la atención`. |
| `app/page.tsx:1536-1538` | Círculo negro `<span>2</span>` antes de `Diagnóstico Capilar Táctil` | Mismo cliché de numeración artificial en panel condicional. | Eliminar el `<span>2</span>` circular y usar `Variables del servicio` / `Variables del cabello`. |
| `app/reportes/page.tsx:599` | `01 · Ingresos Cerrados` | Prefijos `01 ·`, `02 ·`, `03 ·` en KPIs son uno de los sellos más evidentes de dashboards generados con IA. | `Ingresos cobrados` |
| `app/reportes/page.tsx:624` | `{usaTerminologiaQuimica ? '02 · Costo Químico + Nómina' : '02 · Insumos + Nómina'}` | Prefijo `02 ·` ornamental que ensucia la lectura rápida de cifras contables. | `{usaTerminologiaQuimica ? 'Insumos químicos y nómina' : 'Insumos y nómina'}` |
| `app/reportes/page.tsx:659` | `03 · Utilidad Neta Real` | Prefijo `03 ·` decorativo + adjetivo redundante ("Real"). | `Utilidad neta del estudio` |
| `app/configuracion/page.tsx:546` | `<SectionVelvet num="01" eyebrow="Cuenta" ...>` | Numeración `01 ·` en ajustes independientes sin orden secuencial. | Eliminar prop `num`; título limpio `Cuenta y estudio`. |
| `app/configuracion/page.tsx:923` | `<SectionVelvet num="02" eyebrow="Respaldo y datos del estudio" ...>` | Prefijo `02 ·` decorativo de plantilla. | Eliminar prop `num`; título limpio `Copia de seguridad`. |
| `app/configuracion/page.tsx:971` | `<SectionVelvet num="03" eyebrow="Privacidad" ...>` | Prefijo `03 ·` sin función operativa. | Eliminar prop `num`; título limpio `Privacidad y documentos legales`. |
| `app/configuracion/page.tsx:1013` | `<SectionVelvet num="04" eyebrow="Soporte" ...>` | Prefijo `04 ·` decorativo. | Eliminar prop `num`; título limpio `Soporte y cuenta`. |
| `app/configuracion/page.tsx:1127-1129` | `<span className="v-mono ...">{num} ·</span>` en `SectionVelvet` | Inyecta `01 ·`..`04 ·` en `JetBrains Mono` (violando `AGENTS.md` §2: mono es exclusivo para `g`, `ml`, horarios y códigos). | Eliminar el `<span>{num} ·</span>` y la prop `num` de `SectionVelvet`. |
| `app/configuracion/precios/page.tsx:1240` | `1. Servicios y Tarifas` | Las pestañas de administración no son pasos secuenciales. | `Servicios y tarifas` |
| `app/configuracion/precios/page.tsx:1254-1255` | `{usaQuimica ? '2. Catálogo Químico ($/g y $/ml)' : '2. Insumos y Costos'}` | Numeración `2.` innecesaria en pestaña + exceso técnico en el rótulo. | `{usaQuimica ? 'Insumos químicos' : 'Insumos y costos'}` |
| `app/configuracion/precios/page.tsx:1269` | `3. Equipo y Comisiones` | Numeración `3.` innecesaria en pestaña independiente. | `Equipo y comisiones` |
| `app/onboarding/page.tsx:440` | `'1. Identidad y WhatsApp'` | El componente ya es un stepper visual; repetir `1.` dentro del chip recarga en móvil. | `'Datos del estudio'` |
| `app/onboarding/page.tsx:441` | `'2. Menú en 1 minuto'` | Mezcla número `2.` con eslogan promocional tipo landing page. | `'Servicios iniciales'` |
| `app/onboarding/page.tsx:442` | `'3. Precisión y Activación'` | Número `3.` + sustantivos abstractos de IA. | `'Equipo y comisión'` |
| `components/vitrina/VitrinaPublicaClient.tsx:920` | `1. Elige la fecha (hora Colombia)` | Numeración artificial en campo de reserva pública B2C. | `Fecha de la cita` |
| `components/vitrina/VitrinaPublicaClient.tsx:934` | `2. Especialista` | Numeración artificial en campo contiguo. | `Especialista` |
| `components/vitrina/VitrinaPublicaClient.tsx:974` | `3. Hora disponible` | Numeración artificial en selector de horarios. | `Horario disponible` |
| `lib/datos/culturaDatos.ts:21` | `titulo: 'Nivel 1 · Sin Báscula (arranque inmediato)'` | Jerga gamificada (`Nivel 1 ·`) con punto medio en bloque informativo (`onboarding:648`). | `'Estimación estándar por servicio'` |
| `lib/datos/culturaDatos.ts:29` | `titulo: 'Nivel 2 · Precisión con Datos (opcional, a tu ritmo)'` | Patrón `Nivel 2 ·` + Title Case anglosajón. | `'Ajuste según tus compras reales (opcional)'` |
| `lib/pdfGenerator.ts:387, 514, 556, 648, 700, 728, 747, 850, 856, 887, 920` | `· ${number}` (`· 01` a `· 10` en `sectionHead`) | Numeración editorial `· 01`..`· 10` con punto antepuesto en cada bloque del PDF. | Eliminar numeración `01`..`10` y punto `·`; dejar solo el título de sección. |
| `lib/pdfGenerator.ts:662, 668, 715, 827` | `String(idx + 1).padStart(2, '0')` (`01`, `02`, `03` en `numberedCard`) | Relleno artificial con cero a la izquierda en listas cortas de 3 pasos. | Numeración simple `1`, `2`, `3` sin cero inicial. |
| `components/datos/TarjetaGuiaMedicionVertical.tsx:58` | Badge `01`, `02`, `03` con `padStart(2, '0')` | Mismo cliché `01/02/03` en tarjetas de consejos prácticos. | Viñeta limpia o `1`, `2`, `3`. |

---

### 2.2 Tecnicismos, rutas internas, jerga de código y muletillas IA expuestas en UI

| Archivo:línea | Texto/Patrón actual | Por qué delata IA o genera fricción | Propuesta exacta de reemplazo |
| :--- | :--- | :--- | :--- |
| `app/page.tsx:2221` | `'Enviar Cotización y Consentimiento por WA (/c/token)'` | Expone la ruta dinámica de Next.js `(/c/token)` y abreviatura `WA` en el botón principal. | `'Enviar cotización y consentimiento por WhatsApp'` |
| `app/page.tsx:2222` | `'Enviar Cotización por WhatsApp (/c/token)'` | Ningún usuario final entiende qué significa `(/c/token)`; parece etiqueta de debug. | `'Enviar cotización por WhatsApp'` |
| `app/agenda/page.tsx:867` | ``Las reservas confirmadas desde tu vitrina pública `/s/${org?.slug ?? 'salon'}`...`` | Muestra ruta relativa cruda con fallback `'salon'` en un estado vacío. | `'Las citas reservadas desde tu página pública o creadas aquí aparecerán en este listado.'` |
| `app/configuracion/page.tsx:199` | `` `Disponible: /s/${disp.slugNormalizado}` `` | Muestra ruta interna en vez de la URL pública real compartible. | `` `Enlace disponible: veli.com.co/s/${disp.slugNormalizado}` `` |
| `app/configuracion/page.tsx:649` | `Enlace público de vitrina (/s/slug)` | Expone el término técnico `slug` y `/s/slug` en un label de formulario. | `Dirección de tu página pública` |
| `app/configuracion/page.tsx:684` | `Color primario (vitrina y /c/token)` | Expone `/c/token` al configurar la marca del estudio. | `Color de marca (página pública y comprobantes)` |
| `app/configuracion/page.tsx:817` | `` `Logotipo, colores, pie legal y enlace /s/${orgActiva.slug}` `` | Ruta relativa cruda en descripción de tarjeta. | `'Logotipo, color de marca, pie legal y dirección pública'` |
| `app/configuracion/page.tsx:901` | `Catálogo de tienda, enlace /s/slug y seguimiento de pedidos por WhatsApp` | Expone literalmente `/s/slug`. | `Productos de tienda, página pública y pedidos por WhatsApp` |
| `app/onboarding/page.tsx:560-561` | `Recibirás las reservas de tu vitrina /s/[slug] y las aceptaciones de cotización /c/[token].` | Expone corchetes del App Router (`/s/[slug]` y `/c/[token]`) durante el onboarding inicial. | `Aquí llegarán las reservas desde tu página pública y las cotizaciones aprobadas por tus clientes.` |
| `app/vitrina/page.tsx:307` | `/s/{org.slug}` como rótulo del botón copiar | Parece ruta técnica en lugar de verbo accionable. | `Copiar enlace público` |
| `app/vitrina/page.tsx:383` | ``Aplica las migraciones `migration-multitenant-rbac.sql` y `migration-vitrina-editorial.sql` en Supabase...`` | **Fuga crítica de infraestructura**: menciona archivos `.sql`, `RBAC` y `Supabase` al usuario final. | `Tu página pública aún se está activando. Si este mensaje continúa, escríbenos a soporte.` |
| `app/legal/privacidad/page.tsx:69` | `Enlaces públicos de cotización (/c/<token>):` | Sintaxis `<token>` de documentación técnica en aviso de privacidad. | `Enlaces individuales de cotización:` |
| `lib/subscription/plans.ts:76` | `'Vitrina pública /s/[slug] de servicios y productos'` | Expone `/s/[slug]` en la página comercial `/planes`. | `'Página pública de servicios, reservas y productos'` |
| `lib/subscription/plans.ts:77` | `'Cotizador ágil en silla y comprobantes por WhatsApp (/c/[token])'` | Expone `/c/[token]` y sesga a `'en silla'`. | `'Cotizaciones rápidas y comprobantes digitales por WhatsApp'` |
| `lib/subscription/plans.ts:134` | `'Marca blanca 100% sin sello Veli en vitrina (/s/[slug]) y comprobantes (/c/[token])'` | Repite sintaxis de rutas internas en lista comercial de beneficios. | `'Marca propia sin sello de Veli en tu página pública y comprobantes'` |
| `lib/datos/madurezDatos.ts:292` | `'...evita huecos muertos en tu vitrina /s/[slug]...'` | Expone `/s/[slug]` en consejo operativo. | `'...evita espacios vacíos en tu agenda en línea y muestra tu ocupación real.'` |
| `lib/organizations/navegacion.ts:28, 36, 42, 49, 56, 74` | `label: 'Workspace (Silla)'`, `'Workspace (Mesa)'`, `'Workspace (Cabina)'`, `'Workspace (Estación)'` | Anglicismo `Workspace` con paréntesis técnico; ajeno al lenguaje diario del estudio. | `label: 'Atención'` (y subtítulo contextual `Silla` / `Mesa` / `Cabina` / `Estación` dentro de la vista). |
| `lib/organizations/navegacion.ts:102-103` | `label: 'BI & Nómina'`, `shortLabel: 'BI & Nómina'` | Sigla corporativa `BI` + `&` inglés; además se trunca en barra móvil (`64px`). | `label: 'Reportes y nómina'` (o `'Finanzas'`), `shortLabel: 'Reportes'` |
| `lib/organizations/navegacion.ts:109-110` | `label: 'Calibración $'`, `shortLabel: 'Calibración'` | Suena a maquinaria industrial y oculta que allí están los servicios, insumos y el equipo. | `label: 'Servicios y tarifas'` (o `'Catálogo y equipo'`), `shortLabel: 'Catálogo'` |
| `components/v2/VelvetTopHeader.tsx:260` | `{esProPlus ? 'Pro+' : 'Studio'}` | Anglicismos que no coinciden con los planes reales (`Estudio`, `Salón`, `Corporativo`). | Mostrar el nombre real del plan activo en español (`Estudio`, `Salón` o `Corporativo`). |
| `app/page.tsx:1207` | `Workspace · {etiquetaWorkspace.shortLabel}` | Anglicismo `Workspace` en cabecera principal. | `{etiquetaWorkspace.shortLabel}` o eliminar eyebrow. |
| `app/page.tsx:1211-1212` | `'Diagnóstico táctil, cotización precisa sin báscula y cierre en 1 toque'` | Pitch comercial repetido todos los días en la pantalla operativa principal. | `'Elige cliente, especialista y servicio para calcular el valor o registrar el cobro.'` |
| `app/page.tsx:1646` | `+Plex` | Jerga abreviada poco clara para personal nuevo. | `Aditivo protector (Plex)` |
| `app/page.tsx:1892` | `'MOTOR FINANCIERO SIN BÁSCULA'` | Suena a nombre interno de módulo generado por IA, no a resumen de caja. | `'Resumen del servicio'` |
| `app/page.tsx:2020-2021` | `'Dosificación en silla · Sin báscula'` / `'Dosificación química · Sin báscula'` | Repite el eslogan "Sin báscula" dentro de un control numérico. | `'Cantidad estimada de producto'` |
| `app/page.tsx:2236` | `'Pasar a "Por Cobrar" / Cierre en 1 Toque'` | Dos conceptos unidos con `/`, comillas, Title Case y eslogan. | `'Guardar en por cobrar'` |
| `app/auth/login/page.tsx:133` | `Aislamiento multi-tenant activo` | Jerga pura de arquitectura cloud (`multi-tenant`) en pantalla de acceso. | `Tus datos están protegidos y separados por negocio` |
| `app/auth/registro/page.tsx:135` | `Cotiza sin báscula, controla insumos y liquida nómina desde el primer día.` | "Sin báscula" desorienta en barbería, uñas o estética facial. | `Cotiza tus servicios, controla insumos y liquida comisiones desde el primer día.` |
| `app/auth/registro/page.tsx:281` | `Datos aislados por organización` | Vocabulario de esquema SQL (`organización`, `aislados`). | `Información privada y exclusiva de tu negocio` |
| `app/layout.tsx:26, 41, 55` & `app/manifest.ts:8, 40, 46` | `'...sin báscula...'` y `'...en un toque'` en metadatos y accesos PWA | Muletillas promocionales en descripciones de sistema. | `'Agenda en línea, cotizaciones, control de insumos y liquidación de comisiones para estudios de belleza.'` |
| `app/agenda/page.tsx:706` | `Puente Operativo · Zona Horaria Bogotá (UTC-5)` | "Puente Operativo" es jerga inventada por IA; `(UTC-5)` sobra en operación local. | Eliminar eyebrow. |
| `app/agenda/page.tsx:811` & `app/reportes/page.tsx:893` | `...en Calibración → Especialistas` | Referencia críptica a `Calibración`. | `...en Servicios y tarifas → Equipo y comisiones` |
| `app/c/[token]/page.tsx:279` | `Vigencia activa · Hora Bogotá ({fechaFormateada})` | Redacción robótica en comprobante B2C. | `Válida hasta el {fechaFormateada}` |
| `app/clientas/page.tsx:177` | `{ value: '4', label: 'Coily' }` | Anglicismo aislado (`lib/utils.ts:63` usa `Afro`). | `{ value: '4', label: 'Afro / Crespo' }` |
| `app/clientas/page.tsx:194` & `app/clientas/nueva/page.tsx:102` | `Directorio CRM · Retención BI` / `CRM · Ficha Nueva` | Siglas `CRM` y `BI` innecesarias en gestión de clientes. | Eliminar ambos eyebrows. |
| `app/clientas/[id]/page.tsx:618` | `FOLIO · {clienta.id.slice(0, 8).toUpperCase()}` | Muestra fragmento hexadecimal de UUID como si fuera folio contable. | `Cliente desde {formatDate(clienta.fechaRegistro)}` |
| `app/clientas/[id]/page.tsx:650` | `Cierres BI` | Jerga interna para referirse a visitas pagadas. | `Servicios cobrados` |
| `app/configuracion/page.tsx:723` | `'Ese tono legado está retirado; se aplicó #111111 (Base Neutra Veli).'` | **Fuga directa de `AGENTS.md`**: expone el término interno `Base Neutra Veli` en un toast al usuario. | `'Ese color no está disponible; se aplicó negro (#111111) como color principal.'` |
| `app/configuracion/page.tsx:927, 949, 956` & `app/planes/page.tsx:293` | `...en JSON` / `Descargar respaldo (.json)` / `Importar respaldo (.json)` | Formato técnico `JSON` intimidante para usuarios no técnicos. | `Descargar copia de seguridad` / `Restaurar copia de seguridad` |
| `app/configuracion/page.tsx:989` | `Consentimientos, retención, derechos ARCO` | `ARCO` es jerga regulatoria mexicana; en Colombia aplica Habeas Data (Ley 1581 de 2012). | `Tratamiento de datos personales (Ley 1581) y consentimientos` |
| `app/configuracion/precios/page.tsx:1467` | `Tarifa activa · v{plantillasMap[servicioActual.id].version}` | Expone versionado interno `v1/v2` sin utilidad práctica en edición simple. | `Tarifa vigente` |
| `app/configuracion/precios/page.tsx:2634` | `Versionar` (botón en reglas de comisión) | Vocabulario de base de datos inmutable; el usuario busca "Cambiar" o "Editar". | `Editar` |
| `app/planes/page.tsx:89` | `Planes & Rentabilidad · Multi-Vertical` | `Multi-Vertical` es jerga interna de producto SaaS. | `Planes y precios` |
| `app/planes/confirmacion/page.tsx:185, 190` | `Validando con pasarela` / `...pasarela de pago.` | Jerga fintech innecesaria. | `Confirmando tu pago` / `Estamos verificando el estado de tu transacción.` |
| `app/reportes/page.tsx:552` | `Calibrar Servicios & Comisiones` | Verbo industrial `Calibrar` + `&` inglés. | `Editar tarifas y comisiones` |
| `app/reportes/page.tsx:684-685` | `Capital libre para el estudio tras descontar insumos químicos sin báscula...` | "Capital libre" grandilocuente + eslogan repetido en nota explicativa. | `Dinero libre para el estudio después de descontar insumos y comisiones (meta sugerida: 30 % o más).` |
| `app/reportes/page.tsx:732, 735, 1071` | `Control de Consumo sin Báscula`, `Calibración en Silla · Gramos Teóricos vs. Reales`, `Ingeniería de Menú` | Acumulación de buzzwords y jerga de consultoría. | `Consumo de insumos por servicio`, `Consumo estimado frente a registrado`, `Rentabilidad por servicio` |
| `components/color/SelectorTramoCanas.tsx:30, 39` & `lib/color/{reglas,calculadora}.ts` | `Tramo preciso de canas (CO-05)`, `regla A-06`, `REP-1 o REP-2`, `CO-01 ·`..`CO-10 ·` | Códigos internos del documento de especificación técnica expuestos al especialista. | `Porcentaje de canas`, `protocolo de cuero cabelludo sano`, `tratamiento reconstructor`, `Cobertura de canas` |
| `components/cotizador/ConfirmacionPublicaCotizacion.tsx:139` & `TarjetaGuiaMedicionVertical.tsx:73` & `BannerPlaceholder.tsx:14` | `Trazabilidad digital instantánea para el estudio` / `Veli no requiere hardware Bluetooth propietario.` / `(PLACEHOLDER)` | Frases artificiales de pitch deck o notas internas de desarrollo. | `Tu confirmación quedará registrada de inmediato.` / `Usa tus medidores habituales; no necesitas equipos especiales.` / `DOCUMENTO EN REVISIÓN` |
| `lib/organizations/index.ts:202-240, 489`, `lib/cotizador/db.ts:1301, 1949, 2073, 2149, 2265`, `lib/agenda/cliente.ts:142` & `app/api/*/route.ts` | Prefijos `ORG_UPDATE_ZERO_ROWS:`, `LIQUIDACION_DUPLICADA:`, `APPOINTMENT_WINDOW_INVALID:`, `'Cuerpo JSON inválido'` | Códigos `SCREAMING_SNAKE_CASE` y errores HTTP técnicos mostrados crudos en `showToast(e.message)`. | Conservar el código en `err.code` y exponer mensajes limpios en español (`'La hora final debe ser posterior a la inicial.'`, etc.). |

---

### 2.3 Capitalización y ortografía editorial (*Title Case* inglés → *sentence case* español)

#### A. Clase CSS `capitalize` aplicada por error sobre frases en español (15 ocurrencias)
En CSS, `text-transform: capitalize` pone en mayúscula **cada palabra separada por espacio**, transformando `"Baño de acrílico o gel en uña natural"` en `"Baño De Acrílico O Gel En Uña Natural"` y `"Especialista del estudio"` en `"Especialista Del Estudio"`.

| Archivo:línea | Texto/Patrón actual | Por qué delata IA o genera fricción | Propuesta exacta de reemplazo |
| :--- | :--- | :--- | :--- |
| `app/page.tsx:1486` | `className="... capitalize"` en `{srv.nombre}` | Capitaliza artículos y preposiciones (`De`, `O`, `En`, `Y`) en todas las tarjetas del cotizador. | Quitar `capitalize`. |
| `app/page.tsx:1906` | `className="... capitalize"` en `{servicioActual?.nombre}` | Capitaliza preposiciones en el encabezado del ticket. | Quitar `capitalize`. |
| `app/c/[token]/page.tsx:315` | `<span className="capitalize">{estilistaNombre \|\| 'Especialista del estudio'}</span>` | Renderiza literalmente `"Especialista Del Estudio"` al cliente final. | Quitar `capitalize`. |
| `app/c/[token]/page.tsx:321` | `className="... capitalize"` en `{cotizacion.servicio}` | Muestra `"Corte Y Diseño De Barba"` en el comprobante público. | Quitar `capitalize`. |
| `app/clientas/[id]/page.tsx:153` | `className="... capitalize"` en `{cot.servicioNombre}` | Rompe la ortografía en el historial financiero del cliente. | Quitar `capitalize`. |
| `app/clientas/[id]/page.tsx:179` | `className="... capitalize"` en `{especialista}` | Convierte `'Especialista del estudio'` en `'Especialista Del Estudio'`. | Quitar `capitalize`. |
| `app/configuracion/precios/page.tsx:1422` | `<span className="capitalize">{srv.nombre}</span>` | Forza Title Case roto en el listado lateral de servicios. | Quitar `capitalize`. |
| `app/configuracion/precios/page.tsx:2480` | `className="... capitalize"` en `{s.nombre}` | Capitaliza preposiciones en los chips de comisiones. | Quitar `capitalize`. |
| `app/configuracion/precios/page.tsx:2611` | `<span className="text-[#52525B] capitalize">· {nomSrv} →</span>` | Convierte `'Todos los servicios'` en `'Todos Los Servicios'`. | Quitar `capitalize`. |
| `app/configuracion/precios/page.tsx:2659` | `className="... capitalize"` en `{servicioActual?.nombre ?? 'Servicio'}` | Title Case roto en título del simulador. | Quitar `capitalize`. |
| `app/configuracion/precios/page.tsx:2680` | `className="... capitalize"` en `{s.nombre}` | Title Case roto en botones del simulador. | Quitar `capitalize`. |
| `app/reportes/page.tsx:789` | `className="... capitalize"` en `{srv.servicioNombre}` | Capitaliza preposiciones en tabla de consumo de insumos. | Quitar `capitalize`. |
| `app/reportes/page.tsx:1099` | `className="... capitalize"` en `{srv.servicioNombre}` | Capitaliza preposiciones en ranking de rentabilidad. | Quitar `capitalize`. |
| `components/cotizador/ListaPorCobrar.tsx:441` | `className="... capitalize"` en `{cot.servicioNombre}` | Muestra `"Limpieza Facial Profunda Con Extracción"` en caja. | Quitar `capitalize`. |
| `components/clienta/HistorialTimeline.tsx:157` | `className="... capitalize"` en `{resultado.tratamientoPrincipal}` | Convierte `'Hidratación profunda'` en `'Hidratación Profunda'`. | Quitar `capitalize`. |

#### B. Textos hardcoded en *Title Case* anglosajón y uso de `&` en vistas y catálogos (28 bloques)

| Archivo:línea | Texto/Patrón actual | Por qué delata IA o genera fricción | Propuesta exacta de reemplazo |
| :--- | :--- | :--- | :--- |
| `app/layout.tsx:24, 39, 54` | `'Veli · Gestión y Rentabilidad en Cabina'` | Title Case anglosajón + sesgo a cabina estética. | `'Veli · Gestión y rentabilidad para estudios de belleza'` |
| `app/manifest.ts:44, 45` & `app/page.tsx:1161, 1165, 1238` | `'Por Cobrar'` | Infinitivo capitalizado tras preposición por calco del inglés. | `'Por cobrar'` |
| `app/page.tsx:156-158, 165, 169-171` | `'Baja (Sana)'`, `'Media (Porosa)'`, `'Alta (Sensibilizada)'`, `'Extra Largo'`, `'Densidad Baja/Media/Alta'` | Mayúsculas dentro de paréntesis y sustantivo `"Densidad"` repetido en cada botón. | `'Baja (sana)'`, `'Media (porosa)'`, `'Alta (sensibilizada)'`, `'Extra largo'`, `'Baja'`, `'Media'`, `'Alta'` |
| `app/page.tsx:238`, `agenda:882`, `clientas:48`, `onboarding:626`, `reportes:99, 179`, `VelvetTopHeader:109`, `brand.ts:144` | `'Tu Estudio'` / `'Tu Salón'` | Fallback en Title Case inglés (*Your Studio*). | `'Mi estudio'` |
| `app/page.tsx:1403, 2153`, `onboarding:685`, `lib/cotizador/db.ts:1177` | `'Especialista Principal'` | Title Case inglés (*Lead Specialist*). | `'Especialista principal'` |
| `app/page.tsx:1520, 1541, 1682` | `'Fórmula / Mezcla'`, `Diagnóstico Capilar Táctil`, `Porcentaje de Canas` | Traducciones literales en Title Case. | `'Con fórmula'`, `Variables del cabello`, `Porcentaje de canas` |
| `app/page.tsx:1748, 1765, 1784, 1805, 1859` | `Guardarraíles Clínicos de Colorimetría`, `Henna / Sales Metálicas`, `Elasticidad Baja / Tricoptilosis`, `Cuero Cabelludo Irritado`, `Prueba de Mechón Superada ✓` | Calco de *Clinical Guardrails* y etiquetas en Title Case. | `Alertas de seguridad antes de aplicar color`, `Henna o sales metálicas`, `Elasticidad baja o puntas quebradizas`, `Cuero cabelludo irritado`, `Prueba de mechón superada` |
| `app/page.tsx:1919, 1929, 2107, 2151, 2197` | `Tarifa Base Servicio`, `'Recargos Diagnóstico (Longitud/Densidad)'`, `Costo Químico Descontado`, `Comisión Especialista (`, `Margen Neto:` | Sintaxis telegráfica sin preposiciones + Title Case en el ticket. | `Tarifa base del servicio`, `'Recargos por variables'`, `Costo estimado de insumos`, `Comisión del especialista (`, `Margen neto:` |
| `app/agenda/page.tsx:709, 1469` | `Agenda & Silla`, `'Vitrina Web'` | Ampersand `&` inglés y Title Case. | `Agenda de citas`, `'Página pública'` |
| `app/c/[token]/page.tsx:257` & `ConfirmacionPublicaCotizacion.tsx:66` | `Comprobante de Cotización`, `Consentimiento Informado` | Title Case en vista pública del cliente. | `Cotización de servicio`, `Consentimiento informado` |
| `app/clientas/page.tsx:505` & `HistorialTimeline.tsx:299` | `Ir a Cotizar`, `Cotizar en Silla` | Verbos capitalizados y sesgo a silla. | `Cotizar servicio` |
| `app/clientas/nueva/page.tsx:112` | `'Perfil & Salud Capilar'` / `'Perfil & Notas del Servicio'` | `&` inglés y Title Case. | `'Datos de contacto y salud capilar'` / `'Datos de contacto y notas'` |
| `app/clientas/[id]/page.tsx:114, 117, 890, 1101, 1104` | `Trazabilidad Financiera & Servicios`, `Cotizaciones y Cierres`, `'Resumen & Legal'`, `'Resumen & Notas'`, `Fichas Técnicas Previas`, `Diagnósticos Capilares` | Uso sistemático de `&` y Title Case en pestañas y títulos. | `Servicios y cobros`, `Historial de cotizaciones`, `'Resumen y consentimientos'`, `'Resumen y notas'`, `Historial técnico`, `Diagnósticos capilares` |
| `app/configuracion/precios/page.tsx:120-161` | `'Barba & Afeitado'`, `'Sistemas (Acrílico / Gel)'`, `'Spa Pies'`, `'Diseño de Cejas'`, `'Pestañas Pelo a Pelo'`, `'Ondas & Peinados'`, etc. | Todas las categorías sugeridas usan `&` y Title Case. | Sentence case en español con conjunción `y` (`'Barba y afeitado'`, `'Spa de pies'`, `'Ondas y peinados'`, etc.). |
| `app/configuracion/precios/page.tsx:1291, 1334-1335, 1862-1863, 2657` | `Importar desde Catálogo Colombia`, placeholders `'Ej. Balayage Alta Precisión...'`, `'Catálogo de Insumos del Estudio'`, `Simulador de Rentabilidad en Vivo` | Los propios títulos y placeholders inducen Title Case inglés. | `Agregar desde el catálogo sugerido`, `'Ej. Balayage de alta precisión...'`, `'Insumos del estudio'`, `Simulador de ganancia por servicio` |
| `app/onboarding/page.tsx:458, 623, 682` | `Rentabilidad & Operaciones`, `Calibración Inicial Lista`, `Especialista Inicial y Comisión Saludable` | `&` inglés y Title Case en onboarding. | `Configuración inicial`, `Resumen inicial`, `Especialista principal y comisión` |
| `app/planes/confirmacion/page.tsx:226` | `Volver a Planes` | Title Case en botón secundario. | `Volver a planes` |
| `app/reportes/page.tsx:543, 860, 878, 955, 1005, 1074` | `Rentabilidad & Liquidación`, `Liquidación por Especialista`, `Corte de Liquidación`, `Pendiente por Pagar`, `Utilidad Estudio`, `Ranking de Rentabilidad por Servicio` | Pantalla completa en Title Case y `&`. | `Reportes y liquidación`, `Liquidación por especialista`, `Registrar pago de comisión`, `Pendiente por pagar`, `Ganancia del estudio`, `Rentabilidad por servicio` |
| `app/vitrina/page.tsx:295, 337, 351, 600, 631` | `Vitrina & Pedidos Web`, `Pedidos Web`, `Catálogo Tienda`, `'Ej. Shampoo Nutritivo Sin Sulfatos'` | `&` inglés + Title Case en pestañas y placeholders. | `Página pública y pedidos`, `Pedidos recibidos`, `Productos de tienda`, `'Ej. Kit de cuidado en casa'` |
| `components/cotizador/ListaPorCobrar.tsx:372, 519` | `Servicios por Cobrar`, `Utilidad Neta` | Title Case en encabezado y métrica. | `Servicios por cobrar`, `Ganancia neta` |
| `components/datos/TarjetaMadurezDatos.tsx:39, 42` | `Precisión Operativa · Solo Administración`, `Madurez de Datos de tu Negocio` | Calco de *Business Data Maturity*. | `Solo administración`, `Avance de configuración del estudio` |
| `lib/vitrina/cliente.ts:153` & `lib/vitrina/motor.ts:124-193` | `'Cuidado Capilar'`, `'Servicios de Barbería'`, `'Corte & Diseño'`, `'Alisados & Forma'`, `'Rizos & Textura'` | Categorías públicas en `/s/[slug]` con `&` y Title Case. | `'Cuidado en casa'`, `'Servicios de barbería'`, `'Corte y diseño'`, `'Alisados y forma'`, `'Rizos y textura'` |
| `lib/semilla-financiera.ts:54-114, 132-215` | `'Polvo Decolorante Profesional (Tarro 500g)'`, `'Mascarilla Reconstructora & Plex (Pote 500g)'`, `'Alisado Orgánico & Brillo Espejo'` | Insumos y servicios semilla en Title Case con `&` y unidades pegadas (`500g`). | Sentence case limpio con espacio antes de unidad (`'Polvo decolorante profesional (tarro 500 g)'`, `'Alisado orgánico y brillo espejo'`). |
| `lib/catalogos/referenciasMercadoColombia.ts:77, 82, 87` | `'Económico / Barrio'`, `'Estándar Consolidado'`, `'Premium / Boutique'` | Selector de segmento en Title Case. | `'Económico / barrio'`, `'Estándar consolidado'`, `'Premium / boutique'` |
| `lib/catalogos/catalogoMaestroColombia.ts:331-3216` (categorías) | 13 categorías con `&` y Title Case (`'Color & Mechas'`, `'Corte & Barba'`, `'Sistemas & Extensiones'`, `'Cejas & Mirada'`, etc.) | Ampersand anglosajón en todo el catálogo maestro de Colombia. | Reemplazar `&` por `y` y sentence case (`'Color y mechas'`, `'Corte y barba'`, `'Sistemas y extensiones'`, `'Cejas y mirada'`, etc.). |
| `lib/catalogos/catalogoMaestroColombia.ts:339-838` (`hair_studio`) | `'Baño de color / Matización...'`, `'Experiencia integral rizos (Corte + Definición)'` | Mayúsculas tras `/` o `(` en sustantivos comunes. | `'Baño de color y matización'`, `'Experiencia integral de rizos (corte y definición)'` |
| `lib/catalogos/catalogoMaestroColombia.ts:890-1229` (`barber_studio`) | `'Combo Corte + Barba + Cejas'`, `'Experiencia Signature (Corte + Ritual Barba + Facial)'` | Anglicismo `Signature` y mayúsculas en sustantivos comunes. | `'Combo corte, barba y cejas'`, `'Experiencia completa (corte, ritual de barba y facial)'` |
| `lib/catalogos/catalogoMaestroColombia.ts:1512-3380` (`nail_bar`, `spa_estetica`, `beauty_lounge`) | `'Nivelación con Base Rubber'`, `'Extensiones de pestañas Volumen Ruso'`, `'Paquete Grado / Quinceañera (Makeup + Peinado + Uñas)'` | Mezcla de `Makeup`, `Refresh`, `+` y mayúsculas a mitad de oración. | Sentence case natural en español (`'Nivelación con base rubber'`, `'Extensiones de pestañas volumen ruso'`, `'Paquete de grado o quinceañera (maquillaje, peinado y uñas)'`). |

---

### 2.4 Ruido visual y clichés de interfaz IA (Micro-UX)

#### A. *Eyebrows* en mayúsculas redundantes (`uppercase tracking-[0.08em]`) — 13 grupos

| Archivo:línea | Texto/Patrón actual | Por qué delata IA o genera fricción | Propuesta exacta de reemplazo |
| :--- | :--- | :--- | :--- |
| `app/agenda/page.tsx:705-707` | `Puente Operativo · Zona Horaria Bogotá (UTC-5)` arriba de `<h1>Agenda...</h1>` | Todo `h1` precedido por un micro-rótulo en mayúsculas es patrón clásico de plantilla IA. | Eliminar el `<p>` eyebrow; dejar `<h1>Agenda</h1>`. |
| `app/agenda/page.tsx:1228-1230` | Eyebrow `Reprogramar cita` arriba del nombre del cliente en modal | Invierte la jerarquía del modal sin aportar contexto nuevo. | Usar `<h3>Reprogramar cita</h3>` y subtítulo regular con cliente/servicio. |
| `app/clientas/page.tsx:193-195` | `Directorio CRM · Retención BI` arriba de `<h1>Clientes</h1>` | Repite con siglas lo que ya dice el título `Clientes`. | Eliminar eyebrow. |
| `app/clientas/nueva/page.tsx:101-103, 121-123, 200-202, 315-317` | 4 eyebrows seguidos (`CRM · Ficha Nueva`, `Identidad y WhatsApp`, `Guardarraíles Clínicos`, `Atención Personalizada`) | Cuatro bloques con idéntica estructura `EYEBROW + h2` en un formulario corto. | Eliminar los 4 eyebrows; dejar `<h2>` limpios (`Datos básicos`, `Salud y alergias`, `Notas`). |
| `app/clientas/[id]/page.tsx:113-115, 1100-1102` | `Trazabilidad Financiera & Servicios` y `Fichas Técnicas Previas` | Duplican exactamente el `h2` situado 2px debajo. | Eliminar ambos eyebrows. |
| `app/configuracion/page.tsx:495-497, 1303-1305` | `Ajustes · Administración del Estudio` arriba de `Configuración`; `Confirmación` en modal | `"Ajustes"` encima de `"Configuración"` es redundancia literal. | Eliminar ambos eyebrows. |
| `app/configuracion/precios/page.tsx:1217, 1457, 1750, 1857, 2223, 2410, 2656` | 7 eyebrows `uppercase tracking-[0.08em]` en la misma vista | Repetición mecánica `eyebrow + h2 + párrafo largo` en cada tarjeta. | Eliminar los 7 eyebrows y dejar solo los `h1`/`h2` directos. |
| `app/onboarding/page.tsx:457-459, 622-624` | `Rentabilidad & Operaciones` y `Calibración Inicial Lista` | Ruido verbal en un flujo de activación rápida. | Eliminar ambos eyebrows. |
| `app/planes/page.tsx:88-90, 145-147` & `confirmacion:264-266` | 3 cintillos en mayúsculas con `tracking-[0.08em]` | Exceso de cintillos promocionales sobre tablas comparativas. | Eliminar eyebrows superiores; dejar nota discreta de pago seguro al pie. |
| `app/reportes/page.tsx:539, 731, 856, 1070` | `Veli`, `Control de Consumo sin Báscula`, `Nómina & Productividad`, `Ingeniería de Menú` | Repiten el logo o re-etiquetan el `h2` inmediato. | Eliminar los 4 eyebrows. |
| `app/vitrina/page.tsx:291-293` | `Canal Digital · Conversión por WhatsApp` | Lenguaje de agencia de marketing, no de operación diaria. | Eliminar eyebrow. |
| `components/cotizador/ListaPorCobrar.tsx:338-340, 366-370` | `Cierre Financiero en 1 Toque` y `Cola Operativa de ...` | Ruido innecesario en el flujo de caja. | Eliminar ambos eyebrows. |
| `components/datos/TarjetaGuiaMedicionVertical.tsx:37` & `TarjetaMadurezDatos.tsx:38` | `Guía práctica · ...` y `Precisión Operativa · Solo Administración` | Repetición del molde `eyebrow + título` en componentes auxiliares. | Eliminar eyebrows. |

#### B. Píldoras y badges repetitivos sin valor semántico — 9 hallazgos

| Archivo:línea | Texto/Patrón actual | Por qué delata IA o genera fricción | Propuesta exacta de reemplazo |
| :--- | :--- | :--- | :--- |
| `app/auth/login/page.tsx:46-50` | Píldora `Sin Báscula` flotando en la esquina derecha del login | Etiqueta desconectada en una pantalla de autenticación; confunde a verticales no capilares. | Eliminar la píldora por completo. |
| `app/auth/recuperar/page.tsx:49-51` & `reset-password/page.tsx:70-72` | Píldoras `Recuperación` y `Nueva clave` arriba del `<h1>` | Repiten el título principal que aparece inmediatamente debajo. | Eliminar ambas píldoras. |
| `app/page.tsx:1360` | Badge `Express` en botón de alta rápida de cliente | Adorno innecesario cuando el botón ya dice `+ Nuevo cliente rápido`. | Eliminar badge `Express`. |
| `app/page.tsx:1511-1524` | Píldora `Servicio` repetida en **cada tarjeta** de la grilla de servicios | En un menú de 15–30 servicios, ver 30 píldoras idénticas que dicen `"Servicio"` dentro del bloque `"Servicio"` genera ruido extremo. | Omitir píldora en servicios estándar; mostrar chip discreto solo cuando requiera mezcla/fórmula. |
| `app/page.tsx:1895-1897` | Píldora `PRECIO PÚBLICO SUGERIDO` en cabecera del ticket | Compite con el monto principal en pesos. | Etiqueta simple sin borde de píldora: `Total sugerido`. |
| `app/page.tsx:2024-2026` & `2122-2124` | Píldoras grises `Mezcla en silla` y `Por atención` | Repiten el subtítulo contiguo sin acción ni estado. | Eliminar ambas píldoras. |
| `app/page.tsx:2200-2201` | Sello verde fijo `'Rentabilidad saludable'` en la mayoría de servicios | Viola `AGENTS.md` §2 (*semánticos exclusivos para estado real, jamás decoración*): si todo está verde siempre, pierde señal. | Mostrar alerta ámbar (`#B45309`) **solo** cuando el margen sea `< 30 %`; en estado normal mostrar únicamente `Margen neto: XX %`. |
| `app/configuracion/page.tsx:539-542` & `precios/page.tsx:2353-2361` | Píldora verde `Activa` en perfil propio y `Activo` repetida en cada especialista | Cuando 8 especialistas están activos, 8 píldoras verdes saturan la lista; solo la excepción (`Inactivo`) amerita badge. | En perfil mostrar el rol (`Titular`, `Administración`, `Especialista`); en equipo mostrar badge gris `'Inactivo'` solo si `!est.activo`. |
| `app/onboarding/page.tsx:629-631` & `ListaPorCobrar.tsx:376-378` | Píldoras `Margen real` y `Congela insumos y comisión` | Eslogan comercial o nota técnica disfrazada de badge de estado. | Eliminar ambas píldoras. |

#### C. Bloques oscuros invertidos (`bg-[#111111] text-white`) y adornos verbales — 10 hallazgos

| Archivo:línea | Texto/Patrón actual | Por qué delata IA o genera fricción | Propuesta exacta de reemplazo |
| :--- | :--- | :--- | :--- |
| `app/configuracion/precios/page.tsx:2653-2820` | Bloque completo `Simulador de Rentabilidad en Vivo` en `bg-[#111111] text-white` (`bg-[#18181B]`) | Rompe la **Base Neutra Veli (100% blanca y neutra)** creando una sección entera en modo oscuro. | Superficie blanca `bg-white border border-[#E4E4E7] text-[#111111]` con controles en `#FAFAFA` / `#F4F4F5`. |
| `app/reportes/page.tsx:656` | Tarjeta KPI 3 (`Utilidad Neta Real`) en negro sólido `bg-[#111111] text-white` | Cliché Bento/IA de pintar la 3.ª tarjeta en negro; rompe la paridad visual de las métricas contables. | Tarjeta blanca `bg-white border border-[#E4E4E7]` con énfasis tipográfico y badge semántico discreto. |
| `app/page.tsx:1888` | Cabecera negra pesada `bg-[#111111] text-white p-6` en el resumen derecho | Compite visualmente con el CTA primario `#111111` al pie del mismo panel. | Cabecera neutra `bg-[#FAFAFA] border-b border-[#E4E4E7] text-[#111111]`, reservando `#111111` al botón de acción principal. |
| `app/clientas/[id]/page.tsx:258` | Tarjeta comparativa de evolución en `bg-[#111111] text-white` | Mancha negra innecesaria en una ficha clínica blanca. | `bg-white border border-[#E4E4E7] text-[#111111]`. |
| `app/clientas/[id]/page.tsx:518` | Skeleton de carga `h-56 rounded-xl bg-[#111111] animate-pulse` | Parpadeo negro intenso sobre fondo `#FAFAFA` durante la carga. | Skeleton neutro `bg-[#F4F4F5] border border-[#E4E4E7] animate-pulse`. |
| `app/planes/page.tsx:173` | Tarjeta del Plan Salón completa en `bg-[#111111] text-white` | Dificulta comparar beneficios línea a línea contra los otros dos planes blancos. | `bg-white border-2 border-[#111111] text-[#111111]` con badge superior `Más elegido` y CTA `#111111`. |
| `app/configuracion/page.tsx:1055` | `{profile ? \`· sesión activa como ${profile.nombre} ·\` : '· sesión activa ·'}` | Puntos medios decorativos simétricos `· ... ·` en minúsculas al pie de página. | `Sesión iniciada como ${profile.nombre}` (sin puntos laterales). |
| `lib/pdfGenerator.ts:205, 598, 937` | `` `· ${APP_HOST} · ${folio} · página ${pageNum}... ·` `` | Adorno `·` inicial y final en pies de página del PDF. | `${APP_HOST} · ${folio} · Página ${pageNum}` (sin puntos exteriores). |
| `lib/datos/culturaDatos.ts:8` (`onboarding:640`, `precios:1807`, `reportes:830`) | `'Cada dato cuenta. Lo que mides, lo puedes comprender. Lo que comprendes, lo puedes mejorar.'` | Cita motivacional tipo libro de autoayuda empresarial repetida en **3 pantallas operativas**. | Eliminar el bloque de cita motivacional en las 3 pantallas. |
| `app/planes/page.tsx:148-156` | Párrafo previo que recita los 3 planes y sus precios justo encima de las 3 tarjetas | Duplicación textual íntegra de lo que muestran las tarjetas a continuación. | Eliminar ese párrafo introductorio. |

---

### 2.5 Restos de género femenino (`clienta`, `activas`), marca vieja (`Velli`) y sesgo capilar transversal — 31 hallazgos

| Archivo:línea | Texto/Patrón actual | Por qué delata IA o genera fricción | Propuesta exacta de reemplazo |
| :--- | :--- | :--- | :--- |
| `components/clienta/HistorialTimeline.tsx:36` | `'🌿 *Velli — Diagnóstico Capilar*'` | Envía a WhatsApp el nombre antiguo **`Velli`** (con doble `l`). | `'*Veli · Resumen de atención*'` (o nombre comercial del estudio). |
| `lib/pdfGenerator.ts:278, 856, 945` | Marca `'Velli · Pro'`, sección `'Estilista'` y archivo `Velli-${clienta.nombre}...pdf` | Conserva marca retirada `Velli` y término no neutro `Estilista` en PDFs descargados. | `'Veli'`, `'Especialista'` y `Veli-${clienta.nombre}...pdf`. |
| `public/manifest.json:2-8` & `public/offline.html:6, 36` | `"Velli Business Intelligence"` y `"Velli Pro"` | Archivos PWA/offline servidos con marca retirada y colores antiguos. | Eliminar `public/manifest.json` duplicado (ya existe `app/manifest.ts`) y actualizar `public/offline.html` a `Veli` Base Neutra. |
| `app/configuracion/page.tsx:394, 404` | `'...debe contener clientas y consultas.'` / `` `Importadas ${...} clientas...` `` | Femenino `clientas` en validación y toast de respaldo (viola `AGENTS.md` §2). | `'El archivo no contiene una copia válida.'` / `` `Se restauraron ${...} clientes y ${...} registros.` `` |
| `app/configuracion/page.tsx:983, 1001` | `sub="Cómo cuidamos los datos de tus clientas"` / `sub="Lo firma cada clienta en su ficha antes de decolorar"` | Femenino `clientas`/`clienta` y sesgo exclusivo a `decolorar` en vista transversal. | `sub="Cómo protegemos la información de tus clientes"` / `sub="Autorización previa para procedimientos técnicos o químicos"`. |
| `components/clienta/HistorialTimeline.tsx:261` | `'¿Cómo quedó tu clienta?'` | Femenino `clienta`. | `'Satisfacción del cliente'` |
| `components/clienta/SeguridadLegal.tsx:179, 315, 372` | `'...deriva a la clienta...'`, `'Nueva en color'`, `'...de esta clienta...'` | Tres cadenas en femenino dentro del bloque legal del perfil. | `'...sugiere valoración médica al cliente...'`, `'Primera vez en color'`, `'...para este cliente...'` |
| `components/legal/ModalFirmaConsentimiento.tsx:71, 93, 113` | `'El texto definitivo lo entrega la asesora legal.'`, `'...de la clienta...'`, `'La clienta declara...'` | Nota interna de borrador olvidada + femenino `la clienta` en firma digital. | Retirar la frase de asesora legal y usar `'Nombre completo del cliente (firma digital) *'` / `'El cliente declara haber leído y aceptado...'`. |
| `lib/consentimientos.ts:129` | `'Escribe el nombre completo de la clienta (firma digital).'` | Mensaje de validación en femenino. | `'Escribe el nombre completo del cliente para firmar.'` |
| `components/vitrina/VitrinaPublicaClient.tsx:940` | `'No hay especialistas activas para agendar en línea en este momento.'` | Femenino `activas` en `/s/[slug]` (rompe en barberías y equipos mixtos). | `'No hay especialistas disponibles para agendar en línea en este momento.'` |
| `app/api/public/appointments/route.ts:277, 308` | `'Selecciona una especialista válida'` / `'La especialista seleccionada no está disponible'` | Respuestas públicas en femenino en reservas de `/s/[slug]`. | `'Selecciona un especialista válido.'` / `'El especialista seleccionado no está disponible en ese horario.'` |
| `lib/errors.ts:18` | `'Llegaste al límite de 50 clientas del plan Básico. Pasa a Pro para clientas ilimitadas.'` | Femenino `clientas` x2 + planes obsoletos (`Básico`/`Pro` fueron reemplazados por `Estudio`/`Salón`/`Corporativo`). | `'Alcanzaste el límite de clientes de tu plan actual. Cambia al plan Salón para clientes ilimitados.'` |
| `lib/db.ts:675`, `lib/color/reglas.ts:249`, `lib/color/calculadora.ts:44`, `lib/diagnosticEngine.ts:4` | `'Clienta'`, `'la clienta'`, `'clienta nueva'`, `'Tu estilista'` | Restos femeninos/no neutros en helpers de datos y motor técnico. | `'Cliente'`, `'el cliente'`, `'primera vez en color'`, `'Tu especialista'`. |
| `app/auth/login/page.tsx:57` | `'Control operativo en silla, agenda conectada y rentabilidad real por servicio.'` | Sesga el login general a `'en silla'` antes de conocer la vertical. | `'Agenda en línea, cotizaciones claras y control real de ganancias por servicio.'` |
| `app/agenda/page.tsx:88, 867, 985` | `'En silla'`, `'abrir en silla'`, `'Agendar cita en salón'` | Estados y modales fijos en `silla`/`salón` incluso para `spa_estetica` o `nail_bar`. | Usar `'En atención'` (o dinámico por `etiquetaWorkspace.shortLabel`) y `'Nueva cita'`. |
| `app/configuracion/page.tsx:368, 371, 409, 520, 564, 614, 998-1009, 1065` | 6 textos fijos con `salón`, mención a `"cámara en alopecia"` y `"Los diagnósticos sin guardar..."` | Sesgo capilar + alusión a cámara retirada (`AGENTS.md` §3) en ajustes generales. | Unificar a `estudio`, ocultar textos de cámara retirada y usar `'Los cambios sin guardar se perderán.'`. |
| `app/vitrina/page.tsx:80, 157, 600, 631, 779`, `app/s/[slug]/page.tsx:101` & `VitrinaPublicaClient.tsx:901` | Categoría default `'Cuidado Capilar'`, ejemplos de `'shampoos'` y texto `'en el salón'` | Tienda y vitrina pública redactadas como si solo vendieran champús en un salón. | Usar `'Cuidado en casa'`, ejemplos transversales por vertical y `'en el estudio'`. |
| `app/planes/page.tsx:95` & `confirmacion/page.tsx:240` | `'...cotización exacta en silla...'` / `'...las métricas de tu salón...'` | Sesgo capilar en facturación transversal. | `'...cotizaciones rápidas...'` / `'...los datos de tu estudio...'`. |

---

## 3. Hallazgos Técnicos y de QA Post-Ola C2

### 3.1 Coherencia SQL ↔ Frontend/APIs y Seguridad RBAC (13 hallazgos)

1. **`[QA-01 · Crítico]` Verificación de disponibilidad de `slug` ciega por RLS (`lib/organizations/index.ts:349-363`):**
   - `organizations_select_member` (`supabase/migration-multitenant-rbac.sql:621-623`) solo permite leer organizaciones propias. Al consultar `organizations` desde el cliente en `app/configuracion/page.tsx:193-202`, cualquier `slug` ocupado por otro estudio devuelve `0` filas y se marca falsamente como `"Disponible"`, fallando recién al guardar con error `23505`.
   - **Solución:** Exponer una función RPC `SECURITY DEFINER` mínima `public.verificar_slug_disponible(p_slug text, p_exclude_org_id uuid)` que retorne únicamente `boolean`.

2. **`[QA-02 · Crítico]` Orden divergente al resolver la organización activa (`SQL` vs `TS`):**
   - `suscripcion_efectiva` (`supabase/migration-ola-c2-blindaje.sql:571-578`) y los triggers multi-tenant priorizan rol (`owner` → `manager` → `specialist`, luego `created_at ASC`), mientras `obtenerMembresiaActiva` (`lib/organizations/index.ts:35-45`) ordena únicamente por `created_at ASC`. Si una cuenta fue primero `specialist` en Estudio A y luego creó Estudio B como `owner`, la UI carga A mientras SQL valida suscripción sobre B.

3. **`[QA-03 · Crítico]` Puente Agenda → Silla pierde `appointmentId` cuando cotiza un `specialist` (`app/page.tsx:1080-1096`):**
   - Para `specialist`, `crearCotizacionOperativaSilla` invoca la RPC `public.crear_cotizacion_operativa_silla` (`migration-multitenant-rbac.sql:1425-1531`), que no persiste `appointmentId` dentro de `perfil_extendido`/`formula`. Como el cobro lo ejecuta luego `owner` o `manager` en otro dispositivo, `obtenerAppointmentIdDeCotizacion` (`lib/cotizador/db.ts:1767`) retorna `null` y la cita jamás pasa a `'completed'`.

4. **`[QA-04 · Crítico]` Ficha `/clientas/[id]` sin historial comercial y con borrado falso para `specialist` (`app/clientas/[id]/page.tsx:387, 420, 604-611`):**
   - Llama `listarCotizacionesPorClienta` (`SELECT * FROM cotizaciones`, restringida a `owner`/`manager`), devolviendo `[]` para `specialist` en vez de consultar la vista segura sin costos internos.
   - Además muestra el botón eliminar cliente a `specialist`; PostgREST aplica RLS (`0` filas borradas, `error: null`) y la UI dispara el toast falso `"eliminado"`.

5. **`[QA-05 · Crítico]` Éxito falso al confirmar cotización vencida o fallida en `/c/[token]` (`components/cotizador/ConfirmacionPublicaCotizacion.tsx:40-56`):**
   - Ejecuta `await fetch('/api/cotizaciones/.../aceptar')` sin verificar `res.ok` y llama `setConfirmado(true)` incondicionalmente incluso ante `404`, `409` (expirada/anulada), `429` o `500`.

6. **`[QA-06 · Crítico]` Caché global de módulo en `VelvetTopHeader` no se limpia al cerrar sesión (`components/v2/VelvetTopHeader.tsx:32-34`):**
   - `rolOrganizacionCacheado`, `slugOrganizacionCacheado` y `verticalOrganizacionCacheada` persisten en memoria JS tras `signOut()` + `router.push('/auth/login')`, filtrando rol, pestañas y enlace `/s/<slug>` entre cuentas en el mismo navegador.

7. **`[QA-07 · Alto]` `POST /api/public/appointments` permite reservar en el pasado o fuera de horario por defecto (`app/api/public/appointments/route.ts:313-362`):**
   - No valida `startUtc > new Date()` ni aplica el horario por defecto (`09:00–19:00` lun–sáb, domingo cerrado) cuando el estudio aún no ha guardado filas en `specialist_schedules`, permitiendo reservas por POST en fechas pasadas o domingos de madrugada.

8. **`[QA-08 · Alto]` Redirección de `manager` nuevo a `/onboarding` pisa la configuración del estudio (`app/page.tsx:345`):**
   - Si un `manager` invitado tiene `onboarding_completed = false`, `/` lo envía a `/onboarding`, donde puede sobrescribir nombre, ciudad, WhatsApp y `vertical` de la organización del `owner`. Solo `owner` debe ejecutar `/onboarding`.

9. **`[QA-09 · Alto]` Capacidades de Ola C2 sin conexión completa en UI (`cotizacion_ajustes`, `movimientos_compra_insumos`, `resumen_utilidad_neta_org`):**
   - `corregirCobroCotizacion` / `registrarAjusteCotizacion` (`lib/cotizador/db.ts:2060, 2111`) no tienen botón ni modal en UI para ajustar un cobro cerrado.
   - `app/clientas/[id]/page.tsx:135-138` y `app/reportes/page.tsx:505-507` suman `precioCobrado` sin netear `cotizacion_ajustes`.
   - `listarMovimientosCompraInsumos` (`lib/cotizador/db.ts:1028`) y la RPC `resumen_utilidad_neta_org` tienen `0` llamadas en la app.

10. **`[QA-10 · Alto]` Colisión `23505` en `estilistas.member_id` y falta de preselección en `/` (`app/configuracion/precios/page.tsx:2247-2258` y `app/page.tsx:428-437`):**
    - El selector `"Cuenta de acceso"` no deshabilita usuarios ya vinculados a otro especialista activo (`uq_estilistas_org_member_activo`), ni limita `telefono` a `maxLength={32}`. En `/`, cuando entra un `specialist`, no se autoselecciona su perfil vinculado.

11. **`[QA-11 · Medio]` Sanitización incompleta de `accent_color` heredado (`#E8CFC8`):**
    - `brand_settings` conserva filas antiguas con `accent_color = '#E8CFC8'`; falta incluirlo en `COLORES_MARCA_PROHIBIDOS`, validar en vivo el input de color secundario en `app/configuracion/page.tsx:768-774` y usar `normalizarHexVelvet` en `lib/cotizador/whatsapp.ts:122-125` y `lib/pdfGenerator.ts:135`.

12. **`[QA-12 · Medio]` `/c/[token]` no renderiza `brand_settings.logo_url` (`app/c/[token]/page.tsx:124-127, 249-254`):**
    - Aunque `obtener_cotizacion_publica` ya proyecta `logo_url`, el comprobante público sigue mostrando únicamente la inicial en texto.

13. **`[QA-13 · Medio]` Race condition y salto de guardarraíl clínico al pulsar `"Abrir en silla"` (`app/agenda/page.tsx:305-310`):**
    - Dispara `actualizarEstadoAppointment(cita.id, 'in_chair').catch(() => {})` sin `await` antes de `router.push` y permite pasar citas `'pending'` directo a `'in_chair'` sin validar parche de sensibilidad 48h ni consentimiento químico.

---

### 3.2 Responsive `390px`, Micro-bugs Funcionales e Higiene Visual/Código (19 hallazgos)

14. **`[QA-14]` Truncamiento crítico de inputs en `/` (`app/page.tsx:1289, 1366-1381`):** Un `sm:grid-cols-2` anidado dentro de otro `sm:grid-cols-2` en `lg:col-span-7` deja ~135px útiles y corta `placeholder="Nombre del cliente (opcional)"` como `"Nombre del cliente (op..."`. Pasar los campos de cliente rápido a pila vertical o ancho completo con `min-w-0` y placeholder corto (`"Nombre (opcional)"`).
15. **`[QA-15]` Compresión móvil en `390px` en `/` (`app/page.tsx:1555, 1637, 1705, 1889, 1971`):** `grid-cols-4` en Longitud y Canas (~52px/celda), `grid-cols-3` en Porosidad, `grid-cols-7` en Ajuste Comercial (~37px `< 44px`) y cabecera de ticket sin `flex-wrap`. Cambiar a `grid-cols-2 sm:grid-cols-4`, `flex-wrap` y botones `min-h-[44px]`.
16. **`[QA-16]` Tope de 6 clientes y ausencia de buscador de servicios en `/` (`app/page.tsx:1305, 1453`):** `todasClientas.slice(0, 6)` impide atender al cliente #7+ desde `/`, y el grid de servicios carece de búsqueda por nombre/categoría.
17. **`[QA-17]` Etiquetas fijas engañosas en cálculos de `/` (`app/page.tsx:937, 2073, 2158`):** Muestra fijo `"Peróxido / activador ($32/ml)"` y `"sobre base libre de química/insumos"` aunque el producto o la regla de comisión configurada sean distintos.
18. **`[QA-18]` Cita manual con cliente sin teléfono falla con mensaje confuso en `/agenda` (`app/agenda/page.tsx:472-479, 505, 1008-1010`):** Permite enviar `customer_phone = ''` cuando el cliente guardado no tenía teléfono y muestra `"verifica horario o cruce de citas"` al chocar con el `CHECK` SQL.
19. **`[QA-19]` Vista semanal comprimida y `<select>` sin búsqueda en `/agenda` (`app/agenda/page.tsx:892, 1002-1021`):** `md:grid-cols-7` deja ~92px por día en `768px` y apila 7 cajas vacías en `390px`.
20. **`[QA-20]` Botón `"Ordenar"` duplicado y búsqueda sin teléfono en `/clientas` (`app/clientas/page.tsx:89, 263-275, 466-472`):** Dos botones idénticos abren el mismo modal de ordenamiento y el buscador ignora `c.telefono`.
21. **`[QA-21]` Campo `edad` imposible de limpiar y pestaña `Galería` muerta en `/clientas/[id]` (`app/clientas/[id]/page.tsx:224-253, 467, 893`):** `Number(editData.edad) || clienta.edad` impide borrar una edad errónea, y `Galería` quedó sin carga de fotos en todas las verticales (ocultar si `fotos.length === 0`).
22. **`[QA-22]` Truncamiento `sm:grid-cols-4` y borrado sin confirmación en `/vitrina` (`app/vitrina/page.tsx:268-277, 693-720, 811`):** `"Precio COP variante (opc.)"` se corta y el botón papelera ejecuta `DELETE` inmediato sin confirmación.
23. **`[QA-23]` Cobros sin especialista asignado atrapados en `"Pendiente por Pagar"` en `/reportes` (`app/reportes/page.tsx:954-969, 1020`):** El grupo `__sin_asignar__` muestra badge ámbar de deuda pendiente pero oculta el botón de liquidar sin explicar que corresponde a ingreso directo del titular.
24. **`[QA-24]` Botones `"Cancelar"` que no revierten cambios y borrado masivo sin bloqueo en `/configuracion` (`app/configuracion/page.tsx:286-293, 418-428, 473-476, 586`):** Cancelar perfil o marca deja los inputs sucios, subir logo reemplaza el archivo en Storage antes de pulsar Guardar, `"Borrar todos los datos"` no deshabilita el botón mientras borra, y `headerSalon` lee `profile.nombreSalon` en vez del estudio activo.
25. **`[QA-25]` Mutación accidental de `verticalOrg` en memoria en `/configuracion/precios` (`app/configuracion/precios/page.tsx:885, 1310`):** Explorar otra vertical dentro del modal `SelectorCatalogoColombia` cambia la vertical de toda la pantalla actual sin guardarla en DB.
26. **`[QA-26]` Header sin props en `/planes` y pantalla blanca en `/planes/confirmacion` (`app/planes/page.tsx:83`, `confirmacion/page.tsx:280`):** Pasar contexto al header y skeleton neutro al `<Suspense fallback={...}>`.
27. **`[QA-27]` Controles `< 44px` (`h-10`) en `/auth/*` (`login:73, 89, 108`, `registro:171-244`, `recuperar:88, 102`, `reset-password:125, 139, 160`):** Subir a `min-h-[44px]` (`h-11`) para ergonomía táctil móvil.
28. **`[QA-28]` Documentos `/legal/privacidad` y `/legal/terminos` desalineados con producto real (`privacidad:44, 80-92`, `terminos:36, 83-92`):** Retirar menciones a análisis fotográfico con IA retirada (`AGENTS.md` §3).
29. **`[QA-29]` Ícono `Scissors` (tijeras) fijo en las 5 verticales (`VelvetTopHeader.tsx:12, 86, 400` y `app/clientas/[id]/page.tsx:868`):** En `nail_bar`, `spa_estetica` y `beauty_lounge` se muestran tijeras junto a `"Mesa"`, `"Cabina"` y `"Estación"`. Mapear ícono por vertical (`Scissors` en `hair_studio`/`barber_studio`, `Sparkles` o `Palette`/`Wand2` en `nail_bar`/`beauty_lounge`, `Flower2`/`HeartHandshake` en `spa_estetica`, o un ícono universal `ReceiptText`/`Calculator` para Cotizador/Atención).
30. **`[QA-30]` Activos estáticos con `#3B0D1E` y `#FAF7F5` prohibidos (`app/icon.svg`, `public/icons/favicon.svg`, `public/icons/icon-master.svg`, `public/manifest.json`, `public/offline.html`):** Actualizar SVGs y `offline.html` a `#111111` / `#FFFFFF` / `#FAFAFA` y eliminar `public/manifest.json` duplicado.
31. **`[QA-31]` Sombras ciruela `rgba(59, 13, 30, ...)` y radios no estándar en primitivas (`components/v2/{Btn,Chip,SettingsIconButton,Input}.tsx`, `components/ui/Modal.tsx`, `HistorialTimeline.tsx`, `SeguridadLegal.tsx`):** Limpiar todas las sombras heredadas y alinear radios a `12px` paneles / `8px` controles (`AGENTS.md` §2).
32. **`[QA-32]` Archivos huérfanos, exports sin uso y 16 monolitos `> 600` líneas:**
    - **Huérfanos confirmados (`0` importadores):** `lib/haptics.ts` (`47` LOC), `lib/sentry.ts` (`17` LOC), `analyzeLimiter` en `lib/api/rateLimit.ts:30`, `uploadFotos` en `lib/storage.ts:68`, `WIZARD_INITIAL_DATA` en `lib/types.ts:257`, y 16 funciones antiguas en `lib/db.ts`.
    - **Monolitos `> 600` líneas a modularizar en Ola D2 / refactor dedicado:**
      1. `lib/catalogos/catalogoMaestroColombia.ts` (`3,480` LOC) → dividir por vertical bajo `lib/catalogos/verticales/*`.
      2. `app/configuracion/precios/page.tsx` (`2,923` LOC) → separar en `TabServiciosPlantilla`, `TabInsumos`, `TabEquipoComisiones` y hook de estado.
      3. `lib/cotizador/db.ts` (`2,511` LOC) → separar en `plantillas.ts`, `inventario.ts`, `equipoComisiones.ts`, `cotizaciones.ts` y `ajustesNomina.ts` manteniendo barril compatible.
      4. `app/page.tsx` (`2,262` LOC) → separar en `SelectorClienteEspecialista`, `CatalogoServiciosFilterGrid`, `PanelVariablesServicio`, `PanelDosificacion` y `TicketResumenCobro`.
      5. `app/agenda/page.tsx` (`1,570` LOC), 6. `app/configuracion/page.tsx` (`1,340` LOC), 7. `components/vitrina/VitrinaPublicaClient.tsx` (`1,263` LOC), 8. `app/reportes/page.tsx` (`1,147` LOC), 9. `app/clientas/[id]/page.tsx` (`1,146` LOC), 10. `lib/pdfGenerator.ts` (`952` LOC — cargar `jspdf` con `import()` dinámico), 11. `app/vitrina/page.tsx` (`884` LOC), 12. `lib/db.ts` (`875` LOC), 13. `app/onboarding/page.tsx` (`753` LOC), 14. `components/cotizador/ListaPorCobrar.tsx` (`695` LOC), 15. `components/catalogos/SelectorCatalogoColombia.tsx` (`677` LOC), 16. `lib/vitrina/motor.ts` (`661` LOC).

---

## 4. Propuesta de Arquitectura de Información y Ubicación de Funcionalidades

### 4.1 Tabla comparativa · Ubicación actual vs. Ubicación recomendada

| Funcionalidad | Ubicación actual (`archivo:línea`) | Problema UX | Ubicación recomendada | Impacto |
| :--- | :--- | :--- | :--- | :--- |
| **CTA superior global (`Abrir silla` ↔ `Agenda`)** | `VelvetTopHeader.tsx:389-404` | Cambia de etiqueta y ruta según estés o no en `/` y duplica ítems del sidebar, rompiendo la memoria espacial. | **Top Bar contextual por pantalla**: muestra la acción primaria propia de la vista activa (`+ Nueva cita` en Agenda, `+ Nuevo cliente` en Clientes, `Por cobrar (N)` en Atención). | **Alto** |
| **Botón global `Mi vitrina ↗`** | `VelvetTopHeader.tsx:377-387` + `vitrina/page.tsx:310` + `configuracion/page.tsx:897` | Cuádruple acceso concurrente; dentro de `/vitrina` aparecen dos botones externos a 60px de distancia. | Mostrar **únicamente en el `PageHeader` de `/vitrina`** (copiar URL + abrir página pública) y en el menú móvil `Más`. | **Medio** |
| **Navegación móvil (`390px`)** | `VelvetTopHeader.tsx:413-446` | Apila 6 tabs en `10px` y **oculta `Calibración $`** por `.slice(0, 5)`, dejando servicios/equipo inaccesibles desde la barra móvil. | **4 tabs operativos + botón `Más` (Bottom Sheet)** para `owner`/`manager` (`Atención`, `Agenda`, `Clientes`, `Finanzas`, `Más`); **4 tabs** para `specialist` (`Atención`, `Agenda`, `Clientes`, `Cuenta`). | **Crítico** |
| **Selección de cliente al atender** | `app/page.tsx:1305-1363` | Corta la lista en `todasClientas.slice(0, 6)` sin buscador; imposible elegir al cliente #7+. | **Combobox buscable en vivo** (nombre o WhatsApp) + 4 chips recientes + alta rápida colapsable en `/`. | **Crítico** |
| **Selección de servicio al atender** | `app/page.tsx:1452-1528` | Cuadrícula plana sin búsqueda ni categorías; genera más de `1.400px` de scroll con 15–40 servicios. | **`FilterBar` compacta** (buscador + píldoras de categoría) + filas/tarjetas densas sin badge repetido `Servicio` en `/`. | **Alto** |
| **Variables y alertas clínicas** | `app/page.tsx:1533-1880` | Se muestran completas en `hair_studio` aunque el servicio elegido sea un corte fijo sin química. | **Renderizado condicional** solo si el servicio tiene variables/mezcla activa + alertas clínicas en acordeón auto-abierto solo ante riesgo real. | **Alto** |
| **Resumen y cobro de atención** | `app/page.tsx:1886-2242` + `ListaPorCobrar.tsx:579` | Cobrar a un cliente presente exige 2 pasos (`Pasar a Por Cobrar` → ir a pestaña → `Cobrado`); en `390px` el total queda oculto al fondo. | **Panel derecho blanco sticky** (`1440px`) + **ActionBar inferior fija** (`390px`) con CTA directo `Cobrar ahora` (`owner`/`manager`), `Guardar en por cobrar` y `Enviar por WhatsApp`. | **Crítico** |
| **Servicios, Insumos, Equipo y Comisiones** | `app/configuracion/precios/page.tsx` (`Calibración $`) | Escondido bajo `/configuracion/precios`, oculto en móvil, mezcla 4 dominios y duplica el selector de servicios en 2 pestañas. | Módulo primario **Catálogo y equipo** en sidebar (manteniendo compatibilidad de ruta o redirección limpia) con 3 pestañas claras: `Servicios` (tarifa + receta unificadas), `Insumos` (con historial de compras) y `Equipo y comisiones`. | **Crítico** |
| **Horarios de especialistas** | `app/agenda/page.tsx:715, 1343-1422` | Separado de la ficha donde se crea el especialista y se vincula su usuario. | Integrar acceso/edición de horarios dentro de **Catálogo y equipo → Equipo**, conservando el atajo rápido en `/agenda`. | **Medio** |
| **Botón engranaje en Clientes** | `app/clientas/page.tsx:211` (`SettingsIconButton.tsx`) | Duplica `Configuración` solo en esa ruta y conserva sombra heredada `rgba(59,13,30,0.05)`. | **Eliminar** de `/clientas` (ya vive en Sidebar y navegación móvil). | **Bajo** |
| **Identidad de marca y `/s/[slug]`** | `app/configuracion/page.tsx:620-837` (`Tu marca`) | Divorciado de `/vitrina`, obligando a saltar entre dos rutas para configurar el mismo canal público. | Unificar en **`/vitrina` → pestaña `Marca y enlace`** (`Pedidos`, `Tienda`, `Marca y enlace`), dejando `/configuracion` solo para cuenta, estudio, seguridad y facturación. | **Alto** |
| **Planes y suscripción Bold** | Pie de sidebar `VelvetTopHeader.tsx:310-327` + `/planes` + `/configuracion:906` | Ocupa un espacio fijo diario en navegación además del banner y Ajustes. | Consolidar bajo **Configuración → Plan y facturación** (exclusivo `owner`) + `SubscriptionBanner` automático solo cuando falten `<= 5` días o esté vencido. | **Medio** |
| **Guía práctica de medición** | `TarjetaGuiaMedicionVertical.tsx` en `precios/page.tsx:1274` | Usa `useState(false)` sin `localStorage`: vuelve a empujar hacia abajo los formularios en cada visita. | **Persistir cierre en `localStorage`** y dejar botón discreto `Guía de medición` en `PageHeader` que abra un `ResponsiveDrawer` bajo demanda. | **Medio** |
| **Madurez de datos del estudio** | `TarjetaMadurezDatos.tsx` en `app/reportes/page.tsx:693` | Ocupa ~420px fijos entre los KPIs y la Liquidación de Nómina todos los días. | Mostrar **chip compacto `Datos: XX %`** en el header de Finanzas y mover la tarjeta completa a una pestaña secundaria **`Avance de datos`**. | **Alto** |
| **Reportes, Nómina y Ledger de Ajustes/Compras** | `app/reportes/page.tsx:594-1142` | Scroll largo único; entierra Nómina al fondo y deja sin UI los ajustes compensatorios (`cotizacion_ajustes`) y compras (`movimientos_compra_insumos`). | **4 `StatCard` blancas arriba + 4 pestañas** para lectura en 10s: `1. Rentabilidad por servicio`, `2. Liquidación de equipo`, `3. Ajustes y compras` (con acción `Ajustar cobro`), `4. Avance de datos`. | **Alto** |
| **Vistas públicas `/s/[slug]` y `/c/[token]`** | `VitrinaPublicaClient.tsx` y `app/c/[token]/page.tsx` | Sólidas en privacidad; `/c/[token]` aún no muestra `logo_url`, ignora `!res.ok` al confirmar y mezcla radios `12px` en botones. | Renderizar `logo_url`, validar `res.ok` y estandarizar controles a `rounded-lg` (`8px`). | **Medio** |

---

### 4.2 Mapa de navegación propuesto (Desktop `1440px` y Móvil `390px`)

#### Desktop (`1440px`) · Sidebar Izquierdo (`240px` expandido / `72px` compacto) + Top Bar Contextual (`56px`)
```text
SIDEBAR IZQUIERDO
├── Identidad del Estudio (Logo Veli + Nombre comercial + Ciudad + Badge discreto de Plan)
├── Operación diaria
│   ├── 1. Atención          [/]                        (owner, manager, specialist) · Badge: N por cobrar
│   ├── 2. Agenda            [/agenda]                  (owner, manager, specialist)
│   └── 3. Clientes          [/clientas]                (owner, manager, specialist)
├── Gestión del negocio
│   ├── 4. Catálogo y equipo [/configuracion/precios]*  (owner, manager) · Tabs: Servicios | Insumos | Equipo
│   ├── 5. Vitrina           [/vitrina]                 (owner, manager) · Tabs: Pedidos | Tienda | Marca y enlace
│   └── 6. Finanzas          [/reportes]                (owner, manager) · Tabs: Servicios | Nómina | Ajustes | Datos
└── Pie fijo
    └── Configuración        [/configuracion]           (owner, manager, specialist) · Cuenta, Estudio, Plan (owner), Respaldo, Legal

*En Ola D1 conserva la ruta `/configuracion/precios` cambiando solo nombre/ícono; en Ola D2 puede añadirse alias `/catalogo` con redirect limpio.
```

#### Móvil (`390px`) · Barra inferior ergonómica (`h-16` + `safe-area-inset-bottom`) y regla de `<= 1 toque`
- **Para `owner` y `manager` (5 celdas amplias de `>= 74px`, hit-target `>= 48px`):**
  1. **Atención** (`/`, con punto/contador de cuentas por cobrar)
  2. **Agenda** (`/agenda`)
  3. **Clientes** (`/clientas`)
  4. **Finanzas** (`/reportes`)
  5. **Más** (abre `ResponsiveDrawer` inferior con acceso directo a *Catálogo y equipo*, *Vitrina y pedidos*, *Copiar enlace público* y *Configuración / Plan*).
- **Para `specialist` (4 celdas limpias de `94px`):**
  1. **Atención** (`/`) · 2. **Agenda** (`/agenda`) · 3. **Clientes** (`/clientas`) · 4. **Cuenta** (`/configuracion`).
- **3 tareas críticas en hora pico resueltas en `<= 1 toque`:**
  - *Atender / cobrar:* Tab `Atención` + barra inferior fija con `Total $X` y botón `Cobrar ahora` en zona natural del pulgar.
  - *Ver / crear cita:* Tab `Agenda` + botón contextual `+ Nueva cita` en esquina superior derecha.
  - *Buscar / crear cliente:* Tab `Clientes` con buscador por nombre/WhatsApp en foco inmediato + botón `+ Nuevo`.

---

### 4.3 Kit de 8 Componentes Base Neutra Veli (Preparación 1:1 para Figma)

Todos los componentes operan exclusivamente sobre los tokens de `app/globals.css` (`#FAFAFA` canvas, `#FFFFFF` surface, `#F4F4F5` subtle, `#E4E4E7` border `1px`, `#111111` ink/primary, `#52525B` muted, `#71717A` subtle, radios estrictos `12px` en paneles y `8px` en controles, `Plus Jakarta Sans` + `JetBrains Mono` con `tabular-nums`, cero sombras heredadas):

1. **`PageHeader`**: Título `h1` limpio (sin *eyebrow* redundante), subtítulo opcional de 1 línea, slot derecho para acciones contextuales de la ruta activa y barra inferior opcional de pestañas (`SegmentedTabs`). Unifica los 9 encabezados dispares actuales y ancho contenedor `max-w-6xl`.
2. **`StatCard` *(Neutro)***: Superficie siempre `#FFFFFF` con borde `1px solid #E4E4E7` y radio `12px` (elimina las tarjetas negras invertidas). Rótulo en sentence case `#52525B`, cifra principal en `Plus Jakarta Sans 700 tabular-nums #111111`, delta/unidades técnicas en `JetBrains Mono` y badge semántico solo ante alerta/éxito real.
3. **`DataRow`**: Fila estandarizada (`min-h-[56px]`) para clientes, servicios, insumos, citas, especialistas y pagos de nómina, con jerarquía izquierda (avatar/icono `8px` + nombre + metadato) y derecha (cifra `tabular-nums` + acciones `8px`).
4. **`FilterBar`**: Buscador con lupa y botón limpiar `X` (`h-11 rounded-lg`) + control segmentado en `#F4F4F5` + píldoras horizontales de categoría (`v-noscroll`), reutilizable en Atención `/`, Clientes, Catálogo, Agenda y Vitrina.
5. **`ActionBar`**: Pie fijo de acción (`sticky-bottom-mobile` sobre el menú móvil o `sticky-panel-footer` en drawers/tickets) en `#FFFFFF` con `border-t 1px #E4E4E7` y botones `min-h-[44px] rounded-lg`.
6. **`EmptyState`**: Tarjeta blanca `rounded-xl` con borde `#E4E4E7`, ícono neutro en caja `44x44px #F4F4F5`, título corto, una oración práctica y un único botón accionable.
7. **`SectionPanel`**: Contenedor `rounded-xl` `#FFFFFF` con borde `1px #E4E4E7`, cabecera opcional con soporte de colapsado (`collapsible`) y pie de guardado limpio.
8. **`ResponsiveDrawer`**: Panel lateral derecho en Desktop (`>= 640px`, `border-l 1px #E4E4E7`) que se transforma automáticamente en Bottom Sheet (`max-h-[90vh] rounded-t-2xl`) en Móvil (`390px`), reemplazando las 6 implementaciones manuales de modales/hojas actuales.

---

## 5. Plan de Ejecución en 2 Olas Limpias

### Ola D1 · Pulido Quirúrgico Inmediato + Cierre de Bugs QA (`0` cambios de rutas)
**Objetivo:** Eliminar el 100% de señales "hecho con IA", inconsistencias ortográficas/de género/vertical y los micro-bugs funcionales y responsive en `390px`, manteniendo intactas todas las URLs actuales.

1. **Barrido total Anti-IA y Editorial (Secciones 2.1 a 2.5):**
   - Eliminar todas las numeraciones `01 ·`..`04 ·`, `1.`..`3.` en tabs/campos, círculos `1`/`2` en `/`, los 13 grupos de *eyebrows* redundantes, las 9 familias de píldoras repetitivas (`Servicio`, `Activo`, `Sin Báscula` en login, `Express`, `Rentabilidad saludable`), los puntos `· ... ·` y la cita motivacional en `culturaDatos.ts`.
   - Quitar las **15 clases CSS `capitalize`** sobre textos en español y pasar todos los títulos, botones, categorías y el catálogo maestro a *sentence case* español sin `&` anglosajón.
   - Reemplazar toda jerga técnica/rutas visibles (`/c/token`, `/s/[slug]`, `Workspace`, `BI & Nómina`, `Calibración $`, `JSON`, `multi-tenant`, `Base Neutra Veli`, `migration-*.sql`, prefijos `CODIGO_ERROR:` en toasts) por español natural de negocio, y corregir los 31 restos de femenino (`clienta`, `activas`), marca antigua (`Velli`) y textos legales con IA retirada.
   - Convertir los **6 bloques negros invertidos** (`bg-[#111111] text-white` en simulador de precios, KPI 3 de reportes, cabecera de ticket en `/`, comparador/skeleton en `/clientas/[id]` y tarjeta Plan Salón) a superficie blanca Base Neutra Veli, limpiar sombras `rgba(59,13,30,...)` y actualizar `app/icon.svg`, `public/icons/*` y `public/offline.html` (retirando `public/manifest.json` duplicado).
2. **Mejoras operativas inmediatas sin cambiar rutas:**
   - En **Atención (`/`)**: reemplazar el tope `todasClientas.slice(0, 6)` por buscador en vivo de clientes + agregar buscador y filtro de categorías en la grilla de servicios + ocultar variables capilares cuando el servicio no las use + preseleccionar especialista para rol `specialist`.
   - Adaptar el ícono de navegación/acción por vertical (dejando de mostrar `Scissors` en `nail_bar`, `spa_estetica` y `beauty_lounge`) y arreglar los grids/placeholders truncados en `390px` (`/`, `/vitrina`, `/auth/*` a `min-h-[44px]`).
3. **Corrección de bugs QA críticos y altos (Sección 3.1):**
   - RPC idempotente `verificar_slug_disponible` (`QA-01`) + extensión de `crear_cotizacion_operativa_silla` para conservar `appointmentId` (`QA-03`) + limpieza de `#E8CFC8` (`QA-11`).
   - Alinear orden de membresía activa en TS con SQL (`QA-02`), limpiar caché de `VelvetTopHeader` en `signOut()` (`QA-06`), validar `res.ok` y mostrar `logo_url` en `/c/[token]` (`QA-05`, `QA-12`), restringir `/onboarding` a `owner` (`QA-08`), validar horario/pasado en `POST /api/public/appointments` (`QA-07`), corregir vista/borrado de `/clientas/[id]` para `specialist` (`QA-04`), deshabilitar `member_id` ya vinculados (`QA-10`), restaurar estado al pulsar `"Cancelar"` en `/configuracion` (`QA-24`) y evitar mutar `verticalOrg` en `SelectorCatalogoColombia` (`QA-25`).

---

### Ola D2 · Reorganización de Navegación, Pantallas, Ledger Auditable y Kit Base Figma
**Objetivo:** Llevar cada funcionalidad a su ubicación definitiva de producto, habilitar ergonomía móvil real en hora pico, partir los monolitos principales y dejar la interfaz ensamblada sobre los 8 componentes Base Neutra listos para Figma.

1. **Shell de Navegación Desktop (`1440px`) y Móvil (`390px`):**
   - Reemplazar el CTA mutante superior y el botón duplicado `Mi vitrina ↗` por `PageHeader` contextual por pantalla.
   - Implementar la barra inferior móvil de **4 tabs + Bottom Sheet `Más`** (`owner`/`manager`) para que ningún módulo quede recortado por `.slice(0, 5)`.
2. **Reubicación y flujo de 1 toque por módulo:**
   - **Atención (`/`):** Panel derecho neutro sticky en Desktop + `ActionBar` inferior desplegable en Móvil con **Cobrar ahora** en 1 paso real (`owner`/`manager`) separado de **Guardar en por cobrar** y **Enviar por WhatsApp**.
   - **Catálogo y equipo:** Unificar edición de tarifa + receta de insumos en la ficha del servicio, exponer el historial de compras (`movimientos_compra_insumos`), conectar horarios en la ficha del especialista y persistir el cierre de la `Guía de medición` en `localStorage` con apertura por drawer.
   - **Vitrina (`/vitrina`):** Consolidar las 3 pestañas del frente público (*Pedidos*, *Tienda*, *Marca y enlace*), dejando `/configuracion` dedicado a cuenta, estudio, plan/facturación (`owner`), copia de seguridad y legal.
   - **Finanzas (`/reportes`):** Estructurar las 4 `StatCard` blancas superiores + 4 pestañas (*Rentabilidad por servicio*, *Liquidación de equipo*, *Ajustes y compras* con botón/modal para registrar `cotizacion_ajustes`, y *Avance de datos* compactando `TarjetaMadurezDatos`).
3. **Estandarización del Kit Figma y partición de monolitos:**
   - Construir y adoptar en `components/v2/` las 8 primitivas neutras (`PageHeader`, `StatCard`, `DataRow`, `FilterBar`, `ActionBar`, `EmptyState`, `SectionPanel`, `ResponsiveDrawer`) con radios estrictos `12px`/`8px`.
   - Modularizar los monolitos críticos (`app/page.tsx`, `app/configuracion/precios/page.tsx`, `app/agenda/page.tsx`, `app/configuracion/page.tsx`, `app/reportes/page.tsx`, `lib/cotizador/db.ts`, `lib/catalogos/catalogoMaestroColombia.ts`) y retirar los archivos/exports huérfanos confirmados (`lib/haptics.ts`, `lib/sentry.ts`, helpers muertos en `lib/db.ts`).
