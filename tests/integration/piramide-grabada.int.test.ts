import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { JSDOM } from 'jsdom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIRAMIDE_SCRIPT, PIRAMIDE_SCRIPT_ESTATICO } from '../../src/piramide-page.js';
import { paresGrabados, piramideGrabadaDe } from '../../src/piramide-grabada.js';
import { createApp } from '../../src/server.js';
import { VISTAS_DOCS } from '../../src/vistas-page.js';
import { conAyudantesDeMutacion } from '../stryker-jsdom.js';

// FACT-94: la pirámide de población (/piramide.html) con cada territorio de su lista y otros años que los de por defecto,
// aunque el INE no responda: la app sirve las respuestas grabadas del MCP real de cada territorio, y la web estática
// (que no lee los parámetros de la consulta) sus ficheros fijos de cada territorio y par de años.
const ORIGEN = 'https://piramide.test';
const PAGINA = String(VISTAS_DOCS.find(([p]) => p === '/piramide.html')?.[1]);

let app: Server | undefined;
const base = (): string => `http://127.0.0.1:${(app?.address() as AddressInfo).port}`;

beforeAll(async () => {
  await piramideGrabadaDe('espana');
}, 30_000);
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  app?.close();
  app = undefined;
  vi.restoreAllMocks();
});

type Servir = (ruta: string) => Promise<Response>;

/** Abre /piramide.html con `search`, con `script` y los datos de `servir`; espera a que la pirámide esté pintada. */
async function abrir(search: string, script: string, servir: Servir): Promise<{ dom: JSDOM; doc: Document; pedidos: string[] }> {
  const dom = new JSDOM(PAGINA, { runScripts: 'outside-only', url: `${ORIGEN}/piramide.html${search}`, pretendToBeVisual: true });
  const w = dom.window as unknown as Record<string, unknown> & { eval(s: string): void };
  const pedidos: string[] = [];
  w.fetch = (u: string): Promise<Response> => {
    const url = new URL(u, `${ORIGEN}/piramide.html`);
    pedidos.push(url.pathname + url.search);
    return servir(url.pathname + url.search);
  };
  conAyudantesDeMutacion(w, script);
  w.eval(script);
  const doc = dom.window.document;
  await vi.waitFor(() => {
    if (doc.querySelector('[data-testid="pyramid-chart"], [data-testid="data-warning"]') === null) throw new Error('sin pirámide');
  }, { timeout: 4000, interval: 10 });
  return { dom, doc, pedidos };
}

/** Elige `valor` en un selector, como la persona. */
function elegir(v: { dom: JSDOM; doc: Document }, testid: string, valor: string): void {
  const sel = v.doc.querySelector(`[data-testid="${testid}"]`) as HTMLSelectElement;
  sel.value = valor;
  sel.dispatchEvent(new v.dom.window.Event('change', { bubbles: true }));
}

const titulo = (doc: Document): string => String(doc.querySelector('[data-testid="pyramid-chart"] h3')?.textContent);
const opciones = (doc: Document, testid: string): string[] => Array.from(doc.querySelectorAll(`[data-testid="${testid}"] option`), (o) => String(o.getAttribute('value')));
/** Mensajes de error en pantalla (el aviso de que se muestra el último dato grabado no lo es: los datos sí se ven). */
const avisos = (doc: Document): string[] => Array.from(doc.querySelectorAll('[data-testid="mensaje-error"]'), (e) => String(e.textContent));

async function esperarTitulo(doc: Document, esperado: string): Promise<void> {
  await vi.waitFor(() => {
    expect(titulo(doc)).toBe(esperado);
  }, { timeout: 4000, interval: 10 });
}

/** La app de verdad con un INE que no responde: sirve la página, el script y la consulta «piramide». */
const servidorSinIne = (): Servir => {
  app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('INE caído')) }).listen(0);
  return (ruta) => fetch(base() + ruta);
};

describe('pirámide servida por la app con el INE caído', () => {
  it('al elegir Cataluña dibuja su pirámide y ofrece años distintos de los de por defecto, sin error', async () => {
    const v = await abrir('', PIRAMIDE_SCRIPT, servidorSinIne());
    expect(titulo(v.doc)).toBe('Población por sexo y edad, España, 1971 y 2026');
    elegir(v, 'filtro-territorio', 'cataluna');
    await esperarTitulo(v.doc, 'Población por sexo y edad, Cataluña, 1971 y 2026');
    expect(opciones(v.doc, 'filtro-periodo')).toEqual(['1971', '1991', '2011', '2026']);
    elegir(v, 'filtro-periodo', '2011');
    await esperarTitulo(v.doc, 'Población por sexo y edad, Cataluña, 1971 y 2011');
    expect(v.pedidos).toContain('/data/piramide/cataluna.json?anio1=1971&anio2=2011');
    expect(v.doc.querySelectorAll('[data-testid="pyramid-bar"]').length).toBeGreaterThan(0);
    expect(avisos(v.doc)).toEqual([]);
  });
  it('una dirección con territorio y año válidos los muestra; con un territorio inexistente, España y el año pedido', async () => {
    const servir = servidorSinIne();
    const valida = await abrir('?territorio=Galicia&periodo=2011&tramo=1991', PIRAMIDE_SCRIPT, servir);
    await esperarTitulo(valida.doc, 'Población por sexo y edad, Galicia, 1991 y 2011');
    expect(avisos(valida.doc)).toEqual([]);
    const inexistente = await abrir('?territorio=territorio-inexistente&periodo=2011', PIRAMIDE_SCRIPT, servir);
    await esperarTitulo(inexistente.doc, 'Población por sexo y edad, España, 1971 y 2011');
    expect((inexistente.doc.querySelector('[data-testid="filtro-territorio"]') as HTMLSelectElement).value).toBe('espana');
    expect(avisos(inexistente.doc)).toEqual([]);
  });
});

/** Web estática: sirve los ficheros publicados por su ruta, sin leer los parámetros de la consulta. */
async function servidorEstatico(): Promise<Servir> {
  const ficheros = new Map<string, unknown>();
  for (const slug of ['espana', 'cataluna']) {
    ficheros.set(`/data/piramide/${slug}.json`, await piramideGrabadaDe(slug));
    for (const anios of paresGrabados()) ficheros.set(`/data/piramide/${slug}/${anios.join('-')}.json`, await piramideGrabadaDe(slug, anios));
  }
  return (ruta) => {
    const valor = ficheros.get(ruta.split('?')[0] as string);
    return Promise.resolve(valor === undefined ? new Response('no', { status: 404 }) : new Response(JSON.stringify(valor)));
  };
}

describe('pirámide de la web estática', () => {
  it('pide el fichero fijo de cada territorio y par de años: Cataluña con 1991 y 2026', async () => {
    const v = await abrir('', PIRAMIDE_SCRIPT_ESTATICO, await servidorEstatico());
    elegir(v, 'filtro-territorio', 'cataluna');
    await esperarTitulo(v.doc, 'Población por sexo y edad, Cataluña, 1971 y 2026');
    elegir(v, 'filtro-tramo', '1991');
    await esperarTitulo(v.doc, 'Población por sexo y edad, Cataluña, 1991 y 2026');
    expect(v.pedidos).toEqual(['/data/piramide/espana.json', '/data/piramide/cataluna/1971-2026.json', '/data/piramide/cataluna/1991-2026.json']);
    expect(avisos(v.doc)).toEqual([]);
  });
  it('con el script de la app, la web estática no tendría los años pedidos (por eso publica el suyo)', async () => {
    const v = await abrir('', PIRAMIDE_SCRIPT, await servidorEstatico());
    elegir(v, 'filtro-tramo', '1991');
    await vi.waitFor(() => {
      expect(v.pedidos).toHaveLength(2);
    });
    expect(v.pedidos[1]).toBe('/data/piramide/espana.json?anio1=1991&anio2=2026');
  });
});
