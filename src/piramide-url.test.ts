import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { montarPiramide, pirAplicarUrl, pirDeUrl, pirGuardar, type PirControl, type PirWin } from './piramide-view.js';
import type { Piramide } from './piramide.js';

const datos = (territorio: string, anios: [number, number]): Piramide => ({
  territorio,
  unidad: 'personas',
  fuente: 'INE',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios,
  anios_disponibles: [2000, 2010, 2020, 2021],
  grupos: [{ grupo: '0-4', hombres: [100, 50], mujeres: [90, 40] }],
});

const TERR = [
  { nombre: 'España', slug: 'espana' },
  { nombre: 'Madrid', slug: 'madrid' },
];
const piezas = { estilo: '<style></style>', url: 'data/piramide/espana.json', territorios: TERR };
const base = datos('España', [2000, 2020]);

describe('pirDeUrl', () => {
  it('sin parámetros no pide nada distinto', () => {
    expect(pirDeUrl('', TERR, base)).toBeNull();
    expect(pirDeUrl('?territorio=España&periodo=2020&tramo=2000', TERR, base)).toBeNull();
  });
  it('lee territorio, periodo y tramo', () => {
    expect(pirDeUrl('?territorio=Madrid&periodo=2021&tramo=2010', TERR, base)).toEqual({ slug: 'madrid', anios: [2010, 2021] });
    expect(pirDeUrl('?territorio=Madrid', TERR, base)).toEqual({ slug: 'madrid', anios: [2000, 2020] });
    expect(pirDeUrl('?territorio=madrid', TERR, base)).toEqual({ slug: 'madrid', anios: [2000, 2020] });
    expect(pirDeUrl('?periodo=2021', TERR, base)).toEqual({ slug: 'espana', anios: [2000, 2021] });
    expect(pirDeUrl('?tramo=2010', TERR, base)).toEqual({ slug: 'espana', anios: [2010, 2020] });
  });
  it('ignora lo que no existe y los años iguales', () => {
    expect(pirDeUrl('?territorio=Narnia&periodo=1999&tramo=x', TERR, base)).toBeNull();
    expect(pirDeUrl('?periodo=2000', TERR, base)).toBeNull();
  });
  it('sin anios_disponibles usa los años de los datos', () => {
    const d = { ...base, anios_disponibles: undefined };
    expect(pirDeUrl('?periodo=2021', TERR, d)).toBeNull();
    expect(pirDeUrl('?territorio=Madrid', TERR, d)).toEqual({ slug: 'madrid', anios: [2000, 2020] });
  });
});

describe('pirGuardar', () => {
  const sel = { slug: 'madrid', anios: [2010, 2021] as [number, number] };
  it('escribe los tres filtros y conserva el resto y el hash', () => {
    const llamadas: unknown[][] = [];
    const w = { location: { search: '?idioma=en', pathname: '/relaciones', hash: '#x' }, history: { pushState: (s: unknown, t: string, u: string) => llamadas.push([s, t, u]) } } as unknown as PirWin;
    pirGuardar(w, sel, TERR);
    expect(llamadas).toEqual([[null, '', '/relaciones?idioma=en&territorio=Madrid&periodo=2021&tramo=2010#x']]);
  });
  it('usa el trozo de ruta si el territorio no está en la lista', () => {
    const llamadas: string[] = [];
    const w = { location: { search: '', pathname: '/', hash: '' }, history: { pushState: (_s: unknown, _t: string, u: string) => llamadas.push(u) } } as unknown as PirWin;
    pirGuardar(w, { slug: 'zzz', anios: [1, 2] }, TERR);
    expect(llamadas).toEqual(['/?territorio=zzz&periodo=2&tramo=1']);
  });
  it('sin ventana, sin location o sin history no hace nada', () => {
    expect(() => pirGuardar(undefined, sel, TERR)).not.toThrow();
    const h = { pushState: () => { throw new Error('no'); } };
    expect(() => pirGuardar({ history: h } as unknown as PirWin, sel, TERR)).not.toThrow();
    expect(() => pirGuardar({ location: { search: '', pathname: '/', hash: '' } } as unknown as PirWin, sel, TERR)).not.toThrow();
  });
});

describe('montarPiramide con dirección', () => {
  const esperar = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
  const montar = async (search: string): Promise<{ dom: JSDOM; urls: string[]; pushes: string[] }> => {
    const dom = new JSDOM('<head></head><body><div id="relaciones-piramide"></div></body>');
    const urls: string[] = [];
    const pushes: string[] = [];
    const load = (u: string): Promise<{ datos: Piramide; estado: unknown }> => {
      urls.push(u);
      const m = /anio1=(\d+)&anio2=(\d+)/.exec(u);
      const terr = u.includes('madrid') ? 'Madrid' : 'España';
      return Promise.resolve({ datos: datos(terr, m === null ? [2000, 2020] : [Number(m[1]), Number(m[2])]), estado: null });
    };
    const win = {
      MutationObserver: class {},
      location: { search, pathname: '/relaciones', hash: '' },
      history: { pushState: (_s: unknown, _t: string, u: string) => pushes.push(u) },
    } as unknown as PirWin;
    await montarPiramide(dom.window.document, piezas, load, win);
    await esperar();
    return { dom, urls, pushes };
  };
  const val = (dom: JSDOM, id: string): string => (dom.window.document.querySelector(`[data-testid="${id}"]`) as HTMLSelectElement).value;

  it('marca el sitio como vista de pirámide', async () => {
    const { dom } = await montar('');
    expect(dom.window.document.querySelector('#relaciones-piramide')?.getAttribute('data-testid')).toBe('vista-principal');
  });
  it('abre la dirección con sus filtros', async () => {
    const { dom, urls } = await montar('?territorio=Madrid&periodo=2021&tramo=2010');
    expect(urls[1]).toBe('data/piramide/madrid.json?anio1=2010&anio2=2021');
    expect(val(dom, 'filtro-territorio')).toBe('madrid');
    expect(val(dom, 'filtro-periodo')).toBe('2021');
    expect(val(dom, 'filtro-tramo')).toBe('2010');
  });
  it('sin parámetros hace una sola descarga y no toca la dirección', async () => {
    const { urls, pushes } = await montar('');
    expect(urls).toHaveLength(1);
    expect(pushes).toEqual([]);
  });
  it('al cambiar un filtro escribe la dirección', async () => {
    const { dom, pushes } = await montar('?territorio=Madrid&periodo=2021');
    const sel = dom.window.document.querySelector('[data-testid="filtro-tramo"]') as HTMLSelectElement;
    sel.value = '2010';
    sel.dispatchEvent(new dom.window.Event('change'));
    expect(pushes).toEqual(['/relaciones?territorio=Madrid&periodo=2021&tramo=2010']);
  });
});

const TERR_HTML = '<select data-testid="filtro-territorio"><option value="espana">España</option><option value="madrid">Madrid</option></select>';
const bloqueSin = (territorio: boolean, search: string): { ctl: PirControl; doc: Document; load: ReturnType<typeof vi.fn> } => {
  const dom = new JSDOM(`<div data-testid="piramide-bloque">${territorio ? TERR_HTML : ''}<select data-testid="filtro-tramo"></select><select data-testid="filtro-periodo"></select></div>`);
  const doc = dom.window.document;
  const el = doc.querySelector('[data-testid="piramide-bloque"]');
  const load = vi.fn(() => Promise.resolve({ datos: base, estado: null }));
  const win = { MutationObserver: class {}, location: { search, pathname: '/', hash: '' } } as unknown as PirWin;
  const ctl: PirControl = { bloque: el as unknown as PirControl['bloque'], piezas, load, n: 0, win };
  return { ctl, doc, load };
};
const selector = (doc: Document, id: string): HTMLSelectElement => doc.querySelector(`[data-testid="${id}"]`) as HTMLSelectElement;
const opciones = (doc: Document, id: string): string[] => Array.from(selector(doc, id).options).map((o) => o.value);

describe('pirAplicarUrl', () => {
  it('sin anios_disponibles rellena con los años de los datos', () => {
    const { ctl, doc, load } = bloqueSin(true, '?territorio=Madrid');
    pirAplicarUrl(ctl, { ...base, anios_disponibles: undefined });
    expect(selector(doc, 'filtro-territorio').value).toBe('madrid');
    expect(opciones(doc, 'filtro-tramo')).toEqual(['2000', '2020']);
    expect(opciones(doc, 'filtro-periodo')).toEqual(['2000', '2020']);
    expect(selector(doc, 'filtro-tramo').value).toBe('2000');
    expect(selector(doc, 'filtro-periodo').value).toBe('2020');
    expect(load).not.toHaveBeenCalled();
  });
  it('sin selector de territorio rellena igualmente los años', () => {
    const { ctl, doc } = bloqueSin(false, '?periodo=2021&tramo=2010');
    expect(() => pirAplicarUrl(ctl, base)).not.toThrow();
    expect(opciones(doc, 'filtro-tramo')).toEqual(['2000', '2010', '2020', '2021']);
    expect(selector(doc, 'filtro-tramo').value).toBe('2010');
    expect(selector(doc, 'filtro-periodo').value).toBe('2021');
  });
  it('sin parámetros no toca los selectores', () => {
    const { ctl, doc } = bloqueSin(true, '');
    pirAplicarUrl(ctl, base);
    expect(selector(doc, 'filtro-tramo').options).toHaveLength(0);
    expect(selector(doc, 'filtro-periodo').options).toHaveLength(0);
    expect(selector(doc, 'filtro-territorio').value).toBe('espana');
  });
});

describe('pirAplicarUrl sin dirección', () => {
  it('sin ventana o sin location no toca nada ni descarga', () => {
    for (const win of [undefined, { MutationObserver: class {} } as unknown as PirWin]) {
      const { ctl, doc, load } = bloqueSin(true, '?territorio=Madrid&periodo=2021&tramo=2010');
      ctl.win = win;
      pirAplicarUrl(ctl, base);
      expect(load).not.toHaveBeenCalled();
      expect(selector(doc, 'filtro-tramo').options).toHaveLength(0);
      expect(selector(doc, 'filtro-periodo').options).toHaveLength(0);
      expect(selector(doc, 'filtro-territorio').value).toBe('espana');
    }
  });
});
