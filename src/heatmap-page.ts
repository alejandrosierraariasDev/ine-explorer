import { HEAT_BOOT, HEAT_FUNCTIONS, HEAT_SCRIPT_PATH } from './heatmap-view.js';
import { scriptOf } from './relaciones-view.js';

/** Script de la cuadrícula (/relaciones-calor.js): las funciones del mapa de calor del sistema de gráficos y su arranque. */
export const HEAT_SCRIPT = scriptOf(HEAT_FUNCTIONS, HEAT_BOOT);

/**
 * Hoja de la cuadrícula, detrás de la de «Relaciones» (sus clases `rel-*` dan la tarjeta, los ejes y la fuente): solo
 * tokens. El SVG lleva su propia clase (no `rel-svg`, que es la del gráfico del IPC) con las mismas reglas.
 */
export const HEAT_STYLE =
  '<style>.heat-card h2{margin:var(--space-0);font-size:var(--font-size-lede)}' +
  '.heat-conclusion{font-weight:700;max-width:var(--rel-measure);margin:var(--space-0)}' +
  '.heat-tabla-caja{overflow-x:auto;width:100%;container-type:inline-size;border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}' +
  '.heat-tabla{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:var(--font-size-small);min-width:0}' +
  '.heat-tabla caption{text-align:left;font-weight:700;padding:var(--space-2);position:sticky;left:0;max-width:100cqi}' +
  '.heat-tabla th,.heat-tabla td{white-space:nowrap;overflow-wrap:normal;padding-block:var(--space-1);padding-inline:var(--space-2);border-bottom:var(--border-width) solid var(--color-border);text-align:right}' +
  '.heat-tabla thead th{background:var(--color-surface)}' +
  '.heat-tabla tbody th{text-align:left;position:sticky;left:0;background:var(--color-surface)}' +
  '.heat-filtros{display:flex;flex-wrap:wrap;gap:var(--space-3)}' +
  '.heat-campo{flex:1 1 100%;min-width:0;margin:var(--space-0);padding:var(--space-2);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}' +
  '.heat-checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(10rem,1fr));gap:var(--space-1) var(--space-3)}' +
  '.heat-rango{display:flex;flex-wrap:wrap;align-items:flex-end;gap:var(--space-3)}.heat-filtros label{display:flex;align-items:center;gap:var(--space-1)}' +
  '.heat-filtros input,.heat-filtros button{font:inherit}.heat-filtros select{font:inherit;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-1) var(--space-2)}' +
  '.heat-mensaje{margin:var(--space-0)}.heat-mensaje[hidden]{display:none}' +
  '.heat-foco{position:relative;outline:none}.heat-valor{position:absolute;z-index:1;max-width:100%;white-space:nowrap;padding:var(--space-1) var(--space-2);background:var(--color-text);color:var(--color-bg);border-radius:var(--radius-md);font-size:var(--font-size-small);font-variant-numeric:tabular-nums;pointer-events:none}.heat-valor[hidden]{display:none}' +
  '.heat-capa{fill:transparent;cursor:crosshair}.heat-capa[data-highlighted="true"]{stroke:var(--color-text);stroke-width:1}.heat-indicador{stroke:var(--color-focus-chart);stroke-width:3;pointer-events:none}' +
  '.heat-svg{display:block;width:100%;max-width:100%;height:auto;overflow:visible}' +
  '.heat-empty{fill:var(--color-grid)}.heat-legend-text{dominant-baseline:central}.heat-svg .heat-axis-rot{text-anchor:end;dominant-baseline:central}.heat-tick{stroke:var(--color-border);stroke-width:1}' +
  '@keyframes heat-in{from{opacity:0}to{opacity:1}}' +
  '@media (prefers-reduced-motion:no-preference){.heat-svg rect[data-period]{animation:heat-in .24s ease-out}}</style>';

/** Página del INE de la Encuesta de Población Activa, la operación de la que salen los datos. */
export const EPA_URL = 'https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&amp;cid=1254736176918&amp;menu=ultiDatos&amp;idp=1254735976595';

/** Título de la cuadrícula. */
export const HEAT_TITLE = 'Tasa de paro por comunidad autónoma, en los últimos 12 trimestres';

/**
 * Tarjeta de la cuadrícula: su título (con la etiqueta `tag`), la caja del dibujo, sus avisos y su fuente. La misma en
 * «Relaciones» (título h2) y en la portada (título h3, bajo el h2 «Relaciones» de la sección).
 */
export function heatFigure(tag: 'h2' | 'h3', extras = false): string {
  const frase = extras ? '<p class="heat-conclusion" id="heat-conclusion" data-testid="heatmap-conclusion" aria-live="polite"></p>' : '';
  const filtros = extras ? '<div class="heat-filtros" id="heat-filtros" data-testid="heatmap-filters"></div><p class="notice heat-mensaje" id="heat-mensaje" data-testid="filter-message" role="alert" hidden></p>' : '';
  const tabla = extras ? '<div id="heat-tabla"></div>' : '';
  const marca = extras ? ' data-testid="source"' : '';
  return (
    `<div class="rel-figure" data-testid="chart-figure"><div class="conclusion"><${tag} id="heat-titulo">${HEAT_TITLE}</${tag}></div>${filtros}` +
    '<div class="rel-chart" id="heat-grid" data-testid="heatmap-grid"><p>Cargando la tasa de paro…</p></div><div class="heat-leyenda" id="heat-leyenda"></div>' +
    `${frase}${tabla}` +
    '<div class="rel-avisos" id="heat-avisos" role="status" aria-live="polite"></div>' +
    `<p class="rel-source"${marca}>Fuente: <a href="${EPA_URL}">INE – Encuesta de Población Activa (EPA)</a>. Tasa de paro en %, ambos sexos y total de edades, por trimestre.</p></div>`
  );
}

/**
 * Sección de la cuadrícula, en la tarjeta del sistema de gráficos (la rellena el script con «comparar territorios»). Es
 * una caja con título propio (no otra <figure>): la figura de la página sigue siendo la del gráfico del IPC.
 */
export const HEAT_SECTION =
  HEAT_STYLE +
  '<section class="rel-card heat-card" aria-labelledby="heat-titulo" data-testid="vista-principal"><div style="display:contents" data-testid="paro-heatmap">' +
  heatFigure('h2', true) +
  `</div><script src="${HEAT_SCRIPT_PATH.slice(1)}" defer></script></section>`;
