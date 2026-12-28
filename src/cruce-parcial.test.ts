import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCruce } from '../tests/cruce-http.js';
import { rentaDe, rentaParoMcp, VALORES, type Valores } from '../tests/renta-paro-mcp.js';
import { CRUCE_PERIODOS_PATH, cruceAnioPath, PARO, RENTA } from './cruce.js';
import { createCruceCache, createCruceParCache, refreshCruce, servePeriodos } from './cruce-route.js';
import { createApp } from './server.js';
import { downloadRentaParoParcial } from './renta-paro-data.js';

afterEach(() => {
  vi.restoreAllMocks();
});

/** Renta solo en los `n` primeros territorios (los demás sin valor, como los da el INE): `n` puntos en común. */
const primeros = (n: number): Valores => ({ renta: (i, anyo) => (i < n ? rentaDe(i, anyo) : null), paro: VALORES.paro });
const CRUCE_RP = `/cruce?indicador_a=${RENTA}&indicador_b=${PARO}&periodo=2022`;
const nombres = (json: unknown): string[] => (json as { territorios: Array<{ nombre: string }> }).territorios.map((t) => t.nombre);
const silencio = (): void => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
};

describe('createCruceCache y createCruceParCache: la descarga de cada caché', () => {
  it('sin descarga propia, el almacén está vacío; la de los pares usa la descarga parcial', () => {
    expect(createCruceCache(0).store).toEqual({});
    expect(createCruceParCache(0).store).toEqual({ download: downloadRentaParoParcial });
  });
  it('refreshCruce usa la descarga propia del almacén', async () => {
    const download = vi.fn().mockResolvedValue({ fecha_descarga: '2026-01-02', indicadores: {} });
    const r = await refreshCruce({ url: 'http://mcp.test/mcp' }, { download }, new Date('2026-01-02T10:00:00Z'));
    expect(download).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ value: { source: { fecha_descarga: '2026-01-02', indicadores: {} }, fecha: '2026-01-02', fallo: false }, cacheable: true });
  });
});

describe('periodos, año y consulta de renta y paro: completa si sale bien; si no, la parcial', () => {
  it('con los 19 territorios, la completa (la parcial no se descarga)', async () => {
    const mcp = rentaParoMcp();
    const par = createCruceParCache(0);
    const [p, y, c] = await getCruce(mcp.fetcher, [CRUCE_PERIODOS_PATH, cruceAnioPath('2022'), CRUCE_RP], { cruce: createCruceCache(0), crucePar: par });
    expect(p?.json).toMatchObject({ periodos: ['2021', '2022'] });
    expect(nombres(y?.json)).toHaveLength(19);
    expect(nombres(c?.json)).toHaveLength(19);
    expect(par.store.last).toBeUndefined();
  });
  it('con territorios sin dato y sin descarga anterior, la parcial: 200 con los que tienen dato', async () => {
    silencio();
    const mcp = rentaParoMcp(primeros(2));
    const [p, y, c] = await getCruce(mcp.fetcher, [CRUCE_PERIODOS_PATH, cruceAnioPath('2022'), CRUCE_RP], { cruce: createCruceCache(0), crucePar: createCruceParCache(0) });
    expect([p?.status, y?.status, c?.status]).toEqual([200, 200, 200]);
    expect(p?.json).toMatchObject({ periodos: ['2021', '2022'] });
    expect(nombres(y?.json)).toEqual(['Andalucía', 'Aragón']);
    expect(nombres(c?.json)).toEqual(['Andalucía', 'Aragón']);
    expect(y?.estado).toContain('"fallo":false');
  });
  it('con una descarga completa anterior y datos actuales parciales, los actuales (no lo guardado)', async () => {
    silencio();
    const mcp = rentaParoMcp();
    const cruce = createCruceCache(0);
    const crucePar = createCruceParCache(0);
    await getCruce(mcp.fetcher, [CRUCE_PERIODOS_PATH], { cruce, crucePar });
    mcp.set(primeros(3));
    const [y] = await getCruce(mcp.fetcher, [cruceAnioPath('2022')], { cruce, crucePar });
    expect(nombres(y?.json)).toEqual(['Andalucía', 'Aragón', 'Asturias, Principado de']);
  });
  it('si el INE falla del todo, lo último bueno de la completa con fallo; sin nada guardado, 503', async () => {
    silencio();
    const mcp = rentaParoMcp();
    const cruce = createCruceCache(0);
    await getCruce(mcp.fetcher, [CRUCE_PERIODOS_PATH], { cruce, crucePar: createCruceParCache(0) });
    mcp.fail(true);
    const [y] = await getCruce(mcp.fetcher, [cruceAnioPath('2022')], { cruce, crucePar: createCruceParCache(0) });
    expect(nombres(y?.json)).toHaveLength(19);
    expect(y?.estado).toContain('"fallo":true');
    const [n] = await getCruce(mcp.fetcher, [CRUCE_PERIODOS_PATH], { cruce: createCruceCache(0), crucePar: createCruceParCache(0) });
    expect(n?.status).toBe(503);
    expect(n?.json).toBe('Datos no disponibles');
  });
});

describe('sin caché de pares y con la caché de pares por defecto', () => {
  it('servePeriodos sin caché de pares y sin datos: 503 y el fallo se registra', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp(primeros(2));
    const res = { status: 0, body: '', writeHead(s: number) { this.status = s; return this; }, end(b: string) { this.body = b; return this; } };
    await servePeriodos({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, createCruceCache(0), res as never, 1000);
    expect([res.status, res.body]).toEqual([503, 'Datos no disponibles']);
    expect(error).toHaveBeenCalledWith('renta-paro', expect.any(Error));
  });
  it('la app crea su propia caché de pares: el par con renta o paro se sirve con los datos parciales', async () => {
    silencio();
    const mcp = rentaParoMcp(primeros(2));
    const app = createApp({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, undefined, undefined, undefined, { deadlineMs: 1000, cruce: createCruceCache(0) }).listen(0);
    try {
      const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/data/cruce/${PARO}/${RENTA}/2022.json`);
      expect(nombres(await res.json())).toEqual(['Andalucía', 'Aragón']);
    } finally {
      app.close();
    }
  });
});
