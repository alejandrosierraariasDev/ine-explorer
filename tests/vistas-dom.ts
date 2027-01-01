/**
 * Abre la página de una vista (FACT-94) en un DOM real (JSDOM) con sus scripts publicados tal cual y sus datos servidos
 * desde la memoria: las respuestas grabadas del MCP del INE (paro, pirámide, renta y paro) y las muestras de public/data
 * (IPC y ocupados por sector). Ningún dato sale de la red.
 */
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { vi } from 'vitest';
import { PARO_CONTRATO_URL } from '../src/comparar.js';
import { cruceRentaParo, CRUCE_RENTA_PARO_PATH, ficherosPares, PARO, RENTA } from '../src/cruce.js';
import { DISPERSION_FILTROS_SCRIPT } from '../src/dispersion-filtros.js';
import { DISPERSION_SCRIPT } from '../src/dispersion-view.js';
import { EXPLORADOR_HTML, EXPLORADOR_SCRIPT } from '../src/explorador-page.js';
import { paroGrabado, piramideGrabada, rentaParoGrabada } from '../src/grabado.js';
import { HEAT_PORTADA_SCRIPT } from '../src/heatmap-portada-page.js';
import { IPC_FILTROS_SCRIPT } from '../src/ipc-filtros-page.js';
import { PORTADA_IPC_SCRIPT } from '../src/ipc-portada-page.js';
import { OCUPADOS_PATH } from '../src/ocupados.js';
import { AREAS_SCRIPT } from '../src/ocupados-page.js';
import { PIRAMIDE_SCRIPT } from '../src/piramide-page.js';
import { PIRAMIDE_PATH } from '../src/piramide.js';
import { SERIE_PATH } from '../src/serie.js';
import { conAyudantesDeMutacion } from './stryker-jsdom.js';
import { LANG_SCRIPT } from './lang-dom.js';
import { VISTAS_DOCS } from '../src/vistas-page.js';

/** Origen de las páginas abiertas (https: los datos de prueba no usan el protocolo inseguro). */
export const ORIGEN = 'https://vistas.test';

/** Scripts publicados, por su ruta relativa. */
const SCRIPTS: Record<string, string> = {
  'ipc-portada.js': PORTADA_IPC_SCRIPT,
  'ipc-filtros.js': IPC_FILTROS_SCRIPT,
  'relaciones-dispersion.js': DISPERSION_SCRIPT,
  'relaciones-filtros.js': DISPERSION_FILTROS_SCRIPT,
  'heatmap-portada.js': HEAT_PORTADA_SCRIPT,
  'relaciones-areas.js': AREAS_SCRIPT,
  'relaciones-piramide.js': PIRAMIDE_SCRIPT,
  'explorador.js': EXPLORADOR_SCRIPT,
  'lang.js': LANG_SCRIPT,
};

const publico = (ruta: string): unknown => JSON.parse(readFileSync(new URL(`../public${ruta}`, import.meta.url), 'utf8'));

let datos: Promise<Map<string, unknown>> | undefined;

/** Los ficheros de datos que piden las vistas, por su ruta relativa (sin «/» inicial). */
export function datosVistas(): Promise<Map<string, unknown>> {
  datos ??= (async () => {
    const fuente = await rentaParoGrabada();
    const rentaParo = cruceRentaParo(fuente);
    const mapa = new Map<string, unknown>([
      [SERIE_PATH.slice(1), publico(SERIE_PATH)],
      [OCUPADOS_PATH.slice(1), publico(OCUPADOS_PATH)],
      [PARO_CONTRATO_URL, await paroGrabado()],
      // La pirámide grabada trae solo sus dos años; la servida ofrece más años que elegir (los de la muestra y dos entre ellos).
      [PIRAMIDE_PATH.slice(1), { ...(await piramideGrabada()), anios_disponibles: [1971, 1991, 2011, 2026] }],
    ]);
    if (rentaParo.ok) mapa.set(CRUCE_RENTA_PARO_PATH.slice(1), rentaParo.value);
    for (const [ruta, valor] of ficherosPares(fuente, [RENTA, PARO])) mapa.set(ruta.slice(1), valor);
    return mapa;
  })();
  return datos;
}

/** Documento de una página por su ruta («/ipc.html»…, o «/explorador.html»). */
export function documentoDe(path: string): string {
  if (path === '/explorador.html') return EXPLORADOR_HTML;
  const doc = VISTAS_DOCS.find(([p]) => p === path);
  if (doc === undefined) throw new Error(`sin página ${path}`);
  return doc[1];
}

/** Ruta de los datos de España de una ruta de los de un territorio (ocupados y pirámide): la muestra sirve para todos. */
export function deEspana(ruta: string): string {
  return ruta.replace(/^(data\/(?:ocupados-sector|piramide)\/)[a-z-]+\.json$/, '$1espana.json');
}

/** Respuesta de un fichero de datos: 200 con su JSON, o 404 si no está. */
function respuesta(valor: unknown): Response {
  return valor === undefined ? new Response('no', { status: 404 }) : new Response(JSON.stringify(valor), { status: 200, headers: { 'content-type': 'application/json' } });
}

/** Una página abierta: su DOM, sus direcciones escritas con `pushState` y sus peticiones de datos. */
export interface VistaAbierta {
  dom: JSDOM;
  doc: Document;
  urls: string[];
  pedidos: string[];
}

/**
 * Abre la página `path` con la query `search` y ejecuta sus scripts en orden (como `defer`); espera a que `lista` se cumpla.
 * `propios` sirve otros datos para algunas rutas (por ejemplo, un territorio con menos trimestres).
 */
export async function abrirVista(path: string, search: string, lista: (doc: Document) => boolean, propios: Record<string, unknown> = {}): Promise<VistaAbierta> {
  const mapa = new Map([...(await datosVistas()), ...Object.entries(propios)]);
  const dom = new JSDOM(documentoDe(path), { runScripts: 'outside-only', url: `${ORIGEN}${path}${search}`, pretendToBeVisual: true });
  const w = dom.window as unknown as { fetch: unknown; eval(s: string): void; history: History };
  const pedidos: string[] = [];
  const urls: string[] = [];
  w.fetch = (u: string): Promise<Response> => {
    const ruta = new URL(u, `${ORIGEN}${path}`).pathname.slice(1);
    pedidos.push(ruta);
    return Promise.resolve(respuesta(mapa.get(ruta) ?? mapa.get(deEspana(ruta))));
  };
  const push = w.history.pushState.bind(w.history);
  w.history.pushState = (estado: unknown, titulo: string, url?: string | URL | null): void => {
    urls.push(String(url));
    push(estado, titulo, url);
  };
  const doc = dom.window.document;
  for (const s of Array.from(doc.querySelectorAll('script[src]'), (e) => e.getAttribute('src') as string)) {
    const script = SCRIPTS[s] as string;
    conAyudantesDeMutacion(w, script);
    w.eval(script);
  }
  await vi.waitFor(() => {
    if (!lista(doc)) throw new Error(`${path}${search}: la vista no está lista`);
  }, { timeout: 8000, interval: 10 });
  return { dom, doc, urls, pedidos };
}

/** El `<select>` de un filtro (por su marca de prueba); falla si no hay exactamente uno. */
export function filtro(doc: Document, testid: string): HTMLSelectElement {
  const todos = doc.querySelectorAll(`[data-testid="${testid}"]`);
  if (todos.length !== 1) throw new Error(`${testid}: ${todos.length} elementos`);
  return todos[0] as HTMLSelectElement;
}

/** Cambia un filtro a `valor` como la persona: pone el valor y avisa del cambio. */
export function elegir(vista: VistaAbierta, testid: string, valor: string): void {
  const sel = filtro(vista.doc, testid);
  sel.value = valor;
  sel.dispatchEvent(new vista.dom.window.Event('change', { bubbles: true }));
}

/** Cuántos elementos llevan la marca de prueba. */
export function cuenta(doc: Document, testid: string): number {
  return doc.querySelectorAll(`[data-testid="${testid}"]`).length;
}

/**
 * Prepara las vistas antes de sus pruebas (en un `beforeAll`, con su propio plazo): carga los datos y abre una página una vez,
 * para que la primera prueba que abra una vista, sea cual sea el orden, no pague esa preparación dentro de su plazo.
 */
export async function prepararVistas(): Promise<void> {
  await datosVistas();
  await abrirVista('/areas.html', '', (doc) => doc.querySelector('[data-testid="filtro-territorio"]') !== null);
}

/**
 * Plazo de cada prueba que abre vistas: abrir una página ejecuta sus scripts y espera hasta 8 s a que esté lista
 * (más bajo carga o instrumentada por la mutación), así que el plazo general de 2 s la haría inestable.
 */
export const PLAZO_VISTA = 30_000;

/** Plazo de la preparación: holgado, porque bajo mutación los scripts van instrumentados. */
export const PLAZO_PREPARAR = 30_000;
