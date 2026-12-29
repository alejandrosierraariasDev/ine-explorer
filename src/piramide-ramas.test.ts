import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { montarPiramide, pirElegir, pirHtml, type PirControl, type PirDoc, type PirEl, type PirNodo, type PirWin } from './piramide-view.js';
import type { Piramide } from './piramide.js';

// Ramas de montaje y de elección: estado con fallo al cambiar y sitios sin las piezas esperadas.
const datos = (territorio: string, anios: [number, number]): Piramide => ({
  territorio,
  unidad: 'personas',
  fuente: 'INE',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios,
  anios_disponibles: [2000, 2010, 2020],
  grupos: [{ grupo: '0-4', hombres: [100, 50], mujeres: [90, 40] }],
});
const TERR = [
  { nombre: 'España', slug: 'espana' },
  { nombre: 'Galicia', slug: 'galicia' },
];
const piezas = { estilo: '<style></style>', url: 'data/piramide/espana.json', territorios: TERR };
const win = { MutationObserver: class {} } as unknown as PirWin;

describe('pirElegir con estado', () => {
  it('con el fallo marcado en el estado pone el aviso con la fecha y los datos servidos', async () => {
    const dom = new JSDOM(`<body><div id="s">${pirHtml(datos('España', [2000, 2020]), [], TERR)}</div></body>`);
    const bloque = dom.window.document.querySelector('[data-testid="piramide-bloque"]') as unknown as PirEl;
    (bloque.querySelector('[data-testid="filtro-cambio-piramide"]') as PirEl).value = 'galicia';
    const pedidas: string[] = [];
    const ctl: PirControl = {
      bloque,
      piezas,
      load: (u) => {
        pedidas.push(u);
        return Promise.resolve({ datos: datos('Galicia', [2000, 2020]), estado: JSON.stringify({ ultima_descarga: '2026-03-04', fallo: true }) });
      },
      n: 0,
    };
    await pirElegir(ctl);
    const doc = dom.window.document;
    expect(pedidas).toEqual(['data/piramide/galicia.json?anio1=2000&anio2=2020']);
    expect(doc.querySelectorAll('[data-testid="data-warning"]')).toHaveLength(1);
    expect(doc.querySelector('[data-testid="data-warning"]')?.textContent).toContain('04/03/2026');
    expect(doc.querySelector('[data-testid="pyramid-chart"] h3')?.textContent).toBe('Población por sexo y edad, Galicia, 2000 y 2020');
  });
});

/** Documento falso cuyo sitio devuelve en `querySelector` lo que se le dé. */
function docCon(buscar: (sel: string) => PirEl | null): { doc: PirDoc; html: string[] } {
  const html: string[] = [];
  const sitio: PirNodo = { innerHTML: '', querySelector: buscar, insertAdjacentHTML: (_p, h) => {
    html.push(h);
  } };
  const doc: PirDoc = { querySelector: () => sitio, head: { insertAdjacentHTML: () => undefined }, body: {} };
  return { doc, html };
}

/** Elemento falso con lo mínimo para animar: sin barras y con `querySelector` a medida. */
function elCon(buscar: (sel: string) => PirEl | null, vistos: string[]): PirEl {
  return {
    innerHTML: '',
    value: '',
    offsetWidth: 0,
    style: { width: '' },
    querySelector: (s) => {
      vistos.push(s);
      return buscar(s);
    },
    querySelectorAll: () => [],
    closest: () => null,
    getAttribute: () => null,
    setAttribute: () => undefined,
    removeAttribute: () => undefined,
    addEventListener: () => {
      throw new Error('no debe escuchar');
    },
    contains: () => false,
    focus: () => undefined,
  };
}

describe('montarPiramide sin las piezas esperadas', () => {
  const load = (): Promise<{ datos: Piramide; estado: unknown }> => Promise.resolve({ datos: datos('España', [2000, 2020]), estado: null });
  it('sin bloque no sigue ni falla', async () => {
    const vistos: string[] = [];
    const { doc, html } = docCon((s) => {
      vistos.push(s);
      return null;
    });
    await expect(montarPiramide(doc, piezas, load, win)).resolves.toBeUndefined();
    expect(vistos).toEqual(['[data-testid="piramide-bloque"]']);
    expect(html).toHaveLength(1);
    expect(html[0]).toContain('data-testid="piramide-bloque"');
  });
  it('sin zona de datos no escucha los selectores', async () => {
    const vistos: string[] = [];
    const bloque = elCon(() => null, vistos);
    const { doc, html } = docCon(() => bloque);
    await montarPiramide(doc, piezas, load, win);
    expect(vistos).toEqual(['[data-testid="piramide-datos"]']);
    expect(html).toHaveLength(1);
  });
  it('sin pirámide en la zona escucha los selectores igualmente', async () => {
    const vistos: string[] = [];
    const zona = elCon(() => null, vistos);
    const bloque = elCon((s) => (s === '[data-testid="piramide-datos"]' ? zona : null), vistos);
    const { doc, html } = docCon(() => bloque);
    await montarPiramide(doc, piezas, load, win);
    expect(vistos).toEqual(['[data-testid="piramide-datos"]', '[data-testid="piramide"]', '[data-testid="filtro-cambio-piramide"]', '[data-testid="pyramid-range"]', '[data-testid="pyramid-period"]']);
    expect(html).toHaveLength(1);
  });
});
