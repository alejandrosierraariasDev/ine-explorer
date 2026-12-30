import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { RESPALDO_SNIPPET, SW_CACHE } from './offline.js';

/** Respaldo de datos de la página (FACT-95): se ejecuta en un contexto aislado con `fetch` y `caches` de prueba. */
const ejecutar = vm.runInNewContext as (codigo: string, contexto: object) => unknown;
const O = 'https://x';

type Res = { id: string; status: number; clone: () => Res };
type Llamada = { input: unknown; init: unknown; esVentana: boolean };

const res = (id: string, status = 200): Res => {
  const r: Res = { id, status, clone: () => ({ ...r, id: `${id}-copia` }) };
  return r;
};

function ventana(red: (u: string) => Promise<Res>, o: { sinCaches?: boolean; putFalla?: boolean } = {}) {
  const store = new Map<string, Res>();
  const abiertas: string[] = [];
  const llamadas: Llamada[] = [];
  const consultas: Array<{ k: string; ignoreSearch: boolean }> = [];
  const caches = {
    open: (n: string) => {
      abiertas.push(n);
      const put = (k: string, r: Res) => (o.putFalla === true ? Promise.reject(new Error('lleno')) : Promise.resolve(store.set(k, r)).then(() => undefined));
      return Promise.resolve({ put });
    },
    match: (k: string, q?: { ignoreSearch?: boolean }) => {
      const ignoreSearch = q?.ignoreSearch === true;
      consultas.push({ k, ignoreSearch });
      const sin = (u: string) => u.split('?')[0];
      return Promise.resolve([...store].find(([s]) => (ignoreSearch ? sin(s) === sin(k) : s === k))?.[1]);
    },
  };
  const w: Record<string, unknown> = { location: { href: `${O}/carpeta/pagina.html`, origin: O } };
  const original = function (this: unknown, input: unknown, init?: unknown) {
    llamadas.push({ input, init, esVentana: this === w });
    const u = typeof input === 'string' ? input : (input as { url: string }).url;
    return red(u);
  };
  w.fetch = original;
  if (o.sinCaches !== true) w.caches = caches;
  w.window = w;
  ejecutar(RESPALDO_SNIPPET, { window: w, URL, String, Object, Promise });
  const pedir = (input: unknown, init?: unknown) => (w.fetch as (i: unknown, o?: unknown) => Promise<Res>)(input, init);
  return { w, original, store, abiertas, llamadas, consultas, pedir, caches };
}

const bien = (id: string) => () => Promise.resolve(res(id));
const sinRed = () => Promise.reject(new Error('offline'));

describe('respaldo de datos: con red', () => {
  it('pide a la red revalidando, guarda una copia de la respuesta 200 y la entrega', async () => {
    const v = ventana(bien('A'));
    expect((await v.pedir('data/x.json')).id).toBe('A');
    expect(v.llamadas).toEqual([{ input: 'data/x.json', init: { cache: 'no-cache' }, esVentana: true }]);
    expect(v.abiertas).toEqual([SW_CACHE]);
    expect(v.store.get(`${O}/carpeta/data/x.json`)?.id).toBe('A-copia');
  });

  it('respeta las opciones de la llamada y su propia política de caché', async () => {
    const v = ventana(bien('A'));
    await v.pedir(`${O}/a`, { cache: 'reload', headers: { h: '1' }, method: 'get' });
    expect(v.llamadas[0]?.init).toEqual({ cache: 'reload', headers: { h: '1' }, method: 'get' });
    expect(v.store.has(`${O}/a`)).toBe(true);
  });

  it('no guarda lo que no es 200, y si guardar falla entrega igual la respuesta', async () => {
    const v = ventana(() => Promise.resolve(res('E', 404)));
    expect((await v.pedir('/a')).status).toBe(404);
    expect(v.store.size).toBe(0);
    expect(v.abiertas).toEqual([]);
    const lleno = ventana(bien('B'), { putFalla: true });
    expect((await lleno.pedir('/b')).id).toBe('B');
  });

  it('la visita más reciente sustituye a la anterior', async () => {
    const datos = ['A', 'B'];
    let caida = false;
    const v = ventana(() => (caida ? sinRed() : Promise.resolve(res(datos.shift() ?? 'fin'))));
    await v.pedir('/d.json');
    await v.pedir('/d.json');
    caida = true;
    expect((await v.pedir('/d.json')).id).toBe('B-copia');
  });
});

describe('respaldo de datos: sin red', () => {
  it('da la copia de la misma URL; si no hay, la de la misma ruta; si tampoco, el error', async () => {
    let caida = false;
    const v = ventana((u) => (caida ? sinRed() : Promise.resolve(res(u))));
    await v.pedir('/d.json?a=1');
    caida = true;
    expect((await v.pedir('/d.json?a=1')).id).toBe('/d.json?a=1-copia');
    expect(v.consultas).toEqual([{ k: `${O}/d.json?a=1`, ignoreSearch: false }]);
    expect((await v.pedir('/d.json?b=2')).id).toBe('/d.json?a=1-copia');
    expect(v.consultas[2]).toEqual({ k: `${O}/d.json?b=2`, ignoreSearch: true });
    await expect(v.pedir('/otra.json')).rejects.toThrow('offline');
  });

  it('con 502 o 504 (la pasarela no alcanza la app) da la copia; sin copia, la respuesta del servidor', async () => {
    for (const status of [502, 504]) {
      let caida = false;
      const v = ventana(() => Promise.resolve(caida ? res('P', status) : res('A')));
      await v.pedir('/d.json');
      caida = true;
      expect((await v.pedir('/d.json')).id, String(status)).toBe('A-copia');
      const sinCopia = await v.pedir('/otra.json');
      expect([sinCopia.id, sinCopia.status]).toEqual(['P', status]);
    }
  });

  it('con otros errores del servidor (503, 500, 404) entrega su respuesta, no la copia', async () => {
    for (const status of [404, 500, 503]) {
      let caida = false;
      const v = ventana(() => Promise.resolve(caida ? res('S', status) : res('A')));
      await v.pedir('/d.json');
      caida = true;
      expect((await v.pedir('/d.json')).id, String(status)).toBe('S');
    }
  });

  it('acepta un objeto Request: usa su URL', async () => {
    let caida = false;
    const v = ventana(() => (caida ? sinRed() : Promise.resolve(res('R'))));
    await v.pedir({ url: `${O}/r.json` });
    caida = true;
    expect((await v.pedir({ url: `${O}/r.json` })).id).toBe('R-copia');
  });
});

describe('respaldo de datos: qué deja pasar sin tocar', () => {
  it('otros orígenes y otros métodos van a la red tal cual, sin copia', async () => {
    const v = ventana(bien('X'));
    await v.pedir('https://otro/a.json');
    await v.pedir('/p', { method: 'POST' });
    await v.pedir({ url: `${O}/q`, method: 'post' });
    expect(v.llamadas.map((l) => l.init)).toEqual([undefined, { method: 'POST' }, undefined]);
    expect(v.llamadas.every((l) => l.esVentana)).toBe(true);
    expect(v.store.size).toBe(0);
  });

  it('sin `caches` no envuelve fetch, y no lo envuelve dos veces', () => {
    const sin = ventana(bien('X'), { sinCaches: true });
    expect(sin.w.fetch).toBe(sin.original);
    const v = ventana(bien('X'));
    const envuelto = v.w.fetch;
    expect(envuelto).not.toBe(v.original);
    ejecutar(RESPALDO_SNIPPET, { window: v.w, URL, String, Object, Promise });
    expect(v.w.fetch).toBe(envuelto);
  });

  it('sin fetch no hace nada', () => {
    const w: Record<string, unknown> = { caches: {}, location: { href: `${O}/`, origin: O } };
    ejecutar(RESPALDO_SNIPPET, { window: w, URL, String, Object, Promise });
    expect(w.fetch).toBeUndefined();
    expect(w.__respaldoIne).toBeUndefined();
  });
});

function conDocumento(fecha: string | undefined, main = true) {
  const hijos: unknown[] = ['h'];
  const p: Record<string, unknown> = { attrs: {}, setAttribute(k: string, v: string) { (p.attrs as Record<string, string>)[k] = v; } };
  const m = { children: hijos, insertBefore: (n: unknown, ref: unknown) => { hijos.splice(ref === null ? hijos.length : hijos.indexOf(ref), 0, n); } };
  const document = { querySelector: (q: string) => (q === 'main' && main ? m : null), createElement: () => p };
  const v = ventana(sinRed);
  v.w.document = document;
  const r = { ...res('C'), headers: { get: (k: string) => (k === 'date' ? fecha : null) } };
  v.store.set(`${O}/carpeta/data/x.json`, r);
  return { v, p, hijos };
}

describe('respaldo de datos: aviso sin conexión', () => {
  it('al servir la copia guardada añade el aviso con la fecha de guardado, una sola vez', async () => {
    const { v, p, hijos } = conDocumento('Tue, 29 Dec 2026 10:00:00 GMT');
    await v.pedir('data/x.json');
    await v.pedir('data/x.json');
    expect(hijos).toHaveLength(2);
    expect(hijos[1]).toBe(p);
    expect(p.className).toBe('notice notice-offline');
    expect(p.attrs).toEqual({ role: 'status', 'data-testid': 'notice-offline' });
    expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 29/12/2026.');
  });

  it('con una fecha ilegible o ausente usa la de hoy; sin main no añade nada', async () => {
    const a = conDocumento('basura');
    await a.v.pedir('data/x.json');
    expect(String(a.p.textContent)).toMatch(/^Sin conexión: mostrando datos guardados del \d+\/\d+\/\d{4}\.$/);
    const b = conDocumento(undefined);
    await b.v.pedir('data/x.json');
    expect(String(b.p.textContent)).toContain('Sin conexión');
    const c = conDocumento('Tue, 29 Dec 2026 10:00:00 GMT', false);
    await c.v.pedir('data/x.json');
    expect(c.hijos).toHaveLength(1);
  });

  it('con una copia sin cabeceras no falla', async () => {
    const { v, p, hijos } = conDocumento('x');
    v.store.set(`${O}/carpeta/data/x.json`, res('D'));
    await v.pedir('data/x.json');
    expect(hijos[1]).toBe(p);
  });

  it('con red no hay aviso', async () => {
    const { v, hijos } = conDocumento('x');
    const v2 = ventana(bien('A'));
    v2.w.document = { querySelector: () => ({ children: hijos }) };
    await v2.pedir('data/x.json');
    expect(hijos).toHaveLength(1);
    expect(v.store.size).toBe(1);
  });
});

// FACT-106: abierta sin red (marca del worker en el documento o aviso ya puesto), la pasarela delante de la app sin la
// app detrás responde a los datos con 404 o 5xx: la página da la copia guardada si la hay, en vez del error.
describe('respaldo de datos: con la página abierta sin red', () => {
  const marca = 'meta[name="ine-sin-conexion"]';
  function conError(status: number, abierta: 'marca' | 'aviso' | 'no') {
    let caida = false;
    const v = ventana(() => Promise.resolve(caida ? res('S', status) : res('A')));
    const consultas: string[] = [];
    v.w.document = { querySelector: (q: string) => (consultas.push(q), abierta === 'marca' && q === marca ? {} : null) };
    return { v, consultas, caer: () => { caida = true; if (abierta === 'aviso') v.w.__avisoIne = 1; } };
  }

  it('con la marca del worker, un 404 o un 5xx de datos da la copia guardada', async () => {
    for (const status of [404, 500, 503]) {
      const { v, consultas, caer } = conError(status, 'marca');
      await v.pedir('/d.json');
      caer();
      expect((await v.pedir('/d.json')).id, String(status)).toBe('A-copia');
      expect(consultas).toContain(marca);
    }
  });

  it('con el aviso ya puesto (sondeo sin red), un 404 de datos da la copia guardada', async () => {
    const { v, caer } = conError(404, 'aviso');
    await v.pedir('/d.json');
    caer();
    expect((await v.pedir('/d.json')).id).toBe('A-copia');
  });

  it('sin marca ni aviso, un 404 de datos llega tal cual; abierta sin red y sin copia, también', async () => {
    const { v, caer } = conError(404, 'no');
    await v.pedir('/d.json');
    caer();
    expect((await v.pedir('/d.json')).id).toBe('S');
    const m = conError(404, 'marca');
    m.caer();
    const r = await m.v.pedir('/otra.json');
    expect([r.id, r.status]).toEqual(['S', 404]);
  });
});
