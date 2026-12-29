// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HISTORIAL_SNIPPET } from './historial.js';
import { ordenCasillasExp, montarCasillasExp, type CasillaExp } from './explorador-view.js';
import { EXPLORADOR_HTML } from './explorador-page.js';

describe('historial: atrás y adelante recargan la vista cuando cambia la query', () => {
  afterEach(() => vi.restoreAllMocks());
  const arrancar = (): ReturnType<typeof vi.fn> => {
    const recarga = vi.fn();
    Object.defineProperty(window, 'location', { configurable: true, value: { search: '?a=1', reload: recarga } });
    // eslint-disable-next-line no-new-func -- el fragmento se publica como texto: se ejecuta tal cual
    new Function(HISTORIAL_SNIPPET)();
    return recarga;
  };
  it('recarga si la query de la entrada es otra', () => {
    const recarga = arrancar();
    (window.location as { search: string }).search = '?a=2';
    window.dispatchEvent(new Event('popstate'));
    expect(recarga).toHaveBeenCalledTimes(1);
  });
  it('no recarga si solo cambia el ancla, ni tras escribir la dirección con pushState o replaceState', () => {
    const recarga = arrancar();
    window.dispatchEvent(new Event('popstate'));
    (window.location as { search: string }).search = '?a=3';
    window.history.pushState(null, '', '/');
    window.dispatchEvent(new Event('popstate'));
    (window.location as { search: string }).search = '?a=4';
    window.history.replaceState(null, '', '/');
    window.dispatchEvent(new Event('popstate'));
    expect(recarga).not.toHaveBeenCalled();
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
    return { value: v, checked: false, addEventListener: (_t: 'change', f: () => void) => void fs.push(f), fire: () => fs.forEach((f) => f()) };
  });
  const replace = vi.fn();
  const win = { location: { pathname: '/e', search, hash: '#h' }, history: { pushState: vi.fn(), replaceState: replace } };
  const doc = { getElementById: (id: string) => (id === 'exp-a' ? a : id === 'exp-b' ? b : null), querySelectorAll: () => casillas };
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

describe('marcas de la página', () => {
  it('el Explorador trae las casillas de indicadores, dos marcadas de inicio', () => {
    expect(EXPLORADOR_HTML).toContain('data-testid="explorador-indicadores"');
    expect((EXPLORADOR_HTML.match(/type="checkbox"/g) ?? []).length).toBe(6);
    expect((EXPLORADOR_HTML.match(/type="checkbox" value="[^"]*" checked/g) ?? []).length).toBe(2);
  });
  it('public/explore.js añade a la portada los enlaces a las vistas y marca el del Explorador', async () => {
    const { readFileSync } = await import('node:fs');
    document.body.innerHTML = '<main><p><a href=explorador.html>Explorador</a></p></main>';
    // eslint-disable-next-line no-new-func -- script publicado como texto
    new Function(readFileSync('public/explore.js', 'utf8'))();
    const marcas = Array.from(document.querySelectorAll('[data-testid^="nav-"]'), (a) => a.getAttribute('data-testid'));
    expect(marcas).toEqual(['nav-explorador', 'nav-ipc', 'nav-dispersion', 'nav-calor', 'nav-sectores', 'nav-piramide']);
    expect(document.querySelectorAll('[data-testid^="nav-"][href]')).toHaveLength(6);
  });
  it('sin <main> el script de enlaces no hace nada', async () => {
    const { readFileSync } = await import('node:fs');
    document.body.innerHTML = '';
    // eslint-disable-next-line no-new-func -- script publicado como texto
    new Function(readFileSync('public/explore.js', 'utf8'))();
    expect(document.querySelectorAll('[data-testid^="nav-"]')).toHaveLength(0);
  });
});
