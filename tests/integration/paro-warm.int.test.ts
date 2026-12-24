import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PARO_PATH } from '../../src/comparar.js';
import { heatGrid } from '../../src/heatmap-view.js';
import type { Fetcher } from '../../src/mcp.js';
import { start } from '../../src/server.js';
import { fakeMcpConParo } from '../fake.js';

// Arranque real: quien espera a /health encuentra la tasa de paro de la cuadrícula ya descargada, sin esperar en su
// primera visita la descarga de la EPA (que contra un MCP recién arrancado puede tardar más que la propia prueba).
const servers: http.Server[] = [];
afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** MCP con IPC y EPA cuyo último paso de la EPA espera a `release()`; `calls` cuenta las peticiones recibidas. */
function heldEpaMcp(): { fetcher: Fetcher; calls: () => number; held: () => boolean; release: () => void } {
  const inner = fakeMcpConParo();
  let open: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  let n = 0;
  let waiting = false;
  const fetcher: Fetcher = async (url, init) => {
    n++;
    const body = init?.body as string;
    if (body.includes('ine_select_multiple_table_data') && body.includes('14506')) {
      waiting = true;
      await gate;
    }
    return inner(url, init);
  };
  return { fetcher, calls: () => n, held: () => waiting, release: () => open() };
}

async function until(check: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 400 && !(await check()); i++) await wait(5);
  expect(await check()).toBe(true);
}

describe('arranque: /health espera a la tasa de paro', () => {
  it('sigue en 503 mientras la EPA se descarga y, ya en 200, la cuadrícula sale de la caché', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const realFetch = globalThis.fetch;
    const mcp = heldEpaMcp();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? mcp.fetcher(url, init) : realFetch(url, init)));
    const app = start({ INE_MCP_URL: 'https://mcp', PORT: '0' }, 5);
    servers.push(app);
    const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    const health = async (): Promise<number> => (await realFetch(`${base}/health`)).status;

    await until(() => mcp.held());
    expect(await health()).toBe(503);
    mcp.release();
    await until(async () => (await health()) === 200);

    const before = mcp.calls();
    const res = await realFetch(`${base}${PARO_PATH}`);
    expect(res.status).toBe(200);
    const g = heatGrid(await res.json());
    expect(g.filas).toHaveLength(19);
    expect(g.periodos).toHaveLength(12);
    expect(mcp.calls()).toBe(before);
  });
});
