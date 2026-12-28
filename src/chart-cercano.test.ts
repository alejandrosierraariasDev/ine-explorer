// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { activarChart, cercanoChart, distChart, punteroChart, puntosChart, soltarChart } from './chart-interaccion.js';
import { chartBaseExp, tablaDatosExp } from './explorador-view.js';

// Dos puntos casi encima: Madrid primero y Navarra después (Navarra tapa a Madrid).
const FILAS = [
  { etiqueta: 'Madrid', a: 8, b: 18169 },
  { etiqueta: 'Navarra', a: 7.7, b: 18349 },
];
const CAJAS: Record<string, { left: number; top: number; width: number; height: number }> = {
  Madrid: { left: 100, top: 203, width: 6, height: 8 },
  Navarra: { left: 105, top: 206, width: 8, height: 10 },
};
const punto = (f: (typeof FILAS)[number]): string => `<circle data-testid="chart-point" data-label="${f.etiqueta}" data-a="${f.a}" data-b="${f.b}" r="4"/>`;
const figura = chartBaseExp('dispersion', 'x', `<svg>${FILAS.map(punto).join('')}</svg>`, '', tablaDatosExp('Territorio', FILAS, 'Paro', 'Renta'));

function montar(): void {
  document.body.innerHTML = `<div id="raiz">${figura}</div>`;
  activarChart(document.getElementById('raiz') as HTMLElement);
  for (const p of puntosChart(document.body)) {
    const c = CAJAS[String(p.getAttribute('data-label'))];
    p.getBoundingClientRect = () => ({ ...c, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => '' }) as DOMRect;
  }
}
const pt = (nombre: string): HTMLElement => document.querySelector(`[data-label="${nombre}"]`) as HTMLElement;
const tip = (): HTMLElement => document.querySelector('[data-testid="chart-tooltip"]') as HTMLElement;
const anuncio = (): HTMLElement => document.querySelector('[data-testid="chart-announcer"]') as HTMLElement;
const evento = (el: Element, tipo: string, extra: Record<string, unknown>): void => {
  const e = new Event(tipo, { bubbles: true, cancelable: true });
  Object.assign(e, extra);
  el.dispatchEvent(e);
};
const MADRID = 'Madrid: Paro 8; Renta 18169';
const NAVARRA = 'Navarra: Paro 7,7; Renta 18349';

beforeEach(montar);
afterEach(() => {
  for (const t of ['pointerover', 'pointermove', 'pointerout', 'pointerdown', 'focusin', 'focusout']) document.removeEventListener(t, punteroChart);
  for (const t of ['click', 'pointercancel', 'keydown']) document.removeEventListener(t, soltarChart);
});

describe('distancia y punto más cercano', () => {
  it('la distancia es al cuadrado desde el centro de la caja', () => {
    expect(distChart(pt('Madrid'), 103, 207)).toBe(0);
    expect(distChart(pt('Madrid'), 106, 211)).toBe(25);
    expect(distChart(pt('Navarra'), 106, 209)).toBe(13);
  });
  it('elige el centro más cercano aunque el destino sea otro', () => {
    expect(cercanoChart(document.body, 103, 207, pt('Navarra'))).toBe(pt('Madrid'));
    expect(cercanoChart(document.body, 109, 211, pt('Madrid'))).toBe(pt('Navarra'));
  });
  it('si empatan con el destino, se queda el destino', () => {
    // (106, 209): a Madrid 9 + 4 = 13 y a Navarra 9 + 4 = 13.
    expect(cercanoChart(document.body, 106, 209, pt('Navarra'))).toBe(pt('Navarra'));
    expect(cercanoChart(document.body, 106, 209, pt('Madrid'))).toBe(pt('Madrid'));
  });
  it('sin puntos devuelve el destino', () => {
    const vacia = document.createElement('div');
    expect(cercanoChart(vacia, 103, 207, pt('Navarra'))).toBe(pt('Navarra'));
  });
});

describe('el toque y el ratón eligen el punto tocado', () => {
  it('un toque en el centro de Madrid, aunque lo tape Navarra, muestra Madrid', () => {
    evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch', clientX: 103, clientY: 207 });
    expect(tip().textContent).toBe(MADRID);
    expect(anuncio().textContent).toBe(MADRID);
    expect(pt('Madrid').classList.contains('chart-activo')).toBe(true);
    expect(pt('Navarra').classList.contains('chart-activo')).toBe(false);
  });
  it('un toque en el centro de Navarra muestra Navarra', () => {
    evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch', clientX: 109, clientY: 211 });
    expect(tip().textContent).toBe(NAVARRA);
  });
  it('el ratón que se mueve hacia el centro de Madrid acaba en Madrid', () => {
    evento(pt('Navarra'), 'pointerover', { pointerType: 'mouse', clientX: 110, clientY: 212 });
    expect(tip().textContent).toBe(NAVARRA);
    evento(pt('Navarra'), 'pointermove', { pointerType: 'mouse', clientX: 102, clientY: 206 });
    expect(tip().textContent).toBe(MADRID);
  });
  it('sin coordenadas o con el foco se usa el destino', () => {
    evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch' });
    expect(tip().textContent).toBe(NAVARRA);
    evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch', clientX: 103 });
    expect(tip().textContent).toBe(NAVARRA);
    evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch', clientY: 207 });
    expect(tip().textContent).toBe(NAVARRA);
    evento(pt('Navarra'), 'focusin', { clientX: 103, clientY: 207 });
    expect(tip().textContent).toBe(NAVARRA);
  });
});

describe('el foco que provoca el toque no pisa la elección', () => {
  it('el toque enfoca Madrid y el foco del navegador sobre Navarra vuelve a Madrid', () => {
    evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch', clientX: 103, clientY: 207 });
    expect(document.activeElement).toBe(pt('Madrid'));
    pt('Navarra').focus();
    expect(document.activeElement).toBe(pt('Madrid'));
    expect(tip().textContent).toBe(MADRID);
    expect(anuncio().textContent).toBe(MADRID);
    expect(pt('Navarra').classList.contains('chart-activo')).toBe(false);
  });
  it('el clic termina el gesto: después el foco va donde se pida', () => {
    evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch', clientX: 103, clientY: 207 });
    const caja = document.querySelector('.chart-caja') as HTMLElement;
    expect(caja.getAttribute('data-chart-toque')).toBe('0');
    evento(pt('Navarra'), 'click', {});
    expect(caja.hasAttribute('data-chart-toque')).toBe(false);
    pt('Navarra').focus();
    expect(document.activeElement).toBe(pt('Navarra'));
    expect(tip().textContent).toBe(NAVARRA);
  });
  it('cancelar el gesto o pulsar una tecla también lo olvida', () => {
    const caja = document.querySelector('.chart-caja') as HTMLElement;
    for (const tipo of ['pointercancel', 'keydown']) {
      evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch', clientX: 109, clientY: 211 });
      expect(caja.getAttribute('data-chart-toque')).toBe('1');
      evento(document.body, tipo, {});
      expect(caja.hasAttribute('data-chart-toque')).toBe(false);
    }
  });
  it('un toque sin coordenadas recuerda el destino', () => {
    evento(pt('Navarra'), 'pointerdown', { pointerType: 'touch' });
    expect(document.activeElement).toBe(pt('Navarra'));
    expect(tip().textContent).toBe(NAVARRA);
  });
});
