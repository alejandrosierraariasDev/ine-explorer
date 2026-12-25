import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { fakeRes } from '../tests/fake-res.js';
import { poblacionFixtures } from '../tests/fake-poblacion.js';
import { createPiramideCache, estadoHeader, refreshPiramide, servePiramide } from './piramide-route.js';

const NOW = new Date('2026-12-25T10:00:00Z');
const bueno = (): { url: string; fetcher: ReturnType<typeof fakeMcp>['fetcher'] } => ({ url: 'u', fetcher: fakeMcp(poblacionFixtures).fetcher });
const caido = { url: 'u', fetcher: () => Promise.reject(new Error('caído')) };

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('createPiramideCache', () => {
  it('empieza sin datos publicados', () => {
    expect(createPiramideCache().store).toEqual({});
  });
});

describe('refreshPiramide', () => {
  it('si sale bien guarda los datos y los da por cacheables', async () => {
    const cache = createPiramideCache();
    const r = await refreshPiramide(bueno(), cache.store, NOW);
    expect(r.cacheable).toBe(true);
    expect(r.value.fallo).toBe(false);
    expect(r.value.data.fecha_descarga).toBe('2026-12-25');
    expect(cache.store.last).toBe(r.value);
  });
  it('si falla sin datos anteriores propaga el error', async () => {
    const cache = createPiramideCache();
    await expect(refreshPiramide(caido, cache.store, NOW)).rejects.toThrow('caído');
    expect(cache.store.last).toBeUndefined();
    expect(console.error).not.toHaveBeenCalled();
  });
  it('si falla con datos anteriores los conserva, marca el fallo y no los cachea', async () => {
    const cache = createPiramideCache();
    const first = await refreshPiramide(bueno(), cache.store, NOW);
    const r = await refreshPiramide(caido, cache.store, new Date('2026-12-26T10:00:00Z'));
    expect(r.cacheable).toBe(false);
    expect(r.value).toEqual({ data: first.value.data, fallo: true });
    expect(cache.store.last).toBe(r.value);
    expect(console.error).toHaveBeenCalledWith('piramide-data', expect.any(Error));
  });
  it('si falla sin datos anteriores y hay dato de partida, lo sirve marcado y sin cachear', async () => {
    const semilla = (await refreshPiramide(bueno(), createPiramideCache().store, NOW)).value.data;
    const cache = createPiramideCache(1000, undefined, () => Promise.resolve(semilla));
    const r = await refreshPiramide(caido, cache.store, NOW);
    expect(r).toEqual({ value: { data: semilla, fallo: true }, cacheable: false });
    expect(cache.store.last).toBe(r.value);
    expect(console.error).toHaveBeenCalledWith('piramide-data', expect.any(Error));
    const otra = await refreshPiramide(caido, cache.store, NOW);
    expect(otra.value).toEqual({ data: semilla, fallo: true });
  });
  it('si el dato de partida también falla, propaga ese error', async () => {
    const cache = createPiramideCache(1000, undefined, () => Promise.reject(new Error('sin semilla')));
    await expect(refreshPiramide(caido, cache.store, NOW)).rejects.toThrow('sin semilla');
    expect(cache.store.last).toBeUndefined();
  });
  it('si pasa el plazo cuenta como fallo', async () => {
    const lento = { url: 'u', fetcher: () => new Promise<Response>(() => undefined) };
    await expect(refreshPiramide(lento, createPiramideCache().store, NOW, 5)).rejects.toThrow('no responde a tiempo');
  });
});

describe('estadoHeader', () => {
  it('dice el día de la última descarga y si falló, sin cambios', async () => {
    const { value } = await refreshPiramide(bueno(), createPiramideCache().store, NOW);
    expect(JSON.parse(estadoHeader(value))).toEqual({ ultima_descarga: '2026-12-25', fallo: false, cambios: [] });
    expect((JSON.parse(estadoHeader({ ...value, fallo: true })) as { fallo: boolean }).fallo).toBe(true);
  });
});

describe('servePiramide', () => {
  it('sirve los datos con su estado, su tamaño y sin caché del navegador', async () => {
    const { res, out } = fakeRes();
    await servePiramide(bueno(), createPiramideCache(), res);
    expect(out.status).toBe(200);
    expect(out.headers?.['content-type']).toBe('application/json; charset=utf-8');
    expect(out.headers?.['cache-control']).toBe('no-store');
    expect(String(out.headers?.['x-ipc-estado'])).toContain('"fallo":false');
    expect(out.headers?.['content-length']).toBe(Buffer.byteLength(String(out.body)));
    expect((JSON.parse(String(out.body)) as { grupos: unknown[] }).grupos).toHaveLength(18);
    expect(String(out.body)).toContain('\n  "territorio"');
  });
  it('responde 503 si el INE falla y no hay datos anteriores', async () => {
    const { res, out } = fakeRes();
    await servePiramide(caido, createPiramideCache(), res);
    expect(out.status).toBe(503);
    expect(out.headers).toEqual({ 'content-type': 'text/plain' });
    expect(out.body).toBe('Datos no disponibles');
    expect(console.error).toHaveBeenCalledWith('piramide-data', expect.any(Error));
  });
  it('si el INE falla después de una descarga buena sirve los datos buenos con el fallo marcado', async () => {
    const cache = createPiramideCache(0);
    await servePiramide(bueno(), cache, fakeRes().res);
    const { res, out } = fakeRes();
    await servePiramide(caido, cache, res);
    expect(out.status).toBe(200);
    expect(String(out.headers?.['x-ipc-estado'])).toContain('"fallo":true');
  });
  it('respeta el plazo que recibe', async () => {
    const lento = { url: 'u', fetcher: () => new Promise<Response>(() => undefined) };
    const { res, out } = fakeRes();
    await servePiramide(lento, createPiramideCache(), res, 5);
    expect(out.status).toBe(503);
  });
});
