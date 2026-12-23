import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PARO_PATH, type Comparar } from '../../src/comparar.js';
import { HEAT_SCRIPT } from '../../src/heatmap-page.js';
import { heatGrid, HEAT_SCRIPT_PATH } from '../../src/heatmap-view.js';
import { createDataCache } from '../../src/ipc-route.js';
import type { Fetcher } from '../../src/mcp.js';
import { createApp, createPageCache, start } from '../../src/server.js';
import { epaFixtures, fakeEpaMcp, SID, type EpaFixtures } from '../fake.js';

const TTL_MS = 200;
const servers: http.Server[] = [];

afterEach(() => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    s.close();
  }
  vi.restoreAllMocks();
});

/**
 * El doble EPA servido por HTTP, con una sesión (y un doble) por conexión MCP: así la portada que calienta `start` no
 * se mezcla con la descarga de la tasa de paro. `sessions` cuenta las sesiones abiertas.
 */
async function epaServer(): Promise<{ url: string; sessions: () => number }> {
  const fakes = new Map<string, Fetcher>();
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => {
      body += c.toString('utf8');
    });
    req.on('end', () => {
      const init = (JSON.parse(body) as { method: string }).method === 'initialize';
      const sid = init ? `s${fakes.size + 1}` : String(req.headers['mcp-session-id']);
      if (init) fakes.set(sid, fakeEpaMcp().fetcher);
      const fake = fakes.get(sid) ?? (() => Promise.resolve(new Response('bad', { status: 400 })));
      void fake('mcp', { method: 'POST', headers: { ...(req.headers as Record<string, string>), 'mcp-session-id': SID }, body }).then(async (answer) => {
        res.writeHead(answer.status, { ...Object.fromEntries(answer.headers), ...(init ? { 'mcp-session-id': sid } : {}) });
        res.end(await answer.text());
      });
    });
  });
  servers.push(server.listen(0, '127.0.0.1'));
  await new Promise((r) => server.once('listening', r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`, sessions: () => fakes.size };
}

/** La app con el doble EPA del MCP (sesión y 5 pasos en orden) y una caché corta de la tasa de paro. */
function app(fetcher: Fetcher): string {
  const server = createApp({ url: 'u', fetcher }, createPageCache(), { ready: true }, createDataCache(), { paro: createDataCache(TTL_MS) }).listen(0);
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const lowest = (valor: number) => (): EpaFixtures => {
  const fx = epaFixtures();
  const ceuta = fx[4].results[0]?.results.find((s) => s.Nombre.includes('Ceuta'))?.Data[3];
  if (ceuta !== undefined) ceuta.Valor = valor;
  return fx;
};

describe('cuadrícula de calor servida por la app', () => {
  it('sirve «comparar territorios» de la tasa de paro desde el INE, con el estado de la descarga', async () => {
    const base = app(fakeEpaMcp().fetcher);
    const res = await fetch(base + PARO_PATH);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-ipc-estado')).toContain('"fallo":false');
    const g = heatGrid((await res.json()) as Comparar);
    expect(g.filas).toHaveLength(19);
    expect(g.periodos).toHaveLength(12);
    expect(g.periodos.at(-1)).toBe('2026T3');
  });
  it('un cambio del INE llega a la cuadrícula al caducar la caché', async () => {
    let fake = fakeEpaMcp();
    const base = app((u, i) => fake.fetcher(u, i));
    const before = heatGrid(await (await fetch(base + PARO_PATH)).json());
    fake = fakeEpaMcp(lowest(1.07));
    await new Promise((r) => setTimeout(r, TTL_MS + 50));
    const after = heatGrid(await (await fetch(base + PARO_PATH)).json());
    expect(before.min).toBeGreaterThan(5);
    expect(after.min).toBeCloseTo(1.07, 6);
  });
  it('sirve el script de la cuadrícula y la página lo enlaza', async () => {
    const base = app(fakeEpaMcp().fetcher);
    const script = await fetch(base + HEAT_SCRIPT_PATH);
    expect(script.status).toBe(200);
    expect(script.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(await script.text()).toBe(HEAT_SCRIPT);
    expect(await (await fetch(`${base}/relaciones.html`)).text()).toContain('<script src="relaciones-calor.js" defer></script>');
  });
});

describe('cuadrícula de calor con la app arrancada desde el entorno', () => {
  it('respeta CACHE_TTL_SECONDS: dentro del plazo no vuelve al INE; pasado, sí', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = await epaServer();
    const server = start({ INE_MCP_URL: mcp.url, PORT: '0', CACHE_TTL_SECONDS: '0.3' }, 10_000);
    servers.push(server);
    if (!server.listening) await new Promise((r) => server.once('listening', r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${PARO_PATH}`;
    await vi.waitFor(() => expect(mcp.sessions()).toBe(1));
    expect(heatGrid(await (await fetch(url)).json()).filas).toHaveLength(19);
    await fetch(url);
    expect(mcp.sessions()).toBe(2);
    await new Promise((r) => setTimeout(r, 350));
    await fetch(url);
    expect(mcp.sessions()).toBe(3);
  });
});
