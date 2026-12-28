import { afterEach, describe, expect, it, vi } from 'vitest';
import { rentaParoMcp, paroDe, rentaDe, VALORES } from '../tests/renta-paro-mcp.js';
import { PARO, RENTA } from './cruce.js';
import { createCruceCache, createCruceParCache, parConRentaParo, type CruceCache } from './cruce-route.js';
import type { Fetcher } from './mcp.js';
import { getCruce, type Got } from '../tests/cruce-http.js';

afterEach(() => {
  vi.restoreAllMocks();
});

const get = (fetcher: Fetcher, paths: string[], crucePar: CruceCache): Promise<Got[]> => getCruce(fetcher, paths, { cruce: createCruceCache(0), crucePar });

const descargas = (calls: Array<{ tool: string }>): number => calls.filter((c) => c.tool === 'ine_select_multiple_table_data').length;

describe('parConRentaParo: qué pares salen de la capa de datos', () => {
  it('con renta o paro en cualquiera de los dos lados', () => {
    expect(parConRentaParo({ a: RENTA, b: 'ipc', fichero: 'periodos' })).toBe(true);
    expect(parConRentaParo({ a: 'ipc', b: PARO, fichero: 'periodos' })).toBe(true);
    expect(parConRentaParo({ a: 'ipc', b: 'ocupados-total', fichero: 'periodos' })).toBe(false);
  });
});

describe('servePar: pares con renta o paro leen los datos actuales del INE', () => {
  it('paro frente a renta (orden inverso): periodos y año con valor_a = paro, cada vez al MCP con TTL 0', async () => {
    const mcp = rentaParoMcp();
    const [p, y] = await get(mcp.fetcher, [`/data/cruce/${PARO}/${RENTA}/periodos.json`, `/data/cruce/${PARO}/${RENTA}/2022.json`], createCruceParCache(0));
    expect(p?.json).toMatchObject({ periodos: ['2021', '2022'] });
    const c = y?.json as { territorios: Array<{ nombre: string; valor_a: number; valor_b: number }> };
    const andalucia = c.territorios.find((t) => t.nombre === 'Andalucía');
    expect(andalucia?.valor_a).toBeCloseTo(paroDe(0, 2022), 5);
    expect(andalucia?.valor_b).toBe(rentaDe(0, 2022));
    expect(y?.estado).not.toBeNull();
    expect(descargas(mcp.calls)).toBe(2);
  });
  it('ipc frente a paro: pide al MCP y, sin periodos en común con el doble (sin España), 404 con el estado', async () => {
    const mcp = rentaParoMcp();
    const [p] = await get(mcp.fetcher, [`/data/cruce/ipc/${PARO}/periodos.json`], createCruceParCache(0));
    expect(descargas(mcp.calls)).toBe(1);
    expect(p?.status).toBe(404);
    expect(p?.estado).toContain('"fallo":false');
  });
  it('si el INE falla y no hay datos anteriores, 503', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp();
    mcp.fail(true);
    const [p] = await get(mcp.fetcher, [`/data/cruce/ipc/${PARO}/periodos.json`], createCruceParCache(0));
    expect(p?.status).toBe(503);
  });
});

describe('servePar: datos parciales del INE (sin los 19 territorios)', () => {
  it('con valores sin dato, responde 200 con los territorios y años que sí lo tienen', async () => {
    const mcp = rentaParoMcp({ renta: (i, anyo) => (i < 2 ? rentaDe(i, anyo) : null), paro: VALORES.paro });
    const [p, y] = await get(mcp.fetcher, [`/data/cruce/${RENTA}/${PARO}/periodos.json`, `/data/cruce/${RENTA}/${PARO}/2022.json`], createCruceParCache(0));
    expect(p?.status).toBe(200);
    expect(p?.json).toMatchObject({ periodos: ['2021', '2022'] });
    const c = y?.json as { territorios: Array<{ nombre: string; valor_a: number }> };
    expect(c.territorios.map((t) => [t.nombre, t.valor_a])).toEqual([
      ['Andalucía', rentaDe(0, 2022)],
      ['Aragón', rentaDe(1, 2022)],
    ]);
  });
  it('la consulta de renta y paro de «Relaciones» sigue exigiendo los 19 territorios (503 sin datos anteriores)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp({ renta: (i, anyo) => (i < 2 ? rentaDe(i, anyo) : null), paro: VALORES.paro });
    const [r] = await get(mcp.fetcher, [`/data/cruce/${RENTA}/${PARO}.json`], createCruceParCache(0));
    expect(r?.status).toBe(503);
  });
});
