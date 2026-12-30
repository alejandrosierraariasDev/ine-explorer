import { conSelector, LANG_LOADER } from './i18n.js';
import { FUENTE_NOMBRE } from './ipc-data.js';
import { FAVICON_PATH, FICHA_STYLE, FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';
import { SERIE_FIELDS, serieOf, type Serie } from './serie.js';
import type { IpcRecord } from './ipc-data.js';

/** Ruta relativa (a la página) de la respuesta publicada de «serie» para IPC general y España. */
export const SERIE_URL = 'data/serie/ipc-general/espana.json';

/** Periodos que lleva el fragmento del ejemplo. */
export const EXAMPLE_PERIODS = 6;

export const escapeText = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STYLE =
  '<style>:root{--serie-measure:65ch;--font-size-small:.875rem;--font-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}.serie-lede{color:var(--color-text-muted);max-width:var(--serie-measure)}' +
  '.serie-card{display:grid;gap:var(--space-4);min-width:0;margin-block:var(--space-6)}.serie-card h2{margin:var(--space-0)}' +
  '.serie-card p{max-width:var(--serie-measure);margin:var(--space-0)}.serie-card .table-card{margin:var(--space-0);width:100%}' +
  '.serie-card table{min-width:var(--space-0)}.serie-card th,.serie-card td{text-align:left}' +
  '.serie-card pre{margin:var(--space-0);padding:var(--space-4);overflow:auto;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);font-size:var(--font-size-small);max-width:100%}' +
  '.serie-card pre:focus-visible{outline-offset:var(--space-1)}.serie-card code,.serie-mono{font-size:var(--font-size-small);overflow-wrap:anywhere}.serie-mono{font-family:var(--font-mono)}</style>';

const HEAD =
  '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<meta name="description" content="Consulta «serie»: parámetros, forma de la respuesta y un ejemplo real con el IPC general de España">' +
  `<meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="${FAVICON_PATH.slice(1)}">` +
  `${TYPE_STYLE}<title>Consulta «serie» · ine-explorer</title>${PAGE_STYLE}${FICHA_STYLE}${STYLE}</head>`;

const HEADER = conSelector(
  '<header class="site-header"><a class="brand" href="./">ine-explorer</a>' +
  '<nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html">Relaciones</a><a href="serie.html" aria-current="page">Serie</a></nav></header>');

const cell = (c: string, i: number): string => (i === 0 ? '<th scope="row">' + c + '</th>' : '<td>' + c + '</td>');
const row = (cells: string[]): string => '<tr>' + cells.map(cell).join('') + '</tr>';

/** Parámetros de la consulta. */
export const PARAMS_HTML =
  '<div class="table-card" role="region" aria-label="Parámetros de la consulta" tabindex="0"><table data-testid="serie-doc-parametros"><caption>Parámetros</caption>' +
  '<thead><tr><th scope="col">Parámetro</th><th scope="col">Qué indica</th><th scope="col">Valor del ejemplo</th></tr></thead><tbody>' +
  [
    row(['<code>indicador</code>', 'Qué se mide. Hoy: <code>ipc-general</code>, la variación anual del IPC general.', '<code>ipc-general</code> (IPC general)']),
    row(['<code>territorio</code>', 'Ámbito geográfico. Hoy: <code>espana</code>, el total nacional.', '<code>espana</code> (España)']),
    row([
      '<code>rango de periodos</code>',
      'Meses pedidos, <code>desde</code> y <code>hasta</code> (AAAA-MM). La web publicada incluye siempre el rango completo disponible; la app en vivo acepta <code>?desde=AAAA-MM&amp;hasta=AAAA-MM</code>.',
      'Rango completo disponible',
    ]),
  ].join('') +
  '</tbody></table></div>';

/** Lista de campos de la respuesta, una fila (data-testid="serie-doc-campo") por campo documentado; nombre y tipo van en línea (sin <code>) para que la fila se lea como un solo texto. */
export function fieldsHtml(): string {
  const rows = SERIE_FIELDS.map(
    (f) =>
      `<tr data-testid="serie-doc-campo"><th scope="row"><span class="serie-mono" data-testid="serie-doc-campo-nombre">${escapeText(f.nombre)}</span></th><td><span class="serie-mono" data-testid="serie-doc-campo-tipo">${escapeText(f.tipo)}</span></td><td>${escapeText(f.descripcion)}</td></tr>`,
  ).join('');
  return `<div class="table-card" role="region" aria-label="Campos de la respuesta" tabindex="0"><table><caption>Campos de la respuesta</caption><thead><tr><th scope="col">Campo</th><th scope="col">Tipo</th><th scope="col">Descripción</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Fragmento (los últimos periodos) de la respuesta publicada, con la misma forma. */
export function exampleOf(records: readonly IpcRecord[]): Serie {
  return serieOf(records.slice(-EXAMPLE_PERIODS));
}

/** Sección del ejemplo real; sin datos descargados, dice que no hay ejemplo en vez de inventarlo. */
export function exampleHtml(records: readonly IpcRecord[]): string {
  const intro =
    '<p>Parámetros: indicador <strong>IPC general</strong> (<code>ipc-general</code>), territorio <strong>España</strong> (<code>espana</code>), rango completo de periodos disponible.</p>' +
    `<p>Respuesta publicada: <a href="${SERIE_URL}" data-testid="serie-doc-ejemplo-url">${SERIE_URL}</a></p>`;
  if (records.length === 0) return `<section class="serie-card" data-testid="serie-doc-ejemplo"><h2>Ejemplo real</h2>${intro}<p>El ejemplo se genera al construir la web con los datos del INE; en esta construcción no había datos descargados.</p></section>`;
  const json = escapeText(JSON.stringify(exampleOf(records), null, 2));
  return `<section class="serie-card" data-testid="serie-doc-ejemplo"><h2>Ejemplo real: IPC general de España</h2>${intro}<p>Fragmento de esa respuesta (los últimos ${EXAMPLE_PERIODS} periodos):</p><pre tabindex="0"><code data-testid="serie-doc-ejemplo-respuesta">${json}</code></pre></section>`;
}

/** Documento de la consulta «serie»; `records` son los datos reales publicados (vacío si no se han descargado). */
export function renderSerieDoc(records: readonly IpcRecord[] = []): string {
  return `<!doctype html>
<html lang="es">
${HEAD}
<body>${HEADER}<main><section class="headline"><h1>Consulta «serie»</h1><p class="serie-lede">Los valores de un indicador en un territorio, mes a mes, como datos precalculados que se publican junto a la web. Fuente: ${FUENTE_NOMBRE}.</p></section><section class="serie-card" aria-label="Parámetros"><h2>Parámetros</h2>${PARAMS_HTML}</section><section class="serie-card" aria-label="Respuesta"><h2>Forma de la respuesta</h2><p>Un objeto JSON con estos campos:</p>${fieldsHtml()}</section>${exampleHtml(records)}</main>${FOOTER}${LANG_LOADER}</body>
</html>
`;
}
