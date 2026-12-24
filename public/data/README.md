# Fichero de datos propio: variación anual del IPC

`ipc-variacion-anual.json` se publica junto a la web (`/data/ipc-variacion-anual.json`). Con los mismos registros
se publica la consulta «serie» (ver abajo), que es lo único que lee el gráfico del IPC de la portada y de
«Relaciones» (FACT-55); nunca la respuesta cruda del INE.

Se genera en cada construcción (`npm run build`, con `INE_MCP_URL`) descargando la serie del INE por su MCP, y la
app en vivo lo sirve con la misma descarga. Nunca se escribe a mano.

## Formato

Una lista JSON de registros, uno por mes, ordenada del más antiguo al más reciente (el último es el dato más
reciente publicado). Cada registro tiene exactamente estos siete campos, todos obligatorios y con valor:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `indicador` | texto | Qué se mide: «IPC general. Variación anual». |
| `territorio` | texto | Ámbito geográfico: «España» (total nacional). |
| `periodo` | texto `AAAA-MM` | Mes al que se refiere el dato, p. ej. `2026-10`. |
| `valor` | número | Valor del indicador con punto decimal, p. ej. `3.1`. |
| `unidad` | texto | Unidad del valor: `%`. |
| `fuente` | texto | Origen: «INE – Índice de Precios de Consumo» y, entre paréntesis, la dirección de la tabla del INE. |
| `fecha_descarga` | texto `AAAA-MM-DD` | Día (UTC) en que se descargó la serie del INE. |

No hay campos extra.

## Ejemplo

```json
[
  {
    "indicador": "IPC general. Variación anual",
    "territorio": "España",
    "periodo": "2026-10",
    "valor": 3.1,
    "unidad": "%",
    "fuente": "INE – Índice de Precios de Consumo (https://www.ine.es/jaxiT3/Tabla.htm?t=76125)",
    "fecha_descarga": "2026-12-19"
  }
]
```

## Estado de la última descarga

La app en vivo acompaña el fichero con la cabecera HTTP `X-Ipc-Estado` (JSON): `ultima_descarga` (AAAA-MM-DD de la
última descarga correcta), `fallo` (la última actualización falló y se muestran los datos anteriores) y `cambios`
(periodos nuevos y valores revisados respecto de la descarga anterior). Una respuesta del INE con un campo que falta
o un valor no numérico se rechaza entera. La página «Relaciones» muestra con ello los avisos junto al gráfico.

## Consulta «serie»

La misma serie, con sus metadatos, se publica como respuesta de «serie» en `/data/serie/ipc-general/espana.json`; sus parámetros, campos y un ejemplo real están en `/serie.html`.

La web publicada lleva su respuesta precalculada en `public/data/serie/ipc-general/espana.json`, de modo que el
gráfico del IPC de la portada tiene datos aunque la construcción no pueda descargar la serie. Es la **variación anual**
(%, con un decimal) calculada con el índice general de las respuestas grabadas del MCP real del INE (18-12-2026):
(índice del mes / índice del mismo mes del año anterior − 1) × 100. Se regenera con `node scripts/serie-grabada.mjs`
tras `npm run build`, y una prueba comprueba que el fichero es exactamente esa salida. Con `INE_MCP_URL`,
`npm run build` la sustituye por la descarga recién hecha.

## Consulta «comparar territorios»: tasa de paro por comunidad autónoma

Se publica en dos direcciones con la misma respuesta, servida por la misma capa de datos: `/data/comparar/paro-ccaa.json`
(la del contrato, `data/comparar/{indicador}.json`, como `ipc-general`; la pide la cuadrícula de la portada) y
`/comparar/paro-ccaa.json` (fuera de `/data/`, que la página «Relaciones» reserva a la consulta «serie»; la pide la
cuadrícula de esa página). Tiene la misma forma que la respuesta de `ipc-general` (ver `/contrato.html`), con
`indicador: "paro-ccaa"`, 19 territorios (17 comunidades autónomas, Ceuta y Melilla; sin total nacional ni provincias)
y, por territorio, la tasa de paro (%) de cada trimestre con `periodo` en formato `AAAATn` (p. ej. `2026T3`). La
cuadrícula de calor de «Relaciones» la pide por esa consulta y muestra los 12 trimestres más recientes.

No hay fichero versionado: la app la descarga del INE (MCP, Encuesta de Población Activa, tabla de tasas de paro por
comunidad autónoma, ambos sexos y total de edades) a través de su capa de datos, con la misma caché
(`CACHE_TTL_SECONDS`), el mismo último dato bueno y los mismos avisos (cabecera `X-Ipc-Estado`) que la serie del IPC.
Si el INE no da la EPA y la app aún no tiene un dato bueno, sirve el de partida: el calculado con las respuestas grabadas
del MCP real (`tests/fixtures/epa-grabada`), con su día de grabación y el aviso de que no se pudo actualizar. La web
estática lleva ese mismo dato grabado o, si se construye con `INE_MCP_URL`, la descarga recién hecha.
