import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { fakeRes } from '../tests/fake-res.js';
import { epaFixtures } from '../tests/fake-epa.js';
import type { Fetcher } from './mcp.js';
import { MUESTRA_OCUPADOS, ocupadosDe, ocupadosGrabado } from './ocupados-grabada.js';
import { createOcupadosCache, refreshOcupados, serveOcupados } from './ocupados-route.js';
import type { Ocupados } from './ocupados.js';
import { ESPERA_MS } from './respaldo.js';
import { warmOcupados } from './server.js';

// FACT-103: los ocupados por sector de España tienen dato de partida (la muestra grabada que publica la web estática):
// si el INE falla o tarda, el gráfico 2 de «Relaciones» se dibuja con ella, marcada como no actualizada.
const NOW = new Date('2026-12-30T10:00:00Z');
const MUESTRA = JSON.parse(readFileSync(new URL('../public/data/ocupados-sector/espana.json', import.meta.url), 'utf8')) as Ocupados;
const caido = { url: 'u', fetcher: () => Promise.reject(new Error('caído')) };
const nunca = { url: 'u', fetcher: () => new Promise<Response>(() => undefined) };
const fila = { periodo: '2024-T1', agricultura: 1, industria: 2, construccion: 3, servicios: 4 };

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('muestra grabada de los ocupados', () => {
  it('es el fichero publicado, con sus trimestres', async () => {
    expect(JSON.parse(MUESTRA_OCUPADOS)).toEqual(MUESTRA);
    expect(MUESTRA.datos.length).toBeGreaterThan(0);
    await expect(ocupadosGrabado()).resolves.toEqual(MUESTRA);
  });
  it('acepta filas completas', () => {
    expect(ocupadosDe(JSON.stringify({ datos: [fila] })).datos).toEqual([fila]);
  });
  it.each([
    ['sin trimestres', { datos: [] }],
    ['sin datos', {}],
    ['datos que no son una lista', { datos: { a: fila } }],
    ['un trimestre sin sector', { datos: [fila, { periodo: '2024-T2', agricultura: 1, industria: 2, construccion: 3 }] }],
    ['un trimestre sin periodo', { datos: [{ ...fila, periodo: 2024 }] }],
  ])('rechaza la muestra %s (nunca inventa datos)', async (_, o) => {
    await expect(ocupadosGrabado(JSON.stringify(o))).rejects.toThrow('no trae trimestres completos');
  });
});

describe('ocupados con dato de partida', () => {
  it('si el INE falla y no hay datos anteriores, da la muestra marcada y no la cachea', async () => {
    const cache = createOcupadosCache(undefined, undefined, ocupadosGrabado);
    const r = await refreshOcupados(caido, cache.store, NOW);
    expect(r).toEqual({ value: { data: MUESTRA, fallo: true }, cacheable: false });
    expect(cache.store.last).toEqual({ data: MUESTRA, fallo: true });
    expect(console.error).toHaveBeenCalledWith('ocupados-data', expect.any(Error));
  });
  it('sirve 200 con la muestra y el fallo en su cabecera', async () => {
    const { res, out } = fakeRes();
    await serveOcupados(caido, createOcupadosCache(undefined, undefined, ocupadosGrabado), res);
    expect(out.status).toBe(200);
    expect(JSON.parse(String(out.body))).toEqual(MUESTRA);
    expect(JSON.parse(String(out.headers?.['x-ipc-estado']))).toEqual({ ultima_descarga: MUESTRA.fecha_descarga, fallo: true, cambios: [] });
  });
  it('si la descarga no acaba, responde con la muestra al pasar la espera', async () => {
    vi.useFakeTimers();
    const { res, out } = fakeRes();
    const servida = serveOcupados(nunca, createOcupadosCache(undefined, undefined, ocupadosGrabado), res, 60_000);
    await vi.advanceTimersByTimeAsync(ESPERA_MS - 1);
    expect(out.status).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await servida;
    expect(out.status).toBe(200);
    expect(JSON.parse(String(out.body))).toEqual(MUESTRA);
  });
  it('la espera se puede ajustar en la caché', async () => {
    vi.useFakeTimers();
    const { res, out } = fakeRes();
    const cache = createOcupadosCache(undefined, undefined, ocupadosGrabado);
    cache.store.esperaMs = 10;
    const servida = serveOcupados(nunca, cache, res, 60_000);
    await vi.advanceTimersByTimeAsync(10);
    await servida;
    expect(out.status).toBe(200);
  });
});

describe('ocupados con dato de partida: errores y datos del INE', () => {
  it('sin dato de partida sigue siendo 503', async () => {
    const { res, out } = fakeRes();
    await serveOcupados(caido, createOcupadosCache(), res);
    expect(out.status).toBe(503);
  });
  it('si el dato de partida rechaza, 503', async () => {
    const { res, out } = fakeRes();
    await serveOcupados(caido, createOcupadosCache(undefined, undefined, () => Promise.reject(new Error('sin muestra'))), res);
    expect(out.status).toBe(503);
  });
  it('con datos buenos del INE los sirve, sin la muestra', async () => {
    const { res, out } = fakeRes();
    await serveOcupados({ url: 'u', fetcher: fakeMcp(() => epaFixtures()).fetcher }, createOcupadosCache(undefined, undefined, ocupadosGrabado), res);
    expect(out.status).toBe(200);
    expect((JSON.parse(String(out.headers?.['x-ipc-estado'])) as { fallo: boolean }).fallo).toBe(false);
    expect(JSON.parse(String(out.body))).not.toEqual(MUESTRA);
  });
});

describe('calentamiento con dato de partida', () => {
  it('no se conforma con la muestra: sigue hasta tener datos del INE', async () => {
    const fake = fakeMcp(() => epaFixtures());
    let caidas = 2;
    const fetcher: Fetcher = (url, init) => (caidas-- > 0 ? Promise.reject(new Error('caído')) : fake.fetcher(url, init));
    const cache = createOcupadosCache(undefined, undefined, ocupadosGrabado);
    await warmOcupados({ url: 'u', fetcher }, cache, () => false, 0, 1000);
    expect(cache.store.last?.fallo).toBe(false);
    expect(cache.store.last?.data).not.toEqual(MUESTRA);
  });
  it('se rinde cuando se le dice, con la muestra guardada', async () => {
    let vueltas = 0;
    const cache = createOcupadosCache(undefined, undefined, ocupadosGrabado);
    await warmOcupados(caido, cache, () => vueltas++ >= 2, 0);
    expect(vueltas).toBe(3);
    expect(cache.store.last).toEqual({ data: MUESTRA, fallo: true });
  });
});
