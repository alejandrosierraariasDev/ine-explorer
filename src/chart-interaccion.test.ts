// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { activarChart, CHART_STYLE, destinoChart, marcaChart, mostrarChart, ocultarChart, partesChart, prepararChart, prepararNuevas, puntoChart, puntosChart, textoChart } from './chart-interaccion.js';
import { chartBaseExp, tablaDatosExp } from './explorador-view.js';

const FILAS = [
  { etiqueta: 'Madrid', a: 12.34, b: 30500.5 },
  { etiqueta: 'Aragón', a: 8, b: 25000 },
  { etiqueta: 'Murcia', a: 15.05, b: 18000.25 },
];
const punto = (f: (typeof FILAS)[number], i: number): string => `<circle data-testid="chart-point" data-label="${f.etiqueta}" data-a="${f.a}" data-b="${f.b}" cx="${i * 10}" cy="5" r="4"/>`;
const figura = (tipo: string): string => chartBaseExp(tipo, 'x', `<svg>${FILAS.map(punto).join('')}</svg>`, '', tablaDatosExp('Territorio', FILAS, 'Paro', 'Renta'));

function pagina(tipo = 'dispersion'): HTMLElement {
  document.body.innerHTML = `<div id="raiz">${figura(tipo)}</div>`;
  return document.getElementById('raiz') as HTMLElement;
}
const evento = (el: Element, tipo: string, extra: Record<string, unknown> = {}): void => {
  const e = new Event(tipo, { bubbles: true, cancelable: true });
  Object.assign(e, extra);
  el.dispatchEvent(e);
};
const pts = (): HTMLElement[] => puntosChart(document.body);
const tip = (): HTMLElement => document.querySelector('[data-testid="chart-tooltip"]') as HTMLElement;
const anuncio = (): HTMLElement => document.querySelector('[data-testid="chart-announcer"]') as HTMLElement;

describe('marca y texto del contenedor', () => {
  it('cada tipo de gráfico tiene su marca', () => {
    expect(marcaChart('dispersion')).toBe('chart-scatter');
    expect(marcaChart('lineas')).toBe('chart-lines');
    expect(marcaChart('barras')).toBe('chart-demo');
    expect(marcaChart(null)).toBe('chart-demo');
  });
  it('el texto lleva el nombre y los valores con el formato de la tabla', () => {
    const p = pagina().querySelector('[data-testid="chart-point"]') as Element;
    expect(textoChart(p, 'Paro', 'Renta')).toBe('Madrid: Paro 12,3; Renta 30500,5');
  });
});

describe('preparación de una figura', () => {
  beforeEach(() => pagina());
  it('envuelve la figura en un contenedor con su marca, cuadro y anuncio', () => {
    prepararChart(document.querySelector('.exp-chart') as Element);
    const caja = document.querySelector('.chart-caja') as HTMLElement;
    expect(caja.getAttribute('data-testid')).toBe('chart-scatter');
    expect(caja.firstElementChild?.classList.contains('exp-chart')).toBe(true);
    expect(tip().hidden).toBe(true);
    expect(tip().getAttribute('aria-hidden')).toBe('true');
    expect(anuncio().getAttribute('role')).toBe('status');
    expect(anuncio().getAttribute('aria-live')).toBe('polite');
    expect(partesChart(caja).tip).toBe(tip());
  });
  it('cada punto es enfocable y se llama como su texto', () => {
    prepararChart(document.querySelector('.exp-chart') as Element);
    expect(pts().map((p) => [p.getAttribute('tabindex'), p.getAttribute('role'), p.getAttribute('aria-label'), p.getAttribute('data-texto')])).toEqual([
      ['0', 'img', 'Madrid: Paro 12,3; Renta 30500,5', 'Madrid: Paro 12,3; Renta 30500,5'],
      ['0', 'img', 'Aragón: Paro 8; Renta 25000', 'Aragón: Paro 8; Renta 25000'],
      ['0', 'img', 'Murcia: Paro 15,1; Renta 18000,3', 'Murcia: Paro 15,1; Renta 18000,3'],
    ]);
  });
  it('sin tabla de datos usa nombres vacíos y no falla', () => {
    document.body.innerHTML = '<div><figure class="exp-chart"><svg><circle data-testid="chart-point" data-label="X" data-a="1" data-b="2"/></svg></figure></div>';
    prepararNuevas(document.body);
    expect(pts()[0]?.getAttribute('aria-label')).toBe('X:  1;  2');
  });
  it('prepararNuevas no repite una figura ya preparada', () => {
    prepararNuevas(document.body);
    prepararNuevas(document.body);
    expect(document.querySelectorAll('.chart-caja')).toHaveLength(1);
  });
});

describe('cuadro de valores', () => {
  beforeEach(() => {
    pagina('lineas');
    prepararNuevas(document.body);
  });
  it('mostrar pone el texto, resalta el punto y lo anuncia', () => {
    const p = pts()[1] as HTMLElement;
    mostrarChart(p.closest('.chart-caja') as Element, p);
    expect(tip().hidden).toBe(false);
    expect(tip().textContent).toBe('Aragón: Paro 8; Renta 25000');
    expect(anuncio().textContent).toBe('Aragón: Paro 8; Renta 25000');
    expect(p.classList.contains('chart-activo')).toBe(true);
    expect(tip().style.left).toBe('0px');
    expect(tip().style.top).toBe('8px');
  });
  it('mostrar otro punto quita el resalte del anterior y ocultar lo esconde', () => {
    const caja = document.querySelector('.chart-caja') as Element;
    mostrarChart(caja, pts()[0] as HTMLElement);
    mostrarChart(caja, pts()[2] as HTMLElement);
    expect(pts().map((p) => p.classList.contains('chart-activo'))).toEqual([false, false, true]);
    ocultarChart(caja);
    expect(tip().hidden).toBe(true);
    expect(pts().some((p) => p.classList.contains('chart-activo'))).toBe(false);
  });
  it('coloca el cuadro encima del punto si cabe y sin salirse de la caja', () => {
    const caja = document.querySelector('.chart-caja') as HTMLElement;
    const p = pts()[0] as HTMLElement;
    caja.getBoundingClientRect = () => ({ left: 100, top: 100, width: 300, height: 200 }) as DOMRect;
    p.getBoundingClientRect = () => ({ left: 380, top: 150, width: 10, height: 10 }) as DOMRect;
    Object.defineProperty(tip(), 'offsetWidth', { value: 100, configurable: true });
    Object.defineProperty(tip(), 'offsetHeight', { value: 20, configurable: true });
    mostrarChart(caja, p);
    expect(tip().style.left).toBe('200px');
    expect(tip().style.top).toBe('22px');
    p.getBoundingClientRect = () => ({ left: 90, top: 105, width: 10, height: 10 }) as DOMRect;
    mostrarChart(caja, p);
    expect(tip().style.left).toBe('0px');
    expect(tip().style.top).toBe('23px');
  });
});

describe('puntos y teclas', () => {
  it('puntoChart reconoce un punto preparado y descarta lo demás', () => {
    pagina();
    prepararNuevas(document.body);
    const p = pts()[0] as HTMLElement;
    expect(puntoChart(p)?.p).toBe(p);
    expect(puntoChart(p)?.caja.className).toBe('chart-caja');
    expect(puntoChart(document.body)).toBeNull();
    expect(puntoChart(null)).toBeNull();
    expect(puntoChart({} as EventTarget)).toBeNull();
    document.body.innerHTML = '<svg><circle data-testid="chart-point"/></svg>';
    expect(puntoChart(document.querySelector('circle'))).toBeNull();
  });
  it('destinoChart mueve de uno en uno sin salirse', () => {
    expect([destinoChart('ArrowRight', 0, 3), destinoChart('ArrowDown', 1, 3), destinoChart('ArrowRight', 2, 3)]).toEqual([1, 2, 2]);
    expect([destinoChart('ArrowLeft', 2, 3), destinoChart('ArrowUp', 1, 3), destinoChart('ArrowLeft', 0, 3)]).toEqual([1, 0, 0]);
    expect([destinoChart('Home', 2, 3), destinoChart('End', 0, 3), destinoChart('a', 1, 3), destinoChart('Tab', 1, 3)]).toEqual([0, 2, undefined, undefined]);
  });
  it('la hoja sirve solo tokens: sin colores sueltos', () => {
    expect(CHART_STYLE).not.toMatch(/#[0-9a-f]{3,6}\b/i);
    expect(CHART_STYLE.startsWith('<style>.chart-caja{position:relative;min-width:0}.chart-tip{position:absolute;z-index:1;pointer-events:none;')).toBe(true);
    expect(CHART_STYLE).toContain('@media (prefers-reduced-motion:reduce){.chart-caja,.chart-caja *{animation:none;transition:none}}');
  });
  it('solo los puntos reciben el puntero: líneas y marcas dibujadas encima no los tapan', () => {
    expect(CHART_STYLE).toContain('.chart-caja svg *{pointer-events:none}.chart-caja [data-testid="chart-point"],.chart-caja [data-testid="chart-point"] *{pointer-events:auto}');
  });
});

describe('activarChart: ratón y dedo', () => {
  let raiz: HTMLElement;
  beforeEach(() => {
    raiz = pagina();
    activarChart(raiz);
  });
  it('prepara las figuras que ya hay y las que llegan después', async () => {
    expect(document.querySelectorAll('.chart-caja')).toHaveLength(1);
    raiz.innerHTML = figura('lineas');
    await Promise.resolve();
    expect(document.querySelector('.chart-caja')?.getAttribute('data-testid')).toBe('chart-lines');
    expect(document.querySelectorAll('.chart-caja')).toHaveLength(1);
  });
  it('el ratón muestra el cuadro al pasar y lo quita al salir', () => {
    evento(pts()[0] as Element, 'pointerover', { pointerType: 'mouse' });
    expect(tip().hidden).toBe(false);
    expect(tip().textContent).toBe('Madrid: Paro 12,3; Renta 30500,5');
    evento(pts()[0] as Element, 'pointerout', { pointerType: 'mouse' });
    expect(tip().hidden).toBe(true);
  });
  it('el dedo muestra al tocar, no se quita al soltar y se quita al tocar fuera', () => {
    evento(pts()[1] as Element, 'pointerdown', { pointerType: 'touch' });
    expect(tip().textContent).toBe('Aragón: Paro 8; Renta 25000');
    evento(pts()[1] as Element, 'pointerout', { pointerType: 'touch' });
    expect(tip().hidden).toBe(false);
    evento(document.body, 'pointerdown', { pointerType: 'touch' });
    expect(tip().hidden).toBe(true);
  });
  it('un pointerout o un foco que sale sin punto no cambia nada; pointerover fuera tampoco muestra', () => {
    evento(document.body, 'pointerover', { pointerType: 'mouse' });
    expect(tip().hidden).toBe(true);
    evento(pts()[0] as Element, 'pointerover', { pointerType: 'mouse' });
    evento(document.body, 'pointerout', { pointerType: 'mouse' });
    evento(document.body, 'focusout');
    expect(tip().hidden).toBe(false);
  });
});

describe('activarChart: foco y teclado', () => {
  beforeEach(() => {
    activarChart(pagina());
  });
  it('el foco muestra y anuncia; al salir el foco se quita', () => {
    (pts()[2] as HTMLElement).focus();
    expect(tip().hidden).toBe(false);
    expect(anuncio().textContent).toBe('Murcia: Paro 15,1; Renta 18000,3');
    (pts()[2] as HTMLElement).blur();
    expect(tip().hidden).toBe(true);
  });
  it('las flechas pasan al punto siguiente y anterior y lo anuncian', () => {
    (pts()[0] as HTMLElement).focus();
    evento(pts()[0] as Element, 'keydown', { key: 'ArrowRight' });
    expect(document.activeElement).toBe(pts()[1]);
    expect(anuncio().textContent).toBe('Aragón: Paro 8; Renta 25000');
    evento(pts()[1] as Element, 'keydown', { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(pts()[0]);
    evento(pts()[0] as Element, 'keydown', { key: 'End' });
    expect(document.activeElement).toBe(pts()[2]);
  });
  it('una tecla que no mueve no se cancela; una tecla fuera de un punto se ignora', () => {
    const e = new Event('keydown', { bubbles: true, cancelable: true });
    Object.assign(e, { key: 'Tab' });
    (pts()[0] as Element).dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    const f = new Event('keydown', { bubbles: true, cancelable: true });
    Object.assign(f, { key: 'ArrowRight' });
    document.body.dispatchEvent(f);
    expect(f.defaultPrevented).toBe(false);
    const g = new Event('keydown', { bubbles: true, cancelable: true });
    Object.assign(g, { key: 'ArrowRight' });
    (pts()[0] as Element).dispatchEvent(g);
    expect(g.defaultPrevented).toBe(true);
  });
});

describe('cuadro de valores: posición exacta sin tope', () => {
  beforeEach(() => {
    pagina('lineas');
    prepararNuevas(document.body);
  });
  const colocar = (top: number): HTMLElement => {
    const caja = document.querySelector('.chart-caja') as HTMLElement;
    const p = pts()[0] as HTMLElement;
    caja.getBoundingClientRect = () => ({ left: 100, top: 100, width: 300, height: 200 }) as DOMRect;
    p.getBoundingClientRect = () => ({ left: 200, top, width: 10, height: 10 }) as DOMRect;
    Object.defineProperty(tip(), 'offsetWidth', { value: 100, configurable: true });
    Object.defineProperty(tip(), 'offsetHeight', { value: 20, configurable: true });
    mostrarChart(caja, p);
    return tip();
  };
  it('centra el cuadro sobre el punto cuando cabe', () => {
    expect(colocar(150).style.left).toBe('55px');
  });
  it('con el hueco justo encima (0 px) lo deja arriba', () => {
    expect(colocar(128).style.top).toBe('0px');
  });
  it('un cuadro más ancho que la caja empieza en su borde izquierdo', () => {
    Object.defineProperty(tip(), 'offsetWidth', { value: 400, configurable: true });
    const caja = document.querySelector('.chart-caja') as HTMLElement;
    caja.getBoundingClientRect = () => ({ left: 100, top: 100, width: 300, height: 200 }) as DOMRect;
    (pts()[0] as HTMLElement).getBoundingClientRect = () => ({ left: 300, top: 150, width: 10, height: 10 }) as DOMRect;
    mostrarChart(caja, pts()[0] as HTMLElement);
    expect(tip().style.left).toBe('0px');
  });
  it('la figura preparada queda marcada como lista', () => {
    expect(document.querySelector('.exp-chart')?.getAttribute('data-chart-listo')).toBe('true');
  });
});

describe('activarChart: ratón sin gesto y figuras anidadas', () => {
  let raiz: HTMLElement;
  beforeEach(() => {
    raiz = pagina();
    activarChart(raiz);
  });
  it('pasar el ratón no recuerda el punto ni le da el foco', () => {
    const p = pts()[1] as HTMLElement;
    evento(p, 'pointerover', { pointerType: 'mouse' });
    expect(tip().hidden).toBe(false);
    expect((document.querySelector('.chart-caja') as Element).hasAttribute('data-chart-toque')).toBe(false);
    expect(document.activeElement).not.toBe(p);
  });
  it('prepara también una figura que aparece dentro de un hijo', async () => {
    raiz.innerHTML = '<div id="hondo"></div>';
    await Promise.resolve();
    (document.getElementById('hondo') as HTMLElement).innerHTML = figura('lineas');
    await Promise.resolve();
    const caja = document.querySelector('#hondo .chart-caja');
    expect(caja?.getAttribute('data-testid')).toBe('chart-lines');
    expect(caja?.querySelector('.exp-chart')?.getAttribute('data-chart-listo')).toBe('true');
  });
});

describe('hoja de la interacción: cada trozo', () => {
  it('lleva el anuncio oculto, el foco de los puntos y los botones de vista', () => {
    expect(CHART_STYLE.startsWith('<style>.chart-caja{position:relative;min-width:0}.chart-tip{position:absolute;z-index:1;pointer-events:none;width:max-content;max-width:100%;background:var(--color-text);color:var(--color-bg);font-variant-numeric:tabular-nums;font-weight:700;border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2)}.chart-tip[hidden]{display:none}.chart-anuncio{')).toBe(true);
    expect(CHART_STYLE.endsWith('</style>')).toBe(true);
    expect(CHART_STYLE).toContain('.chart-anuncio{position:absolute;inline-size:var(--border-width);block-size:var(--border-width);overflow:hidden;clip-path:inset(50%);white-space:nowrap}');
    expect(CHART_STYLE).toContain('[data-testid="chart-point"]{cursor:pointer;outline:none}[data-testid="chart-point"]:focus-visible,[data-testid="chart-point"].chart-activo{stroke:var(--color-accent);stroke-width:calc(var(--border-width) * 3)}');
    expect(CHART_STYLE).toContain('.exp-vistas{display:flex;flex-wrap:wrap;gap:var(--space-2)}.exp-vista{font:inherit;');
  });
});
