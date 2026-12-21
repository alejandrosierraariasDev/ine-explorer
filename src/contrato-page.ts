import { COMPARAR_FIELDS, COMPARAR_URL, compararOf, INDICADOR_ID, TERRITORIO_ID } from './comparar.js';
import type { IpcRecord } from './ipc-data.js';
import { escapeText, SERIE_URL } from './serie-page.js';
import { FAVICON_PATH, FICHA_STYLE, FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';

export const CONTRATO_PATH = '/contrato.html';

const STYLE =
  '<style>:root{--serie-measure:65ch;--font-size-small:.875rem;--font-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}.serie-lede{color:var(--color-text-muted);max-width:var(--serie-measure)}' +
  '.serie-card{display:grid;gap:var(--space-4);min-width:0;margin-block:var(--space-6)}.serie-card h2{margin:var(--space-0)}' +
  '.serie-card p{max-width:var(--serie-measure);margin:var(--space-0)}.serie-card .table-card{margin:var(--space-0);width:100%}' +
  '.serie-card table{min-width:var(--space-0)}.serie-card th,.serie-card td{text-align:left}' +
  '.serie-card pre{margin:var(--space-0);padding:var(--space-4);overflow:auto;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);font-size:var(--font-size-small);max-width:100%}' +
  '.serie-card pre:focus-visible{outline-offset:var(--space-1)}.serie-card code,.serie-mono{font-size:var(--font-size-small);overflow-wrap:anywhere}.serie-mono{font-family:var(--font-mono)}</style>';

const HEAD =
  '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<meta name="description" content="Contrato de las consultas «serie», «cruce» y «comparar territorios»: parámetros, forma de la respuesta y un ejemplo real">' +
  `<meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="${FAVICON_PATH.slice(1)}">` +
  `${TYPE_STYLE}<title>Contrato de las consultas · ine-explorer</title>${PAGE_STYLE}${FICHA_STYLE}${STYLE}</head>`;

const HEADER =
  '<header class="site-header"><a class="brand" href="./">ine-explorer</a>' +
  '<nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html">Relaciones</a><a href="serie.html">Serie</a><a href="contrato.html" aria-current="page">Contrato</a></nav></header>';

const mono = (s: string): string => `<span class="serie-mono">${escapeText(s)}</span>`;

function paramRow(nombre: string, que: string, ejemplo: string): string {
  return `<tr data-testid="contrato-comparar-parametro"><th scope="row">${mono(nombre)}</th><td>${que}</td><td>${ejemplo}</td></tr>`;
}

function fieldRow(f: { nombre: string; tipo: string; descripcion: string }): string {
  return (
    `<tr data-testid="contrato-comparar-campo"><th scope="row"><span class="serie-mono" data-testid="campo-nombre">${escapeText(f.nombre)}</span></th>` +
    `<td><span class="serie-mono" data-testid="campo-tipo">${escapeText(f.tipo)}</span></td><td>${escapeText(f.descripcion)}</td></tr>`
  );
}

const card = (label: string, table: string): string => `<div class="table-card" role="region" aria-label="${label}" tabindex="0">${table}</div>`;

/** Tabla de parámetros de «comparar territorios». */
export function compararParamsHtml(): string {
  const rows =
    paramRow('indicador', 'Qué se compara. Hoy: <code>ipc-general</code>, la variación anual del IPC general.', `<code>${INDICADOR_ID}</code>`) +
    paramRow('territorios', 'Lista de territorios, separados por comas (<code>?territorios=a,b</code> en la app en vivo). Hoy: <code>espana</code>. Sin la lista, se comparan todos los que hay.', `<code>${TERRITORIO_ID}</code>`);
  return card('Parámetros de comparar territorios', `<table><caption>Parámetros</caption><thead><tr><th scope="col">Parámetro</th><th scope="col">Qué indica</th><th scope="col">Valor del ejemplo</th></tr></thead><tbody>${rows}</tbody></table>`);
}

/** Tabla de campos de la respuesta de «comparar territorios». */
export function compararFieldsHtml(): string {
  return card('Campos de la respuesta de comparar territorios', `<table><caption>Campos de la respuesta (todos obligatorios)</caption><thead><tr><th scope="col">Campo</th><th scope="col">Tipo</th><th scope="col">Descripción</th></tr></thead><tbody>${COMPARAR_FIELDS.map(fieldRow).join('')}</tbody></table>`);
}

/** Ejemplo real: la respuesta completa publicada; sin datos descargados, lo dice en vez de inventarlo. */
export function compararExampleHtml(records: readonly IpcRecord[]): string {
  const get = `<p>Petición: <code data-testid="contrato-comparar-ejemplo-peticion">GET ${COMPARAR_URL}</code></p>`;
  if (records.length === 0) return `<h3>Ejemplo real</h3>${get}<p>El ejemplo se genera al construir la web con los datos del INE; en esta construcción no había datos descargados.</p>`;
  const resp = compararOf(records);
  const json = escapeText(JSON.stringify(resp, null, 2));
  const marks = `<p>Indicador: <code data-testid="contrato-comparar-ejemplo-indicador">${escapeText(resp.indicador)}</code>. Territorios: ${resp.territorios.map((t) => `<code data-testid="contrato-comparar-ejemplo-territorio">${escapeText(t.codigo)}</code>`).join(', ')}.</p>`;
  return `<h3>Ejemplo real</h3>${get}${marks}<pre tabindex="0"><code data-testid="contrato-comparar-ejemplo-respuesta">${json}</code></pre>`;
}

const serieSection =
  '<section class="serie-card" aria-labelledby="c-serie" data-testid="contrato-seccion-serie"><h2 id="c-serie">Consulta «serie»</h2>' +
  `<p>Los valores de un indicador en un territorio, mes a mes. Respuesta publicada: <a href="${SERIE_URL}">${SERIE_URL}</a>. Parámetros, campos y ejemplo, en <a href="serie.html">serie.html</a>.</p></section>`;

const cruceSection =
  '<section class="serie-card" aria-labelledby="c-cruce" data-testid="contrato-seccion-cruce"><h2 id="c-cruce">Consulta «cruce»</h2>' +
  '<p>El cruce del IPC con los salarios: cuánto ha ganado o perdido poder adquisitivo el salario entre el primer y el último año comunes. Se publica en la portada de la app (<a href="./">portada</a>), sin parámetros, y se presenta como frase y gráfico base 100; no tiene respuesta en JSON propia.</p></section>';

function compararSection(records: readonly IpcRecord[]): string {
  return (
    '<section class="serie-card" aria-labelledby="c-comparar" data-testid="contrato-seccion-comparar-territorios"><h2 id="c-comparar">Consulta «comparar territorios»</h2>' +
    '<p>Los valores de un indicador en varios territorios, mes a mes, como datos precalculados que se publican junto a la web. Parámetros: un indicador y una lista de territorios.</p>' +
    `${compararParamsHtml()}<h3>Forma de la respuesta</h3><p>Un objeto JSON con estos campos:</p>${compararFieldsHtml()}${compararExampleHtml(records)}</section>`
  );
}

/** Documento del contrato de las tres consultas; `records` son los datos reales publicados (vacío si no se han descargado). */
export function renderContratoDoc(records: readonly IpcRecord[] = []): string {
  return `<!doctype html>
<html lang="es">
${HEAD}
<body>${HEADER}<main><section class="headline"><h1>Contrato de las consultas</h1><p class="serie-lede">Qué pide y qué devuelve cada consulta: «serie», «cruce» y «comparar territorios».</p></section>${serieSection}${cruceSection}${compararSection(records)}</main>${FOOTER}</body>
</html>
`;
}
