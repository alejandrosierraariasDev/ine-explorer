// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HISTORIAL_SNIPPET } from './historial.js';
import { ordenCasillasExp, montarCasillasExp, type CasillaExp } from './explorador-view.js';
import { EXPLORADOR_HTML } from './explorador-page.js';

// Los scripts se publican como texto: se ejecutan como lo haría el navegador, con un <script> en un DOM propio.
const ejecutarEnDom = (codigo: string, html = '', globales: Record<string, unknown> = {}): { doc: Document; errores: unknown[] } => {
  const errores: unknown[] = [];
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${html}</body></html>`, {
    runScripts: 'dangerously',
    url: 'https://example.test/',
  });
  dom.window.addEventListener('error', (e) => errores.push(e.message));
  Object.assign(dom.window, { __g: globales });
  const s = dom.window.document.createElement('script');
  s.textContent = codigo;
  dom.window.document.head.appendChild(s);
  return { doc: dom.window.document, errores };
};

const arrancar = () => {
  const loc = { search: '?a=1', reload: vi.fn() };
  const hist = { pushState: vi.fn(), replaceState: vi.fn() };
  const oyentes = new Map<string, () => void>();
  const escuchar = (t: string, f: () => void): void => {
    oyentes.set(t, f);
  };
  const envuelto = `(function (location, history, addEventListener) {${HISTORIAL_SNIPPET}})(__g.loc, __g.hist, __g.escuchar);`;
  const { errores } = ejecutarEnDom(envuelto, '', { loc, hist, escuchar });
  const popstate = (): void => {
    oyentes.get('popstate')?.();
  };
  return { loc, hist, popstate, errores };
};

describe('historial: atrás y adelante recargan la vista cuando cambia la query', () => {
  afterEach(() => vi.restoreAllMocks());
  it('recarga si la query de la entrada es otra', () => {
    const { loc, popstate, errores } = arrancar();
    expect(errores).toEqual([]);
    loc.search = '?a=2';
    popstate();
    expect(loc.reload).toHaveBeenCalledTimes(1);
  });
  it('no recarga si solo cambia el ancla, ni tras escribir la dirección con pushState o replaceState', () => {
    const { loc, hist, popstate } = arrancar();
    popstate();
    loc.search = '?a=3';
    hist.pushState(null, '', '/');
    popstate();
    loc.search = '?a=4';
    hist.replaceState(null, '', '/');
    popstate();
    expect(loc.reload).not.toHaveBeenCalled();
  });
  it('sin location ni history no escucha nada', () => {
    const escucha = vi.fn();
    const envuelto = `(function (location, history, addEventListener) {${HISTORIAL_SNIPPET}})(undefined, undefined, __g.escucha);`;
    expect(ejecutarEnDom(envuelto, '', { escucha }).errores).toEqual([]);
    expect(escucha).not.toHaveBeenCalled();
  });
});

const montar = (search: string) => {
  const oy = new Map<string, Array<() => void>>();
  const el = (value: string) => ({
    value,
    innerHTML: '',
    addEventListener: (t: string, f: () => void) => oy.set(t + value, [...(oy.get(t + value) ?? []), f]),
    dispatchEvent: vi.fn((e: Event) => {
      oy.get(e.type + value)?.forEach((f) => f());
      return true;
    }),
  });
  const a = el('x');
  const b = el('y');
  const casillas: Array<CasillaExp & { fire(): void }> = ['p', 'q', 'r', 's'].map((v) => {
    const fs: Array<() => void> = [];
    return { value: v, checked: false, addEventListener: (_t: 'change', f: () => void) => {
        fs.push(f);
      }, fire: () => fs.forEach((f) => f()) };
  });
  const replace = vi.fn();
  const win = { location: { pathname: '/e', search, hash: '#h' }, history: { pushState: vi.fn(), replaceState: replace } };
  const porId: Record<string, ReturnType<typeof el>> = { 'exp-a': a, 'exp-b': b };
  const doc = { getElementById: (id: string) => porId[id] ?? null, querySelectorAll: () => casillas };
  montarCasillasExp(doc, win, ['p', 'q', 'r', 's']);
  return { a, b, casillas, replace, oy };
};

describe('casillas del Explorador', () => {
  it('conserva primero lo que ya se mostraba y añade el resto', () => {
    expect(ordenCasillasExp(['c', 'a', 'b'], ['b', 'a'])).toEqual(['b', 'a', 'c']);
    expect(ordenCasillasExp(['c'], ['b', 'a'])).toEqual(['c']);
    expect(ordenCasillasExp([], ['b', 'a'])).toEqual([]);
  });
  it('sin dirección marca los de los selectores y con ella los de la dirección', () => {
    expect(montar('').casillas.map((c) => c.checked)).toEqual([false, false, false, false]);
    expect(montar('?indicadores=q,s,r').casillas.map((c) => c.checked)).toEqual([false, true, true, true]);
  });
});

describe('casillas del Explorador: cambios', () => {
  it('marcar una casilla pone los dos primeros en los selectores y deja todos en la dirección', () => {
    const m = montar('?indicadores=p,q');
    m.casillas[2]!.checked = true;
    m.casillas[2]!.fire();
    expect([m.a.value, m.b.value]).toEqual(['p', 'q']);
    expect(m.a.dispatchEvent).toHaveBeenCalledTimes(1);
    expect(m.replace).toHaveBeenCalledWith(null, '', '/e?indicadores=p%2Cq%2Cr#h');
    expect(m.casillas.map((c) => c.checked)).toEqual([true, true, true, false]);
  });
  it('desmarcar deja los selectores con lo que queda y un cambio de selector reajusta las casillas', () => {
    const m = montar('?indicadores=p,q,r');
    m.casillas[0]!.checked = false;
    m.casillas[0]!.fire();
    expect([m.a.value, m.b.value]).toEqual(['q', 'r']);
    m.casillas[1]!.checked = false;
    m.casillas[2]!.checked = false;
    m.casillas[1]!.fire();
    expect([m.a.value, m.b.value]).toEqual(['', '']);
    m.a.value = 'p';
    m.b.value = 's';
    m.oy.get('changex')?.forEach((f) => f());
    expect(m.casillas.map((c) => c.checked)).toEqual([true, false, false, true]);
    m.oy.get('changey')?.forEach((f) => f());
  });
  it('sin casillas o sin selectores no hace nada', () => {
    const doc = { getElementById: () => null, querySelectorAll: () => [] };
    expect(() => montarCasillasExp(doc, { location: { pathname: '', search: '', hash: '' }, history: { pushState: vi.fn(), replaceState: vi.fn() } }, [])).not.toThrow();
  });
});

const ejecutarExplore = (html: string): Document => {
  const { doc, errores } = ejecutarEnDom(readFileSync('public/explore.js', 'utf8'), html);
  expect(errores).toEqual([]);
  return doc;
};

describe('marcas de la página', () => {
  it('el Explorador trae las casillas de indicadores, dos marcadas de inicio', () => {
    expect(EXPLORADOR_HTML).toContain('data-testid="explorador-indicadores"');
    expect(EXPLORADOR_HTML.match(/type="checkbox"/g) ?? []).toHaveLength(6);
    expect(EXPLORADOR_HTML.match(/type="checkbox" value="[^"]*" checked/g) ?? []).toHaveLength(2);
  });
  it('public/explore.js añade a la portada los enlaces a las vistas, con el de las áreas también como «nav-sectores»', () => {
    const document = ejecutarExplore('<main><p><a href=explorador.html>Explorador</a></p></main>');
    const marcas = Array.from(document.querySelectorAll('[data-testid^="nav-"]'), (a) => a.getAttribute('data-testid'));
    expect(marcas).toEqual(['nav-ipc', 'nav-dispersion', 'nav-calor', 'nav-sectores', 'nav-areas', 'nav-piramide', 'nav-explorador']);
    expect(document.querySelectorAll('[data-testid^="nav-"][href]')).toHaveLength(6);
    expect(document.querySelector('[data-testid="nav-sectores"] a')?.getAttribute('href')).toBe('areas.html');
    expect(document.querySelectorAll('[data-testid="vistas-nav"] a')).toHaveLength(6);
  });
  it('los enlaces a las vistas no son otra navegación y el del Explorador de <main> pasa al bloque, sin duplicarse', () => {
    const document = ejecutarExplore('<main><h1>t</h1><p><a href=explorador.html>Explorador</a></p></main>');
    expect(document.querySelectorAll('nav')).toHaveLength(0);
    const bloque = document.querySelector('[data-testid="vistas-nav"]');
    expect([bloque?.getAttribute('role'), bloque?.getAttribute('aria-label')]).toEqual(['group', 'Vistas']);
    expect(Array.from(document.querySelectorAll('a[href="explorador.html"]'), (a) => a.getAttribute('data-testid'))).toEqual(['nav-explorador']);
    expect(document.querySelector('main')?.innerHTML.startsWith('<h1>t</h1><div')).toBe(true);
    expect(document.querySelectorAll('main p')).toHaveLength(0);
  });
  it('un enlace al Explorador con más contenido a su lado deja ese contenido donde estaba', () => {
    const document = ejecutarExplore('<main><p>Ver <a href=explorador.html>Explorador</a></p></main>');
    expect(document.querySelector('main p')?.textContent).toBe('Ver ');
    expect(document.querySelectorAll('a[href="explorador.html"]')).toHaveLength(1);
  });
  it('sin <main> el script de enlaces no hace nada', () => {
    const document = ejecutarExplore('');
    expect(document.querySelectorAll('[data-testid^="nav-"]')).toHaveLength(0);
  });
});
