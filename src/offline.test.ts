import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { createApp } from './server.js';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { REGISTRO_SNIPPET, RESPALDO_HEAD, RESPALDO_SNIPPET, SW_CACHE, SW_PATH, SW_SCRIPT } from './offline.js';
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

});

describe('service worker: ciclo de vida y mensajes', () => {
  it('se activa de inmediato y no toma el control de la página que lo registra', async () => {
    const e = entorno(responde('x'));
    await e.avisar('install');
    await e.avisar('activate');
    expect(e.skipped).toEqual([true]);
    expect(e.claimed).toEqual([]);
    expect([...e.listeners.keys()].sort((x, y) => x.localeCompare(y))).toEqual(['fetch', 'install', 'message']);
  });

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

  it('no guarda en el mensaje lo que no es 200', async () => {
    const e = entorno(responde('e', 500));
    await e.avisar('message', { guardar: [`${O}/a`] });
    expect(e.store.size).toBe(0);
  });
});

function registrar(nav: 'sw' | 'none') {
  const msgs: unknown[] = [];
  const timers: Array<() => void> = [];
  const loads: Array<() => void> = [];
  const active = {
    postMessage: (m: unknown) => {
      msgs.push(m);
    },
  };
  const register = (u: string) => {
    msgs.push(u);
    return Promise.resolve();
  };
  const sw = nav === 'sw' ? { register, ready: Promise.resolve({ active, scope: `${O}/base/` }) } : undefined;
  ejecutar(REGISTRO_SNIPPET, {
    URL,
    navigator: { serviceWorker: sw },
    location: { pathname: '/', href: `${O}/p`, origin: O },
    performance: {
      getEntriesByType: () => [
        { name: `${O}/a.js`, initiatorType: 'script' },
        { name: 'https://y/b.js', initiatorType: 'script' },
        { name: `${O}/d.json`, initiatorType: 'fetch' },
        { name: `${O}/x.json`, initiatorType: 'xmlhttprequest' },
        { name: `${O}/f.woff2`, initiatorType: 'css' },
      ],
    },
    addEventListener: (_: string, f: () => void) => {
      loads.push(f);
    },
    setTimeout: (f: () => void) => {
      timers.push(f);
    },
  });
  return { msgs, timers, loads };
}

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

  it('el registro no hace nada sin service worker y avisa al worker con las URLs cargadas', async () => {
    expect(registrar('none').msgs).toEqual([]);
    const r = registrar('sw');
    await new Promise((f) => setTimeout(f, 0));
    expect(r.msgs).toEqual(['sw.js', { guardar: [`${O}/p`, `${O}/base/`, `${O}/base/relaciones.html`, `${O}/base/explorador.html`, `${O}/a.js`, `${O}/f.woff2`] }]);
    r.loads[0]?.();
    r.timers[0]?.();
    expect(r.msgs).toHaveLength(3);
  });

  it('el registro no avisa si el worker aún no está activo', async () => {
    const msgs: unknown[] = [];
    const register = () => Promise.resolve();
    ejecutar(REGISTRO_SNIPPET, {
      navigator: { serviceWorker: { register, ready: Promise.resolve({ active: null, scope: `${O}/` }) } },
      location: { href: `${O}/p`, origin: O },
      performance: { getEntriesByType: () => [] },
      addEventListener: () => {
        msgs.push('load');
      },
      setTimeout,
    });
    await new Promise((f) => setTimeout(f, 0));
    expect(msgs).toEqual(['load']);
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
