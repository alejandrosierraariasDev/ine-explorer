// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { activarPuntos, dispersion, type CruceDatos } from './chart.js';

const DATOS: CruceDatos = { periodo: '2022', territorios: ['Uno', 'Dos', 'Tres'].map((nombre, i) => ({ codigo: `c${i}`, nombre, valor_a: 11000 + i * 900, valor_b: 5 + i })) };

describe('etiqueta del punto justo en el borde de arriba', () => {
  it('con el sitio exacto encima, va encima (top 0px)', () => {
    document.body.innerHTML = '<div id="f"><div id="c"></div><div id="t" hidden></div></div>';
    const [figura, caja, tip] = ['f', 'c', 't'].map((id) => document.getElementById(id) as HTMLElement) as [HTMLElement, HTMLElement, HTMLElement];
    caja.innerHTML = dispersion(DATOS, 640);
    figura.getBoundingClientRect = () => ({ left: 10, top: 20, width: 300, height: 200 }) as DOMRect;
    Object.defineProperty(tip, 'offsetWidth', { value: 100 });
    Object.defineProperty(tip, 'offsetHeight', { value: 20 });
    const p = caja.querySelector('.punto-disp') as SVGCircleElement;
    p.getBoundingClientRect = () => ({ left: 100, top: 48, width: 20, height: 20 }) as DOMRect;
    activarPuntos(document, caja, figura, tip);
    p.dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(tip.style.top).toBe('0px');
  });
});
