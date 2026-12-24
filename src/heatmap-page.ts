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
  '.heat-svg{display:block;width:100%;max-width:100%;height:auto;overflow:visible}' +
  '.heat-empty{fill:var(--color-grid)}.heat-legend-text{dominant-baseline:central}</style>';

/** Página del INE de la Encuesta de Población Activa, la operación de la que salen los datos. */
export const EPA_URL = 'https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&amp;cid=1254736176918&amp;menu=ultiDatos&amp;idp=1254735976595';

/** Título de la cuadrícula. */
export const HEAT_TITLE = 'Tasa de paro por comunidad autónoma, en los últimos 12 trimestres';

/**
 * Tarjeta de la cuadrícula: su título (con la etiqueta `tag`), la caja del dibujo, sus avisos y su fuente. La misma en
 * «Relaciones» (título h2) y en la portada (título h3, bajo el h2 «Relaciones» de la sección).
 */
export function heatFigure(tag: 'h2' | 'h3'): string {
  return (
    `<div class="rel-figure"><div class="conclusion"><${tag} id="heat-titulo">${HEAT_TITLE}</${tag}></div>` +
    '<div class="rel-chart" id="heat-grid"><p>Cargando la tasa de paro…</p></div>' +
    '<div class="rel-avisos" id="heat-avisos" role="status" aria-live="polite"></div>' +
    `<p class="rel-source">Fuente: <a href="${EPA_URL}">INE – Encuesta de Población Activa (EPA)</a>. Tasa de paro en %, ambos sexos y total de edades, por trimestre.</p></div>`
  );
}

/**
 * Sección de la cuadrícula, en la tarjeta del sistema de gráficos (la rellena el script con «comparar territorios»). Es
 * una caja con título propio (no otra <figure>): la figura de la página sigue siendo la del gráfico del IPC.
 */
export const HEAT_SECTION =
  HEAT_STYLE +
  '<section class="rel-card heat-card" aria-labelledby="heat-titulo" data-testid="heatmap-section">' +
  heatFigure('h2') +
  `<script src="${HEAT_SCRIPT_PATH.slice(1)}" defer></script></section>`;
