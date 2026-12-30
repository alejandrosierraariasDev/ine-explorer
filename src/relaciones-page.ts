import { RESPALDO_HEAD } from './offline.js';
import { DISPERSION_FILTROS_PATH } from './dispersion-filtros.js';
import { FUENTE_NOMBRE, TABLE_URL } from './ipc-data.js';
import { SCATTER_STYLE, scatterFigure } from './chart.js';
import { DISPERSION_DETALLE_STYLE, DISPERSION_SCRIPT_PATH, dispersionDetalle } from './dispersion-view.js';
import { HEAT_SECTION } from './heatmap-page.js';
import { AREAS_PATH } from './ocupados-page.js';
import { PIRAMIDE_CARGANDO_STYLE, PIRAMIDE_HUECO, PIRAMIDE_TAG } from './piramide-page.js';
import { FAVICON_PATH, FICHA_STYLE, FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';

/** Ruta del script de la página (src/relaciones-view.ts → CLIENT_SCRIPT). */
export const RELACIONES_SCRIPT_PATH = '/relaciones.js';

/**
 * Hoja propia de «Relaciones», detrás de las de la portada (mismos tokens): solo usa tokens, y los que añade los
 * declara en su :root. La tabla no tiene ancho mínimo (dos columnas caben a 360 px) y el gráfico se dibuja al
 * ancho de su caja, así que nada desborda la ventana.
 */
export const RELACIONES_STYLE =
  '<style>:root{--rel-measure:65ch;--rel-line-width:2px;--font-size-small:.875rem;--font-size-axis:.75rem;--font-size-lede:1.125rem;--rel-table-max:36rem}' +
  '.brand{text-decoration:none}.site-header nav a[aria-current]{color:var(--color-text);text-decoration-thickness:2px}' +
  '.lang-alt{font-size:var(--font-size-small)}html[lang="en"] .lang-alt{display:none}' +
  '.lede{color:var(--color-text-muted);font-size:var(--font-size-lede);max-width:var(--rel-measure);margin-block:var(--space-2) var(--space-0)}' +
  '.rel-card{display:grid;gap:var(--space-4);min-width:0}' +
  '.rel-figure{position:relative;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4);min-width:0}' +
  '.conclusion{font-size:var(--font-size-figure);font-weight:700;line-height:1.3;max-width:var(--rel-measure);margin-bottom:var(--space-4)}' +
  '.rel-chart{min-width:0;min-height:var(--space-6)}.rel-svg{display:block;width:100%;max-width:100%;height:auto;overflow:visible}' +
  '.rel-grid{stroke:var(--color-grid);stroke-width:var(--border-width)}.rel-zero{stroke:var(--color-axis);stroke-width:var(--border-width)}' +
  '.rel-axis{fill:var(--color-text-muted);font-size:var(--font-size-axis);font-variant-numeric:tabular-nums}.rel-axis-y{text-anchor:end;dominant-baseline:central}.rel-axis-x{text-anchor:middle}' +
  '.rel-line{fill:none;stroke:var(--color-series-ipc);stroke-width:var(--rel-line-width);stroke-linejoin:round}' +
  '.punto{fill:var(--color-series-ipc)}.punto-ultimo{stroke:var(--color-bg);stroke-width:var(--rel-line-width)}' +
  '.rel-end{fill:var(--color-text);font-weight:700;dominant-baseline:central}.rel-end-name,.rel-peak{fill:var(--color-text-muted);font-size:var(--font-size-axis);dominant-baseline:central}' +
  '.rel-tip{position:absolute;z-index:1;pointer-events:none;white-space:nowrap;max-width:100%;background:var(--color-text);color:var(--color-bg);font-size:var(--font-size-small);font-weight:700;font-variant-numeric:tabular-nums;border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2)}.rel-tip[hidden]{display:none}.rel-svg:focus-visible{outline:3px solid var(--color-accent);outline-offset:var(--space-1)}.punto-resalte{stroke:var(--color-accent);stroke-width:var(--rel-line-width)}' +
  '.rel-datos{position:absolute;width:var(--border-width);height:var(--border-width);overflow:hidden;clip-path:inset(50%);margin:var(--space-0);padding:var(--space-0)}' +
  '.rel-avisos{min-width:0}.rel-aviso{max-width:var(--rel-measure);margin-block:var(--space-4) var(--space-0)}' +
  '.rel-source{margin-block:var(--space-4) var(--space-0);color:var(--color-text-muted);font-size:var(--font-size-small)}' +
  '.rel-toggle{justify-self:start;font:inherit;font-weight:700;color:var(--color-bg);background:var(--color-accent);' +
  'border:var(--border-width) solid var(--color-accent);border-radius:var(--radius-md);padding-block:var(--space-2);padding-inline:var(--space-4);cursor:pointer}' +
  '.rel-toggle:hover{background:var(--color-text);border-color:var(--color-text)}.rel-toggle:focus-visible{outline-offset:var(--space-1)}' +
  '.rel-card .table-card{margin:var(--space-0);width:100%;max-width:var(--rel-table-max)}.rel-card table{min-width:var(--space-0)}.rel-card th:first-child,.rel-card td:first-child{text-align:left}' +
  SCATTER_STYLE +
  '.rel-disp-note{margin:var(--space-0);color:var(--color-text-muted);font-size:var(--font-size-small)}' +
  '.rel-card tbody tr:nth-child(even){background:var(--color-bg)}' +
  DISPERSION_DETALLE_STYLE +
  '@media (prefers-reduced-motion:no-preference){.punto-disp{transition:transform .3s ease-out,opacity .3s ease-out}}' +
  '@media (prefers-reduced-motion:reduce){.punto-disp{transition:none}}' +
  '.rel-disp-anio{display:flex;gap:var(--space-2);align-items:center;margin-bottom:var(--space-4);font-weight:700}.rel-disp-anio[hidden]{display:flex;visibility:hidden}' +
  '.rel-disp-anio select{font:inherit;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2)}' +
  PIRAMIDE_CARGANDO_STYLE +
  '@media (prefers-reduced-motion:no-preference){@keyframes rel-in{from{opacity:.35}to{opacity:1}}.rel-line{animation:rel-in .3s ease-out}.rel-toggle{transition:background-color .2s ease-out,border-color .2s ease-out}}</style>';

const HEAD =
  `<head>${RESPALDO_HEAD}<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
  '<meta name="description" content="Variación anual del IPC general de España, mes a mes, con datos del INE">' +
  `<meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="${FAVICON_PATH.slice(1)}">` +
  `${TYPE_STYLE}<title>Relaciones · IPC general de España, mes a mes</title>${PAGE_STYLE}${FICHA_STYLE}${RELACIONES_STYLE}</head>`;

/**
 * Enlace fijo a la versión en inglés de «Relaciones» (FACT-103), en el propio documento: el selector de idioma son botones
 * que pone lang.js, así que sin este enlace nada lleva a la página en inglés a quien la recorre siguiendo enlaces (buscadores,
 * capturas). Con la página ya en inglés se oculta (sigue en el documento).
 */
export const LANG_ALT = '<a class="lang-alt" href="relaciones.html?lang=en" hreflang="en" lang="en">English version</a>';

const HEADER =
  '<header class="site-header"><a class="brand" href="./">ine-explorer</a>' +
  '<nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html" aria-current="page">Relaciones</a><a href="explorador.html">Explorador</a></nav>' +
  LANG_ALT + '</header>';

/** La vista de la dispersión: su selector de año (oculto hasta tener años), la caja del gráfico y su detalle (frase, fuente y tabla). */
export const DISPERSION_VISTA = dispersionDetalle(
  '<div data-testid="vista-principal">' +
    '<label class="rel-disp-anio" id="rel-dispersion-control" hidden>Año <select id="rel-dispersion-anio" data-testid="dispersion-year-select"></select></label>' +
    scatterFigure('rel-dispersion', '<p class="rel-disp-note" id="rel-dispersion-aviso" role="status">Cargando los datos de renta y paro…</p>') +
    '</div>',
);

/** Gráfico de dispersión de renta y paro por territorio: la caja del componente de dispersión del sistema de gráficos (src/chart.ts), que el script dibuja con la consulta «cruce». */
export const DISPERSION =
  '<section class="rel-card" aria-label="Renta y paro por comunidad autónoma" data-testid="relaciones-seccion"><h2>Renta y paro por comunidad autónoma</h2>' +
  '<div class="rel-card" data-testid="seccion-relaciones">' +
  DISPERSION_VISTA +
  PIRAMIDE_HUECO +
  '</div></section>' +
  `<script src="${DISPERSION_SCRIPT_PATH.slice(1)}" defer></script>` +
  PIRAMIDE_TAG;

/**
 * Ocupados por sector (FACT-73): el hueco `relaciones-ocupados` donde el script de la sección (el mismo de la portada)
 * pone su bloque (gráfico de áreas con su control de unidad, leyenda, frase, fuente y tabla), y ese script.
 */
export const OCUPADOS =
  '<section class="rel-card" aria-labelledby="rel-ocupados-titulo" data-testid="relaciones-ocupados-seccion"><h2 id="rel-ocupados-titulo">Empleo por sector económico</h2>' +
  '<div class="oc-hueco" id="relaciones-ocupados"></div></section>' +
  `<script src="${AREAS_PATH.slice(1)}" defer></script>`;

export const FIGURE =
  '<figure class="rel-figure" id="rel-figura" data-testid="chart-figure" tabindex="0" aria-labelledby="rel-frase">' +
  '<figcaption class="conclusion" data-testid="frase-conclusion"><span id="rel-frase" data-testid="chart-conclusion" aria-live="polite">Cargando los datos del IPC…</span></figcaption>' +
  '<div class="rel-chart" id="rel-grafico"></div>' +
  '<div class="rel-tip" id="rel-tip" data-testid="ipc-chart-tooltip" role="status" hidden></div>' +
  '<ul class="rel-datos" id="rel-datos" aria-hidden="true"></ul>' +
  '<div class="rel-avisos" id="rel-avisos" role="status" aria-live="polite"></div>' +
  `<p class="rel-source" data-testid="fuente-grafico"><span data-testid="chart-source">Fuente: <a href="${TABLE_URL}">${FUENTE_NOMBRE}</a>. Variación anual en %, un punto por mes.</span></p>` +
  '</figure>' +
  '<ul class="rel-datos" id="rel-marcas" aria-hidden="true"></ul>';

/** La tabla de datos del gráfico (sus filas las pone el script), sin caja ni botón. */
export const DATA_TABLE =
  '<div class="rel-tabla-datos" data-testid="chart-data-table"><table data-testid="tabla-ipc"><caption>Variación anual del IPC general de España, por mes</caption>' +
  '<thead><tr><th scope="col">Mes</th><th scope="col">Variación anual %</th></tr></thead><tbody id="rel-filas"></tbody></table></div>';

export const TABLE =
  '<button type="button" class="rel-toggle" id="rel-boton" aria-expanded="false" aria-controls="rel-tabla">Ver tabla de datos</button>' +
  '<div class="table-card" id="rel-tabla" role="region" aria-label="Tabla de datos del gráfico" tabindex="0" hidden>' +
  DATA_TABLE +
  '</div>';

/**
 * Página «Relaciones». El marcado es fijo: la frase, el gráfico y las filas de la tabla los pone el script con el
 * la consulta «serie» (data/serie/ipc-general/espana.json). Todas las rutas son relativas, para que la misma página valga
 * servida por la app y publicada como web estática bajo un subdirectorio.
 */
export const RELACIONES_HTML = `<!doctype html>
<html lang="es">
${HEAD}
<body>${HEADER}<main data-testid="section-relaciones"><section class="headline"><h1>Relaciones</h1><p class="lede">Cómo cambian los precios en España: la variación anual del IPC general, mes a mes.</p></section><div data-testid="datos-relaciones"><div data-testid="relaciones-section">${DISPERSION}${OCUPADOS}<section class="rel-card" aria-label="IPC general de España" data-testid="ipc-chart"><h2>IPC general de España</h2>${FIGURE}${TABLE}</section>${HEAT_SECTION}</div></div><script src="${DISPERSION_FILTROS_PATH.slice(1)}" defer></script></main>${FOOTER}<script src="${RELACIONES_SCRIPT_PATH.slice(1)}" defer></script></body>
</html>
`;
