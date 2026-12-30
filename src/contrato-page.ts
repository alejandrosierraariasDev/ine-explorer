import { conSelector, LANG_LOADER } from './i18n.js';
import { COMPARAR_FIELDS, COMPARAR_URL, INDICADOR_ID, TERRITORIO_ID, type Comparar } from './comparar.js';
import { CRUCE_EXAMPLE_URL, CRUCE_FIELDS, cruceSchema, type Cruce } from './cruce.js';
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

const HEADER = conSelector(
  '<header class="site-header"><a class="brand" href="./">ine-explorer</a>' +
  '<nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html">Relaciones</a><a href="serie.html">Serie</a><a href="contrato.html" aria-current="page">Contrato</a></nav></header>');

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
    paramRow('territorios', 'Lista de los territorios incluidos en la respuesta. Hoy: <code>espana</code>.', `<code>${TERRITORIO_ID}</code>`);
  return card('Parámetros de comparar territorios', `<table><caption>Parámetros</caption><thead><tr><th scope="col">Parámetro</th><th scope="col">Qué indica</th><th scope="col">Valor del ejemplo</th></tr></thead><tbody>${rows}</tbody></table>`);
}

/** Tabla de campos de la respuesta de «comparar territorios». */
export function compararFieldsHtml(): string {
  return card('Campos de la respuesta de comparar territorios', `<table><caption>Campos de la respuesta (todos obligatorios)</caption><thead><tr><th scope="col">Campo</th><th scope="col">Tipo</th><th scope="col">Descripción</th></tr></thead><tbody>${COMPARAR_FIELDS.map(fieldRow).join('')}</tbody></table>`);
}

/** Ejemplo real: la respuesta completa publicada; sin datos descargados, lo dice en vez de inventarlo. */
export function compararExampleHtml(resp?: Comparar): string {
  const get = `<p>Petición: <code data-testid="contrato-comparar-ejemplo-peticion">GET ${COMPARAR_URL}</code></p>`;
  if (resp === undefined) return `<h3>Ejemplo real</h3>${get}<p>El ejemplo se genera al construir la web con los datos del INE; en esta construcción no había datos descargados.</p>`;
  const json = escapeText(JSON.stringify(resp, null, 2));
  const territorios = resp.territorios.map((t) => '<code data-testid="contrato-comparar-ejemplo-territorio">' + escapeText(t.codigo) + '</code>').join(', ');
  const marks = `<p>Indicador: <code data-testid="contrato-comparar-ejemplo-indicador">${escapeText(resp.indicador)}</code>. Territorios: ${territorios}.</p>`;
  return `<h3>Ejemplo real</h3>${get}${marks}<pre tabindex="0"><code data-testid="contrato-comparar-ejemplo-respuesta">${json}</code></pre>`;
}

const serieSection =
  '<section class="serie-card" aria-labelledby="c-serie" data-testid="contrato-seccion-serie"><h2 id="c-serie">Consulta «serie»</h2>' +
  `<p>Los valores de un indicador en un territorio, mes a mes. Respuesta publicada: <a href="${SERIE_URL}">${SERIE_URL}</a>. Parámetros, campos y ejemplo, en <a href="serie.html">serie.html</a>.</p></section>`;

const CRUCE_PARAMS: ReadonlyArray<readonly [string, string, string]> = [
  ['indicador_a', 'Primer indicador (A) que se cruza. Hoy: <code>ipc-indice</code> o <code>coste-salarial</code>.', 'ipc-indice'],
  ['indicador_b', 'Segundo indicador (B) que se cruza. Mismos valores que el indicador A.', 'coste-salarial'],
  ['periodo', 'Periodo (año, AAAA) al que se refieren los valores de ambos. Hoy: <code>2025</code>.', '2025'],
];

const cruceParamRow = ([nombre, que, ejemplo]: readonly [string, string, string]): string =>
  `<tr data-testid="cruce-parametro"><th scope="row">${mono(nombre)}</th><td>${que}</td><td><code>${ejemplo}</code></td></tr>`;

const cruceParams = card('Parámetros de cruce', `<table><caption>Parámetros (los tres obligatorios)</caption><thead><tr><th scope="col">Parámetro</th><th scope="col">Qué indica</th><th scope="col">Valor del ejemplo</th></tr></thead><tbody>${CRUCE_PARAMS.map(cruceParamRow).join('')}</tbody></table>`);

const cruceFields = card('Campos de la respuesta de cruce', `<table><caption>Campos de la respuesta (todos obligatorios)</caption><thead><tr><th scope="col">Campo</th><th scope="col">Tipo</th><th scope="col">Descripción</th></tr></thead><tbody>${CRUCE_FIELDS.map(fieldRow).join('')}</tbody></table>`);

const cruceRespuesta =
  '<p data-testid="cruce-respuesta">Un objeto JSON con un elemento por territorio: el valor del indicador A (<code>valor_a</code>) y el valor del indicador B (<code>valor_b</code>). Ambos valores corresponden al mismo periodo, el recibido como parámetro <code>periodo</code>, que la respuesta repite.</p>';

/** Ejemplo real de «cruce»: la respuesta que la app sirve para la petición mostrada; sin datos, lo dice en vez de inventarlo. */
export function cruceExampleHtml(resp?: Cruce): string {
  const get = `<p>Petición: <code data-testid="cruce-ejemplo-peticion">${escapeText(CRUCE_EXAMPLE_URL)}</code></p>`;
  if (resp === undefined) return `<h3>Ejemplo real</h3>${get}<p>El ejemplo se genera con los datos publicados; en esta construcción no había datos.</p>`;
  return `<h3>Ejemplo real</h3>${get}<pre tabindex="0"><code data-testid="cruce-ejemplo-respuesta">${escapeText(JSON.stringify(resp, null, 2))}</code></pre>`;
}

function cruceSection(cruce?: Cruce): string {
  const schema = escapeText(JSON.stringify(cruceSchema(), null, 2));
  return (
    '<section class="serie-card" aria-labelledby="c-cruce" data-testid="cruce-seccion"><h2 id="c-cruce">Consulta «cruce»</h2>' +
    '<p>Los valores de dos indicadores en cada territorio, para un mismo periodo. Parámetros: dos indicadores y un periodo.</p>' +
    `${cruceParams}<h3>Forma de la respuesta</h3>${cruceRespuesta}${cruceFields}` +
    `<h3>Esquema</h3><pre tabindex="0"><code data-testid="cruce-esquema">${schema}</code></pre>${cruceExampleHtml(cruce)}</section>`
  );
}

function compararSection(comparar?: Comparar): string {
  return (
    '<section class="serie-card" aria-labelledby="c-comparar" data-testid="contrato-seccion-comparar-territorios"><h2 id="c-comparar">Consulta «comparar territorios»</h2>' +
    '<p>Los valores de un indicador en varios territorios, mes a mes, como datos precalculados que se publican junto a la web. Parámetros: un indicador y una lista de territorios.</p>' +
    `${compararParamsHtml()}<h3>Forma de la respuesta</h3><p>Un objeto JSON con estos campos:</p>${compararFieldsHtml()}${compararExampleHtml(comparar)}</section>`
  );
}

/** Documento del contrato de las tres consultas; `comparar` es la respuesta precalculada publicada. */
export function renderContratoDoc(comparar?: Comparar, cruce?: Cruce): string {
  return `<!doctype html>
<html lang="es">
${HEAD}
<body>${HEADER}<main><section class="headline"><h1>Contrato de las consultas</h1><p class="serie-lede">Qué pide y qué devuelve cada consulta: «serie», «cruce» y «comparar territorios».</p></section>${serieSection}${compararSection(comparar)}${cruceSection(cruce)}</main>${FOOTER}${LANG_LOADER}</body>
</html>
`;
}
