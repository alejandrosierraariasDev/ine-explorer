import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeRes } from '../tests/fake-res.js';
import { getCruce } from '../tests/cruce-http.js';
import { rentaDe, rentaParoMcp, VALORES } from '../tests/renta-paro-mcp.js';
import { CRUCE_PERIODOS_PATH, CRUCE_RENTA_PARO_PATH, PARO, RENTA, type CruceSource } from './cruce.js';
import { CRUCE_STATE_HEADER, createCruceCache, createCruceParCache, servePar, servePeriodos, type CruceCache } from './cruce-route.js';

afterEach(() => {
  vi.restoreAllMocks();
});

const OPTS = { url: 'http://mcp.test/mcp' };
const SEMILLA: CruceSource = {
  fecha_descarga: '2026-12-01',
  indicadores: {
    [RENTA]: { nombre: 'Renta', unidad: '€', fuente: 'R', territorios: { x: { nombre: 'X', datos: { '2024': 9000, '2025': 9500 } } } },
    [PARO]: { nombre: 'Paro', unidad: '%', fuente: 'P', territorios: { x: { nombre: 'X', datos: { '2024': 13, '2025': 12.5 } } } },
  },
};
const seed = (): Promise<CruceSource> => Promise.resolve(SEMILLA);
const silencio = (): void => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
};
const descargas = (calls: Array<{ tool: string }>): number => calls.filter((c) => c.tool === 'ine_select_multiple_table_data').length;
const ESTADO_PARTIDA = JSON.stringify({ ultima_descarga: '2026-12-01', fallo: true });
/** Renta solo en los 2 primeros territorios: la completa falla por formato y la parcial sale bien. */
const DOS = { renta: (i: number, anyo: number): number | null => (i < 2 ? rentaDe(i, anyo) : null), paro: VALORES.paro };

describe('pares con renta o paro del Explorador: la completa primero, como los demás ficheros', () => {
  it('con la completa bien, el par sale de ella y la parcial no se descarga', async () => {
    const mcp = rentaParoMcp();
    const crucePar = createCruceParCache(0);
    const [p] = await getCruce(mcp.fetcher, [`/data/cruce/${PARO}/${RENTA}/periodos.json`], { cruce: createCruceCache(0), crucePar });
    expect(p?.json).toMatchObject({ periodos: ['2021', '2022'] });
    expect(crucePar.store.last).toBeUndefined();
    expect(descargas(mcp.calls)).toBe(1);
  });
  it('si la completa falla por formato, la parcial', async () => {
    silencio();
    const mcp = rentaParoMcp(DOS);
    const crucePar = createCruceParCache(0);
    const [y] = await getCruce(mcp.fetcher, [`/data/cruce/${RENTA}/${PARO}/2022.json`], { cruce: createCruceCache(0), crucePar });
    expect((y?.json as { total_territorios: number }).total_territorios).toBe(2);
    expect(crucePar.store.last?.fallo).toBe(false);
  });
});

describe('sin datos del INE: los de partida con su estado; sin partida, 503', () => {
  it('par, periodos, año y fichero de «Relaciones» responden 200 con la partida y fallo', async () => {
    silencio();
    const mcp = rentaParoMcp();
    mcp.fail(true);
    const cruce = createCruceCache(0, undefined, undefined, seed);
    const paths = [`/data/cruce/${PARO}/${RENTA}/periodos.json`, CRUCE_PERIODOS_PATH, `/data/cruce/${PARO}/${RENTA}/2025.json`, CRUCE_RENTA_PARO_PATH];
    const [par, periodos, anio, rp] = await getCruce(mcp.fetcher, paths, { cruce, crucePar: createCruceParCache(0) });
    expect(par?.json).toMatchObject({ periodos: ['2024', '2025'] });
    expect(periodos?.json).toMatchObject({ periodos: ['2024', '2025'] });
    expect((anio?.json as { territorios: unknown[] }).territorios).toEqual([{ codigo: 'x', nombre: 'X', valor_a: 12.5, valor_b: 9500 }]);
    expect((rp?.json as { periodo: string }).periodo).toBe('2025');
    expect([par?.estado, periodos?.estado, anio?.estado, rp?.estado]).toEqual([ESTADO_PARTIDA, ESTADO_PARTIDA, ESTADO_PARTIDA, ESTADO_PARTIDA]);
    expect(cruce.store.last).toBeUndefined();
  });
  it('sin partida, el par responde 503', async () => {
    silencio();
    const mcp = rentaParoMcp();
    mcp.fail(true);
    const [p] = await getCruce(mcp.fetcher, [`/data/cruce/${RENTA}/${PARO}/periodos.json`], { cruce: createCruceCache(0), crucePar: createCruceParCache(0) });
    expect([p?.status, p?.json]).toEqual([503, 'Datos no disponibles']);
  });
});

describe('si el INE no responde a tiempo, no se espera un segundo plazo', () => {
  const colgada = (): Promise<CruceSource> => new Promise<CruceSource>(() => undefined);
  const conPar = (par: CruceCache): CruceCache => ({ ...createCruceCache(0, undefined, colgada, seed), par });
  it('la completa vence el plazo: la parcial no se pide y se sirve la partida', async () => {
    silencio();
    const parDownload = vi.fn(colgada);
    const { res, out } = fakeRes();
    await servePeriodos(OPTS, conPar(createCruceCache(0, undefined, parDownload)), res, 5);
    expect(parDownload).not.toHaveBeenCalled();
    expect(out.status).toBe(200);
    expect(out.headers?.[CRUCE_STATE_HEADER]).toBe(ESTADO_PARTIDA);
  });
  it('la completa falla por otra causa: la parcial sí se pide', async () => {
    silencio();
    const parDownload = vi.fn(() => Promise.resolve(SEMILLA));
    const cruce = { ...createCruceCache(0, undefined, () => Promise.reject(new Error('formato'))), par: createCruceCache(0, undefined, parDownload) };
    const { res, out } = fakeRes();
    await servePar(OPTS, cruce, `/data/cruce/${RENTA}/${PARO}/periodos.json`, res, 50);
    expect(parDownload).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(out.body))).toMatchObject({ periodos: ['2024', '2025'] });
    expect(JSON.parse(String(out.headers?.[CRUCE_STATE_HEADER]))).toEqual({ ultima_descarga: expect.any(String) as string, fallo: false });
  });
});
