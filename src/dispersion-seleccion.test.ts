// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { dispersion, type CruceDatos } from './chart.js';
import { montarDispersion, remarcadorDe, type DocDisp, type NodoDisp } from './relaciones-view.js';

const DATOS: CruceDatos = {
  periodo: '2022',
  territorios: [
    { codigo: 'a', nombre: 'Andalucía', valor_a: 11000, valor_b: 20.5 },
    { codigo: 'b', nombre: 'Aragón', valor_a: 16717, valor_b: 8.1 },
  ],
};

const IDS = ['rel-sel-nombre', 'rel-sel-renta', 'rel-sel-paro'];

function preparar(sin?: string): { caja: HTMLElement; grupos: Element[]; nombre: HTMLElement | null } {
  const fichas = IDS.filter((id) => id !== sin).map((id) => `<p id="${id}"></p>`).join('');
  document.body.innerHTML = `<div id="rel-dispersion"></div>${fichas}`;
  const caja = document.getElementById('rel-dispersion') as HTMLElement;
  caja.innerHTML = dispersion(DATOS, 360);
  return { caja, grupos: Array.from(caja.querySelectorAll('[data-testid="scatter-point"]')), nombre: document.getElementById('rel-sel-nombre') };
}

const clic = (el: Element | undefined): void => {
  el?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
};

describe('remarcadorDe', () => {
  it('con la ficha completa conecta la selección: un clic marca el punto y rellena el nombre', () => {
    const { caja, grupos, nombre } = preparar();
    const remarcar = remarcadorDe(document as unknown as DocDisp, caja as unknown as NodoDisp);
    clic(grupos[1]);
    expect(grupos.map((g) => g.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(nombre?.textContent).toBe('Aragón');
    caja.innerHTML = dispersion(DATOS, 700);
    remarcar();
    expect(Array.from(caja.querySelectorAll('[data-testid="scatter-point"]')).map((g) => g.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  });

  it.each(IDS)('sin «%s» no conecta la selección y devuelve una función vacía', (id) => {
    const { caja, grupos } = preparar(id);
    const remarcar = remarcadorDe(document as unknown as DocDisp, caja as unknown as NodoDisp);
    expect(() => {
      remarcar();
    }).not.toThrow();
    clic(grupos[0]);
    expect(grupos.map((g) => g.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
  });

  it('con la ficha completa pero una caja sin querySelectorAll devuelve una función vacía', () => {
    preparar();
    const oyentes: string[] = [];
    const caja = { innerHTML: '', textContent: null, clientWidth: 0, addEventListener: (t: string) => { oyentes.push(t); } };
    const remarcar = remarcadorDe(document as unknown as DocDisp, caja);
    expect(() => {
      remarcar();
    }).not.toThrow();
    expect(oyentes).toEqual([]);
  });
});

describe('montarDispersion: la selección sobrevive al redibujo', () => {
  it('tras elegir un punto y cambiar el ancho, el punto nuevo sigue marcado', async () => {
    preparar();
    const oyentes = new Map<string, () => void>();
    const win = { addEventListener: (t: string, f: () => void) => oyentes.set(t, f), setTimeout: () => undefined };
    await montarDispersion(document as unknown as DocDisp, () => Promise.resolve(DATOS), win, 'x');
    const caja = document.getElementById('rel-dispersion') as HTMLElement;
    const puntos = (): Element[] => Array.from(caja.querySelectorAll('[data-testid="scatter-point"]'));
    clic(puntos()[1]);
    const antes = puntos()[1];
    oyentes.get('resize')?.();
    expect(puntos()[1]).not.toBe(antes);
    expect(puntos().map((g) => g.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  });
});
