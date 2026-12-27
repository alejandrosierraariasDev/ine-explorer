import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { fakeRes } from '../tests/fake-res.js';
import { poblacionFixtures } from '../tests/fake-poblacion.js';
import type { Piramide } from './piramide.js';
import { createPiramideCache, PIRAMIDE_ESPERA_MS, refreshPiramide, respaldoDe, servePiramide, sinEsperar, type PiramideState } from './piramide-route.js';

const NOW = new Date('2026-12-25T10:00:00Z');
const opts = { url: 'u', fetcher: fakeMcp(poblacionFixtures).fetcher };

/** Promesa que se resuelve desde fuera. */
function diferida<T>(): { promise: Promise<T>; resolver: (v: T) => void } {
  const r: { resolver?: (v: T) => void } = {};
  const promise = new Promise<T>((resolve) => {
    r.resolver = resolve;
  });
  return { promise, resolver: (v: T) => r.resolver?.(v) };
}

async function piramide(): Promise<Piramide> {
  return (await refreshPiramide(opts, createPiramideCache().store, NOW)).value.data;
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('respaldoDe', () => {
  it('sin datos ni dato de partida no hay respaldo', () => {
    expect(respaldoDe({})).toBeUndefined();
  });
  it('con datos anteriores, esos mismos datos', async () => {
    const last: PiramideState = { data: await piramide(), fallo: false };
    const respaldo = respaldoDe({ last, seed: () => Promise.reject(new Error('no')) });
    await expect(respaldo?.()).resolves.toBe(last);
  });
  it('sin datos anteriores, el dato de partida marcado como fallo', async () => {
    const data = await piramide();
    await expect(respaldoDe({ seed: () => Promise.resolve(data) })?.()).resolves.toEqual({ data, fallo: true });
  });
});

describe('sinEsperar', () => {
  it('espera 1,5 s por defecto', () => {
    expect(PIRAMIDE_ESPERA_MS).toBe(1500);
  });
  it('sin respaldo devuelve la descarga, aunque tarde', async () => {
    vi.useFakeTimers();
    const descarga = diferida<PiramideState>();
    let hecho: PiramideState | undefined;
    void sinEsperar(descarga.promise, undefined, 10).then((s) => {
      hecho = s;
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(hecho).toBeUndefined();
    const s = { data: await piramide(), fallo: false };
    descarga.resolver(s);
    await vi.advanceTimersByTimeAsync(0);
    expect(hecho).toBe(s);
  });
});

describe('sinEsperar con respaldo', () => {
  it('si la descarga llega a tiempo la da y no llama al respaldo', async () => {
    vi.useFakeTimers();
    const s = { data: await piramide(), fallo: false };
    const respaldo = vi.fn(() => Promise.resolve({ ...s, fallo: true }));
    await expect(sinEsperar(Promise.resolve(s), respaldo, 100)).resolves.toBe(s);
    await vi.advanceTimersByTimeAsync(500);
    expect(respaldo).not.toHaveBeenCalled();
  });
  it('si la descarga tarda más del plazo da el respaldo justo al cumplirse', async () => {
    vi.useFakeTimers();
    const r = { data: await piramide(), fallo: true };
    const respaldo = vi.fn(() => Promise.resolve(r));
    let hecho: PiramideState | undefined;
    void sinEsperar(new Promise<PiramideState>(() => undefined), respaldo, 100).then((s) => {
      hecho = s;
    });
    await vi.advanceTimersByTimeAsync(99);
    expect(respaldo).not.toHaveBeenCalled();
    expect(hecho).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(respaldo).toHaveBeenCalledTimes(1);
    expect(hecho).toBe(r);
  });
  it('si el respaldo falla propaga su error', async () => {
    vi.useFakeTimers();
    const p = sinEsperar(new Promise<PiramideState>(() => undefined), () => Promise.reject(new Error('sin respaldo')), 5);
    const espera = expect(p).rejects.toThrow('sin respaldo');
    await vi.advanceTimersByTimeAsync(5);
    await espera;
  });
});

describe('servePiramide con el INE lento', () => {
  it('con dato de partida lo sirve marcado al cumplirse la espera, y la descarga sigue y llena la caché', async () => {
    vi.useFakeTimers();
    const semilla = await piramide();
    const cache = createPiramideCache(60_000, () => 0, () => Promise.resolve(semilla));
    cache.store.esperaMs = 200;
    const lenta = diferida<Piramide>();
    const { res, out } = fakeRes();
    const servida = servePiramide(opts, cache, res, 60_000, () => lenta.promise);
    await vi.advanceTimersByTimeAsync(200);
    await servida;
    expect(out.status).toBe(200);
    expect(String(out.headers?.['x-ipc-estado'])).toContain('"fallo":true');
    expect(JSON.parse(String(out.body))).toEqual(JSON.parse(JSON.stringify(semilla)));
    const nueva = { ...semilla, fecha_descarga: '2026-12-26' };
    lenta.resolver(nueva);
    await vi.advanceTimersByTimeAsync(0);
    const otra = fakeRes();
    await servePiramide(opts, cache, otra.res, 60_000, () => Promise.reject(new Error('no se usa')));
    expect(String(otra.out.headers?.['x-ipc-estado'])).toContain('"fallo":false');
    expect((JSON.parse(String(otra.out.body)) as Piramide).fecha_descarga).toBe('2026-12-26');
  });
  it('sin nada que enseñar espera a la descarga', async () => {
    vi.useFakeTimers();
    const data = await piramide();
    const { res, out } = fakeRes();
    const lenta = diferida<Piramide>();
    const cache = createPiramideCache();
    cache.store.esperaMs = 10;
    const servida = servePiramide(opts, cache, res, 60_000, () => lenta.promise);
    await vi.advanceTimersByTimeAsync(1000);
    expect(out.status).toBeUndefined();
    lenta.resolver(data);
    await vi.advanceTimersByTimeAsync(0);
    await servida;
    expect(out.status).toBe(200);
    expect(String(out.headers?.['x-ipc-estado'])).toContain('"fallo":false');
  });
  it('sin espera propia, sirve el respaldo a los 1,5 s', async () => {
    vi.useFakeTimers();
    const semilla = await piramide();
    const { res, out } = fakeRes();
    const servida = servePiramide(opts, createPiramideCache(60_000, () => 0, () => Promise.resolve(semilla)), res, 60_000, () => new Promise<Piramide>(() => undefined));
    await vi.advanceTimersByTimeAsync(1499);
    expect(out.status).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await servida;
    expect(out.status).toBe(200);
  });
});
