import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { LANG_SCRIPT } from '../tests/lang-dom.js';
import { RELACIONES_HTML } from './relaciones-page.js';

// FACT-103: la página «Relaciones» lleva las marcas de prueba de sus cinco gráficos, también en inglés.
function abrir(): { d: Document; w: Window } {
  const dom = new JSDOM(RELACIONES_HTML, { runScripts: 'outside-only' });
  const d = dom.window.document;
  const header = d.querySelector('header.site-header') as Element;
  header.insertAdjacentHTML('beforeend', '<div class="lang-selector"><button data-lang="es"></button><button data-lang="en"></button></div>');
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
  return { d, w: dom.window as unknown as Window };
}

describe('marcas de «Relaciones»', () => {
  it('las cajas de los cinco gráficos y el enlace de la sección', () => {
    const { d } = abrir();
    for (let n = 1; n <= 5; n++) expect(d.querySelectorAll(`[data-testid="rel-chart-${n}"]`).length).toBe(1);
    expect(d.querySelector('[data-testid="nav-relaciones"]')?.getAttribute('href')).toBe('relaciones.html');
  });

  it('marca título, aviso y conclusión, y envuelve lo que ya tiene otra marca', async () => {
    const { d } = abrir();
    expect(d.querySelector('[data-testid="rel-chart-1-title"]')?.textContent).toContain('Renta y paro');
    expect(d.querySelector('[data-testid="rel-chart-3-title"]')?.textContent).toContain('IPC');
    expect(d.querySelector('[data-testid="rel-chart-2-title"]')?.textContent).toBe('Empleo por sector económico');
    expect(d.querySelector('[data-testid="rel-chart-1-warning"]')?.textContent).toContain('Cargando');
    const frase = d.querySelector('[data-testid="rel-conclusion-3"]') as HTMLElement;
    expect(frase.textContent).toBe('Cargando los datos del IPC…');
    expect(frase.parentElement?.getAttribute('data-testid')).toBe('chart-conclusion');
  });

  it('marca lo que se dibuja después, en SVG con una envoltura tspan y en los dos idiomas', async () => {
    const { d, w } = abrir();
    (d.getElementById('rel-grafico') as HTMLElement).innerHTML =
      '<svg><text class="rel-axis-title" data-testid="x"><tspan>Eje</tspan></text><text class="rel-end-name">Serie</text><text class="rel-axis rel-axis-y">12</text></svg>';
    await new Promise((r) => w.setTimeout(r, 0));
    const eje = d.querySelector('[data-testid="rel-chart-3-axis"]') as Element;
    expect(eje.tagName).toBe('tspan');
    expect(eje.parentElement?.getAttribute('data-testid')).toBe('x');
    expect(d.querySelector('[data-testid="rel-chart-3-label"]')?.textContent).toBe('Serie');
    (d.querySelector('[data-lang="en"]') as HTMLElement).click();
    await new Promise((r) => w.setTimeout(r, 0));
    expect(d.querySelector('[data-testid="rel-conclusion-3"]')?.textContent).toBe('Loading the CPI data…');
    // El eje con solo cifras («12») también lleva su marca.
    expect([...d.querySelectorAll('[data-testid="rel-chart-3-axis"]')].map((e) => e.textContent)).toEqual(['Eje', '12']);
  });
});
