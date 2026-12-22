/**
 * Portada publicada (la web estática de dist, la que se sirve en la ruta base de publicación) con el gráfico del IPC
 * (FACT-55). La build parte del esqueleto `index.html` (sus pruebas lo fijan tal cual) y le añade, sin tocar lo que ya
 * lleva:
 *  - en la cabecera, las hojas de la app (tipografía, tokens, fichas) y la del gráfico de «Relaciones»;
 *  - al final de <main>, la sección del gráfico (frase de conclusión, gráfico, avisos y tabla a la vista) y la ficha
 *    de la fuente;
 *  - detrás de <main>, el pie y el script que dibuja el gráfico.
 * El script es el de «Relaciones» (mismas funciones, mismos textos y avisos) leyendo solo la consulta «serie»
 * (data/serie/ipc-general/espana.json, relativa a la portada): el navegador no pide nada al INE ni a otra fuente.
 */
import { TABLE_URL } from './ipc-data.js';
import { DATA_TABLE, FIGURE, RELACIONES_STYLE } from './relaciones-page.js';
import { CLIENT_FUNCTIONS, LOADER, scriptOf } from './relaciones-view.js';
import { FICHA_STYLE, FOOTER, PAGE_STYLE, renderSources, TYPE_STYLE } from './render.js';
import { SERIE_PATH } from './serie.js';

/** Ruta del script del gráfico en la web publicada (relativa a la portada al enlazarla). */
export const PORTADA_SERIE_SCRIPT_PATH = '/portada-ipc.js';

/** Script del gráfico de la portada publicada: el de «Relaciones» con los datos de la consulta «serie». */
export const PORTADA_SERIE_SCRIPT = scriptOf(CLIENT_FUNCTIONS, `mount(document,${LOADER},window,${JSON.stringify(SERIE_PATH.slice(1))});`);

/**
 * Ajustes de la sección: el título con la serif de la marca y un hueco reservado para el gráfico con su misma altura
 * (la mitad de su ancho, entre 240 y 360 px; ver `frame`), para que al dibujarlo no se mueva lo que va debajo. El ancho
 * se mide con 50cqw (la tarjeta del gráfico es un contenedor), no con aspect-ratio: con aspect-ratio la altura
 * mínima fijaría también un ancho mínimo y desbordaría en móvil. El mes de la tabla no se parte.
 */
export const SECCION_STYLE =
  '<style>:root{--ipc-chart-min:240px;--ipc-chart-max:360px}' +
  '.portada-ipc h2{font-family:var(--font-serif);font-size:var(--font-size-figure);font-weight:400;color:var(--color-text);margin:var(--space-0)}' +
  '.portada-ipc .rel-figure{container-type:inline-size}' +
  '.portada-ipc .rel-chart{min-height:clamp(var(--ipc-chart-min),50cqw,var(--ipc-chart-max))}' +
  '.portada-ipc td:first-child{white-space:nowrap}</style>';

/** Hojas que van a la cabecera: tipografía primero (declara las fuentes), luego tokens, fichas, gráfico y ajustes. */
export const PORTADA_ESTATICA_STYLE = TYPE_STYLE + PAGE_STYLE + FICHA_STYLE + RELACIONES_STYLE + SECCION_STYLE;

/** Sección del gráfico del IPC: título, gráfico con su frase y avisos, y la tabla de datos siempre a la vista. */
export const SECCION_IPC =
  '<section class="rel-card portada-ipc" id="grafico" aria-labelledby="ipc-titulo" data-testid="seccion-grafico">' +
  '<h2 id="ipc-titulo">Variación anual del IPC general, mes a mes</h2>' +
  FIGURE +
  `<div class="table-card" id="rel-tabla" role="region" aria-label="Tabla de datos del gráfico" tabindex="0">${DATA_TABLE}</div>` +
  '</section>';

/** Ficha de la fuente del gráfico: operación, tabla del INE y filtros con los que se descarga la serie. */
export const FICHAS_IPC = renderSources([
  {
    series: 'ipc',
    operation: 'Índice de Precios de Consumo (IPC)',
    table: 'Índices nacionales: general y de grupos ECOICOP ver.2',
    url: TABLE_URL,
    filters: [
      { group: 'Grupos ECOICOP ver.2', value: 'Índice general' },
      { group: 'Tipo de dato', value: 'Variación anual' },
    ],
  },
]);

/** Lo que va detrás de <main>: el pie y el script del gráfico. */
export const TRAS_MAIN = `${FOOTER}<script src="${PORTADA_SERIE_SCRIPT_PATH.slice(1)}" defer></script>`;

/** Cuántas veces aparece `parte` en `texto`. */
const veces = (texto: string, parte: string): number => texto.split(parte).length - 1;

/**
 * Esqueleto `index.html` → portada publicada. Exige una sola cabecera y un solo <main>: si no, el esqueleto no es el
 * esperado y la build falla en vez de publicar una portada a medias.
 */
export function portadaEstatica(esqueleto: string): string {
  if (veces(esqueleto, '</head>') !== 1 || veces(esqueleto, '</main>') !== 1) throw new Error('index.html debe tener un </head> y un </main>');
  // Con función: el texto que se inserta va tal cual (sin interpretar «$&» ni similares).
  return esqueleto.replace('</head>', () => `${PORTADA_ESTATICA_STYLE}</head>`).replace('</main>', () => `${SECCION_IPC}${FICHAS_IPC}</main>${TRAS_MAIN}`);
}
