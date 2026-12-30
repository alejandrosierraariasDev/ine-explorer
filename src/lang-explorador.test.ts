import { describe, expect, it } from 'vitest';
import { abrirLang } from '../tests/lang-dom.js';
import { EXPLORADOR_SECCION } from './explorador-page.js';
import { avisoExp, cargandoExp, fuentesHtmlExp, pocosDatosExp, propuestaExp, propuestaLineasExp, tablaDatosExp } from './explorador-view.js';

const textos = (d: Document, sel: string): string[] => [...d.querySelectorAll(sel)].map((e) => String(e.textContent).trim());
const attr = (d: Document, sel: string, a: string): string => String(d.querySelector(sel)?.getAttribute(a));

describe('textos propios del Explorador en inglés (FACT-105)', () => {
  it('etiquetas, botones, selectores y ayudas salen en inglés y en español vuelven idénticos', () => {
    const p = abrirLang(`<main>${EXPLORADOR_SECCION}</main>`);
    const antes = p.d.body.innerHTML;
    p.en();
    expect(textos(p.d, '[data-testid="view-scatter"]')).toEqual(['Scatter plot by territory']);
    expect(textos(p.d, '[data-testid="view-lines"]')).toEqual(['Lines over time']);
    expect(textos(p.d, 'label[for="exp-territorio"]')).toEqual(['Territory']);
    expect(textos(p.d, 'label[for="exp-periodo"]')).toEqual(['Period']);
    expect(textos(p.d, '#exp-periodo option')).toEqual(['Most recent']);
    expect(textos(p.d, '#exp-territorio option')[0]).toBe('All');
    expect(attr(p.d, '.exp-vistas', 'aria-label')).toBe('View');
    expect(attr(p.d, '#exp-a-lista', 'aria-label')).toBe('Options A');
    expect(attr(p.d, '#exp-b-lista', 'aria-label')).toBe('Options B');
    p.es();
    expect(p.d.body.innerHTML).toBe(antes);
  });

  it('avisos, propuestas, fuentes y tabla salen en inglés', () => {
    const html = avisoExp('Elige dos indicadores para compararlos.') + avisoExp('Elige dos indicadores distintos para compararlos.') + avisoExp('No se han podido cargar los datos del cruce.') + pocosDatosExp() + cargandoExp() +
      propuestaExp(19, '2024') + propuestaLineasExp(8, '2020', '2024') + fuentesHtmlExp(['IPC', 'Tasa de paro'], ['INE – Índice de Precios de Consumo (https://www.ine.es/jaxiT3/Tabla.htm?t=76125)', '']) +
      tablaDatosExp('Periodo', [{ etiqueta: '2020', a: 1, b: 2 }], 'IPC', 'Tasa de paro') + tablaDatosExp('Territorio', [{ etiqueta: 'Andalucía', a: 1, b: 2 }], 'IPC', 'Tasa de paro');
    const p = abrirLang(`<main>${html}</main>`);
    p.en();
    const t = String(p.d.body.textContent);
    expect(t).toContain('Choose two indicators to compare them.');
    expect(t).toContain('Choose two different indicators to compare them.');
    expect(t).toContain('The cross data could not be loaded.');
    expect(t).toContain('There is not enough data in common to compare these indicators');
    expect(t).toContain('Loading the cross data…');
    expect(t).toContain('We suggest a scatter plot by territory: one point for each of the 19 territories in common, using data from 2024.');
    expect(t).toContain('We suggest lines compared over time: one line per indicator over the 8 periods in common, from 2020 to 2024.');
    expect(t).toContain('INE – Consumer Price Index (https://www.ine.es/jaxiT3/Tabla.htm?t=76125)');
    expect(t).toContain('source not available');
    expect(textos(p.d, 'caption')).toEqual(['Values by period', 'Values by territory']);
    expect(attr(p.d, '[data-testid="chart-data-table"]', 'aria-label')).toBe('Chart data');
    expect(attr(p.d, '[data-testid="explorador-fuente"]', 'aria-label')).toBe('Sources');
    expect(t).toContain('Andalusia');
    expect(t).not.toMatch(/Elige|Proponemos|Cargando|Valores por|cruce/);
  });
});

const parrafos = (xs: string[]): string => xs.map((f) => ['<p>', f, '</p>'].join('')).join('');

describe('reglas de traducción del Explorador (FACT-105)', () => {
  it('una fuente desconocida se queda tal cual', () => {
    const p = abrirLang(`<main>${fuentesHtmlExp(['IPC', 'IPC'], ['INE – Otra cosa (https://x.es/t)', 'x'])}</main>`);
    p.en();
    expect(String(p.d.body.textContent)).toContain('INE – Otra cosa (https://x.es/t)');
  });

  it('las reglas nuevas solo traducen la frase entera y aceptan fuentes http', () => {
    const frases = ['xOpciones A', 'Opciones A.', 'xValores por periodo', 'Valores por periodos', 'INE – Índice de Precios de Consumo (http://ine.es/t)',
      'xProponemos líneas comparadas en el tiempo: una línea por indicador sobre los 8 periodos en común, de 2020 a 2024.'];
    const p = abrirLang(`<main>${parrafos(frases)}</main>`);
    p.en();
    expect(textos(p.d, 'p')).toEqual([frases[0], frases[1], frases[2], frases[3], 'INE – Consumer Price Index (http://ine.es/t)', frases[5]]);
  });
});
