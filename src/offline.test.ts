import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { createApp } from './server.js';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { FONT_FILES } from './render.js';
import { REGISTRO_SNIPPET, RESPALDO_HEAD, RESPALDO_SNIPPET, SW_CACHE, SW_PAGINAS, SW_PATH, SW_SCRIPT } from './offline.js';
import { CLIENT_SCRIPT } from './relaciones-view.js';
import { EXPLORADOR_SCRIPT } from './explorador-page.js';
import { EXPLORADOR_HTML } from './explorador-page.js';
import { EXPLORE } from './fonts.js';
import { RELACIONES_HTML } from './relaciones-page.js';

type Listener = (e: unknown) => void;
type Res = { status: number; type: string; ok: boolean; clone: () => Res; id: string };
type Red = (url: string) => Promise<Res>;

/** Ejecuta un script publicado en un contexto aislado de Node (el worker y el registro no tocan el DOM). */
const ejecutar = vm.runInNewContext as (codigo: string, contexto: object) => unknown;
const O = 'https://x';

const res = (id: string, status = 200): Res => {
  const r: Res = { id, status, type: 'basic', ok: status >= 200 && status < 300, clone: () => r };
  return r;
};
const responde = (id: string, status = 200): Red => () => Promise.resolve(res(id, status));
const sinRed = (): Promise<Res> => Promise.reject(new Error('offline'));
/** Deja correr las promesas pendientes (lo que el worker hace en segundo plano, sin `waitUntil`). */
const vaciar = (): Promise<void> => new Promise((f) => setTimeout(f, 0));
/** Red que sirve `dar(url)` hasta que `caida()` diga que se ha cortado. */
const conCorte = (caida: () => boolean, dar: (u: string) => Res): Red => (u) => (caida() ? sinRed() : Promise.resolve(dar(u)));

function cachesDe(store: Map<string, Res>, puts: string[]) {
  const keyOf = (r: unknown, ignoreSearch = false): string => {
    const u = new URL(typeof r === 'string' ? r : (r as { url: string }).url);
    return ignoreSearch ? u.origin + u.pathname : u.href;
  };
  return {
    open: (nombre: string) => {
      puts.push(nombre);
      return Promise.resolve({
        put: (req: unknown, r: Res) => {
          store.set(keyOf(req), r);
          return Promise.resolve();
        },
      });
    },
    match: (req: unknown, o?: { ignoreSearch?: boolean }) => {
      const k = keyOf(req, o?.ignoreSearch);
      return Promise.resolve([...store].find(([s]) => (o?.ignoreSearch ? keyOf(s, true) : s) === k)?.[1]);
    },
  };
}

function entorno(red: Red) {
  const store = new Map<string, Res>();
  const listeners = new Map<string, Listener>();
  const puts: string[] = [];
  const claimed: boolean[] = [];
  const skipped: boolean[] = [];
  const llamadas: unknown[] = [];
  const self = {
    location: { origin: O },
    registration: { scope: `${O}/sub/` },
    addEventListener: (t: string, l: Listener) => {
      listeners.set(t, l);
    },
    skipWaiting: () => {
      skipped.push(true);
    },
    clients: {
      claim: () => {
        claimed.push(true);
        return Promise.resolve();
      },
    },
  };
  const fetch = (r: unknown, init?: unknown) => {
    llamadas.push(init);
    return red(typeof r === 'string' ? r : (r as { url: string }).url);
  };
  const Request = class {
    constructor(public url: string) {}
  };
  ejecutar(SW_SCRIPT, { self, caches: cachesDe(store, puts), URL, Promise, Array, Request, fetch });
  const pedir = (url: string, method = 'GET', destination = 'document'): Promise<Res> | undefined => {
    let out: Promise<Res> | undefined;
    const respondWith = (p: Promise<Res>) => {
      out = p;
    };
    listeners.get('fetch')?.({ request: { url, method, destination }, respondWith });
    return out;
  };
  const avisar = (tipo: string, data?: unknown): Promise<unknown> | undefined => {
    let espera: Promise<unknown> | undefined;
    const waitUntil = (p: Promise<unknown>) => {
      espera = p;
    };
    listeners.get(tipo)?.({ data, waitUntil });
    return espera;
  };
  return { store, listeners, pedir, avisar, puts, claimed, skipped, llamadas };
}

const id = async (p: Promise<Res> | undefined): Promise<string> => (await p)?.id ?? 'sin respuesta';

describe('service worker con red: siempre revalida con el servidor', () => {
  it('pide a la red sin usar la caché HTTP del navegador', async () => {
    const e = entorno(responde('x'));
    await e.pedir(`${O}/data/cruce/a/b/2025.json`);
    expect(e.llamadas).toEqual([{ cache: 'no-cache' }]);
  });

  it('la instalación no pide nada a la red: solo se activa de inmediato', () => {
    const e = entorno(responde('x'));
    expect(e.avisar('install')).toBeUndefined();
    expect([e.skipped, e.llamadas, e.store.size]).toEqual([[true], [], 0]);
  });

  it('el mensaje de guardado pide al servidor sin pasar por la caché HTTP (no retiene una recarga de la misma URL)', async () => {
    const e = entorno(responde('x'));
    await e.avisar('message', { guardar: [`${O}/a`] });
    expect(e.llamadas).toEqual([{ cache: 'no-store' }]);
  });

  it('con datos A y luego B en la misma URL, sin red da B', async () => {
    const datos = ['A', 'B'];
    let caida = false;
    const e = entorno(conCorte(() => caida, () => res(datos.shift() ?? 'fin')));
    expect(await id(e.pedir(`${O}/explorador.json`))).toBe('A');
    expect(await id(e.pedir(`${O}/explorador.json`))).toBe('B');
    caida = true;
    expect(await id(e.pedir(`${O}/explorador.json`))).toBe('B');
  });
});

describe('service worker: copia de la última visita', () => {
  it('guarda lo que llega de la red y lo sirve cuando la red falla', async () => {
    let caida = false;
    const e = entorno(conCorte(() => caida, (u) => res(`dato-${u}`)));
    expect(await id(e.pedir(`${O}/`))).toBe(`dato-${O}/`);
    caida = true;
    expect(await id(e.pedir(`${O}/`))).toBe(`dato-${O}/`);
    expect(e.puts).toEqual([SW_CACHE]);
  });

  it('con la red caída y sin copia propaga el error', async () => {
    const e = entorno(sinRed);
    await expect(e.pedir(`${O}/nada`)).rejects.toThrow('offline');
  });

  it('la visita más reciente sustituye a la anterior', async () => {
    let v = 'A';
    let caida = false;
    const e = entorno(conCorte(() => caida, () => res(v)));
    await e.pedir(`${O}/relaciones`);
    v = 'B';
    await e.pedir(`${O}/relaciones`);
    caida = true;
    expect(await id(e.pedir(`${O}/relaciones`))).toBe('B');
  });

  it('si la red responde con error sirve la copia; sin copia, el error', async () => {
    let fallo = false;
    const e = entorno(() => Promise.resolve(fallo ? res('error', 503) : res('bien')));
    expect((await e.pedir(`${O}/p`))?.status).toBe(200);
    fallo = true;
    expect(await id(e.pedir(`${O}/p`))).toBe('bien');
    expect(await id(e.pedir(`${O}/otra`))).toBe('error');
    expect(e.store.has(`${O}/otra`)).toBe(false);
  });

  it('con otra consulta cae a la copia de la misma ruta', async () => {
    let caida = false;
    const e = entorno(conCorte(() => caida, () => res('sin-consulta')));
    await e.pedir(`${O}/data`);
    caida = true;
    expect(await id(e.pedir(`${O}/data?a=1`))).toBe('sin-consulta');
  });
});

describe('service worker: qué intercepta y qué guarda', () => {
  it('no intercepta otros métodos, otros orígenes, /health ni las peticiones de datos de los scripts', () => {
    const e = entorno(responde('x'));
    expect(e.pedir(`${O}/data/x.json`, 'GET', '')).toBeUndefined();
    expect(e.pedir(`${O}/app.js`, 'GET', 'script')).toBeDefined();
    expect(e.pedir(`${O}/p`, 'POST')).toBeUndefined();
    expect(e.pedir('https://otro/p')).toBeUndefined();
    expect(e.pedir(`${O}/health`)).toBeUndefined();
    expect(e.pedir(`${O}/subdir/health`)).toBeUndefined();
  });

  it('no guarda respuestas que no son 200 ni de tipo basic', async () => {
    const e = entorno((u) => Promise.resolve(u.endsWith('r') ? { ...res('r', 200), type: 'opaque' } : res('e', 404)));
    await e.pedir(`${O}/r`);
    await e.pedir(`${O}/n`);
    expect(e.store.size).toBe(0);
  });

  it('al activarse toma el control de las páginas abiertas', async () => {
    const e = entorno(responde('x'));
    await e.avisar('install');
    await expect(e.avisar('activate')).resolves.toBeUndefined();
    expect([e.skipped, e.claimed]).toEqual([[true], [true]]);
    expect([...e.listeners.keys()].sort((x, y) => x.localeCompare(y))).toEqual(['activate', 'fetch', 'install', 'message']);
  });

  it('al activarse guarda por su cuenta las tres páginas y sus scripts, bajo su ámbito, y sin red sirve la portada', async () => {
    let caida = false;
    const e = entorno(conCorte(() => caida, (u) => (u.endsWith('explorador.js') ? res('m', 404) : res(`doc-${u}`))));
    void e.avisar('activate');
    await new Promise((r) => setImmediate(r));
    const fuentes = Object.values(FONT_FILES).map((f) => `fonts/${f}`);
    expect(SW_PAGINAS).toEqual(['./', 'relaciones.html', 'explorador.html', 'explore.js', 'relaciones.js', 'explorador.js', ...fuentes]);
    expect(e.llamadas).toEqual(SW_PAGINAS.map(() => ({ cache: 'no-store' })));
    expect([...e.store.keys()]).toEqual(['', 'relaciones.html', 'explorador.html', 'explore.js', 'relaciones.js', ...fuentes].map((p) => `${O}/sub/${p}`));
    caida = true;
    expect(await id(e.pedir(`${O}/sub/`))).toBe(`doc-${O}/sub/`);
  });

});

describe('service worker: instalación y mensajes', () => {
  it('al instalarse no pide nada a la red: con una portada lenta el worker se activa igual y no bloquea las navegaciones', async () => {
    const e = entorno(() => new Promise<Res>(() => undefined));
    expect(e.avisar('install')).toBeUndefined();
    await vaciar();
    expect(e.skipped).toEqual([true]);
    expect(e.llamadas).toEqual([]);
  });

  it('del mensaje descarga cada URL una sola vez y no vuelve a pedir lo que ya tiene guardado', async () => {
    const e = entorno((u) => Promise.resolve(res(`d-${u}`)));
    await e.avisar('message', { guardar: [`${O}/a`, `${O}/b`, `${O}/a`] });
    expect(e.llamadas).toEqual([{ cache: 'no-store' }, { cache: 'no-store' }]);
    expect([...e.store.keys()]).toEqual([`${O}/a`, `${O}/b`]);
    await e.avisar('message', { guardar: [`${O}/a`, `${O}/c`] });
    expect(e.llamadas).toHaveLength(3);
    expect([...e.store.keys()]).toEqual([`${O}/a`, `${O}/b`, `${O}/c`]);
  });

  it('guarda lo que la página le pide y ignora mensajes sin lista', async () => {
    const e = entorno((u) => (u.endsWith('mal') ? Promise.reject(new Error('x')) : Promise.resolve(res(`d-${u}`))));
    expect(e.avisar('message')).toBeUndefined();
    expect(e.avisar('message', { otra: 1 })).toBeUndefined();
    await e.avisar('message', { guardar: [`${O}/a`, `${O}/mal`] });
    expect([...e.store.keys()]).toEqual([`${O}/a`]);
  });

  it('si la red falla al activarse, la activación no falla y no guarda nada', async () => {
    const e = entorno(sinRed);
    await expect(e.avisar('activate')).resolves.toBeUndefined();
    await new Promise((r) => setImmediate(r));
    expect([e.claimed, e.store.size]).toEqual([[true], 0]);
  });
});

describe('service worker: guarda lo que le pide la página', () => {
  it('descarga del servidor cada URL del propio origen y guarda las respuestas 200 de tipo basic', async () => {
    const e = entorno((u) => Promise.resolve(u.endsWith('/mal') ? res('m', 404) : res(`doc-${u}`)));
    await e.avisar('message', { guardar: [`${O}/`, `${O}/a.js`, 'https://otro/b.js', 'no es una url', `${O}/mal`] });
    expect(e.llamadas).toEqual([{ cache: 'no-store' }, { cache: 'no-store' }, { cache: 'no-store' }]);
    expect([...e.store.keys()]).toEqual([`${O}/`, `${O}/a.js`]);
    expect(e.store.get(`${O}/`)?.id).toBe(`doc-${O}/`);
    expect(e.puts).toEqual([SW_CACHE, SW_CACHE]);
  });

  it('sin red no falla y no guarda nada', async () => {
    const e = entorno(sinRed);
    await expect(e.avisar('message', { guardar: [`${O}/`] })).resolves.toEqual([undefined]);
    expect(e.store.size).toBe(0);
  });

  it('ignora los mensajes sin lista', () => {
    const e = entorno(responde('x'));
    expect(e.avisar('message', { guardar: `${O}/` })).toBeUndefined();
    expect(e.avisar('message', null)).toBeUndefined();
    expect(e.llamadas).toEqual([]);
  });
});

type Guardado = { url: string; init: unknown };

type Opciones = {
  sw?: boolean;
  caches?: boolean;
  red?: (u: string) => Promise<{ status: number; type: string }>;
  abrir?: () => Promise<unknown>;
  /** El worker llega a estar activo, con este `postMessage`. */
  activo?: (m: unknown) => void;
  /** URLs de los scripts y estilos del documento. */
  enDocumento?: string[];
};

const RECURSOS = [
  { name: `${O}/a.js`, initiatorType: 'script' },
  { name: 'https://y/b.js', initiatorType: 'script' },
  { name: `${O}/d.json`, initiatorType: 'fetch' },
  { name: `${O}/x.json`, initiatorType: 'xmlhttprequest' },
  { name: `${O}/f.woff2`, initiatorType: 'css' },
];

function registrar(o: Opciones = {}) {
  const regs: string[] = [];
  const pedidas: Guardado[] = [];
  const guardadas: Array<[string, unknown]> = [];
  const abiertas: string[] = [];
  const loads: Array<() => void> = [];
  const esperas: number[] = [];
  const timers: Array<() => void> = [];
  const salidas: Array<() => void> = [];
  const red = o.red ?? ((u: string) => Promise.resolve({ status: 200, type: 'basic', u }));
  const original = (u: string, init: unknown) => {
    pedidas.push({ url: u, init });
    return red(u);
  };
  const envuelto = () => Promise.reject(new Error('no debe usarse el envoltorio'));
  const k = {
    put: (u: string, r: unknown) => {
      guardadas.push([u, r]);
      return Promise.resolve();
    },
  };
  const window = {
    fetch: envuelto,
    __respaldoIne: original,
    caches: o.caches === false ? undefined : { open: (n: string) => (abiertas.push(n), o.abrir ? o.abrir() : Promise.resolve(k)) },
    // Sin `activo`, `ready` nunca se resuelve: el guardado no depende de que el worker se active.
    navigator: { serviceWorker: o.sw === false ? undefined : { register: (u: string) => (regs.push(u), o.activo ? Promise.resolve({}) : Promise.reject(new Error('x'))), ready: o.activo ? Promise.resolve({ active: { postMessage: o.activo } }) : new Promise(() => undefined) } },
    document: { querySelectorAll: (sel: string) => (sel === 'script[src],link[rel=stylesheet],link[rel~=icon]' ? (o.enDocumento ?? []).map((u, i) => (i % 2 ? { href: u } : { src: u })) : []) },
    location: { href: `${O}/p`, origin: O },
    performance: { getEntriesByType: (t: string) => (t === 'resource' ? RECURSOS : []) },
    addEventListener: (t: string, f: () => void) => {
      if (t === 'load') loads.push(f);
      if (t === 'pagehide') salidas.push(f);
    },
    setTimeout: (f: () => void, ms: number) => {
      esperas.push(ms);
      timers.push(f);
    },
  };
  ejecutar(REGISTRO_SNIPPET, { window });
  return { regs, pedidas, guardadas, abiertas, loads, esperas, timers, salidas };
}

const tick = () => new Promise((f) => setTimeout(f, 0));

describe('registro: la página guarda su documento sin esperar al worker', () => {
  it('guarda el documento y lo cargado del propio origen (no los datos) aunque el worker no llegue a estar listo', async () => {
    const r = registrar();
    await tick();
    expect(r.regs).toEqual(['sw.js']);
    expect(r.abiertas).toEqual(['ine-explorer-offline-v1']);
    expect(r.pedidas).toEqual([
      { url: `${O}/p`, init: { cache: 'no-cache' } },
      { url: `${O}/a.js`, init: { cache: 'no-cache' } },
    ]);
    expect(r.guardadas.map(([u]) => u)).toEqual([`${O}/p`, `${O}/a.js`]);
  });

  it('no vuelve a pedir las fuentes (las guarda el worker): solo las que acaban en woff, woff2, ttf u otf', async () => {
    const fuentes = [`${O}/a.woff`, `${O}/b.ttf?v=1`, `${O}/c.OTF#x`, `${O}/e.otf`];
    const r = registrar({ enDocumento: [...fuentes, `${O}/fwoff2`, `${O}/d.woff2.js`] });
    await tick();
    expect(r.pedidas.map((p) => p.url)).toEqual([`${O}/p`, `${O}/a.js`, `${O}/fwoff2`, `${O}/d.woff2.js`]);
  });

  it('vuelve a guardar tras la carga, con un margen para los scripts tardíos', async () => {
    const r = registrar();
    await tick();
    expect(r.loads).toHaveLength(1);
    r.loads[0]?.();
    expect(r.esperas).toEqual([1500]);
    r.timers[0]?.();
    await tick();
    expect(r.guardadas).toHaveLength(4);
  });

  it('solo guarda respuestas 200 de tipo basic y no falla sin red', async () => {
    const tipos: Record<string, { status: number; type: string }> = { [`${O}/p`]: { status: 404, type: 'basic' }, [`${O}/a.js`]: { status: 200, type: 'opaque' } };
    const r = registrar({ red: (u) => (u in tipos ? Promise.resolve(tipos[u] as { status: number; type: string }) : Promise.reject(new Error('offline'))) });
    await tick();
    expect(r.pedidas).toHaveLength(2);
    expect(r.guardadas).toEqual([]);
  });

});

describe('registro: casos sin soporte o con el documento', () => {
  it('sin caches no pide nada; sin service worker guarda igual; si abrir la caché falla no rompe', async () => {
    const sinCaches = registrar({ caches: false });
    await tick();
    expect([sinCaches.pedidas, sinCaches.regs]).toEqual([[], ['sw.js']]);
    const sinSw = registrar({ sw: false });
    await tick();
    expect([sinSw.regs, sinSw.guardadas.length]).toEqual([[], 2]);
    const falla = registrar({ abrir: () => Promise.reject(new Error('cuota')) });
    await tick();
    expect(falla.pedidas).toEqual([]);
  });

  it('sin navigator ni caches no hace nada', () => {
    const vistos: string[] = [];
    const window = { addEventListener: (t: string) => vistos.push(t) };
    expect(() => ejecutar(REGISTRO_SNIPPET, { window })).not.toThrow();
    expect(vistos).toEqual(['load', 'pagehide']);
  });

  it('también guarda los scripts y estilos del documento aún sin constar como cargados, sin repetir ni salir del origen', async () => {
    const r = registrar({ enDocumento: [`${O}/explore.js`, `${O}/a.js`, 'https://y/c.css', `${O}/p`] });
    await tick();
    expect(r.pedidas.map((p) => p.url)).toEqual([`${O}/p`, `${O}/a.js`, `${O}/explore.js`]);
  });

});

describe('registro: al salir de la página', () => {
  it('al salir de la página pide al worker activo que guarde lo cargado; antes de estar activo no le pide nada', async () => {
    const mensajes: unknown[] = [];
    const sinActivar = registrar();
    sinActivar.salidas[0]?.();
    const r = registrar({ activo: (m) => mensajes.push(m), enDocumento: [`${O}/explore.js`] });
    expect(r.salidas).toHaveLength(1);
    r.salidas[0]?.();
    expect(mensajes).toEqual([]);
    await tick();
    r.salidas[0]?.();
    expect(mensajes).toEqual([{ guardar: [`${O}/p`, `${O}/a.js`, `${O}/f.woff2`, `${O}/explore.js`] }]);
    expect(r.regs).toEqual(['sw.js']);
  });

  it('si el worker no acepta el mensaje, salir de la página no falla', async () => {
    const r = registrar({
      activo: () => {
        throw new Error('cerrado');
      },
    });
    await tick();
    expect(() => r.salidas[0]?.()).not.toThrow();
  });

  it('sin el respaldo de la página usa el fetch normal', async () => {
    const pedidas: string[] = [];
    const window = {
      fetch: (u: string) => (pedidas.push(u), Promise.resolve({ status: 200, type: 'basic' })),
      caches: { open: () => Promise.resolve({ put: () => Promise.resolve() }) },
      navigator: {},
      location: { href: `${O}/p`, origin: O },
      performance: { getEntriesByType: () => [] },
      addEventListener: () => undefined,
      setTimeout,
    };
    ejecutar(REGISTRO_SNIPPET, { window });
    await tick();
    expect(pedidas).toEqual([`${O}/p`]);
  });
});

describe('registro y marcado', () => {
  it('la ruta del worker es /sw.js y los scripts de las tres páginas registran el worker', () => {
    expect(SW_PATH).toBe('/sw.js');
    expect(SW_CACHE).toBe('ine-explorer-offline-v1');
    expect(REGISTRO_SNIPPET).toContain('register("sw.js")');
    expect(CLIENT_SCRIPT.endsWith(REGISTRO_SNIPPET)).toBe(true);
    expect(EXPLORADOR_SCRIPT.endsWith(REGISTRO_SNIPPET)).toBe(true);
    const base = readFileSync(new URL('../public/explore.js', import.meta.url), 'utf8');
    expect(base).not.toContain('serviceWorker');
    expect(EXPLORE).toBe(`${RESPALDO_SNIPPET}\n${base}${REGISTRO_SNIPPET}`);
    expect(EXPLORADOR_SCRIPT.startsWith(`${RESPALDO_SNIPPET}\n`)).toBe(true);
    expect(RELACIONES_HTML).toContain(`<head>${RESPALDO_HEAD}<meta charset="utf-8">`);
    expect(RESPALDO_HEAD).toBe(`<script>${RESPALDO_SNIPPET}</script>`);
  });

  it('Relaciones y Explorador llevan las marcas de sus datos', () => {
    expect(RELACIONES_HTML).toContain('data-testid="datos-relaciones"');
    expect(EXPLORADOR_HTML).toContain('<div data-testid="datos-explorador"><div id="exp-salida"');
  });
});

describe('worker servido por la app', () => {
  it('/sw.js responde 200 como JavaScript con el script del worker', async () => {
    const app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('sin INE')) });
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    try {
      const r = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${SW_PATH}`);
      expect([r.status, r.headers.get('content-type'), await r.text()]).toEqual([200, 'text/javascript; charset=utf-8', SW_SCRIPT]);
    } finally {
      app.close();
    }
  });
});
