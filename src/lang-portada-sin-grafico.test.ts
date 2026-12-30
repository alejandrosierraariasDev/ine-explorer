import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { conGraficoIpc, PORTADA_IPC_SCRIPT } from './ipc-portada-page.js';
import { renderPage, renderStaleNotice } from './render.js';
import { LANG_SCRIPT } from '../tests/lang-dom.js';
import { conAyudantesDeMutacion } from '../tests/stryker-jsdom.js';

const FILTROS = 'sexo=mujeres&territorio=galicia&periodo=2023';

/**
 * Portada sin el gráfico de IPC frente a salarios (aviso de datos no disponibles): no pide explore.js, solo
 * ipc-portada.js. Se ejecuta ese script y, si pide lang.js, también este (FACT-101).
 */
function portadaSinGrafico(query: string): Document {
  const html = conGraficoIpc(renderPage('Datos no disponibles', '', renderStaleNotice()));
  expect(html).not.toContain('explore.js');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: `http://localhost/${query}` });
  const w = dom.window as unknown as Record<string, unknown> & { eval(s: string): void };
  // La consulta «serie» queda pendiente: aquí solo importa el idioma.
  w.fetch = (): Promise<never> => new Promise<never>(() => undefined);
  conAyudantesDeMutacion(w, PORTADA_IPC_SCRIPT);
  w.eval(PORTADA_IPC_SCRIPT);
  if (dom.window.document.head.querySelector('script[src="lang.js"]') !== null) {
    conAyudantesDeMutacion(w, LANG_SCRIPT);
    w.eval(LANG_SCRIPT);
  }
  return dom.window.document;
}

const activo = (d: Document): string | null | undefined => d.querySelector('[data-testid="active-language"]')?.textContent;

describe('selector de idioma en la portada sin gráfico (FACT-101)', () => {
  it('ipc-portada.js pide lang.js una sola vez: cabecera con selector e indicador «es»', () => {
    const d = portadaSinGrafico(`?${FILTROS}`);
    expect(d.head.querySelectorAll('script[src="lang.js"]')).toHaveLength(1);
    expect(d.querySelectorAll('header.site-header[data-testid="site-header"] [data-testid="lang-selector"]')).toHaveLength(1);
    expect(activo(d)).toBe('es');
  });
  it('al elegir English la dirección lleva lang=en y conserva filtros, territorio y periodo', () => {
    const d = portadaSinGrafico(`?${FILTROS}`);
    (d.querySelector('[data-testid="lang-option-en"]') as HTMLElement).click();
    const p = new URLSearchParams(d.location.search);
    expect([p.get('lang'), p.get('sexo'), p.get('territorio'), p.get('periodo')]).toEqual(['en', 'mujeres', 'galicia', '2023']);
    expect(activo(d)).toBe('en');
  });
  it('una dirección con lang=en abre la portada en inglés', () => {
    const d = portadaSinGrafico(`?lang=en&${FILTROS}`);
    expect(activo(d)).toBe('en');
    expect(d.location.search).toBe(`?lang=en&${FILTROS}`);
  });
});
