import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp, type Fake } from '../tests/fake.js';
import { fakeCcaaMcp, valorCcaa } from '../tests/fake-ccaa.js';
import { epaFixtures } from '../tests/fake-epa.js';
import { createOcupadosTerritorios } from './ocupados-route.js';
import { OCUPADOS_PATH, rutaOcupados } from './ocupados.js';
import { createApp } from './server.js';

// FACT-74: la consulta «ocupados-sector» de cada comunidad autónoma entra por la capa de datos (MCP, caché y avisos).
let app: Server;
const base = (): string => `http://127.0.0.1:${(app.address() as AddressInfo).port}`;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

const start = (fetcher: Fake['fetcher'], territorios = createOcupadosTerritorios()): void => {
  app = createApp({ url: 'u', fetcher }, undefined, undefined, undefined, { ocupadosTerritorios: territorios }).listen(0);
};
const inits = (fake: Fake): number => fake.methods.filter((m) => m === 'initialize').length;

describe('consulta ocupados-sector de una comunidad', () => {
  it('sirve los ocupados por sector de Andalucía, con su estado, pedidos al MCP', async () => {
    const fake = fakeCcaaMcp();
    start(fake.fetcher);
    const res = await fetch(base() + rutaOcupados('andalucia') + '?v=1');
    const body = (await res.json()) as { territorio: string; datos: Array<Record<string, unknown>> };
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(String(res.headers.get('x-ipc-estado')))).toMatchObject({ fallo: false, cambios: [] });
    expect(body.territorio).toBe('Andalucía');
    expect(body.datos[0]).toEqual({ periodo: '2024-T1', agricultura: valorCcaa(1, 0, 0), industria: valorCcaa(1, 1, 0), construccion: valorCcaa(1, 2, 0), servicios: valorCcaa(1, 3, 0) });
    expect(fake.calls).toEqual(['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data']);
  });
  it('cada comunidad tiene sus datos y su caché', async () => {
    const fake = fakeCcaaMcp();
    start(fake.fetcher);
    const cat = (await (await fetch(base() + rutaOcupados('cataluna'))).json()) as { territorio: string; datos: Array<{ servicios: number }> };
    const rio = (await (await fetch(base() + rutaOcupados('la-rioja'))).json()) as { territorio: string; datos: Array<{ servicios: number }> };
    expect([cat.territorio, rio.territorio]).toEqual(['Cataluña', 'La Rioja']);
    expect(cat.datos[0]?.servicios).toBe(valorCcaa(9, 3, 0));
    expect(rio.datos[0]?.servicios).toBe(valorCcaa(17, 3, 0));
    await fetch(base() + rutaOcupados('cataluna'));
    expect(inits(fake)).toBe(2);
  });
  it('con la vigencia caducada vuelve a consultar el MCP', async () => {
    let ahora = 0;
    const fake = fakeCcaaMcp();
    start(fake.fetcher, createOcupadosTerritorios(2000, () => ahora));
    await fetch(base() + rutaOcupados('galicia'));
    ahora = 1999;
    await fetch(base() + rutaOcupados('galicia'));
    expect(inits(fake)).toBe(1);
    ahora = 2000;
    await fetch(base() + rutaOcupados('galicia'));
    expect(inits(fake)).toBe(2);
  });
});

describe('consulta ocupados-sector de una comunidad: fallos y otras rutas', () => {
  it('si el MCP falla sin datos anteriores de la comunidad responde 503 (el aviso de la capa de datos)', async () => {
    let llamadas = 0;
    start(() => {
      llamadas++;
      return Promise.reject(new Error('caído'));
    });
    const res = await fetch(base() + rutaOcupados('andalucia'));
    expect(res.status).toBe(503);
    expect(await res.text()).toBe('Datos no disponibles');
    expect(llamadas).toBeGreaterThan(0);
  });
  it('un territorio desconocido, España por la otra ruta o un POST no son consulta de comunidad', async () => {
    const fake = fakeCcaaMcp();
    start(fake.fetcher);
    expect((await fetch(base() + rutaOcupados('ceuta'))).status).toBe(404);
    expect((await fetch(base() + rutaOcupados('andalucia'), { method: 'POST' })).status).toBe(404);
    expect(fake.calls).toEqual([]);
  });
  it('España sigue por su ruta y su caché de siempre', async () => {
    const fake = fakeMcp(() => epaFixtures());
    start(fake.fetcher);
    const body = (await (await fetch(base() + OCUPADOS_PATH)).json()) as { territorio: string; datos: unknown[] };
    expect(body.territorio).toBe('España');
    expect(body.datos).toHaveLength(11);
    expect(fake.args[1]).toEqual({ operations: [{ operation_id: '30', queries: ['ocupados', 'sector', 'nacional'] }] });
  });
  it('sin cachés propias, la app crea las suyas', async () => {
    const fake = fakeCcaaMcp();
    app = createApp({ url: 'u', fetcher: fake.fetcher }).listen(0);
    expect((await fetch(base() + rutaOcupados('madrid'))).status).toBe(200);
  });
});
