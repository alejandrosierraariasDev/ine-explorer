import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { LANG_SELECTOR } from '../src/i18n.js';

/** Script del selector de idioma tal como se sirve (public/lang.js). */
export const LANG_SCRIPT = readFileSync(new URL('../public/lang.js', import.meta.url), 'utf8');

/** Página con lang.js cargado: el documento y los clics en «English» y «Español». */
export interface PaginaLang {
  d: Document;
  en: () => void;
  es: () => void;
}

/** Abre `body` en un JSDOM con la cabecera común (con o sin el selector en el documento) y ejecuta lang.js. */
export function abrirLang(body: string, conSelector = true, head = '<title>IPC frente a salarios</title>'): PaginaLang {
  const html = `<!doctype html><html lang="es"><head>${head}</head><body><header class="site-header"><a href="./">Portada</a>${conSelector ? LANG_SELECTOR : ''}</header>${body}</body></html>`;
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
  const d = dom.window.document;
  const clic = (l: string) => (): void => (d.querySelector(`[data-lang="${l}"]`) as HTMLElement).click();
  return { d, en: clic('en'), es: clic('es') };
}

/** Traducción al inglés de cada texto (un párrafo por texto), tal como queda en la página. */
export function enIngles(textos: string[]): string[] {
  const p = abrirLang('<main></main>');
  const main = p.d.querySelector('main') as HTMLElement;
  for (const t of textos) main.appendChild(p.d.createElement('p')).textContent = t;
  p.en();
  return [...main.querySelectorAll('p')].map((e) => String(e.textContent));
}
