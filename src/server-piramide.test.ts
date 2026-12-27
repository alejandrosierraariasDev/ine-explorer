import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { fakeRes } from '../tests/fake-res.js';
import { poblacionFixtures } from '../tests/fake-poblacion.js';
import { createPiramideCache, createPiramideTerritorios } from './piramide-route.js';
import { PIRAMIDE_PATH } from './piramide.js';
import { createApp, routePiramide } from './server.js';

const servers: http.Server[] = [];
afterEach(() => servers.splice(0).forEach((s) => s.close()));

const req = (method: string, url: string): http.IncomingMessage => ({ method, url }) as http.IncomingMessage;

async function pedir(method: string, path: string): Promise<{ res: Response; calls: number }> {
  const fake = fakeMcp(poblacionFixtures);
  const app = createApp({ url: 'u', fetcher: fake.fetcher }, undefined, undefined, undefined, { piramide: createPiramideCache(0) }).listen(0);
  servers.push(app);
  const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`, { method });
  return { res, calls: fake.calls.length };
}

describe('routePiramide', () => {
  it('solo atiende GET a la ruta de la pirámide (con o sin consulta)', async () => {
    const c = { piramide: createPiramideCache(), piramideTerritorios: createPiramideTerritorios(), deadlineMs: 1000 };
    const opts = { url: 'u', fetcher: fakeMcp(poblacionFixtures).fetcher };
    expect(routePiramide(opts, c, req('POST', PIRAMIDE_PATH), fakeRes().res)).toBe(false);
    expect(routePiramide(opts, c, req('GET', '/data/otra.json'), fakeRes().res)).toBe(false);
    const { res, out } = fakeRes();
    expect(routePiramide(opts, c, req('GET', `${PIRAMIDE_PATH}?x=1`), res)).toBe(true);
    await vi.waitFor(() => expect(out.status).toBe(200));
  });
  it('usa el plazo que recibe', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const lento = { url: 'u', fetcher: () => new Promise<Response>(() => undefined) };
    const { res, out } = fakeRes();
    routePiramide(lento, { piramide: createPiramideCache(), piramideTerritorios: createPiramideTerritorios(), deadlineMs: 5 }, req('GET', PIRAMIDE_PATH), res);
    await vi.waitFor(() => expect(out.status).toBe(503));
    vi.restoreAllMocks();
  });
});

describe('la app y la pirámide', () => {
  it('GET sirve la pirámide', async () => {
    const { res } = await pedir('GET', PIRAMIDE_PATH);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { grupos: unknown[] }).grupos).toHaveLength(18);
  });
  it('sin caché propia, si el INE no da la población sirve la de las respuestas grabadas marcada como no actualizada', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('caído')) }).listen(0);
    servers.push(app);
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${PIRAMIDE_PATH}`);
    expect(res.status).toBe(200);
    expect((JSON.parse(String(res.headers.get('x-ipc-estado'))) as { fallo: boolean }).fallo).toBe(true);
    expect(((await res.json()) as { anios: number[] }).anios).toEqual([1971, 2026]);
    vi.restoreAllMocks();
  });
  it('POST no la sirve ni llama al INE', async () => {
    const { res, calls } = await pedir('POST', PIRAMIDE_PATH);
    expect(res.status).toBe(404);
    expect(calls).toBe(0);
  });
});
