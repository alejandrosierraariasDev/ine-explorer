import { describe, expect, it } from 'vitest';
import { abrirLang } from '../tests/lang-dom.js';
import { INDICADORES, EXPLORADOR_SECCION } from './explorador-page.js';
import { chartBaseExp, fraseExp, leyendaLineasExp, vistaLineasExp } from './explorador-view.js';

const textos = (d: Document, sel: string): string[] => [...d.querySelectorAll(sel)].map((e) => String(e.textContent).trim());
const EN: Record<string, string> = {
  IPC: 'CPI',
  'Tasa de paro': 'Unemployment rate',
  'Renta neta media': 'Average net income',
  'Ocupados totales': 'Total employed people',
  'Ocupados por sector': 'Employed people by sector',
  Población: 'Population',
};

describe('nombres de indicadores en inglés (FACT-102)', () => {
  it('los selectores del Explorador los muestran en inglés y en español quedan como antes', () => {
    const p = abrirLang(`<main>${EXPLORADOR_SECCION}</main>`);
    const es = textos(p.d, '[data-testid="indicator-select"] select option');
    expect(es.slice(0, 7)).toEqual(['Ninguno', ...INDICADORES.map(([, n]) => n)]);
    p.en();
    const en = textos(p.d, '[data-testid="indicator-select"] select option');
    expect(en.slice(0, 7)).toEqual(['None', ...INDICADORES.map(([, n]) => EN[n])]);
    expect(en.filter((t) => Object.keys(EN).includes(t) && t !== 'IPC')).toEqual([]);
    p.es();
    expect(textos(p.d, '[data-testid="indicator-select"] select option').slice(0, 7)).toEqual(es.slice(0, 7));
  });

  it('el título y la leyenda del gráfico de líneas salen en inglés', () => {
    const filas = [1, 2, 3].map((i) => ({ periodo: `2020-0${i}`, a: i, b: i * i }));
    const p = abrirLang(`<main>${vistaLineasExp(filas, 'IPC', 'Ocupados totales')}</main>`);
    p.en();
    expect(textos(p.d, '[data-testid="chart-title"]')).toEqual(['Lines compared over time: CPI and Total employed people']);
    expect(textos(p.d, '[data-testid="chart-legend-item"]')).toEqual(['CPI', 'Total employed people']);
    expect(String(p.d.querySelector('svg')?.getAttribute('aria-label'))).toBe('Lines compared over time: CPI and Total employed people, each on its own scale');
  });

  it('el título de la dispersión y la frase de conclusión salen en inglés', () => {
    const p = abrirLang(`<main>${chartBaseExp('dispersion', 'Dispersión por territorio: Tasa de paro frente a Renta neta media', '<svg/>', fraseExp(-0.5, 'Tasa de paro', 'Renta neta media'), leyendaLineasExp('IPC', 'Población'))}</main>`);
    p.en();
    expect(textos(p.d, '[data-testid="chart-title"]')).toEqual(['Scatter plot by territory: Unemployment rate versus Average net income']);
    expect(textos(p.d, '[data-testid="chart-conclusion"]')[0]).toBe('Negative moderate relationship (r = −0.50): the higher the unemployment rate, the lower the average net income tends to be. Correlation is not causation.');
    const sube = abrirLang(`<main><p>${fraseExp(0.9, 'IPC', 'Población')}</p></main>`);
    sube.en();
    expect(textos(sube.d, 'p')[0]).toBe('Positive strong relationship (r = 0.90): the higher the CPI, the higher the population tends to be. Correlation is not causation.');
    const debil = abrirLang(`<main><p>${fraseExp(0.1, 'IPC', 'Población')}</p></main>`);
    debil.en();
    expect(textos(debil.d, 'p')[0]).toContain('Positive weak');
  });
});

describe('textos con indicadores desconocidos y selector de idioma (FACT-102)', () => {
  it('una conclusión con un indicador desconocido queda como estaba', () => {
    const p = abrirLang('<main><p>Relación positiva fuerte (r = 0,90): a más Foo suele corresponder más IPC. Correlación no es causalidad.</p><p>)Texto</p><p>): a más Foo suele corresponder más IPC. Correlación no es causalidad.</p></main>');
    p.en();
    expect(textos(p.d, 'p').every((t) => !/Positive|higher/.test(t))).toBe(true);
  });

  it('un título con un indicador desconocido se queda tal cual', () => {
    const p = abrirLang('<main><p>Líneas comparadas en el tiempo: Foo y Bar</p><p>Dispersión por territorio: IPC frente a Bar</p></main>');
    p.en();
    expect(textos(p.d, 'p')).toEqual(['Líneas comparadas en el tiempo: Foo y Bar', 'Dispersión por territorio: IPC frente a Bar']);
  });

  it('el selector de idioma agrupa sus opciones en language-select', () => {
    const p = abrirLang('<main></main>');
    const caja = p.d.querySelector('[data-testid="language-select"]');
    expect(textos(p.d, '[data-testid="language-select"] button')).toEqual(['Español', 'English']);
    expect(caja?.closest('.lang-selector')).not.toBeNull();
    expect(p.d.querySelectorAll('[data-testid="language-select"]')).toHaveLength(1);
    p.en();
    expect(p.d.documentElement.getAttribute('lang')).toBe('en');
  });
});
