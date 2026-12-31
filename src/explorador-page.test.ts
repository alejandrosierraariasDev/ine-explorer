import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { EXPLORADOR_HTML, EXPLORADOR_ORDEN, EXPLORADOR_PATH, EXPLORADOR_SCRIPT, EXPLORADOR_SCRIPT_PATH, EXPLORADOR_SECCION, INDICADORES, LOADER_EXPLORADOR } from './explorador-page.js';
import { EXPLORADOR_LINK, PAGES_LINK } from './render.js';
import { RESPALDO_SNIPPET } from './offline.js';
import { conAyudantesDeMutacion } from '../tests/stryker-jsdom.js';

const dom = new JSDOM(EXPLORADOR_HTML);
const doc = dom.window.document;
const opciones = (id: string): string[] => [...doc.querySelectorAll(`#${id} option`)].map((o) => o.textContent ?? '');

const elegir = (testid: string): HTMLSelectElement => doc.querySelector<HTMLSelectElement>(`[data-testid="${testid}"]`) as HTMLSelectElement;

describe('página Explorador: rutas y enlace', () => {
  it('tiene sus rutas y su enlace desde la portada', () => {
    expect(EXPLORADOR_PATH).toBe('/explorador.html');
    expect(EXPLORADOR_SCRIPT_PATH).toBe('/explorador.js');
    expect(EXPLORADOR_LINK).toBe('<p><a href=explorador.html>Explorador</a></p>');
    expect(PAGES_LINK).toBe('<a href=relaciones.html>Relaciones</a>');
  });
  it('pide los pares en el orden de los datos: renta antes que paro, IPC antes que ocupados', () => {
    expect(EXPLORADOR_ORDEN).toEqual(['renta-neta-media-persona', 'tasa-paro', 'ipc', 'ocupados-total', 'ocupados-sector', 'poblacion']);
  });
});

describe('página Explorador: marcado y selectores', () => {
  it('la sección va marcada', () => {
    const seccion = doc.querySelector('[data-testid="explorador"]') as HTMLElement;
    expect(seccion).not.toBeNull();
    expect(seccion.id).toBe('explorador');
    expect(doc.querySelectorAll('[data-testid="explorador"]')).toHaveLength(1);
  });
  it('los selectores van etiquetados', () => {
    const a = elegir('explorador-selector-a');
    const b = elegir('explorador-selector-b');
    expect(a.id).toBe('exp-a');
    expect(b.id).toBe('exp-b');
    // La etiqueta de cada uno lleva el otro nombre del mismo control.
    expect(doc.querySelector('[data-testid="selector-indicador-a"]')).toBe(a.labels[0]);
    expect(doc.querySelector('[data-testid="selector-indicador-b"]')).toBe(b.labels[0]);
    expect(a.getAttribute('aria-controls')).toBe('exp-a-lista');
    expect(b.getAttribute('aria-controls')).toBe('exp-b-lista');
    expect(doc.getElementById('exp-a-lista')?.getAttribute('aria-label')).toBe('Opciones A');
    expect(doc.getElementById('exp-b-lista')?.getAttribute('aria-label')).toBe('Opciones B');
    // Cada <select> tiene una sola etiqueta y se llama exactamente como su nombre (aria-labelledby).
    expect(a.labels).toHaveLength(1);
    expect(b.labels).toHaveLength(1);
    expect(doc.getElementById(String(a.getAttribute('aria-labelledby')))?.textContent).toBe('Indicador A');
    expect(doc.getElementById(String(b.getAttribute('aria-labelledby')))?.textContent).toBe('Indicador B');
  });
  it('la marca measure-b contiene el selector de la medida B (y no el listado ni el selector A)', () => {
    const marca = doc.querySelector('[data-testid="measure-b"]');
    expect(marca?.querySelector('select#exp-b')).not.toBeNull();
    expect(marca?.querySelectorAll('select')).toHaveLength(1);
    expect(marca?.querySelector('ul')).toBeNull();
  });
  it('buscar «Indicador A» o «Indicador B» por su etiqueta o su aria-label da un único control: su <select>', () => {
    for (const [nombre, testid] of [['indicador a', 'explorador-selector-a'], ['indicador b', 'explorador-selector-b']] as const) {
      const conNombre = Array.from(doc.querySelectorAll('[aria-label], select')).filter((e) => {
        const etiquetas = e instanceof dom.window.HTMLSelectElement ? Array.from(e.labels, (l) => l.textContent) : [];
        return [e.getAttribute('aria-label') ?? '', ...etiquetas].some((t) => String(t).toLowerCase().includes(nombre));
      });
      expect(conNombre.map((e) => e.getAttribute('data-testid'))).toEqual([testid]);
    }
  });
  it('un solo encabezado «Explorador»: el de la sección, que la nombra', () => {
    const titulos = Array.from(doc.querySelectorAll('h1, h2, h3'), (h) => h.textContent ?? '');
    expect(titulos.filter((t) => t.toLowerCase().includes('explorador'))).toEqual(['Explorador']);
    expect(doc.querySelector('h1')?.textContent).toBe('Compara dos indicadores por territorio');
    expect(doc.getElementById('exp-titulo')?.closest('[data-testid="explorador"]')).not.toBeNull();
  });
});

describe('página Explorador: opciones y cabecera', () => {
  it('cada selector ofrece «Ninguno» y exactamente los seis indicadores', () => {
    const seis = ['IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población'];
    expect(opciones('exp-a')).toEqual(['Ninguno', ...seis]);
    expect(opciones('exp-b')).toEqual(['Ninguno', ...seis]);
    expect(EXPLORADOR_SECCION).toContain('<select id="exp-b" data-testid="explorador-selector-b" aria-labelledby="exp-b-nombre" aria-expanded="false" aria-controls="exp-b-lista"><option value="">Ninguno</option><option value="ipc">IPC</option>');
    expect(INDICADORES.map(([, t]) => t)).toEqual(seis);
    expect(EXPLORADOR_SECCION).toContain('<option value="tasa-paro">Tasa de paro</option>');
  });
  it('lleva título, idioma, script y el pie', () => {
    expect(doc.documentElement.lang).toBe('es');
    expect(doc.title).toBe('Explorador · compara dos indicadores');
    expect(doc.querySelector('h1')?.textContent).toBe('Compara dos indicadores por territorio');
    expect(doc.querySelector('script')?.getAttribute('src')).toBe('explorador.js');
    expect(doc.querySelector('nav a[aria-current="page"]')?.textContent).toBe('Explorador');
    expect(doc.querySelector('footer')).not.toBeNull();
    expect(doc.querySelector('#exp-salida')?.getAttribute('aria-live')).toBe('polite');
  });
});

describe('página Explorador: script y cargador', () => {
  it('el script arranca el Explorador y solo pide ficheros propios', () => {
    expect(EXPLORADOR_SCRIPT.startsWith(`${RESPALDO_SNIPPET}\n(function(){\n`)).toBe(true);
    expect(EXPLORADOR_SCRIPT).toContain(`montarExp(document,${LOADER_EXPLORADOR},${JSON.stringify(EXPLORADOR_ORDEN)},`);
    expect(EXPLORADOR_SCRIPT).toContain('"ocupados-sector":"Ocupados por sector"');
    const m = /montarUrlExp\(document,window,(\[[^\]]*\]),\[/.exec(EXPLORADOR_SCRIPT);
    const validos: unknown = JSON.parse(m?.[1] ?? 'null');
    expect(validos).toEqual(INDICADORES.map((i) => i[0]));
    expect(validos).toContain('ocupados-sector');
  });
});

describe('página Explorador: script con DOM real', () => {
  it('el script publicado dibuja el gráfico al elegir paro y renta (con el DOM real)', async () => {
    const d = new JSDOM(EXPLORADOR_HTML, { runScripts: 'outside-only', url: 'http://localhost/explorador.html' });
    const w = d.window as unknown as { fetch: unknown; eval(s: string): void; document: Document };
    const pedidos: string[] = [];
    w.fetch = (u: string) => {
      pedidos.push(u);
      const cuerpo = u.endsWith('periodos.json')
        ? { periodos: ['2022', '2023'] }
        : { periodo: '2023', territorios: [1, 2, 3, 4].map((i) => ({ nombre: `T${i}`, valor_a: i * 1000, valor_b: i })) };
      return Promise.resolve({ ok: true, json: () => Promise.resolve(cuerpo) });
    };
    conAyudantesDeMutacion(w, EXPLORADOR_SCRIPT);
    w.eval(EXPLORADOR_SCRIPT);
    const a = w.document.getElementById('exp-a') as HTMLSelectElement;
    const b = w.document.getElementById('exp-b') as HTMLSelectElement;
    await new Promise((r) => setTimeout(r, 20));
    expect(pedidos).toEqual(['data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', 'data/cruce/renta-neta-media-persona/tasa-paro/2023.json']);
    a.value = 'ipc';
    b.value = 'ipc';
    a.dispatchEvent(new d.window.Event('change'));
    expect(w.document.getElementById('exp-salida')?.textContent).toBe('Elige dos indicadores distintos para compararlos.');
    pedidos.length = 0;
    a.value = 'tasa-paro';
    a.dispatchEvent(new d.window.Event('change'));
    b.value = 'renta-neta-media-persona';
    b.dispatchEvent(new d.window.Event('change'));
    await new Promise((r) => setTimeout(r, 20));
    expect(pedidos.filter((u) => u.includes('/tasa-paro/ipc/'))).toEqual(['data/cruce/tasa-paro/ipc/periodos.json', 'data/cruce/tasa-paro/ipc/2023.json']);
    expect(pedidos.filter((u) => !u.includes('/tasa-paro/ipc/'))).toEqual(['data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', 'data/cruce/renta-neta-media-persona/tasa-paro/2023.json', 'data/ipc-ficha.json']);
    expect(w.document.querySelectorAll('[data-testid="grafico-punto"]')).toHaveLength(4);
    expect(w.document.querySelectorAll('[data-testid="chart-point"]')).toHaveLength(4);
    expect(w.document.querySelector('[data-testid="chart-proposal"]')?.textContent).toContain('gráfico de dispersión por territorio');
  });
  it('el cargador da null con un 404, falla con otro no 2xx y devuelve el JSON si lo es', async () => {
    expect(LOADER_EXPLORADOR).toBe("function(u){return fetch(u).then(function(r){if(r.status===404)return null;if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})}");
    const d = new JSDOM('<body></body>', { runScripts: 'outside-only' });
    const w = d.window as unknown as { fetch: unknown; eval(s: string): void; cargarExp: (u: string) => Promise<unknown> };
    w.eval('window.cargarExp=' + LOADER_EXPLORADOR);
    w.fetch = () => Promise.resolve({ ok: false, status: 503 });
    await expect(w.cargarExp('x')).rejects.toThrow('HTTP 503');
    w.fetch = () => Promise.resolve({ ok: false, status: 404 });
    expect(await w.cargarExp('x')).toBeNull();
    w.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ a: 1 }) });
    expect(await w.cargarExp('x')).toEqual({ a: 1 });
  });
});
