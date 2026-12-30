import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { LANG_SELECTOR } from './i18n.js';

const SCRIPT = readFileSync(new URL('../public/lang.js', import.meta.url), 'utf8');

function abrir(body: string, conSelector = true): { w: Window & typeof globalThis; d: Document; en: () => void; es: () => void } {
  const dom = new JSDOM(`<!doctype html><html lang="es"><head><title>IPC frente a salarios</title></head><body><header class="site-header"><a href="./">Portada</a>${conSelector ? LANG_SELECTOR : ''}</header>${body}</body></html>`, { runScripts: 'outside-only' });
  const w = dom.window as unknown as Window & typeof globalThis & { eval(s: string): void };
  w.eval(SCRIPT);
  const d = w.document;
  const clic = (l: string) => () => (d.querySelector(`[data-lang="${l}"]`) as HTMLElement).click();
  return { w, d, en: clic('en'), es: clic('es') };
}
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('lang.js: cambio de idioma', () => {
  it('empieza en español, cambia lang y aria-pressed en los dos sentidos', () => {
    const { d, en, es } = abrir('<main><h1>IPC frente a salarios</h1></main>');
    expect(d.documentElement.lang).toBe('es');
    en();
    expect(d.documentElement.lang).toBe('en');
    expect([...d.querySelectorAll('.lang-selector button')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    es();
    expect(d.documentElement.lang).toBe('es');
    expect([...d.querySelectorAll('.lang-selector button')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
  });
  it('traduce títulos, textos, atributos y el título del documento, y los devuelve al volver a español', () => {
    const { d, en, es } = abrir('<main><h1>IPC frente a salarios</h1><p>Entre 2018 y 2026, los salarios han ganado un 0,2 % de poder adquisitivo frente al IPC.</p><svg aria-label="Tabla de datos"><text>IPC sube más que</text><text>salarios en 2022</text><text>salarios: 2020–2022</text></svg><h2>Los salarios han perdido poder adquisitivo frente al IPC</h2><p>  Paro por trimestre </p><p>12 %</p><p>Mayo</p></main>');
    en();
    const t = [...d.querySelectorAll('main h1, main p, main text, main h2')].map((e) => e.textContent);
    expect(t).toEqual([
      'CPI versus wages',
      'Between 2018 and 2026, wages have gained 0,2 % of purchasing power against the CPI.',
      'CPI rises faster than',
      'wages in 2022',
      'wages: 2020–2022',
      'Wages have lost purchasing power against the CPI',
      '  Unemployment by quarter ',
      '12 %',
      'May',
    ]);
    expect(d.querySelector('svg')?.getAttribute('aria-label')).toBe('Data table');
    expect(d.title).toBe('CPI versus wages');
    es();
    expect(d.title).toBe('IPC frente a salarios');
    expect(d.querySelector('h1')?.textContent).toBe('IPC frente a salarios');
    expect(d.querySelector('svg')?.getAttribute('aria-label')).toBe('Tabla de datos');
    expect(d.querySelectorAll('main p')[1]?.textContent).toBe('  Paro por trimestre ');
  });
  it('no traduce los datos marcados ni el selector, ni scripts y estilos', () => {
    const { d, en } = abrir('<main><p data-testid="data-content">Índice general <b>Salarios</b></p><script>var x="Datos"</script><style>.a{content:"Datos"}</style><textarea>Datos</textarea></main>');
    en();
    expect(d.querySelector('[data-testid="data-content"]')?.textContent).toBe('Índice general Salarios');
    expect(d.querySelector('script')?.textContent).toBe('var x="Datos"');
    expect(d.querySelector('main style')?.textContent).toBe('.a{content:"Datos"}');
    expect(d.querySelector('textarea')?.textContent).toBe('Datos');
    expect([...d.querySelectorAll('.lang-selector button')].map((b) => b.textContent)).toEqual(['Español', 'English']);
    expect(d.querySelector('.lang-selector')?.getAttribute('aria-label')).toBe('Idioma / Language');
  });
});

describe('lang.js: contenido que cambia', () => {
  it('traduce lo que se añade o cambia después, y lo devuelve a su original', async () => {
    const { d, en, es } = abrir('<main><p id="a">Cargando los datos…</p></main>');
    en();
    const main = d.querySelector('main') as HTMLElement;
    main.insertAdjacentHTML('beforeend', '<section aria-label="Filtros"><p>Territorio</p></section>');
    (d.getElementById('a') as HTMLElement).firstChild!.nodeValue = 'No se han podido cargar los datos.';
    (d.getElementById('a') as HTMLElement).setAttribute('title', 'Año');
    d.getElementById('a')!.setAttribute('data-x', 'Año');
    await tick();
    expect(main.querySelector('section')?.getAttribute('aria-label')).toBe('Filters');
    expect(main.querySelector('section p')?.textContent).toBe('Territory');
    expect(d.getElementById('a')?.textContent).toBe('Could not load the data.');
    expect(d.getElementById('a')?.getAttribute('title')).toBe('Year');
    expect(d.getElementById('a')?.getAttribute('data-x')).toBe('Año');
    es();
    expect(d.getElementById('a')?.getAttribute('title')).toBe('Año');
    expect(main.querySelector('section p')?.textContent).toBe('Territorio');
  });
  it('un segundo cambio a inglés no duplica el trabajo ni rompe los originales', () => {
    const { d, en, es } = abrir('<main><p>Fuentes</p></main>');
    en();
    en();
    expect(d.querySelector('p')?.textContent).toBe('Sources');
    es();
    expect(d.querySelector('p')?.textContent).toBe('Fuentes');
  });
  it('cambiar el texto mientras está en inglés y volver a español deja el último texto original del script', async () => {
    const { d, en, es } = abrir('<main><p>Datos</p></main>');
    en();
    d.querySelector('p')!.firstChild!.nodeValue = 'Fuentes';
    await tick();
    expect(d.querySelector('p')?.textContent).toBe('Sources');
    es();
    expect(d.querySelector('p')?.textContent).toBe('Fuentes');
  });
  it('no toca el texto que otro script cambió después de traducirlo', () => {
    const { d, en, es } = abrir('<main><p>Datos</p><p title="Datos">x</p></main>');
    en();
    d.querySelector('p')!.firstChild!.nodeValue = 'Texto nuevo ya en inglés';
    d.querySelectorAll('p')[1]!.setAttribute('title', 'Nuevo');
    es();
    expect(d.querySelector('p')?.textContent).toBe('Texto nuevo ya en inglés');
    expect(d.querySelectorAll('p')[1]?.getAttribute('title')).toBe('Nuevo');
  });
});

describe('lang.js: vocabulario', () => {
  it('conserva mayúsculas, cifras y espacios, y traduce meses y territorios', () => {
    const { d, en } = abrir('<main><p>noviembre 2026</p><p>Castilla y León</p><p>Comunidad Valenciana</p><p>1,5</p><p>Total</p><p>y</p></main>');
    en();
    expect([...d.querySelectorAll('main p')].map((p) => p.textContent)).toEqual(['November 2026', 'Castile and León', 'Valencian Community', '1,5', 'Total', 'and']);
  });
  it('quita la palabra sin equivalente y no deja huecos dobles', () => {
    const { d, en } = abrir('<main><p>los datos se cargan</p></main>');
    en();
    expect(d.querySelector('p')?.textContent).toBe('the data cargan');
  });
});

describe('lang.js: portada (sin selector en el documento)', () => {
  it('añade el selector a la cabecera, marca contenido y datos y cambia a inglés', () => {
    const { d, en } = abrir('<main><section class="source"><dl><div class="pair"><dt>Operación</dt><dd>Índice de Precios de Consumo (IPC)</dd></div></dl></section><p class="notice notice-stale">Aviso: los datos están desactualizados</p></main>', false);
    expect(d.querySelectorAll('[data-testid="site-header"] [data-testid="lang-selector"] button')).toHaveLength(2);
    expect(d.querySelector('main')?.getAttribute('data-testid')).toBe('page-content');
    expect(d.querySelectorAll('[data-testid="data-content"]')).toHaveLength(2);
    en();
    expect(d.querySelector('dt')?.textContent).toBe('Operation');
    expect(d.querySelector('dd')?.textContent).toBe('Índice de Precios de Consumo (IPC)');
    expect(d.querySelector('.notice')?.textContent).toBe('Aviso: los datos están desactualizados');
  });
  it('respeta el selector y el contenido ya marcados', () => {
    const { d } = abrir('<main data-testid="x"><div data-testid="page-content"></div></main>');
    expect(d.querySelectorAll('[data-testid="lang-selector"]')).toHaveLength(1);
    expect(d.querySelector('main')?.getAttribute('data-testid')).toBe('x');
  });
  it('sin cabecera ni main no falla', () => {
    const dom = new JSDOM('<!doctype html><html lang="es"><body><p>Datos</p></body></html>', { runScripts: 'outside-only' });
    (dom.window as unknown as { eval(s: string): void }).eval(SCRIPT);
    expect(dom.window.document.querySelector('.lang-selector')).toBeNull();
  });
});
