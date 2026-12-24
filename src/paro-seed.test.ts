import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeEpaMcp, fakeMcp } from '../tests/fake.js';
import { PARO_PATH, type Comparar } from './comparar.js';
import { FECHA_GRABACION_EPA, paroGrabado, paroGrabadoEstado } from './grabado.js';
import { dayOf } from './ipc-data.js';
import { createDataCache, paroState, STATE_HEADER, type DataCache, type Seed } from './ipc-route.js';
import type { Fetcher } from './mcp.js';
import { createApp, createPageCache, start, type DataConfig } from './server.js';

// Último dato bueno de partida de la tasa de paro: si el INE no da la EPA y la app no tiene otro dato, se sirve el que
// publica la web (las respuestas grabadas del MCP real), marcado como fallido; nunca un 503 en la primera visita.

const servers: Server[] = [];

afterEach(() => {
  for (const s of servers.splice(0)) s.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);
const down: Fetcher = () => Promise.resolve(new Response('boom', { status: 500 }));
const FECHA = dayOf(FECHA_GRABACION_EPA);

async function get(fetcher: Fetcher, config?: DataConfig): Promise<{ status: number; estado: unknown; body: string }> {
  const app = createApp({ url: 'u', fetcher }, createPageCache(), { ready: true }, undefined, config).listen(0);
  servers.push(app);
  const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${PARO_PATH}`);
  const header = res.headers.get(STATE_HEADER);
  return { status: res.status, estado: header === null ? null : JSON.parse(header), body: await res.text() };
}

describe('paroGrabadoEstado', () => {
  it('es la tasa de paro que publica la web, con el día de grabación, sin fallo ni cambios', async () => {
    const estado = await paroGrabadoEstado();
    expect(estado.records).toHaveLength(19 * 16);
    expect(estado.fecha).toBe('2026-12-23');
    expect(estado.fallo).toBe(false);
    expect(estado.cambios).toEqual([]);
    expect((await paroGrabado()).territorios.flatMap((t) => t.datos.map((d) => d.valor))).toEqual(estado.records.map((r) => r.valor));
  });
  it('se calcula una sola vez', () => {
    expect(paroGrabadoEstado()).toBe(paroGrabadoEstado());
  });
});

describe('paroState: estado de la capa de datos de la tasa de paro', () => {
  const seed: Seed = () => paroGrabadoEstado();
  it('con el INE bien, la descarga (no el dato de partida), que queda en la caché', async () => {
    const cache = createDataCache();
    const spy = vi.fn(seed);
    const s = await paroState({ url: 'u', fetcher: fakeEpaMcp().fetcher }, cache, 1000, spy);
    expect(s.fallo).toBe(false);
    expect(s.fecha).toBe(new Date().toISOString().slice(0, 10));
    expect(spy).not.toHaveBeenCalled();
    expect(cache.store.last).toBe(s);
  });
  it('con el INE caído y sin datos, el de partida marcado como fallido, sin guardarlo', async () => {
    const err = quiet();
    const cache: DataCache = createDataCache();
    const s = await paroState({ url: 'u', fetcher: down }, cache, 1000, seed);
    expect(s).toEqual({ ...(await paroGrabadoEstado()), fallo: true });
    expect(cache.store.last).toBeUndefined();
    expect(err).toHaveBeenCalledWith('paro-ccaa', expect.any(Error));
  });
  it('sin dato de partida, el fallo se propaga', async () => {
    await expect(paroState({ url: 'u', fetcher: down }, createDataCache(), 1000)).rejects.toThrow('MCP respondió 500');
  });
  it('si tampoco hay dato de partida, el fallo es el suyo', async () => {
    quiet();
    await expect(paroState({ url: 'u', fetcher: down }, createDataCache(), 1000, () => Promise.reject(new Error('sin grabación')))).rejects.toThrow('sin grabación');
  });
});

describe('GET /comparar/paro-ccaa.json con el INE sin la EPA', () => {
  it('la app sin caché propia sirve la tasa grabada con su aviso de fallo', async () => {
    quiet();
    const r = await get(fakeMcp().fetcher);
    expect(r.status).toBe(200);
    expect(r.estado).toEqual({ ultima_descarga: FECHA, fallo: true, cambios: [] });
    const body = JSON.parse(r.body) as Comparar;
    expect(body.total_territorios).toBe(19);
    expect(body).toEqual(await paroGrabado());
  });
  it('con su caché y su dato de partida, el suyo', async () => {
    quiet();
    const seed = await paroGrabadoEstado();
    const r = await get(down, { paro: createDataCache(), paroSeed: () => Promise.resolve({ ...seed, fecha: '2020-01-02' }) });
    expect(r.status).toBe(200);
    expect(r.estado).toEqual({ ultima_descarga: '2020-01-02', fallo: true, cambios: [] });
  });
  it('con su caché y sin dato de partida, 503', async () => {
    quiet();
    expect((await get(down, { paro: createDataCache() })).status).toBe(503);
  });
  it('la app arrancada con start() también parte de la tasa grabada', async () => {
    const realFetch = globalThis.fetch;
    const { fetcher } = fakeMcp();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? fetcher(url, init) : realFetch(url, init)));
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    quiet();
    const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0' }, 1);
    servers.push(s);
    await new Promise<void>((resolve) => s.once('listening', resolve));
    const res = await realFetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}${PARO_PATH}`);
    expect(res.status).toBe(200);
    expect(JSON.parse(String(res.headers.get(STATE_HEADER)))).toEqual({ ultima_descarga: FECHA, fallo: true, cambios: [] });
  });
});
