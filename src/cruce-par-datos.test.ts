import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rentaParoMcp, paroDe, rentaDe } from '../tests/renta-paro-mcp.js';
import { PARO, RENTA } from './cruce.js';
import { createCruceCache, CRUCE_STATE_HEADER, parConRentaParo, type CruceCache } from './cruce-route.js';
import type { Fetcher } from './mcp.js';
import { createApp } from './server.js';

afterEach(() => {
  vi.restoreAllMocks();
});

type Got = { status: number; estado: string | null; json: unknown };

async function get(fetcher: Fetcher, paths: string[], cruce: CruceCache): Promise<Got[]> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher }, undefined, undefined, undefined, { deadlineMs: 1000, cruce }).listen(0);
  const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  try {
    const out: Got[] = [];
    for (const p of paths) {
      const res = await fetch(base + p);
      const text = await res.text();
      out.push({ status: res.status, estado: res.headers.get(CRUCE_STATE_HEADER), json: res.status === 200 ? JSON.parse(text) : text });
    }
    return out;
  } finally {
    app.close();
  }
}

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
    const [p, y] = await get(mcp.fetcher, [`/data/cruce/${PARO}/${RENTA}/periodos.json`, `/data/cruce/${PARO}/${RENTA}/2022.json`], createCruceCache(0));
    expect(p?.json).toEqual({ periodos: ['2021', '2022'] });
    const c = y?.json as { territorios: Array<{ nombre: string; valor_a: number; valor_b: number }> };
    const andalucia = c.territorios.find((t) => t.nombre === 'Andalucía');
    expect(andalucia?.valor_a).toBeCloseTo(paroDe(0, 2022), 5);
    expect(andalucia?.valor_b).toBe(rentaDe(0, 2022));
    expect(y?.estado).not.toBeNull();
    expect(descargas(mcp.calls)).toBe(2);
  });
  it('ipc frente a paro: pide al MCP y, sin periodos en común con el doble (sin España), 404 con el estado', async () => {
    const mcp = rentaParoMcp();
    const [p] = await get(mcp.fetcher, [`/data/cruce/ipc/${PARO}/periodos.json`], createCruceCache(0));
    expect(descargas(mcp.calls)).toBe(1);
    expect(p?.status).toBe(404);
    expect(p?.estado).toContain('"fallo":false');
  });
  it('si el INE falla y no hay datos anteriores, 503', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp();
    mcp.fail(true);
    const [p] = await get(mcp.fetcher, [`/data/cruce/ipc/${PARO}/periodos.json`], createCruceCache(0));
    expect(p?.status).toBe(503);
  });
});
