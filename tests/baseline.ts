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
 * Base B: la portada tal como la servía el producto antes del cambio de diseño del gráfico (commit f559c5b,
 * la rama dev sobre la que se integra el cambio: ya trae la tabla de datos en su tarjeta).
 * Es la salida, byte a byte, de htmlOf(buildPage(...)) de ese commit con tests/fixtures y la fecha NOW.
 * Para regenerarla: `git archive f559c5b src tests/fake.ts tests/fixtures`, empaquetar con esbuild un script
 * que escriba ese buffer y ejecutarlo con node. No se edita a mano: lo que se compara se mide de este fichero.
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
