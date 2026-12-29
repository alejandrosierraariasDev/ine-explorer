import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { marcarTerritorioExp, montarCasillasExp, montarExp, montarFiltrosUrlExp, pintarExp, valorDeUrlExp, type CruceExp, type DocExp, type PeticionExp, type VentanaExp } from './explorador-view.js';

// FACT-94: lo que los filtros del Explorador hacen con valores vacíos, ausentes o que no existen, visto desde fuera.
const T = ['Andalucía', 'Madrid, Comunidad de', 'Ceuta'];
const cruce = (periodo: string): CruceExp => ({ periodo, territorios: T.map((nombre, i) => ({ nombre, valor_a: 10 + i, valor_b: 20 - i * 3 })) });
const LISTA = { periodos: ['2021', '2022'], cruces: { '2021': cruce('2021'), '2022': cruce('2022') } };
const peticion = (extra: Partial<PeticionExp> = {}): PeticionExp => ({ a: 'a', b: 'b', nombreA: 'A', nombreB: 'B', orden: ['a', 'b'], vigente: () => true, ...extra });
const SELECTORES = '<select id="exp-a"><option value="a" selected>a</option></select><select id="exp-b"><option value="b" selected>b</option></select><div id="exp-salida"></div>';

describe('territorio del Explorador: vacío o ausente no marca nada', () => {
  it('marcarTerritorioExp sin territorio deja igual incluso lo que no tiene nombre', () => {
    const html = '<circle data-label=""/><th scope="row"></th>';
    expect(marcarTerritorioExp(html, '')).toBe(html);
  });
  it('pintarExp marca el territorio pedido y, sin territorio, pinta la vista tal cual', async () => {
    const salida = { innerHTML: '', value: '', addEventListener: vi.fn() };
    expect(await pintarExp(salida, () => Promise.resolve(LISTA), peticion({ territorio: 'Ceuta' }))).toBe(true);
    expect(salida.innerHTML).toContain('data-label="Ceuta" data-elegido="true"');
    await pintarExp(salida, () => Promise.resolve(LISTA), peticion());
    expect(salida.innerHTML).toContain('data-label="Ceuta"');
    expect(salida.innerHTML).not.toContain('data-elegido');
  });
  it('valorDeUrlExp: el de la dirección si es válido; si no, ausente o mal formado, vacío', () => {
    expect(['?t=Ceuta', '?t=otro', '', '?t=%%%'].map((s) => valorDeUrlExp(s, 't', T))).toEqual(['Ceuta', '', '', '']);
  });
});

/** Monta el Explorador con su lista del periodo y cuenta cuántas veces pide datos. */
async function montarConPeriodo(search: string): Promise<{ dom: JSDOM; cargas: () => number }> {
  const dom = new JSDOM(`${SELECTORES}<select id="exp-periodo"></select>`);
  const cargar = vi.fn(() => Promise.resolve(LISTA));
  montarExp(dom.window.document as unknown as DocExp, cargar, ['a', 'b'], { a: 'A', b: 'B' }, search);
  await vi.waitFor(() => expect(dom.window.document.getElementById('exp-salida')?.innerHTML).toContain('con los datos de 2022'));
  return { dom, cargas: () => cargar.mock.calls.length };
}

describe('periodo del Explorador sin periodo válido en la dirección', () => {
  it('sin periodo en la dirección queda «Más reciente» y no se vuelve a pedir', async () => {
    const { dom, cargas } = await montarConPeriodo('');
    const antes = cargas();
    dom.window.document.getElementById('exp-a')?.dispatchEvent(new dom.window.Event('change'));
    expect(cargas()).toBe(antes);
    expect(dom.window.document.getElementById('exp-periodo')?.innerHTML).toBe('<option value="" selected="">Más reciente</option><option value="2021">2021</option><option value="2022">2022</option>');
  });
  it('un periodo que no existe pasa a «Más reciente», que queda elegida', async () => {
    const { dom } = await montarConPeriodo('?periodo=valor-inexistente');
    expect(dom.window.document.getElementById('exp-periodo')?.innerHTML).toContain('<option value="" selected="">Más reciente</option>');
  });
});

describe('dirección del Explorador al cambiar los filtros', () => {
  it('cada cambio añade una entrada al historial, sin título', () => {
    const dom = new JSDOM('<select id="exp-territorio"><option value="">Todos</option><option value="Ceuta">Ceuta</option></select><select id="exp-periodo"></select>');
    const pushState = vi.fn();
    const win: VentanaExp = { location: { pathname: '/e', search: '', hash: '' }, history: { pushState } };
    montarFiltrosUrlExp(dom.window.document as unknown as DocExp, win, T);
    const terr = dom.window.document.getElementById('exp-territorio') as HTMLSelectElement;
    terr.value = 'Ceuta';
    terr.dispatchEvent(new dom.window.Event('change'));
    expect(pushState.mock.calls).toEqual([[null, '', '/e?territorio=Ceuta']]);
  });
  it('sin la lista del periodo no toca nada', () => {
    const dom = new JSDOM('<select id="exp-territorio"><option value="">Todos</option><option value="Ceuta" selected>Ceuta</option></select>');
    const win: VentanaExp = { location: { pathname: '/e', search: '?territorio=Ceuta', hash: '' }, history: { pushState: vi.fn() } };
    const terr = dom.window.document.getElementById('exp-territorio') as HTMLSelectElement;
    terr.value = '';
    expect(() => montarFiltrosUrlExp(dom.window.document as unknown as DocExp, win, T)).not.toThrow();
    expect(terr.value).toBe('');
  });
  it('sin la lista del territorio tampoco falla', () => {
    const doc = new JSDOM('<select id="exp-periodo"></select>').window.document;
    const win: VentanaExp = { location: { pathname: '/e', search: '?territorio=Ceuta', hash: '' }, history: { pushState: vi.fn() } };
    expect(() => montarFiltrosUrlExp(doc as unknown as DocExp, win, T)).not.toThrow();
  });
});

/** Casillas p, q y x (x no es válido) con los selectores en p y q. */
function casillas(search: string): { dom: JSDOM; marcadas: () => string[] } {
  const opciones = ['p', 'q', 'r'].map((v) => `<option value="${v}">${v}</option>`).join('');
  const dom = new JSDOM(`<select id="exp-a">${opciones}</select><select id="exp-b">${opciones}</select><div data-testid="explorador-indicadores"><input type="checkbox" value="p"><input type="checkbox" value="q"><input type="checkbox" value="r"><input type="checkbox" value="x"></div>`);
  const doc = dom.window.document;
  (doc.getElementById('exp-b') as HTMLSelectElement).value = 'q';
  const win = { location: { pathname: '/e', search, hash: '' }, history: { pushState: vi.fn(), replaceState: vi.fn() } };
  montarCasillasExp(doc as unknown as Parameters<typeof montarCasillasExp>[0], win, ['p', 'q', 'r']);
  const marcadas = (): string[] => Array.from(doc.querySelectorAll('input'), (c) => c).filter((c) => c.checked).map((c) => c.value);
  return { dom, marcadas };
}

describe('casillas del Explorador y la dirección', () => {
  it('solo marcan los indicadores válidos de la dirección', () => {
    expect(casillas('?indicadores=x,p').marcadas()).toEqual(['p']);
  });
  it('cambiar un selector antes de tocar ninguna casilla reajusta las casillas', () => {
    const { dom, marcadas } = casillas('');
    expect(marcadas()).toEqual(['p', 'q']);
    const a = dom.window.document.getElementById('exp-a') as HTMLSelectElement;
    a.value = 'r';
    a.dispatchEvent(new dom.window.Event('change'));
    expect(marcadas()).toEqual(['q', 'r']);
  });
});
