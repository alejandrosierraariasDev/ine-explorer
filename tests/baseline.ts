import { readFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildPage, htmlOf } from '../src/server.js';
import { fakeMcp, fixtures, longFixtures } from './fake.js';

/** Margen de rendimiento (AC-CHART-8-3): el valor de después no supera 1,10 × la base B. */
export const BUDGET = 1.1;

/** Fecha con la que se generan la portada de antes y la de después: mismas respuestas grabadas del INE, mismo día. */
export const NOW = new Date('2026-12-01T00:00:00Z');

/**
 * Base B: la portada de antes del cambio de diseño del gráfico (commit f559c5b, que ya trae la tabla de datos en
 * su tarjeta), con lo que han añadido después estas historias que no tocan el gráfico (src/render.ts): las fichas
 * técnicas y el pie, y el icono, el theme-color y el anillo de foco global. Así el presupuesto no cuenta ese
 * contenido; src/perf-budget.test.ts comprueba que es idéntico en la base y en la portada de ahora. La hoja de la
 * rejilla (GRID_STYLE) no está en la base: cuenta contra el presupuesto, igual que el cambio del gráfico.
 * Lleva también la hoja de tipografía (TYPE_STYLE: las fuentes autoalojadas y el titular), idéntica a la de ahora
 * y la última de su cabecera, para que pise la familia y el titular de la hoja antigua: así las dos portadas piden
 * las mismas fuentes y el presupuesto tampoco cuenta la tipografía.
 * Es la salida de htmlOf(buildPage(...)) con tests/fixtures y la fecha NOW, más esa hoja. Para regenerarla:
 *   1. `git archive f559c5b | tar -x -C <carpeta>`
 *   2. `git apply --directory=<carpeta>` de `git diff b6fa241 861af95 -- src/render.ts` (861af95 integra las fichas
 *      en dev y b6fa241 es esa rama justo antes; el parche no toca la hoja general ni el gráfico)
 *   3. en esa carpeta, las dos inserciones del icono y del foco (la hoja general de f559c5b es otra línea, así que
 *      el parche de esa historia no se le puede aplicar con git):
 *        sed -i -e 's|a{color:var(--color-accent)}|&:focus-visible{outline:3px solid var(--color-accent);outline-offset:2px}|' \
 *          -e 's|<title>|<meta name="theme-color" content="#0b1020"><link rel="icon" type="image/svg+xml" href="/favicon.svg">&|' src/render.ts
 *   4. ejecutar allí un script que escriba en este fichero ese buffer con la hoja de tipografía de ahora al final
 *      de la cabecera (la cabecera de f559c5b es otra línea y tampoco admite el parche de esa historia):
 *        import { TYPE_STYLE } from '<este repositorio>/src/render.js';
 *        html.replace('</head>', `${TYPE_STYLE}</head>`)
 *   5. la cabecera con navegación (FACT-32), que tampoco toca el gráfico: las reglas `.site-header` y
 *      `.site-header nav` de la hoja general, el <nav> detrás de la marca, los id y data-testid de las tres
 *      secciones (grafico, datos, fuentes) y, en la hoja de las fichas, la regla del anillo de foco de ahora
 *      (`.source a:focus-visible,footer a:focus-visible`, que lo declara con outline-width, outline-style y
 *      outline-color). Se copian de src/render.ts.
 *   6. la meta description (FACT-39), que tampoco toca el gráfico: `<meta name="description" content="IPC y salarios">`
 *      entre la meta viewport y la de theme-color, en la misma posición que en src/render.ts, de donde se copia.
 * Sin el paso 3 salen 11276 bytes y sin los pasos 2 y 3 la base original de 9727; con los tres, 11449, y con la
 * hoja de tipografía del paso 4, 11449 más lo que mida esa hoja. Con el paso 5, 4783 bytes son la cabecera del
 * documento (hasta </head>) sin contar la hoja de tipografía. Lo que se compara se mide de este fichero, y
 * src/perf-budget.test.ts comprueba que, sin esa hoja, la cabecera sigue midiendo 4783.
 *   7. el enlace a la consulta «serie» (FACT-54): `SERIE_DOC_LINK` de src/chart.render.ts, justo detrás de la tabla
 *      de datos y antes del <script> del gráfico, en la misma posición que en la portada de ahora.
 */
export function before(): Buffer {
  return readFileSync(new URL('./fixtures/baseline/portada-antes.html', import.meta.url));
}

/**
 * Juegos de datos con los que se compara la portada de ahora con la de antes del rediseño visual:
 *  - `grabada`: las respuestas grabadas de tests/fixtures (2024–2026).
 *  - `larga`: las mismas con la serie larga real del paso 5 (tests/fixtures/serie-larga, 2018–2026), que es lo
 *    que enseña la portada publicada.
 * `file` es la portada de `dev` justo antes del rediseño (commit dc2f539) con esos datos y la fecha NOW: la salida
 * de htmlOf(buildPage(...)), sin tocar. Para regenerarlas: `git archive dc2f539 | tar -x -C <carpeta>` y ejecutar
 * allí un script que, por cada juego, escriba en su fichero
 *   htmlOf(await buildPage({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(<fixtures del juego>).fetcher }, NOW))
 * importando buildPage y htmlOf de <carpeta>/src/server.js y el resto de este repositorio.
 */
export const DATASETS = {
  grabada: { fixtures, file: 'portada-dev.html' },
  larga: { fixtures: longFixtures, file: 'portada-dev-serie-larga.html' },
} as const;
export type Dataset = keyof typeof DATASETS;
export const DATASET_NAMES = Object.keys(DATASETS) as Dataset[];

/** La portada de antes del rediseño visual (la de `dev`), con uno de los juegos de datos. */
export function beforeRedesign(dataset: Dataset): Buffer {
  return readFileSync(new URL(`./fixtures/baseline/${DATASETS[dataset].file}`, import.meta.url));
}

/** La portada de ahora, con los mismos datos y la misma fecha que la base. */
export async function after(dataset: Dataset = 'grabada'): Promise<Buffer> {
  return htmlOf(await buildPage({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(DATASETS[dataset].fixtures).fetcher }, NOW));
}

/** Texto de un fragmento de HTML: de cada trozo que empieza en «<» se queda con lo que sigue a su «>». */
const text = (html: string): string =>
  html
    .split('<')
    .map((part) => part.slice(part.indexOf('>') + 1))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
const all = (html: string, re: RegExp): string[] => [...html.matchAll(re)].map((m) => String(m[1]));
/** Las marcas de punto de la portada anterior (year, value) y de ahora (anio, valor) dicen lo mismo. */
const normPoint = (p: string): string => p.replace('anio', 'year').replace('valor', 'value');
const one = (html: string, re: RegExp): string => re.exec(html)?.[1] ?? '';

/** Lo que la portada dice con datos: cifra clave, frase, título del gráfico, puntos, tabla y fichas de las fuentes. */
export interface PageData {
  title: string;
  keyFigure: string;
  description: string;
  chartTitle: string;
  points: string[];
  names: string[];
  caption: string;
  columns: string[];
  rows: string[];
  sources: string;
  footer: string;
}

/** Extrae esos datos del HTML de una portada; vale para la de antes y para la de ahora (solo cambian estilos y marcas de prueba). */
export function dataOf(page: Buffer | string): PageData {
  const html = page.toString();
  return {
    title: one(html, /<h1>([^<]*)<\/h1>/),
    keyFigure: one(html, /<p class="key-figure[^>]*>([^<]*)<\/p>/),
    description: one(html, /<section class="phrase">(?:<p class="key-figure[^>]*>[^<]*<\/p>)?<p[^>]*>([^<]*)<\/p>/),
    chartTitle: one(html, /<figcaption>([^<]*)<\/figcaption>/),
    points: all(html, /(data-(?:anio|year)="\d+" data-(?:valor|value)="[^"]*")/g).map(normPoint),
    names: all(html, /aria-label="([^"]*)"/g),
    caption: one(html, /<caption>([^<]*)<\/caption>/),
    columns: all(html, /<th scope="col">([^<]*)<\/th>/g),
    rows: all(html, /<tr>(<th scope="row">[\s\S]*?)<\/tr>/g).map(text),
    sources: text(one(html, /(<section class="sources"[\s\S]*?<\/section>)/)),
    footer: text(one(html, /(<footer[^>]*>[\s\S]*<\/footer>)/)),
  };
}

/** El bloque del gráfico de una portada: de la figura al script que lo hace navegable (incluye fuentes y tabla). */
export function chartOf(html: Buffer): string {
  const text = html.toString('utf8');
  return text.slice(text.indexOf('<figure'), text.indexOf('</script>') + '</script>'.length);
}

export interface Served {
  url: string;
  close: () => void;
}

/**
 * Sirve cada documento en /<nombre> con las mismas cabeceras que pone la aplicación en la portada, para medir
 * el de antes y el de después en las mismas condiciones (mismo servidor, misma máquina, misma ejecución).
 */
export async function serve(pages: Record<string, Buffer>): Promise<Served> {
  const server = http.createServer((req, res) => {
    const body = pages[String(req.url).slice(1)];
    if (body === undefined) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-length': body.length });
    res.end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const close = (): void => {
    server.close();
  };
  return { url: `http://127.0.0.1:${port}/`, close };
}
