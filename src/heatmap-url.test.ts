import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { heatConectar, heatDesdeUrl, heatGrid, heatGuardar, heatControls, mountHeatmap } from './heatmap-view.js';
import type { HeatFiltros, HeatSel, HeatWin } from './heatmap-view.js';

const quarters = Array.from({ length: 14 }, (_, i) => `${2022 + Math.floor((i + 2) / 4)}T${((i + 2) % 4) + 1}`);
const data = { territorios: ['Andalucía', 'Madrid, Comunidad de', 'Ceuta'].map((nombre, t) => ({ nombre, datos: quarters.map((periodo, i) => ({ periodo, valor: t * 10 + i })) })) };
const full = heatGrid(data, 1000);

function win(search: string): { w: HeatWin; urls: string[]; otros: unknown[][] } {
  const urls: string[] = [];
  const otros: unknown[][] = [];
  const w: HeatWin = {
    addEventListener: () => undefined,
    location: { pathname: '/p', search, hash: '#h' },
    history: { pushState: (s, t, u) => {
      urls.push(u);
      otros.push([s, t]);
    } },
  };
  return { w, urls, otros };
}

describe('heatDesdeUrl', () => {
  it('sin parámetros: todos los territorios y los últimos 12 trimestres', () => {
    expect(heatDesdeUrl('', full)).toEqual({ idx: [0, 1, 2], desde: 2, hasta: 13 });
  });
  it('lee territorios y tramo; ignora los que no existen', () => {
    expect(heatDesdeUrl('?paro_territorio=Madrid&paro_desde=2023T2&paro_hasta=2024T1', full)).toEqual({ idx: [1], desde: 3, hasta: 6 });
    expect(heatDesdeUrl('?paro_territorio=X&paro_desde=zz&paro_hasta=yy', full)).toEqual({ idx: [0, 1, 2], desde: 2, hasta: 13 });
  });
  it('el primer trimestre de la serie también vale como inicio', () => {
    expect(heatDesdeUrl(`?paro_desde=${quarters[0]}&paro_hasta=${quarters[0]}`, full)).toEqual({ idx: [0, 1, 2], desde: 0, hasta: 0 });
  });
  it('sin dirección (undefined) es lo de partida', () => {
    expect(heatDesdeUrl(undefined, full)).toEqual({ idx: [0, 1, 2], desde: 2, hasta: 13 });
  });
});

describe('heatGuardar', () => {
  it('escribe territorios (si no son todos) y tramo, conservando el resto de la dirección', () => {
    const { w, urls, otros } = win('?a=1&paro_territorio=Ceuta');
    heatGuardar(w, full, { idx: [1], desde: 3, hasta: 5 });
    expect(otros).toEqual([[null, '']]);
    expect(urls).toEqual([`/p?a=1&paro_territorio=Madrid&paro_desde=${quarters[3]}&paro_hasta=${quarters[5]}#h`]);
  });
  it('con todos los territorios no escribe ninguno', () => {
    const { w, urls } = win('?paro_territorio=Ceuta');
    heatGuardar(w, full, { idx: [0, 1, 2], desde: 0, hasta: 1 });
    expect(urls[0]).toBe(`/p?paro_desde=${quarters[0]}&paro_hasta=${quarters[1]}#h`);
  });
  it('sin location o history no hace nada', () => {
    expect(() => heatGuardar({ addEventListener: () => undefined }, full, { idx: [0], desde: 0, hasta: 1 })).not.toThrow();
  });
});

describe('controles y dirección en una página real', () => {
  it('parte de la dirección y la actualiza al cambiar un filtro', () => {
    const dom = new JSDOM('<body><div id="heat-filtros"></div><p id="heat-mensaje" hidden></p></body>');
    const doc = dom.window.document;
    const { w, urls } = win('?paro_territorio=Ceuta&paro_desde=2023T2');
    const aplicadas: HeatSel[] = [];
    heatConectar(doc, full, (sel) => aplicadas.push(sel), w);
    const filtros = doc.getElementById('heat-filtros') as unknown as HeatFiltros & HTMLElement;
    const checks = Array.from(filtros.querySelectorAll('input')) as HTMLInputElement[];
    expect(checks.map((c) => c.checked)).toEqual([false, false, true]);
    expect((doc.querySelector('[data-testid="filtro-periodo"]') as HTMLSelectElement).value).toBe(quarters[3]);
    (checks[1] as HTMLInputElement).checked = true;
    filtros.dispatchEvent(new dom.window.Event('change'));
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('paro_territorio=Madrid');
    expect(urls[0]).toContain('paro_territorio=Ceuta');
    expect(aplicadas).toEqual([{ idx: [1, 2], desde: 3, hasta: 13 }]);
  });
  it('un filtro no válido se escribe igualmente en la dirección, pero no se aplica', () => {
    const dom = new JSDOM('<body><div id="heat-filtros"></div></body>');
    const doc = dom.window.document;
    const { w, urls } = win('');
    const aplica = vi.fn();
    heatConectar(doc, full, aplica, w);
    const filtros = doc.getElementById('heat-filtros') as HTMLElement;
    filtros.querySelectorAll<HTMLInputElement>('input').forEach((c) => (c.checked = false));
    filtros.dispatchEvent(new dom.window.Event('change'));
    expect(urls).toEqual([`/p?paro_desde=${quarters[2]}&paro_hasta=${quarters[13]}#h`]);
    expect(aplica).not.toHaveBeenCalled();
  });
  it('sin ventana parte de los últimos 12 trimestres y de todos los territorios', () => {
    const dom = new JSDOM('<body><div id="heat-filtros"></div></body>');
    heatConectar(dom.window.document, full, () => undefined);
    const doc = dom.window.document;
    expect(Array.from(doc.querySelectorAll<HTMLInputElement>('input')).map((c) => c.checked)).toEqual([true, true, true]);
    expect([(doc.querySelector('[data-testid="filtro-periodo"]') as HTMLSelectElement).value, (doc.querySelector('[data-testid="filtro-tramo"]') as HTMLSelectElement).value]).toEqual([quarters[2], quarters[13]]);
  });
  it('sin ventana, cambiar un filtro lo aplica igualmente (no hay dirección que escribir)', () => {
    const dom = new JSDOM('<body><div id="heat-filtros"></div></body>');
    const doc = dom.window.document;
    const aplicadas: HeatSel[] = [];
    heatConectar(doc, full, (sel) => aplicadas.push(sel));
    const filtros = doc.getElementById('heat-filtros') as HTMLElement;
    (filtros.querySelectorAll<HTMLInputElement>('input')[0] as HTMLInputElement).checked = false;
    filtros.dispatchEvent(new dom.window.Event('change'));
    expect(aplicadas).toEqual([{ idx: [1, 2], desde: 2, hasta: 13 }]);
  });
});

describe('montaje y controles de la cuadrícula', () => {
  it('mountHeatmap sin búsqueda en la dirección dibuja los últimos 12 trimestres', async () => {
    const dom = new JSDOM('<body><div id="heat-grid"></div><div id="heat-filtros"></div><div id="heat-tabla"></div></body>');
    const w: HeatWin = { addEventListener: () => undefined };
    await mountHeatmap(dom.window.document, () => Promise.resolve(data), w, () => null);
    expect(dom.window.document.querySelectorAll('[data-testid="paro-cell"]')).toHaveLength(36);
  });
  it('mountHeatmap dibuja solo lo de la dirección', async () => {
    const dom = new JSDOM('<body><div id="heat-grid"></div><div id="heat-filtros"></div><div id="heat-tabla"></div></body>');
    const { w } = win('?paro_territorio=Ceuta&paro_desde=2023T2&paro_hasta=2023T4');
    await mountHeatmap(dom.window.document, () => Promise.resolve(data), w, () => null);
    expect(dom.window.document.querySelectorAll('[data-testid="paro-cell"]')).toHaveLength(3);
  });
  it('heatControls marca solo las casillas dadas', () => {
    expect(heatControls(full, 0, 1, [1])).toContain('value="1" checked');
    expect(heatControls(full, 0, 1, [1])).not.toContain('value="0" checked');
    expect(heatControls(full, 0, 1, [1])).toContain('<label><input type="checkbox" value="0"> Andalucía</label><label><input type="checkbox" value="1" checked> Madrid</label>');
  });
});
