import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { montarExp, type CruceExp, type DocExp } from './explorador-view.js';

// FACT-94: montarExp con las listas de territorio y periodo, llamado directamente (no como script servido): la lista del
// periodo se rellena con los periodos del par, conserva el de la dirección si el par lo tiene y una respuesta ya pasada
// (de una elección anterior) no la pisa.
const T = ['Andalucía', 'Madrid, Comunidad de', 'Ceuta'];
const cruce = (periodo: string): CruceExp => ({ periodo, territorios: T.map((nombre, i) => ({ nombre, valor_a: 10 + i, valor_b: 20 - i * 3 })) });
const listaDe = (periodos: string[]): unknown => ({ periodos, cruces: Object.fromEntries(periodos.map((p) => [p, cruce(p)])) });
const HTML =
  '<select id="exp-a"><option value="a" selected>a</option></select><select id="exp-b"><option value="b" selected>b</option></select>' +
  '<select id="exp-territorio"><option value="">Todos</option><option value="Ceuta">Ceuta</option></select>' +
  '<select id="exp-periodo"><option value="">Más reciente</option></select><div id="exp-salida"></div>';

function montar(cargar: (ruta: string) => Promise<unknown>, search = ''): { dom: JSDOM; per: HTMLSelectElement; salida: HTMLElement } {
  const dom = new JSDOM(HTML);
  const doc = dom.window.document;
  montarExp(doc as unknown as DocExp, cargar, ['a', 'b'], { a: 'A', b: 'B' }, search);
  return { dom, per: doc.getElementById('exp-periodo') as HTMLSelectElement, salida: doc.getElementById('exp-salida') as HTMLElement };
}

const valores = (per: HTMLSelectElement): string[] => Array.from(per.options, (o) => o.value);

describe('montarExp con la lista del periodo', () => {
  it('el periodo de la dirección que el par tiene queda elegido en la lista', async () => {
    const { per, salida } = montar(() => Promise.resolve(listaDe(['2021', '2022'])), '?periodo=2021');
    await vi.waitFor(() => expect(valores(per)).toEqual(['', '2021', '2022']));
    expect(per.value).toBe('2021');
    await vi.waitFor(() => expect(salida.innerHTML).toContain('con los datos de 2021'));
  });
  it('el periodo de la dirección que el par no tiene pasa a «Más reciente»', async () => {
    const { per, salida } = montar(() => Promise.resolve(listaDe(['2021', '2022'])), '?periodo=valor-inexistente');
    await vi.waitFor(() => expect(valores(per)).toEqual(['', '2021', '2022']));
    expect(per.value).toBe('');
    await vi.waitFor(() => expect(salida.innerHTML).toContain('con los datos de 2022'));
  });
  it('elegir un periodo en la lista lo pide y lo dibuja', async () => {
    const pedidas: string[] = [];
    const { dom, per, salida } = montar((ruta) => {
      pedidas.push(ruta);
      return Promise.resolve(listaDe(['2021', '2022']));
    });
    await vi.waitFor(() => expect(valores(per)).toEqual(['', '2021', '2022']));
    per.value = '2021';
    per.dispatchEvent(new dom.window.Event('change'));
    expect(pedidas.filter((r) => r.endsWith('/periodos.json'))).toHaveLength(2);
    await vi.waitFor(() => expect(salida.innerHTML).toContain('con los datos de 2021'));
    expect(per.value).toBe('2021');
  });
  it('los periodos de una petición ya pasada no pisan la lista de la vigente', async () => {
    const pendientes: Array<(v: unknown) => void> = [];
    const { dom, per } = montar(() => new Promise((resolver) => pendientes.push(resolver)));
    const terr = dom.window.document.getElementById('exp-territorio') as HTMLSelectElement;
    terr.value = 'Ceuta';
    terr.dispatchEvent(new dom.window.Event('change'));
    expect(pendientes).toHaveLength(2);
    pendientes[0]?.(listaDe(['1999', '2000']));
    await new Promise((r) => setTimeout(r, 0));
    expect(valores(per)).toEqual(['']);
    pendientes[1]?.(listaDe(['2021', '2022']));
    await vi.waitFor(() => expect(valores(per)).toEqual(['', '2021', '2022']));
  });
});
