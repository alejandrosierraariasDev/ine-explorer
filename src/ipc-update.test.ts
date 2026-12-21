import { Readable } from 'node:stream';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ipcMcp } from '../tests/ipc-mcp.js';
import { fakeMcp } from '../tests/fake.js';
import { BODY_LIMIT, createDataCache, DATA_PATH, nowOf, readBody, STATE_HEADER, UPDATE_PATH, type DataCache } from './ipc-route.js';
import { createApp, start, type DataConfig } from './server.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const CLOCK = new Date('2026-12-01T08:00:00Z');
const clock = (): Date => CLOCK;
const today = (): string => new Date().toISOString().slice(0, 10);

describe('nowOf', () => {
  it('uses the clock for an empty body, a body without fecha or when the flag is off', () => {
    expect(nowOf('', true, clock)).toBe(CLOCK);
    expect(nowOf('  \n', true, clock)).toBe(CLOCK);
    expect(nowOf('{}', true, clock)).toBe(CLOCK);
    expect(nowOf('null', true, clock)).toBe(CLOCK);
    expect(nowOf('{"fecha":"2026-11-15"}', false, clock)).toBe(CLOCK);
    expect(nowOf('{"fecha":"mal"}', false, clock)).toBe(CLOCK);
  });
  it('uses fecha at noon UTC when the flag is on', () => {
    expect(nowOf('{"fecha":"2026-11-15"}', true, clock)?.toISOString()).toBe('2026-11-15T12:00:00.000Z');
  });
  it('rejects invalid JSON and any fecha that is not a real AAAA-MM-DD day', () => {
    expect(nowOf('{', false, clock)).toBeUndefined();
    for (const fecha of ['15/11/2026', '2026-13-45', '2026-02-30', '+002026-11-15', ['2026-11-15'], 20261115, null]) {
      expect(nowOf(JSON.stringify({ fecha }), true, clock)).toBeUndefined();
    }
  });
  it('defaults to the real clock', () => {
    expect(nowOf('', false)?.toISOString().slice(0, 10)).toBe(today());
  });
});

describe('readBody', () => {
  const stream = (...chunks: string[]): http.IncomingMessage => Readable.from(chunks.map((c) => Buffer.from(c))) as unknown as http.IncomingMessage;
  it('joins the chunks up to the limit and gives undefined past it', async () => {
    expect(await readBody(stream('{"a":', '1}'))).toBe('{"a":1}');
    expect(await readBody(stream())).toBe('');
    expect(await readBody(stream('x'.repeat(BODY_LIMIT)))).toHaveLength(BODY_LIMIT);
    expect(await readBody(stream('x'.repeat(BODY_LIMIT - 1), 'yz'))).toBeUndefined();
    expect(await readBody(stream('abcd', 'e'), 4)).toBeUndefined();
    expect(await readBody(stream('abcd'), 4)).toBe('abcd');
  });
  it('rejects when the request fails', async () => {
    const req = new Readable({ read: () => undefined });
    const out = readBody(req as unknown as http.IncomingMessage);
    req.destroy(new Error('roto'));
    await expect(out).rejects.toThrow('roto');
  });
});

function serve(mcp = ipcMcp(), config?: DataConfig, data: DataCache = createDataCache(0)) {
  const app = createApp({ url: 'u', fetcher: mcp.fetcher }, undefined, undefined, data, config).listen(0);
  const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  const post = async (body: string) => {
    const res = await fetch(base + UPDATE_PATH, { method: 'POST', body });
    return { res, json: (await res.json()) as Record<string, unknown> };
  };
  const get = async () => {
    const res = await fetch(base + DATA_PATH);
    return { res, state: JSON.parse(res.headers.get(STATE_HEADER) ?? 'null') as Record<string, unknown>, rows: (await res.json()) as unknown[] };
  };
  return { app, mcp, post, get, data };
}

describe('POST /api/ipc/actualizar', () => {
  it('downloads, answers with the state as JSON and pins the published file', async () => {
    const s = serve(undefined, { allowFakeDate: true });
    try {
      const { res, json } = await s.post('{"fecha":"2026-11-15"}');
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(json).toEqual({ ok: true, ultima_descarga: '2026-11-15', fallo: false, cambios: [] });
      expect(s.data.store.manual).toBe(true);
      s.mcp.set('revisado');
      const after = await s.get();
      expect(after.state).toEqual({ ultima_descarga: '2026-11-15', fallo: false, cambios: [] });
      expect(after.rows).toHaveLength(24);
    } finally {
      s.app.close();
    }
  });
  it('reports a failed download with ok:false and keeps the last good date', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = serve(undefined, { allowFakeDate: true, deadlineMs: 50 });
    try {
      await s.post('{"fecha":"2026-11-15"}');
      s.mcp.set('timeout');
      expect((await s.post('{"fecha":"2026-11-16"}')).json).toEqual({ ok: false, ultima_descarga: '2026-11-15', fallo: true, cambios: [] });
      expect(spy).toHaveBeenCalledWith('ipc-data', expect.any(Error));
    } finally {
      s.app.close();
    }
  });
});

describe('POST /api/ipc/actualizar: errores', () => {
  it('answers 503 when there is nothing published, 400 for a bad request and 413 for a large body', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = ipcMcp();
    mcp.set('http500');
    const s = serve(mcp, { allowFakeDate: true });
    try {
      const failed = await s.post('');
      expect(failed.res.status).toBe(503);
      expect(failed.json).toEqual({ ok: false });
      expect(spy).toHaveBeenCalledWith('ipc-data', expect.any(Error));
      expect(s.data.store.manual).toBeUndefined();
      expect(await s.post('{"fecha":"15/11/2026"}')).toMatchObject({ res: { status: 400 }, json: { ok: false, error: 'Petición incorrecta' } });
      expect(await s.post('x'.repeat(BODY_LIMIT + 1))).toMatchObject({ res: { status: 413 }, json: { ok: false, error: 'Cuerpo demasiado grande' } });
    } finally {
      s.app.close();
    }
  });
  it('ignores fecha unless the app allows simulated dates', async () => {
    const s = serve();
    try {
      expect((await s.post('{"fecha":"2026-11-15"}')).json.ultima_descarga).toBe(today());
    } finally {
      s.app.close();
    }
  });
});

describe('lazy download of the data file', () => {
  it('downloads again on every visit with ttl 0 until an update is requested', async () => {
    const fake = fakeMcp();
    const app = createApp({ url: 'u', fetcher: fake.fetcher }, undefined, undefined, createDataCache(0)).listen(0);
    const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    const inits = (): number => fake.methods.filter((m) => m === 'initialize').length;
    try {
      await (await fetch(base + DATA_PATH)).text();
      await (await fetch(base + DATA_PATH)).text();
      expect(inits()).toBe(2);
      await (await fetch(base + UPDATE_PATH, { method: 'POST' })).text();
      await (await fetch(base + DATA_PATH)).text();
      expect(inits()).toBe(3);
    } finally {
      app.close();
    }
  });
  it('gives up on the INE after the configured deadline', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = serve(undefined, { deadlineMs: 50 });
    try {
      await s.get();
      s.mcp.set('timeout');
      expect((await s.get()).state).toMatchObject({ fallo: true });
    } finally {
      s.app.close();
    }
  });
});

describe('start(env)', () => {
  it('reads IPC_PERMITIR_FECHA_SIMULADA and INE_TIMEOUT_SECONDS', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const realFetch = globalThis.fetch;
    const mcp = ipcMcp();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? mcp.fetcher(url, init) : realFetch(url, init)));
    const servers: http.Server[] = [];
    const boot = async (env: NodeJS.ProcessEnv): Promise<string> => {
      const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0', ...env }, 5);
      servers.push(s);
      await new Promise<void>((resolve) => s.once('listening', resolve));
      const root = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
      await vi.waitFor(async () => expect((await realFetch(`${root}/health`)).status).toBe(200));
      return root;
    };
    const post = async (root: string, fecha: string) => (await (await realFetch(root + UPDATE_PATH, { method: 'POST', body: JSON.stringify({ fecha }) })).json()) as Record<string, unknown>;
    try {
      const fake = await boot({ IPC_PERMITIR_FECHA_SIMULADA: '1', INE_TIMEOUT_SECONDS: '0.05' });
      expect(await post(fake, '2026-11-15')).toMatchObject({ ok: true, ultima_descarga: '2026-11-15' });
      mcp.set('timeout');
      expect(await post(fake, '2026-11-16')).toMatchObject({ ok: false, ultima_descarga: '2026-11-15' });
      mcp.set('ok');
      const real = await boot({ IPC_PERMITIR_FECHA_SIMULADA: 'true' });
      expect(await post(real, '2026-11-15')).toMatchObject({ ok: true, ultima_descarga: today() });
    } finally {
      servers.forEach((s) => s.close());
    }
  });
});

describe('descarga lenta pasado el plazo', () => {
  it('answers when the deadline expires and the late download never overwrites the published data', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = ipcMcp();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let slow = false;
    const fetcher: typeof mcp.fetcher = async (url, init) => {
      if (slow) await gate;
      return mcp.fetcher(url, init);
    };
    const data = createDataCache(0);
    const app = createApp({ url: 'u', fetcher }, undefined, undefined, data, { allowFakeDate: true, deadlineMs: 50 }).listen(0);
    const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    const post = async (fecha: string) => (await (await fetch(base + UPDATE_PATH, { method: 'POST', body: JSON.stringify({ fecha }) })).json()) as Record<string, unknown>;
    try {
      await post('2026-11-15');
      const before = data.store.last?.records;
      mcp.set('revisado');
      slow = true;
      expect(await post('2026-11-16')).toEqual({ ok: false, ultima_descarga: '2026-11-15', fallo: true, cambios: [] });
      release();
      await new Promise((r) => setTimeout(r, 100));
      expect(data.store.last?.records).toBe(before);
      expect(data.store.last?.fecha).toBe('2026-11-15');
      expect(data.store.last?.fallo).toBe(true);
    } finally {
      app.close();
    }
  });
});
