import { describe, expect, it, vi } from 'vitest';
import { highlightHtml, interactuar, mount, tipLeft, tipText, type Caja, type Etiqueta, type Punta, type Suceso } from './relaciones-view.js';

type Oyente = (e: Suceso) => void;

function attrs(values: Record<string, string>, caja: Caja): Punta {
  const self: Punta = { getAttribute: (n) => values[n] ?? null, getBoundingClientRect: () => caja, closest: (sel) => (sel === '[data-periodo]' ? self : null) };
  return self;
}

function setup(): {
  oyentes: Map<string, Oyente>;
  raiz: Map<string, Oyente>;
  tip: Etiqueta;
  svg: { removed: number; html: string[] };
  run: () => void;
} {
  const oyentes = new Map<string, Oyente>();
  const raiz = new Map<string, Oyente>();
  const svg = { removed: 0, html: [] as string[] };
  const lienzo = {
    insertAdjacentHTML: (_p: 'beforeend', h: string): void => {
      svg.html.push(h);
    },
    querySelector: (sel: string) =>
      sel === '[data-testid="ipc-chart-point-active"]'
        ? { remove: (): void => {
            svg.removed++;
          } }
        : null,
  };
  const zona = { querySelector: () => lienzo, querySelectorAll: () => [] as Punta[], addEventListener: (t: string, f: Oyente): void => {
      oyentes.set(t, f);
    } };
  const tip: Etiqueta = { textContent: '', hidden: true, offsetWidth: 100, offsetHeight: 20, style: { left: '', top: '' }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) };
  const figura = { getBoundingClientRect: (): Caja => ({ left: 10, top: 100, width: 300, height: 200 }) };
  const run = (): void => interactuar(zona, figura, tip, { addEventListener: (t, f) => {
        raiz.set(t, f);
      } });
  return { oyentes, raiz, tip, svg, run };
}

const MARZO = attrs({ 'data-periodo': '2024-03', 'data-valor': '3.2', cx: '50', cy: '60' }, { left: 60, top: 150, width: 7, height: 7 });
const ABRIL = attrs({ 'data-periodo': '2024-04', 'data-valor': '3.3', cx: '70', cy: '60' }, { left: 20, top: 105, width: 7, height: 7 });

describe('etiqueta de un mes', () => {
  it('escribe el mes y el valor con coma decimal', () => {
    expect(tipText({ periodo: '2024-03', valor: 3.2 })).toBe('marzo 2024: 3,2 %');
    expect(tipText({ periodo: '2024-04', valor: -0.04 })).toBe('abril 2024: 0,0 %');
  });
  it('centra la etiqueta sin salirse de la caja', () => {
    expect(tipLeft(150, 100, 300)).toBe(100);
    expect(tipLeft(10, 100, 300)).toBe(0);
    expect(tipLeft(290, 100, 300)).toBe(200);
    expect(tipLeft(50, 400, 300)).toBe(0);
  });
  it('el resalte se centra en el punto y no recibe el puntero', () => {
    expect(highlightHtml('5', '6')).toBe('<circle class="punto-resalte" data-testid="ipc-chart-point-active" cx="5" cy="6" r="8" fill="none" pointer-events="none"/>');
  });
});

describe('posición de la etiqueta en el borde', () => {
  it('si cabe justo encima (sin margen de sobra), la pone encima, pegada arriba', () => {
    const { oyentes, tip, run } = setup();
    run();
    oyentes.get('pointerover')?.({ target: attrs({ 'data-periodo': '2024-05', 'data-valor': '1', cx: '1', cy: '2' }, { left: 60, top: 128, width: 7, height: 7 }) });
    expect(tip.style.top).toBe('0px');
  });
});

describe('interacción con el ratón', () => {
  it('al pasar por un punto muestra su etiqueta, la coloca encima y lo resalta', () => {
    const { oyentes, tip, svg, run } = setup();
    run();
    oyentes.get('pointerover')?.({ target: MARZO });
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toBe('marzo 2024: 3,2 %');
    expect(tip.style).toEqual({ left: '3.5px', top: '22px' });
    expect(svg.html).toEqual([highlightHtml('50', '60')]);
    expect(svg.removed).toBe(1);
  });
  it('si cabe justo encima (sin margen de sobra), la pone encima en 0', () => {
    const { oyentes, tip, run } = setup();
    run();
    oyentes.get('pointerover')?.({ target: attrs({ 'data-periodo': '2024-03', 'data-valor': '3.2', cx: '1', cy: '1' }, { left: 60, top: 128, width: 7, height: 7 }) });
    expect(tip.style.top).toBe('0px');
  });
  it('si no cabe encima, la pone debajo', () => {
    const { oyentes, tip, run } = setup();
    run();
    oyentes.get('pointerover')?.({ target: ABRIL });
    expect(tip.style.top).toBe('20px');
    expect(tip.style.left).toBe('0px');
  });
  it('ignora lo que no es un punto', () => {
    const { oyentes, tip, run } = setup();
    run();
    for (const target of [null, {}, { closest: () => null }]) oyentes.get('pointerover')?.({ target });
    expect(tip.hidden).toBe(true);
  });
  it('al salir con el ratón oculta; con el dedo no', () => {
    const { oyentes, tip, run } = setup();
    run();
    oyentes.get('pointerover')?.({ target: MARZO });
    oyentes.get('pointerleave')?.({ target: null, pointerType: 'touch' });
    expect(tip.hidden).toBe(false);
    oyentes.get('pointerleave')?.({ target: null, pointerType: 'mouse' });
    expect(tip.hidden).toBe(true);
  });
});

describe('interacción táctil', () => {
  it('tocar un punto lo muestra, tocar otro cambia y tocar fuera oculta', () => {
    const { raiz, tip, svg, run } = setup();
    run();
    raiz.get('pointerdown')?.({ target: MARZO, pointerType: 'touch' });
    expect(tip.textContent).toBe('marzo 2024: 3,2 %');
    raiz.get('pointerdown')?.({ target: ABRIL, pointerType: 'touch' });
    expect(tip.textContent).toBe('abril 2024: 3,3 %');
    expect(svg.removed).toBe(2);
    raiz.get('pointerdown')?.({ target: { closest: () => null }, pointerType: 'touch' });
    expect(tip.hidden).toBe(true);
  });
});

describe('mount con etiqueta', () => {
  it('conecta la etiqueta solo si la página la tiene', async () => {
    const node = (): Record<string, unknown> => ({ innerHTML: '', textContent: '', hidden: false, clientWidth: 600, setAttribute: vi.fn(), addEventListener: vi.fn() });
    const nodes: Record<string, Record<string, unknown>> = { 'rel-frase': node(), 'rel-grafico': node(), 'rel-filas': node(), 'rel-tabla': node(), 'rel-figura': node(), 'rel-tip': node() };
    const add = vi.fn();
    const doc = { getElementById: (id: string) => (nodes[id] ?? null) as never, addEventListener: add };
    const win = { addEventListener: vi.fn() };
    await mount(doc, () => Promise.resolve([{ periodo: '2024-03', valor: 3.2 }]), win);
    expect(nodes['rel-grafico']?.addEventListener).toHaveBeenCalledWith('pointerover', expect.any(Function));
    expect(add).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    const sinDoc = { getElementById: doc.getElementById };
    nodes['rel-grafico'] = node();
    await mount(sinDoc, () => Promise.resolve([{ periodo: '2024-03', valor: 3.2 }]), win);
    expect(nodes['rel-grafico']?.addEventListener).not.toHaveBeenCalled();
  });
  it.each(['rel-figura', 'rel-tip'])('sin %s no registra oyentes', async (falta) => {
    const node = (): Record<string, unknown> => ({ innerHTML: '', textContent: '', hidden: false, clientWidth: 600, setAttribute: vi.fn(), addEventListener: vi.fn() });
    const nodes: Record<string, Record<string, unknown>> = { 'rel-frase': node(), 'rel-grafico': node(), 'rel-filas': node(), 'rel-tabla': node(), 'rel-figura': node(), 'rel-tip': node() };
    Reflect.deleteProperty(nodes, falta);
    const add = vi.fn();
    const doc = { getElementById: (id: string) => (nodes[id] ?? null) as never, addEventListener: add };
    await mount(doc, () => Promise.resolve([{ periodo: '2024-03', valor: 3.2 }]), { addEventListener: vi.fn() });
    expect(nodes['rel-grafico']?.addEventListener).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });
});
