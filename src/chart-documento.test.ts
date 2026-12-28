// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { docChart, fueraChart, prepararChart, soltarChart } from './chart-interaccion.js';
import { chartBaseExp, tablaDatosExp } from './explorador-view.js';

const FILAS = [{ etiqueta: 'Madrid', a: 1, b: 2 }];
function montar(): HTMLElement {
  const svg = '<svg><circle data-testid="chart-point" data-label="Madrid" data-a="1" data-b="2" r="4"/></svg>';
  document.body.innerHTML = `<div id="raiz">${chartBaseExp('dispersion', 'x', svg, '', tablaDatosExp('Territorio', FILAS, 'Paro', 'Renta'))}</div>`;
  prepararChart(document.querySelector('.exp-chart') as Element);
  return document.querySelector('.chart-caja') as HTMLElement;
}
const suceso = (tipo: string, target: EventTarget): Event => ({ type: tipo, target }) as unknown as Event;

describe('sucesos que llegan al propio documento', () => {
  it('el documento de un suceso es el de su elemento o el propio documento', () => {
    expect(docChart(suceso('click', document.body))).toBe(document);
    expect(docChart(suceso('click', document))).toBe(document);
  });
  it('un clic sobre el documento olvida el punto elegido por un toque', () => {
    const caja = montar();
    caja.setAttribute('data-chart-toque', '0');
    soltarChart(suceso('click', document));
    expect(caja.hasAttribute('data-chart-toque')).toBe(false);
  });
  it('un toque sobre el documento oculta el cuadro', () => {
    const caja = montar();
    const tip = caja.querySelector('[data-testid="chart-tooltip"]') as HTMLElement;
    tip.hidden = false;
    fueraChart(suceso('pointerdown', document));
    expect(tip.hidden).toBe(true);
  });
});
