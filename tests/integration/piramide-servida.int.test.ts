import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Piramide } from '../../src/piramide.js';
import { createPiramideTerritorios } from '../../src/piramide-route.js';
import { pirFrase } from '../../src/piramide-view.js';
import { createApp, piramideCachesOf } from '../../src/server.js';
import { ETIQUETAS_QUINQUENALES, fakePoblacionFiltrada, servidaFixtures, TABLA_CCAA_SIN_CODIGO, TABLA_NACIONAL_SIN_CODIGO, TABLAS_SEÑUELO, valorQuinquenal } from '../fake-poblacion.js';

// FACT-79: la app de verdad contra un catálogo con los nombres que sirve el INE (sin códigos, con señuelos), 2008–2024 y
// grupos hasta «100 y más años»: España y las comunidades llegan a pedir los datos (ine_select_multiple_table_data).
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

type Fake = ReturnType<typeof fakePoblacionFiltrada>;
const datosPedidos = (fake: Fake): Array<{ table_id: string; tv: string[] }> => fake.args.flatMap((a) => (Array.isArray(a.requests) ? (a.requests as Array<{ table_id: string; tv?: string[] }>) : [])).filter((r): r is { table_id: string; tv: string[] } => Array.isArray(r.tv));

const arrancar = (fake: Fake, config: Parameters<typeof createApp>[4] = {}): void => {
  app = createApp({ url: 'u', fetcher: fake.fetcher }, undefined, undefined, undefined, config).listen(0);
};
const pedir = async (ruta: string): Promise<{ status: number; body: Piramide }> => {
  const res = await fetch(base() + ruta);
  return { status: res.status, body: (await res.json()) as Piramide };
};

describe('pirámide con el catálogo que sirve el INE', () => {
  it('España por defecto: 2008 y 2024, de 0-4 a 100+, con la tabla nacional', async () => {
    const fake = fakePoblacionFiltrada(() => servidaFixtures());
    arrancar(fake);
    const { status, body } = await pedir('/data/piramide/espana.json');
    expect(status).toBe(200);
    expect(body.territorio).toBe('España');
    expect(body.anios).toEqual([2008, 2024]);
    expect(body.anios_disponibles).toEqual(Array.from({ length: 17 }, (_, i) => 2008 + i));
    expect(body.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_QUINQUENALES);
    expect(body.grupos[20]).toEqual({ grupo: '100+', hombres: [valorQuinquenal(20, 0, 2008), valorQuinquenal(20, 0, 2024)], mujeres: [valorQuinquenal(20, 1, 2008), valorQuinquenal(20, 1, 2024)] });
    expect(pirFrase(body)).toBe('En España, en 2008 y en 2024 el grupo más poblado es el mismo, 100+: no cambia.');
    expect(datosPedidos(fake).map((r) => r.table_id)).toEqual([String(TABLA_NACIONAL_SIN_CODIGO.Id), String(TABLA_NACIONAL_SIN_CODIGO.Id)]);
  });
  it('Andalucía con 2010 y 2020: pide sus datos con su comunidad y los mismos grupos', async () => {
    const fake = fakePoblacionFiltrada(() => servidaFixtures());
    arrancar(fake);
    const { status, body } = await pedir('/data/piramide/andalucia.json?anio1=2010&anio2=2020');
    expect(status).toBe(200);
    expect(body.territorio).toBe('Andalucía');
    expect(body.anios).toEqual([2010, 2020]);
    expect(body.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_QUINQUENALES);
    const pedidos = datosPedidos(fake);
    expect(pedidos.map((r) => r.table_id)).toEqual([String(TABLA_CCAA_SIN_CODIGO.Id), String(TABLA_CCAA_SIN_CODIGO.Id)]);
    expect(pedidos[0]?.tv).toContain('30:901');
    expect(pedidos[0]?.tv).not.toContain('30:900');
  });
  it('sin tabla nacional, España sale de la de comunidades con su total nacional', async () => {
    const fake = fakePoblacionFiltrada(() => servidaFixtures([...TABLAS_SEÑUELO, TABLA_CCAA_SIN_CODIGO]));
    arrancar(fake);
    const { status, body } = await pedir('/data/piramide/espana.json');
    expect(status).toBe(200);
    expect(body.anios).toEqual([2008, 2024]);
    expect(datosPedidos(fake)[0]?.tv).toContain('30:900');
  });
  it('Galicia, con la caché caducada, vuelve a pedir los datos al INE', async () => {
    let ahora = 1_000_000;
    const fake = fakePoblacionFiltrada(() => servidaFixtures());
    arrancar(fake, { piramideTerritorios: createPiramideTerritorios(2000, () => ahora) });
    expect((await pedir('/data/piramide/galicia.json')).status).toBe(200);
    expect(fake.descargas()).toBe(1);
    ahora += 1999;
    await pedir('/data/piramide/galicia.json');
    expect(fake.descargas()).toBe(1);
    ahora += 2;
    expect((await pedir('/data/piramide/galicia.json')).body.territorio).toBe('Galicia');
    expect(fake.descargas()).toBe(2);
    expect(datosPedidos(fake).every((r) => r.tv.includes('30:902'))).toBe(true);
  });
});

describe('cachés de la pirámide al arrancar', () => {
  it('España y cada territorio usan INE_CACHE_TTL_SECONDS', () => {
    const { piramide, piramideTerritorios } = piramideCachesOf({ INE_CACHE_TTL_SECONDS: '2' });
    expect(piramideTerritorios.ttlMs).toBe(2000);
    expect(piramideTerritorios.clock).toBeUndefined();
    expect(piramide.store.seed).toBeTypeOf('function');
  });
  it('con el reloj dado, la de un territorio caduca a los 2 s y vuelve al INE', async () => {
    let ahora = 5_000;
    const fake = fakePoblacionFiltrada(() => servidaFixtures());
    arrancar(fake, piramideCachesOf({ INE_CACHE_TTL_SECONDS: '2' }, () => ahora));
    await pedir('/data/piramide/galicia.json');
    ahora += 1999;
    await pedir('/data/piramide/galicia.json');
    expect(fake.descargas()).toBe(1);
    ahora += 2;
    await pedir('/data/piramide/galicia.json');
    expect(fake.descargas()).toBe(2);
  });
  it('la de España también caduca a los 2 s', async () => {
    let ahora = 5_000;
    const fake = fakePoblacionFiltrada(() => servidaFixtures());
    arrancar(fake, piramideCachesOf({ INE_CACHE_TTL_SECONDS: '2' }, () => ahora));
    await pedir('/data/piramide/espana.json');
    ahora += 1999;
    await pedir('/data/piramide/espana.json');
    expect(fake.descargas()).toBe(1);
    ahora += 2;
    await pedir('/data/piramide/espana.json');
    expect(fake.descargas()).toBe(2);
  });
});
