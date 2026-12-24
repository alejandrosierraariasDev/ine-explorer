# Arquitectura

## Piezas

- **Servidor HTTP** (`src/server.ts`): servidor `node:http` sin framework. Solo atiende `GET /` (portada HTML) y `GET /health` (`ok` con 200 cuando está lista; `starting` con 503 durante el calentamiento inicial); cualquier otra ruta o método devuelve 404.
- **Caché** (`src/cache.ts`): guarda un único valor, la portada, durante `CACHE_TTL_SECONDS` (1 hora por defecto; `0` desactiva la caché y cada visita vuelve a consultar el INE). Las visitas simultáneas comparten una sola carga. Solo se cachean resultados completos (frase y gráfico calculados).
- **Respaldo** (`Store.good` en `server.ts`): última portada completa y la hora en que se obtuvo; vive en memoria.
- **Cliente MCP** (`session.ts`, `mcp.ts`, `steps.ts`, `flow.ts`): habla JSON-RPC por HTTP con el MCP del INE.
- **Cálculo y presentación** (`points.ts`, `compute.ts`, `chart.ts`, `chart.render.ts`, `source.ts`, `stale.ts`, `render.ts`): convierten los datos en frase, gráfico SVG, fuentes y avisos.
- **Dependencia externa**: el servidor MCP del INE (`INE_MCP_URL`), que consulta los datos oficiales. No hay base de datos: todo el estado está en memoria.

## Arranque

`scripts/start.mjs` llama a `start(process.env)`: exige `INE_MCP_URL`, crea la caché, abre el puerto (`PORT`, 8080) y lanza un calentamiento (`warmUntilReady`) que carga la portada sin esperar a la primera visita, con reintentos cada 2 s. `/health` da 503 hasta que hay una portada completa guardada o pasan 60 s; entonces pasa a 200.

## Recorrido de una petición a `/`

1. Llega `GET /`. Se consulta la caché.
2. Si hay un valor vigente, se responde ya con él.
3. Si no, se carga (o se espera la carga en curso): `connect` hace `initialize` y `notifications/initialized` y conserva `mcp-session-id`.
4. `fetchSeries` hace las 5 llamadas en orden en esa sesión: operaciones (IPC id 25 y ETCL id 303), tablas, grupos de variables, valores de cada grupo (IPC general, tipo de dato «Índice», sectores y coste salarial total) y datos (las últimas 100 observaciones de cada serie, `nult: 100` en `PLANS` de `src/steps.ts`).
5. Se agrupan los datos por año, se calcula la variación del poder adquisitivo (salario relativo al IPC entre el primer y el último año comunes) y se construyen la frase, el gráfico base 100 y las fuentes. Si el dato más reciente tiene más de 365 días se añade el aviso de desactualizado.
6. Todo se limita a 10 s. Si el resultado está completo se guarda en la caché y en el respaldo.
7. Si falla, se agota el tiempo o el resultado es incompleto: se registra el error; si hay respaldo se sirve con el aviso «Se muestran los últimos datos guardados: datos del …», y si no, el mensaje de datos no disponibles. Eso no se cachea.
8. Se devuelve HTML (`200`, `cache-control: no-store`).

## Datos

Los datos no se almacenan: se piden al MCP al caducar la caché. `tests/fixtures/step1..5.json` son respuestas grabadas del MCP real, usadas por los tests y por `scripts/mock-mcp.mjs`. `tests/fixtures/rp-step1..5.json` son datos de prueba (no cifras del INE) de renta y paro por comunidad autónoma con la forma del contrato grabado, generados con el doble `tests/renta-paro-mcp.ts`; `scripts/mock-mcp.mjs` los sirve cuando la llamada es de ese flujo (paso 1 con `ECV` o `EPA` en `queries`; pasos 2-5 con la operación 155/293 o la tabla 9947/65334) y `tests/integration/mock-mcp.int.test.ts` comprueba que los dos flujos funcionan contra él.

## Renta y paro por comunidad autónoma (consulta «cruce», FACT-62)

El gráfico de dispersión de «Relaciones» (renta neta media por persona frente a tasa de paro, un punto por cada una de las 17 comunidades autónomas, Ceuta y Melilla) lee solo la respuesta de la consulta «cruce» del último año que tienen las dos series.

- **Capa de datos** (`src/renta-paro-data.ts`): `downloadRentaParo` abre una sesión MCP (`connect`) y hace en ella los 5 pasos: operaciones (ECV id 155 y EPA id 293, elegidas por id, código o nombre), tablas en una sola llamada (renta por persona por comunidades autónomas, tabla 9947; tasas de paro por edad, sexo y comunidad autónoma, tabla 65334, trimestral), grupos, valores con `det: 0` (todos los territorios con `top_n: 300`; «Renta neta media por persona», «Ambos sexos» y «Total» en el resto) y datos con `tv` construidos solo como `FK_Variable:Id` de los objetos del paso 4: un filtro por territorio, sin el total nacional, `nult` 8 (renta) y 40 (paro). El territorio de cada serie sale de casar su `Nombre` con los nombres de valor del paso 4. La renta es anual; el paro es la media anual (dos decimales) de los años con sus 4 trimestres. Si falta alguno de los 19 territorios o un valor no es numérico, se rechaza la descarga entera.
- **Caché y avisos** (`src/cruce-route.ts`): `createCruceCache` con la vigencia de `SERIE_CACHE_TTL_SECONDS` (la misma de «serie»), creada en `start()` y pasada a `createApp` en `config.cruce`. `store.last` guarda la última descarga buena y su día. Si una descarga falla (error, formato o plazo `INE_TIMEOUT_SECONDS`), se sirve lo anterior con `fallo: true` y no se cachea; sin nada anterior, `503 Datos no disponibles`. Cada respuesta lleva la cabecera `x-cruce-estado: {"ultima_descarga":"AAAA-MM-DD","fallo":false}`.
- **Rutas**: `GET /cruce?indicador_a=renta-neta-media-persona&indicador_b=tasa-paro&periodo=AAAA` responde con los datos de la capa de datos (los demás indicadores, como `ipc-indice` y `coste-salarial`, siguen saliendo de `public/data/cruce/indicadores.json`, sin llamar al MCP). `GET /data/cruce/renta-neta-media-persona/tasa-paro.json` (`CRUCE_RENTA_PARO_PATH`) es exactamente la respuesta de «cruce» del último año común (`ultimoPeriodoComun` en `src/cruce.ts`).
- **Web publicada**: con `INE_MCP_URL`, `scripts/fetch-ipc-data.mjs` escribe `dist/data/cruce/renta-neta-media-persona/tasa-paro.json` con la misma función que el servidor; si la descarga falla o no hay `INE_MCP_URL`, no se escribe (nunca un dato inventado) y la página dice que no se han podido cargar los datos.
- **Gráfico**: el componente de dispersión es parte del sistema de gráficos del proyecto, `src/chart.ts` (`cruceDatos`, `escalas`, `ejesDispersion`, `puntosDispersion`, `dispersion`, su caja `scatterBox` y su hoja `SCATTER_STYLE`, sobre las piezas comunes `frame`, `ticksIn`, `yTicks`, `n1`, `decimal`, `tickText` y `eurosText`, que usa también el gráfico de líneas del IPC). `src/relaciones-page.ts` coloca la caja y la hoja; `src/relaciones-view.ts` añade la nota y el montaje (`notaDispersion`, `montarDispersion`, con `leerEstado` y `dmy`), y `src/dispersion-view.ts` publica esas funciones tal cual en `/relaciones-dispersion.js`, que pide el fichero propio con una sola petición relativa. El año mostrado es el `periodo` de la respuesta y, si la cabecera trae `fallo: true`, la nota añade «Se muestran los últimos datos guardados: datos del …».
- **Pruebas de caja negra**: para servir otros valores de renta y paro basta con sustituir la respuesta de `data/cruce/renta-neta-media-persona/tasa-paro.json` (ruta relativa a la página, `DISPERSION_URL` en `src/dispersion-view.ts`); cada `circle` con `data-testid="relaciones-punto"` lleva `aria-label` con el nombre del territorio y `data-renta` / `data-paro` con los valores de esa respuesta.
