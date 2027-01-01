/**
 * Abre una pantalla servida por la app en un DOM real (JSDOM) tal como la abre el navegador: su documento, sus scripts
 * (también los que cargan otros scripts, como lang.js) y sus datos, todo pedido a la app. Sirve para mirar los textos
 * que quedan en pantalla en cada idioma (FACT-106).
 */
import { JSDOM, VirtualConsole } from 'jsdom';

/** Palabras del español que no existen en inglés como palabras sueltas, y letras propias del español. */
const PALABRAS = new Set('de la el los las del y en por un una periodo relación renta paro fuente ocupados año datos más menos trimestre sin con hay todo todos desde hasta mes tasa'.split(' '));
const LETRAS = /[áéíóúñ¿¡]/i;
/** Nombres propios en inglés que llevan una palabra que también es española. */
const PROPIOS = new Set(['Castile-La Mancha']);
const ATRIBUTOS = ['aria-label', 'title', 'alt', 'placeholder', 'aria-roledescription'];

/** ¿Parece español el texto? */
export function pareceEspanol(t: string): boolean {
  const s = t.trim();
  if (s === '' || PROPIOS.has(s)) return false;
  return LETRAS.test(s) || s.toLowerCase().split(/[^\p{L}]+/u).some((w) => PALABRAS.has(w));
}

/** ¿Lo ve el usuario (o un lector de pantalla)? Fuera: scripts, estilos, lo oculto y el propio selector de idioma. */
function fuera(el: Element): boolean {
  return el.closest('script,style,template,noscript,[hidden],.lang-selector') !== null;
}

/** Textos visibles y etiquetas accesibles del documento, y su título. */
export function textosVisibles(d: Document): string[] {
  const out = [d.title];
  const walker = d.createTreeWalker(d.body, 5);
  for (let n: Node | null = walker.currentNode; n !== null; n = walker.nextNode()) {
    const el = n.nodeType === 1 ? (n as Element) : n.parentElement;
    if (el === null || fuera(el)) continue;
    if (n.nodeType === 3) out.push(String(n.nodeValue).trim());
    else for (const a of ATRIBUTOS) out.push(`${a}=${el.getAttribute(a) ?? ''}`);
  }
  return out.filter((t) => t !== '' && !t.endsWith('='));
}

/** Los textos visibles que parecen español, sin repetir. */
export function textosEnEspanol(d: Document): string[] {
  return [...new Set(textosVisibles(d).filter((t) => pareceEspanol(t.replace(/^[a-z-]+=/, ''))))];
}

/** Ventana de JSDOM con lo que los scripts esperan del navegador y `fetch` contra la app (o, `sinRed`, que falla siempre). */
function preparar(w: Record<string, unknown> & { location: Location }, sinRed: boolean): void {
  const url = (i: string | { url: string }): URL => new URL(typeof i === 'string' ? i : i.url, w.location.href);
  w.fetch = (i: string | { url: string }, o?: RequestInit) => {
    if (sinRed) return Promise.reject(new TypeError('Failed to fetch'));
    return fetch(url(i), o?.method === undefined ? undefined : { method: o.method });
  };
  w.matchMedia = () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined });
  w.ResizeObserver = class {
    observe(): void {}
    disconnect(): void {}
  };
}

/** Pantalla abierta: su ventana y una espera a que se cumpla una condición. */
export interface PantallaAbierta {
  w: Window;
  d: Document;
  hasta: (cond: () => boolean, ms?: number) => Promise<void>;
  cerrar: () => void;
}

/** Cómo abrir la pantalla: `documento` cambia el documento recibido (p. ej. como lo sirve el worker sin red) y `sinRed` hace fallar las peticiones de datos. */
export interface ComoAbrir {
  documento?: (html: string) => string;
  sinRed?: boolean;
}

/** Abre `ruta` de la app en `base`; con `lang`, con ese idioma en la dirección. */
export async function abrirPantalla(base: string, ruta: string, lang?: 'en' | 'es', como: ComoAbrir = {}): Promise<PantallaAbierta> {
  const url = new URL(ruta, base);
  if (lang !== undefined) url.searchParams.set('lang', lang);
  const recibido = await (await fetch(url)).text();
  const html = como.documento === undefined ? recibido : como.documento(recibido);
  const dom = new JSDOM(html, { url: url.href, runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), beforeParse: (w) => preparar(w as unknown as Record<string, unknown> & { location: Location }, como.sinRed === true) });
  const w = dom.window as unknown as Window;
  const hasta = async (cond: () => boolean, ms = 8000): Promise<void> => {
    const fin = Date.now() + ms;
    while (!cond()) {
      if (Date.now() > fin) throw new Error(`${ruta}: no se cumplió a tiempo`);
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  await new Promise<void>((r) => w.addEventListener('load', () => r()));
  return { w, d: w.document, hasta, cerrar: () => dom.window.close() };
}
