import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { AREAS_MARCO, AREAS_STYLE, SECCION_RELACIONES } from './ocupados-page.js';
import { TERRITORIOS } from './ocupados.js';
import { anioDeTramo, aniosAreas, filtrosHtml, guardarFiltros, leerFiltros, montarAreas, ocultosDeSerie, selectorHtml, serieDe, tramoDeAnio, type DocAreas, type Fila, type PiezasAreas, type WinAreas } from './ocupados-view.js';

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
  it('ocultosDeSerie y serieDe son inversas', () => {
    expect(ocultosDeSerie('')).toEqual([]);
    expect(ocultosDeSerie('industria')).toEqual(['agricultura', 'construccion', 'servicios']);
    expect(serieDe(['agricultura', 'construccion', 'servicios'])).toBe('industria');
    expect(serieDe([])).toBe('');
    expect(serieDe(['agricultura'])).toBe('');
    expect(serieDe(['agricultura', 'industria', 'construccion', 'servicios'])).toBe('');
  });
});

describe('ayudas de HTML y de la dirección', () => {
  it('filtrosHtml lleva los selectores con sus marcas y lo elegido', () => {
    const h = filtrosHtml(FILAS, NOMBRES, '2020', 'servicios');
    expect(h).toContain('data-testid="areas-sector-filtro-periodo"');
    expect(h).toContain('data-testid="areas-sector-filtro-serie"');
    expect(h).toContain('<option value="2020" selected>2020</option>');
    expect(h).toContain('<option value="servicios" selected>Servicios</option>');
    expect(h).toContain('<option value="">Todo</option>');
    expect(h).not.toContain('2021');
  });
  it('selectorHtml elige el territorio dado', () => {
    const h = selectorHtml([...TERRITORIOS], 'madrid');
    expect(h).toContain('<option value="madrid" selected>Madrid</option>');
    expect(h).toContain('<option value="espana">España</option>');
    expect(selectorHtml([])).toBe('');
  });
  it('leerFiltros lee territorio por su nombre, periodo y serie; ignora lo que no existe; sin dirección, los por defecto', () => {
    const t = [...TERRITORIOS];
    expect(leerFiltros({ location: { search: '?territorio=Madrid&periodo=2020&serie=industria' }, addEventListener: () => undefined }, t)).toEqual({ slug: 'madrid', periodo: '2020', serie: 'industria' });
    expect(leerFiltros({ location: { search: '?territorio=Narnia&serie=x' } } as unknown as WinAreas, t)).toEqual({ slug: 'espana', periodo: '', serie: '' });
    expect(leerFiltros({} as WinAreas, t)).toEqual({ slug: 'espana', periodo: '', serie: '' });
    expect(leerFiltros({} as WinAreas, [])).toEqual({ slug: '', periodo: '', serie: '' });
  });
  it('guardarFiltros no hace nada sin historial', () => {
    expect(() => guardarFiltros({} as WinAreas, { periodo: '2020' })).not.toThrow();
    expect(() => guardarFiltros({ location: { search: '' } } as unknown as WinAreas, { periodo: '2020' })).not.toThrow();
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
  it('al cambiar el periodo la dirección lleva el año y el tramo sigue al año', async () => {
    const dom = pagina('https://sitio.test/index.html');
    await ejecutar(dom);
    const d0 = dom.window.location.href;
    elegir(dom.window, 'oc-periodo', '2020');
    expect(dom.window.location.href).not.toBe(d0);
    expect(query(dom.window).get('periodo')).toBe('2020');
    expect(dom.window.document.getElementById('oc-asa-ini')?.textContent).toContain('T1');
    expect(dom.window.document.getElementById('oc-asa-ini')?.getAttribute('aria-valuenow')).toBe('4');
    expect(dom.window.document.getElementById('oc-asa-fin')?.getAttribute('aria-valuenow')).toBe('7');
    elegir(dom.window, 'oc-periodo', '');
    expect(dom.window.location.search).toBe('');
  });
});

describe('la vista de áreas apiladas escribe la serie y conserva los filtros', () => {
  it('al cambiar la serie la dirección la lleva y se conserva el territorio', async () => {
    const dom = pagina('https://sitio.test/index.html');
    await ejecutar(dom);
    elegir(dom.window, 'oc-territorio', 'madrid');
    await vi.waitFor(() => expect(dom.window.document.getElementById('oc-serie')).not.toBeNull());
    elegir(dom.window, 'oc-serie', 'servicios');
    expect(query(dom.window).get('territorio')).toBe('Madrid');
    expect(query(dom.window).get('serie')).toBe('servicios');
    expect(dom.window.document.querySelector('[data-unidad]')).not.toBeNull();
    expect(dom.window.document.querySelector('[data-boton="agricultura"]')?.getAttribute('aria-pressed')).toBe('false');
    expect(dom.window.document.querySelector('[data-boton="servicios"]')?.getAttribute('aria-pressed')).toBe('true');
  });
  it('conserva periodo y serie al cambiar de territorio', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=2020&serie=industria');
    await ejecutar(dom);
    elegir(dom.window, 'oc-territorio', 'galicia');
    await vi.waitFor(() => expect(sel(dom.window, 'oc-periodo')?.value).toBe('2020'));
    expect(query(dom.window).get('periodo')).toBe('2020');
    expect(sel(dom.window, 'oc-serie').value).toBe('industria');
    expect(query(dom.window).get('territorio')).toBe('Galicia');
  });
});

describe('la vista de áreas apiladas se abre desde la dirección', () => {
  it('abrir la dirección deja la vista con el mismo territorio, periodo y serie, sin cambiarla', async () => {
    const url = 'https://sitio.test/index.html?territorio=Madrid&periodo=2020&serie=servicios';
    const dom = pagina(url);
    const load = await ejecutar(dom);
    expect(load).toHaveBeenCalledWith('data/ocupados-sector/madrid.json');
    expect(sel(dom.window, 'oc-territorio').value).toBe('madrid');
    expect(sel(dom.window, 'oc-periodo').value).toBe('2020');
    expect(sel(dom.window, 'oc-serie').value).toBe('servicios');
    expect(dom.window.document.getElementById('oc-asa-ini')?.getAttribute('aria-valuenow')).toBe('4');
    expect(dom.window.document.querySelector('[data-boton="industria"]')?.getAttribute('aria-pressed')).toBe('false');
    expect(dom.window.document.getElementById('oc-tabla-datos')?.textContent).toContain('17');
    expect(dom.window.location.href).toBe(url);
  });
  it('un periodo o serie inválidos en la dirección se ignoran', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=1999&serie=otra&territorio=Narnia');
    const load = await ejecutar(dom);
    expect(load).toHaveBeenCalledWith('data/ocupados-sector/espana.json');
    expect(sel(dom.window, 'oc-periodo').value).toBe('');
    expect(sel(dom.window, 'oc-serie').value).toBe('');
  });
  it('los controles de la vista (leyenda, tramo) mantienen los filtros y la dirección en sincronía', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=2020');
    await ejecutar(dom);
    const w = dom.window;
    // Ocultar tres sectores desde la leyenda deja un solo sector: la serie lo refleja.
    for (const id of ['agricultura', 'industria', 'construccion']) (w.document.querySelector(`[data-boton="${id}"]`) as HTMLElement).click();
    expect(sel(w, 'oc-serie').value).toBe('servicios');
    expect(query(w).get('serie')).toBe('servicios');
    // Volver a ver todos los trimestres quita el periodo.
    (w.document.querySelector('[data-reset]') as HTMLElement).click();
    expect(sel(w, 'oc-periodo').value).toBe('');
    expect(query(w).has('periodo')).toBe(false);
  });
});

describe('un año que cubre toda la serie también va a la dirección', () => {
  const SOLO_2026 = ['2026-T1', '2026-T2', '2026-T3', '2026-T4'].map((p, k) => fila(p, k));
  const cargar = () => vi.fn().mockResolvedValue({ datos: SOLO_2026, fuente_url: 'https://www.ine.es/x' });
  it('elegir el único año deja periodo=2026 en la dirección y en el selector', async () => {
    const dom = pagina('https://sitio.test/index.html?territorio=Madrid');
    await ejecutar(dom, cargar());
    elegir(dom.window, 'oc-periodo', '2026');
    expect(dom.window.location.search).toBe('?territorio=Madrid&periodo=2026');
    expect(sel(dom.window, 'oc-periodo').value).toBe('2026');
    elegir(dom.window, 'oc-periodo', '');
    expect(dom.window.location.search).toBe('?territorio=Madrid');
    expect(sel(dom.window, 'oc-periodo').value).toBe('');
  });
  it('abrir con periodo=2026 y cambiar la serie conserva el periodo', async () => {
    const dom = pagina('https://sitio.test/index.html?territorio=Madrid&periodo=2026');
    await ejecutar(dom, cargar());
    expect(sel(dom.window, 'oc-periodo').value).toBe('2026');
    elegir(dom.window, 'oc-serie', 'industria');
    expect(dom.window.location.search).toBe('?territorio=Madrid&periodo=2026&serie=industria');
    expect(sel(dom.window, 'oc-periodo').value).toBe('2026');
  });
  it('mover un asa tras elegir el año vuelve a deducir el periodo del tramo', async () => {
    const dom = pagina('https://sitio.test/index.html');
    await ejecutar(dom, cargar());
    elegir(dom.window, 'oc-periodo', '2026');
    expect(query(dom.window).get('periodo')).toBe('2026');
    const asa = dom.window.document.getElementById('oc-asa-ini') as HTMLElement;
    asa.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(sel(dom.window, 'oc-periodo').value).toBe('');
    expect(dom.window.location.search).toBe('');
  });
  it('mover un asa tras abrir con un año lo quita; volver a ver todo deja «Todo»', async () => {
    const dom = pagina('https://sitio.test/index.html?periodo=2020');
    await ejecutar(dom);
    const asa = dom.window.document.getElementById('oc-asa-fin') as HTMLElement;
    asa.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(sel(dom.window, 'oc-periodo').value).toBe('');
    expect(dom.window.location.search).toBe('');
    elegir(dom.window, 'oc-periodo', '2019');
    expect(query(dom.window).get('periodo')).toBe('2019');
    (dom.window.document.querySelector('[data-reset]') as HTMLElement).click();
    expect(sel(dom.window, 'oc-periodo').value).toBe('');
    expect(dom.window.location.search).toBe('');
  });
});
