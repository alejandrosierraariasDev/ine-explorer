import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { fakeMcp, fixtures } from '../fake.js';
import { ipcMcp, SERIE, type IpcMode } from '../ipc-mcp.js';

// FACT-55: el gráfico del IPC de la portada, servido por la app de verdad con el doble del MCP del IPC. El script
// que carga la portada se ejecuta sobre un DOM mínimo; sus peticiones van a la app y se registran todas.
interface El {
  innerHTML: string;
  textContent: string;
  hidden: boolean;
  clientWidth: number;
  setAttribute: (n: string, v: string) => void;
  addEventListener: () => void;
}
const el = (): El => ({ innerHTML: '', textContent: '', hidden: true, clientWidth: 600, setAttribute: () => undefined, addEventListener: () => undefined });

let app: Server;
let base: string;
let mcp: ReturnType<typeof ipcMcp>;

beforeEach(async () => {
  mcp = ipcMcp();
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, undefined, undefined, createDataCache(0), { allowFakeDate: true, deadlineMs: 200 });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
});
afterEach(() => {
  app.close();
});

async function update(mode: IpcMode, fecha: string): Promise<void> {
  mcp.set(mode);
  const res = await fetch(new URL('api/ipc/actualizar', base), { method: 'POST', body: JSON.stringify({ fecha }) });
  expect(res.status).toBe(200);
}

type Runner = { default: (document: unknown, fetch: unknown, window: unknown) => Promise<void> };

/** Ejecuta el script servido de la portada y devuelve las peticiones que hizo y los nodos que rellenó. */
async function openPortada(): Promise<{ requested: string[]; nodes: Record<string, El>; head: string[]; main: string[] }> {
  const script = await (await fetch(new URL('ipc-portada.js', base))).text();
  const nodes: Record<string, El> = {};
  const head: string[] = [];
  const main: string[] = [];
  const requested: string[] = [];
  const document = {
    // El arranque pide primero lang.js (FACT-101): una etiqueta <script> añadida a <head>.
    createElement: () => ({}),
    head: { insertAdjacentHTML: (_: string, html: string) => head.push(html), appendChild: () => undefined },
    querySelector: () => ({
      insertAdjacentHTML: (_: string, html: string) => {
        main.push(html);
        for (const [, id] of html.matchAll(/id="([^"]+)"/g)) nodes[String(id)] = el();
      },
    }),
    getElementById: (id: string) => nodes[id] ?? null,
  };
  const window: Record<string, unknown> = { addEventListener: () => undefined };
  const browserFetch = (u: string): Promise<Response> => {
    requested.push(u);
    return fetch(new URL(u, base));
  };
  const file = join(await mkdtemp(join(tmpdir(), 'ipc-portada-')), 'script.mjs');
  // El script arranca solo; se espera a que termine con la promesa que devuelve montarPortada.
  await writeFile(file, `export default function (document, fetch, window) {\n${script.replace('montarPortada(document,', 'return montarPortada(document,').replace('(function(){', 'return (function(){')}\n}\n`);
  const runner = (await import(pathToFileURL(file).href)) as Runner;
  await runner.default(document, browserFetch, window);
  return { requested, nodes, head, main };
}

const periodos = (html: string): string[] => [...html.matchAll(/data-testid="ipc-periodo">(?:<span[^>]*>)?([^<]*)</g)].map((m) => String(m[1]));
const valores = (html: string): number[] => [...html.matchAll(/data-testid="ipc-valor">(?:<span[^>]*>)?([^<]*)</g)].map((m) => Number(m[1]));
const avisos = (html: string): string[] => [...html.matchAll(/data-testid="ipc-aviso"><span[^>]*>(?:<span[^>]*>)?([^<]*)</g)].map((m) => String(m[1]));

describe('gráfico del IPC en la portada', () => {
  it('la portada pide explore.js, que carga el script del gráfico del IPC; los dos se sirven como JavaScript', async () => {
    const home = await (await fetch(base)).text();
    expect(home).toContain('<script src="explore.js" defer></script>');
    const explore = await (await fetch(new URL('explore.js', base))).text();
    expect(explore).toContain("s.src = 'ipc-portada.js';");
    const res = await fetch(new URL('ipc-portada.js', base));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
  });

  it('lee solo la consulta «serie» y pinta exactamente sus periodos y valores, sin avisos si no hay cambios', async () => {
    await update('ok', '2026-11-15');
    const { requested, nodes, head, main } = await openPortada();
    expect(requested).toEqual(['data/serie/ipc-general/espana.json']);
    expect(head).toHaveLength(1);
    expect(main[0]).toContain('data-testid="seccion-ipc"');
    const serie = (await (await fetch(new URL('data/serie/ipc-general/espana.json', base))).json()) as { datos: Array<{ periodo: string; valor: number }> };
    expect(periodos(nodes['rel-marcas']?.innerHTML ?? '')).toEqual(SERIE.map(([p]) => p));
    expect(valores(nodes['rel-marcas']?.innerHTML ?? '')).toEqual(serie.datos.map((d) => d.valor));
    expect(nodes['rel-grafico']?.innerHTML.match(/<circle /g)).toHaveLength(24);
    expect(nodes['rel-avisos']?.innerHTML).toBe('');
  });

  it('si la actualización falla, mantiene los datos buenos y muestra el aviso de último dato bueno con el texto de siempre', async () => {
    await update('ok', '2026-11-15');
    await update('http500', '2026-11-16');
    const { nodes } = await openPortada();
    expect(periodos(nodes['rel-marcas']?.innerHTML ?? '')).toHaveLength(24);
    expect(avisos(nodes['rel-avisos']?.innerHTML ?? '')).toEqual(['Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE']);
  });

  it('con un dato revisado y uno nuevo muestra los avisos de cambios con el texto de siempre', async () => {
    await update('ok', '2026-11-15');
    await update('revisado', '2026-11-16');
    expect(avisos((await openPortada()).nodes['rel-avisos']?.innerHTML ?? '')).toEqual(['Dato revisado: agosto de 2026, antes 2,1 %, ahora 2,3 %']);
    await update('octubre', '2026-11-17');
    const { nodes } = await openPortada();
    expect(avisos(nodes['rel-avisos']?.innerHTML ?? '')).toContain('Dato nuevo: octubre de 2026');
    expect(periodos(nodes['rel-marcas']?.innerHTML ?? '').at(-1)).toBe('2026-10');
  });
});

describe('gráfico del IPC en la portada cuando el MCP solo sirve el IPC', () => {
  it('la portada se queda sin la frase de salarios, pero carga el gráfico del IPC y este pinta los datos de «serie»', async () => {
    const soloIpc = (): ReturnType<typeof fixtures> => {
      const fx = fixtures();
      const step5 = fx[4] as unknown as { results: unknown[] };
      step5.results = step5.results.slice(0, 1);
      return fx;
    };
    app.close();
    app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(soloIpc).fetcher }, undefined, undefined, createDataCache(0), { deadlineMs: 200 });
    await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
    const home = await (await fetch(base)).text();
    expect(home).toContain('Datos no disponibles: el INE no responde en este momento.');
    expect(home).not.toContain('<script src="explore.js" defer></script>');
    expect(home.split('<script src="ipc-portada.js" defer></script>')).toHaveLength(2);
    const { requested, nodes } = await openPortada();
    expect(requested).toEqual(['data/serie/ipc-general/espana.json']);
    const serie = (await (await fetch(new URL('data/serie/ipc-general/espana.json', base))).json()) as { datos: Array<{ periodo: string; valor: number }> };
    expect(serie.datos.length).toBeGreaterThan(0);
    expect(periodos(nodes['rel-marcas']?.innerHTML ?? '')).toEqual(serie.datos.map((d) => d.periodo));
    expect(valores(nodes['rel-marcas']?.innerHTML ?? '')).toEqual(serie.datos.map((d) => d.valor));
  });
});
