import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPiramideCache, refreshPiramide } from '../../src/piramide-route.js';
import { PIRAMIDE_PATH, type Piramide } from '../../src/piramide.js';
import { createApp } from '../../src/server.js';
import { fakeMcp } from '../fake.js';
import { ETIQUETAS_QUINQUENALES, poblacionFixtures, quinquenalFixtures, valorQuinquenal } from '../fake-poblacion.js';

// FACT-76: la consulta «piramide» servida por la app de verdad, con un doble del MCP que sirve la población por sexo y edad.
let app: Server;
const base = (): string => `http://127.0.0.1:${(app.address() as AddressInfo).port}`;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

const start = (fetcher: ReturnType<typeof fakeMcp>['fetcher'], cache = createPiramideCache(0)): void => {
  app = createApp({ url: 'u', fetcher }, undefined, undefined, undefined, { piramide: cache }).listen(0);
};

describe('consulta piramide', () => {
  it('sirve 18 grupos (0-4 … 85+) con el primer y el último año grabados y su estado', async () => {
    start(fakeMcp(poblacionFixtures).fetcher);
    const res = await fetch(base() + PIRAMIDE_PATH);
    const body = (await res.json()) as Piramide;
    expect(res.status).toBe(200);
    expect((JSON.parse(String(res.headers.get('x-ipc-estado'))) as { fallo: boolean }).fallo).toBe(false);
    expect(body.anios).toEqual([1971, 2026]);
    expect(body.grupos).toHaveLength(18);
    expect(body.grupos[17]).toEqual({ grupo: '85+', hombres: [61628, 554888], mujeres: [126724, 1070251] });
    expect(body.grupos[0]?.grupo).toBe('0-4');
  });
  it('con la tabla quinquenal nacional del INE sirve sus 21 grupos (0-4 … 100+) de 2002 y 2025', async () => {
    start(fakeMcp(quinquenalFixtures).fetcher);
    const body = (await (await fetch(base() + PIRAMIDE_PATH)).json()) as Piramide;
    expect(body.anios).toEqual([2002, 2025]);
    expect(body.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_QUINQUENALES);
    expect(body.grupos[0]?.hombres).toEqual([valorQuinquenal(0, 0, 2002), valorQuinquenal(0, 0, 2025)]);
  });
  it('sin datos anteriores responde 503', async () => {
    start(fakeMcp(() => [{}, {}, {}, {}, {}] as never).fetcher);
    expect((await fetch(base() + PIRAMIDE_PATH)).status).toBe(503);
  });
  it('si la descarga falla sirve los últimos datos buenos marcados', async () => {
    const cache = createPiramideCache(0);
    const bueno = fakeMcp(poblacionFixtures);
    await refreshPiramide({ url: 'u', fetcher: bueno.fetcher }, cache.store, new Date());
    const malo = fakeMcp(() => [{}, {}, {}, {}, {}] as never);
    const r = await refreshPiramide({ url: 'u', fetcher: malo.fetcher }, cache.store, new Date());
    expect(r.value.fallo).toBe(true);
    expect(r.cacheable).toBe(false);
    start(malo.fetcher, cache);
    const res = await fetch(base() + PIRAMIDE_PATH);
    expect((JSON.parse(String(res.headers.get('x-ipc-estado'))) as { fallo: boolean }).fallo).toBe(true);
  });
  it('la página «Relaciones» y el script se sirven', async () => {
    start(fakeMcp(poblacionFixtures).fetcher);
    expect(await (await fetch(`${base()}/relaciones.html`)).text()).toContain('id="relaciones-piramide"');
    const js = await fetch(`${base()}/relaciones-piramide.js`);
    expect(js.status).toBe(200);
    expect(await js.text()).toContain('montarPiramide');
  });
});
