import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp, fixtures, type Fixtures } from '../tests/fake.js';
import { DATA_PATH } from './ipc-route.js';
import { downloadIpc } from './ipc-data.js';
import { createApp } from './server.js';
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
