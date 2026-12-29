import { describe, expect, it } from 'vitest';
import { consultaIndicadoresExp, indicadoresDeUrlExp, montarUrlExp } from './explorador-view.js';

type Fn = () => void;
const crear = (search: string) => {
  const oyentes: Fn[] = [];
  const el = (value: string) => ({
    value,
    innerHTML: '',
    addEventListener: (_t: 'change', f: Fn) => {
      oyentes.push(f);
    },
  });
  const a = el('x');
  const b = el('y');
  const urls: string[] = [];
  const llamadas: [unknown, string, string][] = [];
  const pushState = (e: unknown, t: string, u: string) => {
    urls.push(u);
    llamadas.push([e, t, u]);
  };
  const win = { location: { pathname: '/explorador.html', search, hash: '#h' }, history: { pushState } };
  const porId = new Map([
    ['exp-a', a],
    ['exp-b', b],
  ]);
  const doc = { getElementById: (id: string) => porId.get(id) ?? null };
  return { a, b, urls, llamadas, win, doc, oyentes };
};

describe('dirección del Explorador', () => {
  it('lee solo indicadores válidos', () => {
    expect(indicadoresDeUrlExp('?indicadores=p,q', ['p', 'q'], ['x', 'y'])).toEqual(['p', 'q']);
    expect(indicadoresDeUrlExp('', ['p'], ['x', 'y'])).toEqual(['', '']);
    expect(indicadoresDeUrlExp('?indicadores=p', ['p', 'q'], ['x', 'y'])).toEqual(['p', '']);
  });
  it('un indicador que no existe o está mal formado pasa al de inicio y el válido se mantiene', () => {
    expect(indicadoresDeUrlExp('?indicadores=valor-inexistente,q', ['p', 'q'], ['x', 'y'])).toEqual(['x', 'q']);
    expect(indicadoresDeUrlExp('?indicadores=p,%%%', ['p', 'q'], ['x', 'y'])).toEqual(['p', 'y']);
    expect(indicadoresDeUrlExp('?indicadores=,q', ['p', 'q'], ['x', 'y'])).toEqual(['', 'q']);
  });
  it('escribe la query; los vacíos («Ninguno») no cuentan y sin ninguno queda indicadores= vacío', () => {
    expect(consultaIndicadoresExp('?z=1', ['p', 'q'])).toBe('?z=1&indicadores=p%2Cq');
    expect(consultaIndicadoresExp('', ['p', ''])).toBe('?indicadores=p');
    expect(consultaIndicadoresExp('', ['', 'q'])).toBe('?indicadores=q');
    expect(consultaIndicadoresExp('?indicadores=p', ['', ''])).toBe('?indicadores=');
    expect(consultaIndicadoresExp('?z=1&indicadores=p', [])).toBe('?z=1&indicadores=');
    expect(indicadoresDeUrlExp('?indicadores=', ['p'], ['x', 'y'])).toEqual(['', '']);
  });
  it('restaura y guarda al cambiar', () => {
    const c = crear('?indicadores=p,q');
    montarUrlExp(c.doc, c.win, ['p', 'q'], []);
    expect([c.a.value, c.b.value]).toEqual(['p', 'q']);
    c.a.value = 'q';
    c.oyentes[0]?.();
    expect(c.urls).toEqual(['/explorador.html?indicadores=q%2Cq#h']);
    expect(c.llamadas).toEqual([[null, '', '/explorador.html?indicadores=q%2Cq#h']]);
  });
  it('sin parámetros no cambia los selectores; sin selectores no hace nada', () => {
    const c = crear('');
    montarUrlExp(c.doc, c.win, ['p'], []);
    expect([c.a.value, c.b.value]).toEqual(['x', 'y']);
    const vacio = { getElementById: () => null };
    montarUrlExp(vacio, c.win, ['p'], []);
    expect(c.oyentes).toHaveLength(2);
  });
});

describe('dirección del Explorador: sin indicadores elegidos', () => {
  it('con indicadores= vacío deja los dos en «Ninguno»; con uno, B en «Ninguno»', () => {
    const c = crear('?indicadores=');
    montarUrlExp(c.doc, c.win, ['p', 'q'], []);
    expect([c.a.value, c.b.value]).toEqual(['', '']);
    const uno = crear('?indicadores=q');
    montarUrlExp(uno.doc, uno.win, ['p', 'q'], []);
    expect([uno.a.value, uno.b.value]).toEqual(['q', '']);
    const malo = crear('?indicadores=zz,p');
    montarUrlExp(malo.doc, malo.win, ['p', 'q'], []);
    expect([malo.a.value, malo.b.value]).toEqual(['x', 'p']);
  });
  it('quitar B y luego A deja la misma dirección que abrir sin ninguno', () => {
    const c = crear('?indicadores=p,q');
    montarUrlExp(c.doc, c.win, ['p', 'q'], []);
    c.b.value = '';
    c.oyentes[1]?.();
    c.win.location.search = '?indicadores=p';
    c.a.value = '';
    c.oyentes[0]?.();
    expect(c.urls).toEqual(['/explorador.html?indicadores=p#h', '/explorador.html?indicadores=#h']);
    c.win.location.search = '?indicadores=';
    c.a.value = 'p';
    c.oyentes[0]?.();
    expect(c.urls[2]).toBe('/explorador.html?indicadores=p#h');
  });
});
