// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { activarPuntos, dispersion, posicionTip, puntoSlug, puntoTitulo, territorioDe, type CruceDatos } from './chart.js';

const NOMBRES = ['Andalucía', 'Aragón', 'Asturias, Principado de', 'Balears, Illes', 'Castilla - La Mancha', 'Castilla y León', 'Madrid, Comunidad de', 'Murcia, Región de', 'Rioja, La', 'País Vasco', 'Ceuta'];
const DATOS: CruceDatos = { periodo: '2022', territorios: NOMBRES.map((nombre, i) => ({ codigo: `c${i}`, nombre, valor_a: 11000 + i * 900, valor_b: 5 + i + 0.25 })) };

describe('puntoSlug', () => {
  it('quita acentos, la coma y los signos; Illes Balears y La Rioja con su nombre corriente', () => {
    expect(NOMBRES.map(puntoSlug)).toEqual(['andalucia', 'aragon', 'asturias', 'baleares', 'castilla-la-mancha', 'castilla-y-leon', 'madrid', 'murcia', 'la-rioja', 'pais-vasco', 'ceuta']);
    expect(puntoSlug('Navarra, Comunidad Foral de')).toBe('navarra');
    expect(puntoSlug(' -X- ')).toBe('x');
  });
});

describe('posicionTip', () => {
  it('centra la etiqueta y no se sale de la caja', () => {
    expect(posicionTip(100, 40, 300)).toBe(80);
    expect(posicionTip(5, 40, 300)).toBe(0);
    expect(posicionTip(295, 40, 300)).toBe(260);
    expect(posicionTip(10, 400, 300)).toBe(0);
  });
});

interface Montaje {
  tip: HTMLElement;
  figura: HTMLElement;
  caja: HTMLElement;
  puntos: SVGCircleElement[];
  activos: () => SVGCircleElement[];
}

function montar(): Montaje {
  document.body.innerHTML = '<div id="f"><div id="c"></div><div id="t" hidden></div></div><div id="fuera"></div>';
  const [figura, caja, tip] = ['f', 'c', 't'].map((id) => document.getElementById(id) as HTMLElement) as [HTMLElement, HTMLElement, HTMLElement];
  caja.innerHTML = dispersion(DATOS, 640);
  const puntos = Array.from(caja.querySelectorAll<SVGCircleElement>('.punto-disp'));
  figura.getBoundingClientRect = () => ({ left: 10, top: 20, width: 300, height: 200 }) as DOMRect;
  Object.defineProperty(tip, 'offsetWidth', { value: 100 });
  Object.defineProperty(tip, 'offsetHeight', { value: 20 });
  puntos.forEach((p, i) => {
    p.getBoundingClientRect = () => ({ left: 100 + i * 10, top: i === 0 ? 30 : 100, width: 20, height: 20 }) as DOMRect;
  });
  activarPuntos(document, caja, figura, tip);
  return { tip, figura, caja, puntos, activos: () => puntos.filter((p) => p.classList.contains('punto-activo')) };
}

function ev(el: Element, type: string, extra: Record<string, unknown> = {}): void {
  const e = new Event(type, { bubbles: true });
  Object.assign(e, extra);
  el.dispatchEvent(e);
}

describe('activarPuntos: ratón', () => {
  it('al pasar por un punto muestra nombre y valores, lo resalta y al retirar el ratón lo quita todo', () => {
    const m = montar();
    expect(m.tip.hidden).toBe(true);
    ev(m.puntos[1] as Element, 'pointerover');
    expect(m.tip.hidden).toBe(false);
    expect(m.tip.textContent).toBe('Aragón: 11\u00a0900 €, 6,25 %');
    expect(m.activos()).toEqual([m.puntos[1]]);
    expect(m.puntos[1]?.getAttribute('r')).toBe('10');
    expect(m.puntos.filter((p) => p !== m.puntos[1]).every((p) => p.getAttribute('r') === '6')).toBe(true);
    expect(m.caja.querySelector('svg')?.classList.contains('hay-activo')).toBe(true);
    ev(m.puntos[1] as Element, 'pointerout', { pointerType: 'mouse' });
    expect(m.tip.hidden).toBe(true);
    expect(m.activos()).toEqual([]);
    expect(m.puntos[1]?.getAttribute('r')).toBe('6');
    expect(m.caja.querySelector('svg')?.classList.contains('hay-activo')).toBe(false);
  });
  it('pasar de un punto a otro deja solo el nuevo', () => {
    const m = montar();
    ev(m.puntos[1] as Element, 'pointerover');
    ev(m.puntos[10] as Element, 'pointerover');
    expect(m.tip.textContent).toContain('Ceuta');
    expect(m.activos()).toEqual([m.puntos[10]]);
  });
  it('el texto va encima del punto sin pisarlo y dentro de la caja; sin sitio arriba va debajo', () => {
    const m = montar();
    ev(m.puntos[1] as Element, 'pointerover');
    expect(m.tip.style.top).toBe('52px');
    expect(m.tip.style.left).toBe('60px');
    ev(m.puntos[0] as Element, 'pointerover');
    expect(m.tip.style.top).toBe('38px');
    expect(m.tip.style.left).toBe('50px');
  });
  it('un puntero que no es de ratón al salir no quita nada', () => {
    const m = montar();
    ev(m.puntos[2] as Element, 'pointerover');
    ev(m.puntos[2] as Element, 'pointerout', { pointerType: 'touch' });
    expect(m.activos()).toEqual([m.puntos[2]]);
  });
  it('sobre algo que no es un punto no hace nada', () => {
    const m = montar();
    ev(m.caja.querySelector('svg') as Element, 'pointerover');
    expect(m.tip.hidden).toBe(true);
  });
});

describe('activarPuntos: dedo', () => {
  it('tocar muestra, tocar otro mueve y tocar fuera quita', () => {
    const m = montar();
    ev(m.puntos[3] as Element, 'pointerdown', { pointerType: 'touch' });
    expect(m.activos()).toEqual([m.puntos[3]]);
    expect(m.tip.textContent).toContain('Balears, Illes');
    ev(m.puntos[4] as Element, 'pointerdown', { pointerType: 'touch' });
    expect(m.activos()).toEqual([m.puntos[4]]);
    ev(document.getElementById('fuera') as Element, 'pointerdown', { pointerType: 'touch' });
    expect(m.activos()).toEqual([]);
    expect(m.tip.hidden).toBe(true);
  });
  it('tocar una zona vacía del gráfico quita', () => {
    const m = montar();
    ev(m.puntos[3] as Element, 'pointerdown');
    ev(m.caja.querySelector('svg') as Element, 'pointerdown');
    expect(m.activos()).toEqual([]);
  });
  it('tocar fuera de cualquier elemento (el propio documento) también quita', () => {
    const m = montar();
    ev(m.puntos[2] as Element, 'pointerdown');
    document.dispatchEvent(new Event('pointerdown'));
    expect(m.activos()).toEqual([]);
    expect(m.tip.hidden).toBe(true);
  });
});

describe('activarPuntos: teclado', () => {
  it('el foco muestra, pasar a otro punto deja solo el nuevo y salir quita', () => {
    const m = montar();
    expect(m.puntos.every((p) => p.closest('[data-testid="scatter-point"]')?.getAttribute('tabindex') === '0')).toBe(true);
    ev(m.puntos[0] as Element, 'focusin');
    expect(m.activos()).toEqual([m.puntos[0]]);
    ev(m.puntos[0] as Element, 'focusout');
    ev(m.puntos[1] as Element, 'focusin');
    expect(m.activos()).toEqual([m.puntos[1]]);
    expect(m.tip.textContent).toContain('Aragón');
    ev(m.puntos[1] as Element, 'focusout');
    expect(m.activos()).toEqual([]);
    expect(m.tip.hidden).toBe(true);
  });
});

describe('territorioDe y puntoTitulo', () => {
  it('lee los valores servidos, sin redondear el paro', () => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [k, v] of Object.entries({ 'data-codigo': 'x', 'data-territorio': 'Melilla', 'data-renta': '15000', 'data-paro': '8.25' })) p.setAttribute(k, v);
    const t = territorioDe(p);
    expect(t).toEqual({ codigo: 'x', nombre: 'Melilla', valor_a: 15000, valor_b: 8.25 });
    expect(puntoTitulo(t)).toBe('Melilla: 15\u00a0000 €, 8,25 %');
  });
});
