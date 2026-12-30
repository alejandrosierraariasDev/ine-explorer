import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { MARCA_SIN_RED, MARCA_SIN_RED_HTML, RESPALDO_SNIPPET, SONDEO, SW_SCRIPT } from './offline.js';

/**
 * FACT-106: el aviso de falta de conexión sale al abrir una pantalla sin red desde la copia guardada. El worker marca el
 * documento que sirve de su copia porque la red ha fallado, y el respaldo de la página pone el aviso al ver la marca,
 * diga lo que diga `navigator.onLine` y aunque la página no pida datos.
 */
const ejecutar = vm.runInNewContext as (codigo: string, contexto: object) => unknown;
const O = 'https://x';
const FECHA = 'Tue, 29 Dec 2026 10:00:00 GMT';
const HTML = '<!doctype html><html><head><title>t</title></head><body><main></main></body></html>';

/** Deja que el worker acabe de guardar la copia (lo hace en segundo plano). */
const vaciar = (): Promise<void> => new Promise((f) => setTimeout(f, 0));

type Pedido = { url: string; method: string; destination: string; mode?: string };

function worker(red: () => Promise<Response>) {
  const store = new Map<string, Response>();
  const oyentes = new Map<string, (e: unknown) => void>();
  const self = {
    location: { origin: O },
    addEventListener: (t: string, l: (e: unknown) => void) => {
      oyentes.set(t, l);
    },
    skipWaiting: () => undefined,
  };
  const caches = {
    open: () =>
      Promise.resolve({
        put: (q: { url: string }, r: Response) => {
          store.set(q.url, r);
          return Promise.resolve();
        },
      }),
    match: (q: { url: string }) => Promise.resolve(store.get(q.url)?.clone()),
  };
  ejecutar(SW_SCRIPT, { self, caches, fetch: red, URL, Promise, Array, Request, Headers, Response });
  const pedir = (q: Pedido): Promise<Response> | undefined => {
    let out: Promise<Response> | undefined;
    oyentes.get('fetch')?.({ request: q, respondWith: (p: Promise<Response>) => (out = p) });
    return out;
  };
  return { store, pedir };
}

const documento = (url: string, mode = 'navigate'): Pedido => ({ url, method: 'GET', destination: 'document', mode });
/** Respuesta del propio origen (de tipo «basic», como la da el navegador), la única que el worker guarda. */
function pagina(cuerpo = HTML, fecha: string | null = FECHA): Response {
  const r = new Response(cuerpo, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': String(cuerpo.length), ...(fecha === null ? {} : { date: fecha }) } });
  return Object.defineProperty(r, 'type', { value: 'basic' });
}

describe('worker: documento servido sin red desde la copia', () => {
  it('la marca es una etiqueta meta con su nombre y el hueco de la fecha', () => {
    expect(MARCA_SIN_RED).toBe('ine-sin-conexion');
    expect(MARCA_SIN_RED_HTML).toBe('<meta name="ine-sin-conexion" content="#">');
  });

  it('al navegar sin red sirve la copia con la marca y la fecha de la copia al principio del <head>', async () => {
    let caida = false;
    const w = worker(() => (caida ? Promise.reject(new Error('offline')) : Promise.resolve(pagina())));
    expect(await (await w.pedir(documento(`${O}/calor.html`)))?.text()).toBe(HTML);
    await vaciar();
    caida = true;
    const r = (await w.pedir(documento(`${O}/calor.html`))) as Response;
    expect(await r.text()).toBe(HTML.replace('<head>', `<head><meta name="ine-sin-conexion" content="${FECHA}">`));
    expect([r.status, r.headers.get('content-type'), r.headers.get('content-length'), r.headers.get('date')]).toEqual([200, 'text/html; charset=utf-8', null, FECHA]);
  });

  it('sin fecha en la copia, la marca va sin fecha', async () => {
    let caida = false;
    const w = worker(() => (caida ? Promise.reject(new Error('offline')) : Promise.resolve(pagina(HTML, null))));
    await w.pedir(documento(`${O}/`));
    await vaciar();
    caida = true;
    expect(await (await w.pedir(documento(`${O}/`)))?.text()).toContain('<head><meta name="ine-sin-conexion" content="">');
  });

  it('no marca lo que no es una navegación, ni sin red ni con el servidor respondiendo con error', async () => {
    let estado: 'bien' | 'caida' | 'error' = 'bien';
    const red = (): Promise<Response> => {
      if (estado === 'caida') return Promise.reject(new Error('offline'));
      return Promise.resolve(estado === 'error' ? new Response('x', { status: 404 }) : pagina());
    };
    const w = worker(red);
    await w.pedir(documento(`${O}/a.html`));
    await w.pedir({ url: `${O}/a.js`, method: 'GET', destination: 'script' });
    await vaciar();
    estado = 'caida';
    expect(await (await w.pedir({ url: `${O}/a.js`, method: 'GET', destination: 'script' }))?.text()).toBe(HTML);
    expect(await (await w.pedir(documento(`${O}/a.html`, 'same-origin')))?.text()).toBe(HTML);
    estado = 'error';
    expect(await (await w.pedir({ url: `${O}/a.js`, method: 'GET', destination: 'script' }))?.text()).toBe(HTML);
  });

});

describe('worker: documento con el servidor respondiendo con error', () => {
  it('marca la copia que sirve porque el servidor no la da (404 o 5xx: la pasarela sin la app detrás)', async () => {
    const marcada = HTML.replace('<head>', `<head><meta name="ine-sin-conexion" content="${FECHA}">`);
    for (const status of [400, 404, 499, 500, 502, 503, 504]) {
      let caido = false;
      const w = worker(() => Promise.resolve(caido ? new Response('x', { status }) : pagina()));
      await w.pedir(documento(`${O}/ipc.html`));
      await vaciar();
      caido = true;
      expect(await (await w.pedir(documento(`${O}/ipc.html`)))?.text(), String(status)).toBe(marcada);
    }
  });

  it('con un error y sin copia entrega la respuesta del servidor tal cual', async () => {
    for (const status of [404, 502]) {
      const w = worker(() => Promise.resolve(new Response('error', { status })));
      const r = (await w.pedir(documento(`${O}/otra.html`))) as Response;
      expect([r.status, await r.text()]).toEqual([status, 'error']);
    }
  });

  it('con la red bien no marca nada', async () => {
    const w = worker(() => Promise.resolve(pagina()));
    expect(await (await w.pedir(documento(`${O}/`)))?.text()).toBe(HTML);
  });
});

/** Documento mínimo con su `<main>`, la marca del worker (o no) y quien escucha que acaba de leerse. */
function doc(o: { marca?: string | null; cargando?: boolean } = {}) {
  const hijos: unknown[] = ['nav'];
  const p: Record<string, unknown> = { attrs: {}, setAttribute(k: string, v: string) { (p.attrs as Record<string, string>)[k] = v; } };
  const main = {
    children: hijos,
    insertBefore: (n: unknown, ref: unknown) => {
      hijos.splice(ref === null ? hijos.length : hijos.indexOf(ref), 0, n);
    },
  };
  const meta = o.marca === undefined || o.marca === null ? null : { getAttribute: (k: string) => (k === 'content' ? o.marca : null) };
  const oyentes: Array<() => void> = [];
  const consultas: string[] = [];
  const d = {
    readyState: o.cargando === true ? 'loading' : 'interactive',
    lastModified: '12/28/2026 09:30:00',
    querySelector: (q: string) => {
      consultas.push(q);
      if (q === 'main') return main;
      return q === `meta[name="${MARCA_SIN_RED}"]` ? meta : null;
    },
    createElement: () => p,
    addEventListener: (_t: string, g: () => void) => {
      oyentes.push(g);
    },
  };
  return { d, p, hijos, oyentes, consultas };
}

function abrir(d: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const w: Record<string, unknown> = { location: { href: `${O}/calor.html`, origin: O }, fetch: () => Promise.reject(new Error('offline')), caches: { match: () => Promise.resolve(undefined) }, document: d, navigator: { onLine: true }, ...extra };
  w.window = w;
  ejecutar(RESPALDO_SNIPPET, { window: w, URL, String, Object, Promise, JSON });
  return w;
}

describe('respaldo de la página: abierta sin red desde la copia del worker', () => {
  it('con la marca pone el aviso con la fecha de la copia, aunque el navegador diga que hay red', () => {
    const { d, p, hijos, consultas } = doc({ marca: FECHA });
    abrir(d);
    expect(consultas).toContain('meta[name="ine-sin-conexion"]');
    expect(hijos).toEqual(['nav', p]);
    expect(p.attrs).toEqual({ role: 'status', 'data-testid': 'notice-offline' });
    expect(p.className).toBe('notice notice-offline');
    expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 29/12/2026.');
  });

  it('con la marca sin fecha usa la del documento', () => {
    const { d, p } = doc({ marca: '' });
    abrir(d);
    expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 28/12/2026.');
  });

  it('si el documento aún se lee, mira la marca al acabar de leerse', () => {
    const { d, p, hijos, oyentes } = doc({ marca: FECHA, cargando: true });
    abrir(d);
    expect(hijos).toEqual(['nav']);
    expect(oyentes).toHaveLength(1);
    oyentes[0]?.();
    expect(hijos).toEqual(['nav', p]);
  });

  it('sin marca y con red no pone ningún aviso; sin navigator tampoco', () => {
    const a = doc();
    abrir(a.d);
    expect(a.hijos).toEqual(['nav']);
    const b = doc();
    abrir(b.d, { navigator: undefined });
    expect(b.hijos).toEqual(['nav']);
  });

  it('sin marca y con el navegador sin red pone el aviso con la fecha del documento', () => {
    const { d, p, hijos } = doc();
    abrir(d, { navigator: { onLine: false } });
    expect(hijos).toEqual(['nav', p]);
    expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 28/12/2026.');
  });
});

/** Ventana con la entrada de navegación del documento (`transferSize`) y una red que se puede mirar. */
function conNavegacion(d: unknown, entradas: unknown[], red: () => Promise<Response>) {
  const pedidos: unknown[][] = [];
  const fetch = (...a: unknown[]) => {
    pedidos.push(a);
    return red();
  };
  abrir(d, { fetch, performance: { getEntriesByType: (t: string) => (t === 'navigation' ? entradas : []) } });
  return pedidos;
}

describe('respaldo de la página: abierta sin red desde la caché HTTP del navegador (sin worker)', () => {
  it('documento que no ha pasado por la red: sondea la red sin caché y, si falla, pone el aviso con la fecha del documento', async () => {
    const { d, p, hijos } = doc();
    const pedidos = conNavegacion(d, [{ transferSize: 0 }], () => Promise.reject(new Error('offline')));
    expect(pedidos).toEqual([[`${O}/favicon.svg`, { cache: 'no-store' }]]);
    expect(hijos).toEqual(['nav']);
    await vaciar();
    expect(hijos).toEqual(['nav', p]);
    expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 28/12/2026.');
  });

  it('si el sondeo da el icono hay red: sin aviso', async () => {
    for (const status of [200, 299]) {
      const { d, hijos } = doc();
      const pedidos = conNavegacion(d, [{ transferSize: 0 }], () => Promise.resolve(new Response('', { status })));
      await vaciar();
      expect(pedidos).toHaveLength(1);
      expect(hijos, String(status)).toEqual(['nav']);
    }
  });

  it('si el sondeo no da el icono (la pasarela sin la app detrás responde 404 o 5xx) pone el aviso', async () => {
    for (const status of [300, 404, 500, 502, 503, 504]) {
      const { d, p, hijos } = doc();
      conNavegacion(d, [{ transferSize: 0 }], () => Promise.resolve(new Response('', { status })));
      await vaciar();
      expect(hijos, String(status)).toEqual(['nav', p]);
      expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 28/12/2026.');
    }
  });

});

describe('respaldo de la página: cuándo no sondea la red', () => {
  it('documento llegado por la red, sin entrada de navegación o sin performance: no sondea', async () => {
    const a = doc();
    expect(conNavegacion(a.d, [{ transferSize: 1200 }], () => Promise.reject(new Error('offline')))).toEqual([]);
    const b = doc();
    expect(conNavegacion(b.d, [], () => Promise.reject(new Error('offline')))).toEqual([]);
    const c = doc();
    abrir(c.d, { performance: {} });
    await vaciar();
    expect([a.hijos, b.hijos, c.hijos]).toEqual([['nav'], ['nav'], ['nav']]);
  });

  it('con la marca del worker no sondea: el aviso ya sale con la fecha de la copia', () => {
    const { d, p, hijos } = doc({ marca: FECHA });
    expect(conNavegacion(d, [{ transferSize: 0 }], () => Promise.reject(new Error('offline')))).toEqual([]);
    expect(hijos).toEqual(['nav', p]);
    expect(p.textContent).toBe('Sin conexión: mostrando datos guardados del 29/12/2026.');
  });

  it('el recurso del sondeo es el icono, relativo a la página', () => {
    expect(SONDEO).toBe('favicon.svg');
  });
});
