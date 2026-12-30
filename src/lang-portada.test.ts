import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';
import { LANG_SCRIPT } from '../tests/lang-dom.js';
import { cruceDatos, dispersion } from './chart.js';
import { CRUCE_EJEMPLO } from './cruce-snapshot.js';
import { mcpGrabado, paroGrabado, piramideGrabada } from './grabado.js';
import { HEAT_SECTION } from './heatmap-page.js';
import { filtrosHtml, TERRITORIOS as IPC_TERRITORIOS } from './ipc-filtros-page.js';
import { PORTADA_IPC_HTML } from './ipc-portada-page.js';
import { TERRITORIOS } from './ocupados.js';
import { AREAS_MARCO, RELACIONES_MARCO } from './ocupados-page.js';
import { controlHtml, cuerpoCargando, cuerpoHtml, detalleHtml, filasDe, periodoAreasHtml, resetHtml, selectorHtml } from './ocupados-view.js';
import { PIRAMIDE_CARGANDO } from './piramide-page.js';
import { pirHtml, pirValor } from './piramide-view.js';
import { portadaPublicada } from './portada-estatica.js';
import * as rv from './relaciones-view.js';

// FACT-100 (REQ-I18N-3): con «English», ningún texto visible de la portada queda en español. La portada se arma con su
// propio código: la publicada con las respuestas grabadas del MCP y, en su <main>, lo que pintan los scripts de cada
// sección con los datos grabados o publicados (IPC, renta y paro, tasa de paro, ocupados por sector y pirámide).

const NOW = new Date('2026-12-20T00:00:00Z');
const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(`../public/data/${ruta}`, import.meta.url), 'utf8'));
// Palabras del español que no existen en inglés (como palabras sueltas) y letras propias del español.
const PALABRAS = 'de la el los las del y en por un una periodo relación renta paro fuente ocupados año datos más menos trimestre sin con hay todo todos desde hasta mes'.split(' ');
const LETRAS = /[áéíóúñ¿¡]/i;
const espanol = (t: string): boolean => LETRAS.test(t) || t.toLowerCase().split(/[^\p{L}]+/u).some((w) => PALABRAS.includes(w));
// Nombres propios en inglés que llevan una palabra que también es española.
const PROPIOS = ['Castile-La Mancha'];
const ATRIBUTOS = ['aria-label', 'title', 'aria-roledescription'];

function ipc(): string {
  const p = rv.puntos(leer('serie/ipc-general/espana.json'));
  return PORTADA_IPC_HTML + filtrosHtml(IPC_TERRITORIOS, ['2025', '2026'], 'Madrid', '') + rv.chart(p, 720) + rv.conclusion(p) + `<ul>${rv.datosHtml(p)}</ul>`;
}

function dispersionHtml(): string {
  const d = cruceDatos(CRUCE_EJEMPLO);
  return RELACIONES_MARCO + dispersion(d, 720) + `<p>${rv.conclusionDispersion(d)}</p><p>${rv.notaDispersion(d, null)}</p><table>${rv.tablaDispersion(d)}</table>`;
}

async function calor(): Promise<string> {
  const g = rv.heatGrid(await paroGrabado());
  return HEAT_SECTION + rv.heatFoco(rv.heatSvg(g, 720), g) + rv.heatLegendSvg(g, 720) + rv.heatControls(g, 0, g.periodos.length - 1, undefined, '') + rv.heatTable(g) + rv.heatConclusion(g);
}

function ocupados(): string {
  const data = leer('ocupados-sector/espana.json');
  const filas = filasDe(data);
  const cuerpo = cuerpoHtml(filas, data, NOMBRES, null) + detalleHtml(filas[0] as (typeof filas)[number], NOMBRES) + resetHtml() + controlHtml('pct');
  return AREAS_MARCO.replace('<!--cuerpo-->', cuerpo) + selectorHtml([...TERRITORIOS]) + periodoAreasHtml(filas, '') + cuerpoCargando();
}

async function piramide(): Promise<string> {
  return PIRAMIDE_CARGANDO + pirHtml(await piramideGrabada(), []) + `<ul>${pirValor('Hombres', '2026', '1000')}</ul>`;
}

/** Textos (nodos de texto y atributos accesibles) que siguen en español, fuera de los datos del INE y del selector. */
function enEspanol(d: Document): string[] {
  const fuera = (el: Element): boolean => ['SCRIPT', 'STYLE'].includes(el.tagName.toUpperCase()) || el.closest('[data-testid="data-content"],[data-testid="lang-selector"]') !== null;
  const queda = (t: string | null): boolean => t !== null && espanol(t) && !PROPIOS.includes(t.trim());
  const out: string[] = [];
  const walker = d.createTreeWalker(d.documentElement, 5);
  for (let n: Node | null = walker.currentNode; n !== null; n = walker.nextNode()) {
    const el = n.nodeType === 1 ? (n as Element) : n.parentElement;
    if (el === null || fuera(el)) continue;
    if (n.nodeType === 3 && queda(n.nodeValue)) out.push(String(n.nodeValue));
    if (n.nodeType === 1) out.push(...ATRIBUTOS.map((a) => el.getAttribute(a)).filter(queda).map(String));
  }
  return out;
}

let html = '';
beforeAll(async () => {
  const secciones = [ipc(), dispersionHtml(), await calor(), ocupados(), await piramide()];
  html = (await portadaPublicada({ url: 'grabado:', fetcher: mcpGrabado() }, NOW)).replace('</main>', () => `${secciones.join('')}</main>`);
}, 10000);

function abrir(): { d: Document; clic: (l: string) => void } {
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
  const d = dom.window.document;
  return { d, clic: (l) => (d.querySelector(`[data-lang="${l}"]`) as HTMLElement).click() };
}

// Todo el trabajo pesado (armar el JSDOM, ejecutar el script de idioma y recorrer el árbol) se hace en beforeAll, con
// su propio límite de tiempo: así cada test solo comprueba y no depende de la carga de la máquina (límite de 2 s).
let base = { secciones: 0, espanol: 0 };
let enIngles: string[] = [];
let vuelta = { antes: '', ingles: '', despues: '' };
const sinPulsado = (h: string): string => h.replace(/ aria-pressed="(true|false)"/g, '');
beforeAll(() => {
  const primero = abrir();
  const sel = '[data-testid="seccion-ipc"], [data-testid="seccion-relaciones"], [data-testid="relaciones-ocupados"], [data-testid="piramide-bloque"], [data-testid="paro-grid"]';
  base = { secciones: primero.d.querySelectorAll(sel).length, espanol: enEspanol(primero.d).length };
  const ingles = abrir();
  ingles.clic('en');
  enIngles = enEspanol(ingles.d);
  const ida = abrir();
  const antes = ida.d.body.innerHTML;
  ida.clic('en');
  const enHtml = ida.d.body.innerHTML;
  ida.clic('es');
  vuelta = { antes, ingles: enHtml, despues: ida.d.body.innerHTML };
}, 20000);

describe('portada en inglés (FACT-100, AC-I18N-3-1 y AC-I18N-3-2)', () => {
  it('la portada armada tiene todas sus secciones y, en español, sus textos', () => {
    expect(base.secciones).toBe(5);
    expect(base.espanol).toBeGreaterThan(100);
  });
  it('con «English», ningún texto visible ni etiqueta accesible queda en español (salvo los datos del INE)', () => {
    expect(enIngles).toEqual([]);
  });
  it('con «Español» otra vez, la portada vuelve exactamente a sus textos originales', () => {
    expect(vuelta.ingles).not.toBe(vuelta.antes);
    expect(sinPulsado(vuelta.despues)).toBe(sinPulsado(vuelta.antes));
  });
});
