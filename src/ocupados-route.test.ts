import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { epaFixtures } from '../tests/fake-epa.js';
import { createOcupadosCache, estadoHeader, refreshOcupados, serveOcupados } from './ocupados-route.js';

const NOW = new Date('2026-12-18T10:00:00Z');
const bueno = (): { url: string; fetcher: ReturnType<typeof fakeMcp>['fetcher'] } => ({ url: 'u', fetcher: fakeMcp(() => epaFixtures()).fetcher });
const caido = { url: 'u', fetcher: () => Promise.reject(new Error('caído')) };

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('refreshOcupados', () => {
  it('si sale bien guarda los datos y los da por cacheables', async () => {
    const cache = createOcupadosCache();
    const r = await refreshOcupados(bueno(), cache.store, NOW);
    expect(r.cacheable).toBe(true);
    expect(r.value.fallo).toBe(false);
    expect(r.value.data.fecha_descarga).toBe('2026-12-18');
    expect(cache.store.last).toBe(r.value);
  });
  it('si falla sin datos anteriores propaga el error', async () => {
    const cache = createOcupadosCache();
    await expect(refreshOcupados(caido, cache.store, NOW)).rejects.toThrow('caído');
    expect(cache.store.last).toBeUndefined();
  });
  it('si falla con datos anteriores los conserva, marca el fallo y no los cachea', async () => {
    const cache = createOcupadosCache();
    const first = await refreshOcupados(bueno(), cache.store, NOW);
    const r = await refreshOcupados(caido, cache.store, new Date('2026-12-19T10:00:00Z'));
    expect(r.cacheable).toBe(false);
    expect(r.value).toEqual({ data: first.value.data, fallo: true });
    expect(console.error).toHaveBeenCalledWith('ocupados-data', expect.any(Error));
  });
  it('si pasa el plazo cuenta como fallo', async () => {
    const lento = { url: 'u', fetcher: () => new Promise<Response>(() => undefined) };
    await expect(refreshOcupados(lento, createOcupadosCache().store, NOW, 5)).rejects.toThrow('no responde a tiempo');
  });
});

describe('estadoHeader', () => {
  it('dice el día de la última descarga y si falló, sin cambios', async () => {
    const { value } = await refreshOcupados(bueno(), createOcupadosCache().store, NOW);
    expect(JSON.parse(estadoHeader(value))).toEqual({ ultima_descarga: '2026-12-18', fallo: false, cambios: [] });
    expect((JSON.parse(estadoHeader({ ...value, fallo: true })) as { fallo: boolean }).fallo).toBe(true);
  });
});

function fakeRes(): { res: Parameters<typeof serveOcupados>[2]; out: { status?: number; headers?: Record<string, string | number>; body?: string } } {
  const out: { status?: number; headers?: Record<string, string | number>; body?: string } = {};
  const res = {
    writeHead(status: number, headers: Record<string, string | number>) {
      out.status = status;
      out.headers = headers;
      return res;
    },
    end(body: string) {
      out.body = body;
    },
  };
  return { res: res as unknown as Parameters<typeof serveOcupados>[2], out };
}

describe('serveOcupados', () => {
  it('sirve los datos con su estado y sin caché del navegador', async () => {
    const { res, out } = fakeRes();
    await serveOcupados(bueno(), createOcupadosCache(), res);
    expect(out.status).toBe(200);
    expect(out.headers).toMatchObject({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    expect(String(out.headers?.['x-ipc-estado'])).toContain('"fallo":false');
    expect(out.headers?.['content-length']).toBe(Buffer.byteLength(String(out.body)));
    expect((JSON.parse(String(out.body)) as { datos: unknown[] }).datos).toHaveLength(11);
  });
  it('responde 503 si el INE falla y no hay datos anteriores', async () => {
    const { res, out } = fakeRes();
    await serveOcupados(caido, createOcupadosCache(), res);
    expect(out.status).toBe(503);
    expect(out.headers).toEqual({ 'content-type': 'text/plain' });
    expect(out.body).toBe('Datos no disponibles');
    expect(console.error).toHaveBeenCalledWith('ocupados-data', expect.any(Error));
  });
  it('si el INE falla después de una descarga buena sirve los datos buenos con el fallo marcado', async () => {
    const cache = createOcupadosCache(0);
    await serveOcupados(bueno(), cache, fakeRes().res);
    const { res, out } = fakeRes();
    await serveOcupados(caido, cache, res);
    expect(out.status).toBe(200);
    expect(String(out.headers?.['x-ipc-estado'])).toContain('"fallo":true');
    expect((JSON.parse(String(out.body)) as { datos: unknown[] }).datos).toHaveLength(11);
  });
});
