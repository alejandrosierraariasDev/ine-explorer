import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { AREAS_MARCO, AREAS_STYLE, SECCION_RELACIONES } from './ocupados-page.js';
import { TERRITORIOS } from './ocupados.js';
import { anioDeTramo, aniosAreas, aplicarInicio, guardarFiltros, leerFiltros, montarAreas, ocultosDeSerie, periodoDeTramo, selectorHtml, serieDe, tramoDeAnio, tramoDePeriodo, type DocAreas, type Fila, type PiezasAreas, type WinAreas } from './ocupados-view.js';

const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const fila = (periodo: string, k = 0): Fila => ({ periodo, agricultura: 800 + k, industria: 3000 + k, construccion: 1500 + k, servicios: 17000 + k });
const PERIODOS = ['2019-T1', '2019-T2', '2019-T3', '2019-T4', '2020-T1', '2020-T2', '2020-T3', '2020-T4', '2021-T1'];
const FILAS = PERIODOS.map((p, k) => fila(p, k));
const PIEZAS: PiezasAreas = { estilo: AREAS_STYLE, marco: AREAS_MARCO, nombres: NOMBRES, seccion: SECCION_RELACIONES, territorios: [...TERRITORIOS] };

type W = JSDOM['window'];

function pagina(url: string): JSDOM {
  return new JSDOM('<body><main></main></body>', { url, pretendToBeVisual: true });
}
const ejecutar = async (dom: JSDOM, load = vi.fn().mockResolvedValue({ datos: FILAS, fuente_url: 'https://www.ine.es/x' })): Promise<ReturnType<typeof vi.fn>> => {
  await montarAreas(dom.window.document as unknown as DocAreas, PIEZAS, 'data/ocupados-sector/espana.json', load, dom.window);
  return load;
};
const sel = (w: W, id: string): HTMLSelectElement => w.document.getElementById(id) as HTMLSelectElement;
function elegir(w: W, id: string, valor: string): void {
  const s = sel(w, id);
  s.value = valor;
  s.dispatchEvent(new w.Event('change'));
}
const query = (w: W): URLSearchParams => new URLSearchParams(w.location.search);
function tecla(w: W, cual: 'ini' | 'fin', key: string, veces = 1): void {
  const asa = w.document.getElementById(`oc-asa-${cual}`) as HTMLElement;
  for (let k = 0; k < veces; k++) asa.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true }));
}
/** Deja el tramo en los trimestres de 2020 (índices 4 a 7) moviendo las asas desde la serie completa. */
const tramo2020 = (w: W): void => {
  tecla(w, 'ini', 'ArrowRight', 4);
  tecla(w, 'fin', 'ArrowLeft');
};
const pulsarLeyenda = (w: W, ...sectores: string[]): void => {
  for (const id of sectores) (w.document.querySelector(`[data-boton="${id}"]`) as HTMLElement).click();
};
const valor = (w: W, id: string): string | null | undefined => w.document.getElementById(id)?.getAttribute('aria-valuenow');
const pulsado = (w: W, id: string): string | null | undefined => w.document.querySelector(`[data-boton="${id}"]`)?.getAttribute('aria-pressed');

describe('ayudas de periodo y serie', () => {
  it('aniosAreas deja solo los años con al menos dos trimestres', () => {
    expect(aniosAreas(FILAS)).toEqual(['2019', '2020']);
    expect(aniosAreas([fila('2019-T1')])).toEqual([]);
  });
  it('tramoDeAnio da los índices del año, null si es toda la serie, vacío o desconocido', () => {
    expect(tramoDeAnio(FILAS, '2020')).toEqual([4, 7]);
    expect(tramoDeAnio(FILAS, '2019')).toEqual([0, 3]);
    expect(tramoDeAnio(FILAS, '')).toBeNull();
    expect(tramoDeAnio(FILAS, '1999')).toBeNull();
    expect(tramoDeAnio(FILAS.slice(0, 4), '2019')).toBeNull();
  });
  it('anioDeTramo devuelve el año de un tramo exacto, o vacío', () => {
    expect(anioDeTramo(FILAS, [4, 7])).toBe('2020');
    expect(anioDeTramo(FILAS, [4, 6])).toBe('');
    expect(anioDeTramo(FILAS, [0, 7])).toBe('');
    expect(anioDeTramo(FILAS, null)).toBe('');
    expect(anioDeTramo(FILAS, undefined)).toBe('');
  });
  it('periodoDeTramo: vacío sin tramo, el año si es exacto y, si no, los dos extremos', () => {
    expect(periodoDeTramo(FILAS, null)).toBe('');
    expect(periodoDeTramo(FILAS, undefined)).toBe('');
    expect(periodoDeTramo(FILAS, [4, 7])).toBe('2020');
    expect(periodoDeTramo(FILAS, [1, 7])).toBe('2019T2-2020T4');
    expect(periodoDeTramo(FILAS, [0, 4])).toBe('2019T1-2020T1');
  });
});

describe('ayudas de periodo y serie: lectura e inversas', () => {
  it('tramoDePeriodo lee un año o un tramo AAAATn-AAAATn; lo demás es null', () => {
    expect(tramoDePeriodo(FILAS, '2020')).toEqual([4, 7]);
    expect(tramoDePeriodo(FILAS, '2019T2-2020T4')).toEqual([1, 7]);
    expect(tramoDePeriodo(FILAS, '2019T1-2020T1')).toEqual([0, 4]);
    expect(tramoDePeriodo(FILAS, '2020T1-2021T1')).toEqual([4, 8]);
    expect(tramoDePeriodo(FILAS, '2019T1-2021T1')).toBeNull();
    expect(tramoDePeriodo(FILAS, '2020T4-2019T2')).toBeNull();
    expect(tramoDePeriodo(FILAS, '2020T1-2020T1')).toBeNull();
    expect(tramoDePeriodo(FILAS, '1999T1-2020T1')).toBeNull();
    expect(tramoDePeriodo(FILAS, '2019T2-2030T1')).toBeNull();
    expect(tramoDePeriodo(FILAS, '2019T2-2020T1-2020T4')).toBeNull();
    expect(tramoDePeriodo(FILAS, 'x2019T2-2020T1')).toBeNull();
    expect(tramoDePeriodo(FILAS, '2019T2')).toBeNull();
    expect(tramoDePeriodo(FILAS, '1999')).toBeNull();
    expect(tramoDePeriodo(FILAS, '')).toBeNull();
  });
  it('ocultosDeSerie y serieDe son inversas', () => {
    expect(ocultosDeSerie('')).toEqual([]);
    expect(ocultosDeSerie('industria')).toEqual(['agricultura', 'construccion', 'servicios']);
    expect(ocultosDeSerie('servicios,industria')).toEqual(['agricultura', 'construccion']);
    expect(ocultosDeSerie('agricultura,industria,construccion')).toEqual(['servicios']);
    expect(ocultosDeSerie('ninguna')).toEqual(['agricultura', 'industria', 'construccion', 'servicios']);
    expect(ocultosDeSerie('otra,industria,x')).toEqual(['agricultura', 'construccion', 'servicios']);
    expect(ocultosDeSerie('otra,x')).toEqual([]);
    expect(serieDe([])).toBe('');
    expect(serieDe(['agricultura'])).toBe('industria,construccion,servicios');
    expect(serieDe(['agricultura', 'construccion'])).toBe('industria,servicios');
    expect(serieDe(['agricultura', 'construccion', 'servicios'])).toBe('industria');
    expect(serieDe(['agricultura', 'industria', 'construccion', 'servicios'])).toBe('ninguna');
  });
});

describe('ayudas de HTML y de la dirección', () => {
  it('selectorHtml elige el territorio dado', () => {
    const h = selectorHtml([...TERRITORIOS], 'madrid');
    expect(h).toContain('<option value="madrid" selected>Madrid</option>');
    expect(h).toContain('<option value="espana">España</option>');
    expect(selectorHtml([])).toBe('');
  });
  it('leerFiltros lee territorio por su nombre, periodo y serie; ignora lo que no existe; sin dirección, los por defecto', () => {
    const t = [...TERRITORIOS];
    expect(leerFiltros({ location: { search: '?territorio=Madrid&periodo=2020&serie=industria' }, addEventListener: () => undefined }, t)).toEqual({ slug: 'madrid', periodo: '2020', serie: 'industria' });
    expect(leerFiltros({ location: { search: '?territorio=Narnia&serie=x,industria' } } as unknown as WinAreas, t)).toEqual({ slug: 'espana', periodo: '', serie: 'x,industria' });
    expect(leerFiltros({} as WinAreas, t)).toEqual({ slug: 'espana', periodo: '', serie: '' });
    expect(leerFiltros({} as WinAreas, [])).toEqual({ slug: '', periodo: '', serie: '' });
  });
  it('guardarFiltros no hace nada sin historial', () => {
    expect(() => guardarFiltros({} as WinAreas, { periodo: '2020' })).not.toThrow();
    expect(() => guardarFiltros({ location: { search: '' } } as unknown as WinAreas, { periodo: '2020' })).not.toThrow();
  });
  it('guardarFiltros no escribe con historial pero sin dirección', () => {
    const pushState = vi.fn();
    guardarFiltros({ history: { pushState } } as unknown as WinAreas, { periodo: '2020' });
    expect(pushState).not.toHaveBeenCalled();
  });
  it('aplicarInicio refresca la tabla una vez', () => {
    const dom = new JSDOM('<body></body>');
    const refrescar = vi.fn();
    aplicarInicio(dom.window.document as unknown as Parameters<typeof aplicarInicio>[0], FILAS, { unidad: 'miles', ocultos: [], tramo: null }, null, refrescar);
    expect(refrescar).toHaveBeenCalledTimes(1);
  });
  it('un territorio que no está en la lista no se escribe en la dirección', async () => {
    const dom = pagina('https://sitio.test/index.html?territorio=Madrid');
    await ejecutar(dom);
    const w = dom.window;
    elegir(w, 'oc-territorio', 'narnia');
    expect(sel(w, 'oc-territorio').value).toBe('');
    expect(query(w).get('territorio')).toBeNull();
  });
});

describe('la vista de áreas apiladas escribe territorio y periodo en la dirección', () => {
  it('al cambiar el territorio la dirección lleva su nombre; con España se quita', async () => {
    const dom = pagina('https://sitio.test/index.html');
    await ejecutar(dom);
    const d0 = dom.window.location.href;
    elegir(dom.window, 'oc-territorio', 'madrid');
    expect(dom.window.location.href).not.toBe(d0);
    expect(query(dom.window).get('territorio')).toBe('Madrid');
    elegir(dom.window, 'oc-territorio', 'espana');
    expect(dom.window.location.search).toBe('');
  });
  it('usa el mismo formato que la vista del IPC: query con territorio=Nombre', async () => {
    const dom = pagina('https://sitio.test/index.html');
    await ejecutar(dom);
    elegir(dom.window, 'oc-territorio', 'madrid');
    expect(dom.window.location.search).toBe('?territorio=Madrid');
    expect(dom.window.location.pathname).toBe('/index.html');
  });
  it('al mover un asa la dirección lleva el tramo; si son los trimestres de un año, ese año', async () => {
    const dom = pagina('https://sitio.test/index.html');
    await ejecutar(dom);
    const w = dom.window;
    const d0 = w.location.href;
    tecla(w, 'ini', 'ArrowRight');
    expect(w.location.href).not.toBe(d0);
    expect(w.location.search).toBe('?periodo=2019T2-2021T1');
    tecla(w, 'ini', 'ArrowRight', 3);
    expect(w.location.search).toBe('?periodo=2020T1-2021T1');
    tecla(w, 'fin', 'ArrowLeft');
    expect(w.location.search).toBe('?periodo=2020');
    expect(valor(w, 'oc-asa-ini')).toBe('4');
    expect(valor(w, 'oc-asa-fin')).toBe('7');
    tecla(w, 'fin', 'ArrowLeft');
    expect(w.location.search).toBe('?periodo=2020T1-2020T3');
  });
});

describe('la vista de áreas apiladas combina filtros y no añade controles', () => {
  it('con el territorio ya en la dirección, mover el asa final añade el tramo', async () => {
    const dom = pagina('https://sitio.test/index.html?territorio=Madrid');
    await ejecutar(dom);
    const w = dom.window;
    tecla(w, 'fin', 'ArrowLeft');
    expect(query(w).get('territorio')).toBe('Madrid');
    expect(w.location.search).toBe('?territorio=Madrid&periodo=2019T1-2020T4');
  });
  it('no añade controles: el bloque solo tiene territorio, unidad y leyenda', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=2020&serie=servicios');
    await ejecutar(dom);
    const bloque = dom.window.document.querySelector('[data-testid="relaciones-ocupados"]') as HTMLElement;
    expect(bloque.querySelectorAll('select')).toHaveLength(1);
    expect(bloque.querySelectorAll('input')).toHaveLength(0);
    expect(dom.window.document.querySelector('[data-testid="areas-sector-filtro-periodo"]')).toBeNull();
    expect(dom.window.document.querySelector('[data-testid="areas-sector-filtro-serie"]')).toBeNull();
  });
});

describe('la vista de áreas apiladas escribe la serie y conserva los filtros', () => {
  it('cada cambio de la leyenda escribe los sectores visibles y se conserva el territorio', async () => {
    const dom = pagina('https://sitio.test/index.html');
    await ejecutar(dom);
    const w = dom.window;
    elegir(w, 'oc-territorio', 'madrid');
    await vi.waitFor(() => expect(w.document.querySelector('[data-boton="servicios"]')).not.toBeNull());
    pulsarLeyenda(w, 'agricultura');
    expect(w.location.search).toBe('?territorio=Madrid&serie=industria%2Cconstruccion%2Cservicios');
    expect(query(w).get('serie')).toBe('industria,construccion,servicios');
    pulsarLeyenda(w, 'industria', 'construccion');
    expect(query(w).get('serie')).toBe('servicios');
    expect(pulsado(w, 'agricultura')).toBe('false');
    expect(pulsado(w, 'servicios')).toBe('true');
    pulsarLeyenda(w, 'servicios');
    expect(query(w).get('serie')).toBe('ninguna');
    pulsarLeyenda(w, 'agricultura', 'industria', 'construccion', 'servicios');
    expect(w.location.search).toBe('?territorio=Madrid');
  });
  it('territorio, periodo y serie van juntos en la dirección', async () => {
    const dom = pagina('https://sitio.test/index.html');
    await ejecutar(dom);
    const w = dom.window;
    elegir(w, 'oc-territorio', 'madrid');
    await vi.waitFor(() => expect(w.document.getElementById('oc-asa-ini')).not.toBeNull());
    tramo2020(w);
    pulsarLeyenda(w, 'agricultura', 'construccion', 'servicios');
    expect(w.location.search).toBe('?territorio=Madrid&periodo=2020&serie=industria');
  });
  it('conserva periodo y serie al cambiar de territorio', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=2020&serie=industria');
    await ejecutar(dom);
    const w = dom.window;
    elegir(w, 'oc-territorio', 'galicia');
    await vi.waitFor(() => expect(valor(w, 'oc-asa-ini')).toBe('4'));
    expect(valor(w, 'oc-asa-fin')).toBe('7');
    expect(pulsado(w, 'industria')).toBe('true');
    expect(pulsado(w, 'servicios')).toBe('false');
    expect(w.location.search).toBe('?periodo=2020&serie=industria&territorio=Galicia');
  });
});

describe('la vista de áreas apiladas se abre desde la dirección', () => {
  it('abrir la dirección deja la vista con el mismo territorio, periodo y serie, sin cambiarla', async () => {
    const url = 'https://sitio.test/index.html?territorio=Madrid&periodo=2020&serie=servicios';
    const dom = pagina(url);
    const load = await ejecutar(dom);
    const w = dom.window;
    expect(load).toHaveBeenCalledWith('data/ocupados-sector/madrid.json');
    expect(sel(w, 'oc-territorio').value).toBe('madrid');
    expect(valor(w, 'oc-asa-ini')).toBe('4');
    expect(valor(w, 'oc-asa-fin')).toBe('7');
    expect(pulsado(w, 'industria')).toBe('false');
    expect(pulsado(w, 'servicios')).toBe('true');
    expect(w.document.getElementById('oc-tabla-datos')?.textContent).toContain('17');
    const tabla = w.document.getElementById('oc-tabla-datos')?.textContent ?? '';
    expect(tabla).not.toContain('3004');
    expect(tabla).not.toContain('3.004');
    expect(w.location.href).toBe(url);
  });
  it('abrir la dirección con un tramo y varios sectores los restaura sin escribir en el historial', async () => {
    const url = 'https://sitio.test/index.html?territorio=Madrid&periodo=2019T3-2020T3&serie=industria,servicios';
    const dom = pagina(url);
    const push = vi.spyOn(dom.window.history, 'pushState');
    await ejecutar(dom);
    const w = dom.window;
    expect(valor(w, 'oc-asa-ini')).toBe('2');
    expect(valor(w, 'oc-asa-fin')).toBe('6');
    expect(pulsado(w, 'agricultura')).toBe('false');
    expect(pulsado(w, 'construccion')).toBe('false');
    expect(pulsado(w, 'industria')).toBe('true');
    expect(pulsado(w, 'servicios')).toBe('true');
    expect(push).not.toHaveBeenCalled();
    expect(w.location.href).toBe(url);
  });
  it('abrir con serie=ninguna oculta todos los sectores', async () => {
    const dom = pagina('https://sitio.test/index.html?serie=ninguna');
    await ejecutar(dom);
    for (const id of ['agricultura', 'industria', 'construccion', 'servicios']) expect(pulsado(dom.window, id)).toBe('false');
  });
});

describe('la vista de áreas apiladas abierta desde la dirección: tramos y valores inválidos', () => {
  it('un periodo o serie inválidos en la dirección se ignoran', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=1999&serie=otra&territorio=Narnia');
    const load = await ejecutar(dom);
    const w = dom.window;
    expect(load).toHaveBeenCalledWith('data/ocupados-sector/espana.json');
    expect(valor(w, 'oc-asa-ini')).toBe('0');
    expect(valor(w, 'oc-asa-fin')).toBe('8');
    for (const id of ['agricultura', 'industria', 'construccion', 'servicios']) expect(pulsado(w, id)).toBe('true');
  });
  it('volver a ver todos los trimestres quita el periodo y conserva la serie', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=2020&serie=servicios');
    await ejecutar(dom);
    const w = dom.window;
    (w.document.querySelector('[data-reset]') as HTMLElement).click();
    expect(w.location.search).toBe('?serie=servicios');
    expect(valor(w, 'oc-asa-ini')).toBe('0');
  });
  it('mover un asa tras abrir con un año escribe el tramo; volver a ese año lo pone', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=2020');
    await ejecutar(dom);
    const w = dom.window;
    tecla(w, 'fin', 'ArrowRight');
    expect(w.location.search).toBe('?periodo=2020T1-2021T1');
    tecla(w, 'fin', 'ArrowLeft');
    expect(w.location.search).toBe('?periodo=2020');
  });
  it('conserva un tramo no anual al cambiar de territorio', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=2019T2-2020T2&serie=industria,servicios');
    await ejecutar(dom);
    const w = dom.window;
    elegir(w, 'oc-territorio', 'galicia');
    await vi.waitFor(() => expect(valor(w, 'oc-asa-ini')).toBe('1'));
    expect(valor(w, 'oc-asa-fin')).toBe('5');
    expect(query(w).get('periodo')).toBe('2019T2-2020T2');
    expect(query(w).get('serie')).toBe('industria,servicios');
    expect(query(w).get('territorio')).toBe('Galicia');
  });
});
