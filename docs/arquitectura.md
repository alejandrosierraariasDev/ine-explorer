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

Los datos no se almacenan: se piden al MCP al caducar la caché. `tests/fixtures/step1..5.json` son respuestas grabadas del MCP real, usadas por los tests y por `scripts/mock-mcp.mjs`.
