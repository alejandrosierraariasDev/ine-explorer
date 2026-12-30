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

const pagina = (titulo: string, cuerpo: string): ReturnType<typeof abrir> => abrir(`<main>${cuerpo}</main>`, true, `<title>${titulo}</title>`);

describe('lang.js: marcas de prueba de FACT-107', () => {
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
    expect([...d.querySelectorAll('[data-testid="relations-table"]')].map((t) => t.tagName)).toEqual(['TABLE', 'TABLE']);
    expect(d.querySelector('[data-testid="nav-portada"]')).toBeNull();
  });
  it('marca la página del Explorador y sus tablas', () => {
    const { d } = pagina('Explorador · compara', '<table><tr><td>1</td></tr></table>');
    expect(d.querySelectorAll('[data-testid="page-explorer"]')).toHaveLength(1);
    expect([...d.querySelectorAll('[data-testid="explorer-table"]')].map((t) => t.tagName)).toEqual(['TABLE']);
  });
});

describe('lang.js: enlace de la portada (FACT-107)', () => {
  it('convierte la marca de la portada en el enlace «nav-portada», sin estilo de enlace', () => {
    const { d } = abrir('<header class="site-header"><p class="brand" data-testid="marca">ine-explorer</p><nav><a href="#grafico">Gráfico</a></nav></header><main></main>');
    const a = d.querySelector<HTMLAnchorElement>('[data-testid="nav-portada"]');
    expect(a?.tagName).toBe('A');
    expect(a?.getAttribute('href')).toBe('./');
    expect(a?.getAttribute('aria-current')).toBe('page');
    expect(a?.getAttribute('tabindex')).toBe('-1');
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
});

describe('lang.js: marcas de páginas y tablas (FACT-107)', () => {
  it('no repite marcas al cambiar de idioma', () => {
    const { d, en, es } = pagina('Relaciones · IPC', '<table><tr><td>1</td></tr></table><p class="notice">Dato 3,2</p>');
    en();
    es();
    expect(d.querySelectorAll('[data-testid="relations-table"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="data-notice"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="page-relations"]')).toHaveLength(1);
  });
  it('con el título ya en inglés sigue marcando la página y sus tablas', () => {
    const { d, en } = pagina('Explorador · compara dos indicadores', '<table><tr><td>1</td></tr></table>');
    en();
    expect(d.title).toBe('Explorer · compare two indicators');
    expect(d.querySelectorAll('table[data-testid="explorer-table"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="page-explorer"]')).toHaveLength(1);
    const r = pagina('Relationships · CPI', '<table><tr><td>1</td></tr></table>');
    expect(r.d.querySelectorAll('table[data-testid="relations-table"]')).toHaveLength(1);
    expect(pagina('Relacionesx', '<table></table>').d.querySelectorAll('[data-testid="relations-table"]')).toHaveLength(0);
    expect(pagina('Explorers', '<table></table>').d.querySelectorAll('[data-testid="explorer-table"]')).toHaveLength(0);
  });
  it('la marca va en la propia tabla y la que tenía pasa a una caja que la envuelve, también si la tabla se rehace', async () => {
    const { d } = pagina('Relaciones · IPC', '<div id="c"><table data-testid="tabla-ipc"><tr><td>1</td></tr></table></div>');
    const tabla = d.querySelector('table');
    expect(tabla?.getAttribute('data-testid')).toBe('relations-table');
    expect(tabla?.parentElement?.getAttribute('data-testid')).toBe('tabla-ipc');
    expect(tabla?.parentElement?.className).toBe('lang-tabla');
    tabla!.outerHTML = '<table data-testid="tabla-ipc"><tr><td>2</td></tr></table>';
    await tick();
    expect(d.querySelectorAll('[data-testid="tabla-ipc"]')).toHaveLength(1);
    expect(d.querySelectorAll('.lang-tabla')).toHaveLength(1);
    expect(d.querySelector('.lang-tabla > table')?.getAttribute('data-testid')).toBe('relations-table');
  });
});

describe('lang.js: cifras escritas a otra manera (FACT-107)', () => {
  const CASOS = ['Melilla (18.87 %)', '2018-08 3.2', '13079', '19923 €', '10 100 €', 'datos del 27.11.2026', 't=76125', 'IPC290751', 'ver.2', '2026', '-0.4', '15/11/2026', '105.651', 'año 2021 2022', 'a?b=12345', 'x&y=12345', '#12345', '_12345', 'v12345', '2018-12345', '12345a', '1.5x', '3.25.1', '1,2.5', '9 500 €'];
  it('con Español pasan al formato español sin tocar fechas, años ni códigos', () => {
    const { d } = abrir('<main>' + CASOS.map((c) => `<p>${c}</p>`).join('') + '</main>');
    expect(textos(d, 'main p')).toEqual(['Melilla (18,87 %)', '2018-08 3,2', '13.079', '19.923 €', '10.100 €', 'datos del 27.11.2026', 't=76125', 'IPC290751', 'ver.2', '2026', '-0,4', '15/11/2026', '105.651', 'año 2021 2022', 'a?b=12345', 'x&y=12345', '#12345', '_12345', 'v12345', '2018-12345', '12345a', '1.5x', '3.25.1', '1,2.5', '9.500 €']);
  });
  it('con English pasan al formato inglés', () => {
    const { d, en } = abrir('<main><p>Melilla (18.87 %)</p><p>2018-08 3.2</p><p>13079</p><p>10 100 €</p><p>12.5 %</p><p>1234.5</p></main>');
    en();
    expect(textos(d, 'main p')).toEqual(['Melilla (18.87%)', '2018-08 3.2', '13,079', '10,100 €', '12.5%', '1,234.5']);
  });
  it('con English solo convierte el comienzo reconocible de cada cifra y deja el resto como está', () => {
    const CIFRAS = ['1,2.5', '1.234.5 %', '12\u00a0%', '12.%', '1,2,3 %', '123.4567', '1.234.567,89 %', '7', '123456,7'];
    const { d, en } = abrir('<main>' + CIFRAS.map((c) => `<p>${c}</p>`).join('') + '</main>');
    en();
    expect(textos(d, 'main p')).toEqual(['1.2.5', '1,234.5 %', '12%', '12.%', '1.2,3 %', '123.4567', '1,234,567.89%', '7', '123,456.7']);
  });
});

describe('lang.js: el idioma viaja en los enlaces internos (FACT-107)', () => {
  const ENLACES = '<main><a href="relaciones.html">R</a><a href="./?x=1#a">P</a><a href="https://ine.es/x">E</a><a href="#g">G</a><a href="//cdn/x">C</a><a href="mailto:a@b">M</a><a href="explorador.html?lang=en&amp;v=2">X</a></main>';
  const hrefs = (d: Document): Array<string | null> => [...d.querySelectorAll('main a')].map((a) => a.getAttribute('href'));
  it('con English los internos llevan lang=en y con Español vuelven a como estaban', () => {
    const { d, en, es } = abrir(ENLACES);
    expect(hrefs(d)).toEqual(['relaciones.html', './?x=1#a', 'https://ine.es/x', '#g', '//cdn/x', 'mailto:a@b', 'explorador.html?v=2']);
    en();
    expect(hrefs(d)).toEqual(['relaciones.html?lang=en', './?x=1&lang=en#a', 'https://ine.es/x', '#g', '//cdn/x', 'mailto:a@b', 'explorador.html?v=2&lang=en']);
    expect(d.querySelector('header a')?.getAttribute('href')).toBe('./?lang=en');
    es();
    expect(hrefs(d)).toEqual(['relaciones.html', './?x=1#a', 'https://ine.es/x', '#g', '//cdn/x', 'mailto:a@b', 'explorador.html?v=2']);
    expect(d.querySelector('header a')?.getAttribute('href')).toBe('./');
  });
  it('también en los enlaces que se añaden después, y la navegación conserva sus marcas', async () => {
    const { d, en } = abrir('<header><nav><a href="relaciones.html">R</a><a href="explorador.html">X</a></nav></header><main></main>');
    en();
    d.querySelector('main')!.insertAdjacentHTML('beforeend', '<a href="relaciones.html#x">R</a>');
    await tick();
    expect(d.querySelector('main a')?.getAttribute('href')).toBe('relaciones.html?lang=en#x');
    expect(d.querySelector('[data-testid="nav-relaciones"]')?.getAttribute('href')).toBe('relaciones.html?lang=en');
    expect(d.querySelector('[data-testid="nav-explorador"]')?.getAttribute('href')).toBe('explorador.html?lang=en');
  });
});
