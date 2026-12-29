import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { fakeMcp, fixtures } from '../tests/fake.js';
import { GRAFICOS_DEMO_PATH } from './graficos-demo.js';
import { HEAT_SCRIPT_PATH, heatCapas, heatControls, heatFoco, heatGrid, heatInteractuar, heatLeerSel, type HeatEl, type HeatFiltros, type HeatLayout } from './heatmap-view.js';
import { RELACIONES_STYLE } from './relaciones-page.js';
import { createApp } from './server.js';

const L: HeatLayout = { w: 600, l: 100, t: 20, cw: 30, ch: 12, gridH: 36, modo: 0, ax: 22, h: 100 };
const grid = () => heatGrid({ territorios: [{ nombre: 'Madrid, Comunidad de', datos: [{ periodo: '2024T1', valor: 1 }, { periodo: '2024T2', valor: 2 }] }, { nombre: 'Ceuta', datos: [{ periodo: '2024T1', valor: 3 }] }] });

describe('controles del filtro de la cuadrícula', () => {
  it('casillas y listas exactas', () => {
    expect(heatControls(grid(), 0, 1)).toBe(
      '<fieldset class="heat-campo" data-testid="filtro-territorio"><legend>Territorios</legend><div class="heat-checks" data-testid="territory-filter"><label><input type="checkbox" value="0" checked> Madrid</label><label><input type="checkbox" value="1" checked> Ceuta</label></div></fieldset>' +
        '<div class="heat-rango"><label data-testid="filtro-periodo">Desde <select data-testid="filtro-cambio-calor"><option value="0" selected>T1 2024</option><option value="1">T2 2024</option></select></label>' +
        '<label data-testid="filtro-tramo">Hasta <select data-testid="quarter-end"><option value="0">T1 2024</option><option value="1" selected>T2 2024</option></select></label>' +
        '<button type="button" class="rel-toggle heat-aplicar" data-testid="heatmap-apply">Aplicar filtro</button></div>',
    );
  });
  it('lee solo las casillas del filtro de territorios en una página real', () => {
    const dom = new JSDOM(`<body><div id="f"><input type="checkbox">${heatControls(grid(), 0, 1)}</div></body>`);
    const doc = dom.window.document;
    (doc.querySelector('[data-testid="territory-filter"] input') as HTMLInputElement).checked = false;
    expect(heatLeerSel(doc.getElementById('f') as unknown as HeatFiltros)).toEqual({ idx: [1], desde: 0, hasta: 1 });
  });
});

function cuadricula(): { doc: Document; win: JSDOM['window']; raiz: Element; celda: (r: number, c: number) => Element } {
  const g = grid();
  const svg = '<svg>' + heatCapas(g, L) + '</svg>';
  const dom = new JSDOM(`<body><div id="g">${heatFoco(svg, g)}</div></body>`);
  const doc = dom.window.document;
  const raiz = doc.getElementById('g');
  if (raiz === null) throw new Error('sin cuadrícula');
  heatInteractuar(raiz as unknown as Parameters<typeof heatInteractuar>[0]);
  return { doc, win: dom.window, raiz, celda: (r, c) => doc.querySelector(`[data-testid="paro-cell"][data-row="${r}"][data-col="${c}"]`) as Element };
}

describe('interacción de la cuadrícula en una página real', () => {
  it('el ratón resalta sin marcar la celda activa del teclado y solo toca las celdas', () => {
    const { win, doc, celda } = cuadricula();
    celda(1, 2).dispatchEvent(new win.Event('mouseover', { bubbles: true }));
    expect(celda(1, 2).getAttribute('data-highlighted')).toBe('true');
    expect(celda(1, 2).getAttribute('data-active')).toBe('false');
    expect((doc.querySelector('[data-testid="paro-cell-value"]') as HeatEl).getAttribute('data-highlighted')).toBeNull();
  });
  it('las flechas mueven la celda señalada', () => {
    const { win, celda } = cuadricula();
    celda(1, 1).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(celda(1, 2).getAttribute('data-highlighted')).toBe('true');
    expect(celda(2, 1).getAttribute('data-highlighted')).toBe('false');
  });
});

describe('hoja y rutas', () => {
  it('la figura de la dispersión es una tarjeta', () => {
    expect(RELACIONES_STYLE).toContain('.rel-figure{position:relative;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4);min-width:0}');
  });
  it('sirve el ejemplo como HTML y la cuadrícula como script', async () => {
    const app = createApp({ url: 'u', fetcher: fakeMcp(fixtures).fetcher }).listen(0);
    try {
      const port = (app.address() as { port: number }).port;
      const tipo = async (ruta: string): Promise<string | null> => (await globalThis.fetch(`http://127.0.0.1:${port}${ruta}`)).headers.get('content-type');
      expect(await tipo(GRAFICOS_DEMO_PATH)).toBe('text/html; charset=utf-8');
      expect(await tipo(HEAT_SCRIPT_PATH)).toBe('text/javascript; charset=utf-8');
    } finally {
      app.close();
    }
  });
});
