# DESIGN.md — Veli · Dirección «Aire»

> **Estado:** aprobado (2026-12-02). Fuente única de verdad de diseño de Veli. Reemplaza desde cero a la dirección «Sello» (v1), descartada después de probarla en Google Stitch, y al sistema anterior «Estudio Pop».
>
> **Dirección fijada por el equipo (tres pilares):**
> - **A · App operativa (≈ 70 % del uso) → Notion.** Agenda, Clientes, Diagnóstico, Finanzas (`/reportes`) y Configuración.
> - **B · Vitrina pública `/s/[slug]` y reservas → Airbnb**, en escritorio y en móvil.
> - **C · Toques de color → Headspace**, solo su filosofía (calidez con propósito), calibrada para software corporativo.
>
> **Verticales, todas con el mismo peso:** `hair_studio` (Peluquería y color), `barber_studio` (Barbería), `nail_bar` (Uñas y manicura), `spa_estetica` (Spa y estética) y `beauty_lounge` (Cejas, pestañas y maquillaje).
>
> **Stack confirmado en el repo:** Next.js 16.4.6, React 19.2.4, Tailwind CSS 4.2.2, `@tailwindcss/postcss` 4.2.2 y lucide-react 1.7.0.

---

## 0. Cómo leer este documento

1. **Prioridad de las reglas:**
   1. Legibilidad bajo luz fuerte de salón.
   2. Confianza cuando hay dinero.
   3. Identidad Veli.
   4. Gusto.

   Si dos reglas chocan, gana la más restrictiva.
2. **«Siempre» y «Nunca» son obligatorios.** «Preferir» admite excepciones justificadas.
3. **Todo valor tiene token.** Ningún componente lleva HEX sueltos.
4. **Cifras medidas, no estimadas:**
   - Contrastes: WCAG 2.x, APCA y un modelo de reflejo.
   - Separación para daltonismo: validador del método dataviz.
   - Anchos de cifras: fontTools sobre Inter.
   - Utilidades: compilador de Tailwind 4.2.2 del proyecto.

   El método está en el Anexo B y los 47 pares de contraste en el Anexo C.
5. **Lo que fijó el equipo se respeta.** Donde la medición obliga a tocar un valor, el cambio es el mínimo y va marcado como **Ajuste medido**.
6. **Conflicto conocido:** `AGENTS.md` §2 describe el sistema anterior («Estudio Pop») y contradice este documento. No se edita ahora. Si se aprueba, la tarea de implementación lo reescribe en el mismo cambio; la lista de choques está en §10.6.
7. **Prompts para Google Stitch** en el Anexo A.

---

## 1. Tesis y síntesis

### 1.1 Tesis: «Aire»

Veli se ve como una herramienta de trabajo seria y moderna: lienzo blanco, bloques grises casi imperceptibles, títulos en Inter apretados y cifras que no bailan. La vitrina se ve como un catálogo de fotos: la fotografía del estudio manda y su color solo marca la acción. El calor llega en dosis pequeñas y con propósito: un coral terracota que señala la acción principal, el «ahora» y el progreso.

**Regla 90/10.** Al menos el 90 % de cada pantalla es neutro (blanco, bento, tinta y secundario). El color vive en tres sitios: la acción, el estado y el dato.

### 1.2 Qué se toma de cada referencia

Las rutas son de los documentos de referencia en `styles refero desing/`.

| Referencia | Se toma | No se toma (medido) |
|---|---|---|
| **Notion** (app) | Lienzo blanco, bloques `#F7F7F5`, bordes de 1 px, cero sombras en el contenido, tablas con aire, chips tintados y títulos con tracking negativo. | Su gris de texto «stone» `#757575`, que mide 4,23:1 sobre su propio lienzo `#f6f5f4`, bajo AA (`notion/DESIGN.md:19`). Botones de 8 px junto a un CTA de 9999 px (`:182` frente a `:235`). El azul como CTA. |
| **Airbnb** (vitrina) | Fotos 1:1 sin marco, insignia blanca arriba a la izquierda, guardar arriba a la derecha, buscador en cápsula con botón circular, categorías con ícono y sombras solo en lo que flota. | Tarjeta blanca sobre `#f7f7f7` a 1,07:1 (`airbnb/DESIGN.md:184`). Placeholder `#c1c1c1` a 1,80:1 (`:18`). Radios contradictorios (`:183` frente a `:67–76`). El rojo Rausch: aquí la acción usa el color de cada estudio. |
| **Headspace** (toques) | Calidez optimista con intención y una sola familia tipográfica. | Pasteles e ilustración infantil. Bordes de input `#e2ded9` a 1,23:1 sobre su crema `#f9f4f2` (`Headspace/DESIGN (1).md:21`). `--radius-full: 112px` (`Headspace/theme.css:78`), que en Tailwind rompe `rounded-full` (§10.1). |

### 1.3 Los tres pilares de un vistazo

| | A · App (Notion) | B · Vitrina (Airbnb) | C · Toque (Headspace) |
|---|---|---|---|
| Lienzo | `#FFFFFF` y bento `#F7F7F5` | `#FFFFFF` | — |
| Color | Estados tintados; coral solo en sus cinco usos (§2.2) | Color del estudio pasado por `marcaSegura` | Coral Terracota |
| Tipo | Inter 800/700 en títulos y 400 en cuerpo | Inter | — |
| Elevación | Ninguna: borde de 1 px | Sombra suave solo en la cápsula, las promociones y las insignias | — |
| Mascota | Estados vacíos y onboarding | Nunca | Logros de retención |

---

## 2. Color

### 2.1 Neutros (el 90 %)

| Token | HEX | Rol | Medido (reflejo entre paréntesis) |
|---|---|---|---|
| `lienzo` | `#FFFFFF` | Fondo de página, tarjetas internas, campos | — |
| `bento` | `#F7F7F5` | Bloques y contenedores | 1,07:1 contra blanco: **siempre con borde** |
| `neutro` | `#EFEEEA` | Hover, ítem activo, chip neutro, pista de medidor, foto faltante | 1,16:1 contra blanco |
| `borde` | `#E6E5E0` | Bordes **decorativos**: tarjetas, bento, filas y divisores | 1,26 blanco · 1,18 bento |
| `borde-control` | `#86857F` | **Ajuste medido (token nuevo):** inputs, checkbox, radio, toggle apagado, botón secundario, segmentado y chips tocables | 3,70 (3,30) blanco · 3,45 (3,08) bento |
| `eje` | `#C2C1BB` | Línea base de gráficos y marcas de contexto | 1,80 blanco (recesivo a propósito) |
| `tinta` | `#191919` | Texto principal, cifras, íconos y foco | 17,58 (10,03) blanco · 16,39 bento · 15,14 neutro |
| `tinta-2` | `#61605B` | Texto secundario y placeholder | 6,30 (5,08) blanco · 5,87 bento · 5,43 neutro |

- **Regla del borde:** si se toca, `borde-control`; si solo agrupa, `borde`. El `#E6E5E0` del equipo se queda tal cual para agrupar. Con 1,26:1 no delimita un campo vacío bajo luz fuerte (WCAG 1.4.11 pide 3:1 para eso).
- **`tinta-2` nunca lleva un dato crítico.** Montos, horas, estados, errores y nombres de cliente van en tinta.
- **No hay un tercer gris de texto.** El placeholder usa `tinta-2` y la etiqueta del campo siempre está visible encima.
- **Deshabilitado:** fondo bento, texto `tinta-2`, borde `borde`, `aria-disabled` y el motivo escrito. Nunca opacidad.

### 2.2 Coral Terracota (el toque Headspace)

| Prueba | HEX | Medido | Veredicto |
|---|---|---|---|
| Coral del equipo con texto blanco encima | `#D94E2A` | 4,14:1 (reflejo 3,62) | No llega a AA |
| Coral del equipo con texto tinta encima | `#D94E2A` | 4,25:1 (reflejo 2,77; Lc 35) | No llega a AA |
| Coral del equipo como marca no textual sobre blanco · bento · tinta | `#D94E2A` | 4,14 · 3,86 · 4,25 | Pasa (≥ 3:1) |
| **`coral-600`**: mismo tono, L −0,028 en OKLCH | `#CF4520` | Blanco 4,64:1 (reflejo 3,98; Lc 77); ΔE 2,8 del coral dado | **Pasa AA** |
| **`coral-700`**: hover y presionado | `#C2380F` | Blanco 5,43:1 (reflejo 4,52; Lc 81) | Pasa |
| AAA (7:1) en el mismo tono | `#A72A01` | 7,06:1, pero ΔE 12,8 del coral y 6,6 del carmesí | Rechazado: deja de ser coral y se confunde con el error |

**Ajuste medido.** El coral queda en cuatro tokens:

| Token | HEX | Uso |
|---|---|---|
| `coral` | `#D94E2A` | El del equipo, para marcas no textuales |
| `coral-600` | `#CF4520` | Todo relleno con texto blanco (ΔE 2,8: a simple vista es el mismo color) |
| `coral-700` | `#C2380F` | Hover y presionado |
| `coral-50` | `#FFEEEA` | Superficie de acento |

- **Texto blanco:** solo sobre `coral-600` y `coral-700`, con etiqueta de ≥ 14 px y peso ≥ 600 (el botón usa 16 px/600). Su Lc 77 supera el Lc 75 que APCA pide para texto de lectura.
- **Texto tinta:** nunca sobre coral, porque ninguno de los pasos llega a AA con tinta. Sí sobre `coral-50` (15,63:1).
- **El coral nunca es texto de lectura.**
- **Los cinco usos con propósito, y ninguno más:**
  1. **Acción principal:** el botón primario, uno por vista.
  2. **El ahora:** línea «Ahora» de la agenda y punto en vivo de «En atención».
  3. **Navegación activa:** ícono activo de la barra inferior y del sidebar, y subrayado de la pestaña activa.
  4. **Progreso con Veli:** onboarding, checklist y programa de fidelidad (anillo coral sobre `coral-50`: 3,68:1).
  5. **Marca:** wordmark, favicon y collar de la mascota.
- **Nunca:** datos del negocio (gráficos, cifras, deltas), estados, errores, toggles y checkbox, ni la vitrina, donde manda el color del estudio.
- **`coral-50` nunca es chip:** está a ΔE 0,5 de `error-50`. Solo se usa en superficies grandes (banner de onboarding, tarjeta de logro) con texto tinta.

### 2.3 Estados: tinte ultra suave y texto oscuro

Usados como texto sobre blanco, los cuatro colores del equipo miden:

| Color | HEX | Contra blanco |
|---|---|---|
| Esmeralda | `#0F7B58` | 5,26:1 |
| Azul pizarra | `#1D63DC` | 5,43:1 |
| Ámbar | `#C26D00` | **3,83:1 (no llega a AA)** |
| Carmesí | `#B91C3C` | 6,37:1 |

Ninguno alcanza el 7:1 que exige el texto de estado bajo luz fuerte. **Ajuste medido:** cada estado usa un paso oscuro del mismo tono, bajando L en OKLCH hasta llegar a ≥ 7:1 en su tinte, en blanco y en bento. Los cuatro HEX del equipo se conservan exactos como colores de gráfico (§2.4).

| Estado | Texto · ícono · borde | Tinte | En su tinte (reflejo) | Blanco | Bento | Color base (gráficos) |
|---|---|---|---|---|---|---|
| Éxito | `#005E42` | `#E1F9ED` | 7,08 (5,43) | 7,84 | 7,31 | Esmeralda `#0F7B58` |
| Info | `#174DAA` | `#ECF3FF` | 7,03 (5,39) | 7,84 | 7,31 | Azul pizarra `#1D63DC` |
| Aviso | `#7D4401` | `#FFF1E5` | 7,03 (5,40) | 7,78 | 7,25 | Ámbar `#C26D00` |
| Error | `#9C1E34` | `#FFEEEE` | 7,07 (5,40) | 7,93 | 7,39 | Carmesí `#B91C3C` |
| Neutro | `#191919` (o `#61605B`) | `#EFEEEA` | 15,14 (8,70); con `#61605B`, 5,43 (4,41) | — | — | — |

- **Chip:** tinte, texto oscuro, ícono lucide de 14 px y etiqueta de 13 px/600; 24 px de alto y `rounded-full`. Nunca solo color.
- **El paso oscuro es para texto, ícono y borde** (input inválido: 7,93:1). El paso base es solo para gráficos. Así un estado nunca se hace pasar por una serie.
- **Botón destructivo:**
  - Empieza como contorno: fondo blanco, borde de 1 px `error`, texto `error` e ícono.
  - El relleno `#9C1E34` con texto blanco (7,93:1) solo aparece dentro del diálogo de confirmación. Ahí no hay coral, porque `coral-600` y `error` están a ΔE 13,8.

**Agenda** (hoy en `STATUS_BADGE`, `app/agenda/page.tsx:99`):

| `status` | Etiqueta | Chip | Ícono | Hoy |
|---|---|---|---|---|
| `pending` | Por confirmar | Aviso | `Clock` | `#111111` sobre `#F4F4F5` |
| `confirmed` | Confirmada | Info | `CalendarCheck` | Igual que *Por confirmar*: hoy no se distinguen |
| `in_chair` | En atención | Píldora tinta con texto blanco (17,58:1) y punto coral de 8 px | El punto | `#111111` con texto blanco |
| `completed` | Completada | Éxito | `CircleCheck` | `#15803D` sobre `#F0FDF4` (4,79:1) |
| `no_show` | No asistió | Error | `UserX` | `#B45309` sobre `#FFFBEB` (4,84:1) |
| `cancelled` | Cancelada | Neutro (texto `tinta-2`) | `Ban` | `#71717A` sobre `#FAFAFA` (4,63:1) |

El punto coral mide 4,25:1 contra la tinta, pero con reflejo baja a 2,77 (Lc 33). Solo refuerza: el significado lo lleva la etiqueta.

**Cotizaciones** (`lib/cotizador/db.ts:55`):

| Estado | Chip | Ícono |
|---|---|---|
| `borrador` | Neutro | `FilePen` |
| `enviada` | Info | `Send` |
| `cobrada` | Éxito | `CircleCheck` |
| `anulada` | Neutro | `Ban` |

Anular es una decisión, no un error.

### 2.4 Gráficos (estilo panel de Notion)

**Primero la forma, después el color** (método dataviz):

| Lo que hay que leer | Forma | Color |
|---|---|---|
| Un número | Stat tile o cifra protagonista | Tinta |
| Magnitud en el tiempo | Columnas o línea | Una serie: azul pizarra |
| Comparar 2 a 4 series | Barras agrupadas o líneas | Paleta categórica, en orden |
| Una serie es la historia | Énfasis | Azul, y el resto en `eje` |
| Parte de un todo | Barras horizontales ordenadas, o barra segmentada si son ≤ 6 partes | Un tono |
| Una razón contra un límite (ocupación, meta, sellos) | Medidor lineal o **anillo** | Relleno sobre una pista del mismo tono |

- **El anillo que pidió el equipo existe, pero solo como medidor de una razón.** Para repartir un total entre partes se usan barras, que comparan mejor y caben en móvil. Nunca donas de reparto.
- **Nunca doble eje.**

**Paleta categórica.** Orden fijo, nunca cíclico. Los cuatro colores del equipo van exactos; se agregan cuatro tonos para llenar los huecos de matiz, sin violetas (`AGENTS.md` los prohíbe).

| Slot | Nombre | HEX | OKLCH (L · C · H) | Contra blanco (reflejo) |
|---|---|---|---|---|
| 1 | Azul pizarra (equipo) | `#1D63DC` | 0,532 · 0,198 · 261 | 5,43 (4,52) |
| 2 | Ámbar (equipo) | `#C26D00` | 0,618 · 0,144 · 61 | 3,83 (3,39) |
| 3 | Canela | `#83391E` | 0,439 · 0,110 · 40 | 8,17 (6,16) |
| 4 | Oliva | `#819808` | 0,639 · 0,150 · 120 | 3,27 (2,96) |
| 5 | Fucsia | `#DF5DB5` | 0,670 · 0,189 · 342 | 3,30 (2,98) |
| 6 | Carmesí (equipo) | `#B91C3C` | 0,510 · 0,188 · 17 | 6,37 (5,12) |
| 7 | Lago | `#369DD1` | 0,660 · 0,120 · 235 | 3,04 (2,78) |
| 8 | Esmeralda (equipo) | `#0F7B58` | 0,518 · 0,106 · 164 | 5,26 (4,40) |

**Resultado del validador** (pares vecinos, superficie blanca):

| Compuerta | Resultado |
|---|---|
| Luminosidad dentro de 0,43–0,78 | ✓ las 8 |
| Croma ≥ 0,10 | ✓ las 8 |
| Daltonismo (meta ≥ 8) | ✓ peor par fucsia↔oliva ΔE 17,0 (deuteranopía); tritanopía 15,0 |
| Visión normal (piso 15) | ✓ peor par canela↔ámbar 18,7 |
| Contraste ≥ 3:1 | ✓ las 8 |

**Por qué este orden:**
- **Ámbar y esmeralda, dos colores del equipo, miden ΔE 7,8 entre sí en protanopía.** Si quedan vecinos, ningún orden llega a 8. Por eso nunca van juntos.
- **Carmesí y esmeralda van al final**, porque se leen como «malo» y «bueno». En gráficos de 2 a 5 series no aparecen.
- **Dos series son azul y ámbar**, el par clásico seguro para daltonismo («Ingresos vs. gastos»).

**Reglas:**
- **Gráficos siempre sobre blanco.** Lago sobre bento mide 2,84:1.
- **Con reflejo, oliva (2,96), fucsia (2,98) y lago (2,78) bajan de 3:1.** Por eso todo gráfico con ≥ 2 series lleva leyenda, etiquetas directas (hasta 4 series) y el botón «Ver tabla». Es obligatorio.
- **El texto nunca lleva color de serie.** Valores, ejes y leyendas van en tinta o `tinta-2`.
- **De la serie 9 en adelante, «Otros»** en `eje` o a la tabla. Nunca un color generado.
- **Formas donde cualquier par puede tocarse** (dispersión, burbujas, facetas): máximo 3 series. Con todos los pares solo los 3 primeros slots pasan (ver «Color de equipo», abajo). Con más, «Otros» o facetas. Barras, apilados y líneas se validan por vecinos, como arriba.
- **El color sigue a la entidad.** Si un filtro quita series, las que quedan no cambian de color.
- **Mismo matiz que un estado, paso distinto:**
  - Azul↔info: ΔE 9,6.
  - Ámbar↔aviso: ΔE 17,5.
  - Esmeralda↔éxito: ΔE 9,3.
  - Carmesí↔error: ΔE 6,1.

  Como en la paleta de referencia del método, la diferencia la cargan el ícono, la etiqueta y la ubicación, nunca el matiz.

**Color de equipo (especialistas).** Es la misma paleta. El slot se asigna una sola vez, al crear a la persona especialista y por orden de creación, y la acompaña en la agenda. De la novena en adelante: `eje` más iniciales.
- **Es un refuerzo, nunca el identificador: siempre va con nombre o iniciales.** En la agenda cualquier par puede quedar vecino (columnas filtradas, filas mezcladas en la lista móvil), así que cuenta la prueba de todos los pares. Ahí la paleta completa no pasa: oliva↔ámbar mide ΔE 1,6 en deuteranopía y carmesí↔canela 11,9 con visión normal.
  - Con todos los pares solo se distinguen los 3 primeros slots: azul, ámbar y canela, con peor par ΔE 18,5 en protanopía y 18,7 con visión normal. Un estudio de hasta tres especialistas queda cubierto también por color.
  - Por eso la agenda va facetada (una columna por especialista, con su nombre) y la lista escribe el nombre en cada fila.
- **Solo como barra de 3 px o anillo de avatar de 2 px.** Nunca como texto, relleno grande, estado ni color de gráfico.
- **En Finanzas, cada especialista es una categoría, no una serie:** barras horizontales ordenadas en un solo tono (azul), con el nombre en el eje. Una barra de cada color pondría slots no vecinos uno junto a otro y gastaría el color en lo que ya dice el nombre (método dataviz: una serie, un color).

**Anatomía:**
- **Barras:** hasta 24 px de grosor, con el extremo del dato redondeado 4 px y recto en la base. 2 px de aire entre barras vecinas.
- **Líneas:** 2 px; marcadores ≥ 8 px.
- **Cuadrícula y línea base:** cuadrícula de 1 px sólida en `borde`, nunca punteada; línea base de 1 px en `eje`.
- **Ejes y leyenda:** 12 px/500 en `tinta-2` (6,30:1).
- **Tooltip:** fondo tinta y texto blanco de 13 px/600 (17,58:1). Aparece al pasar o al tocar, y su área táctil es mayor que la marca.
- **Filtros** (periodo, comparación, especialista): en una sola fila encima de los gráficos.
- **Medidor y anillo:** el medidor va en azul sobre `info-50` (4,87:1) y el anillo de progreso en coral sobre `coral-50` (3,68:1). El valor se imprime en tinta, nunca en el color del relleno.

### 2.5 Color del estudio: `marcaSegura` v2

**El problema de hoy (medido):**
- `components/vitrina/VitrinaPublicaClient.tsx` pinta `text-white` fijo sobre `primaryColor` en 13 elementos:
  - la inicial del logo (`:461–462`);
  - las pestañas Servicios y Tienda (`:494–511`);
  - los chips de categoría (`:578–581`);
  - el botón «Reservar» de cada servicio (`:658–659`) y «Agregar» de cada producto (`:822–823`);
  - la barra del carrito (`:861–862`);
  - los chips de especialista y de horario del flujo de reserva (`:971–974`, `:1005–1008`);
  - los botones de confirmar y de WhatsApp (`:925`, `:1074`, `:1146`, `:1262`).

  Con un rosa pastel `#F7C6D9` ese texto mide 1,50:1; con dorado `#D4AF37`, 2,10:1; con menta pastel `#A8E6CF`, 1,41:1.
- Los estados se hacen con opacidad: `hover:opacity-95` (`:658`, `:822`) y `disabled:opacity-40` o `disabled:opacity-50` (`:822`, `:1074`, `:1262`).
- `normalizarHexVelvet` (`lib/organizations/brand.ts`) valida el formato y la lista de prohibidos, pero no el contraste.
- El respaldo es `#151828` (`lib/vitrina/panel.ts:53`).

**Algoritmo** (OKLCH; tinta `#191919` y lienzo `#FFFFFF`):
1. Si el blanco da ≥ 7:1, el texto es blanco. Si no, y la tinta da ≥ 7:1, el texto es tinta.
2. Si ninguno llega a 7, se usa el mejor de los dos, siempre que dé ≥ 4,5:1 (AA).
3. **Zona muerta** (ninguno llega a 4,5): se oscurece en OKLCH conservando tono y croma, L −0,01 por paso, hasta que el blanco dé 4,5. Ejemplo: `#D9488F` → `#CE3E86` (4,51:1).
4. **`trazo`:** si el relleno mide < 3:1 contra el lienzo, se oscurece el mismo tono hasta ≥ 3:1. Si el relleno ya da ≥ 3:1, `trazo` es el relleno. Se usa en:
   - el borde de 1 px de un relleno claro;
   - el subrayado activo de 2 px;
   - el ícono activo de la barra inferior;
   - los sellos.

   Reemplaza el contorno de tinta de v1: mismo rigor, sin contorno marcado.
5. **Como color de texto** solo si da ≥ 4,5:1 contra blanco. Si no, el texto va en tinta.
6. **Nunca** para precios, estados, errores ni foco. El foco siempre es tinta.
7. **Sin color elegido:** preset Tinta `#191919`, que reemplaza a `#151828`.

**Alcance:** el piso de 4,5 vale solo para colores libres. Los presets exigen ≥ 7:1.

```ts
// Referencia para lib/organizations/marcaSegura.ts (no implementado). Sin dependencias.
// Se ejecutó tal cual y reproduce las dos tablas de abajo.
const TINTA = '#191919';
const BLANCO = '#FFFFFF';

const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const delin = (c: number) => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; return Math.round(v * 255); };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminancia = (hex: string) => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

function aOklch(hex: string) {
  const [r, g, b] = rgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: Math.atan2(B, A) };
}

// OKLCH → HEX. Si el color cae fuera de sRGB, baja el croma hasta que entre.
function deOklch(L: number, C: number, H: number): string {
  for (let k = 1; k > 0; k -= 0.02) {
    const a = C * k * Math.cos(H), b = C * k * Math.sin(H);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const o = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (o.every((c) => c >= -0.001 && c <= 1.001)) {
      return '#' + o.map((c) => delin(Math.min(1, Math.max(0, c))).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
  }
  return L > 0.5 ? BLANCO : TINTA;
}

function oscurecerHasta(hex: string, cumple: (h: string) => boolean, paso: number): string {
  const { L, C, H } = aOklch(hex);
  let l = L;
  let h = hex;
  while (!cumple(h) && l > 0) { l -= paso; h = deOklch(l, C, H); }
  return h;
}

export type MarcaSegura = {
  relleno: string;         // fondo del CTA, del botón de búsqueda y del chip activo
  texto: string;           // '#FFFFFF' o '#191919'
  trazo: string;           // >= 3:1 contra blanco: subrayado activo, borde de relleno claro, ícono activo
  bordeVisible: boolean;   // el relleno mide < 3:1 contra el lienzo: lleva borde de 1 px en `trazo`
  sirveComoTexto: boolean; // el relleno da >= 4,5:1 contra blanco
};

export function marcaSegura(hex: string): MarcaSegura {
  let relleno = hex.toUpperCase();
  const cb = contraste(BLANCO, relleno);
  const ct = contraste(TINTA, relleno);
  let texto: string;
  if (cb >= 7) texto = BLANCO;
  else if (ct >= 7) texto = TINTA;
  else if (Math.max(cb, ct) >= 4.5) texto = cb >= ct ? BLANCO : TINTA;
  else {
    relleno = oscurecerHasta(relleno, (h) => contraste(BLANCO, h) >= 4.5, 0.01);
    texto = BLANCO;
  }
  const forma = contraste(relleno, BLANCO);
  const trazo = forma >= 3 ? relleno : oscurecerHasta(relleno, (h) => contraste(h, BLANCO) >= 3, 0.005);
  return { relleno, texto, trazo, bordeVisible: forma < 3, sirveComoTexto: forma >= 4.5 };
}
```

**Los 18 colores de prueba de v1, con la función nueva:**

| Color de prueba | Entrada | Relleno | Texto | Contraste | Forma vs. blanco | `trazo` |
|---|---|---|---|---|---|---|
| Respaldo de hoy | `#151828` | = | blanco | 17,60 | 17,60 | = |
| Carbón (preset actual) | `#111111` | = | blanco | 18,88 | 18,88 | = |
| Verde oscuro | `#1F4D3A` | = | blanco | 9,63 | 9,63 | = |
| Petróleo (preset actual) | `#0F4C5C` | = | blanco | 9,51 | 9,51 | = |
| Cereza | `#9C1D48` | = | blanco | 7,83 | 7,83 | = |
| Salvia oscura | `#3E5C49` | = | blanco | 7,42 | 7,42 | = |
| Café | `#5A3A2B` | = | blanco | 10,12 | 10,12 | = |
| Gris oscuro | `#3A3A3F` | = | blanco | 11,31 | 11,31 | = |
| Cobalto | `#2348D1` | = | blanco | 7,19 | 7,19 | = |
| Rosa pastel (uñas) | `#F7C6D9` | = | tinta | 11,75 | 1,50 | `#B5889A` (3,02) |
| Nude (cejas) | `#E8C4A8` | = | tinta | 10,79 | 1,63 | `#AF8D73` (3,05) |
| Dorado (lounge) | `#D4AF37` | = | tinta | 8,36 | 2,10 | `#B39002` (3,04) |
| Menta pastel (spa) | `#A8E6CF` | = | tinta | 12,46 | 1,41 | `#639F8A` (3,06) |
| Rosa chicle | `#FF69B4` | = | tinta (paso 2) | 6,64 | 2,65 | `#F25DA9` (3,04) |
| Turquesa | `#40E0D0` | = | tinta | 10,71 | 1,64 | `#00A699` (3,04) |
| Rojo barbería | `#C8102E` | = | blanco (paso 2) | 5,88 | 5,88 | = |
| Fucsia medio | `#D9488F` | **`#CE3E86`** (paso 3) | blanco | 4,51 | 4,51 | = |
| Naranja | `#F97316` | = | tinta (paso 2) | 6,27 | 2,80 | `#F26D04` (3,02) |

**Presets (8).** Todos dan ≥ 7:1 con su texto y quedan a ΔE ≥ 15 del error. Ninguno está en `COLORES_MARCA_PROHIBIDOS` (`#000000`, `#2D5A27`, `#3B0D1E`, `#FAF7F5`, `#7C3AED`, `#6E4F5D`) y ninguno es violeta.

| Preset | HEX | Texto | Contraste (reflejo) | Forma vs. blanco | `trazo` | ΔE vs. error (base / oscuro) |
|---|---|---|---|---|---|---|
| Tinta | `#191919` | blanco | 17,58 (10,03) | 17,58 | = | 35,1 / 29,0 |
| Cacao | `#4A3428` | blanco | 11,58 (7,82) | 11,58 | = | 22,7 / 16,9 |
| Cobalto | `#2348D1` | blanco | 7,19 (5,61) | 7,19 | = | 33,5 / 31,1 |
| Bosque | `#1F4D3A` | blanco | 9,63 (6,92) | 9,63 | = | 27,3 / 22,6 |
| Chicle | `#EF86AC` | tinta | 7,26 (4,41) | 2,42 | `#DA7399` (3,05) | 24,7 / 29,4 |
| Oro | `#E9B949` | tinta | 9,63 (5,70) | 1,83 | `#BA8D0A` (3,04) | 35,3 / 39,1 |
| Cielo | `#8EC3E6` | tinta | 9,29 (5,51) | 1,89 | `#669ABC` (3,04) | 37,7 / 40,4 |
| Salvia | `#A9C2A1` | tinta | 9,14 (5,43) | 1,92 | `#839B7B` (3,03) | 35,4 / 38,3 |

- **Distinguibles entre sí:** los pares más cercanos son Cacao↔Bosque (ΔE 9,1), Cielo↔Salvia (9,9) y Oro↔Salvia (11,6). El juego de v1 tenía Petróleo↔Bosque a 5,9 y Chicle↔Rosa palo a 7,0, casi iguales como muestras vecinas; por eso se reemplazó.
- **Equilibrio:** cuatro oscuros (neutro, cálido, azul y verde) y cuatro claros (rosa, amarillo, azul y verde). Un solo rosa.
- **Choques aceptados:**
  - Cobalto está a ΔE 6,4 del azul pizarra y del info de Veli.
  - Bosque está a 5,4 del éxito.

  Se aceptan porque info y éxito nunca avisan peligro y siempre llevan ícono y texto. El piso de ΔE 15 vale contra el error, y todos los presets lo cumplen (el más cercano, Cacao, queda a 16,9).

**Verticales sin sesgo de género.** Cada vertical ve los ocho presets. La vertical solo ordena las cuatro primeras sugerencias, según el contexto visual (fotografía y materiales), nunca según el género que se le suponga a su clientela. Cada lista mezcla al menos un oscuro y un claro, cada preset aparece en al menos dos verticales, y el valor por defecto es Tinta para todas.

| Vertical | Sugeridos primero | Por qué (contexto visual) |
|---|---|---|
| `hair_studio` | Bosque, Chicle, Cielo, Tinta | El cabello teñido trae cálidos (cobres, rubios); un verde profundo o un frío no compiten con la foto. |
| `barber_studio` | Tinta, Cobalto, Oro, Cacao | Cuero, madera y metal: oscuros sobrios, un azul vivo y el dorado del herraje. |
| `nail_bar` | Cobalto, Chicle, Salvia, Tinta | Fotos muy saturadas (esmaltes): el acento necesita croma alto o un neutro que no compita. |
| `spa_estetica` | Salvia, Bosque, Cielo, Cacao | Materiales naturales y luz difusa. |
| `beauty_lounge` | Cacao, Oro, Chicle, Tinta | Primeros planos de piel: cálidos profundos y dorado. |

Apariciones por preset:

| Preset | Verticales |
|---|---|
| Tinta | 4 |
| Cacao | 3 |
| Chicle | 3 |
| Bosque | 2 |
| Cielo | 2 |
| Cobalto | 2 |
| Oro | 2 |
| Salvia | 2 |

### 2.6 Reglas de contraste para luz de salón

**Modelo de reflejo:** se suma 0,05 a la luminancia relativa de los dos colores, `(Lmax + 0,05 + 0,05) / (Lmin + 0,05 + 0,05)`. Con ese velo, 7:1 se vuelve ≈ 5,3:1 y 4,5:1 ≈ 3,8:1.

| Nivel | Qué cubre | Mínimo WCAG | Peor caso medido (reflejo) |
|---|---|---|---|
| 1 | Texto principal (tinta) | ≥ 12:1 | 15,14 sobre neutro (8,70) |
| 2 | Texto de estado y de error | ≥ 7:1 en su tinte, en blanco y en bento | 7,03: aviso e info en su tinte (5,39) |
| 3 | Texto secundario (`tinta-2`) | ≥ 4,5:1 | 5,43 sobre neutro (4,41) |
| 4 | Texto blanco sobre coral o sobre un color libre del estudio | ≥ 4,5:1, con etiqueta ≥ 14 px/600 | 4,64 en `coral-600` (3,98); 4,51 en un color libre ajustado (3,89) |
| 5 | Bordes de control, íconos con significado, marcas de gráfico y foco | ≥ 3:1 | 3,04 lago (2,78) |
| — | Bordes decorativos y bento | Sin mínimo | 1,07–1,26 |

**Recalibración honesta frente a v1:**
- v1 exigía 7:1 para el texto secundario. El `#61605B` que fijó el equipo mide 6,30 sobre blanco: se conserva y, a cambio, el secundario pierde los datos críticos.
- El nivel 4 es AA, no AAA. Llevar el coral a 7:1 lo convierte en `#A72A01`, que ya no es coral y queda a ΔE 6,6 del error.

**Siempre:**
- 12 px solo para leyendas y ejes.
- Texto de ≤ 14 px con peso ≥ 500.
- Nunca solo color: siempre ícono y etiqueta.
- Nunca opacidad para estados.
- Foco: anillo de 2 px en tinta con 2 px de separación (17,58:1). Hoy `app/globals.css:380` quita el `outline` y deja un halo con 8 % de opacidad, casi invisible.

---

## 3. Tipografía

### 3.1 Familias

- **Inter** (variable, de Google Fonts). Ejes medidos en el TTF: `opsz` de 14 a 32 (14 por defecto) y `wght` de 100 a 900. Se usa en títulos, interfaz y cifras.
  - Se carga con el eje `opsz`. Con `font-optical-sizing: auto` (el valor por defecto), el navegador usa el corte de texto en cuerpos chicos y el de display desde 32 px.
- **JetBrains Mono**, ya cargada en `app/layout.tsx:35–39`. Solo para códigos (reservas, cupones) y fórmulas (gramos, mililitros, volúmenes, proporciones).
  - Las horas dejan de ir en mono: pasan a Inter con cifras tabulares.
- **Se retiran** Fredoka, Bricolage Grotesque y Plus Jakarta Sans.
- **Wordmark:** hoy es texto en Fredoka (`font-brand`). Recomendación: convertirlo en SVG (el trazado actual, o uno nuevo en Inter 800) para no cargar una tercera familia. Redibujar el logo es una decisión de marca que queda fuera de este documento.

### 3.2 Escala

| Token | Tamaño / interlínea | Peso | Tracking | Uso |
|---|---|---|---|---|
| `display` | 40 / 44 | 800 | −0.03em | Nombre del estudio en la vitrina de escritorio y bienvenida del onboarding |
| `titulo-pagina` | 28 / 34 | 800 | −0.03em | Título de pantalla: Agenda, Clientes, Finanzas |
| `titulo-seccion` | 20 / 26 | 700 | −0.025em | Título de bloque bento, de hoja o de sección |
| `subtitulo` | 17 / 24 | 600 | −0.01em | Título de tarjeta y fila principal de lista |
| `titulo-tarjeta` | 15 / 20 | 600 | 0 | Título bajo la foto (vitrina) |
| `cuerpo` | 16 / 24 | 400 | 0 | Texto corrido e inputs |
| `boton` | 16 / 20 | 600 | 0 | Botones |
| `secundario` | 14 / 20 | 500 | 0 | Metadatos, ayudas y segunda línea |
| `etiqueta` | 13 / 18 | 600 | 0 | Chips, encabezados de tabla y etiquetas de KPI |
| `leyenda` | 12 / 16 | 500 | 0 | Ejes, leyendas y marcas de tiempo |
| `cifra-hero` | 48 / 50 | 800 | −0.03em | Cifra protagonista de Finanzas, una por vista |
| `cifra-kpi` | 20 / 26 en móvil · 24 / 30 desde 640 px | 700 | −0.02em | Valor de stat tile |
| `codigo` | 14 / 20 | 500 (JetBrains Mono) | 0 | Códigos y fórmulas |

- **Tracking:** el rango del equipo (de −0.025em a −0.03em) se aplica a títulos 700/800 de 20 px o más.
  - Como referencia, la fórmula de métricas dinámicas que publica Inter da unos −0.021em a 28 px. El equipo pide algo más apretado, a propósito (look Notion).
  - Desde 32 px el corte de display de Inter ya cierra el espaciado. Por eso los 40 y 48 px se quedan en −0.03em y no bajan más.
  - El cuerpo va en 0, porque el eje `opsz` ya lo ajusta.

### 3.3 Cifras, dinero y horas

- **`tabular-nums` siempre en dinero y horas**, por decisión del equipo.
  - Medido: Inter trae cifras proporcionales por defecto, de 833 a 1323 unidades de ancho. Con `tnum`, todas miden 1328.
  - El método dataviz prefiere cifras proporcionales en números grandes sueltos. Gana la regla del equipo, porque las cifras cambian al mover el periodo y no deben bailar.
  - Costo aceptado: el «1» tabular es un 59 % más ancho que el proporcional (1328 frente a 833 unidades).
- **Formato COP:**
  - **Monto completo:** `$1.480.000`, sin espacio, como `lib/subscription/plans.ts:249`.
  - **Negativos:** con el signo menos real U+2212, `−$46.200`. Hoy `formatearCopCompacto` (`lib/reportes/finanzas.ts:193`) usa guion `-` (`:195`).
  - **Compacto:** `$350 mil` o `$124,8 M`, el formato de `formatearCopCompacto`.
  - **Porcentajes:** como los da `Intl` es-CO, `43,8%`.
- **Horas:**
  - En la app, 24 h: `14:30` (`formatearHoraBogotaHm`, `lib/agenda/disponibilidad.ts:140`).
  - En textos para clientes (vitrina, WhatsApp), 12 h como `Intl` es-CO: `2:30 p. m.`.
- **Qué cabe, medido** (Inter con `tnum`, pantalla de 390 px; entre paréntesis, 360 px). Un KPI de media columna tiene 141 px útiles (126) y una tarjeta completa 326 px (296).

  | Cifra | KPI 20 px/700 | KPI 24 px/700 | Hero 48 px/800 |
  |---|---|---|---|
  | `$12.480.000` (11 caracteres) | 122,7 ✓ (✓) | 147,2 ✗ | 289,5 ✓ (✓) |
  | `$124.800.000` (12) | 135,2 ✓ (✗) | 162,2 ✗ | 319,0 ✓ (✗) |
  | `$1.248.000.000` (14) | 152,7 ✗ | 183,2 (✓ en escritorio) | 359,9 ✗ |
  | `$124,8 M` | 90,6 ✓ | 108,6 ✓ | 213,7 ✓ |

  **Regla:** en móvil, toda cifra de más de 11 caracteres pasa a compacto, tanto en KPI como en hero. El valor completo queda en el tooltip y en la vista de tabla. En escritorio los KPI usan 24 px y tienen ≥ 200 px útiles, así que caben 14 caracteres.
- **Deltas:** con flecha ↑ o ↓ (U+2191 y U+2193) o con ícono lucide. Las flechas están en el subconjunto latin que sirve Google Fonts, verificado en el CSS de la API. Nunca ▲ ni ▼: U+25B2 y U+25BC no están ni en latin ni en latin-ext, y caerían a otra fuente. El subconjunto latin también incluye U+2212.

### 3.4 Fórmulas y códigos

- **Tamaño:** JetBrains Mono 500 a 14 px. `RES-4821` mide 67 px y `7.1 + 7.43 · 60 g`, 143 px.
- **Fórmulas:** una línea corta por componente: `7.1 · 30 g`, `7.43 · 30 g`, `Oxidante 20 vol · 90 ml`, `Proporción 1:1,5`, `Pausa 35 min`.
- **Etiquetas:** las que rodean la fórmula («Fórmula», «Copiar») van en Inter.

---

## 4. Espacio, radios, elevación y tacto

### 4.1 Espaciado

- **Base:** la de Tailwind, `--spacing: 0.25rem` (4 px). **Nunca definir `--spacing-4` ni ningún `--spacing-*`**: compilado, `p-4` pasaría a medir 4 px (§10.1).
- **Márgenes:**

  | Superficie | Margen |
  |---|---|
  | Móvil | 16 px |
  | App en escritorio | 32 px |
  | Vitrina desde 1024 px | 40 px |
  | Vitrina desde 1536 px | 80 px |
- **Separaciones:**

  | Superficie | Separación |
  |---|---|
  | App | 12 px en móvil y 16 px en escritorio |
  | Vitrina en móvil | 12 px entre columnas y 24 px entre filas |
  | Vitrina en escritorio | 24 px entre columnas y 40 px entre filas |
- **Relleno:** bento 16 px en móvil y 24 px en escritorio; tarjeta interna 16 px.
- **Ancho de lectura:** textos largos de ≤ 720 px, como Notion.

### 4.2 Radios (tokens semánticos)

| Token | Valor | Uso |
|---|---|---|
| `rounded-control` | 8 px | Botones, inputs, segmentado y bloque de cita |
| `rounded-tarjeta` | 12 px | Tarjeta interna, tile de KPI y miniaturas |
| `rounded-bento` | 16 px | Bloque bento |
| `rounded-foto` | 16 px | Foto 1:1 de la vitrina (lo que el equipo llamó `rounded-2xl`) |
| `rounded-t-hoja` | 16 px, solo esquinas superiores | Hoja inferior |
| `rounded-full` | El de Tailwind; nunca se redefine | Cápsulas: buscador, chips, insignias, avatares y botón de búsqueda |

- **`rounded-2xl` hoy mide 12 px en este repo.** `app/globals.css:64–69` redefine de `--radius-sm` a `--radius-2xl` en un `:root` sin capa, y compilando se comprobó que ese bloque gana sobre `@theme`. Por eso la foto usa `rounded-foto`, que no depende de él. Cuando se retire el bloque heredado, `rounded-2xl` volverá a 16 px y podrán usarse indistintamente.
- **`--radius-bento` y `--radius-control` también cambian:** pasan de 22 a 16 px y de 14 a 8 px (`globals.css:117–118`).

### 4.3 Elevación

- **Contenido de la app:** sin sombra; lo separa el borde de 1 px, como en Notion.
- **`shadow-suave`** (`0 1px 2px rgb(25 25 25 / 0.06), 0 2px 8px rgb(25 25 25 / 0.06)`): cápsula de búsqueda, tarjetas promocionales e insignias sobre foto.
- **`shadow-flotante`** (`0 8px 24px rgb(25 25 25 / 0.12), 0 2px 6px rgb(25 25 25 / 0.06)`): menús, popovers, hoja inferior y toast.
- **Nunca:** `shadow-xl` ni `shadow-2xl`, cantos 3D ni labios. Las utilidades `tactil` y `tactil-ficha` se retiran.

### 4.4 Tacto

- **Objetivo táctil ≥ 44 × 44 px siempre.** El área puede ser mayor que el dibujo: un corazón de 24 px lleva 44 px de área.
- **Inputs a 16 px,** para que iOS no haga zoom. Con eso se puede quitar `maximumScale: 1` de `app/layout.tsx:83` y devolver el zoom con pellizco.
- **Altura de fila:** 48 px mínimo en tablas de escritorio y 64 px en listas móviles.
- **Movimiento:** transiciones de 150 a 200 ms con salida suave, sin rebotes. Con `prefers-reduced-motion`, ninguna.

---

## 5. App operativa (pilar A · Notion)

### 5.1 Shell

- **Escritorio:**
  - **Sidebar:** 240 px, fondo bento y borde derecho de 1 px. Ítems de 14 px/500 en `tinta-2` con ícono de 18 px.
  - **Ítem activo:** fondo neutro, texto tinta 600 e ícono coral.
  - **Grupos:** *Operación* y *Gestión*, con etiqueta de 12 px/600 en `tinta-2`; *Configuración* al pie.
  - **Cabecera:** 56 px, blanca, con borde inferior. A la derecha van «Mi vitrina ↗» (secundario) y la acción principal.
- **Una sola acción coral por vista.** El primario global de la cabecera es «Abrir atención». En las pantallas que tienen su propia acción principal (Agenda → «Nueva cita»), esa va en coral y la de la cabecera pasa a secundario.
- **Móvil:**
  - **Barra inferior:** blanca, con borde superior de 1 px, 56 px más el área segura. Las ranuras son las de `lib/organizations/navegacion.ts`: 5 para `owner` y `manager`, 4 para `specialist`.
  - **Ítems:** ícono de 24 px y leyenda de 12 px/500. Activo: ícono coral y etiqueta tinta 600. Inactivo: `tinta-2`.
  - **Drawer «Más»:** hoja inferior (`rounded-t-hoja`, `shadow-flotante`) con filas de 56 px.
- **Título:** `titulo-pagina` al inicio del contenido. Al hacer scroll, la cabecera móvil muestra el título en 17 px/600.

### 5.2 Botones

| Variante | Relleno | Texto | Borde | Hover / presionado | Uso |
|---|---|---|---|---|---|
| Primario | `coral-600` | Blanco 16 px/600 (4,64:1) | — | `coral-700` (5,43:1) | Una acción principal por vista |
| Secundario | Blanco | Tinta 16 px/500 | 1 px `borde-control` | Fondo bento | Acciones alternas |
| Fantasma | Transparente | Tinta 16 px/500 | — | Fondo neutro | Barras de herramientas, con ícono |
| Destructivo (inicio) | Blanco | `error` 16 px/600 con ícono | 1 px `error` | Fondo `error-50` | Eliminar, anular |
| Destructivo (confirmación) | `error` | Blanco 16 px/600 (7,93:1) | — | — | Solo dentro del diálogo, donde no hay coral |

- **Medidas:** 44 px de alto (40 px de dibujo en barras densas de escritorio, con 44 px de área), `rounded-control` e ícono de 18 px.
- **Cargando:** spinner y el texto «Guardando…». Sin cambiar la opacidad.
- **Enlaces:** en tinta, subrayados con 3 px de separación. Nunca solo color.

### 5.3 Inputs y controles

- **Campo:** 48 px en móvil y 44 px en escritorio. Fondo blanco, 1 px `borde-control`, `rounded-control`, texto de 16 px/400 en tinta y placeholder `tinta-2`.
- **Etiqueta:** encima del campo, 14 px/500 en tinta. Nunca el placeholder como etiqueta. Ayuda en 14 px/500 `tinta-2`.
- **Foco:** anillo de 2 px en tinta con 2 px de separación (17,58:1). Reemplaza `app/globals.css:380`.
- **Error:**
  - Borde `error` más una sombra interior de 1 px `error`: se ven 2 px sin mover el layout.
  - Mensaje de 14 px/500 en `error` con el ícono `CircleAlert`.
  - `aria-invalid` y `aria-describedby`.
- **Toggle:** apagado, pista blanca con `borde-control` y perilla `borde-control`; encendido, pista tinta y perilla blanca.
- **Checkbox y radio:** marcados en tinta. El coral no entra: no son una acción ni un progreso.
- **Segmentado:** pista neutro. Segmento activo blanco con 1 px `borde-control` y texto tinta 600; inactivo en `tinta-2` 500.

### 5.4 Bento y tarjetas

- **Bloque bento:** fondo bento, borde de 1 px, `rounded-bento`, relleno de 16 o 24 px, título `titulo-seccion` y, a la derecha, una acción fantasma.
- **Tarjeta interna:** blanca, borde de 1 px, `rounded-tarjeta` y relleno de 16 px.
- **Nunca** bento dentro de bento ni tarjetas negras.

### 5.5 Tablas y listas

- **Encabezado:** 13 px/600 en `tinta-2`, en oración (sin mayúsculas sostenidas), 40 px de alto y borde inferior de 1 px.
- **Filas:**
  - **Medidas:** ≥ 48 px de alto, relleno horizontal de 12 px y borde inferior `borde`.
  - **Estados:** hover con fondo bento y fila seleccionada con fondo neutro.
  - **Números:** a la derecha, en tinta y con `tabular-nums`.
  - **Estados de negocio:** con chip.
  - **Acciones:** visibles al pasar el puntero y siempre en un menú «…». Sin gestos ocultos.
- **Móvil:** la tabla se vuelve lista.
  - **Línea 1:** nombre en 16 px/500 tinta.
  - **Línea 2:** detalle en 14 px/500 `tinta-2`.
  - **A la derecha:** monto u hora en 16 px/600 tabular.
  - **Alto de fila:** 64 px.
- **Vacío:** una frase en tinta y una acción. En Finanzas, sin mascota.

### 5.6 Agenda

- **Escritorio:**
  - **Controles:** segmentado con las tres vistas que ya existen (Día, Semana y Mes, en `app/agenda/page.tsx`) y navegador «‹ Hoy ›».
  - **Columnas:** una por especialista. La cabecera lleva avatar de 28 px con anillo de 2 px del color de equipo y nombre en 14 px/600. Puede nombrar el puesto según la vertical: Silla, Mesa, Cabina o Estación (`lib/organizations/navegacion.ts`).
  - **Horas:** canal de 56 px con las horas en 12 px/500 `tinta-2` tabular (`09:00`) y líneas de hora de 1 px `borde`, sin medias horas punteadas. Escala: 1 h = 96 px.
- **Bloque de cita:**
  - **Caja:** blanca, borde de 1 px, `rounded-control`, barra izquierda de 3 px del color de equipo y relleno de 8 px.
  - **Contenido:** `09:30–10:45` en 13 px/600 tabular, nombre de cliente en 15 px/600, servicio en 14 px/500 `tinta-2` y chip de estado.
  - **Citas de menos de 30 min:** una sola línea (`09:30 · Valentina R.`); el resto va en el detalle.
- **Línea «Ahora»:** 2 px de coral a lo ancho, un punto de 8 px en el canal y la etiqueta `10:42` en 12 px/600 tinta sobre una píldora blanca. El texto no va en coral.
- **Móvil:**
  - **Vista lista por defecto** (como la vista lista de Notion), agrupada por hora.
  - **Fila de 64 px:** hora en 15 px/600 tabular, cliente en 16 px/600, «servicio · especialista» en 14 px/500 `tinta-2`, chip a la derecha y barra de 3 px del color de equipo.
  - **Separador «Ahora»:** en coral, entre filas.
  - **Filtro de especialistas:** chips con avatar en una fila horizontal.
  - **Grilla por especialista:** queda como vista opcional (1 h = 120 px).
- **Cancelada:** el bloque se queda, con fondo bento y chip neutro «Cancelada». Nunca transparencia.
- **Mes:** cuadrícula de 7 columnas con borde de 1 px.
  - Cada día muestra su número en 13 px/600 y el conteo en 12 px/500 `tinta-2` tabular («6 citas»).
  - Hoy lleva el número en blanco sobre un círculo de tinta (17,58:1).
  - Tocar un día abre la vista Día.

### 5.7 Finanzas (`/reportes`)

- **Pestañas:** las actuales (Resumen, Servicios y tienda, Equipo y nómina, Insumos y rentabilidad), con subrayado. Inactivas en 15 px/500 `tinta-2`; la activa en tinta 600 con subrayado de 2 px coral.
- **Filtros:** una fila arriba con periodo («Noviembre»), comparación («vs. octubre») y especialista.
- **Cifra protagonista**, una por vista: etiqueta `Cobrado en noviembre` en 14 px/500 `tinta-2`, valor en `cifra-hero` tinta tabular y el delta en línea.
- **KPI:** bloque bento con tiles blancos (2 × 2 en móvil y 4 × 1 en escritorio). El contrato de cada tile:
  - **Etiqueta:** 13 px/600 en `tinta-2`, en oración y sin dos puntos.
  - **Valor:** `cifra-kpi`, compacto según §3.3.
  - **Delta:** `↑ 12,4% vs. octubre` en 13 px/600. Va en éxito si la dirección es buena, en error si es mala (en gastos, subir es malo) y en `tinta-2` si no hay comparación.
  - **Tendencia:** chispa de 12 puntos, línea de 2 px en `borde-control` (3,70:1), con el último punto de 8 px en azul.
- **Gráficos** (según §2.4):
  - Ingresos por día: columnas azules.
  - Ingresos vs. gastos: azul y ámbar.
  - Por servicio: barras horizontales ordenadas, un tono.
  - Por especialista: barras horizontales ordenadas en azul, con el nombre en el eje. El color de equipo no entra (§2.4).
  - Ocupación: lista de medidores.

  Cada gráfico lleva «Ver tabla».
- **Nunca:** mascota, coral en los datos, tarjetas negras, doble eje ni donas de reparto.

### 5.8 Diagnóstico

- **Formulario:** en bloques bento, uno por paso. Las preguntas usan controles grandes: segmentados y chips de opción de ≥ 44 px.
- **Fórmula:** tarjeta blanca con una línea por componente en `codigo` (§3.4) y un botón secundario «Copiar».
- **Advertencias** (contraindicaciones, prueba de mechón): aviso con tinte, texto de aviso e ícono `TriangleAlert`. Nunca solo color.
- **Privacidad:** las fórmulas nunca salen a rutas públicas (`AGENTS.md` §3).

### 5.9 Clientes

- **Lista:** buscador de 48 px y filas de 64 px con nombre, última visita (14 px/500 `tinta-2`) y próxima cita.
- **Ficha:** pestañas con subrayado: Info, Historial y Galería.

### 5.10 Configuración

- **Página tipo Notion:** índice de secciones a la izquierda en escritorio, lista en móvil.
- **Filas:** título en 16 px/500, descripción en 14 px/500 `tinta-2` y control a la derecha.
- **Guardado explícito:** cuando hay cambios aparece una barra fija abajo con el primario «Guardar cambios».
- **Panel de marca** (`components/vitrina/PanelMarcaEnlaceVitrina.tsx`):
  - **Presets:** los 8, en una grilla de 4 × 2 con muestras de 44 px.
  - **Otro color:** abre el selector de color que ya existe (`:480`).
  - **Vista previa en vivo:** pasa por `marcaSegura` y muestra el botón «Reservar», el chip activo y el buscador.
  - **Color libre en zona muerta:** se avisa del ajuste («Ajustamos tu color a #CE3E86 para que el texto se lea»).

---

## 6. Vitrina pública (pilar B · Airbnb)

### 6.1 Principios

- **La fotografía manda:** sin marcos, sin cajas y sin fondos de color detrás de las tarjetas.
- **El color del estudio** (pasado por `marcaSegura`) solo pinta tres cosas:
  - el botón de búsqueda;
  - el CTA de reserva;
  - el estado activo: chip de categoría, subrayado e ícono de la barra inferior.

  Nunca títulos, precios, fondos grandes ni el foco.
- **Sin coral de Veli y sin mascota.** Firma mínima opcional al pie: «Reservas con Veli» en 12 px/500 `tinta-2`.
- **Un solo botón relleno por vista.** Las tarjetas no llevan «Reservar»; se reserva desde el detalle. Hoy cada servicio tiene su propio botón (`VitrinaPublicaClient.tsx:658`).

### 6.2 Escritorio (desde 1024 px)

- **Cabecera:** 80 px, blanca.
  - **Izquierda:** logo del estudio de 40 px (`rounded-control`) y nombre en 18 px/700.
  - **Centro:** la cápsula de búsqueda.
  - **Derecha:** «Mis citas» (fantasma) y el menú.
- **Cápsula de búsqueda:**
  - **Forma:** 64 px de alto, `rounded-full`, blanca, con borde de 1 px `borde` y `shadow-suave`.
  - **Segmentos:** tres, separados por líneas de 1 px: Servicio, Especialista y Fecha. Cada uno con etiqueta de 12 px/600 en tinta y valor de 14 px/500 `tinta-2` («¿Qué te quieres hacer?», «Cualquier especialista», «Cualquier día»).
  - **Botón circular:** 48 px, relleno `marca` e ícono `Search` de 20 px en `marca-texto`. Si el relleno es claro, lleva además un borde de 1 px `marca-trazo`.
- **Fila de categorías:** 72 px, con scroll horizontal y flechas.
  - **Cada categoría:** ícono lucide de 24 px sobre la etiqueta de 12 px/500 `tinta-2`.
  - **Activa:** tinta 600 con subrayado de 2 px `marca-trazo`.
  - **La primera** es «Todo».
- **Grilla:** `grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6`, con 24 px entre columnas, 40 px entre filas y un ancho máximo de 1760 px.
- **Bajo la grilla:** fila de tarjetas promocionales (bonos, paquetes, fidelidad), tres por fila.

**Íconos sugeridos por vertical** (todos existen en lucide-react 1.7.0):

| Vertical | Categorías → ícono |
|---|---|
| `hair_studio` | Corte `Scissors` · Color `Palette` · Peinado `Wind` · Tratamientos `Sparkles` · Eventos `CalendarHeart` |
| `barber_studio` | Corte `Scissors` · Barba `Brush` · Tratamientos `Sparkles` |
| `nail_bar` | Manos `Hand` · Esmaltado `Paintbrush` · Diseño `Gem` |
| `spa_estetica` | Faciales `Droplets` · Masajes `Leaf` · Corporales `Bath` · Rituales `Flower2` |
| `beauty_lounge` | Cejas y pestañas `Eye` · Maquillaje `Brush` · Tratamientos `Sparkles` |

### 6.3 Móvil (menos de 768 px)

- **Cápsula flotante arriba** (fija al hacer scroll): 56 px, `rounded-full`, blanca, con borde de 1 px y `shadow-suave`.
  - **Contenido:** ícono `Search` de 20 px en tinta; «¿Qué te quieres hacer?» en 14 px/600 tinta y, debajo, «Cualquier especialista · Cualquier día» en 12 px/500 `tinta-2`.
  - **A la derecha:** botón circular de filtros (`SlidersHorizontal`) de 40 px, con 44 px de área y borde de 1 px `borde-control`.
- **Chips de categoría:** scroll horizontal con snap, 40 px de alto (44 de área), `rounded-full`, ícono de 18 px y etiqueta de 14 px/500.
  - **Inactivo:** blanco, borde de 1 px `borde-control` y texto tinta.
  - **Activo:** relleno `marca` y texto `marca-texto` 600, más borde `marca-trazo` si el color es claro.
- **Contenido:**
  - Secciones con carrusel horizontal: «Más reservados» y una por categoría. Tarjetas de 160 px; se ven 2,2 a la vez.
  - Grilla de 2 columnas cuando hay una categoría activa. En 390 px cada tarjeta mide 173 px.
- **Barra inferior:** blanca y minimalista.
  - **Forma:** borde superior de 1 px y 64 px más el área segura.
  - **Ítems:** tres (Explorar `Search`, Guardados `Heart`, Mis citas `CalendarDays`), con ícono de 24 px y leyenda de 12 px/500.
  - **Activo:** ícono `marca-trazo` y etiqueta tinta 600.

### 6.4 Tarjeta de foto

1. **Foto** 1:1, `rounded-foto`, `object-cover`, sin borde ni marco.
2. **Insignia** arriba a la izquierda, a 12 px del borde:
   - Píldora blanca con `shadow-suave` y texto tinta de 12 px/600: «Popular» o «Favorito del estudio».
   - Máximo una por tarjeta.
3. **Guardar** arriba a la derecha:
   - Ícono `Heart` de 24 px con trazo blanco de 2 px y relleno tinta al 40 % sobre la foto. No es un estado: es legibilidad sobre cualquier foto.
   - Guardado: relleno `marca` con trazo blanco.
   - Área táctil de 44 px y `aria-pressed`.
4. **Texto,** 12 px bajo la foto y sobre el blanco:
   1. Título en 15 px/600 tinta, una línea con elipsis.
   2. `60 min · con Laura` en 14 px/500 `tinta-2`.
   3. `$60.000` en 15 px/600 tinta tabular, con «Desde» si hay variantes o precios por especialista.
5. **Enlace:** toda la tarjeta es el enlace, y el foco dibuja el anillo de tinta alrededor de la foto.

**Sin foto:** mosaico 1:1 `rounded-foto` en neutro `#EFEEEA`, con el ícono de la categoría de 32 px en `tinta-2` (5,43:1). Nunca un bloque del color del estudio.

### 6.5 Tarjeta promocional

- **Forma:** blanca, `rounded-foto`, `shadow-suave`, sin borde y con relleno de 16 px. Es horizontal.
- **Izquierda:**
  - título de 16 px/600 en tinta;
  - descripción de 14 px/500 `tinta-2`, en dos líneas;
  - enlace «Ver paquete» de 14 px/600 en tinta, subrayado.
- **Derecha:** imagen de 96 px (`rounded-tarjeta`) o un ícono de 32 px sobre neutro.
- **Móvil:** carrusel con tarjetas al 85 % del ancho.

### 6.6 Detalle y reserva

- **Contenido:**
  - galería 1:1 (o 4:3 en escritorio);
  - título en `titulo-pagina`;
  - descripción;
  - especialistas (avatar y nombre);
  - precio por especialista, si aplica.
- **Barra fija inferior:**
  - **Forma:** blanca, con borde superior.
  - **Izquierda:** precio en 16 px/600 tabular y duración en 14 px/500 `tinta-2`.
  - **Botón «Reservar»:** relleno `marca`, texto `marca-texto` 16 px/600, 48 px de alto y `rounded-control`, más borde `marca-trazo` si el color es claro.
  - **Escritorio:** la reserva va en una tarjeta fija a la derecha, con borde de 1 px y `shadow-suave`.
- **Flujo de reserva:** pasos en una hoja: servicio → especialista → horario → datos → confirmación.
  - Horarios como chips de 44 px; el elegido, con relleno `marca`.
  - Errores en `error` con ícono.
  - Confirmación con chip de éxito.

### 6.7 Datos que faltan para este diseño (no se implementan aquí)

| Necesita | Hoy | Propuesta |
|---|---|---|
| Foto por servicio | `servicios_salon` se consulta sin foto (`lib/vitrina/servidor.ts:146–147`); solo los productos tienen `image_url` (`:154`) | Campo de foto por servicio y subida desde el panel. Mientras tanto, mosaico neutro. |
| «Popular» | No existe | Calculado en el servidor (los 3 con más reservas en 90 días). Solo viaja el booleano. |
| «Favorito del estudio» | No existe | Marca manual en el panel |
| Guardados | No existe | En el dispositivo, sin cuenta |
| Ícono por categoría | Las categorías son texto (`formatearCategoriaVitrinaPorVertical`, `lib/vitrina/motor.ts:97`) | Mapa de categoría a ícono lucide por vertical (§6.2) |

**Privacidad:** las fotos de la galería de clientes (`app/clientas/[id]`, fotos de consultas) nunca alimentan la vitrina (`AGENTS.md` §3).

---

## 7. Retención: fidelidad y billetera

### 7.1 Billetera de la persona cliente (móvil, con la marca del estudio)

- **Página:** blanca, con cabecera de logo y nombre del estudio.
- **Tarjeta de sellos:**
  - **Forma:** blanca, `rounded-foto` y borde de 1 px `borde`. Sin muescas, perforados ni sellos girados.
  - **Título:** «Tarjeta de sellos» en 20 px/700, −0.025em.
  - **Grilla:** 5 × 2 círculos de 44 px.
    - Sello puesto: relleno `marca` con check en `marca-texto`, más borde `marca-trazo` si el color es claro.
    - Pendiente: blanco con borde de 1 px `borde-control`.
    - El último lleva el ícono `Gift`.
  - **Texto:** `7 de 10 sellos · te faltan 3 para un corte gratis` en 14 px/500, con cifras tabulares.
- **Saldo prepago** (si aplica): cifra en 28 px/800 tabular.
- **Cupones:** tarjetas blancas con borde de 1 px.
  - Ícono `Ticket` de 20 px sobre un cuadrado neutro de 40 px.
  - Título en 16 px/600.
  - Vencimiento `Vence el 15 dic.` en 14 px/500 `tinta-2`.
  - Código en `codigo` (`NORTE-4821`) y botón «Copiar».
- **Logro** (al completar la tarjeta): hoja inferior con:
  - la mascota «Celebrando» (120 px);
  - título en 20 px/700;
  - texto en 15 px/400;
  - CTA «Reservar mi premio» en `marca`.

  Sin confeti y sin animación en bucle.

### 7.2 Fidelidad en la app (estilo Notion)

- **Configuración del programa:** página de ajustes (sellos por visita, premio, vigencia) con una vista previa de la tarjeta.
- **Retención:** lista de medidores (clientes recurrentes, sellos canjeados).
- **Progreso del lanzamiento** («3 de 5 pasos para lanzar tu programa»): anillo coral sobre `coral-50`.

---

## 8. Mascota

- **Dónde sí:**
  - Estados vacíos: agenda sin citas, sin clientes, sin pedidos. Hoy está en `components/vitrina/EstadoVacioPedidosVitrina.tsx`, que se muestra en el panel `app/vitrina/page.tsx` y no en la vitrina pública.
  - Onboarding: bienvenida y checklist completo.
  - Logros de retención: billetera, cupones y sellos.
- **Dónde nunca:**
  - En la vitrina `/s/[slug]`.
  - En Finanzas, la caja, los cobros ni junto a cifras de dinero.
  - En errores, cargas ni notificaciones.
  - Como botón ni como avatar.
- **Estilo adulto:**
  - Silueta geométrica plana en tinta `#191919`.
  - Ojos como dos almendras blancas, sin brillo.
  - Un solo detalle coral: el collar.
  - Sin rubor, sin contorno, sin degradados ni sombras.
  - Proporciones de gato adulto: el cuerpo mide al menos 1,6 veces la cabeza.
- **Contraste:** tinta sobre blanco 17,58:1; collar coral contra tinta 4,25:1 y contra blanco 4,14:1.
- **Tamaños:**
  - Estados vacíos: 96 px en móvil y 120 px en escritorio.
  - Cabecera del checklist: 64 px.
  - Hoja de logro: 120 px.

  Una por vista.
- **Movimiento:** una sola entrada de 200 ms (opacidad y 8 px de desplazamiento). Con `prefers-reduced-motion`, nada.
- **Migración de los SVG de `public/illustrations/`:**

  | Elemento | Hoy | Nuevo |
  |---|---|---|
  | Cuerpo | `#151828` | `#191919` |
  | Sombreado | `#262C47` | Se elimina (plano) |
  | Ojos | `#FFFDF9` | `#FFFFFF` |
  | Collar | `#2457FF` | `#D94E2A` |
  | Tarjeta de «Celebrando» | Lima `#D2FA64` | Blanca, con un sello coral |

  «Mantenimiento» deja de usarse en pantallas de error: un error no es un estado vacío.

---

## 9. Do / Don't

**Sí:**
- Lienzo blanco y bento con borde de 1 px.
- Un botón coral por vista.
- Cifras en tinta y tabulares.
- Estados con tinte, texto oscuro, ícono y etiqueta.
- Fotos 1:1 sin marco en la vitrina.
- El color del estudio pasado siempre por `marcaSegura`.
- Gráficos sobre blanco, con leyenda y «Ver tabla».
- Borde `borde-control` en todo lo que se toca.

**No:**
- Papel beige, cantos 3D, labios táctiles, tickets troquelados ni contornos marcados.
- Coral como texto o en datos del negocio.
- Ámbar `#C26D00` o coral `#D94E2A` como color de texto.
- Opacidad para estados (hoy `hover:opacity-95` en la vitrina).
- Texto blanco fijo sobre el color del estudio.
- Donas de reparto, doble eje o colores cíclicos.
- Violetas, degradados, glassmorphism o emoji como íconos.
- Mascota en la vitrina o junto a dinero.
- Placeholder como etiqueta, o cifras críticas en `tinta-2`.

---

## 10. Implementación en Tailwind CSS 4.2.2 + Next.js 16.4.6 (solo referencia)

### 10.1 Comportamientos verificados compilando con el Tailwind del proyecto

| Prueba | Resultado |
|---|---|
| `@theme { --spacing-4: 4px }` (Refero) | `.p-4` mide 4 px en vez de 16. **Nunca redefinir `--spacing-*`.** |
| `@theme { --radius-full: 112px }` (Refero Headspace) | `rounded-full` mide 112 px. **Nunca redefinir `--radius-full`.** |
| `@theme { --color-marca: var(--marca-estudio) }` | Se resuelve en `:root`; el valor que pone cada contenedor se ignora. |
| `@theme inline { --color-marca: var(--marca-estudio, #191919) }` | `.bg-marca { background-color: var(--marca-estudio, #191919) }`: funciona por contenedor. |
| `@theme inline { --font-sans: var(--font-inter), … }` | `.font-sans` usa `var(--font-inter)` y `html` lo hereda por `--default-font-family`. |
| Tokens de texto compuestos | Emiten tamaño, interlínea, tracking y peso; `leading-*`, `tracking-*` y `font-*` pueden sobrescribirlos. |
| `--color-*: initial` | Borra `bg-white` (281 usos) y `text-white` (146). **No usar.** |
| `rounded-2xl` con `globals.css:64–69` presente | 12 px: el `:root` sin capa gana. **Usar `rounded-foto`.** |
| Variables usadas solo desde `@layer base` | Se emiten; las que no usa nadie se recortan. |
| `p-4`, `rounded-full`, `bg-white`, `text-white`, `rounded-t-hoja`, `sm:text-cifra-kpi-escritorio` con el bloque de §10.2 | Correctos. |

### 10.2 Bloque de tokens propuesto

```css
@import "tailwindcss";

/* Sin --spacing-*, sin --radius-full y sin --color-*: initial (ver §10.1). */
@theme {
  /* Neutros */
  --color-lienzo: #FFFFFF;
  --color-bento: #F7F7F5;
  --color-neutro: #EFEEEA;
  --color-borde: #E6E5E0;
  --color-borde-control: #86857F;
  --color-eje: #C2C1BB;
  --color-tinta: #191919;
  --color-tinta-2: #61605B;

  /* Marca Veli */
  --color-coral: #D94E2A;
  --color-coral-600: #CF4520;
  --color-coral-700: #C2380F;
  --color-coral-50: #FFEEEA;

  /* Estados: paso oscuro (texto, ícono, borde) + tinte */
  --color-exito: #005E42;  --color-exito-50: #E1F9ED;
  --color-info: #174DAA;   --color-info-50: #ECF3FF;
  --color-aviso: #7D4401;  --color-aviso-50: #FFF1E5;
  --color-error: #9C1E34;  --color-error-50: #FFEEEE;

  /* Series de gráficos y color de equipo: orden fijo */
  --color-serie-1: #1D63DC;
  --color-serie-2: #C26D00;
  --color-serie-3: #83391E;
  --color-serie-4: #819808;
  --color-serie-5: #DF5DB5;
  --color-serie-6: #B91C3C;
  --color-serie-7: #369DD1;
  --color-serie-8: #0F7B58;

  /* Tipografía */
  --text-display: 2.5rem;         --text-display--line-height: 1.1;          --text-display--letter-spacing: -0.03em;         --text-display--font-weight: 800;
  --text-titulo-pagina: 1.75rem;  --text-titulo-pagina--line-height: 1.2;    --text-titulo-pagina--letter-spacing: -0.03em;   --text-titulo-pagina--font-weight: 800;
  --text-titulo-seccion: 1.25rem; --text-titulo-seccion--line-height: 1.3;   --text-titulo-seccion--letter-spacing: -0.025em; --text-titulo-seccion--font-weight: 700;
  --text-subtitulo: 1.0625rem;    --text-subtitulo--line-height: 1.4;        --text-subtitulo--letter-spacing: -0.01em;       --text-subtitulo--font-weight: 600;
  --text-titulo-tarjeta: 0.9375rem; --text-titulo-tarjeta--line-height: 1.33; --text-titulo-tarjeta--font-weight: 600;
  --text-cuerpo: 1rem;            --text-cuerpo--line-height: 1.5;           --text-cuerpo--font-weight: 400;
  --text-boton: 1rem;             --text-boton--line-height: 1.25;           --text-boton--font-weight: 600;
  --text-secundario: 0.875rem;    --text-secundario--line-height: 1.43;      --text-secundario--font-weight: 500;
  --text-etiqueta: 0.8125rem;     --text-etiqueta--line-height: 1.38;        --text-etiqueta--font-weight: 600;
  --text-leyenda: 0.75rem;        --text-leyenda--line-height: 1.33;         --text-leyenda--font-weight: 500;
  --text-cifra-hero: 3rem;        --text-cifra-hero--line-height: 1.05;      --text-cifra-hero--letter-spacing: -0.03em;      --text-cifra-hero--font-weight: 800;
  --text-cifra-kpi: 1.25rem;      --text-cifra-kpi--line-height: 1.3;        --text-cifra-kpi--letter-spacing: -0.02em;       --text-cifra-kpi--font-weight: 700;
  --text-cifra-kpi-escritorio: 1.5rem; --text-cifra-kpi-escritorio--line-height: 1.25; --text-cifra-kpi-escritorio--letter-spacing: -0.02em; --text-cifra-kpi-escritorio--font-weight: 700;
  --text-codigo: 0.875rem;        --text-codigo--line-height: 1.43;          --text-codigo--font-weight: 500;

  /* Radios semánticos (no tocan la escala de Tailwind) */
  --radius-control: 8px;
  --radius-tarjeta: 12px;
  --radius-bento: 16px;
  --radius-foto: 16px;
  --radius-hoja: 16px;

  /* Elevación: solo lo que flota */
  --shadow-suave: 0 1px 2px rgb(25 25 25 / 0.06), 0 2px 8px rgb(25 25 25 / 0.06);
  --shadow-flotante: 0 8px 24px rgb(25 25 25 / 0.12), 0 2px 6px rgb(25 25 25 / 0.06);
}

/* Valores que cambian por contenedor o vienen de next/font: siempre inline. */
@theme inline {
  --font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-jetbrains), ui-monospace, monospace;
  --color-marca: var(--marca-estudio, #191919);
  --color-marca-texto: var(--marca-estudio-texto, #FFFFFF);
  --color-marca-trazo: var(--marca-estudio-trazo, #191919);
}

@layer base {
  html { background-color: var(--color-lienzo); color: var(--color-tinta); }
  :focus-visible { outline: 2px solid var(--color-tinta); outline-offset: 2px; }
}
```

**Uso típico:**
- Tarjeta: `bg-lienzo border border-borde rounded-tarjeta`.
- Bento: `bg-bento border border-borde rounded-bento p-4 lg:p-6`.
- Botón primario: `bg-coral-600 hover:bg-coral-700 text-white text-boton rounded-control h-11`.
- KPI: `text-cifra-kpi sm:text-cifra-kpi-escritorio tabular-nums`.
- Chip de éxito: `bg-exito-50 text-exito text-etiqueta rounded-full`.

### 10.3 Color del estudio en tiempo de ejecución

```tsx
// En el Server Component de /s/[slug]: se calcula una vez en el servidor, sin parpadeo.
const m = marcaSegura(brand.primaryColor ?? '#191919');

<div
  style={{
    '--marca-estudio': m.relleno,
    '--marca-estudio-texto': m.texto,
    '--marca-estudio-trazo': m.trazo,
  } as React.CSSProperties}
>
  <button className={`bg-marca text-marca-texto text-boton rounded-control h-12 ${m.bordeVisible ? 'border border-marca-trazo' : ''}`}>
    Reservar
  </button>
</div>
```

### 10.4 Fuentes (`next/font`)

```ts
import { Inter, JetBrains_Mono } from 'next/font/google';

// Sin `weight`: con pesos sueltos Google responde URLs dinámicas que rompen el parser de Turbopack en Next 16 (comentario en app/layout.tsx:8–12).
const inter = Inter({ subsets: ['latin'], axes: ['opsz'], variable: '--font-inter', display: 'swap' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains', display: 'swap' });

// <html lang="es" className={`${inter.variable} ${jetbrainsMono.variable}`}>
```

- **Nombre de la variable de JetBrains Mono:** pasa de `--font-mono` a `--font-jetbrains`. Con `@theme inline`, `--font-mono: var(--font-mono)` sería una referencia circular.
- **Colores del navegador:** `themeColor: '#FFFFFF'` (`app/layout.tsx:80`) se mantiene. Hay dos manifiestos con `theme_color` `#111111` y `background_color` `#FAFAFA`: `app/manifest.ts:11–12` y `public/manifest.json:7–8`. Ambos pasan a `#FFFFFF`.

### 10.5 Orden sugerido de implementación (cuando se apruebe)

1. Tokens y fuentes (`app/globals.css`, `app/layout.tsx`), sin tocar todavía los componentes.
2. `marcaSegura` con tests: los 18 colores de prueba y los 8 presets de §2.5 sirven de casos. La puerta de calidad de `AGENTS.md` exige sumar pruebas.
3. Vitrina: tarjeta de foto, cápsula de búsqueda, chips y barra inferior.
4. Shell, Agenda y Finanzas.
5. SVG de la mascota.
6. Retiro de lo heredado:
   - `tactil` y `tactil-ficha`;
   - los radios de `globals.css:64–69`;
   - Fredoka, Bricolage Grotesque y Plus Jakarta Sans.
7. Reescribir `AGENTS.md` §2 en el mismo cambio.

### 10.6 Choques con `AGENTS.md` §2 (no se edita ahora)

| `AGENTS.md` §2 dice | Este documento |
|---|---|
| Color firma Cobalto `#2457FF`, con labio de 3 px `#1438B8` | Coral: `#CF4520` como relleno y `#D94E2A` como marca, sin labio |
| Lienzo Papel Piedra `#F7F6F2` | Blanco `#FFFFFF` y bento `#F7F7F5` |
| Borde de superficies de 1,5 px `#E5E2DC` | 1 px `#E6E5E0` (decorativo) y `#86857F` (controles) |
| Fondo neutro secundario `#F0EFEA` | Neutro `#EFEEEA` |
| Tinta `#151828` y secundario `#5C6075` | `#191919` y `#61605B` |
| Ítem activo Cielo Cobalto `#EBF0FF` / `#1B44D6` | Neutro `#EFEEEA`, texto tinta e ícono coral |
| Swatches Lima, Rosa Esmalte, Menta, Mantequilla y Carmesí `#D92D4B` | Estados (paso oscuro y tinte) y paleta de 8 series |
| Menta para cobrado, confirmado y en vivo; Mantequilla para pendiente; Carmesí para errores **y cancelaciones** | Éxito para completada y cobrada; info para confirmada; aviso para por confirmar; «En atención» en píldora de tinta con punto coral; «Cancelada» y «Anulada» en neutro, porque cancelar es una decisión y no un error |
| Fuentes Fredoka, Bricolage Grotesque y Plus Jakarta Sans; JetBrains Mono para g, ml, horarios y códigos | Inter; JetBrains Mono solo para códigos y fórmulas; horas en Inter tabular |
| Utilidades `tactil` y `tactil-ficha` | Se retiran |
| Radios bento de 20–22 px y control de 14 px | 16 px y 8 px |
| Vistas públicas con `#111111` de respaldo | `marcaSegura`, con Tinta `#191919` por defecto |
| Drawer «Más» con grilla Bento 2 × 2 | Filas de 56 px, como un menú de Notion |
| **Se mantiene:** cero gradientes de IA, cero tarjetas KPI negras, cero morado, cero sombras pesadas, copy neutro en género, sidebar de 240 px, barra inferior de 5 o 4 ranuras y Drawer «Más» como hoja inferior | Igual |

---

## 11. Chequeo de coherencia (hecho antes de guardar)

| # | Contradicción encontrada | Resolución |
|---|---|---|
| 1 | El coral del equipo cae en zona muerta: blanco 4,14 y tinta 4,25 | `coral-600` `#CF4520` (ΔE 2,8) lleva el texto blanco; el coral nunca es texto |
| 2 | Ámbar `#C26D00` no sirve como texto (3,83) | El texto de aviso usa `#7D4401`; el ámbar queda solo como serie y marca |
| 3 | El secundario `#61605B` mide 6,30 y v1 pedía 7 | Nivel 3 recalibrado a AA, y el secundario no lleva datos críticos |
| 4 | El borde `#E6E5E0` mide 1,26 | Decorativo; los controles usan `#86857F` (3,70 y 3,45) |
| 5 | Bento contra blanco mide 1,07 | Lo separa el borde; gráficos y fotos nunca van sobre bento |
| 6 | Estados y gráficos comparten los cuatro colores del equipo | Pasos distintos (oscuro para estado, base para serie), más ícono y etiqueta |
| 7 | Ámbar↔esmeralda miden 7,8 en protanopía | Nunca vecinos; orden validado (CVD 17,0, normal 18,7) |
| 8 | `coral-50` ≈ `error-50` (ΔE 0,5) | `coral-50` nunca es chip |
| 9 | `coral-600`↔`error` a ΔE 13,8 | El destructivo con relleno solo vive en el diálogo, sin coral en esa vista |
| 10 | Presets de v1 casi iguales (5,9 y 7,0) | Nuevo juego, con distancia mínima de 9,1 |
| 11 | Riesgo de sesgo de género en los presets por vertical | Todas ven los 8; el orden sigue el contexto visual; cada lista mezcla oscuro y claro; cada preset aparece en ≥ 2 verticales |
| 12 | `rounded-2xl` mide 12 px en el repo | `rounded-foto` de 16 px |
| 13 | `tabular-nums` siempre, frente al método dataviz | Gana el equipo; costo medido (§3.3) |
| 14 | «Anillos» pedidos, frente al método (que desprioriza las donas) | El anillo existe solo como medidor de una razón |
| 15 | Un color de estudio claro como subrayado activo queda < 3:1 | `trazo` ≥ 3:1; la etiqueta va en tinta |
| 16 | La pose «Mantenimiento» se usaba en errores | Se retira de los errores, que no son estados vacíos |
| 17 | Series 4, 5 y 7 por debajo de 3:1 con reflejo | Leyenda, etiquetas y «Ver tabla» obligatorios |
| 18 | Hero de ≥ 48 px en teléfonos de 360 px | Compacto desde 12 caracteres |
| 19 | El CTA coral mide 3,98 con reflejo | Etiqueta de ≥ 16 px/600 (Lc 77); nunca 14 px regular sobre coral |
| 20 | El foco en el color del estudio fallaría con colores claros | El foco siempre es tinta |
| 21 | Hoy «Por confirmar» y «Confirmada» se pintan igual | Aviso e info |
| 22 | Toggles y checkbox en coral diluirían sus cinco usos | Van en tinta |
| 23 | El «Abrir atención» de la cabecera y el «Nueva cita» de la página serían dos coral | Una sola acción coral por vista; la otra pasa a secundario |
| 24 | ▲▼ no están en los subconjuntos de Inter | ↑↓ o íconos |
| 25 | Con todos los pares, la paleta completa no pasa (agenda con columnas filtradas, lista móvil) | El color de equipo es solo refuerzo: siempre con nombre o iniciales, y la agenda va facetada. En formas de todos los pares, máximo 3 series |
| 26 | La mascota en «pedidos de la vitrina» parecía violar «nunca en la vitrina» | Se verificó que es el panel interno (`app/vitrina/page.tsx`), no `/s/[slug]` |
| 27 | «Por especialista» pintaba cada barra con su color de equipo, y el método pide un color por serie | Barras ordenadas en azul, con el nombre en el eje |
| 28 | La agenda actual tiene tres vistas (Día, Semana y Mes) y el borrador solo dibujaba dos | Se conservan las tres; Mes queda especificada en §5.6 |

---

## Anexo A. Prompts para Google Stitch

Cada prompt es autónomo: pégalo tal cual. Todos comparten la misma base (Inter, `#FFFFFF`, `#F7F7F5`, `#191919`, `#61605B`) para que las cuatro pantallas se vean del mismo sistema.

**A1 · Agenda de hoy (app, estilo Notion), móvil**

> **Pantalla:** móvil 390 × 844 de «Veli», software para estudios de belleza. Estilo limpio y moderno, como Notion: fondo blanco, mucho aire, cero decoración.
> **Colores:** fondo #FFFFFF; bloques #F7F7F5 con borde 1 px #E6E5E0; texto #191919; secundario #61605B; bordes de controles 1 px #86857F; acento coral #D94E2A solo donde se indica; botón primario #CF4520 con texto blanco.
> **Tipografía:** Inter. Título de 28 px, peso 800, tracking −3 %. Cuerpo de 16 px. Horas con cifras tabulares.
> **De arriba abajo:**
> 1. Título «Agenda» a la izquierda y, a la derecha, el botón «Nueva cita» (#CF4520, texto blanco de 16 px peso 600, radio de 8 px, 44 px de alto).
> 2. Fila con «‹ Hoy, miércoles 2 de diciembre ›» y un control segmentado «Día | Semana | Mes»: pista #EFEEEA y segmento activo blanco con borde 1 px #86857F y texto en peso 600.
> 3. Fila horizontal de chips de especialistas en cápsula, con borde 1 px #86857F: avatar de 24 px con un anillo de 2 px de su color (#1D63DC, #C26D00, #83391E) y el nombre en 14 px («Andrés», «Sam», «Laura»).
> 4. Lista agrupada por hora. Filas blancas de 64 px con línea inferior 1 px #E6E5E0 y, a la izquierda, una barra vertical de 3 px del color de la especialista: hora «09:30» en 15 px peso 600; cliente «Valentina R.» en 16 px peso 600; «Corte y peinado · con Andrés» en 14 px #61605B. A la derecha, un chip de estado en cápsula de 24 px con ícono de 14 px y texto de 13 px peso 600: «Confirmada» #174DAA sobre #ECF3FF; «Por confirmar» #7D4401 sobre #FFF1E5; «Completada» #005E42 sobre #E1F9ED; «En atención» como píldora #191919 con texto blanco y un punto #D94E2A de 8 px.
> 5. Entre las filas de 10:30 y 11:00, una línea horizontal de 2 px #D94E2A con un punto de 8 px a la izquierda y la etiqueta «10:42» en #191919 sobre una píldora blanca.
> 6. Barra inferior blanca con línea superior 1 px #E6E5E0 y 5 ítems (Atención, Agenda, Clientes, Finanzas, Más), ícono de 24 px y etiqueta de 12 px. El activo, «Agenda», con ícono #D94E2A y etiqueta #191919 en peso 600; el resto en #61605B.
> **Evitar:** fondo beige o crema, sombras en las tarjetas, bordes inferiores gruesos o efecto 3D, tickets troquelados, degradados, violeta, emoji, tarjetas negras y texto en coral.

**A2 · Finanzas `/reportes` (app, estilo Notion), escritorio**

> **Pantalla:** escritorio 1440 × 1024 de «Veli»: panel de finanzas de un estudio de belleza, estilo Notion (sobrio, blanco, aireado).
> **Colores:** fondo #FFFFFF; bloques #F7F7F5 con borde 1 px #E6E5E0; texto #191919; secundario #61605B; bordes de controles #86857F; coral #D94E2A solo en la navegación activa. Datos en azul #1D63DC y ámbar #C26D00. Variación buena en #005E42 y mala en #9C1E34.
> **Tipografía:** Inter. Título de 28 px, peso 800, tracking −3 %. Todas las cifras con números tabulares.
> **Estructura:**
> 1. Barra lateral izquierda de 240 px en #F7F7F5 con borde derecho 1 px #E6E5E0: nombre del estudio arriba; ítems de 14 px #61605B con ícono de 18 px; el activo, «Finanzas», con fondo #EFEEEA, texto #191919 en peso 600 e ícono #D94E2A.
> 2. Contenido con margen de 32 px: título «Finanzas» y pestañas con subrayado «Resumen · Servicios y tienda · Equipo y nómina · Insumos y rentabilidad»; la activa en #191919 peso 600 con subrayado de 2 px #D94E2A.
> 3. Fila de filtros: «Noviembre ▾», «vs. octubre ▾» y «Todo el equipo ▾», como botones blancos con borde 1 px #86857F y radio de 8 px.
> 4. Cifra protagonista: la etiqueta «Cobrado en noviembre» en 14 px #61605B y debajo «$12.480.000» en 48 px peso 800, tracking −3 %, #191919; al lado, «↑ 12,4% vs. octubre» en 13 px peso 600 #005E42.
> 5. Bloque #F7F7F5 (borde 1 px #E6E5E0, radio de 16 px) con 4 tarjetas blancas (borde 1 px, radio de 12 px): «Ticket promedio $84.300», «Citas atendidas 148», «Ocupación 72%» con un medidor lineal #1D63DC sobre #ECF3FF, y «Gastos $3.920.000 ↑ 8,1%» con la variación en #9C1E34 (subir los gastos es malo). Cada tarjeta lleva una línea de tendencia gris #86857F de 12 puntos con el último punto en azul #1D63DC.
> 6. Dos tarjetas blancas lado a lado. «Ingresos vs. gastos»: barras agrupadas por semana (ingresos #1D63DC, gastos #C26D00), de 24 px de grosor como máximo y extremos redondeados de 4 px, cuadrícula de 1 px #E6E5E0, ejes de 12 px #61605B, leyenda arriba y un botón «Ver tabla». «Por servicio»: barras horizontales ordenadas de mayor a menor en un solo color #1D63DC, con nombre y monto en #191919.
> 7. Tabla «Servicios más vendidos»: encabezados de 13 px peso 600 #61605B, filas de 48 px con línea inferior 1 px #E6E5E0 y montos alineados a la derecha.
> **Evitar:** donas, doble eje, cifras de colores, tarjetas negras, ilustraciones o mascotas, beige, sombras, degradados y violeta.

**A3 · Vitrina pública (estilo Airbnb), móvil y escritorio**

> **Pantallas:** dos marcos de la vitrina pública de «Casa Nativa», un estudio de peluquería: móvil 390 × 844 y escritorio 1440 × 1024. Estilo Airbnb: blanco, la fotografía manda y no hay cajas alrededor de las tarjetas.
> **Color del estudio:** relleno #8EC3E6 con texto e íconos #191919 y borde 1 px #669ABC (es un color claro). Solo pinta el botón de búsqueda, el botón «Reservar» y el estado activo. Todo lo demás: fondo #FFFFFF, texto #191919, secundario #61605B y bordes #E6E5E0.
> **Tipografía:** Inter. Títulos de tarjeta en 15 px peso 600. Precios con cifras tabulares.
> **Tarjeta de servicio (en las dos pantallas):** foto cuadrada 1:1 con esquinas de 16 px, sin borde, marco ni fondo. Arriba a la izquierda, una píldora blanca con sombra suave y texto de 12 px peso 600 #191919 («Popular» o «Favorito del estudio»). Arriba a la derecha, un corazón de contorno blanco. Debajo, sobre el blanco: «Corte y peinado» en 15 px peso 600, «60 min · con Laura» en 14 px #61605B y «$60.000» en 15 px peso 600.
> **Servicios de ejemplo,** con fotos reales de cabello y luz natural: Corte y peinado $60.000 · Balayage desde $380.000 · Color global desde $180.000 · Keratina $250.000 · Corte infantil $35.000 · Peinado para evento $90.000.
> **Móvil:**
> 1. Arriba, una cápsula de búsqueda flotante de 56 px, blanca, con borde 1 px #E6E5E0 y sombra muy suave: lupa, «¿Qué te quieres hacer?» en 14 px peso 600 y debajo «Cualquier especialista · Cualquier día» en 12 px #61605B. A la derecha, un botón circular de filtros con borde 1 px #86857F.
> 2. Chips en cápsula con ícono: «Todo» (activo: relleno #8EC3E6, borde #669ABC, texto #191919 peso 600), «Corte», «Color», «Peinado», «Tratamientos» y «Eventos» (inactivos: blancos con borde 1 px #86857F).
> 3. Un carrusel horizontal «Más reservados» y luego una grilla de 2 columnas con las tarjetas.
> 4. Al final, una tarjeta horizontal blanca con sombra muy suave: «Tarjeta de sellos · tu décimo corte es gratis».
> 5. Barra inferior blanca y minimalista con «Explorar», «Guardados» y «Mis citas»; el activo con ícono #669ABC y etiqueta #191919 peso 600.
> **Escritorio:**
> 1. Cabecera blanca de 80 px con el logo y el nombre del estudio a la izquierda. En el centro, una cápsula de 64 px con tres segmentos («Servicio | Especialista | Fecha») y un botón circular de 48 px #8EC3E6 con lupa #191919.
> 2. Debajo, una fila de categorías con ícono de 24 px sobre la etiqueta de 12 px; la activa con subrayado de 2 px #669ABC.
> 3. Grilla de 5 columnas de tarjetas, con 24 px entre columnas y 40 px entre filas.
> 4. Debajo, tres tarjetas promocionales horizontales blancas con sombra muy suave (paquete, bono de regalo y tarjeta de sellos).
> **Evitar:** bordes o cajas alrededor de las tarjetas de foto, un botón «Reservar» en cada tarjeta, texto blanco sobre el celeste, coral, mascotas, beige, degradados y violeta.

**A4 · Fidelidad y billetera (retención), móvil**

> **Pantallas:** dos marcos móviles 390 × 844 de la billetera de fidelidad de una persona cliente de «Barbería Norte». Estilo limpio: blanco, sin troqueles ni perforados.
> **Color del estudio:** Cacao #4A3428 con texto blanco. El resto: fondo #FFFFFF, texto #191919, secundario #61605B y bordes #E6E5E0 y #86857F.
> **Tipografía:** Inter. Títulos de 20 px, peso 700, tracking −2,5 %. Códigos en JetBrains Mono de 14 px, peso 500.
> **Marco 1 · Billetera:**
> 1. Cabecera con el logo y «Barbería Norte».
> 2. Tarjeta blanca con borde 1 px #E6E5E0 y esquinas de 16 px: «Tarjeta de sellos». Grilla de 5 × 2 círculos de 44 px: siete rellenos #4A3428 con un check blanco, dos blancos con borde 1 px #86857F y el último con un ícono de regalo. Debajo, «7 de 10 sellos · te faltan 3 para un corte gratis» en 14 px.
> 3. «Saldo prepago» con «$120.000» en 28 px peso 800.
> 4. Lista «Cupones»: tarjetas blancas con borde 1 px, con un ícono de ticket sobre un cuadrado #EFEEEA, «15% en arreglo de barba» en 16 px peso 600, «Vence el 15 dic.» en 14 px #61605B, el código «NORTE-4821» en mono y un botón «Copiar» con borde 1 px #86857F.
> **Marco 2 · Logro:** hoja inferior blanca con esquinas superiores de 16 px sobre un fondo atenuado. Un gato minimalista y adulto de 120 px: silueta geométrica plana #191919, ojos almendrados blancos y un collar #D94E2A, sentado sosteniendo un sello. Debajo, «¡Completaste tu tarjeta!» en 20 px peso 700, «Tu próximo corte va por cuenta de la casa.» en 15 px y el botón «Reservar mi premio» #4A3428 con texto blanco de 16 px peso 600, radio de 8 px y ancho completo.
> **Evitar:** tickets con muescas o perforados, sellos girados, contornos gruesos, confeti, un gato infantil o con rubor, pasteles, beige, degradados y violeta.

---

## Anexo B. Método de medición

Los scripts se ejecutaron en una carpeta temporal y no forman parte del repo.

**Verificación del propio documento** (después de escribirlo):
- El bloque TS de §2.5 se extrajo de este archivo y se ejecutó tal cual con Node 24.14: reproduce sus dos tablas, valor por valor.
- El bloque CSS de §10.2 se extrajo y se compiló tal cual, solo y con el override heredado de `globals.css:64–69`. Se revisaron 38 utilidades (las del «Uso típico», las del color del estudio y al menos una de cada familia de tokens), variantes `sm:`, `lg:` y `hover:` incluidas.
- Los 47 pares del Anexo C se recalcularon desde cero: 0 fallas.
- Las referencias al repo (archivo y línea) y los 29 íconos lucide se comprobaron uno por uno.

- **Contraste:**
  - WCAG 2.x con la fórmula de luminancia relativa.
  - APCA (Lc) con la implementación del validador del método dataviz.
  - Velo de reflejo: +0,05 a la luminancia de los dos colores.
- **Distancias:** ΔE en OKLab × 100.
- **Ajustes de tono** (`coral-600`, pasos oscuros de los estados, `trazo`): se baja L en OKLCH conservando tono y croma, y se reduce el croma solo si el color sale de sRGB.
- **Paleta categórica:**
  - `validate_palette.js` del método dataviz: banda de luminosidad 0,43–0,78, croma ≥ 0,10, daltonismo según Machado 2009 (protanopía y deuteranopía, ΔE ≥ 8 entre vecinos), piso de visión normal ≥ 15 y contraste ≥ 3:1.
  - Búsqueda exhaustiva de órdenes (5040 por combinación de tonos), con el slot 1 fijo en azul y el carmesí en el slot 5 o después.
  - Descenso por coordenadas sobre una rejilla OKLCH para los cuatro tonos agregados.
  - Prueba de todos los pares (`--pairs all`): la paleta completa falla (oliva↔ámbar ΔE 1,6 en deuteranopía; carmesí↔canela 11,9 con visión normal) y los 3 primeros slots pasan (18,5 y 18,7).
- **Referencias Refero:** cada contraste se midió sobre el lienzo de su propio sistema: Notion `#f6f5f4`, Airbnb `#f7f7f7` y Headspace `#f9f4f2`.
- **Presets:**
  - `marcaSegura` sobre los 18 colores de prueba y 18 candidatos.
  - Selección por la máxima distancia mínima entre opciones, con texto ≥ 7:1 y ΔE ≥ 15 al error.
- **Tipografía:**
  - fontTools 4.56.0 sobre `Inter[opsz,wght].ttf` de `github.com/google/fonts`: ejes, rasgos OpenType, `cmap` y anchos con `tnum`, instanciando `opsz` igual al tamaño como hace `font-optical-sizing: auto`.
  - CSS de la API de Google Fonts para los rangos unicode del subconjunto latin.
- **Tailwind:** `compile()` de `@tailwindcss/node` 4.2.2 del proyecto, con el bloque de §10.2 y con el override heredado de `globals.css:64–69`.
- **Íconos:** nombres comprobados en las declaraciones de tipos de lucide-react 1.7.0.
- **Repo:** solo lectura de los archivos citados; no se modificó nada fuera de este documento.

---

## Anexo C. Los 47 pares de contraste (0 fallas)

| # | Texto o marca / fondo | Uso | WCAG | Reflejo | Lc | Mínimo |
|---|---|---|---|---|---|---|
| 1 | tinta / blanco | Texto principal | 17,58 | 10,03 | 104 | 12 |
| 2 | tinta / bento | Texto principal en bento | 16,39 | 9,38 | 100 | 12 |
| 3 | tinta / neutro | Ítem activo, chip neutro, celda seleccionada | 15,14 | 8,70 | 94 | 12 |
| 4 | tinta / `coral-50` | Texto sobre acento coral | 15,63 | 8,96 | 96 | 12 |
| 5 | blanco / tinta | Chip «En atención», tooltip, toast | 17,58 | 10,03 | 107 | 12 |
| 6 | `tinta-2` / blanco | Secundario y placeholder | 6,30 | 5,08 | 81 | 4,5 |
| 7 | `tinta-2` / bento | Secundario en bento | 5,87 | 4,75 | 77 | 4,5 |
| 8 | `tinta-2` / neutro | Secundario en chip neutro e ítem activo | 5,43 | 4,41 | 71 | 4,5 |
| 9 | `tinta-2` / `coral-50` | Secundario sobre acento coral | 5,60 | 4,54 | 73 | 4,5 |
| 10 | blanco / `coral-600` | Botón primario (16 px/600) | 4,64 | 3,98 | 77 | 4,5 |
| 11 | blanco / `coral-700` | Botón primario en hover o presionado | 5,43 | 4,52 | 81 | 4,5 |
| 12 | éxito / `exito-50` | Chip de éxito | 7,08 | 5,43 | 80 | 7 |
| 13 | éxito / blanco | Texto de éxito y delta bueno | 7,84 | 5,98 | 87 | 7 |
| 14 | éxito / bento | Éxito en bento | 7,31 | 5,59 | 82 | 7 |
| 15 | info / `info-50` | Chip de info | 7,03 | 5,39 | 79 | 7 |
| 16 | info / blanco | Texto de info | 7,84 | 5,98 | 87 | 7 |
| 17 | info / bento | Info en bento | 7,31 | 5,59 | 82 | 7 |
| 18 | aviso / `aviso-50` | Chip de aviso | 7,03 | 5,40 | 80 | 7 |
| 19 | aviso / blanco | Texto de aviso | 7,78 | 5,95 | 87 | 7 |
| 20 | aviso / bento | Aviso en bento | 7,25 | 5,56 | 82 | 7 |
| 21 | error / `error-50` | Chip de error | 7,07 | 5,40 | 78 | 7 |
| 22 | error / blanco | Mensaje de error y delta malo | 7,93 | 6,03 | 86 | 7 |
| 23 | error / bento | Error en bento | 7,39 | 5,64 | 81 | 7 |
| 24 | blanco / error | Botón destructivo (en el diálogo) | 7,93 | 6,03 | 91 | 7 |
| 25 | `borde-control` / blanco | Inputs, checkbox, toggle apagado | 3,70 | 3,30 | 65 | 3 |
| 26 | `borde-control` / bento | Control sobre bento | 3,45 | 3,08 | 60 | 3 |
| 27 | error / blanco | Borde de input inválido | 7,93 | 6,03 | 86 | 3 |
| 28 | tinta / blanco | Anillo de foco | 17,58 | 10,03 | 104 | 3 |
| 29 | coral / blanco | Indicador activo, línea «Ahora», punto | 4,14 | 3,62 | 67 | 3 |
| 30 | coral / bento | Marca coral sobre bento | 3,86 | 3,39 | 63 | 3 |
| 31 | coral / tinta | Punto coral dentro de la píldora de tinta | 4,25 | 2,77 | 33 | 3 |
| 32 | coral / `coral-50` | Anillo de progreso sobre su pista | 3,68 | 3,24 | 59 | 3 |
| 33 | serie 1 / `info-50` | Medidor sobre su pista | 4,87 | 4,07 | 69 | 3 |
| 34 | serie 1 / blanco | Azul pizarra | 5,43 | 4,52 | 76 | 3 |
| 35 | serie 2 / blanco | Ámbar | 3,83 | 3,39 | 65 | 3 |
| 36 | serie 3 / blanco | Canela | 8,17 | 6,16 | 88 | 3 |
| 37 | serie 4 / blanco | Oliva | 3,27 | 2,96 | 60 | 3 |
| 38 | serie 5 / blanco | Fucsia | 3,30 | 2,98 | 60 | 3 |
| 39 | serie 6 / blanco | Carmesí | 6,37 | 5,12 | 80 | 3 |
| 40 | serie 7 / blanco | Lago | 3,04 | 2,78 | 57 | 3 |
| 41 | serie 8 / blanco | Esmeralda | 5,26 | 4,40 | 76 | 3 |
| 42 | `borde-control` / blanco | Chispa de tendencia | 3,70 | 3,30 | 65 | 3 |
| 43 | `borde` / blanco | Borde decorativo de tarjeta | 1,26 | 1,25 | 13 | — |
| 44 | `borde` / bento | Borde decorativo de bento | 1,18 | 1,17 | 8 | — |
| 45 | bento / blanco | Bento contra lienzo (lo separa el borde) | 1,07 | 1,07 | 0 | — |
| 46 | `eje` / blanco | Línea base de gráfico (recesiva) | 1,80 | 1,74 | 34 | — |
| 47 | neutro / blanco | Pista de medidor y hover | 1,16 | 1,15 | 8 | — |

**Usos medidos y descartados** (por eso no están arriba):

| Uso | Medido |
|---|---|
| Blanco sobre el coral `#D94E2A` | 4,14:1 |
| Tinta sobre el coral `#D94E2A` | 4,25:1 |
| Ámbar `#C26D00` como texto | 3,83:1 |
| Lago sobre bento | 2,84:1 |
| Coral AAA `#A72A01` | 7,06:1, descartado por ΔE 6,6 al carmesí |
