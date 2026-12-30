import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LOCAL_PREFIX, SIN_CONEXION_PATH } from '../../src/offline.js';
import { createApp, PORTADA_CACHE_CONTROL } from '../../src/server.js';
import { fakeMcp } from '../fake.js';

// FACT-97: abierta por un host sin HTTPS (p. ej. `http://app:8080` dentro de la red de compose) no hay service worker
// ni `caches`. La portada sale entonces de la caché HTTP del navegador (copia vigente unos minutos, revalidada al
// recargar) y los datos de la copia en `localStorage` que guarda el respaldo de la página; el aviso sale igual.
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

const AVISO = '[data-testid=aviso-sin-conexion]';

/** La portada servida en JSDOM, sin `caches` (contexto no seguro), con el fetch real de Node hasta que se corta la red. */
async function portada(corte: { caida: boolean }, onLine = true) {
  const html = await (await fetch(`${base}/`)).text();
  const dom = new JSDOM(html, { url: `${base}/`, runScripts: 'outside-only' });
  const w = dom.window as unknown as Record<string, unknown> & { eval(s: string): void; document: Document; localStorage: Storage; navigator: Navigator };
  const red = (i: string, o?: RequestInit) => (corte.caida ? Promise.reject(new TypeError('Failed to fetch')) : fetch(new URL(i, base), o));
  Object.assign(w, { fetch: red, Response });
  Object.defineProperty(w.navigator, 'onLine', { get: () => onLine && !corte.caida });
  w.eval(await (await fetch(base + SIN_CONEXION_PATH)).text());
  return w;
}

describe('portada sin service worker', () => {
  it('la portada se puede guardar unos minutos en la caché del navegador y lleva su fecha', async () => {
    const r = await fetch(`${base}/`);
    expect(PORTADA_CACHE_CONTROL).toBe('private, max-age=300');
    expect(r.headers.get('cache-control')).toBe(PORTADA_CACHE_CONTROL);
    expect(Number.isNaN(Date.parse(String(r.headers.get('last-modified'))))).toBe(false);
  });

  it('sin red, los datos pedidos con red salen de localStorage iguales y la portada avisa', async () => {
    const corte = { caida: false };
    const w = await portada(corte);
    const pedir = w.fetch as (u: string) => Promise<Response>;
    const conRed = await (await pedir('/data/ipc-variacion-anual.json')).text();
    expect(w.localStorage.getItem(`${LOCAL_PREFIX}${base}/data/ipc-variacion-anual.json`)).toContain(JSON.stringify(conRed));
    expect(w.document.querySelector(AVISO)).toBeNull();
    corte.caida = true;
    expect(await (await pedir('/data/ipc-variacion-anual.json')).text()).toBe(conRed);
    expect(conRed.length).toBeGreaterThan(10);
    expect(w.document.querySelector(`main ${AVISO}`)?.textContent).toMatch(/^Sin conexión: mostrando datos guardados del \d+\/\d+\/\d{4}\.$/);
    await expect(pedir('/data/no-visto.json')).rejects.toThrow('Failed to fetch');
  });

  it('abierta sin red avisa al cargar; con red no', async () => {
    const sin = await portada({ caida: false }, false);
    expect(sin.document.querySelectorAll(AVISO)).toHaveLength(1);
    const con = await portada({ caida: false });
    expect(con.document.querySelector(AVISO)).toBeNull();
  });
});
