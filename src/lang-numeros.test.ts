import { describe, expect, it } from 'vitest';
import { abrirLang as abrir } from '../tests/lang-dom.js';

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const textos = (d: Document, sel: string): Array<string | null> => [...d.querySelectorAll(sel)].map((e) => e.textContent);

describe('lang.js: formato de los números (FACT-107)', () => {
  it('con Español escribe el punto de miles y el espacio antes de %', () => {
    const { d } = abrir('<main><p>1234,5</p><p>3,2%</p><p>1.234,5</p><p>2026</p><p>5 %</p><p>12345,25 %</p></main>');
    expect(textos(d, 'main p')).toEqual(['1.234,5', '3,2 %', '1.234,5', '2026', '5 %', '12.345,25 %']);
  });
  it('con English pasa a coma de miles, punto decimal y % pegado, y vuelve a español', () => {
    const { d, en, es } = abrir('<main><p>1.234,5</p><p>3,2 %</p><p>5 %</p><p>1.234.567</p><p>0,52</p><svg><text>1.234,5</text></svg></main>');
    en();
    expect(textos(d, 'main p, main text')).toEqual(['1,234.5', '3.2%', '5%', '1,234,567', '0.52', '1,234.5']);
    es();
    expect(textos(d, 'main p, main text')).toEqual(['1.234,5', '3,2 %', '5 %', '1.234.567', '0,52', '1.234,5']);
  });
  it('convierte los números dentro de frases traducidas y en atributos', () => {
    const { d, en } = abrir('<main><p>Entre 2018 y 2026, los salarios han ganado un 0,2 % de poder adquisitivo frente al IPC.</p><svg aria-label="Valor 1.234,5"></svg></main>');
    en();
    expect(d.querySelector('p')?.textContent).toBe('Between 2018 and 2026, wages have gained 0.2% of purchasing power against the CPI.');
    expect(d.querySelector('svg')?.getAttribute('aria-label')).toBe('Valor 1,234.5');
  });
  it('formatea también los datos marcados, sin traducirlos, y no toca fechas, códigos ni el selector', () => {
    const { d, en } = abrir('<main><dl><dd data-testid="data-content">Índice 1.234,5 · 2026-10-01 · t=76125 · IPC290751 · 27.11.2026</dd></dl></main>');
    en();
    expect(d.querySelector('dd')?.textContent).toBe('Índice 1,234.5 · 2026-10-01 · t=76125 · IPC290751 · 27.11.2026');
  });
  it('formatea lo que se añade después, en el idioma elegido', async () => {
    const { d, en } = abrir('<main></main>');
    d.querySelector('main')!.insertAdjacentHTML('beforeend', '<p>1234,5</p>');
    await tick();
    expect(d.querySelector('p')?.textContent).toBe('1.234,5');
    en();
    d.querySelector('main')!.insertAdjacentHTML('beforeend', '<p>1.234,5</p><p>3,2 %</p>');
    await tick();
    expect(textos(d, 'main p')).toEqual(['1,234.5', '1,234.5', '3.2%']);
  });
});

describe('lang.js: marcas de prueba de FACT-107', () => {
  const pagina = (titulo: string, cuerpo: string) => abrir(`<main>${cuerpo}</main>`, true, `<title>${titulo}</title>`);
  it('marca la portada, las conclusiones, los avisos y la etiqueta del último valor', () => {
    const { d } = abrir('<p data-testid="marca">x</p><main><p data-testid="conclusion">En 2026, 1.234,5</p><p class="notice">Dato 3,2</p><p class="notice">sin cifras</p><svg><text class="rel-end">105,6</text></svg></main>');
    expect(d.querySelectorAll('[data-testid="page-home"]')).toHaveLength(1);
    expect(textos(d, '[data-testid="conclusion-text"]')).toEqual(['En 2026, 1.234,5']);
    expect(textos(d, '[data-testid="data-notice"]')).toEqual(['Dato 3,2']);
    expect(textos(d, '[data-testid="chart-last-value"]')).toEqual(['105,6']);
    expect(d.querySelector('tspan[data-testid="chart-last-value"]')).not.toBeNull();
  });
  it('marca la página «Relaciones» y sus tablas, y los enlaces de la navegación', () => {
    const { d } = pagina('Relaciones · IPC', '<nav><a href="./">Portada</a></nav><table><tr><td>1</td></tr></table><table><tr><td>2</td></tr></table>');
    expect(d.querySelectorAll('[data-testid="page-relations"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="relations-table"] > table')).toHaveLength(2);
    expect(d.querySelector('[data-testid="nav-portada"]')).toBeNull();
  });
  it('marca la página del Explorador y sus tablas', () => {
    const { d } = pagina('Explorador · compara', '<table><tr><td>1</td></tr></table>');
    expect(d.querySelectorAll('[data-testid="page-explorer"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="explorer-table"] > table')).toHaveLength(1);
  });
  it('convierte la marca de la portada en el enlace «nav-portada», sin estilo de enlace', () => {
    const { d } = abrir('<header class="site-header"><p class="brand" data-testid="marca">ine-explorer</p><nav><a href="#grafico">Gráfico</a></nav></header><main></main>');
    const a = d.querySelector<HTMLAnchorElement>('[data-testid="nav-portada"]');
    expect(a?.tagName).toBe('A');
    expect(a?.getAttribute('href')).toBe('./');
    expect(a?.getAttribute('aria-current')).toBe('page');
    expect(a?.textContent).toBe('ine-explorer');
    expect(a?.style.color).toBe('inherit');
    expect(a?.style.textDecoration).toBe('none');
    expect(a?.parentElement?.getAttribute('data-testid')).toBe('marca');
    expect(d.querySelector('[data-testid="marca"]')?.textContent).toBe('ine-explorer');
  });
  it('no repite el enlace de la portada al cambiar de idioma ni con cambios del DOM', async () => {
    const { d, en, es } = abrir('<header><p data-testid="marca">ine-explorer</p></header><main></main>');
    en();
    es();
    d.querySelector('main')!.insertAdjacentHTML('beforeend', '<p>1</p>');
    await tick();
    expect(d.querySelectorAll('[data-testid="nav-portada"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="marca"] a')).toHaveLength(1);
  });
  it('no crea el enlace de la portada fuera de la portada', () => {
    const { d } = pagina('Relaciones · IPC', '<p data-testid="marca">x</p><table><tr><td>1</td></tr></table>');
    expect(d.querySelector('[data-testid="nav-portada"]')).toBeNull();
    expect(d.querySelector('[data-testid="marca"] a')).toBeNull();
  });
  it('no repite marcas al cambiar de idioma', () => {
    const { d, en, es } = pagina('Relaciones · IPC', '<table><tr><td>1</td></tr></table><p class="notice">Dato 3,2</p>');
    en();
    es();
    expect(d.querySelectorAll('[data-testid="relations-table"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="data-notice"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="page-relations"]')).toHaveLength(1);
  });
});
