import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPiramideCache } from '../../src/piramide-route.js';
import { PIRAMIDE_PATH, type Piramide } from '../../src/piramide.js';
import { pirFrase } from '../../src/piramide-view.js';
import { createApp, serieTtlOf } from '../../src/server.js';
import { ETIQUETAS_QUINQUENALES, fakePoblacionFiltrada, quinquenalServida, type ValorCelda } from '../fake-poblacion.js';

// FACT-77: la app de verdad contra una fuente que sirve 2002–2026 (y dice 1971 en sus metadatos) y que cambia sus datos;
// al caducar la caché (INE_CACHE_TTL_SECONDS) vuelve a descargar y sirve los datos nuevos.
let app: Server | undefined;
const base = (): string => `http://127.0.0.1:${(app?.address() as AddressInfo).port}`;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  app?.close();
  app = undefined;
  vi.restoreAllMocks();
});

const inicial: ValorCelda = (g, s, a) => 100000 + g * 10 + s + ((a === 2002 && g === 6) || (a === 2026 && g === 9) ? 50000 : 0);
const cambiado: ValorCelda = (g, s) => 100000 + g * 10 + s + (g === 8 ? 90000 : 0);

const pedir = async (): Promise<{ body: Piramide; fallo: boolean }> => {
  const res = await fetch(base() + PIRAMIDE_PATH);
  const fallo = (JSON.parse(String(res.headers.get('x-ipc-estado'))) as { fallo: boolean }).fallo;
  return { body: (await res.json()) as Piramide, fallo };
};

describe('caducidad de la pirámide', () => {
  it('INE_CACHE_TTL_SECONDS=2 son 2000 ms', () => {
    expect(serieTtlOf({ INE_CACHE_TTL_SECONDS: '2' })).toBe(2000);
  });
  it('sirve 2002/2026 con 21 grupos y, pasada la caducidad, vuelve a descargar los datos nuevos', async () => {
    let valor = inicial;
    let ahora = 1_000_000;
    const fake = fakePoblacionFiltrada(() => quinquenalServida(valor));
    app = createApp({ url: 'u', fetcher: fake.fetcher }, undefined, undefined, undefined, { piramide: createPiramideCache(2000, () => ahora) }).listen(0);
    const primera = await pedir();
    expect(primera.fallo).toBe(false);
    expect(primera.body.anios).toEqual([2002, 2026]);
    expect(primera.body.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_QUINQUENALES);
    expect(pirFrase(primera.body)).toBe('En España, en 2026 el grupo más poblado es 45-49, frente a 30-34 en 2002.');
    expect(fake.descargas()).toBe(1);
    valor = cambiado;
    ahora += 1000;
    await pedir();
    expect(fake.descargas()).toBe(1);
    ahora += 1500;
    const segunda = await pedir();
    expect(fake.descargas()).toBe(2);
    expect(segunda.fallo).toBe(false);
    expect(pirFrase(segunda.body)).toBe('En España, en 2002 y en 2026 el grupo más poblado es el mismo, 40-44: no cambia.');
  });
});
