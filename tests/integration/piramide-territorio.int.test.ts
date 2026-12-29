import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Piramide } from '../../src/piramide.js';
import { createApp } from '../../src/server.js';
import { fakeMcp } from '../fake.js';
import { ccaaFixtures, ETIQUETAS_QUINQUENALES, valorCcaa } from '../fake-poblacion.js';

// FACT-79: la consulta «piramide» de una comunidad autónoma y de unos años concretos, servida por la app de verdad.
let app: Server;
const base = (): string => `http://127.0.0.1:${(app.address() as AddressInfo).port}`;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

const start = (datos = ccaaFixtures): ReturnType<typeof fakeMcp> => {
  const fake = fakeMcp(datos);
  app = createApp({ url: 'u', fetcher: fake.fetcher }).listen(0);
  return fake;
};

describe('consulta piramide de un territorio', () => {
  it('Galicia con sus años por defecto: sus 21 grupos, el nombre del territorio y todos los años disponibles', async () => {
    const fake = start();
    const res = await fetch(`${base()}/data/piramide/galicia.json`);
    const body = (await res.json()) as Piramide;
    expect(res.status).toBe(200);
    expect(body.territorio).toBe('Galicia');
    expect(body.anios).toEqual([2002, 2025]);
    expect(body.anios_disponibles).toHaveLength(24);
    expect(body.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_QUINQUENALES);
    expect(body.grupos[1]).toEqual({ grupo: '5-9', hombres: [valorCcaa(1, 0, 2002), valorCcaa(1, 0, 2025)], mujeres: [valorCcaa(1, 1, 2002), valorCcaa(1, 1, 2025)] });
    expect(JSON.stringify(fake.args)).toContain('30:902');
    expect(JSON.stringify(fake.args)).not.toContain('30:901');
  });
  it('con dos años pedidos sirve esos años con los mismos grupos y los dos sexos', async () => {
    start();
    const body = (await (await fetch(`${base()}/data/piramide/galicia.json?anio1=2010&anio2=2020`)).json()) as Piramide;
    expect(body.anios).toEqual([2010, 2020]);
    expect(body.grupos).toHaveLength(21);
    expect(body.grupos[2]).toEqual({ grupo: '10-14', hombres: [valorCcaa(2, 0, 2010), valorCcaa(2, 0, 2020)], mujeres: [valorCcaa(2, 1, 2010), valorCcaa(2, 1, 2020)] });
  });
  it('un año sin datos, dos años iguales o una comunidad que la tabla no trae (y sin años grabados) dan 503', async () => {
    start();
    expect((await fetch(`${base()}/data/piramide/galicia.json?anio1=1999&anio2=2020`)).status).toBe(503);
    expect((await fetch(`${base()}/data/piramide/galicia.json?anio1=2010&anio2=2010`)).status).toBe(503);
    expect((await fetch(`${base()}/data/piramide/madrid.json?anio1=2010&anio2=2020`)).status).toBe(503);
  });
  it('una comunidad que el INE no da se sirve con su pirámide grabada, marcada como no actualizada (FACT-94)', async () => {
    start();
    const res = await fetch(`${base()}/data/piramide/madrid.json`);
    const body = (await res.json()) as Piramide;
    expect([res.status, body.territorio, body.anios, body.anios_disponibles]).toEqual([200, 'Madrid', [1971, 2026], [1971, 1991, 2011, 2026]]);
    expect(JSON.parse(String(res.headers.get('x-ipc-estado')))).toMatchObject({ fallo: true });
  });
  it('un territorio desconocido o años a medias no los atiende la consulta', async () => {
    start();
    expect((await fetch(`${base()}/data/piramide/atlantida.json`)).status).toBe(404);
    expect((await fetch(`${base()}/data/piramide/galicia.json?anio1=2010`)).status).toBe(404);
  });
  it('si falla el INE para el territorio: sus años grabados se sirven con su pirámide grabada y los demás dan 503', async () => {
    app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('caído')) }).listen(0);
    const grabada = await fetch(`${base()}/data/piramide/galicia.json?anio1=1991&anio2=2011`);
    expect([grabada.status, ((await grabada.json()) as Piramide).anios]).toEqual([200, [1991, 2011]]);
    expect((await fetch(`${base()}/data/piramide/galicia.json?anio1=2010&anio2=2020`)).status).toBe(503);
  });
});
