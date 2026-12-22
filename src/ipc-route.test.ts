import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp, fixtures, type Fixtures } from '../tests/fake.js';
import { createDataCache, DATA_PATH, refresh, STATE_HEADER } from './ipc-route.js';
import { downloadIpc } from './ipc-data.js';
import { createApp } from './server.js';
import { SERIE_DOC_PATH, SERIE_PATH } from './serie.js';
import type { Obs } from './points.js';

afterEach(() => {
  vi.restoreAllMocks();
});

function data(): Fixtures {
  const fx = fixtures();
  const entry = fx[4].results[0] as unknown as { results: Array<{ Data: Obs[] }> };
  entry.results = [{ Data: [{ Anyo: 2026, Valor: 3.1, Periodo: { Codigo: '10' } }] }];
  return fx;
}

async function get(fetcher: ReturnType<typeof fakeMcp>['fetcher'], method = 'GET', path = DATA_PATH) {
  const app = createApp({ url: 'u', fetcher }).listen(0);
  const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  try {
    const res = await fetch(base + path, { method });
    return { res, text: await res.text() };
  } finally {
    app.close();
  }
}

describe('GET /data/ipc-variacion-anual.json', () => {
  it('serves the own-format records downloaded from the INE', async () => {
    const { res, text } = await get(fakeMcp(data).fetcher);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    const records = JSON.parse(text) as Array<Record<string, unknown>>;
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ periodo: '2026-10', valor: 3.1, unidad: '%', territorio: 'España' });
    expect(records[0]?.fecha_descarga).toBe(new Date().toISOString().slice(0, 10));
    expect(res.headers.get('link')).toBe('</data/README.md>; rel="describedby"');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
  it('downloads once and serves the cached file afterwards', async () => {
    const fake = fakeMcp(data);
    const app = createApp({ url: 'u', fetcher: fake.fetcher }).listen(0);
    const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}${DATA_PATH}`;
    try {
      const first = await (await fetch(url)).text();
      expect(await (await fetch(url)).text()).toBe(first);
      expect(fake.methods.filter((m) => m === 'initialize')).toHaveLength(1);
    } finally {
      app.close();
    }
  });
  it('answers 503 when the INE fails, never inventing data', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { res, text } = await get(() => Promise.resolve(new Response('x', { status: 500 })));
    expect(res.status).toBe(503);
    expect(res.headers.get('content-type')).toBe('text/plain');
    expect(text).toBe('Datos no disponibles');
    expect(spy).toHaveBeenCalledWith('ipc-data', expect.any(Error));
  });
  it('is not served for other methods', async () => {
    expect((await get(fakeMcp(data).fetcher, 'POST')).res.status).toBe(404);
  });
});

const README = readFileSync(new URL('../public/data/README.md', import.meta.url), 'utf8');
const FIELDS = ['indicador', 'territorio', 'periodo', 'valor', 'unidad', 'fuente', 'fecha_descarga'];

describe('GET /data/README.md', () => {
  it('publishes the format documentation next to the data file', async () => {
    const { res, text } = await get(fakeMcp(data).fetcher, 'GET', '/data/README.md');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(text).toBe(README);
    for (const field of FIELDS) expect(text).toContain(`| \`${field}\` |`);
  });
  it('does not publish other files of the data folder', async () => {
    expect((await get(fakeMcp(data).fetcher, 'GET', '/data/otro.md')).res.status).toBe(404);
    expect((await get(fakeMcp(data).fetcher, 'POST', '/data/README.md')).res.status).toBe(404);
  });
  it('documents exactly the fields of every downloaded record', async () => {
    const documented = Array.from(README.matchAll(/^\| `([a-z_]+)` \|/gm), (m) => m[1]);
    expect(documented).toEqual(FIELDS);
    const records = await downloadIpc({ url: 'u', fetcher: fakeMcp(data).fetcher });
    for (const record of records) expect(new Set(Object.keys(record))).toEqual(new Set(documented));
  });
});

const T1 = new Date('2026-11-15T10:00:00Z');
const T2 = new Date('2026-11-16T10:00:00Z');
const withValues = (rows: Array<[string, number | string | undefined]>) => (): Fixtures => {
  const fx = fixtures();
  const entry = fx[4].results[0] as unknown as { results: Array<{ Data: Obs[] }> };
  entry.results = [{ Data: rows.map(([c, v]) => ({ Anyo: 2026, Valor: v as number, Periodo: { Codigo: c } })) }];
  return fx;
};
const opts = (f: () => Fixtures) => ({ url: 'u', fetcher: fakeMcp(f).fetcher });

describe('refresh y estado del fichero de datos', () => {
  it('keeps the published data and the last good date when the update fails in any way', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const cache = createDataCache();
    const good = await refresh(opts(withValues([['08', 2.1], ['09', 2.5]])), cache.store, T1);
    expect(good).toMatchObject({ cacheable: true, value: { fecha: '2026-11-15', fallo: false, cambios: [] } });
    const http500 = { url: 'u', fetcher: () => Promise.resolve(new Response('x', { status: 500 })) };
    const hang = { url: 'u', fetcher: () => new Promise<Response>(() => undefined) };
    const bad = [http500, hang, opts(withValues([['08', 2.9], ['09', 2.5], ['10', 'n/d']])), opts(withValues([['08', 2.9], ['10', undefined]]))];
    for (const o of bad) {
      const r = await refresh(o, cache.store, T2, 20);
      expect(r.cacheable).toBe(false);
      expect(r.value.fallo).toBe(true);
      expect(r.value.fecha).toBe('2026-11-15');
      expect(r.value.records).toBe(good.value.records);
      expect(cache.store.last).toBe(r.value);
    }
    expect(cache.store.last?.fallo).toBe(true);
    expect(cache.store.last?.fecha).toBe('2026-11-15');
  });
  it('rethrows when there is nothing published yet', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(refresh({ url: 'u', fetcher: () => Promise.resolve(new Response('x', { status: 500 })) }, {}, T1)).rejects.toThrow();
  });
});

describe('refresh: cambios y cabecera de estado', () => {
  it('turns a good update into new/revised changes and the next one clears them', async () => {
    const cache = createDataCache();
    await refresh(opts(withValues([['08', 2.1], ['09', 2.5]])), cache.store, T1);
    const r = await refresh(opts(withValues([['08', 2.3], ['09', 2.5], ['10', 3]])), cache.store, T2);
    expect(r.value.cambios).toEqual([{ tipo: 'revisado', periodo: '2026-08', antes: 2.1, ahora: 2.3 }, { tipo: 'nuevo', periodo: '2026-10' }]);
    expect((await refresh(opts(withValues([['08', 2.3], ['09', 2.5], ['10', 3]])), cache.store, T2)).value.cambios).toEqual([]);
  });
  it('sends the state with the file in the x-ipc-estado header, ASCII only', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = fakeMcp(data);
    const app = createApp({ url: 'u', fetcher: mcp.fetcher }, undefined, undefined, createDataCache(0)).listen(0);
    const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    try {
      const res = await fetch(base + DATA_PATH);
      expect(JSON.parse(res.headers.get(STATE_HEADER) ?? '')).toEqual({ ultima_descarga: new Date().toISOString().slice(0, 10), fallo: false, cambios: [] });
      expect(STATE_HEADER).toBe('x-ipc-estado');
    } finally {
      app.close();
    }
  });
});

describe('GET de «serie» y su documento', () => {
  it('sirve la respuesta de serie con los datos del fichero propio y respeta el rango', async () => {
    const { res, text } = await get(fakeMcp(data).fetcher, 'GET', SERIE_PATH);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-length')).toBe(String(Buffer.byteLength(text)));
    expect(JSON.parse(text)).toMatchObject({ territorio: 'España', desde: '2026-10', hasta: '2026-10', datos: [{ periodo: '2026-10', valor: 3.1 }] });
    const ranged = await get(fakeMcp(data).fetcher, 'GET', `${SERIE_PATH}?desde=2026-11`);
    expect((JSON.parse(ranged.text) as { datos: unknown[] }).datos).toEqual([]);
  });
  it('la respuesta de serie lleva el estado de la descarga, y el documento no', async () => {
    const { res } = await get(fakeMcp(data).fetcher, 'GET', SERIE_PATH);
    const state = JSON.parse(res.headers.get(STATE_HEADER) ?? 'null') as { ultima_descarga: string; fallo: boolean; cambios: unknown[] };
    expect(Object.keys(state).sort((a, b) => a.localeCompare(b))).toEqual(['cambios', 'fallo', 'ultima_descarga']);
    expect(state.ultima_descarga).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(state.fallo).toBe(false);
    expect(state.cambios).toEqual([]);
    const doc = await get(fakeMcp(data).fetcher, 'GET', SERIE_DOC_PATH);
    expect(doc.res.headers.get(STATE_HEADER)).toBeNull();
  });
  it('sirve el documento como HTML, también sin extensión', async () => {
    for (const path of [SERIE_DOC_PATH, '/serie']) {
      const { res, text } = await get(fakeMcp(data).fetcher, 'GET', path);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(text).toContain('<h1>Consulta «serie»</h1>');
    }
  });
  it('responde 503 si el INE falla, sin inventar datos', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { res, text } = await get(() => Promise.resolve(new Response('x', { status: 500 })), 'GET', SERIE_PATH);
    expect(res.status).toBe(503);
    expect(text).toBe('Datos no disponibles');
    expect(spy).toHaveBeenCalledWith('ipc-data', expect.any(Error));
  });
  it('no se sirve con otros métodos', async () => {
    expect((await get(fakeMcp(data).fetcher, 'POST', SERIE_PATH)).res.status).toBe(404);
  });
});
