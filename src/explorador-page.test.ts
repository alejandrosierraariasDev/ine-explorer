import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { EXPLORADOR_HTML, EXPLORADOR_PATH, EXPLORADOR_RUTAS, EXPLORADOR_SCRIPT, EXPLORADOR_SCRIPT_PATH, EXPLORADOR_SECCION, INDICADORES, LOADER_EXPLORADOR } from './explorador-page.js';
import { PAGES_LINK } from './render.js';

const dom = new JSDOM(EXPLORADOR_HTML);
const doc = dom.window.document;
const opciones = (id: string): string[] => [...doc.querySelectorAll(`#${id} option`)].map((o) => o.textContent ?? '');

describe('página Explorador', () => {
  it('tiene sus rutas y su enlace desde la portada', () => {
    expect(EXPLORADOR_PATH).toBe('/explorador.html');
    expect(EXPLORADOR_SCRIPT_PATH).toBe('/explorador.js');
    expect(PAGES_LINK).toContain('<a href=explorador.html>Explorador</a>');
  });
  it('la sección va marcada y lleva dos selectores etiquetados', () => {
    expect(doc.querySelector('[data-testid="explorador"]')?.id).toBe('explorador');
    expect(doc.querySelectorAll('[data-testid="explorador"]')).toHaveLength(1);
    const a = doc.querySelector('[data-testid="selector-indicador-a"]');
    const b = doc.querySelector('[data-testid="selector-indicador-b"]');
    expect(a?.id).toBe('exp-a');
    expect(b?.id).toBe('exp-b');
    expect(a?.parentElement?.textContent?.startsWith('Indicador A')).toBe(true);
    expect(b?.parentElement?.textContent?.startsWith('Indicador B')).toBe(true);
    expect(a?.parentElement?.tagName).toBe('LABEL');
  });
  it('cada selector ofrece exactamente los cinco indicadores', () => {
    const cinco = ['IPC', 'tasa de paro', 'renta neta media', 'ocupados por sector', 'población'];
    expect(opciones('exp-a')).toEqual(cinco);
    expect(opciones('exp-b')).toEqual(cinco);
    expect(INDICADORES.map(([, t]) => t)).toEqual(cinco);
    expect(EXPLORADOR_SECCION).toContain('<option value="tasa-paro">tasa de paro</option>');
  });
  it('lleva título, idioma, script y el pie', () => {
    expect(doc.documentElement.lang).toBe('es');
    expect(doc.title).toBe('Explorador · compara dos indicadores');
    expect(doc.querySelector('h1')?.textContent).toBe('Explorador');
    expect(doc.querySelector('script')?.getAttribute('src')).toBe('explorador.js');
    expect(doc.querySelector('nav a[aria-current="page"]')?.textContent).toBe('Explorador');
    expect(doc.querySelector('footer')).not.toBeNull();
    expect(doc.querySelector('#exp-salida')?.getAttribute('aria-live')).toBe('polite');
  });
  it('lee los ficheros de cruce de renta y paro', () => {
    expect(EXPLORADOR_RUTAS).toEqual({
      periodos: 'data/cruce/renta-neta-media-persona/tasa-paro/periodos.json',
      cruce: 'data/cruce/renta-neta-media-persona/tasa-paro/',
      base: 'renta-neta-media-persona',
      otro: 'tasa-paro',
    });
  });
  it('el script arranca el Explorador y solo pide ficheros propios', () => {
    expect(EXPLORADOR_SCRIPT.startsWith('(function(){\n')).toBe(true);
    expect(EXPLORADOR_SCRIPT).toContain(`montarExp(document,${LOADER_EXPLORADOR},${JSON.stringify(EXPLORADOR_RUTAS)},`);
    expect(EXPLORADOR_SCRIPT).toContain('"ocupados-sector":"ocupados por sector"');
  });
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
    w.eval(EXPLORADOR_SCRIPT);
    const a = w.document.getElementById('exp-a') as HTMLSelectElement;
    const b = w.document.getElementById('exp-b') as HTMLSelectElement;
    expect(w.document.getElementById('exp-salida')?.textContent).toBe('Elige dos indicadores distintos para compararlos.');
    a.value = 'tasa-paro';
    a.dispatchEvent(new d.window.Event('change'));
    b.value = 'renta-neta-media-persona';
    b.dispatchEvent(new d.window.Event('change'));
    await new Promise((r) => setTimeout(r, 20));
    expect(pedidos).toEqual([EXPLORADOR_RUTAS.periodos, `${EXPLORADOR_RUTAS.cruce}2023.json`]);
    expect(w.document.querySelectorAll('[data-testid="explorador-punto"]')).toHaveLength(4);
    expect(w.document.querySelector('[data-testid="explorador-propuesta"]')?.textContent).toContain('gráfico de dispersión por territorio');
  });
  it('el cargador falla con una respuesta no 2xx y devuelve el JSON si lo es', async () => {
    const cargar = new Function(`return ${LOADER_EXPLORADOR}`)() as (u: string) => Promise<unknown>;
    const g = globalThis as { fetch: unknown };
    const antes = g.fetch;
    try {
      g.fetch = () => Promise.resolve({ ok: false, status: 503 });
      await expect(cargar('x')).rejects.toThrow('HTTP 503');
      g.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ a: 1 }) });
      expect(await cargar('x')).toEqual({ a: 1 });
    } finally {
      g.fetch = antes;
    }
  });
});
