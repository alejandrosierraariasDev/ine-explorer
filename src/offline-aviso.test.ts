import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { RESPALDO_SNIPPET } from './offline.js';

/** Aviso «Sin conexión: mostrando datos guardados del dd/mm/aaaa» (FACT-96) del respaldo de la página, en JSDOM. */
const HTML = '<!doctype html><html><body><header>h</header><main><p>contenido</p></main></body></html>';
const AVISO = 'Sin conexión: mostrando datos guardados del 28/12/2026';

function pagina(o: { enLinea?: boolean; guardado?: string; html?: string; sinMain?: boolean } = {}) {
  const dom = new JSDOM(o.html ?? (o.sinMain === true ? '<!doctype html><body><p>x</p></body>' : HTML), { url: 'https://x/p.html', runScripts: 'outside-only' });
  const w = dom.window as unknown as Window & { eval(s: string): unknown };
  if (o.guardado !== undefined) w.localStorage.setItem('ine-guardado', JSON.stringify({ 'https://x/data/a.json': o.guardado, 'https://x/p.html': o.guardado }));
  const store = new Map<string, unknown>();
  let red: (u: string) => Promise<unknown> = (u) => Promise.reject(new Error(`offline ${u}`));
  Object.defineProperty(w.navigator, 'onLine', { value: o.enLinea ?? true, configurable: true });
  w.fetch = ((i: string) => red(String(i))) as typeof fetch;
  (w as unknown as { caches: unknown }).caches = {
    open: () => Promise.resolve({ put: (k: string, r: unknown) => Promise.resolve(store.set(k, r)).then(() => undefined) }),
    match: (k: string) => Promise.resolve(store.get(k)),
  };
  (w as unknown as { Date: DateConstructor }).Date = Date;
  w.eval(RESPALDO_SNIPPET);
  return { w, store, ponerRed: (f: typeof red) => (red = f) };
}
const aviso = (w: Window) => w.document.querySelector('[data-testid="aviso-sin-conexion"]');
const resp = { status: 200, clone: () => resp };

afterEach(() => vi.useRealTimers());

describe('aviso sin conexión', () => {
  it('sin red por onLine, muestra el texto con la fecha guardada, no la de hoy', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 12) });
    const { w } = pagina({ enLinea: false, guardado: new Date(2026, 11, 28, 12).toISOString() });
    const a = aviso(w);
    expect(a?.textContent).toBe(AVISO);
    expect(a?.textContent).not.toContain('30/12/2026');
    expect(a?.getAttribute('role')).toBe('status');
    expect(a?.id).toBe('aviso-sin-conexion');
    expect(a?.parentElement?.tagName).toBe('MAIN');
    expect((a as HTMLElement).style.overflowWrap).toBe('anywhere');
  });

  it('con conexión no hay aviso', () => {
    const { w } = pagina({ guardado: new Date(2026, 11, 28, 12).toISOString() });
    expect(aviso(w)).toBeNull();
    expect(w.document.body.textContent).not.toContain('Sin conexión');
  });

});

describe('aviso sin conexión: fechas y colocación', () => {
  it('sin fecha guardada no inventa una', () => {
    const { w } = pagina({ enLinea: false });
    expect(aviso(w)).toBeNull();
  });

  it('con un fallo de red sirve la copia, anota la fecha de guardado y avisa', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 28, 12), toFake: ['Date'] });
    const v = pagina();
    v.ponerRed(() => Promise.resolve(resp));
    await v.w.fetch('data/a.json');
    expect(aviso(v.w)).toBeNull();
    const guardado = JSON.parse(v.w.localStorage.getItem('ine-guardado') ?? '{}') as Record<string, string>;
    expect(Object.keys(guardado).sort((x, y) => x.localeCompare(y))).toEqual(['https://x/data/a.json', 'https://x/p.html']);
    vi.setSystemTime(new Date(2026, 11, 30, 12));
    v.ponerRed(() => Promise.reject(new Error('offline')));
    await v.w.fetch('data/a.json');
    expect(aviso(v.w)?.textContent).toBe(AVISO);
    await v.w.fetch('data/a.json');
    expect(v.w.document.querySelectorAll('[data-testid="aviso-sin-conexion"]')).toHaveLength(1);
  });

  it('usa la fecha más reciente si la dirección no tiene una propia', () => {
    const { w } = pagina({ enLinea: false });
    w.localStorage.setItem('ine-guardado', JSON.stringify({ a: '2026-12-20T10:00:00.000Z', b: '2026-12-28T10:00:00.000Z' }));
    w.eval(RESPALDO_SNIPPET.replace('w.__respaldoIne', 'w.__otro'));
    expect(aviso(w)?.textContent).toBe(AVISO);
  });

  it('sin <main> lo pone al principio del cuerpo y espera a que el documento cargue', () => {
    const { w } = pagina({ enLinea: false, guardado: '2026-12-28T12:00:00.000Z', sinMain: true });
    expect(w.document.body.firstElementChild?.id).toBe('aviso-sin-conexion');
  });

  it('con el documento aún cargando lo pone al terminar', () => {
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'https://x/p.html', runScripts: 'outside-only' });
    const w = dom.window as unknown as Window & { eval(s: string): unknown; Event: typeof Event };
    w.localStorage.setItem('ine-guardado', JSON.stringify({ 'https://x/p.html': '2026-12-28T12:00:00.000Z' }));
    Object.defineProperty(w.document, 'readyState', { value: 'loading', configurable: true });
    Object.defineProperty(w.navigator, 'onLine', { value: false, configurable: true });
    (w as unknown as { caches: unknown }).caches = {};
    w.fetch = () => Promise.reject(new Error('x'));
    w.eval(RESPALDO_SNIPPET);
    expect(aviso(w)).toBeNull();
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    expect(aviso(w)?.textContent).toBe(AVISO);
  });
});
