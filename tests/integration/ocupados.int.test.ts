import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOcupadosCache } from '../../src/ocupados-route.js';
import { OCUPADOS_PATH } from '../../src/ocupados.js';
import { contractErrors } from '../../src/serie.js';
import { createApp } from '../../src/server.js';
import { fakeMcp, fixtures } from '../fake.js';
import { epaFixtures } from '../fake-epa.js';

// FACT-71: la consulta «ocupados-sector» y la carga de la sección «Relaciones», servidas por la app de verdad con
// un doble del MCP del INE que sirve la EPA.
let app: Server;
const base = (): string => `http://127.0.0.1:${(app.address() as AddressInfo).port}`;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

const start = (fetcher: ReturnType<typeof fakeMcp>['fetcher'], cache = createOcupadosCache(0)): void => {
  app = createApp({ url: 'u', fetcher }, undefined, undefined, undefined, { ocupados: cache }).listen(0);
};

describe('consulta ocupados-sector', () => {
  it('sirve los 4 sectores por trimestre en miles de personas, con su estado', async () => {
    start(fakeMcp(() => epaFixtures()).fetcher);
    const res = await fetch(base() + OCUPADOS_PATH);
    const body = (await res.json()) as { datos: Array<Record<string, unknown>>; unidad: string; territorio: string; fuente_url: string };
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(JSON.parse(String(res.headers.get('x-ipc-estado')))).toEqual({ ultima_descarga: new Date().toISOString().slice(0, 10), fallo: false, cambios: [] });
    expect(body.unidad).toBe('miles de personas');
    expect(body.territorio).toBe('España');
    expect(body.fuente_url).toMatch(/^https:\/\/www\.ine\.es\//);
    expect(body.datos).toHaveLength(11);
    expect(Object.keys(body.datos[0] ?? {})).toEqual(['periodo', 'agricultura', 'industria', 'construccion', 'servicios']);
    expect(contractErrors({ ...body, datos: body.datos.map((d) => ({ periodo: d.periodo, valor: 1 })) })).toEqual([]);
  });
  it('si el MCP no sirve la EPA responde 503, y la portada sigue sirviéndose', async () => {
    start(fakeMcp(() => fixtures()).fetcher);
    expect((await fetch(base() + OCUPADOS_PATH)).status).toBe(503);
    expect((await fetch(base() + '/health')).status).toBe(200);
  });
  it('si el MCP está caído responde 503', async () => {
    start(() => Promise.reject(new Error('caído')));
    expect((await fetch(base() + OCUPADOS_PATH)).status).toBe(503);
  });
  it('si falla después de una descarga buena sirve los datos buenos y marca el fallo', async () => {
    let bueno = true;
    const good = fakeMcp(() => epaFixtures()).fetcher;
    start((url, init) => (bueno ? good(url, init) : Promise.reject(new Error('caído'))));
    expect((await fetch(base() + OCUPADOS_PATH)).status).toBe(200);
    bueno = false;
    const res = await fetch(base() + OCUPADOS_PATH);
    expect(res.status).toBe(200);
    expect((JSON.parse(String(res.headers.get('x-ipc-estado'))) as { fallo: boolean }).fallo).toBe(true);
    expect(((await res.json()) as { datos: unknown[] }).datos).toHaveLength(11);
  });
  it('solo atiende GET', async () => {
    start(fakeMcp(() => epaFixtures()).fetcher);
    expect((await fetch(base() + OCUPADOS_PATH, { method: 'POST' })).status).toBe(404);
  });
});

describe('script de la sección', () => {
  it('lo sirve la app, y la portada sin datos de salarios lo carga', async () => {
    start(fakeMcp(() => epaFixtures()).fetcher);
    const js = await fetch(base() + '/relaciones-areas.js');
    expect(js.status).toBe(200);
    expect(js.headers.get('content-type')).toContain('text/javascript');
    expect(await js.text()).toContain('data/ocupados-sector/espana.json');
  });
  it('la portada servida la carga (con o sin gráfico de salarios)', async () => {
    start(fakeMcp(() => epaFixtures()).fetcher);
    const html = await (await fetch(base() + '/')).text();
    expect(html).toContain('relaciones-areas.js');
    expect(html).not.toContain('seccion-relaciones');
  });
});
