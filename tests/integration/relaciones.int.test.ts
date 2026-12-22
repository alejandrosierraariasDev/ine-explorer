import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Obs } from '../../src/points.js';
import { createApp } from '../../src/server.js';
import { fakeMcp, fixtures, type Fixtures } from '../fake.js';

// FACT-42: la página «Relaciones» servida por la app, con su script ejecutándose sobre un DOM mínimo y leyendo
// el fichero propio de la propia app (que la app descarga del doble del MCP): un punto y una fila por registro,
// y la frase con el último registro.
function data(): Fixtures {
  const fx = fixtures();
  const entry = fx[4].results[0] as unknown as { results: Array<{ Data: Obs[] }> };
  entry.results = [
    {
      Data: [
        { Anyo: 2026, Valor: 3.1, Periodo: { Codigo: '10' } },
        { Anyo: 2026, Valor: 2.9, Periodo: { Codigo: '09' } },
        { Anyo: 2026, Valor: -0.2, Periodo: { Codigo: '08' } },
        { Anyo: 2026, Valor: 2.7, Periodo: { Codigo: '07' } },
      ] as Obs[],
    },
  ];
  return fx;
}

interface El {
  innerHTML: string;
  textContent: string;
  hidden: boolean;
  clientWidth: number;
  on: Record<string, () => void>;
  setAttribute: (n: string, v: string) => void;
  addEventListener: (t: string, f: () => void) => void;
}

const el = (): El => {
  const e: El = { innerHTML: '', textContent: '', hidden: true, clientWidth: 600, on: {}, setAttribute: () => undefined, addEventListener: (t, f) => (e.on[t] = f) };
  return e;
};

let app: Server;
let base: string;

beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(data).fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
});
afterAll(() => {
  app.close();
});

type Runner = { default: (document: unknown, fetch: unknown, window: unknown) => void };

/** Ejecuta el texto del script servido como cuerpo de una función cuyos parámetros hacen de globales del navegador. */
async function runServed(script: string, document: unknown, fetch: unknown, window: unknown): Promise<void> {
  const file = join(await mkdtemp(join(tmpdir(), 'relaciones-')), 'script.mjs');
  await writeFile(file, `export default function (document, fetch, window) {\n${script}\n}\n`);
  const runner = (await import(pathToFileURL(file).href)) as Runner;
  runner.default(document, fetch, window);
}

describe('página «Relaciones» en la app', () => {
  it('la portada enlaza la página, y la página carga su script y su fichero propio con rutas relativas', async () => {
    const home = await (await fetch(base)).text();
    expect(home).toContain('<a href=relaciones.html>Relaciones</a>');
    const page = await fetch(new URL('relaciones.html', base));
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<script src="relaciones.js" defer></script>');
  });

  it('el script servido dibuja un punto y una fila por registro del fichero propio y cita el último', async () => {
    const script = await (await fetch(new URL('relaciones.js', base))).text();
    const nodes: Record<string, El> = { 'rel-frase': el(), 'rel-grafico': el(), 'rel-filas': el(), 'rel-boton': el(), 'rel-tabla': el() };
    const requested: string[] = [];
    const browserFetch = (u: string): Promise<Response> => {
      requested.push(u);
      return fetch(new URL(u, base));
    };
    const document = { getElementById: (id: string) => nodes[id] ?? null };
    const window = { addEventListener: () => undefined };
    // Se ejecuta el script tal cual lo recibe el navegador, con document, fetch y window sustituidos por los de prueba.
    await runServed(script, document, browserFetch, window);
    await expect.poll(() => nodes['rel-frase']?.textContent).toContain('octubre 2026');
    // FACT-55: el gráfico lee solo la consulta «serie», con los mismos registros que el fichero propio.
    expect(requested).toEqual(['data/serie/ipc-general/espana.json']);
    const file = (await (await fetch(new URL('data/ipc-variacion-anual.json', base))).json()) as Array<{ periodo: string }>;
    expect(file.map((r) => r.periodo)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10']);
    expect(nodes['rel-frase']?.textContent).toBe('En octubre 2026, la variación anual del IPC general de España fue de +3,1 %.');
    expect(nodes['rel-grafico']?.innerHTML.match(/<circle /g)).toHaveLength(4);
    expect([...(nodes['rel-grafico']?.innerHTML ?? '').matchAll(/data-periodo="([^"]*)"/g)].map((m) => m[1])).toEqual(file.map((r) => r.periodo));
    expect(nodes['rel-filas']?.innerHTML.match(/<tr /g)).toHaveLength(4);
    expect(nodes['rel-filas']?.innerHTML).toContain('<td>agosto 2026</td><td>-0,2</td>');
    nodes['rel-boton']?.on.click?.();
    expect(nodes['rel-tabla']?.hidden).toBe(false);
  });
});
