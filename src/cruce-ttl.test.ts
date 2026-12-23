import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rentaParoMcp } from '../tests/renta-paro-mcp.js';
import { CRUCE_RENTA_PARO_PATH } from './cruce.js';
import { start } from './server.js';

// FACT-62: la app arrancada con start(env) guarda la renta y el paro con la vigencia de SERIE_CACHE_TTL_SECONDS.
const servers: Server[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('start(env): caché de renta y paro', () => {
  it('vuelve a pedir la renta y el paro al MCP cuando caduca SERIE_CACHE_TTL_SECONDS, y no antes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const realFetch = globalThis.fetch;
    const mcp = rentaParoMcp();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? mcp.fetcher(url, init) : realFetch(url, init)));
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const descargas = (): number => mcp.calls.filter((c) => c.tool === 'ine_select_multiple_table_data').length;
    const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0', SERIE_CACHE_TTL_SECONDS: '1' }, 60_000);
    servers.push(s);
    await new Promise<void>((resolve) => (s.listening ? resolve() : s.once('listening', resolve)));
    const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}${CRUCE_RENTA_PARO_PATH}`;
    expect((await realFetch(url)).status).toBe(200);
    expect(descargas()).toBe(1);
    vi.advanceTimersByTime(999);
    expect((await realFetch(url)).status).toBe(200);
    expect(descargas()).toBe(1);
    vi.advanceTimersByTime(2);
    expect((await realFetch(url)).status).toBe(200);
    expect(descargas()).toBe(2);
  });
});
