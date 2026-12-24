import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { epaFixtures, fakeEpaMcp, fakeMcp, fixtures, type EpaFixtures } from '../tests/fake.js';
import { PARO_CONTRATO_PATH, PARO_PATH, PARO_PATHS, type Comparar } from './comparar.js';
import { heatGrid } from './heatmap-view.js';
import { createDataCache, refresh, STATE_HEADER, type DataCache } from './ipc-route.js';
import { downloadParo } from './paro-data.js';
import type { Fetcher } from './mcp.js';
import { createApp, createPageCache } from './server.js';

const today = (): string => new Date().toISOString().slice(0, 10);

afterEach(() => {
  vi.restoreAllMocks();
});

/** Las respuestas EPA con una tasa cambiada (Andalucía, el trimestre más reciente). */
function withRate(valor: number): () => EpaFixtures {
  return () => {
    const fx = epaFixtures();
    const first = fx[4].results[0]?.results.find((s) => s.Nombre.includes('Andalucía'))?.Data[0];
    if (first !== undefined) first.Valor = valor;
    return fx;
  };
}

/** Doble EPA cuyo comportamiento se cambia entre descargas: respuestas (`rates`) o un fallo HTTP del INE. */
function switchable(): { fetcher: Fetcher; set: (f: Fetcher) => void } {
  let current: Fetcher = fakeEpaMcp().fetcher;
  return {
    fetcher: (u, i) => current(u, i),
    set: (f) => {
      current = f;
    },
  };
}

async function get(fetcher: Fetcher, paro: DataCache): Promise<{ status: number; headers: Headers; text: string }> {
  const app = createApp({ url: 'u', fetcher }, createPageCache(), { ready: true }, undefined, { paro }).listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${PARO_PATH}`);
    return { status: res.status, headers: res.headers, text: await res.text() };
  } finally {
    app.close();
  }
}

describe('GET /comparar/paro-ccaa.json (capa de datos)', () => {
  it('descarga la tasa de paro del INE y responde «comparar territorios», sin caché del navegador y con su estado', async () => {
    const fake = fakeEpaMcp();
    const r = await get(fake.fetcher, createDataCache());
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(String(r.headers.get(STATE_HEADER)))).toEqual({ ultima_descarga: today(), fallo: false, cambios: [] });
    expect(Number(r.headers.get('content-length'))).toBe(Buffer.byteLength(r.text));
    const body = JSON.parse(r.text) as Comparar;
    expect(body.indicador).toBe('paro-ccaa');
    expect(body.total_territorios).toBe(19);
    expect(body.territorios.map((t) => t.nombre)).not.toContain('Total Nacional');
    expect(body.territorios[0]?.datos).toHaveLength(16);
    expect(fake.calls).toHaveLength(5);
  });
  it('sin datos anteriores responde 503 y nunca inventa datos', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await get(() => Promise.resolve(new Response('boom', { status: 500 })), createDataCache());
    expect(r.status).toBe(503);
    expect(r.text).toBe('Datos no disponibles');
    expect(spy).toHaveBeenCalledWith('ipc-data', expect.any(Error));
  });
  it('no la sirve el doble del IPC: la tabla de la EPA no está en sus respuestas', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await get(fakeMcp(fixtures).fetcher, createDataCache())).status).toBe(503);
  });
  it('solo responde a GET', async () => {
    const app = createApp({ url: 'u', fetcher: fakeEpaMcp().fetcher }).listen(0);
    try {
      expect((await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${PARO_PATH}`, { method: 'POST' })).status).toBe(404);
    } finally {
      app.close();
    }
  });
  it('no usa la caché del IPC: cada consulta tiene la suya', async () => {
    const paro = createDataCache();
    const data = createDataCache();
    const app = createApp({ url: 'u', fetcher: fakeEpaMcp().fetcher }, createPageCache(), { ready: true }, data, { paro }).listen(0);
    try {
      await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${PARO_PATH}`);
    } finally {
      app.close();
    }
    expect(paro.store.last?.records).toHaveLength(19 * 16);
    expect(data.store.last).toBeUndefined();
  });
});

describe('GET /data/comparar/paro-ccaa.json (dirección del contrato)', () => {
  it('es la misma consulta: misma respuesta y mismo estado que /comparar/, con una sola descarga en la misma caché', async () => {
    const fake = fakeEpaMcp();
    const paro = createDataCache();
    const app = createApp({ url: 'u', fetcher: fake.fetcher }, createPageCache(), { ready: true }, undefined, { paro }).listen(0);
    try {
      const origin = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
      const a = await fetch(`${origin}${PARO_CONTRATO_PATH}`);
      const b = await fetch(`${origin}${PARO_PATH}`);
      expect(PARO_PATHS).toEqual(['/comparar/paro-ccaa.json', '/data/comparar/paro-ccaa.json']);
      expect(a.status).toBe(200);
      expect(a.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(a.headers.get('cache-control')).toBe('no-store');
      expect(a.headers.get(STATE_HEADER)).toBe(b.headers.get(STATE_HEADER));
      const text = await a.text();
      expect(text).toBe(await b.text());
      expect((JSON.parse(text) as Comparar).total_territorios).toBe(19);
      expect(fake.calls).toHaveLength(5);
      expect((await fetch(`${origin}/data/comparar/otro.json`)).status).toBe(404);
    } finally {
      app.close();
    }
  });
});

describe('GET /comparar/paro-ccaa.json: caché y avisos', () => {
  it('tras caducar la caché un cambio del INE llega a la respuesta y al mínimo de la leyenda; antes, no', async () => {
    let now = 0;
    const paro = createDataCache(10_000, () => now);
    const mcp = switchable();
    const before = heatGrid(JSON.parse((await get(mcp.fetcher, paro)).text));
    expect(before.min).toBeGreaterThan(5);
    mcp.set(fakeEpaMcp(withRate(1.07)).fetcher);
    now = 9_999;
    expect(heatGrid(JSON.parse((await get(mcp.fetcher, paro)).text)).min).toBe(before.min);
    now = 10_000;
    const after = await get(mcp.fetcher, paro);
    expect(heatGrid(JSON.parse(after.text)).min).toBeCloseTo(1.07, 6);
    expect(JSON.parse(String(after.headers.get(STATE_HEADER)))).toMatchObject({ fallo: false, cambios: [{ tipo: 'revisado', periodo: '2026T3', ahora: 1.07 }] });
  });
  it('si el INE falla sirve los datos anteriores con el aviso de fallo y vuelve a intentarlo en la siguiente visita', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const paro = createDataCache(0);
    const mcp = switchable();
    const good = (await get(mcp.fetcher, paro)).text;
    mcp.set(() => Promise.resolve(new Response('boom', { status: 500 })));
    const failed = await get(mcp.fetcher, paro);
    expect(failed.status).toBe(200);
    expect(failed.text).toBe(good);
    expect(JSON.parse(String(failed.headers.get(STATE_HEADER)))).toEqual({ ultima_descarga: today(), fallo: true, cambios: [] });
    expect(spy).toHaveBeenCalledWith('ipc-data', expect.any(Error));
    mcp.set(fakeEpaMcp().fetcher);
    expect(JSON.parse(String((await get(mcp.fetcher, paro)).headers.get(STATE_HEADER)))).toMatchObject({ fallo: false });
  });
});

describe('refresh con otra descarga', () => {
  it('usa la descarga pedida y la guarda en el estado', async () => {
    const store = {};
    const { value, cacheable } = await refresh({ url: 'u', fetcher: fakeEpaMcp().fetcher }, store, new Date('2026-12-20T00:00:00Z'), 1000, downloadParo);
    expect(cacheable).toBe(true);
    expect(value.fecha).toBe('2026-12-20');
    expect(value.records[0]?.territorio).toBe('Andalucía');
  });
});
