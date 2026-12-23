import { HEAT_FUNCTIONS, HEAT_LOADER, HEAT_SCRIPT_PATH } from './heatmap-view.js';
import { scriptOf } from './relaciones-view.js';

/** Script de la cuadrícula (/relaciones-calor.js): las funciones de heatmap-view.ts y su arranque. */
export const HEAT_SCRIPT = scriptOf(HEAT_FUNCTIONS, `mountHeatmap(document,${HEAT_LOADER});`);

/** Hoja de la cuadrícula: solo tokens; los que añade los declara en su :root. 12 columnas que se reparten el ancho (nada desborda). */
export const HEAT_STYLE =
  '<style>:root{--heat-label:5.75rem;--heat-cell:1.25rem;--heat-gap:2px;--heat-ramp-max:16rem}' +
  '.heat-card h2{margin:var(--space-0);font-size:var(--font-size-lede)}' +
  '.heat-grid{display:grid;gap:var(--heat-gap);min-width:0}' +
  '.heat-head,.heat-row{display:grid;grid-template-columns:var(--heat-label) repeat(12,minmax(0,1fr));gap:var(--heat-gap);align-items:center;min-width:0}' +
  '.heat-label,.heat-col{font-size:var(--font-size-axis);color:var(--color-text-muted);white-space:nowrap}' +
  '.heat-label{overflow:hidden;text-overflow:ellipsis;padding-inline-end:var(--space-1)}' +
  '.heat-cell{display:block;height:var(--heat-cell);background:var(--color-grid)}' +
  '.heat-legend{display:flex;align-items:center;gap:var(--space-2);margin-top:var(--space-4);font-size:var(--font-size-axis);color:var(--color-text-muted);font-variant-numeric:tabular-nums}' +
  '.heat-ramp{flex:1;max-width:var(--heat-ramp-max);height:var(--space-3);background:linear-gradient(to right,color-mix(in srgb,var(--color-series-ipc) 10%,var(--color-surface)),color-mix(in srgb,var(--color-series-ipc) 90%,var(--color-surface)))}</style>';

/** Sección de la cuadrícula (la rellena el script con la consulta «comparar territorios»). */
export const HEAT_SECTION =
  HEAT_STYLE +
  '<section class="rel-card heat-card" aria-labelledby="heat-titulo" data-testid="heatmap-section"><figure class="rel-figure">' +
  '<figcaption class="conclusion"><h2 id="heat-titulo">Tasa de paro por comunidad autónoma, en los últimos 12 trimestres</h2></figcaption>' +
  '<div class="rel-chart" id="heat-grid"><p>Cargando la tasa de paro…</p></div><div id="heat-legend"></div>' +
  '<p class="rel-source">Fuente: INE, Encuesta de Población Activa (EPA). Tasa de paro en %, por trimestre.</p></figure>' +
  `<script src="${HEAT_SCRIPT_PATH.slice(1)}" defer></script></section>`;
