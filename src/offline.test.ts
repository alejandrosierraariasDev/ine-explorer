import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { REGISTRO_SNIPPET, SW_CACHE, SW_PATH, SW_SCRIPT } from './offline.js';
import { CLIENT_SCRIPT } from './relaciones-view.js';
import { EXPLORADOR_SCRIPT } from './explorador-page.js';
import { EXPLORADOR_HTML } from './explorador-page.js';
import { RELACIONES_HTML } from './relaciones-page.js';

type Listener = (e: unknown) => void;
type Res = { status: number; type: string; ok: boolean; clone: () => Res; id: string };

const res = (id: string, status = 200): Res => {
  const r: Res = { id, status, type: 'basic', ok: status >= 200 && status < 300, clone: () => r };
  return r;
};

function entorno(red: (url: string) => Promise<Res>) {
  const store = new Map<string, Res>();
  const listeners = new Map<string, Listener>();
  const puts: string[] = [];
  const keyOf = (r: unknown, ignoreSearch = false): string => {
    const u = new URL(typeof r === 'string' ? r : (r as { url: string }).url);
    return ignoreSearch ? u.origin + u.pathname : u.href;
  };
  const caches = {
    open: async (nombre: string) => {
      puts.push(nombre);
      return { put: async (req: unknown, r: Res) => void store.set(keyOf(req), r) };
    },
    match: async (req: unknown, o?: { ignoreSearch?: boolean }) => {
      const k = keyOf(req, o?.ignoreSearch);
      return [...store].find(([s]) => (o?.ignoreSearch ? keyOf(s, true) : s) === k)?.[1];
    },
  };
  const claimed: boolean[] = [];
  const skipped: boolean[] = [];
  const llamadas: unknown[] = [];
  const ctx = {
    self: {
      location: { origin: 'http://x' },
      addEventListener: (t: string, l: Listener) => void listeners.set(t, l),
      skipWaiting: () => void skipped.push(true),
      clients: { claim: async () => void claimed.push(true) },
    },
    caches,
    URL,
    Promise,
    Array,
    Request: class { constructor(public url: string) {} },
    fetch: (r: unknown, init?: unknown) => {
      llamadas.push(init);
      return red(typeof r === 'string' ? r : (r as { url: string }).url);
    },
  };
  vm.runInNewContext(SW_SCRIPT, ctx);
  const pedir = (url: string, method = 'GET'): Promise<Res> | undefined => {
    let out: Promise<Res> | undefined;
    listeners.get('fetch')?.({ request: { url, method }, respondWith: (p: Promise<Res>) => void (out = p) });
    return out;
  };
  return { store, listeners, pedir, puts, claimed, skipped, llamadas };
}

describe('service worker con red: siempre revalida con el servidor', () => {
  it('pide a la red sin usar la caché HTTP del navegador', async () => {
    const e = entorno(async () => res('x'));
    await e.pedir('http://x/data/cruce/a/b/2025.json');
    expect(e.llamadas).toEqual([{ cache: 'no-cache' }]);
  });

  it('el mensaje de guardado recarga desde el servidor', async () => {
    const e = entorno(async () => res('x'));
    let espera: Promise<unknown> | undefined;
    e.listeners.get('message')?.({ data: { guardar: ['http://x/a'] }, waitUntil: (p: Promise<unknown>) => void (espera = p) });
    await espera;
    expect(e.llamadas).toEqual([{ cache: 'reload' }]);
  });

  it('con datos A y luego B en la misma URL, sin red da B', async () => {
    const datos = ['A', 'B'];
    let caida = false;
    const e = entorno(async () => {
      if (caida) throw new Error('offline');
      return res(datos.shift() ?? 'fin');
    });
    expect(((await e.pedir('http://x/explorador.json'))!).id).toBe('A');
    expect(((await e.pedir('http://x/explorador.json'))!).id).toBe('B');
    caida = true;
    expect(((await e.pedir('http://x/explorador.json'))!).id).toBe('B');
  });
});

describe('service worker', () => {
  it('guarda lo que llega de la red y lo sirve cuando la red falla', async () => {
    let caida = false;
    const e = entorno(async (u) => {
      if (caida) throw new Error('offline');
      return res(`dato-${u}`);
    });
    expect(((await e.pedir('http://x/'))!).id).toBe('dato-http://x/');
    caida = true;
    expect(((await e.pedir('http://x/'))!).id).toBe('dato-http://x/');
    expect(e.puts).toEqual([SW_CACHE]);
  });

  it('con la red caída y sin copia propaga el error', async () => {
    const e = entorno(async () => {
      throw new Error('offline');
    });
    await expect(e.pedir('http://x/nada')).rejects.toThrow('offline');
  });

  it('la visita más reciente sustituye a la anterior', async () => {
    let v = 'A';
    let caida = false;
    const e = entorno(async () => {
      if (caida) throw new Error('offline');
      return res(v);
    });
    await e.pedir('http://x/relaciones');
    v = 'B';
    await e.pedir('http://x/relaciones');
    caida = true;
    expect(((await e.pedir('http://x/relaciones'))!).id).toBe('B');
  });

  it('si la red responde con error sirve la copia; sin copia, el error', async () => {
    let fallo = false;
    const e = entorno(async () => (fallo ? res('error', 503) : res('bien')));
    expect(((await e.pedir('http://x/p'))!).status).toBe(200);
    fallo = true;
    expect(((await e.pedir('http://x/p'))!).id).toBe('bien');
    expect(((await e.pedir('http://x/otra'))!).id).toBe('error');
    expect(e.store.has('http://x/otra')).toBe(false);
  });

  it('con otra consulta cae a la copia de la misma ruta', async () => {
    let caida = false;
    const e = entorno(async () => {
      if (caida) throw new Error('offline');
      return res('sin-consulta');
    });
    await e.pedir('http://x/data');
    caida = true;
    expect(((await e.pedir('http://x/data?a=1'))!).id).toBe('sin-consulta');
  });

  it('no intercepta otros métodos, otros orígenes ni /health', async () => {
    const e = entorno(async () => res('x'));
    expect(e.pedir('http://x/p', 'POST')).toBeUndefined();
    expect(e.pedir('http://otro/p')).toBeUndefined();
    expect(e.pedir('http://x/health')).toBeUndefined();
    expect(e.pedir('http://x/subdir/health')).toBeUndefined();
  });

  it('no guarda respuestas que no son 200 ni de tipo basic', async () => {
    const e = entorno(async (u) => (u.endsWith('r') ? { ...res('r', 200), type: 'opaque' } : res('e', 404)));
    await e.pedir('http://x/r');
    await e.pedir('http://x/n');
    expect(e.store.size).toBe(0);
  });

  it('se activa de inmediato y toma el control de las páginas abiertas', async () => {
    const e = entorno(async () => res('x'));
    e.listeners.get('install')?.({});
    let espera: Promise<void> | undefined;
    e.listeners.get('activate')?.({ waitUntil: (p: Promise<void>) => void (espera = p) });
    await espera;
    expect(e.skipped).toEqual([true]);
    expect(e.claimed).toEqual([true]);
  });

  it('guarda lo que la página le pide y ignora mensajes sin lista', async () => {
    const e = entorno(async (u) => (u.endsWith('mal') ? Promise.reject(new Error('x')) : res(`d-${u}`)));
    let espera: Promise<unknown> | undefined;
    const msg = (data: unknown) => e.listeners.get('message')?.({ data, waitUntil: (p: Promise<unknown>) => void (espera = p) });
    msg(undefined);
    msg({ otra: 1 });
    expect(espera).toBeUndefined();
    msg({ guardar: ['http://x/a', 'http://x/mal'] });
    await espera;
    expect([...e.store.keys()]).toEqual(['http://x/a']);
  });

  it('no guarda en el mensaje lo que no es 200', async () => {
    const e = entorno(async () => res('e', 500));
    let espera: Promise<unknown> | undefined;
    e.listeners.get('message')?.({ data: { guardar: ['http://x/a'] }, waitUntil: (p: Promise<unknown>) => void (espera = p) });
    await espera;
    expect(e.store.size).toBe(0);
  });
});

describe('registro y marcado', () => {
  it('la ruta del worker es /sw.js y los scripts de las tres páginas registran el worker', () => {
    expect(SW_PATH).toBe('/sw.js');
    expect(REGISTRO_SNIPPET).toContain('register("sw.js")');
    expect(CLIENT_SCRIPT.endsWith(REGISTRO_SNIPPET)).toBe(true);
    expect(EXPLORADOR_SCRIPT.endsWith(REGISTRO_SNIPPET)).toBe(true);
    expect(readFileSync(new URL('../public/explore.js', import.meta.url), 'utf8').endsWith(REGISTRO_SNIPPET)).toBe(true);
  });

  it('el registro no hace nada sin service worker y avisa al worker con las URLs cargadas', async () => {
    const run = (nav: unknown, pathname = '/') => {
      const msgs: unknown[] = [];
      const timers: Array<() => void> = [];
      const loads: Array<() => void> = [];
      const active = { postMessage: (m: unknown) => void msgs.push(m) };
      const sw = nav === 'sw' ? { register: (u: string) => (msgs.push(u), Promise.resolve()), ready: Promise.resolve({ active }) } : undefined;
      vm.runInNewContext(REGISTRO_SNIPPET, {
        navigator: { serviceWorker: sw },
        location: { pathname, href: 'http://x/p', origin: 'http://x' },
        performance: { getEntriesByType: () => [{ name: 'http://x/a.js' }, { name: 'http://y/b.js' }] },
        addEventListener: (_: string, f: () => void) => void loads.push(f),
        setTimeout: (f: () => void) => void timers.push(f),
      });
      return { msgs, timers, loads };
    };
    expect(run('none').msgs).toEqual([]);
    const r = run('sw');
    await new Promise((f) => setTimeout(f, 0));
    expect(r.msgs).toEqual(['sw.js', { guardar: ['http://x/p', 'http://x/a.js'] }]);
    r.loads[0]?.();
    r.timers[0]?.();
    expect(r.msgs).toHaveLength(3);
  });

  it('Relaciones y Explorador llevan las marcas de sus datos', () => {
    expect(RELACIONES_HTML).toContain('data-testid="datos-relaciones"');
    expect(EXPLORADOR_HTML).toContain('<div data-testid="datos-explorador"><div id="exp-salida"');
  });
});
