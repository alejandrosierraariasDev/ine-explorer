import { describe, expect, it } from 'vitest';
import { consultaIndicadoresExp, indicadoresDeUrlExp, montarUrlExp } from './explorador-view.js';

type Fn = () => void;
const crear = (search: string) => {
  const oyentes: Fn[] = [];
  const el = (value: string) => ({ value, innerHTML: '', addEventListener: (_t: 'change', f: Fn) => void oyentes.push(f) });
  const a = el('x');
  const b = el('y');
  const urls: string[] = [];
  const win = { location: { pathname: '/explorador.html', search, hash: '#h' }, history: { pushState: (_e: unknown, _t: string, u: string) => void urls.push(u) } };
  const doc = { getElementById: (id: string) => (id === 'exp-a' ? a : id === 'exp-b' ? b : null) };
  return { a, b, urls, win, doc, oyentes };
};

describe('dirección del Explorador', () => {
  it('lee solo indicadores válidos', () => {
    expect(indicadoresDeUrlExp('?indicadores=p,zz,q', ['p', 'q'])).toEqual(['p', 'q']);
    expect(indicadoresDeUrlExp('', ['p'])).toEqual([]);
  });
  it('escribe la query y la quita sin indicadores', () => {
    expect(consultaIndicadoresExp('?z=1', ['p', 'q'])).toBe('?z=1&indicadores=p%2Cq');
    expect(consultaIndicadoresExp('?indicadores=p', [])).toBe('');
  });
  it('restaura y guarda al cambiar', () => {
    const c = crear('?indicadores=p,q');
    montarUrlExp(c.doc, c.win, ['p', 'q']);
    expect([c.a.value, c.b.value]).toEqual(['p', 'q']);
    c.a.value = 'q';
    c.oyentes[0]?.();
    expect(c.urls).toEqual(['/explorador.html?indicadores=q%2Cq#h']);
  });
  it('sin parámetros no cambia los selectores; sin selectores no hace nada', () => {
    const c = crear('');
    montarUrlExp(c.doc, c.win, ['p']);
    expect([c.a.value, c.b.value]).toEqual(['x', 'y']);
    const vacio = { getElementById: () => null };
    montarUrlExp(vacio, c.win, ['p']);
    expect(c.oyentes).toHaveLength(2);
  });
});
