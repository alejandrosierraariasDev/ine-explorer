import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Piramide } from '../../src/piramide.js';
import { createPiramideTerritorios } from '../../src/piramide-route.js';
import { pirElegir, pirHtml, type PirEl } from '../../src/piramide-view.js';
import { createApp } from '../../src/server.js';
import { fakePoblacionFiltrada, servidaFixtures } from '../fake-poblacion.js';
import type { Fixtures } from '../fixtures-type.js';

// FACT-79: los fallos de un territorio o de un año llegan a la pirámide como el aviso de la capa de datos.
let app: Server | undefined;
const base = (): string => `http://127.0.0.1:${(app?.address() as AddressInfo).port}`;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  app?.close();
  app = undefined;
  vi.restoreAllMocks();
});

/** Los datos servidos con el año `anio` vacío (Valor null) en todas las series. */
function conAnioVacio(anio: number): Fixtures {
  const fx = servidaFixtures();
  const r = fx[4].results[0] as unknown as { results: Array<{ Data: Array<{ Anyo: number; Valor: number | null }> }> };
  for (const s of r.results) for (const o of s.Data) if (o.Anyo === anio) o.Valor = null;
  return fx;
}

const load = async (u: string): Promise<{ datos: Piramide; estado: unknown }> => {
  const r = await fetch(base() + u);
  if (!r.ok) throw new Error('HTTP ' + String(r.status));
  return { datos: (await r.json()) as Piramide, estado: r.headers.get('x-ipc-estado') };
};

const TERRITORIOS = ['espana', 'andalucia', 'galicia'].map((slug) => ({ slug, nombre: slug }));
const elegir = (b: PirEl, id: string, v: string): void => {
  (b.querySelector(`[data-testid="${id}"]`) as unknown as HTMLSelectElement).value = v;
};
const aviso = (b: PirEl): string | undefined => b.querySelector('[data-testid="data-warning"]')?.innerHTML;

async function bloqueInicial(): Promise<{ b: PirEl; ctl: Parameters<typeof pirElegir>[0] }> {
  const { datos } = await load('/data/piramide/espana.json');
  const doc = new JSDOM(`<body>${pirHtml(datos, [], TERRITORIOS)}</body>`).window.document;
  const b = doc.querySelector('[data-testid="piramide-bloque"]') as unknown as PirEl;
  return { b, ctl: { bloque: b, piezas: { estilo: '', url: '/data/piramide/espana.json', territorios: TERRITORIOS }, load, n: 0 } };
}

describe('fallo de un año', () => {
  it('el año vacío se ofrece; elegirlo da el aviso y un año válido lo quita', async () => {
    const fake = fakePoblacionFiltrada(() => conAnioVacio(2015));
    app = createApp({ url: 'u', fetcher: fake.fetcher }).listen(0);
    const { b, ctl } = await bloqueInicial();
    const opciones = Array.from(b.querySelectorAll('[data-testid="year-start-select"] option'), (o) => o.getAttribute('value'));
    expect(opciones).toEqual(Array.from({ length: 17 }, (_, i) => String(2008 + i)));
    elegir(b, 'year-start-select', '2015');
    await pirElegir(ctl);
    expect(aviso(b)).toBe('No se han podido cargar los datos de población.');
    expect(b.querySelectorAll('[data-testid="year-start-select"] option')).toHaveLength(17);
    elegir(b, 'year-start-select', '2016');
    await pirElegir(ctl);
    expect(aviso(b)).toBeUndefined();
    expect(b.querySelector('[data-testid="pyramid-table"] caption')?.innerHTML).toBe('Población por grupo de edad y sexo, España, 2016 y 2024');
  });
});

describe('fallo de un territorio', () => {
  it('Galicia falla tras una descarga buena: el aviso se ve con los últimos datos y una selección válida lo quita', async () => {
    let ahora = 1_000_000;
    let falla = false;
    const fake = fakePoblacionFiltrada(() => {
      if (falla) throw new Error('INE caído');
      return servidaFixtures();
    });
    app = createApp({ url: 'u', fetcher: fake.fetcher }, undefined, undefined, undefined, { piramideTerritorios: createPiramideTerritorios(1000, () => ahora) }).listen(0);
    const { b, ctl } = await bloqueInicial();
    elegir(b, 'territory-select', 'galicia');
    await pirElegir(ctl);
    expect(aviso(b)).toBeUndefined();
    falla = true;
    ahora += 5000;
    await pirElegir(ctl);
    expect(aviso(b)).toMatch(/^Mostrando el último dato disponible del \d{2}\/\d{2}\/\d{4}: no se pudo actualizar desde el INE$/);
    for (const id of ['territory-select', 'year-start-select', 'year-end-select']) expect(b.querySelector(`[data-testid="${id}"]`)?.getAttribute('disabled')).toBeNull();
    falla = false;
    elegir(b, 'territory-select', 'andalucia');
    elegir(b, 'year-start-select', '2010');
    elegir(b, 'year-end-select', '2020');
    await pirElegir(ctl);
    expect(aviso(b)).toBeUndefined();
    expect(b.querySelector('[data-testid="pyramid-conclusion"]')?.innerHTML).toMatch(/^En Andalucía, en 20(10|20)/);
  });
  it('Galicia falla sin datos anteriores: el aviso de la capa de datos', async () => {
    const fake = fakePoblacionFiltrada(() => {
      if (fake.args.some((a) => JSON.stringify(a).includes('"30:902"'))) throw new Error('Galicia caída');
      return servidaFixtures();
    });
    app = createApp({ url: 'u', fetcher: fake.fetcher }).listen(0);
    const { b, ctl } = await bloqueInicial();
    elegir(b, 'territory-select', 'galicia');
    await pirElegir(ctl);
    expect(aviso(b)).toBe('No se han podido cargar los datos de población.');
  });
});
