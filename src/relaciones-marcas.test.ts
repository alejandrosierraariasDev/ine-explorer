import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { LANG_SCRIPT } from '../tests/lang-dom.js';
import { RELACIONES_HTML } from './relaciones-page.js';

// FACT-103: la página «Relaciones» lleva las marcas de prueba de sus cinco gráficos, también en inglés.
function abrir(): { d: Document; w: Window } {
  const dom = new JSDOM(RELACIONES_HTML, { runScripts: 'outside-only' });
  const d = dom.window.document;
  d.querySelector('header.site-header')?.insertAdjacentHTML('beforeend', '<div class="lang-selector"><button data-lang="es"></button><button data-lang="en"></button></div>');
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
  return { d, w: dom.window };
}

describe('marcas de «Relaciones»', () => {
  it('las cajas de los cinco gráficos y el enlace de la sección', () => {
    const { d } = abrir();
    for (let n = 1; n <= 5; n++) expect(d.querySelectorAll(`[data-testid="rel-chart-${n}"]`)).toHaveLength(1);
    expect(d.querySelector('[data-testid="nav-relaciones"]')?.getAttribute('href')).toBe('relaciones.html');
  });

  it('marca título, aviso y conclusión, y envuelve lo que ya tiene otra marca', () => {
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

describe('marcas de la pirámide de «Relaciones»', () => {
  it('al llegar la pirámide, su estado de carga oculto pierde las marcas y el título marcado es el que se ve', async () => {
    const { d, w } = abrir();
    expect(d.querySelector('[data-testid="rel-chart-5-title"]')?.closest('.pir-cargando')).not.toBeNull();
    expect(d.querySelector('[data-testid="rel-chart-5-warning"]')?.textContent).toContain('Cargando');
    (d.getElementById('relaciones-piramide') as HTMLElement).insertAdjacentHTML('beforeend', '<div data-testid="piramide-bloque"><h3>Population by sex and age</h3></div>');
    await new Promise((r) => w.setTimeout(r, 0));
    const titulos = [...d.querySelectorAll('[data-testid="rel-chart-5-title"]')].map((e) => e.textContent);
    expect(titulos).toEqual(['Population by sex and age']);
    expect(d.querySelectorAll('.pir-cargando [data-testid]:not([data-testid="piramide-cargando"])')).toHaveLength(0);
    expect(d.querySelectorAll('[data-testid="rel-chart-5-warning"]')).toHaveLength(0);
  });

  it('con el aviso de la pirámide en lugar de su bloque, el estado de carga también deja de contar', async () => {
    const { d, w } = abrir();
    (d.getElementById('relaciones-piramide') as HTMLElement).insertAdjacentHTML('beforeend', '<p data-testid="data-warning" class="pir-error">No data</p>');
    await new Promise((r) => w.setTimeout(r, 0));
    expect(d.querySelectorAll('[data-testid="rel-chart-5-title"]')).toHaveLength(0);
    expect([...d.querySelectorAll('[data-testid="rel-chart-5-warning"]')].map((e) => e.textContent)).toEqual(['No data']);
  });
});
