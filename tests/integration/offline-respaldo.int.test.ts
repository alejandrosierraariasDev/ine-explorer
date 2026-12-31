import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REGISTRO_SNIPPET, RESPALDO_HEAD, RESPALDO_SNIPPET, SW_CACHE } from '../../src/offline.js';
import { createApp } from '../../src/server.js';
import { fakeMcp } from '../fake.js';

// FACT-95: la app servida lleva el respaldo de datos al principio de la portada (explore.js), «Relaciones» (su <head>) y
// «Explorador» (explorador.js); el worker solo atiende documentos y recursos. Con el respaldo de la página servida, un
// fichero de datos pedido con red se vuelve a obtener igual sin red.
let app: Server;
let base: string;

beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp().fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}, 10000);

afterAll(() => {
  app.close();
});

const texto = async (p: string): Promise<string> => (await fetch(base + p)).text();

/** Ventana mínima con el fetch real de Node (hasta que se corta la red) y una caché en memoria. */
function ventana(corte: { caida: boolean }) {
  const store = new Map<string, Response>();
  const caches = {
    open: () => Promise.resolve({ put: (k: string, r: Response) => Promise.resolve(store.set(k, r)).then(() => undefined) }),
    match: (k: string) => Promise.resolve(store.get(k)?.clone()),
  };
  const red = (i: string, o?: RequestInit) => (corte.caida ? Promise.reject(new TypeError('Failed to fetch')) : fetch(new URL(i, base), o));
  const dom = new JSDOM('<!doctype html><html></html>', { url: `${base}/relaciones`, runScripts: 'outside-only' });
  const w = dom.window as unknown as Record<string, unknown> & { eval(s: string): void };
  Object.assign(w, { fetch: red, caches });
  return { w, store };
}

describe('respaldo de datos en la app servida', () => {
  it('las tres páginas lo llevan antes de pedir datos y el worker no atiende las peticiones de datos', async () => {
    expect((await texto('/explore.js')).startsWith(`${RESPALDO_SNIPPET}\n`)).toBe(true);
    expect((await texto('/explorador.js')).startsWith(`${RESPALDO_SNIPPET}\n`)).toBe(true);
    expect(await texto('/relaciones')).toContain(`<head>${RESPALDO_HEAD}`);
    expect(await texto('/sw.js')).toContain('!q.destination');
  });

  it('sin red, el script de «Relaciones» da los mismos datos que con red', async () => {
    const html = await texto('/relaciones');
    const script = /<head><script>(.*?)<\/script>/.exec(html)?.[1] ?? '';
    const corte = { caida: false };
    const v = ventana(corte);
    v.w.eval(script);
    const pedir = v.w.fetch as (u: string) => Promise<Response>;
    const conRed = await (await pedir('/data/ipc-variacion-anual.json')).text();
    corte.caida = true;
    expect(await (await pedir('/data/ipc-variacion-anual.json')).text()).toBe(conRed);
    expect(conRed.length).toBeGreaterThan(10);
    await expect(pedir('/data/no-visto.json')).rejects.toThrow('Failed to fetch');
  });

  it('la página servida guarda su propio documento y sus scripts sin esperar al worker, aunque este no llegue a estar listo', async () => {
    const corte = { caida: false };
    const v = ventana(corte);
    const nombres: string[] = [];
    const caches = v.w.caches as { open: () => Promise<unknown> };
    Object.assign(v.w, { caches: { ...caches, open: (n: string) => (nombres.push(n), caches.open()) } });
    Object.defineProperty(v.w.navigator, 'serviceWorker', { value: { register: () => new Promise(() => undefined), ready: new Promise(() => undefined) } });
    // JSDOM no lleva la lista de recursos cargados del navegador: la portada solo ha cargado su script.
    Object.defineProperty(v.w.performance, 'getEntriesByType', { value: () => [{ name: `${base}/explore.js`, initiatorType: 'script' }] });
    v.w.eval(RESPALDO_SNIPPET);
    v.w.eval(REGISTRO_SNIPPET);
    await expect.poll(() => v.store.has(`${base}/relaciones`)).toBe(true);
    expect(nombres).toEqual([SW_CACHE]);
    await expect.poll(() => v.store.has(`${base}/explore.js`)).toBe(true);
    expect(await v.store.get(`${base}/relaciones`)?.text()).toBe(await texto('/relaciones'));
    expect((v.w.localStorage as Storage).getItem('ine-guardado')).toBeNull();
  });
});
