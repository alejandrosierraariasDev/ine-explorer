# ine-explorer

Producto construido por la fábrica de software con agentes (`ai-software-factory`). Licencia MIT.

## Qué hace

Aplicación web de una sola página, en español, que responde a una pregunta: **¿han ganado o perdido poder adquisitivo los salarios frente a los precios en España?** Está pensada para cualquier persona interesada en datos públicos; no requiere conocimientos técnicos.

Al abrirla (`/`) se ve:

- Una cabecera con la marca «ine-explorer» (en negrita y con el color de acento) y una navegación con tres saltos: «Gráfico» (`#grafico`), «Datos» (`#datos`) y «Fuentes» (`#fuentes`). Se recorre con el tabulador y cada enlace muestra un anillo de foco de 3 px con el color de acento; a 375 px no desborda. Todos sus colores salen de tokens `--color-*`, y ninguna regla que alcance a la cabecera usa en una propiedad de color, borde, fondo o contorno un token que no sea de color: el anillo de foco de los enlaces del nav es el global (`:focus-visible`), y el que toma su ancho y su separación de `--focus-ring-width` y `--focus-ring-offset` se limita a los enlaces de las fichas y del pie (`.source a:focus-visible, footer a:focus-visible`), con cada token en su propiedad (`outline-width`, `outline-color`, `outline-offset`). Los dos miden lo mismo: 3 px de ancho y 2 px de separación. Lo comprueba en el navegador `tests/e2e/nav.spec.ts`, que arranca la aplicación con las respuestas grabadas del INE.
- El título «IPC frente a salarios».
- Tipografía propia: el titular va en **Fraunces** (fina, peso 300, interletra −0,03 em y tamaño con `clamp()` entre 2,5 y 3 rem) y la interfaz, el texto y los datos en **Geist**. Las dos fuentes son variables, tienen licencia OFL y se sirven desde el propio sitio (`/fonts/fraunces.woff2` y `/fonts/geist.woff2`, con `font-display: swap`): la portada no pide nada a otros dominios. Los ficheros y sus licencias están en `public/fonts/`. El cuerpo se ve con tres tamaños a cualquier ancho de pantalla: el texto del gráfico (0,8 rem, 12,8 px) y el texto base (1 rem, 16 px), en escala modular de razón 1,25, y el dato clave, que es el protagonista: el texto mayor de la página tras el titular (`clamp()` entre 3,5 y 4,5 rem, 56–72 px, peso 400), con su frase de contexto justo debajo. A 1280×800 el titular, el dato y el gráfico se ven enteros sin hacer scroll, y todas las cifras son tabulares (`font-variant-numeric: tabular-nums`). El texto del gráfico está dentro de un SVG que se escala con su tarjeta; para que se vea siempre a 12,8 px, el SVG no pasa de 800 px de ancho (el de su `viewBox`, centrado en la tarjeta: ahí una unidad es un píxel) y, en tarjetas más estrechas, el token `--font-size-chart` divide ese tamaño por la proporción entre el ancho de la tarjeta y esos 800 px (`100cqw` y `tan(atan2())`, que necesitan un navegador de 2023 o posterior). Lo comprueba en el navegador `tests/e2e/typography.spec.ts`, que mide el tamaño con que se pinta cada texto a 360, 375, 768 y 1280 px.
- Una frase con el resultado, por ejemplo «Entre 2022 y 2024, los salarios han perdido un X,X % de poder adquisitivo frente al IPC». Se calcula con la variación del coste salarial y del IPC entre el primer y el último año comunes de ambas series.
- Un gráfico SVG con las dos series (IPC y Salarios) en base 100 en el primer año común. La portada compara niveles: si el INE (o un doble de pruebas) devuelve la serie del IPC como tasas de variación anual en vez de índice (lo dice su nombre o ningún valor llega a 30), los niveles anuales se encadenan desde esas tasas (el primer año vale 100 y cada año sube la tasa media de sus meses), en lugar de leer las tasas como si fueran niveles. Sus puntos se pueden recorrer con el teclado (Tab y flechas). Va dentro de una tarjeta con el fondo del token `--superficie`, con el eje Y numerado sobre una rejilla suave y con el nombre de cada serie junto a su último punto (visible desde el primer momento, también mientras las líneas se dibujan al entrar en pantalla: una animación de 0,2 s que no existe con `prefers-reduced-motion`). El IPC se dibuja con línea continua y los salarios con línea discontinua (trazo de 4 px, con huecos tan largos como los guiones), para distinguirlos sin depender del color, también en una captura en escala de grises. Todos los colores, espacios y tamaños de letra salen de los tokens de `:root`.
- Sobre el gráfico, un título que dice si los salarios han ganado o perdido poder adquisitivo frente al IPC; sale del signo de la cifra clave, así que siempre coinciden. Dentro del gráfico, una nota dice en qué tramo el IPC sube más que los salarios, con sus años («IPC sube más que salarios en 2022» o «IPC sube más que salarios: 2021–2023»). Va pegada al punto del IPC del último año de ese tramo, en dos líneas encima del punto (debajo si no cabe por arriba) y unida a él por una guía corta; se lee entera a cualquier ancho y bajo el gráfico no queda ningún trazo. Lo comprueba en el navegador `tests/e2e/note-hooks.spec.ts`, por las marcas `grafico`, `nota-ipc-2022`, `punto-ipc-2022` y `tarjeta-grafico`. Se calcula con los datos mostrados, comparando cuánto varía cada serie de un año al siguiente: si hay varios tramos se anota el más largo y, si duran lo mismo, aquel en que el IPC saca más ventaja. Si en ningún año mostrado el IPC sube más, no hay anotación. El gráfico muestra los años comunes de las últimas 100 observaciones de cada serie (el máximo que admite el INE por consulta): con el IPC mensual, algo más de ocho años.
- Los años del eje horizontal se leen sin pisarse. Hasta 640 px de ancho el eje rotula solo algunos años, repartidos por igual y siempre con el primero y el último de la serie (con 2018–2026: 2018, 2020, 2022, 2024 y 2026); en pantallas más anchas, todos. Los años sin rótulo conservan su punto en el gráfico y su fila en la tabla, y la anotación sigue marcando su tramo en la posición de esos años. Lo comprueba en el navegador `tests/e2e/axis-years.spec.ts`.
- La fuente de cada serie: operación y tabla del INE (con enlace), filtros aplicados y fecha del último dato.
- Un aviso si los datos están desactualizados (más de 365 días desde su última actualización) y, si el INE falla pero hay un resultado anterior guardado, un aviso «Se muestran los últimos datos guardados: datos del aaaa-mm-dd (hh:mm).».
- Si el INE no está disponible y no hay nada guardado, el mensaje «Datos no disponibles: el INE no responde en este momento.»
- Pie con la atribución al Instituto Nacional de Estadística (INE).
- En la cabecera, detrás del nav de anclas, el enlace «Relaciones» (`relaciones.html`, también `/relaciones`): una página con la variación anual del IPC general de España, mes a mes. Encima del gráfico de líneas (un punto por mes) va una frase con el último valor y su mes («En octubre 2026, la variación anual del IPC general de España fue de +3,1 %.»); debajo, la fuente «INE – Índice de Precios de Consumo» enlazada a la tabla del INE, y el botón «Ver tabla de datos» muestra la tabla (Mes, Variación anual %) con una fila por punto. El gráfico, la frase y la tabla los dibuja en el navegador `relaciones.js` leyendo **solo** la consulta «serie» (`data/serie/ipc-general/espana.json`, FACT-55; con los mismos registros que el fichero propio `data/ipc-variacion-anual.json`, formato en `public/data/README.md`, y su estado en la cabecera `X-Ipc-Estado` para los avisos); el navegador nunca consulta al INE ni otra fuente. En la web publicada la respuesta precalculada de «serie» está en `dist`, así que la página tiene datos aunque la construcción no descargue nada. Lo comprueba también, contra `baseURL`, `tests/e2e/relaciones-serie.spec.ts`. El gráfico se dibuja al ancho de su tarjeta, así que a 360, 768 y 1280 px no hay scroll horizontal. Lo comprueba en el navegador `tests/e2e/relaciones.spec.ts`.
- Debajo, en «Relaciones», la **cuadrícula de calor de la tasa de paro** (INE, EPA): 19 filas (las 17 comunidades autónomas, Ceuta y Melilla; sin total nacional ni provincias) por los 12 últimos trimestres, con una leyenda del mínimo y el máximo mostrados. La dibuja `relaciones-calor.js` (`src/heatmap-page.ts`, `src/heatmap-view.ts`) con el sistema de gráficos de `relaciones-view.ts` (sus ejes, su leyenda y su geometría), leyendo **solo** la consulta «comparar territorios» `comparar/paro-ccaa.json`, fuera de `/data/`, así «Relaciones» solo pide ahí la consulta «serie»; la cuadrícula de la portada pide la misma respuesta en la dirección del contrato, `data/comparar/paro-ccaa.json`. La app la sirve desde su capa de datos (`src/paro-data.ts` + `serveParo` en `src/ipc-route.ts`): la descarga del MCP del INE (5 pasos en una sesión) con su propia caché (`CACHE_TTL_SECONDS`/`SERIE_CACHE_TTL_SECONDS`), el último dato bueno si el INE falla y el estado en `X-Ipc-Estado`. No hay fichero versionado con cifras: la web estática solo la lleva si se construye con `INE_MCP_URL`.
- Debajo de la tabla, el **gráfico del IPC** («Variación anual del IPC general, mes a mes»): el mismo gráfico, frase y avisos que «Relaciones», con la tabla de datos siempre a la vista (`tabla-ipc`, sin botón, como en la web publicada), con los datos de la consulta «serie» (`data/serie/ipc-general/espana.json`) y **solo** de ella; el navegador no pide nada al INE ni a otra fuente. El documento de la portada no cambia: el script de exploración (`explore.js`) carga `ipc-portada.js` (`src/ipc-portada-page.ts`), que pide la consulta y, cuando llega la respuesta, añade la sección (ya con sus datos y avisos, o con el mensaje de error) al final de `<main>` y su hoja a la cabecera: la sección nunca está a medias. Los avisos de último dato bueno y de cambios salen del estado que acompaña a la respuesta (cabecera `X-Ipc-Estado`), con el mismo texto que en «Relaciones». La etiqueta del último valor dice «+3,1 % anual» (el único texto que es solo una cifra con «%» es el dato clave) y todo el texto de la sección usa los tamaños de la portada (12,8 px en el gráfico y 16 px). Lo comprueban `src/ipc-portada-page.test.ts`, `tests/integration/ipc-portada.int.test.ts` y, en el navegador, `tests/e2e/ipc-portada.spec.ts`.
- La sección **«Relaciones»** (`seccion-relaciones`, FACT-71), al final de `<main>` de la portada: ocupados por sector de la EPA (agricultura, industria, construcción y servicios) por trimestre, solo España y en miles de personas, en un **gráfico de áreas apiladas** con su leyenda de 4 entradas, una frase con el peso de los servicios en el total de ocupados del último trimestre («En el T3 2026, los servicios concentran el 76,2 % de los ocupados en España.»), la fuente (EPA del INE, con enlace a su tabla) y una tabla con una fila por trimestre y una columna por sector. No tiene interacción (ni tooltip, ni selector, ni botones). El documento de la portada no cambia: `public/explore.js` (y, sin gráfico de salarios, una etiqueta en `htmlOf`) carga `/relaciones-areas.js` (`src/ocupados-page.ts`, funciones de `src/ocupados-view.ts`), que pide **solo** la consulta «ocupados-sector» (`/data/ocupados-sector/espana.json`) y añade la sección, siempre presente: si la consulta falla o no trae datos, muestra el aviso «No se han podido cargar los datos de ocupados por sector…» (`relaciones-aviso`) en lugar del gráfico, y el resto de la página sigue igual. La consulta la sirve la app con su propia caché (`SERIE_CACHE_TTL_SECONDS`): `src/ocupados-data.ts` hace las 5 llamadas al MCP (operación EPA, tabla de ocupados por sector, variables, valores y datos, 40 trimestres), y si una actualización falla se siguen sirviendo los últimos datos buenos con el aviso «Mostrando el último dato disponible del dd/mm/aaaa…» (cabecera `X-Ipc-Estado`). En la web estática, `public/data/ocupados-sector/espana.json` es una **muestra grabada con la forma de las respuestas del MCP** (no son cifras publicadas por el INE); con `INE_MCP_URL`, `scripts/fetch-ipc-data.mjs` la sustituye por la descarga real. Lo comprueban `src/ocupados*.test.ts`, `tests/integration/ocupados.int.test.ts` y, en el navegador, `tests/e2e/relaciones-areas.spec.ts`.
- Todo ello en una rejilla de tarjetas (cifra clave, gráfico, fuentes y tabla) que solo cambia la colocación, no el orden del documento: una columna en móvil y tableta y, desde 1026 px de ancho, las fuentes y la tabla lado a lado. La separación sale del token `--space-4` (16 px) y nunca hay scroll horizontal.

Los datos proceden del servidor MCP oficial del INE: operación IPC (id 25, tabla general nacional) y Encuesta Trimestral de Coste Laboral (id 303, coste salarial total).

**Historias entregadas:** el repositorio guarda evidencias de calidad de las historias FACT-8 a FACT-24, FACT-26 a FACT-29 y FACT-31 a FACT-40 (`qa/evidence/`; incluye FACT-16, de tamaño del producto y duración del rendimiento; no hay fichero de evidencia de FACT-25 ni de FACT-30). El código recoge: frase de poder adquisitivo, gráfico comparativo accesible por teclado y responsive, fuentes y periodo de cada serie, aviso de datos desactualizados, caché de la portada con calentamiento al arrancar, datos guardados como respaldo si el INE falla, y el rediseño visual (tipografía, rejilla de tarjetas, titular, dato clave, anotación del gráfico y eje de años; ver `tests/e2e/`). El texto original de cada historia no está en el repositorio, por lo que no se detalla historia por historia ni se puede afirmar qué cambió en concreto FACT-30. FACT-30 es la que pasa ahora a producción.

## Cómo arrancarla

Requisitos:

- Node.js 22 (el `Dockerfile` usa `node:22-alpine`) y npm.
- Un servidor MCP del INE accesible (ver «Dependencias externas»).
- Para contenedores: Docker con Compose.

En local:

```bash
npm ci
npm run build
INE_MCP_URL=http://localhost:8000/mcp npm start
```

Se abre en <http://localhost:8080/>. Sin `INE_MCP_URL` la aplicación no arranca (error `INE_MCP_URL no definida`).

Con contenedores (arranca el MCP del INE y la aplicación):

```bash
docker compose up --build
```

También se abre en <http://localhost:8080/>. El MCP tarda en estar listo (instala `uv` y descarga el servidor; hasta ~3 minutos) y la app espera a que esté sano.

**Cuándo está lista:** `GET /health` responde `503` (`starting`) mientras la app calienta la portada y `200` (`ok`) cuando ya puede servirla con datos. Al arrancar, la app pide los datos al MCP y, si falla o tarda más que el límite de la página (la primera consulta a un MCP recién arrancado es lenta), lo reintenta cada 2 s. Así, quien espera a `/health` (Compose, la publicación, las pruebas) encuentra el gráfico en su primera visita. Si pasados 60 s sigue sin datos, `/health` pasa a `200` igualmente y la portada muestra el mensaje de datos no disponibles hasta que el INE responda. Después de la portada calienta también la tasa de paro de la cuadrícula de «Relaciones» (consulta «comparar territorios»): la primera descarga de la EPA contra un MCP recién arrancado recorre el catálogo de tablas del INE y puede pasar de 20 s, así que se intenta hasta 3 veces; si aun así falla, la primera visita lo vuelve a intentar. Por último calienta igual los ocupados por sector de la sección «Relaciones» (EPA), dentro de los mismos 60 s: la primera visita encuentra también ese gráfico. Si aun así la primera consulta de la sección falla, el navegador la repite 2 veces más, a 1,5 s una de otra, antes de mostrar el aviso. El MCP de prueba (`scripts/mock-mcp.mjs`) no sirve los ocupados por sector: con él `/health` tarda esos 60 s en pasar a `200`.

Sin acceso al INE se puede usar el MCP de prueba (`scripts/mock-mcp.mjs`), con el mismo protocolo que el MCP real. Elige la respuesta por los argumentos de cada llamada: para el IPC y el coste salarial sirve respuestas grabadas del MCP real (`tests/fixtures/step1..5.json`); para la renta (ECV, tabla 9947) y el paro (EPA, tabla 65334) de las 17 comunidades autónomas, Ceuta y Melilla sirve **datos de prueba, no cifras del INE** (`tests/fixtures/rp-step1..5.json`, generados con el doble `tests/renta-paro-mcp.ts`: renta de 2021 a 2023 y paro de 2021 a 2022, así que el gráfico de «Relaciones» muestra 2022):

```bash
PORT=3000 node scripts/mock-mcp.mjs
INE_MCP_URL=http://localhost:3000/mcp npm start
```

## Configuración

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `INE_MCP_URL` | URL del servidor MCP del INE. Obligatoria. | Ninguno (en `compose.yaml` y `.env.example`: `http://ine-mcp:8000/mcp`) |
| `PORT` | Puerto HTTP de la aplicación. | `8080` |
| `CACHE_TTL_SECONDS` | Vigencia de la caché de la portada, en segundos. `0` desactiva la caché (cada visita vuelve a consultar el INE); un valor vacío, no numérico o negativo se ignora. El calentamiento inicial caduca igual. | `3600` (1 hora) |
| `INE_CACHE_TTL_SECONDS` | Igual que `CACHE_TTL_SECONDS`, con las mismas reglas; si está definida y no vacía, manda sobre ella. | vacía (se usa `CACHE_TTL_SECONDS`) |
| `SERIE_CACHE_TTL_SECONDS` | Vigencia de la caché de la consulta «serie» (`data/serie/ipc-general/espana.json`, que alimenta el gráfico del IPC de la portada y de «Relaciones») y del fichero `data/ipc-variacion-anual.json`, en segundos, con las mismas reglas. Al caducar, la siguiente petición vuelve a pedir la serie al MCP. Además, cada vez que la portada se recarga con datos nuevos del INE, la serie guardada se da por caducada, para que el gráfico del IPC muestre los mismos datos que el resto de la portada. | vacía (se usa la de la portada) |
| `INE_TIMEOUT_SECONDS` | Plazo de la descarga del IPC desde el INE, en segundos. Pasado ese tiempo la descarga se da por fallida y se siguen publicando los datos anteriores con el aviso. Un valor vacío, no numérico, `0` o negativo se ignora. | `30` |
| `IPC_PERMITIR_FECHA_SIMULADA` | **Solo pruebas.** Con `1`, `POST /api/ipc/actualizar` usa el campo `fecha` del cuerpo como fecha de la descarga. Con cualquier otro valor la fecha se ignora y se usa la del reloj. | vacía (desactivada) |

`.env.example` sirve de plantilla; `compose.yaml` lee `INE_MCP_URL`, `INE_CACHE_TTL_SECONDS`, `CACHE_TTL_SECONDS`, `SERIE_CACHE_TTL_SECONDS`, `INE_TIMEOUT_SECONDS` e `IPC_PERMITIR_FECHA_SIMULADA` del entorno. Dentro de Compose la aplicación escucha en el 8080 (el `Dockerfile` fija `PORT=8080`). `scripts/mock-mcp.mjs` usa también `PORT` (por defecto 3000).

## Actualizar el IPC a demanda

`POST /api/ipc/actualizar` lanza una descarga de la serie del IPC desde el INE y responde cuando ha terminado o fallado (como mucho, `INE_TIMEOUT_SECONDS`).

- Cuerpo (opcional, JSON, máximo 1 KB): `{"fecha": "AAAA-MM-DD"}`. La fecha solo se usa con `IPC_PERMITIR_FECHA_SIMULADA=1`; si no, se ignora.
- `200` con `{"ok": true|false, "ultima_descarga": "AAAA-MM-DD", "fallo": bool, "cambios": [...]}`: `ok` es `false` si la descarga falló (error HTTP, plazo agotado o formato distinto) y se conservan los datos anteriores.
- `400` si el cuerpo no es JSON válido o, con la bandera activa, la fecha no es un día `AAAA-MM-DD`; `413` si el cuerpo pasa de 1 KB; `503` (`{"ok": false}`) si la descarga falla y aún no había datos publicados.

Desde la primera descarga a demanda, `GET /data/ipc-variacion-anual.json` sirve lo que dejó la última, sin volver a descargar. Junto al gráfico de «Relaciones» se ve el aviso que corresponda: «Mostrando el último dato disponible del dd/mm/aaaa: no se pudo actualizar desde el INE» (fecha de la última descarga correcta), «Dato nuevo: <mes> de <año>» o «Dato revisado: <mes> de <año>, antes X %, ahora Y %». El aviso dura hasta la siguiente actualización.

## Dependencias externas

- **MCP del INE** (<https://github.com/es-ine/mcp>, commit `36cba9cd`, licencia EUPL-1.2). Protocolo MCP sobre HTTP (JSON-RPC 2.0). La URL se pasa en `INE_MCP_URL` (así lo declara `qa/dependencies.json`). Exige las 5 llamadas en orden y en la misma sesión; la aplicación las hace en cada carga (`ine_select_operation`, `ine_select_multiple_tables`, `ine_select_multiple_table_groups`, `ine_select_multiple_values`, `ine_select_multiple_table_data`). De cada respuesta se leen los datos del texto de `content` (el que el MCP envía siempre, tal cual lo manda la fuente, con sus nulos: un trimestre sin dato llega como «sin dato» a la cuadrícula y a su aviso); `structuredContent.result` solo se usa si la respuesta no trae ese texto.
- Cómo se arranca: con `docker compose up` (servicio `ine-mcp`, imagen `python:3.12-slim` con `uvx --from git+https://github.com/es-ine/mcp@36cba9cd… ine-mcp`, variables `MCP_TRANSPORT=http`, `MCP_HOST=0.0.0.0`, `MCP_PORT=8000`), o por tu cuenta con esa misma receta.
- Si falla: cada petición al MCP tiene 20 s de límite y la carga completa de la página 10 s. Si se supera, la app registra el error y responde la última portada buena guardada con el aviso de fecha; si no hay ninguna, muestra el mensaje de datos no disponibles (con estado HTTP 200). Los resultados incompletos no se cachean, así que se reintenta en la siguiente visita.

## Pruebas

Scripts de `package.json`:

```bash
npm test          # unitarias e integración (vitest run; excluye tests/e2e y qa/)
npm run lint      # eslint
npm run test:e2e  # Playwright (chromium); usa QA_APP_URL o http://localhost:8080/
npm run build     # tsc + copia de index.html y de public/ (las fuentes) a dist/
```

Los tests están junto al código (`src/*.test.ts`), la integración en `tests/integration/` y la interfaz en `tests/e2e/`.

La suite de interfaz se ejecuta contra la web estática de `dist/`. Su portada es **la misma que sirve la app** (`src/portada-estatica.ts`, FACT-55): diseño de FACT-30 (marca, titular, dato clave, gráfico de IPC frente a salarios con su tabla, fichas de fuentes y pie) generado en la construcción con las respuestas grabadas del MCP del INE (`src/grabado.ts`; con `INE_MCP_URL`, `scripts/fetch-ipc-data.mjs` la rehace con la descarga del día), con el icono en ruta relativa y, en la cabecera, los enlaces del esqueleto `index.html` a «serie» y al contrato. Al cargar, `explore.js` añade al final de `<main>` el **gráfico del IPC** (`seccion-ipc`: frase de conclusión, `grafico-ipc`, avisos y la tabla `tabla-ipc` con su propio desplazamiento), que lee **solo** la consulta «serie» (`data/serie/ipc-general/espana.json`, relativa a la portada): el navegador no pide nada al INE ni a otra fuente. Lo comprueban `src/portada-estatica.test.ts`, `tests/integration/portada-estatica.int.test.ts` y, contra `baseURL`, `tests/e2e/portada-serie.spec.ts`. Por eso solo navegan a `baseURL` las pruebas de `home.spec.ts` y la de la respuesta HTTP de `performance.spec.ts`; las demás montan la portada con `setContent`. La tipografía (`tests/e2e/typography.spec.ts`) necesita que las fuentes se pidan por la red, y con `setContent` el documento no tiene origen: por eso ese fichero arranca la aplicación (`createApp` con las respuestas grabadas del INE) en un puerto libre y navega a ella; además comprueba que la web servida en `baseURL` lleva las fuentes en `fonts/`. El titular y el dato clave (`tests/e2e/hero.spec.ts`) también arrancan la aplicación, con dos juegos de datos: la serie larga real de hoy (el dato es «+0,2 %») y la misma serie sin el coste salarial del tercer trimestre de 2026, que es lo que publicaba el INE cuando se escribió la especificación (el dato es «+1,7 %»). Como la cifra la deciden los datos del día, las pruebas no la usan para encontrar el dato: lo localizan por la forma de su texto (signo, cifra con un decimal y «%») y comprueban que es único, que es un párrafo con la marca `dato-clave` cuyo siguiente hermano es el contexto (`descripcion`), que tiene el mayor tamaño tras el titular, en Geist con cifras tabulares y color de token, con el contexto 0–24 px debajo, sin desbordes a 375, 768 y 1280 px, y que a 1280×800 titular, dato y gráfico caben sin scroll. La rejilla (`tests/e2e/grid.spec.ts`) monta la portada completa que genera el servidor con las respuestas grabadas del INE (`after()` de `tests/baseline.ts`).

Mismos datos que antes del rediseño visual: `tests/fixtures/baseline/portada-dev.html` y `portada-dev-serie-larga.html` son la portada de `dev` justo antes del rediseño (commit `dc2f539`), generada con dos juegos de datos y la misma fecha: las respuestas grabadas de siempre (2024–2026) y la serie larga real (`tests/fixtures/serie-larga/step5.json`: las 100 últimas observaciones de cada tabla tal como las daba el INE el 18-12-2026, 2018–2026). Las pruebas generan la portada de ahora con esos mismos datos y comprueban que no cambia nada de lo que dice: cifra clave, frase, tabla, puntos del gráfico, nombres accesibles, fichas y pie (`src/same-data.test.ts`; por HTTP, `tests/integration/same-data.int.test.ts`) ni el árbol de accesibilidad que ve el navegador (`tests/e2e/before-after.spec.ts`). La cifra clave depende de los datos del día: con la serie larga es «+0,2 %»; si se le quita la observación más reciente del coste salarial (tercer trimestre de 2026, que el INE ya servía el 18-12-2026) sale «+1,7 %», la cifra que se veía en la web publicada el 16-12-2026 (lo reproduce la prueba de integración).

Rendimiento del gráfico frente a la versión anterior: `tests/fixtures/baseline/portada-antes.html` es la portada de antes del rediseño del gráfico (commit `f559c5b` de `dev`, que ya incluye la tabla de datos en su tarjeta, con los datos grabados de `tests/fixtures`) con lo que han añadido después estas historias que no tocan el gráfico: las fichas técnicas y el pie, el icono, el `theme-color` y el anillo de foco global, y la hoja de tipografía (fuentes autoalojadas y titular). Así ese contenido no cuenta contra el presupuesto; la hoja de la rejilla no está en la base y sí cuenta, igual que el cambio del gráfico. Cuando otra historia añada contenido ajeno al gráfico, la base se regenera con los pasos que explica `tests/baseline.ts`. Las pruebas la usan como base B y miden contra ella, en la misma ejecución, la portada actual: bytes del documento y del bloque del gráfico (`src/perf-budget.test.ts`), bytes transferidos por HTTP (`tests/integration/perf.int.test.ts`) y, en el navegador, tiempo de renderizado y tamaño transferido (`tests/e2e/render-budget.spec.ts`). Ninguna medida puede superar 1,10 veces la base. El tiempo de renderizado es el que el motor del navegador dedica a estilos, maquetación y script al cargar la portada (métricas de DevTools); el primer pintado se anota sin umbral porque Chrome lo redondea a 4 ms. La prueba del navegador va en el proyecto `rendimiento` de Playwright, que se ejecuta cuando el resto de la suite ha terminado para medir sin otros tests en marcha, y deja las cifras medidas en una anotación del informe.

Fases de calidad: el stack es `typescript` (`qa/stack.json`) y `qa/run-phases.sh` ejecuta las fases F1–F8 de `qa/phases/typescript/`: F1 análisis estático, seguridad y dependencias; F2 unitarias, cobertura y mutación (Stryker); F3 integración y contratos; F4 contrato y seguridad de API; F5 comportamiento de API (F4 y F5 no miden nada porque no hay API: `qa/gates.json` tiene `"api": false`); F6 rendimiento (k6, Lighthouse); F7 interfaz (Playwright y accesibilidad con axe); F8 sin herramientas. `qa/evaluate_gates.py` evalúa los resultados contra `qa/gates.json`; `qa/` es propiedad del QE.

## Presupuesto de LCP

La portada tiene un presupuesto de LCP (Largest Contentful Paint) de **2,5 s**, medido con Lighthouse en perfil móvil. Tras medir con Lighthouse, la CI ejecuta:

```bash
npm run check:lcp -- <informe.json | carpeta con lhr-*.json>
# o bien: LIGHTHOUSE_REPORT=<informe.json> npm run check:lcp   (sin nada, lee .lighthouseci/)
```

Siempre escribe la cifra en segundos (`LCP de la portada (Lighthouse, móvil): 2,1 s`). Si el LCP es **estrictamente mayor** que 2,5 s, escribe `Se superó el presupuesto de LCP de 2,5 s por 0,6 s` (el exceso, con un decimal y como mínimo 0,1 s) y sale con código 1, así que la entrega no sigue. Con 2,5 s exactos o menos sale con 0. Con una carpeta usa la mediana de los `lhr-*.json`. No hace falta construir antes: el script importa `src/lcp-budget.ts` directamente (Node 22 quita los tipos). El paso debe ir sin `continue-on-error`, y los pasos de entrega deben depender de él.

**Dónde se mide en la integración continua.** `npm run build` termina con `node scripts/lcp-ci.mjs` (`src/lcp-ci.ts`). En el workflow de entrega `pages.yml` (`GITHUB_ACTIONS=true` y `GITHUB_WORKFLOW=pages`, o `GITHUB_WORKFLOW_REF` apuntando a `.github/workflows/pages.yml`, aunque cambie su `name:`), el paso «Construir la web estática» ejecuta `npm ci && npm run build` (`qa/publish.json`). Ese paso va sin `continue-on-error` y antes de `configure-pages`, `upload-pages-artifact` y `deploy-pages`. En ese momento el script lanza Lighthouse CI en perfil móvil sobre la portada de `dist/` (`npx --yes @lhci/cli@0.17.0 collect --staticDistDir=dist --url=/ --numberOfRuns=3 --settings.formFactor=mobile`, en un directorio temporal) y aplica `runLcpCheck` a sus `lhr-*.json`: la cifra en segundos queda en el registro del paso. Si se supera el presupuesto, o si Lighthouse no puede medir, el paso sale con 1, la ejecución termina en fallo y no se despliega. Con el LCP dentro del presupuesto, la construcción sigue y la entrega continúa. En cualquier otro sitio (local, `pipeline.yml`, Docker) el script solo avisa y sale con 0, y el presupuesto de peso sigue igual. Para medir a mano: `LCP_CHECK=1 npm run build` (necesita Chrome o `CHROME_PATH`).

## Estructura del código

- `src/`: código del servidor y sus tests.
  - `server.ts`: servidor HTTP (`/`, `/health`, el icono y las fuentes de `/fonts/`), caché, respaldo y arranque (calentamiento con reintentos; `/health` da 503 hasta que termina).
  - `cache.ts`: caché de un valor con vigencia.
  - `session.ts`, `mcp.ts`: handshake y llamadas JSON-RPC al MCP.
  - `steps.ts`, `flow.ts`: las 5 llamadas y la selección de operaciones, tablas y filtros.
  - `points.ts`, `period.ts`, `source.ts`: lectura de datos, periodos y fuentes.
  - `compute.ts`: cálculo y frase. `stale.ts`: detección de datos antiguos.
  - `chart.ts`, `chart.render.ts`, `render.ts`: sistema de gráficos (datos del gráfico, piezas comunes de escalas y cifras, componente de dispersión de «Relaciones»), SVG y HTML (con las hojas de estilos; la de tipografía es `TYPE_STYLE`).
  - `fonts.ts`: lee las fuentes de `public/fonts/` para servirlas.
  - `ipc-data.ts`, `ipc-route.ts`: descarga de la variación anual del IPC y fichero propio `/data/ipc-variacion-anual.json`.
  - `relaciones-page.ts`, `relaciones-view.ts`: página «Relaciones» y su script de navegador (cada función se publica con su propio texto en `/relaciones.js`).
  - `cruce.ts`, `cruce-route.ts`, `dispersion-view.ts`: consulta «cruce» y dispersión de renta y paro de «Relaciones». Sus datos son ficheros propios con la respuesta de «cruce», que sirve la app desde su caché y escribe el build (con `INE_MCP_URL`) junto a la web publicada: `/data/cruce/renta-neta-media-persona/tasa-paro.json` (último año común), `…/tasa-paro/periodos.json` (años del selector, los que tienen las dos series) y `…/tasa-paro/<año>.json` (cada año).
  - `ocupados.ts`, `ocupados-data.ts`, `ocupados-route.ts`: ocupados por sector de la EPA (modelo, llamadas al MCP y consulta «ocupados-sector» con su caché). `ocupados-page.ts`, `ocupados-view.ts`: sección «Relaciones» de la portada y su script de navegador (`/relaciones-areas.js`).
  - `ipc-portada-page.ts`: gráfico del IPC de la portada (`/ipc-portada.js`, con las funciones de `relaciones-view.ts`), alimentado por la consulta «serie».
- `public/`: lo que se sirve tal cual; `fonts/` tiene Fraunces y Geist (WOFF2, subconjunto latino de Fontsource) y sus licencias OFL.
- `index.html`, `scripts/`: página estática, arranque (`start.mjs`), copia a `dist/` y MCP de prueba.
- `tests/`: `e2e/` (Playwright), `integration/`, `fixtures/` (respuestas grabadas del MCP y, en `baseline/`, la portada anterior que sirve de base de rendimiento), `fake.ts` y `baseline.ts`.
- `qa/`: calidad (gates, fases, evidencias, publicación). `docs/`: documentación.
- `Dockerfile`, `compose.yaml`, `.env.example`: contenedores y configuración. `.github/workflows/`: pipeline y publicación.

Más detalle en [docs/arquitectura.md](docs/arquitectura.md) y [docs/operacion.md](docs/operacion.md).

## Publicación

La web se publica en **GitHub Pages** con el workflow `.github/workflows/pages.yml` (lo gestiona la fábrica): en cada push a `dev`, a diario a las 06:17 UTC y a mano. Construye con lo que dice `qa/publish.json` (`npm ci && npm run build`, directorio `dist`) y luego `qa/generate-pages.py` arranca el MCP real y la app, descarga la portada ya renderizada y la guarda en `dist/` para que la página estática lleve datos reales. La URL final la asigna GitHub (no consta en el repositorio).

## Ramas

| Rama | Entorno | Quién escribe |
|---|---|---|
| `feature/<item>` | local / CI efímera | los agentes, solo en la rama de su item |
| `dev` | preproducción | solo el orquestador, por merge (QE y reglas de acuerdo + CI verde) |
| `main` | producción | solo el orquestador, por release (item completo + gates de `main`) |

Los `hotfix/*` entran por `dev`. Prohibido en `dev` y `main`: push directo, force-push, borrado y merge sin CI verde. Entrar en `dev` exige unitarias, mutación, lint, seguridad, integración, carga corta, UI exhaustiva y criterios de negocio; pasar a `main` añade rendimiento exhaustivo y de regresión, ZAP activo, humo de UI y aceptación a ciegas del PO.
