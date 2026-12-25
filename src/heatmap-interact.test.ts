import { describe, expect, it } from 'vitest';
import { heatCapas, heatColocar, heatComa, heatFoco, heatGrid, heatIndicador, heatInteractuar, heatLayout, heatMover, heatPintar, heatTexto, type HeatEl, type HeatEstado, type HeatEvento } from './heatmap-view.js';

class El implements HeatEl {
  attrs = new Map<string, string>();
  kids: El[] = [];
  textContent: string | null = '';
  hidden = true;
  offsetWidth = 50;
  style = { left: '', top: '' };
  rect = { left: 0, top: 0, bottom: 10, width: 100 };
  constructor(attrs: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, v);
  }
  getAttribute(n: string): string | null { return this.attrs.get(n) ?? null; }
  setAttribute(n: string, v: string): void { this.attrs.set(n, v); }
  getBoundingClientRect(): { left: number; top: number; bottom: number; width: number } { return this.rect; }
  all(): El[] { return this.kids.flatMap((k) => [k, ...k.all()]); }
  match(sel: string): El[] {
    const parts = [...sel.matchAll(/\[([\w-]+)="([^"]*)"\]/g)];
    return this.all().filter((e) => parts.every((m) => e.attrs.get(m[1] as string) === m[2]));
  }
  querySelector(sel: string): El | null { return this.match(sel)[0] ?? null; }
  querySelectorAll(sel: string): El[] { return this.match(sel); }
  handlers = new Map<string, (e: HeatEvento) => void>();
  addEventListener(t: string, f: (e: HeatEvento) => void): void { this.handlers.set(t, f); }
  fire(t: string, e: HeatEvento = {}): void { (this.handlers.get(t) as (e: HeatEvento) => void)(e); }
}

function build(rows = 3, cols = 4): { root: El; cells: El[]; tip: El; ind: El } {
  const root = new El();
  const caja = new El({ 'data-testid': 'paro-grid', 'data-rows': String(rows), 'data-cols': String(cols) });
  const tip = new El({ 'data-testid': 'paro-cell-value' });
  const ind = new El({ 'data-testid': 'paro-focus-indicator', display: 'none' });
  const cells: El[] = [];
  for (let r = 1; r <= rows; r++)
    for (let c = 1; c <= cols; c++)
      cells.push(new El({ 'data-testid': 'paro-cell', 'data-row': String(r), 'data-col': String(c), 'data-territory': `T${r}`, 'data-period': `2024T${c}`, 'data-value': r === 3 && c === 4 ? '' : String(r + c / 10 + 0.04), x: String(c), y: String(r), width: '5', height: '6', 'data-highlighted': 'false' }));
  caja.kids = [...cells, tip, ind];
  root.kids = [caja];
  return { root, cells, tip, ind };
}
const hl = (cells: El[]): string[] => cells.filter((c) => c.getAttribute('data-highlighted') === 'true').map((c) => `${c.getAttribute('data-row')},${c.getAttribute('data-col')}`);

describe('formato y marcas', () => {
  it('tasa con coma, un decimal y %', () => {
    expect(heatComa(11.24)).toBe('11,2 %');
    expect(heatComa(5)).toBe('5,0 %');
  });
  it('texto del valor: territorio, trimestre y tasa; sin dato', () => {
    const { cells } = build();
    expect(heatTexto(cells[0] as El)).toBe('T1, 2024T1: 1,1 %');
    expect(heatTexto(cells[11] as El)).toBe('T3, 2024T4: sin dato');
    expect(heatTexto(new El({ 'data-territory': 'A', 'data-period': 'P' }))).toBe('A, P: sin dato');
  });
  it('capas: una por celda con posición y dato, más el indicador oculto', () => {
    const g = heatGrid({ territorios: [{ nombre: 'A<b', datos: [{ periodo: '2024T1', valor: 1.5 }, { periodo: '2024T2', valor: 2 }] }, { nombre: 'B', datos: [{ periodo: '2024T2', valor: 3 }] }] });
    const html = heatCapas(g, heatLayout(390, 2, 2));
    expect(html.match(/data-testid="paro-cell"/g)).toHaveLength(4);
    expect(html).toContain('data-row="1" data-col="2" data-territory="A&lt;b" data-period="2024T2" data-value="2"');
    expect(html).toContain('data-row="2" data-col="1" data-territory="B" data-period="2024T1" data-value=""');
    expect(html).toContain('data-highlighted="false" data-active="false"');
    expect(html).toContain('data-testid="paro-focus-indicator" display="none"');
    const foco = heatFoco('<svg></svg>', g);
    expect(foco).toContain('tabindex="0"');
    expect(foco).toContain('data-testid="paro-grid" data-rows="2" data-cols="2"');
    expect(foco).toContain('data-testid="paro-cell-value"');
    expect(foco).toContain('pointer-events:none');
  });
});

describe('movimiento', () => {
  const st = (r: number, c: number): HeatEstado => ({ r, c, on: false, focus: true });
  it('cada flecha mueve una posición y se queda dentro', () => {
    const s = st(2, 2);
    expect(heatMover(s, 'ArrowRight', 3, 4)).toBe(true);
    expect([s.r, s.c, s.on]).toEqual([2, 3, true]);
    heatMover(s, 'ArrowDown', 3, 4);
    heatMover(s, 'ArrowDown', 3, 4);
    expect(s.r).toBe(3);
    heatMover(s, 'ArrowLeft', 3, 4);
    heatMover(s, 'ArrowUp', 3, 4);
    expect([s.r, s.c]).toEqual([2, 2]);
    const e = st(1, 1);
    heatMover(e, 'ArrowUp', 3, 4);
    heatMover(e, 'ArrowLeft', 3, 4);
    expect([e.r, e.c]).toEqual([1, 1]);
    const f = st(3, 4);
    heatMover(f, 'ArrowRight', 3, 4);
    expect([f.r, f.c]).toEqual([3, 4]);
  });
  it('otra tecla no mueve', () => {
    const s = st(2, 2);
    expect(heatMover(s, 'a', 3, 4)).toBe(false);
    expect(s).toEqual({ r: 2, c: 2, on: false, focus: true });
  });
});

describe('pintado', () => {
  it('resalta fila y columna, muestra el valor y el indicador solo con foco', () => {
    const { root, cells, tip, ind } = build();
    heatPintar(root, { r: 2, c: 3, on: true, focus: false });
    expect(hl(cells)).toHaveLength(3 + 4 - 1);
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toBe('T2, 2024T3: 2,3 %');
    expect(ind.getAttribute('display')).toBe('none');
    heatPintar(root, { r: 2, c: 3, on: true, focus: true });
    expect(ind.getAttribute('display')).toBe('inline');
    expect(['x', 'y', 'width', 'height'].map((k) => ind.getAttribute(k))).toEqual(['3', '2', '5', '6']);
    expect(cells.filter((c) => c.getAttribute('data-active') === 'true')).toHaveLength(1);
    heatPintar(root, { r: 2, c: 3, on: false, focus: true });
    expect(hl(cells)).toEqual([]);
    expect(tip.hidden).toBe(true);
    expect(cells.some((c) => c.getAttribute('data-active') === 'true')).toBe(false);
  });
  it('funciona sin rótulo ni indicador', () => {
    const root = new El();
    root.kids = [new El({ 'data-testid': 'paro-cell', 'data-row': '1', 'data-col': '1', 'data-territory': 'A', 'data-period': 'P', 'data-value': '1' })];
    expect(() => heatPintar(root, { r: 1, c: 1, on: true, focus: true })).not.toThrow();
  });
  it('coloca el rótulo bajo la celda sin salirse', () => {
    const tip = new El();
    const cell = new El();
    const caja = new El();
    cell.rect = { left: 90, top: 20, bottom: 30, width: 5 };
    heatColocar(tip, cell, caja);
    expect(tip.style).toEqual({ left: '50px', top: '34px' });
    cell.rect = { left: -20, top: 0, bottom: 10, width: 5 };
    heatColocar(tip, cell, caja);
    expect(tip.style.left).toBe('0px');
    cell.rect = { left: 10, top: 0, bottom: 10, width: 5 };
    heatColocar(tip, cell, caja);
    expect(tip.style.left).toBe('10px');
    caja.rect = { left: 200, top: 300, bottom: 400, width: 100 };
    cell.rect = { left: 230, top: 320, bottom: 330, width: 5 };
    heatColocar(tip, cell, caja);
    expect(tip.style).toEqual({ left: '30px', top: '34px' });
    caja.rect = { left: 0, top: 0, bottom: 10, width: 100 };
    cell.rect = { left: 10, top: 0, bottom: 10, width: 5 };
    const sin = { getAttribute: () => null, style: undefined } as unknown as HeatEl;
    expect(() => heatColocar(sin, cell, caja)).not.toThrow();
    expect(() => heatColocar(tip, {} as HeatEl, caja)).not.toThrow();
    expect(() => heatColocar(tip, cell, {} as HeatEl)).not.toThrow();
    tip.offsetWidth = undefined as unknown as number;
    heatColocar(tip, cell, caja);
    expect(tip.style.left).toBe('10px');
  });
});

const setup = (): ReturnType<typeof build> & { go: (t: string, e?: HeatEvento) => void } => {
  const b = build();
  heatInteractuar(b.root);
  return { ...b, go: (t, e) => b.root.fire(t, e) };
};
const over = (c: El): HeatEvento => ({ target: c });

describe('interacción: ratón', () => {
  it('ratón: señala, cambia y se quita al salir', () => {
    const { cells, tip, go } = setup();
    go('mouseover', over(cells[4] as El));
    expect(hl(cells)).toHaveLength(6);
    expect(tip.textContent).toBe('T2, 2024T1: 2,1 %');
    go('mouseover', over(cells[11] as El));
    expect(tip.textContent).toBe('T3, 2024T4: sin dato');
    go('click', over(cells[0] as El));
    expect(tip.textContent).toBe('T1, 2024T1: 1,1 %');
    go('mouseleave');
    expect(hl(cells)).toEqual([]);
    expect(tip.hidden).toBe(true);
  });
  it('con el ratón no hay celda activa por teclado', () => {
    const { cells, go } = setup();
    go('mouseover', over(cells[5] as El));
    expect(cells.some((c) => c.getAttribute('data-active') === 'true')).toBe(false);
  });
  it('pasar por algo que no es una celda deja señalada la última celda', () => {
    const { cells, tip, go } = setup();
    go('mouseover', over(cells[5] as El));
    go('mouseover', { target: new El({ 'data-testid': 'otro' }) });
    expect(hl(cells)).toHaveLength(6);
    expect(tip.textContent).toBe('T2, 2024T2: 2,2 %');
  });
  it('ignora lo que no es una celda', () => {
    const { cells, tip, go } = setup();
    go('mouseover', { target: new El({ 'data-testid': 'otro' }) });
    go('mouseover', {});
    expect(hl(cells)).toEqual([]);
    expect(tip.hidden).toBe(true);
  });
});

describe('interacción: teclado', () => {
  it('teclado: el foco activa la 1,1, las flechas mueven y al salir se limpia', () => {
    const { cells, tip, ind, go } = setup();
    go('focusin');
    expect(cells[0]?.getAttribute('data-active')).toBe('true');
    expect(ind.getAttribute('display')).toBe('inline');
    expect(tip.textContent).toBe('T1, 2024T1: 1,1 %');
    let prevented = 0;
    const ev = (key: string): HeatEvento => ({ key, preventDefault: () => { prevented++; } });
    go('keydown', ev('ArrowRight'));
    go('keydown', ev('ArrowDown'));
    expect(cells[5]?.getAttribute('data-active')).toBe('true');
    expect(hl(cells)).toHaveLength(6);
    expect(prevented).toBe(2);
    go('keydown', ev('Tab'));
    expect(prevented).toBe(2);
    go('focusout');
    expect(hl(cells)).toEqual([]);
    expect(tip.hidden).toBe(true);
    expect(ind.getAttribute('display')).toBe('none');
    go('focusin');
    expect(cells[0]?.getAttribute('data-active')).toBe('true');
  });
  it('sin cuadrícula las flechas no se salen', () => {
    const root = new El();
    heatInteractuar(root);
    let prevented = 0;
    expect(() => root.fire('keydown', { key: 'ArrowUp', preventDefault: () => { prevented++; } })).not.toThrow();
    expect(prevented).toBe(0);
  });
  it('tras salir con Tab, el ratón señala sin celda activa ni indicador', () => {
    const { cells, ind, go } = setup();
    go('focusin');
    go('focusout');
    go('mouseover', over(cells[5] as El));
    expect(hl(cells)).toHaveLength(6);
    expect(cells.some((c) => c.getAttribute('data-active') === 'true')).toBe(false);
    expect(ind.getAttribute('display')).toBe('none');
  });
});

describe('piezas que faltan', () => {
  it('sin caja: muestra el valor sin colocarlo', () => {
    const { root, tip } = build();
    root.kids[0]?.attrs.set('data-testid', 'otra');
    heatPintar(root, { r: 1, c: 2, on: true, focus: false });
    expect(tip.textContent).toBe('T1, 2024T2: 1,2 %');
    expect(tip.hidden).toBe(false);
    expect(tip.style.left).toBe('');
  });
  it('con caja: coloca el rótulo', () => {
    const { root, tip } = build();
    heatPintar(root, { r: 1, c: 2, on: true, focus: false });
    expect(tip.style).toEqual({ left: '0px', top: '14px' });
  });
  it('sin indicador: el rótulo muestra el valor', () => {
    const { root, tip, ind } = build();
    const caja = root.kids[0] as El;
    caja.kids = caja.kids.filter((k) => k !== ind);
    expect(() => heatPintar(root, { r: 1, c: 2, on: true, focus: true })).not.toThrow();
    expect(tip.textContent).toBe('T1, 2024T2: 1,2 %');
  });
  it('sin rótulo: el indicador se coloca', () => {
    const { root, tip, ind } = build();
    const caja = root.kids[0] as El;
    caja.kids = caja.kids.filter((k) => k !== tip);
    heatPintar(root, { r: 1, c: 2, on: true, focus: true });
    expect([ind.getAttribute('display'), ind.getAttribute('x'), ind.getAttribute('y'), ind.getAttribute('width'), ind.getAttribute('height')]).toEqual(['inline', '2', '1', '5', '6']);
  });
  it('indicador: sin celda se esconde; sin foco se esconde pero copia la posición', () => {
    const ind = new El({ display: 'inline' });
    heatIndicador(ind, null, true);
    expect(ind.getAttribute('display')).toBe('none');
    expect(ind.getAttribute('x')).toBeNull();
    const cell = new El({ x: '7', y: '8', width: '9', height: '10' });
    heatIndicador(ind, cell, false);
    expect([...ind.attrs.entries()]).toEqual([['display', 'none'], ['x', '7'], ['y', '8'], ['width', '9'], ['height', '10']]);
    heatIndicador(ind, cell, true);
    expect(ind.getAttribute('display')).toBe('inline');
    expect(() => heatIndicador(null, cell, true)).not.toThrow();
  });
});
