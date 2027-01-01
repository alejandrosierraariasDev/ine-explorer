import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { abrirVista, PLAZO_PREPARAR, prepararVistas, cuenta, elegir, filtro, PLAZO_VISTA } from '../tests/vistas-dom.js';
import { consultaFiltrosExp, cruceParExp, elegidoExp, filtrosDeUrlExp, marcarTerritorioExp, montarExp, montarFiltrosUrlExp, montarUrlExp, opcionesPeriodoExp, parExp, type CruceExp, type DocExp, type PeticionExp, type VentanaExp } from './explorador-view.js';

beforeAll(prepararVistas, PLAZO_PREPARAR);

// FACT-94: el Explorador tiene filtro de territorio («Todos» o uno, que se marca en la vista) y de periodo («Más reciente»
// o uno de los periodos en común del par); los dos van a la dirección y uno que no existe abre con el de por defecto.
const T = ['Andalucía', 'Madrid, Comunidad de', 'Ceuta'];
const cruce = (periodo: string, n = 3): CruceExp => ({ periodo, territorios: T.slice(0, n).map((nombre, i) => ({ nombre, valor_a: 10 + i, valor_b: 20 - i * 3 })) });
const ORDEN = ['a', 'b'];
const peticion = (extra: Partial<PeticionExp> = {}): PeticionExp => ({ a: 'a', b: 'b', nombreA: 'A', nombreB: 'B', orden: ORDEN, vigente: () => true, ...extra });

describe('territorio y periodo del Explorador en la dirección', () => {
  it('filtrosDeUrlExp: cada uno si existe; si no (o mal formado), el de por defecto, sin tocar el otro', () => {
    expect(filtrosDeUrlExp('?territorio=Ceuta&periodo=2022', T, ['2021', '2022'])).toEqual({ territorio: 'Ceuta', periodo: '2022' });
    expect(filtrosDeUrlExp('?territorio=territorio-inexistente&periodo=2022', T, ['2022'])).toEqual({ territorio: '', periodo: '2022' });
    expect(filtrosDeUrlExp('?territorio=Ceuta&periodo=valor-inexistente', T, ['2022'])).toEqual({ territorio: 'Ceuta', periodo: '' });
    expect(filtrosDeUrlExp('?territorio=%%%&periodo=%%%', T, ['2022'])).toEqual({ territorio: '', periodo: '' });
    expect(filtrosDeUrlExp('', T, [])).toEqual({ territorio: '', periodo: '' });
  });
  it('consultaFiltrosExp: pone los elegidos, quita los vacíos y conserva el resto', () => {
    expect(consultaFiltrosExp('?indicadores=a,b&territorio=X', 'Ceuta', '2022')).toBe('?indicadores=a%2Cb&territorio=Ceuta&periodo=2022');
    expect(consultaFiltrosExp('?territorio=X&periodo=1&z=1', '', '')).toBe('?z=1');
  });
  it('montarFiltrosUrlExp: pone el territorio de la dirección y escribe la dirección en cada cambio', () => {
    const dom = new JSDOM(`<select id="exp-territorio"><option value="">Todos</option><option value="Ceuta">Ceuta</option></select><select id="exp-periodo"><option value="">Más reciente</option><option value="2022">2022</option></select>`);
    const doc = dom.window.document;
    const urls: string[] = [];
    const win: VentanaExp = { location: { pathname: '/explorador.html', search: '?territorio=Ceuta&indicadores=a,b', hash: '#h' }, history: { pushState: (_e, _t, u) => urls.push(u) } };
    montarUrlExp(doc as unknown as DocExp, win, ['a', 'b'], T);
    const [terr, per] = [doc.getElementById('exp-territorio'), doc.getElementById('exp-periodo')] as HTMLSelectElement[];
    expect(terr?.value).toBe('Ceuta');
    (per as HTMLSelectElement).value = '2022';
    per?.dispatchEvent(new dom.window.Event('change'));
    (terr as HTMLSelectElement).value = '';
    terr?.dispatchEvent(new dom.window.Event('change'));
    expect(urls).toEqual(['/explorador.html?indicadores=a%2Cb&territorio=Ceuta&periodo=2022#h', '/explorador.html?indicadores=a%2Cb&periodo=2022#h']);
  });
  it('montarFiltrosUrlExp sin las listas no hace nada; un territorio que no existe deja «Todos»', () => {
    const pushState = vi.fn();
    const win: VentanaExp = { location: { pathname: '/', search: '?territorio=territorio-inexistente', hash: '' }, history: { pushState } };
    expect(() => montarFiltrosUrlExp({ getElementById: () => null }, win, T)).not.toThrow();
    const doc = new JSDOM('<select id="exp-territorio"><option value="">Todos</option><option value="Ceuta" selected>Ceuta</option></select><select id="exp-periodo"></select>').window.document;
    montarFiltrosUrlExp(doc as unknown as DocExp, win, T);
    expect((doc.getElementById('exp-territorio') as HTMLSelectElement).value).toBe('');
    expect(pushState).not.toHaveBeenCalled();
  });
});

describe('periodo y territorio en la vista del par', () => {
  it('opcionesPeriodoExp: «Más reciente» y los periodos, con el elegido', () => {
    expect(opcionesPeriodoExp(['2021', '2022'], '2021')).toBe('<option value="">Más reciente</option><option value="2021" selected>2021</option><option value="2022">2022</option>');
    expect(opcionesPeriodoExp(['<x>'], '')).toBe('<option value="" selected>Más reciente</option><option value="&lt;x&gt;">&lt;x&gt;</option>');
  });
  it('marcarTerritorioExp marca los puntos y las filas del territorio; sin territorio, nada', () => {
    const html = '<circle data-label="Ceuta" r="6"/><th scope="row">Ceuta</th><circle data-label="Melilla"/>';
    expect(marcarTerritorioExp(html, 'Ceuta')).toBe('<circle data-label="Ceuta" data-elegido="true" r="6"/><th scope="row" data-elegido="true">Ceuta</th><circle data-label="Melilla"/>');
    expect(marcarTerritorioExp(html, '')).toBe(html);
    expect(marcarTerritorioExp('<th scope="row">A &amp; B</th>', 'A & B')).toBe('<th scope="row" data-elegido="true">A &amp; B</th>');
  });
  it('elegidoExp usa el periodo pedido si tiene 3 o más territorios; si no, o si no existe, el último', async () => {
    const datos: Record<string, CruceExp> = { '2020': cruce('2020'), '2021': cruce('2021', 2), '2022': cruce('2022') };
    const leidos: string[] = [];
    const leer = (p: string): Promise<unknown> => (leidos.push(p), Promise.resolve(datos[p] ?? null));
    const par = parExp('a', 'b', ORDEN);
    const periodos = ['2020', '2021', '2022'];
    expect(await elegidoExp(leer, par, periodos, peticion({ periodo: '2020' }))).toContain('con los datos de 2020');
    expect(await elegidoExp(leer, par, periodos, peticion({ periodo: '2021' }))).toContain('con los datos de 2022');
    expect(await elegidoExp(leer, par, periodos, peticion({ periodo: 'valor-inexistente' }))).toContain('con los datos de 2022');
    expect(await elegidoExp(leer, par, periodos, peticion())).toContain('con los datos de 2022');
    expect(leidos).toEqual(['2020', '2021', '2022', '2022', '2022']);
  });
  it('elegidoExp: un periodo pedido sin datos pasa al último', async () => {
    const leer = (p: string): Promise<unknown> => Promise.resolve(p === '2022' ? cruce('2022') : null);
    expect(await elegidoExp(leer, parExp('a', 'b', ORDEN), ['2021', '2022'], peticion({ periodo: '2021' }))).toContain('con los datos de 2022');
  });
  it('cruceParExp avisa de los periodos en común del par en cuanto los conoce (también si no hay ninguno)', async () => {
    const vistos: string[][] = [];
    const lista = { periodos: ['2021', '2022'], cruces: { '2021': cruce('2021'), '2022': cruce('2022') } };
    await cruceParExp(() => Promise.resolve(lista), peticion({ alPeriodos: (ps) => vistos.push(ps) }));
    await cruceParExp(() => Promise.resolve({ periodos: [] }), peticion({ alPeriodos: (ps) => vistos.push(ps) }));
    expect(vistos).toEqual([['2021', '2022'], []]);
  });
});

const lista = (doc: Document): boolean => doc.querySelectorAll('[data-testid="filtro-periodo"] option').length > 1 && doc.querySelector('[data-testid="chart-point"]') !== null;

describe('página del Explorador con territorio y periodo', () => {
  it('el periodo se rellena con los del par; elegir uno lo dibuja y lo escribe; el territorio se marca', async () => {
    const v = await abrirVista('/explorador.html', '', lista);
    const opciones = Array.from(filtro(v.doc, 'filtro-periodo').options, (o) => o.value);
    expect(opciones[0]).toBe('');
    expect(opciones.length).toBeGreaterThan(2);
    const primero = opciones[1] as string;
    elegir(v, 'filtro-periodo', primero);
    expect(v.dom.window.location.search).toBe(`?periodo=${primero}`);
    await vi.waitFor(() => expect(v.doc.querySelector('[data-testid="chart-proposal"]')?.textContent).toContain(`con los datos de ${primero}`));
    elegir(v, 'filtro-territorio', 'Ceuta');
    expect(new URLSearchParams(v.dom.window.location.search).get('territorio')).toBe('Ceuta');
    await vi.waitFor(() => expect(v.doc.querySelector('[data-testid="chart-point"][data-label="Ceuta"]')?.getAttribute('data-elegido')).toBe('true'));
    expect(filtro(v.doc, 'filtro-periodo').value).toBe(primero);
  }, PLAZO_VISTA);
  it('un territorio o un periodo que no existen abren con «Todos» y «Más reciente», sin error', async () => {
    const v = await abrirVista('/explorador.html', '?territorio=territorio-inexistente&periodo=valor-inexistente', lista);
    expect([filtro(v.doc, 'filtro-territorio').value, filtro(v.doc, 'filtro-periodo').value]).toEqual(['', '']);
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
    expect(v.doc.querySelector('[data-elegido]')).toBeNull();
  }, PLAZO_VISTA);
  it('un periodo válido de la dirección se elige al llegar los periodos del par', async () => {
    const v = await abrirVista('/explorador.html', '?territorio=Ceuta', lista);
    const p = Array.from(filtro(v.doc, 'filtro-periodo').options, (o) => o.value)[1] as string;
    const w = await abrirVista('/explorador.html', `?periodo=${p}&territorio=Ceuta`, lista);
    expect([filtro(w.doc, 'filtro-territorio').value, filtro(w.doc, 'filtro-periodo').value]).toEqual(['Ceuta', p]);
  }, PLAZO_VISTA);
});

describe('montarExp sin listas de filtros', () => {
  it('sigue dibujando el par como antes', async () => {
    const dom = new JSDOM('<select id="exp-a"><option value="a" selected>a</option></select><select id="exp-b"><option value="b" selected>b</option></select><div id="exp-salida"></div>');
    const lista2 = { periodos: ['2022'], cruces: { '2022': cruce('2022') } };
    montarExp(dom.window.document as unknown as DocExp, () => Promise.resolve(lista2), ORDEN, { a: 'A', b: 'B' });
    await vi.waitFor(() => expect(dom.window.document.getElementById('exp-salida')?.innerHTML).toContain('con los datos de 2022'));
  });
});
