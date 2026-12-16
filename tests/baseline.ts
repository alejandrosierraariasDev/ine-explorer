import { readFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildPage, htmlOf } from '../src/server.js';
import { fakeMcp } from './fake.js';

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
 * Es la salida, byte a byte, de htmlOf(buildPage(...)) con tests/fixtures y la fecha NOW. Para regenerarla:
 *   1. `git archive f559c5b | tar -x -C <carpeta>`
 *   2. `git apply --directory=<carpeta>` de `git diff b6fa241 861af95 -- src/render.ts` (861af95 integra las fichas
 *      en dev y b6fa241 es esa rama justo antes; el parche no toca la hoja general ni el gráfico)
 *   3. en esa carpeta, las dos inserciones del icono y del foco (la hoja general de f559c5b es otra línea, así que
 *      el parche de esa historia no se le puede aplicar con git):
 *        sed -i -e 's|a{color:var(--color-accent)}|&:focus-visible{outline:3px solid var(--color-accent);outline-offset:2px}|' \
 *          -e 's|<title>|<meta name="theme-color" content="#0b1020"><link rel="icon" type="image/svg+xml" href="/favicon.svg">&|' src/render.ts
 *   4. ejecutar allí un script que escriba ese buffer en este fichero.
 * Sin el paso 3 salen 11276 bytes y sin los pasos 2 y 3 la base original de 9727; con los tres, 11449. No se edita
 * a mano: lo que se compara se mide de este fichero.
 */
export function before(): Buffer {
  return readFileSync(new URL('./fixtures/baseline/portada-antes.html', import.meta.url));
}

/** La portada de ahora, con los mismos datos y la misma fecha que la base. */
export async function after(): Promise<Buffer> {
  return htmlOf(await buildPage({ url: 'http://mcp.test/mcp', fetcher: fakeMcp().fetcher }, NOW));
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
