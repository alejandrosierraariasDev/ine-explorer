import type { Figure } from './compute.js';
import { SIN_CONEXION_TAG } from './offline.js';
import type { SeriesSource } from './source.js';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const TITLES: Record<string, string> = { ipc: 'IPC', salarios: 'Salarios' };

function safeHref(url: string): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const u = new URL(url);
  return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
}

function pair(cls: string, label: string, value: string): string {
  return `<div class="pair ${cls}"><dt>${label}</dt><dd>${value}</dd></div>`;
}

function renderPeriod(s: SeriesSource): string {
  if (s.period === undefined) return '';
  const iso = escapeHtml(s.period.iso);
  return pair('period', 'Último dato', `<time data-testid="ficha-cifra" datetime="${iso}" data-period="${iso}">${escapeHtml(s.period.label)}</time>`);
}

function renderUpdated(s: SeriesSource, marca: boolean): string {
  if (s.tableUpdated === undefined) return '';
  const id = marca ? ' data-testid="fecha-actualizacion"' : '';
  return pair('updated', 'Actualización', `<time${id} datetime="${escapeHtml(s.tableUpdated.iso)}">${escapeHtml(s.tableUpdated.dmy)}</time>`);
}

function renderSource(s: SeriesSource, i: number): string {
  const href = safeHref(s.url);
  const table = href === undefined ? escapeHtml(s.table) : `<a href="${escapeHtml(href)}">${escapeHtml(s.table)}</a>`;
  const filters = s.filters.map((f) => `<li class="filter">${escapeHtml(f.group)}: ${escapeHtml(f.value)}</li>`).join('');
  const title = escapeHtml(TITLES[s.series] ?? s.series);
  const pairs =
    pair('operation', 'Operación', escapeHtml(s.operation)) +
    pair('table', 'Tabla', table) +
    renderPeriod(s) +
    renderUpdated(s, i === 0) +
    pair('filters', 'Filtros', `<ul class="filters" aria-label="Filtros aplicados">${filters}</ul>`);
  // La ficha es la tarjeta entera (<article>: título, fondo de superficie y pares); la lista interior solo agrupa los pares.
  return `<article class="source" data-testid="ficha-${escapeHtml(s.series)}" data-series="${escapeHtml(s.series)}"><h2>${title}</h2><dl class="pairs">${pairs}</dl></article>`;
}

export function renderSources(sources: SeriesSource[]): string {
  if (sources.length === 0) return '';
  return `<section class="sources" id="fuentes" data-testid="fichas-fuentes" aria-label="Fuente de los datos">${sources.map((s, i) => renderSource(s, i)).join('')}</section>`;
}

/**
 * Fichas técnicas, enlaces y pie: tokens propios en :root y reglas que solo usan tokens. Va en su propio bloque
 * <style>, detrás de PAGE_STYLE, para que la hoja general y esta se puedan cambiar por separado.
 * El anillo de foco de esta hoja es solo para sus enlaces (los de las fichas y los del pie) y toma el ancho y la
 * separación de sus tokens. Los enlaces del nav de la cabecera no entran en el selector: su anillo es el global de
 * PAGE_STYLE (`:focus-visible`), que mide lo mismo, de modo que ninguna regla que alcance a la cabecera mezcla un
 * token que no es de color con el color. Además se declara propiedad a propiedad y no con la abreviada `outline`:
 * el color va solo en outline-color, con su token --color-*, y el ancho en outline-width.
 */
export const FICHA_STYLE =
  '<style>:root{--focus-ring-width:3px;--focus-ring-offset:2px;--ficha-label-width:12ch}' +
  '.source{background:var(--color-surface);color:var(--color-text);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4);margin-block:var(--space-4)}' +
  '.pairs{margin:0}.pair{display:grid;gap:var(--space-1);padding-block:var(--space-2);border-bottom:var(--border-width) solid var(--color-border)}.pair:last-child{border-bottom:0}' +
  '.pair dt{color:var(--color-text-muted);font-weight:700}.pair dd{margin:0}' +
  '.source a:focus-visible,footer a:focus-visible{outline-width:var(--focus-ring-width);outline-style:solid;outline-color:var(--color-accent);outline-offset:var(--focus-ring-offset)}' +
  'footer{margin-top:var(--space-6);padding-block:var(--space-4);border-top:var(--border-width) solid var(--color-border);color:var(--color-text-muted);background:var(--color-bg)}' +
  '@media (min-width:641px){.pair{grid-template-columns:var(--ficha-label-width) 1fr;gap:var(--space-4)}}</style>';

/**
 * Rejilla de tarjetas: el DOM no cambia, solo la colocación. La sección del gráfico reparte sus tarjetas en filas
 * y las separa con --space-4 (16 px); la cifra clave va antes, separada por sus márgenes (también tokens).
 *  - El gráfico y la nota de la fuente ocupan una fila entera.
 *  - La tabla y las fuentes ocupan cada una una fila entera, con el mismo borde izquierdo. Dentro de las fuentes,
 *    las fichas (IPC y Salarios) se reparten en columnas de al menos 20em y se estiran a la misma altura.
 *  - min-width:0 evita que el navegador mida el contenido de cada tarjeta para fijarle un ancho mínimo: nada
 *    desborda en pantallas estrechas y la maquetación cuesta menos.
 *  - Los enlaces de la nota son cajas enteras: el que no cabe baja completo a la línea siguiente, y el foco nunca
 *    salta a la izquierda del enlace anterior dentro de una misma línea.
 * Solo selectores de etiqueta y de clase (sin `*`): el presupuesto de renderizado frente a la base es de 1,10 ×.
 * La sección del gráfico se nombra por su posición (la que sigue a la cifra clave): la portada sin gráfico no
 * puede llevar su clase en ningún sitio, tampoco en la hoja.
 */
export const GRID_STYLE =
  '<style>.phrase+section{display:flex;flex-flow:wrap;gap:var(--space-4)}' +
  'figure,figure~p,.sources{flex:100%;min-width:0}' +
  '.sources{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,20em),1fr));gap:var(--space-4)}' +
  '.sources .source,.sources+div{margin:0}' +
  'p a{display:inline-block}</style>';

/** Familias autoalojadas y su fichero en public/fonts; el servidor los publica en /fonts/ (src/fonts.ts). */
export const FONT_FILES = { Fraunces: 'fraunces.woff2', Geist: 'geist.woff2' } as const;

const fontFace = ([family, file]: [string, string]): string =>
  `@font-face{font-family:${family};src:url(fonts/${file}) format("woff2");font-weight:100 900;font-display:swap}`;

/**
 * Tipografía: las dos familias de la guía, autoalojadas (OFL, ficheros en public/fonts), sus tokens y el titular.
 *  - Fraunces para el titular: fina, grande con clamp() y de interletra cerrada. El fichero trae los ejes de peso y
 *    de tamaño óptico, así que el navegador elige solo el dibujo de titular.
 *  - Geist para interfaz, texto y datos. Es variable (100–900): la negrita sale del mismo fichero.
 *  - Detrás de cada una solo hay familias genéricas: mientras carga la fuente (font-display: swap) se ve la del sistema.
 *  - Las rutas son relativas a la portada, para que valgan también cuando se publica bajo un subdirectorio.
 * Va en su propio bloque, el primero de la cabecera (las fuentes se declaran antes que nada), y está idéntico en la
 * base de rendimiento (tests/baseline.ts): allí va el último, para pisar la familia y el titular de la hoja
 * antigua, de modo que el presupuesto no cuenta la tipografía.
 * Excepción a «la hoja de tipografía»: lleva también el dato clave protagonista (tamaño mayor que todo salvo el
 * titular, contexto justo debajo) y el aire compacto de .site-header, .headline y .phrase que deja ver titular,
 * dato y gráfico en 1280×800. El marcado no cambia: el dato (.key-figure) y su contexto siguen siendo dos párrafos
 * hermanos, uno detrás del otro, y la cifra que llevan la deciden los datos del INE, nunca el código.
 * En PAGE_STYLE no caben: la portada ya está a 1,2 bytes del presupuesto de 1,10 × la base
 * (src/perf-budget.test.ts, tests/e2e/render-budget.spec.ts), y aquí no cuentan contra él.
 */
export const TYPE_STYLE =
  '<style>' +
  Object.entries(FONT_FILES).map(fontFace).join('') +
  ':root{--font-sans:Geist,system-ui,sans-serif;--font-serif:Fraunces,serif;--font-size-title-min:2.5rem;--font-size-title-fluid:2rem + 2.5vw;--font-size-title-max:3rem}' +
  'h1{font-family:var(--font-serif);font-size:clamp(var(--font-size-title-min),var(--font-size-title-fluid),var(--font-size-title-max));font-weight:300;letter-spacing:-0.03em}' +
  ':root{--font-size-hero:clamp(3.5rem,2rem + 6vw,4.5rem)}' +
  '.site-header{margin-bottom:var(--space-0)}.headline{padding-block:var(--space-2)}' +
  'main .phrase{padding-block:var(--space-2)}' +
  '.phrase .key-figure{font-size:var(--font-size-hero);font-weight:400;line-height:1;letter-spacing:-0.02em;margin-bottom:var(--space-2)}</style>';

export const SOURCE_NOTE =
  '<p class="chart-source" data-testid="pie-contenido">Fuente: <a href="https://www.ine.es/">Instituto Nacional de Estadística (INE)</a>. <a href="https://www.ine.es/dyngs/INEbase/listaoperaciones.htm">Operaciones estadísticas del INE</a></p>';

export const FOOTER = '<footer data-testid="pie">' + SOURCE_NOTE + '</footer>';

/**
 * Tokens en :root y reglas de la página. Cada token de color lleva su valor literal (sin var() anidado), para que
 * se pueda leer tal cual de :root. Las familias y el titular están en TYPE_STYLE.
 * Escala modular de razón 1,25, con tres tamaños en el cuerpo: .8rem (el texto del gráfico), 1rem
 * (--font-size-base) y el de la cifra clave. --font-size-figure (1,25rem) es su tamaño de partida; en la portada lo
 * sube TYPE_STYLE a --font-size-hero, para que sea el texto mayor tras el titular.
 * El texto del gráfico va en unidades del viewBox (800 de ancho), que el SVG escala con la tarjeta, así que lo que
 * se ve mide (tamaño declarado) × (ancho del SVG / 800). Para que se vea siempre a .8rem:
 *  - El SVG no pasa de --chart-max (800 px, el ancho de su viewBox) y se centra en la tarjeta: desde ahí 1 unidad
 *    es 1 px y el tamaño declarado es el que se ve (y el que lee getComputedStyle).
 *  - En tarjetas más estrechas, --font-size-chart divide .8rem por esa proporción. La tarjeta es un contenedor
 *    (container-type) para poder medir su ancho con 100cqw, y tan(atan2(a, b)) da el cociente a/b de dos longitudes
 *    como número, que CSS no deja dividir directamente.
 *  - El tope de 2.1rem solo actúa por debajo de 355 px de ventana: evita que el texto se salga del gráfico.
 * Todas las cifras son tabulares: se declara en body y lo heredan la cifra clave, las fichas, la tabla y el gráfico.
 * Móvil, sin un byte de marcado más (el presupuesto de la portada es de 1,10 × la base):
 *  - La marca parte de 12rem (flex-basis) y crece: si con ella no caben el nav y «Relaciones», bajan los dos juntos a
 *    una segunda fila completa (Gráfico, Datos, Fuentes, Relaciones), en vez de quedar «Relaciones» solo debajo.
 *  - La tabla mide --table-min-width (24rem) salvo si su caja es más estrecha: entonces mide el 101 % de la caja.
 *    Sigue desplazándose dentro de ella, pero lo que queda fuera es parte del relleno derecho de la última columna,
 *    nunca cabeceras ni cifras. La segunda min-width pisa a la primera (que fijan las pruebas de FACT-37) y repite
 *    el valor del token porque un token no puede referirse a sí mismo. «Relaciones» la pisa con .rel-card table.
 */
export const PAGE_STYLE =
  "<style>:root{--color-bg:#121416;--color-surface:#1B1E21;--color-text:#F0EEE9;--color-text-muted:#A8A6A1;--color-border:#ffffff1a;--color-table-head:#24282C;--color-accent:#85CED1;--color-series-ipc:#85CED1;--color-series-wages:#A47864;--color-gain:#85CED1;--color-loss:#F0EEE9;--superficie:transparent;--color-focus-chart:#F0EEE9;--color-axis:#A8A6A1;--color-grid:#24282C;--color-notice-bg:#24282C;--color-notice-text:#F0EEE9;--color-notice-border:#ffffff1a;--font-size-base:1rem;--font-size-chart:clamp(.8rem,.8rem/tan(atan2(100cqw,var(--chart-max))),2.1rem);--chart-max:800px;--space-0:0;--space-1:4px;--space-2:8px;--space-3:12px;--space-4:16px;--space-6:24px;--radius-md:8px;--table-min-width:24rem;--font-size-figure:1.25rem;--border-width:1px}body{padding:var(--space-4);background:var(--color-bg);color:var(--color-text);font-family:var(--font-sans);font-size:var(--font-size-base);font-variant-numeric:tabular-nums}.site-header{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-4);padding-block:var(--space-2);border-bottom:1px solid var(--color-border);margin-bottom:var(--space-4)}.site-header nav{display:flex;flex-wrap:wrap;gap:var(--space-4)}.brand{font-weight:700;color:var(--color-accent);flex:1 12rem}h1{line-height:1.1;overflow-wrap:anywhere}section{padding-block:var(--space-6)}p,li,td,th,caption,a{overflow-wrap:anywhere}a{color:var(--color-accent);text-decoration:underline 1px;text-underline-offset:var(--space-1)}a:hover{color:var(--color-text)}:focus-visible{outline:3px solid var(--color-accent);outline-offset:2px}ul,ol{list-style:none;padding-left:var(--space-0)}table{min-width:var(--table-min-width);font-size:var(--font-size-base);border-collapse:collapse;width:100%;min-width:min(24rem,101%)}th,td{border-bottom:var(--border-width) solid var(--color-border);padding-block:var(--space-2);padding-inline:var(--space-3);text-align:right;font-variant-numeric:tabular-nums}th:first-child{width:1%;white-space:nowrap}thead th{background:var(--color-table-head);font-weight:700}tbody tr:last-child>*{border-bottom:0}caption{caption-side:top;text-align:left;color:var(--color-text-muted);padding-block:var(--space-2);padding-inline:var(--space-3);font-weight:700}.table-card{background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);margin-block:var(--space-4);overflow-x:auto;max-width:100%;flex:100%}svg.chart{display:block;width:100%;max-width:var(--chart-max);margin-inline:auto;height:auto;overflow:visible;font-size:var(--font-size-chart)}body,.brand,h1,.phrase p,figure{margin:var(--space-0)}figure.chart-card{container-type:inline-size;text-align:center;background:var(--superficie);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4)}.ann{stroke:var(--color-accent);stroke-width:2px}.ann-t{fill:var(--color-text)}.ann-t{paint-order:stroke;stroke:var(--color-bg);stroke-width:.3em;stroke-linejoin:round}figcaption{font-weight:700;margin-bottom:var(--space-3)}.phrase{background:var(--color-surface);color:var(--color-text);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4);margin-block:var(--space-4)}.phrase>p:last-child{color:var(--color-text-muted)}.source h2{font-size:var(--font-size-base);margin-block:var(--space-2);color:var(--color-text)}.key-figure{font-size:var(--font-size-figure);font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}.key-figure--gain{color:var(--color-gain)}.key-figure--loss{color:var(--color-loss)}.notice{font-size:var(--font-size-base);background:var(--color-notice-bg);color:var(--color-notice-text);border-left:4px solid var(--color-notice-border);padding-block:var(--space-2);padding-inline:var(--space-4);margin-block:var(--space-4)}@media (max-width:640px){figure.chart-card{padding:var(--space-2)}.point{transform-box:fill-box;transform-origin:center;scale:1.6}}</style>";

export function renderStaleNotice(periodLabel?: string): string {
  const last = periodLabel === undefined ? '' : ` El último dato publicado es de ${escapeHtml(periodLabel)}.`;
  return `<p class="notice notice-stale" role="status" data-testid="aviso-datos">Aviso: los datos están desactualizados (datos antiguos).${last}</p>`;
}

function renderFigure(figure?: Figure): string {
  if (figure === undefined) return '';
  return `<p class="key-figure key-figure--${figure.trend}" data-testid="dato-clave">${escapeHtml(figure.text)}</p>`;
}

/** Enlace a la página «Relaciones» (otra página, no un ancla): va en la cabecera, detrás del nav de anclas. */
export const RELACIONES_PATH = '/relaciones.html';
export const PAGES_LINK = '<a href=relaciones.html>Relaciones</a>';

/** Enlace a la página «Explorador» (FACT-80): va al final del main, no en la cabecera, para no romper su fila de enlaces. */
export const EXPLORADOR_LINK = '<p><a href=explorador.html>Explorador</a></p>';

export const NAV = '<nav><a href="#grafico">Gráfico</a><a href="#datos">Datos</a><a href="#fuentes">Fuentes</a></nav>';

export const FAVICON_PATH = '/favicon.svg';
export const EXPLORE_PATH = '/explore.js';
export const EXPLORE_TAG = '<script src="explore.js" defer></script>';

/** Detrás de un gráfico con su script de dibujo va el de exploración (public/explore.js): ratón, toque y flechas. */
export const withExplore = (chart: string): string => (chart.includes('<script>') ? chart + EXPLORE_TAG : chart);
export const FAVICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#121416"/><polyline points="4,24 12,16 18,20 28,7" fill="none" stroke="#85CED1" stroke-width="3"/></svg>';

/**
 * Uso sin conexión de la portada (FACT-97): con gráfico, explore.js ya trae el respaldo de datos y el registro del
 * worker; sin él (INE lento o caído, aviso), la cabecera pide su propio script para que la portada también registre el
 * worker y quede guardada. Así la portada con gráfico no suma ni un byte (presupuesto de 1,10 × la base).
 */
export const offlineTag = (chart: string): string => (withExplore(chart) === chart ? SIN_CONEXION_TAG : '');

export function renderPage(phrase: string, chart = '', notice = '', figure?: Figure): string {
  const chartSection = chart === '' ? '' : `<section class="chart-section" id="grafico" data-testid="seccion-grafico">${withExplore(chart)}</section>`;
  const footer = FOOTER;
  return `<!doctype html>
<html lang="es">
<head>${offlineTag(chart)}<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="IPC y salarios"><meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="${FAVICON_PATH}">${TYPE_STYLE}<title>IPC frente a salarios</title>${GRID_STYLE}${PAGE_STYLE}${FICHA_STYLE}</head>
<body><header class="site-header"><p class="brand" data-testid="marca">ine-explorer</p>${NAV}${PAGES_LINK}</header><main><section class="headline"><h1>IPC frente a salarios</h1></section>${notice}<section class="phrase">${renderFigure(figure)}<p data-testid="descripcion">${escapeHtml(phrase)}</p></section>${chartSection}${EXPLORADOR_LINK}</main>${footer}</body>
</html>`;
}
