import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { montarPiramide, pirRellenar, PIRAMIDE_FUNCTIONS, type PirEl, type PirWin } from './piramide-view.js';
import type { Piramide } from './piramide.js';

// FACT-79: al recibir la respuesta de un territorio, los selectores de año ofrecen sus años servidos.
const datos = (territorio: string, anios: [number, number], disponibles?: number[]): Piramide => ({
  territorio,
  unidad: 'personas',
  fuente: 'INE',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios,
  ...(disponibles === undefined ? {} : { anios_disponibles: disponibles }),
  grupos: [{ grupo: '0-4', hombres: [1, 2], mujeres: [3, 4] }],
});

const bloqueDe = (html: string): PirEl => new JSDOM(`<body><div id="b">${html}</div></body>`).window.document.querySelector('#b') as unknown as PirEl;
const SELECTS = '<select data-testid="year-start-select"><option value="1">1</option></select><select data-testid="year-end-select"><option value="1">1</option></select>';
const html = (b: PirEl, id: string): string => String(b.querySelector(`[data-testid="${id}"]`)?.innerHTML);

describe('pirRellenar', () => {
  it('pone los años servidos, con los suyos elegidos y el del otro deshabilitado', () => {
    const b = bloqueDe(SELECTS);
    pirRellenar(b, [2008, 2010, 2020], [2010, 2020]);
    expect(html(b, 'year-start-select')).toBe('<option value="2008">2008</option><option value="2010" selected="">2010</option><option value="2020" disabled="">2020</option>');
    expect(html(b, 'year-end-select')).toBe('<option value="2008">2008</option><option value="2010" disabled="">2010</option><option value="2020" selected="">2020</option>');
    expect(b.querySelector('[data-testid="year-start-select"]')?.value).toBe('2010');
    expect(b.querySelector('[data-testid="year-end-select"]')?.value).toBe('2020');
  });
  it('marca los años elegidos, no los primeros', () => {
    const b = bloqueDe(SELECTS);
    pirRellenar(b, [2008, 2010, 2020], [2020, 2008]);
    expect(html(b, 'year-start-select')).toBe('<option value="2008" disabled="">2008</option><option value="2010">2010</option><option value="2020" selected="">2020</option>');
  });
  it('sin un selector rellena el otro y no falla', () => {
    const b = bloqueDe('<select data-testid="year-end-select"></select>');
    pirRellenar(b, [2010, 2020], [2010, 2020]);
    expect(html(b, 'year-end-select')).toBe('<option value="2010" disabled="">2010</option><option value="2020" selected="">2020</option>');
  });
  it('va en el script, antes de quien lo usa', () => {
    const nombres = PIRAMIDE_FUNCTIONS.map((f) => f.name);
    expect(nombres.indexOf('pirRellenar')).toBe(nombres.indexOf('pirElegir') - 1);
  });
});

describe('al cambiar de territorio', () => {
  const win = { MutationObserver: class {} } as unknown as PirWin;
  const piezas = { estilo: '<style></style>', url: 'data/piramide/espana.json', territorios: [{ nombre: 'España', slug: 'espana' }, { nombre: 'Galicia', slug: 'galicia' }] };
  it('los selectores de año pasan a los años servidos de ese territorio', async () => {
    const dom = new JSDOM('<head></head><body><div id="relaciones-piramide"></div></body>');
    const load = (u: string): Promise<{ datos: Piramide; estado: unknown }> =>
      Promise.resolve({ datos: u === piezas.url ? datos('España', [2008, 2024], [2008, 2024]) : datos('Galicia', [2008, 2024], [2008, 2016, 2024]), estado: null });
    await montarPiramide(dom.window.document, piezas, load, win);
    const doc = dom.window.document;
    const sel = doc.querySelector('[data-testid="territory-select"]') as HTMLSelectElement;
    sel.value = 'galicia';
    sel.dispatchEvent(new dom.window.Event('change'));
    await new Promise((r) => setTimeout(r, 0));
    const anios = [...doc.querySelectorAll('[data-testid="year-start-select"] option')].map((o) => o.getAttribute('value'));
    expect(anios).toEqual(['2008', '2016', '2024']);
    expect(doc.querySelector('[data-testid="pyramid-conclusion"]')?.textContent).toContain('En Galicia,');
  });
  it('sin años disponibles en la respuesta ofrece sus dos años', async () => {
    const dom = new JSDOM('<head></head><body><div id="relaciones-piramide"></div></body>');
    const load = (u: string): Promise<{ datos: Piramide; estado: unknown }> =>
      Promise.resolve({ datos: u === piezas.url ? datos('España', [2008, 2024], [2008, 2016, 2024]) : datos('Galicia', [2008, 2024]), estado: null });
    await montarPiramide(dom.window.document, piezas, load, win);
    const doc = dom.window.document;
    const sel = doc.querySelector('[data-testid="territory-select"]') as HTMLSelectElement;
    sel.value = 'galicia';
    sel.dispatchEvent(new dom.window.Event('change'));
    await new Promise((r) => setTimeout(r, 0));
    expect([...doc.querySelectorAll('[data-testid="year-end-select"] option')].map((o) => o.getAttribute('value'))).toEqual(['2008', '2024']);
  });
  it('si la respuesta falla, los selectores de año no cambian', async () => {
    const dom = new JSDOM('<head></head><body><div id="relaciones-piramide"></div></body>');
    const load = (u: string): Promise<{ datos: Piramide; estado: unknown }> => (u === piezas.url ? Promise.resolve({ datos: datos('España', [2008, 2024], [2008, 2012, 2024]), estado: null }) : Promise.reject(new Error('x')));
    await montarPiramide(dom.window.document, piezas, load, win);
    const doc = dom.window.document;
    const antes = doc.querySelector('[data-testid="year-start-select"]')?.innerHTML;
    const sel = doc.querySelector('[data-testid="territory-select"]') as HTMLSelectElement;
    sel.value = 'galicia';
    sel.dispatchEvent(new dom.window.Event('change'));
    await new Promise((r) => setTimeout(r, 0));
    expect(doc.querySelector('[data-testid="data-warning"]')).not.toBeNull();
    expect(doc.querySelector('[data-testid="year-start-select"]')?.innerHTML).toBe(antes);
  });
});
