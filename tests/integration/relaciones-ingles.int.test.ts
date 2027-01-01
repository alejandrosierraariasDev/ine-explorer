import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCruceCache } from '../../src/cruce-route.js';
import { rentaParoGrabada } from '../../src/grabado.js';
import type { Fetcher } from '../../src/mcp.js';
import { createApp } from '../../src/server.js';
import { ocupadosSinPrisa, piramideSinPrisa } from '../esperas.js';
import { fakeIne } from '../fake.js';

// FACT-103: la página «Relaciones» servida por la app, abierta en un DOM de verdad con TODOS sus scripts servidos, en
// español y en inglés. En inglés, ningún texto de los cinco gráficos (título, ejes, etiquetas, avisos y conclusión, y sus
// atributos legibles) es igual a uno de la página en español ni lleva palabras españolas; los datos no cambian. Se mira con
// el INE sirviendo datos y con el INE caído (los avisos de los datos guardados y de error). Las tablas de datos y los
// datos del INE (data-content) quedan fuera.

const ATTRS = ['aria-label', 'title', 'placeholder', 'alt', 'aria-roledescription'];
const FUERA = 'table, select, script, style, [data-testid="data-content"]';
/** Nombres propios que se escriben igual en los dos idiomas. */
const PROPIOS = new Set(['Cantabria', 'Extremadura', 'Galicia', 'Madrid', 'Murcia', 'Ceuta', 'Melilla', 'Asturias', 'Rioja', 'Total']);
/** Palabras que delatan un texto en español. */
const PALABRAS_ES = new Set(['de', 'la', 'el', 'del', 'los', 'las', 'por', 'y', 'en', 'datos', 'renta', 'paro', 'ocupados', 'año', 'trimestre', 'Cargando', 'Mostrando', 'Ver']);
const ESPANOL = { test: (t: string): boolean => t.split(/[^\p{L}]+/u).some((w) => PALABRAS_ES.has(w)) };

interface Pagina {
  d: Document;
  textos: string[][];
}

/** Textos con letras de un gráfico (nodos de texto y atributos legibles), fuera de tablas y datos del INE. */
function textosDe(raiz: Element): string[] {
  const out: string[] = [];
  const nodos = raiz.ownerDocument.createTreeWalker(raiz, 4);
  for (let t = nodos.nextNode(); t !== null; t = nodos.nextNode()) if (t.parentElement?.closest(FUERA) === null) out.push(String(t.nodeValue).trim());
  for (const e of [raiz, ...raiz.querySelectorAll('*')]) if (e.closest(FUERA) === null) for (const a of ATTRS) out.push(String(e.getAttribute(a) ?? '').trim());
  return out.filter((s) => /\p{L}/u.test(s));
}

const marca = (d: Document, id: string): Element | null => d.querySelector(`[data-testid="${id}"]`);
const texto = (d: Document, id: string): string => String(marca(d, id)?.textContent).trim();
const CARGANDO = /^(Cargando|Loading)/;

/**
 * Espera a que cada página esté dibujada. Las cuatro páginas ejecutan todos sus scripts (gráficos, lang.js, que se carga
 * después de los demás) en el mismo hilo: sin carga tardan unos 2 s, pero en una máquina de CI saturada el último script
 * llega a empezar a los 12 s y la página en inglés (que además traduce lo que se dibuja) tarda hasta 77 s en estar lista,
 * sin colgarse. Ni la espera ni el orden de carga son lo que se prueba aquí.
 */
const ESPERA_DIBUJO_MS = 150000;

/** ¿Se han dibujado los cinco gráficos (o su aviso, si no hay datos) con sus conclusiones? */
function listo(d: Document, ipc: boolean): void {
  for (const n of [1, 2, 4]) expect(marca(d, `rel-chart-${n}`)?.querySelector('svg')).toBeTruthy();
  expect(marca(d, 'rel-chart-5')?.querySelector('[data-testid="piramide-bloque"]')).toBeTruthy();
  if (ipc) expect(marca(d, 'rel-chart-3')?.querySelector('svg')).toBeTruthy();
  for (let n = 1; n <= 5; n++) expect(texto(d, `rel-conclusion-${n}`)).not.toMatch(CARGANDO);
}

/** Abre la página con sus scripts servidos (rutas relativas a la app) y espera a que esté dibujada. */
async function abrir(base: string, query: string, ipc: boolean): Promise<Pagina> {
  const url = `${base}relaciones.html${query}`;
  const html = await (await fetch(url)).text();
  const dom = new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    beforeParse(w) {
      (w as unknown as { fetch: unknown }).fetch = (u: string, o?: RequestInit) => fetch(new URL(String(u), w.location.href), o);
    },
  });
  const d = dom.window.document;
  await vi.waitFor(() => listo(d, ipc), { timeout: ESPERA_DIBUJO_MS, interval: 50 });
  const textos = [1, 2, 3, 4, 5].map((n) => textosDe(marca(d, `rel-chart-${n}`) as Element));
  return { d, textos };
}

/** Lo que queda en español en la página en inglés: textos iguales a los de la española (salvo nombres propios) o con palabras españolas. */
function sinTraducir(es: Pagina, en: Pagina): string[] {
  const espanol = new Set(es.textos.flat());
  return en.textos.flat().filter((t) => (espanol.has(t) && !PROPIOS.has(t)) || ESPANOL.test(t));
}

/** Datos de la página (las celdas de sus tablas, que no se traducen): los mismos en los dos idiomas. */
const datos = (p: Pagina): string[] => [...p.d.querySelectorAll('table td')].map((c) => String(c.textContent)).filter((t) => !/\p{L}/u.test(t));

/**
 * Plazo de las descargas del INE en estas pruebas. Las cuatro páginas se abren a la vez en el mismo proceso que el doble
 * del INE: con un plazo corto, en una máquina cargada el doble «sano» no llega a tiempo y la app sirve (bien) su aviso o
 * su error; el gráfico del IPC, por ejemplo, muestra «No se han podido cargar los datos» sin dibujar su <svg> y la espera
 * de dibujo no termina nunca. Con 10 s ya pasaba en CI. El plazo no es lo que se prueba aquí: se deja muy holgado, por
 * debajo de la espera de dibujo (el INE caído rechaza al momento, así que no alarga ese escenario).
 */
const PLAZO_INE_MS = 120000;

/**
 * Datos que piden las páginas. Antes de abrirlas se piden desde Node (sin plazo propio) al escenario con el INE sirviendo
 * datos, como hace la app al arrancar antes de dar /health por bueno: así las páginas los encuentran ya descargados. Sin
 * esto, en una máquina de CI cargada la descarga del doble «sano» (en el mismo hilo que las cuatro páginas) dura más que
 * los intentos de la página de los ocupados (20 s cada uno, tres veces): la página se rinde, muestra (bien) «No se han
 * podido cargar los datos» sin dibujar su <svg> y la espera de dibujo no termina nunca. La descarga no es lo que se prueba.
 */
const DATOS_PAGINA = ['data/ocupados-sector/espana.json', 'data/piramide/espana.json', 'data/cruce/renta-neta-media-persona/tasa-paro.json', 'data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', 'comparar/paro-ccaa.json', 'data/serie/ipc-general/espana.json'];

/** Pide a la app todos los datos de las páginas y espera a tenerlos (quedan en sus cachés). */
async function calentar(base: string): Promise<void> {
  await Promise.all(DATOS_PAGINA.map(async (ruta) => (await fetch(`${base}${ruta}`)).arrayBuffer()));
}

/** Límite del beforeAll: el calentamiento (hasta el plazo del INE), la espera de dibujo y la descarga de las páginas. */
const LIMITE_PREPARACION_MS = PLAZO_INE_MS + ESPERA_DIBUJO_MS + 30000;

/** Cachés de los ocupados y de la pirámide que esperan la descarga del doble «sano» tanto como el plazo del INE. */
function sinPrisa<T extends { store: { esperaMs?: number } }>(cache: T): T {
  cache.store.esperaMs = PLAZO_INE_MS;
  return cache;
}

/**
 * El servidor de prueba no cierra las conexiones inactivas (0 = sin plazo; `close()` las cierra al final). Las páginas
 * piden sus datos con el `fetch` de Node, que reutiliza la conexión abierta y, a diferencia de un navegador, no repite la
 * petición si el servidor la cierra justo entonces: en una máquina cargada el cierre por inactividad (5 s) coincide con
 * una petición, que falla con ECONNRESET, y el gráfico muestra (bien) su aviso de error. Ese cierre no es lo que se prueba.
 */
const SIN_CIERRE_POR_INACTIVIDAD = 0;

async function escenario(fetcher: Fetcher): Promise<{ app: Server; base: string }> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher }, undefined, undefined, undefined, { deadlineMs: PLAZO_INE_MS, ocupados: sinPrisa(ocupadosSinPrisa()), piramide: sinPrisa(piramideSinPrisa()), cruce: createCruceCache(undefined, undefined, undefined, rentaParoGrabada) });
  app.keepAliveTimeout = SIN_CIERRE_POR_INACTIVIDAD;
  await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
  return { app, base: `http://127.0.0.1:${(app.address() as AddressInfo).port}/` };
}

const servidores: Server[] = [];
const bien: { es?: Pagina; en?: Pagina } = {};
const caido: { es?: Pagina; en?: Pagina; ocupados?: Response } = {};

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const a = await escenario(fakeIne());
  const b = await escenario(() => Promise.reject(new Error('INE caído')));
  servidores.push(a.app, b.app);
  await calentar(a.base);
  [bien.es, bien.en, caido.es, caido.en, caido.ocupados] = await Promise.all([
    abrir(a.base, '', true),
    abrir(a.base, '?lang=en', true),
    abrir(b.base, '', false),
    abrir(b.base, '?lang=en', false),
    fetch(`${b.base}data/ocupados-sector/espana.json`),
  ]);
}, LIMITE_PREPARACION_MS);
afterAll(() => {
  servidores.forEach((s) => s.close());
  vi.restoreAllMocks();
});

const pag = (p: Pagina | undefined): Pagina => p as Pagina;

describe('«Relaciones» en inglés con el INE sirviendo datos', () => {
  it('los cinco gráficos tienen textos y ninguno queda en español', () => {
    for (const t of pag(bien.en).textos) expect(t.length).toBeGreaterThan(0);
    expect(sinTraducir(pag(bien.es), pag(bien.en))).toEqual([]);
  });
  it('los títulos, ejes, etiquetas y conclusiones marcados son distintos de los españoles', () => {
    const es = pag(bien.es).d;
    const en = pag(bien.en).d;
    for (let n = 1; n <= 5; n++) {
      expect(texto(en, `rel-chart-${n}-title`)).not.toBe(texto(es, `rel-chart-${n}-title`));
      expect(texto(en, `rel-conclusion-${n}`)).not.toBe(texto(es, `rel-conclusion-${n}`));
      for (const tipo of ['axis', 'label']) {
        const ingles = [...en.querySelectorAll(`[data-testid="rel-chart-${n}-${tipo}"]`)].map((e) => e.textContent);
        const espanol = [...es.querySelectorAll(`[data-testid="rel-chart-${n}-${tipo}"]`)].map((e) => e.textContent);
        expect(ingles).toHaveLength(espanol.length);
        expect(ingles.length).toBeGreaterThan(0);
        // Las marcas con solo cifras (años, edades, valores de los ejes) y los nombres propios se escriben igual en los dos idiomas.
        ingles.forEach((t, i) => { if (/\p{L}/u.test(String(t)) && !PROPIOS.has(String(t).trim())) expect(t).not.toBe(espanol[i]); });
      }
    }
  });
  it('los cinco gráficos marcan ejes y etiquetas, también los que solo tienen cifras', () => {
    for (const p of [bien.es, bien.en]) {
      const d = pag(p).d;
      const de = (id: string): string[] => [...d.querySelectorAll(`[data-testid="${id}"]`)].map((e) => String(e.textContent).trim());
      for (let n = 1; n <= 5; n++) for (const t of ['axis', 'label']) expect(de(`rel-chart-${n}-${t}`).filter((s) => s !== '').length).toBeGreaterThan(0);
      expect(de('rel-chart-5-axis')).toEqual(expect.arrayContaining(['0-4', '85+']));
      expect(de('rel-chart-3-axis').some((s) => /^\d{4}$/.test(s))).toBe(true);
      expect(de('rel-chart-1-axis').some((s) => /^\d+ ?%$/.test(s))).toBe(true);
    }
    expect([...pag(bien.en).d.querySelectorAll('[data-testid="rel-chart-1-label"]')].map((e) => e.textContent)).toContain('Selected territory');
  });
  it('los títulos que faltaban', () => {
    expect(texto(pag(bien.en).d, 'rel-chart-1-title')).toBe('Income and unemployment by autonomous community');
    expect(texto(pag(bien.en).d, 'rel-chart-2-title')).toBe('Employment by economic sector');
    expect(marca(pag(bien.en).d, 'relaciones-seccion')?.getAttribute('aria-label')).toBe('Income and unemployment by autonomous community');
  });
  it('en español la página sigue en español', () => {
    expect(texto(pag(bien.es).d, 'rel-chart-2-title')).toBe('Empleo por sector económico');
    expect(texto(pag(bien.es).d, 'rel-conclusion-1')).toMatch(/^En \d{4}, la relación entre la renta y el paro/);
  });
  it('los datos son los mismos en los dos idiomas', () => {
    expect(datos(pag(bien.en)).length).toBeGreaterThan(0);
    // Desde FACT-107 las cifras se escriben a la inglesa (5.5%, 10,100 €): se comparan los valores, no su escritura.
    const valor = (t: string, miles: string, coma: string): string => t.split(miles).join('').replace(coma, '.').replace(/[\s%]/gu, '');
    expect(datos(pag(bien.en)).map((t) => valor(t, ',', '.'))).toEqual(datos(pag(bien.es)).map((t) => valor(t, '.', ',')));
  });
});

/** Cuántos elementos lleva cada marca rel-chart-N-* y rel-conclusion-N. */
function cuentas(d: Document): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of d.querySelectorAll('[data-testid^="rel-chart-"], [data-testid^="rel-conclusion-"]')) {
    const id = String(e.getAttribute('data-testid'));
    out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

describe('marcas de los cinco gráficos', () => {
  it('cada marca está en un número estable de elementos, sin envolturas anidadas repetidas', async () => {
    const d = pag(bien.en).d;
    const antes = cuentas(d);
    for (let n = 1; n <= 5; n++) for (const t of ['title', 'axis', 'label', 'warning']) expect(antes[`rel-chart-${n}-${t}`] ?? 0).toBeLessThan(60);
    expect(antes).toMatchObject({ 'rel-chart-1-title': 1, 'rel-chart-2-title': 1, 'rel-chart-3-title': 1, 'rel-chart-4-title': 1, 'rel-chart-5-title': 1, 'rel-conclusion-1': 1, 'rel-conclusion-2': 1, 'rel-conclusion-3': 1, 'rel-conclusion-4': 1, 'rel-conclusion-5': 1 });
    const extra = d.createElement('p');
    (marca(d, 'rel-chart-2') as Element).appendChild(extra);
    extra.remove();
    await new Promise((r) => d.defaultView?.setTimeout(r, 20));
    expect(cuentas(d)).toEqual(antes);
    for (const id of Object.keys(antes)) expect(d.querySelectorAll(`[data-testid="${id}"] [data-testid="${id}"]`)).toHaveLength(0);
  });
});

describe('«Relaciones» con el INE caído', () => {
  it('los ocupados se sirven con la muestra grabada, marcada como no actualizada', async () => {
    const r = caido.ocupados as Response;
    expect(r.status).toBe(200);
    expect((JSON.parse(String(r.headers.get('x-ipc-estado'))) as { fallo: boolean }).fallo).toBe(true);
    expect(((await r.json()) as { datos: unknown[] }).datos.length).toBeGreaterThan(0);
  });
  it('el gráfico 2 se dibuja, sin aviso de error, en los dos idiomas', () => {
    for (const p of [caido.es, caido.en]) {
      expect(pag(p).d.querySelector('#oc-grafico svg')).not.toBeNull();
      expect(pag(p).d.querySelectorAll('[data-testid="rel-chart-2"] [data-testid="mensaje-error"]')).toHaveLength(0);
    }
  });
  it('los avisos propios de los gráficos están en inglés y ningún texto queda en español', () => {
    const avisos = [1, 2, 3, 4, 5].flatMap((n) => [...pag(caido.en).d.querySelectorAll(`[data-testid="rel-chart-${n}-warning"]`)].map((e) => String(e.textContent).trim()));
    expect(avisos.some((a) => a.startsWith('Showing the latest'))).toBe(true);
    expect(avisos.filter((a) => ESPANOL.test(a))).toEqual([]);
    expect(sinTraducir(pag(caido.es), pag(caido.en))).toEqual([]);
  });
});
