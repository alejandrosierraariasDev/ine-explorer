import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createOcupadosCache } from './ocupados-route.js';
import { OCUPADOS_PATH } from './ocupados.js';
import { AREAS_SCRIPT } from './ocupados-page.js';
import { createApp } from './server.js';
import { fakeMcp } from '../tests/fake.js';
import { epaFixtures } from '../tests/fake-epa.js';

let app: Server | undefined;
const base = (): string => `http://127.0.0.1:${String((app?.address() as AddressInfo).port)}`;
const listen = (withCache: boolean): void => {
  const opts = { url: 'u', fetcher: fakeMcp(() => epaFixtures()).fetcher };
  app = (withCache ? createApp(opts, undefined, undefined, undefined, { ocupados: createOcupadosCache() }) : createApp(opts)).listen(0);
};

afterEach(() => {
  app?.close();
  app = undefined;
});

describe('ruta de la consulta ocupados-sector en la app', () => {
  it('GET sirve los datos, con la caché dada', async () => {
    listen(true);
    const res = await fetch(base() + OCUPADOS_PATH);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { datos: unknown[] }).datos).toHaveLength(11);
  });
  it('GET con parámetros también la sirve, con la caché por defecto', async () => {
    listen(false);
    const res = await fetch(`${base()}${OCUPADOS_PATH}?x=1`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { datos: unknown[] }).datos).toHaveLength(11);
  });
  it('POST a la consulta da 404', async () => {
    listen(true);
    const res = await fetch(base() + OCUPADOS_PATH, { method: 'POST' });
    expect(res.status).toBe(404);
    await res.text();
  });
});

describe('script de la sección en la app', () => {
  it('GET /relaciones-areas.js sirve el script como JavaScript', async () => {
    listen(true);
    const res = await fetch(`${base()}/relaciones-areas.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(await res.text()).toBe(AREAS_SCRIPT);
  });
});
