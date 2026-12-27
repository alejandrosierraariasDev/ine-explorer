import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakePoblacionFiltrada, servidaFixtures } from '../tests/fake-poblacion.js';
import type { Piramide } from './piramide.js';
import { createApp, piramideCachesOf } from './server.js';

// FACT-79: las cachés de la pirámide que crea el arranque usan INE_CACHE_TTL_SECONDS, también las de cada territorio.
const servers: http.Server[] = [];
afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
  vi.restoreAllMocks();
});

async function pedir(app: http.Server, ruta: string): Promise<Piramide> {
  const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${ruta}`);
  return (await res.json()) as Piramide;
}

describe('piramideCachesOf', () => {
  it('vigencia de INE_CACHE_TTL_SECONDS, reloj dado y el dato de partida grabado', async () => {
    const reloj = (): number => 1;
    const { piramide, piramideTerritorios } = piramideCachesOf({ INE_CACHE_TTL_SECONDS: '2' }, reloj);
    expect(piramideTerritorios.ttlMs).toBe(2000);
    expect(piramideTerritorios.clock).toBe(reloj);
    expect(piramideTerritorios.caches.size).toBe(0);
    expect((await piramide.store.seed?.())?.anios).toEqual([1971, 2026]);
    expect(piramideCachesOf({}).piramideTerritorios.clock).toBeUndefined();
  });
  it.each(['/data/piramide/galicia.json', '/data/piramide/espana.json'])('%s caduca a los 2 s y vuelve a pedir los datos al INE', async (ruta) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let ahora = 5_000;
    const fake = fakePoblacionFiltrada(() => servidaFixtures());
    const app = createApp({ url: 'u', fetcher: fake.fetcher }, undefined, undefined, undefined, piramideCachesOf({ INE_CACHE_TTL_SECONDS: '2' }, () => ahora)).listen(0);
    servers.push(app);
    await pedir(app, ruta);
    ahora += 1999;
    await pedir(app, ruta);
    expect(fake.descargas()).toBe(1);
    ahora += 2;
    expect((await pedir(app, ruta)).anios).toEqual([2008, 2024]);
    expect(fake.descargas()).toBe(2);
  });
});
