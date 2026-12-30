import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { LOCAL_PREFIX, RESPALDO_SNIPPET } from './offline.js';

/**
 * FACT-97: respaldo de datos sin `caches` (contexto no seguro, p. ej. `http://app:8080`, sin service worker): las
 * copias van a `localStorage` y, si la página se abre sin red, el aviso lleva la fecha del documento guardado.
 */
const ejecutar = vm.runInNewContext as (codigo: string, contexto: object) => unknown;
/** Origen de prueba: el snippet no distingue el protocolo; lo que cuenta aquí es que no hay `caches`. */
const O = 'https://app.test';
const K = `${O}/carpeta/data/x.json`;
const FECHA = 'Tue, 29 Dec 2026 10:00:00 GMT';

type Red = (u: string) => Promise<Response>;
const json = (cuerpo: string, status = 200, headers: Record<string, string> = { 'content-type': 'application/json', date: FECHA }): Promise<Response> =>
  Promise.resolve(new Response(cuerpo, { status, headers }));
const sinRed = (): Promise<Response> => Promise.reject(new Error('offline'));

function almacen(o: { llena?: boolean } = {}) {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (o.llena === true) throw new Error('QuotaExceededError');
      m.set(k, v);
    },
  };
}

function documento(o: { main?: boolean; cargando?: boolean; lastModified?: string } = {}) {
  const hijos: unknown[] = ['h'];
  const p: Record<string, unknown> = { attrs: {}, setAttribute(k: string, v: string) { (p.attrs as Record<string, string>)[k] = v; } };
  const m = { children: hijos, insertBefore: (n: unknown, ref: unknown) => { hijos.splice(ref === null ? hijos.length : hijos.indexOf(ref), 0, n); } };
  const oyentes: Array<[string, () => void]> = [];
  const d = {
    readyState: o.cargando === true ? 'loading' : 'complete',
    lastModified: o.lastModified ?? '12/28/2026 09:30:00',
    querySelector: (q: string) => (q === 'main' && o.main !== false ? m : null),
    createElement: () => p,
    addEventListener: (t: string, g: () => void) => oyentes.push([t, g]),
  };
  return { d, p, hijos, oyentes };
}

function ventana(red: Red, extra: Record<string, unknown> = {}) {
  let llamadas = 0;
  const original = (u: string) => {
    llamadas++;
    return red(u);
  };
  const w: Record<string, unknown> = { location: { href: `${O}/carpeta/pagina.html`, origin: O }, fetch: original, Response, ...extra };
  w.window = w;
  ejecutar(RESPALDO_SNIPPET, { window: w, URL, String, Object, Promise, JSON });
  const pedir = (u: string) => (w.fetch as (i: string) => Promise<Response>)(u);
  return { w, original, pedir, llamadas: () => llamadas };
}

describe('respaldo en localStorage: con red', () => {
  it('guarda el cuerpo y las cabeceras de la respuesta 200 con la URL y con la ruta, y entrega la respuesta', async () => {
    const s = almacen();
    const v = ventana(() => json('{"a":1}'), { localStorage: s });
    expect(v.w.fetch).not.toBe(v.original);
    const r = await v.pedir('data/x.json?t=1');
    expect(await r.text()).toBe('{"a":1}');
    const copia = JSON.stringify({ b: '{"a":1}', h: { 'content-type': 'application/json', date: FECHA } });
    expect([...s.m]).toEqual([[`${LOCAL_PREFIX}${K}?t=1`, copia], [`${LOCAL_PREFIX}${K}`, copia]]);
    expect(LOCAL_PREFIX).toBe('ine-respaldo:');
  });

  it('no guarda lo que no es 200; sin cabeceras guarda solo el cuerpo; si el almacén está lleno entrega igual', async () => {
    const s = almacen();
    expect((await ventana(() => json('x', 404), { localStorage: s }).pedir('data/x.json')).status).toBe(404);
    expect(s.m.size).toBe(0);
    await ventana(() => Promise.resolve(new Response(new Uint8Array([79, 75]))), { localStorage: s }).pedir('data/x.json');
    expect(s.m.get(`${LOCAL_PREFIX}${K}`)).toBe(JSON.stringify({ b: 'OK', h: {} }));
    const lleno = ventana(() => json('{"b":2}'), { localStorage: almacen({ llena: true }) });
    expect(await (await lleno.pedir('data/x.json')).text()).toBe('{"b":2}');
  });

  it('sin localStorage, o si leerlo falla, no envuelve fetch', () => {
    const nulo = ventana(sinRed, { localStorage: null });
    expect(nulo.w.fetch).toBe(nulo.original);
    const w: Record<string, unknown> = { location: { href: `${O}/`, origin: O }, fetch: sinRed };
    Object.defineProperty(w, 'localStorage', { get: () => { throw new Error('SecurityError'); } });
    ejecutar(RESPALDO_SNIPPET, { window: w, URL, String, Object, Promise });
    expect(w.fetch).toBe(sinRed);
    expect(w.__respaldoIne).toBeUndefined();
  });
});

describe('respaldo en localStorage: sin red', () => {
  it('da la copia de la misma URL o, si no hay, la de la misma ruta, con sus cabeceras y el aviso; si no hay ninguna, el error', async () => {
    const s = almacen();
    const { d, p, hijos } = documento();
    let caida = false;
    const v = ventana((u) => (caida ? sinRed() : json(`{"u":"${u}"}`)), { localStorage: s, document: d });
    await v.pedir('data/x.json?a=1');
    await v.pedir('data/x.json?a=2');
    caida = true;
    const r = await v.pedir('data/x.json?a=1');
    expect([r.status, r.headers.get('content-type'), r.headers.get('date'), await r.text()]).toEqual([200, 'application/json', FECHA, '{"u":"data/x.json?a=1"}']);
    expect(await (await v.pedir('data/x.json?b=3')).text()).toBe('{"u":"data/x.json?a=2"}');
    expect(hijos).toEqual(['h', p]);
    expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 29/12/2026.');
    await expect(v.pedir('data/otra.json')).rejects.toThrow('offline');
  });

  it('una copia estropeada no se entrega', async () => {
    const s = almacen();
    s.m.set(`${LOCAL_PREFIX}${K}`, '{roto');
    await expect(ventana(sinRed, { localStorage: s }).pedir('data/x.json')).rejects.toThrow();
  });
});

describe('respaldo en localStorage: página abierta sin red', () => {
  it('pone el aviso con la fecha del documento guardado, sin esperar a ningún dato', () => {
    const { d, p, hijos } = documento();
    const v = ventana(sinRed, { localStorage: almacen(), document: d, navigator: { onLine: false } });
    expect(hijos).toEqual(['h', p]);
    expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 28/12/2026.');
    expect(v.llamadas()).toBe(0);
  });

  it('si el documento aún se está leyendo, espera a DOMContentLoaded', () => {
    const { d, p, hijos, oyentes } = documento({ cargando: true });
    ventana(sinRed, { localStorage: almacen(), document: d, navigator: { onLine: false } });
    expect(hijos).toEqual(['h']);
    expect(oyentes.map(([t]) => t)).toEqual(['DOMContentLoaded']);
    oyentes[0]?.[1]();
    expect(hijos).toEqual(['h', p]);
  });

  it('con red, sin navigator o sin documento no pone el aviso', () => {
    const a = documento();
    ventana(sinRed, { localStorage: almacen(), document: a.d, navigator: { onLine: true } });
    ventana(sinRed, { localStorage: almacen(), document: a.d });
    expect(a.hijos).toEqual(['h']);
    expect(() => ventana(sinRed, { localStorage: almacen(), navigator: { onLine: false } })).not.toThrow();
    const b = documento();
    ventana(sinRed, { caches: {}, localStorage: almacen(), document: b.d, navigator: { onLine: true } });
    expect(b.hijos).toEqual(['h']);
  });

  it('con caches (service worker) y abierta sin red también pone el aviso, una sola vez (FACT-106)', async () => {
    const b = documento();
    const v = ventana(sinRed, { caches: { match: () => Promise.resolve(new Response('{}', { headers: { date: FECHA } })) }, document: b.d, navigator: { onLine: false } });
    expect(b.hijos).toEqual(['h', b.p]);
    expect(b.p.attrs).toEqual({ role: 'status', 'data-testid': 'notice-offline' });
    expect(b.p.textContent).toBe('Sin conexión: mostrando datos guardados del 28/12/2026.');
    expect(v.llamadas()).toBe(0);
    await v.pedir('data/x.json');
    expect(b.hijos).toEqual(['h', b.p]);
  });
});
