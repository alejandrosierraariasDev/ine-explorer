import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';
import { abrirLang as abrir, enIngles, LANG_SCRIPT } from '../tests/lang-dom.js';

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const pressed = (d: Document): Array<string | null> => [...d.querySelectorAll('.lang-selector button')].map((b) => b.getAttribute('aria-pressed'));

describe('lang.js: cambio de idioma', () => {
  it('empieza en español, cambia lang y aria-pressed en los dos sentidos', () => {
    const { d, en, es } = abrir('<main><h1>IPC frente a salarios</h1></main>');
    expect(d.documentElement.lang).toBe('es');
    en();
    expect(d.documentElement.lang).toBe('en');
    expect(pressed(d)).toEqual(['false', 'true']);
    es();
    expect(d.documentElement.lang).toBe('es');
    expect(pressed(d)).toEqual(['true', 'false']);
  });
  it('traduce frases enteras, atributos y el título del documento, y los devuelve al volver a español', () => {
    const { d, en, es } = abrir('<main><h1>IPC frente a salarios</h1><p>Entre 2018 y 2026, los salarios han ganado un 0,2 % de poder adquisitivo frente al IPC.</p><svg aria-label="Tabla de datos"><text>IPC sube más que</text><text>salarios en 2022</text><text>salarios: 2020–2022</text></svg><h2>Los salarios han perdido poder adquisitivo frente al IPC</h2><p>  Paro por trimestre </p><p>12 %</p><p>mayo 2026</p></main>');
    en();
    const t = [...d.querySelectorAll('main h1, main p, main text, main h2')].map((e) => e.textContent);
    expect(t).toEqual([
      'CPI versus wages',
      'Between 2018 and 2026, wages have gained 0.2% of purchasing power against the CPI.',
      'CPI outpaces',
      'wages in 2022',
      'wages: 2020–2022',
      'Wages have lost purchasing power against the CPI',
      '  Unemployment by quarter ',
      '12%',
      'May 2026',
    ]);
    expect(d.querySelector('svg')?.getAttribute('aria-label')).toBe('Data table');
    expect(d.title).toBe('CPI versus wages');
    es();
    expect(d.title).toBe('IPC frente a salarios');
    expect(d.querySelector('h1')?.textContent).toBe('IPC frente a salarios');
    expect(d.querySelector('svg')?.getAttribute('aria-label')).toBe('Tabla de datos');
    expect(d.querySelectorAll('main p')[1]?.textContent).toBe('  Paro por trimestre ');
  });
  it('traduce los datos del INE marcados (FACT-106), pero no el selector, ni scripts y estilos (tampoco el estilo de un SVG)', () => {
    const { d, en } = abrir('<main><p data-testid="data-content">Índice general <b>Salarios</b></p><script>var x="Datos"</script><style>.a{content:"Datos"}</style><svg><style>Datos</style></svg><textarea>Datos</textarea></main>');
    en();
    expect(d.querySelector('[data-testid="data-content"]')?.textContent).toBe('General index Wages');
    expect(d.querySelector('script')?.textContent).toBe('var x="Datos"');
    expect(d.querySelector('main > style')?.textContent).toBe('.a{content:"Datos"}');
    expect(d.querySelector('svg style')?.textContent).toBe('Datos');
    expect(d.querySelector('textarea')?.textContent).toBe('Datos');
    expect([...d.querySelectorAll('.lang-selector button')].map((b) => b.textContent)).toEqual(['Español', 'English']);
    expect(d.querySelector('.lang-selector')?.getAttribute('aria-label')).toBe('Idioma / Language');
  });
});

describe('lang.js: contenido que cambia', () => {
  it('traduce lo que se añade o cambia después, y lo devuelve a su original', async () => {
    const { d, en, es } = abrir('<main><p id="a">Cargando los datos del IPC…</p></main>');
    en();
    const main = d.querySelector('main') as HTMLElement;
    const a = d.getElementById('a') as HTMLElement;
    expect(a.textContent).toBe('Loading the CPI data…');
    main.insertAdjacentHTML('beforeend', '<section aria-label="Filtros"><p>Territorio</p></section>');
    (a.firstChild as Text).nodeValue = 'No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.';
    a.setAttribute('title', 'Año');
    a.setAttribute('data-x', 'Año');
    await tick();
    expect(main.querySelector('section')?.getAttribute('aria-label')).toBe('Filters');
    expect(main.querySelector('section p')?.textContent).toBe('Territory');
    expect(a.textContent).toBe('The CPI data could not be loaded. Please try again later.');
    expect(a.getAttribute('title')).toBe('Year');
    expect(a.getAttribute('data-x')).toBe('Año');
    es();
    expect(a.getAttribute('title')).toBe('Año');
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
    (d.querySelector('p')?.firstChild as Text).nodeValue = 'Fuentes';
    await tick();
    expect(d.querySelector('p')?.textContent).toBe('Sources');
    es();
    expect(d.querySelector('p')?.textContent).toBe('Fuentes');
  });
  it('no toca el texto que otro script cambió después de traducirlo', () => {
    const { d, en, es } = abrir('<main><p>Datos</p><p title="Datos">x</p></main>');
    en();
    (d.querySelector('p')?.firstChild as Text).nodeValue = 'Texto nuevo ya en inglés';
    d.querySelectorAll('p')[1]?.setAttribute('title', 'Nuevo');
    es();
    expect(d.querySelector('p')?.textContent).toBe('Texto nuevo ya en inglés');
    expect(d.querySelectorAll('p')[1]?.getAttribute('title')).toBe('Nuevo');
  });
});

describe('lang.js: textos sueltos', () => {
  it('conserva espacios y cifras, y traduce meses, territorios, sectores y trimestres', () => {
    expect(enIngles(['noviembre 2026', 'Castilla y León', 'Comunidad Valenciana', '1,5', 'Total', 'Construcción', 'Rioja, La', 'T3 2026', '2024T1', 'sin dato'])).toEqual([
      'November 2026', 'Castile and Leon', 'Valencian Community', '1.5', 'Total', 'Construction', 'Rioja', 'Q3 2026', '2024Q1', 'no data',
    ]);
  });
  it('deja tal cual lo que no conoce, sin mezclar idiomas (nunca palabra a palabra)', () => {
    expect(enIngles(['los datos se cargan', 'Datos de prueba', 'Cantabria', 'ine-explorer', 'brumario 2026', 'Madrid y Narnia', 'Narnia, 2024T1: 5 %'])).toEqual([
      'los datos se cargan', 'Datos de prueba', 'Cantabria', 'ine-explorer', 'brumario 2026', 'Madrid y Narnia', 'Narnia, 2024Q1: 5%',
    ]);
  });
  it('traduce los trozos de un texto partido por un enlace, cada uno con sus espacios', () => {
    const { d, en } = abrir('<main><p id="f">Fuente: <a href="#">INE – Encuesta de Población Activa (EPA)</a>. Ocupados por sector, España, un dato por trimestre.</p><label>Periodo <select><option>Toda la serie</option><option>2025</option></select></label></main>');
    en();
    expect(d.getElementById('f')?.textContent).toBe('Source: INE – Labour Force Survey (EPA). Employed people by sector, Spain, one data point per quarter.');
    expect(d.getElementById('f')?.firstChild?.nodeValue).toBe('Source: ');
    expect(d.querySelector('label')?.firstChild?.nodeValue).toBe('Period ');
    expect([...d.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Whole series', '2025']);
  });
});

describe('lang.js: frases de la portada armadas con datos (IPC)', () => {
  it('conclusión de la dispersión: negativa, positiva y sin relación clara, con cualquier año', () => {
    expect(
      enIngles([
        'En 2019, la relación entre la renta y el paro de las comunidades autónomas es negativa: a más renta, menos paro.',
        'En 2021, la relación entre la renta y el paro de las comunidades autónomas es positiva: a más renta, más paro.',
        'En 2023, no se ve una relación clara entre la renta y el paro de las comunidades autónomas.',
      ]),
    ).toEqual([
      'In 2019, the relationship between income and unemployment across the autonomous communities is negative: more income, less unemployment.',
      'In 2021, the relationship between income and unemployment across the autonomous communities is positive: more income, more unemployment.',
      'In 2023, there is no clear relationship between income and unemployment across the autonomous communities.',
    ]);
  });
  it('IPC: conclusión, máximo, etiquetas de puntos y de la tabla', () => {
    expect(
      enIngles([
        'En octubre 2026, la variación anual del IPC general de España fue de +3,1 %.',
        'Máximo: +10,8 % (julio 2022)',
        'agosto de 2026: 2,1 %',
        'octubre 2026: -0,4 %',
        '+4,0 % anual',
        'IPC frente a salarios, base 100 en 2018',
        'IPC y salarios por año, base 100 en 2019',
        'IPC 2024: 100,0',
        'Salarios 2025: 102,3',
        '2024: IPC 100,0; Salarios 101,2',
        'IPC sube más que salarios en 2022',
      ]),
    ).toEqual([
      'In October 2026, the annual change in the general CPI for Spain was +3.1%.',
      'Peak: +10.8% (July 2022)',
      'August 2026: 2.1%',
      'October 2026: -0.4%',
      '+4.0% annual',
      'CPI versus wages, base 100 in 2018',
      'CPI and wages by year, base 100 in 2019',
      'CPI 2024: 100.0',
      'Wages 2025: 102.3',
      '2024: CPI 100.0; Wages 101.2',
      'CPI outpaces wages in 2022',
    ]);
  });
});

describe('lang.js: frases de la portada armadas con datos (renta y paro)', () => {
  it('renta y paro: nota, título del gráfico, tabla y valores de un punto', () => {
    expect(
      enIngles([
        '19 territorios, año 2022',
        '19 territorios, año 2021. Se muestran los últimos datos guardados: datos del 18/12/2026.',
        'Renta neta media por persona y tasa de paro por comunidad autónoma, 2023',
        'Renta y paro por territorio, 2021',
        'Madrid, Comunidad de: 15.720 €, 10,5 %',
      ]),
    ).toEqual([
      '19 territories, year 2022',
      '19 territories, year 2021. Showing the latest saved data: data from 12/18/2026.',
      'Average net income per person and unemployment rate by autonomous community, 2023',
      'Income and unemployment by territory, 2021',
      'Community of Madrid: 15,720 €, 10.5%',
    ]);
  });
});

describe('lang.js: frases de la portada armadas con datos (tasa de paro)', () => {
  it('tasa de paro por trimestre: conclusión partida, lista de territorios, celda, leyenda y huecos', () => {
    expect(
      enIngles([
        'En T3 2026, el paro es más alto en',
        '(18,87 %) y más bajo en',
        'Ceuta, Melilla y Castilla y León',
        'Andalucía y Canarias',
        'Madrid, Comunidad de, 2026T3: 10,5 %',
        'Rioja, 2025T1: sin dato',
        'Leyenda: de 4.63 % a 32.66 %',
        'Tasa de paro por comunidad autónoma, del 2023T4 al 2026T3',
        'Dato no disponible en el INE: Madrid (T4 2026, T1 2025); Ceuta.',
      ]),
    ).toEqual([
      'In Q3 2026, unemployment is highest in',
      '(18.87%) and lowest in',
      'Ceuta, Melilla and Castile and Leon',
      'Andalusia and Canary Islands',
      'Community of Madrid, 2026Q3: 10.5%',
      'Rioja, 2025Q1: no data',
      'Legend: from 4.63% to 32.66%',
      'Unemployment rate by autonomous community, from 2023Q4 to 2026Q3',
      'Data not available from the INE: Madrid (Q4 2026, Q1 2025); Ceuta.',
    ]);
  });
});

describe('lang.js: frases de la portada armadas con datos (ocupados por sector)', () => {
  it('ocupados por sector: conclusión, gráfico, tabla, tramo y aviso de último dato', () => {
    expect(
      enIngles([
        'En el T2 2025, los servicios concentran el 76,2 % de los ocupados en España.',
        'Ocupados por sector en España por trimestre, en porcentaje del total, áreas apiladas',
        'Ocupados por sector y trimestre, Cataluña (miles de personas)',
        'Desde 2024T1',
        'Hasta 2026T3',
        'Mostrando el último dato disponible del 18/12/2026: no se pudo actualizar desde el INE',
      ]),
    ).toEqual([
      'In Q2 2025, services account for 76.2% of employed people in Spain.',
      'Employed people by sector in Spain by quarter, in percentage of the total, stacked areas',
      'Employed people by sector and quarter, Catalonia (thousands of people)',
      'From 2024Q1',
      'To 2026Q3',
      'Showing the latest available data from 12/18/2026: it could not be updated from the INE',
    ]);
  });
});

describe('lang.js: frases de la portada armadas con datos (pirámide)', () => {
  it('pirámide: títulos, conclusión (cambia o no), barras y recuadro de detalle', () => {
    expect(
      enIngles([
        'Población por sexo y edad, Aragón, 1991 y 2011',
        'Población por grupo de edad y sexo, España, 1971 y 2026',
        'Personas por grupo de edad de 5 años: 2011 en barras y 1991 como contorno.',
        'Pirámide de población de Galicia: 2026 en barras y 1971 como contorno',
        'En España, en 2026 el grupo más poblado es 45-49, frente a 5-9 en 1971.',
        'En Aragón, en 1991 y en 2011 el grupo más poblado es el mismo, 30-34: no cambia.',
        'Grupo de edad 85+',
        'Grupo 0-4',
        'Mujeres, 85+: 1.070.251 personas',
        'Hombres 2026:',
        'Mujeres 1971',
      ]),
    ).toEqual([
      'Population by sex and age, Aragon, 1991 and 2011',
      'Population by age group and sex, Spain, 1971 and 2026',
      'People by 5-year age group: 2011 as bars and 1991 as an outline.',
      'Population pyramid of Galicia: 2026 as bars and 1971 as an outline',
      'In Spain, the most populated group in 2026 is 45-49, compared with 5-9 in 1971.',
      'In Aragon, the most populated group is the same in 1991 and 2011, 30-34: no change.',
      'Age group 85+',
      'Age group 0-4',
      'Women, 85+: 1,070,251 people',
      'Men 2026:',
      'Women 1971',
    ]);
  });
});

describe('lang.js: portada (sin selector en el documento)', () => {
  it('añade el selector a la cabecera, marca contenido y datos y cambia a inglés', () => {
    const { d, en } = abrir('<main><section class="source"><dl><div class="pair"><dt>Operación</dt><dd>Índice de Precios de Consumo (IPC)</dd></div></dl></section><p class="notice notice-stale">Aviso: los datos están desactualizados (datos antiguos). El último dato publicado es de octubre 2026.</p></main>', false);
    expect(d.querySelectorAll('[data-testid="site-header"] [data-testid="lang-selector"] button')).toHaveLength(2);
    expect(d.querySelector('main')?.getAttribute('data-testid')).toBe('page-content');
    expect(d.querySelectorAll('[data-testid="data-content"]')).toHaveLength(1);
    en();
    expect(d.querySelector('dt')?.textContent).toBe('Operation');
    expect(d.querySelector('dd')?.textContent).toBe('Consumer Price Index (CPI)');
    expect(d.querySelector('.notice')?.textContent).toBe('Notice: the data is out of date (old data). The latest published data point is from October 2026.');
  });
  it('respeta el selector y el contenido ya marcados', () => {
    const { d } = abrir('<main data-testid="x"><div data-testid="page-content"></div></main>');
    expect(d.querySelectorAll('[data-testid="lang-selector"]')).toHaveLength(1);
    expect(d.querySelector('main')?.getAttribute('data-testid')).toBe('x');
  });
  it('si main ya lleva otra marca (Relaciones), envuelve todo su contenido en una caja page-content', () => {
    const { d } = abrir('<main data-testid="section-relaciones"><section><h1>Relaciones</h1></section><p>Datos</p></main>', false);
    const main = d.querySelector('main') as HTMLElement;
    expect(main.getAttribute('data-testid')).toBe('section-relaciones');
    expect([...main.children].map((c) => [c.tagName, c.getAttribute('data-testid')])).toEqual([['DIV', 'page-content']]);
    expect(main.firstElementChild?.innerHTML).toBe('<section><h1>Relaciones</h1></section><p>Datos</p>');
    expect(d.querySelector('[data-testid="page-content"] [data-testid="lang-selector"]')).toBeNull();
  });
  it('pone su hoja de estilo aparte de las de la página: adoptada o, si el navegador no deja, en un <style> propio', () => {
    const { d } = abrir('<main></main>', false);
    const adoptadas = [...((d as Document & { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets ?? [])].flatMap((h) => [...h.cssRules].map((r) => r.cssText));
    const propias = [...d.querySelectorAll('style')].map((s) => String(s.textContent));
    const css = [...adoptadas, ...propias].join('');
    expect(css).toContain('.lang-selector button');
    expect(css).toContain('aria-pressed="true"');
  });
});

describe('lang.js: carga repetida y documentos sin cabecera', () => {
  it('cargado dos veces deja un solo selector, una sola hoja y un clic cambia el idioma una vez', () => {
    const dom = new JSDOM('<!doctype html><html lang="es"><head></head><body><header class="site-header"><a href="./">Portada</a></header><main><p>Portada</p></main></body></html>', { runScripts: 'outside-only' });
    const w = dom.window as unknown as { eval(s: string): void };
    w.eval(LANG_SCRIPT);
    w.eval(LANG_SCRIPT);
    const d = dom.window.document;
    expect(d.querySelectorAll('.lang-selector')).toHaveLength(1);
    const hojas = [...((d as Document & { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets ?? [])].length + d.querySelectorAll('style').length;
    expect(hojas).toBe(1);
    const p = d.querySelector('main p') as HTMLElement;
    let cambios = 0;
    new dom.window.MutationObserver((ms) => { cambios += ms.filter((m) => m.attributeName === 'lang').length; }).observe(d.documentElement, { attributes: true });
    (d.querySelector('[data-lang="en"]') as HTMLElement).click();
    expect(d.documentElement.lang).toBe('en');
    expect(p.textContent).toBe('Home');
    expect(d.querySelector('[data-lang="en"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(d.querySelector('[data-lang="es"]')?.getAttribute('aria-pressed')).toBe('false');
    (d.querySelector('[data-lang="es"]') as HTMLElement).click();
    expect(p.textContent).toBe('Portada');
    return Promise.resolve().then(() => expect(cambios).toBe(2));
  });
  it('sin cabecera ni main no falla', () => {
    const dom = new JSDOM('<!doctype html><html lang="es"><body><p>Datos</p></body></html>', { runScripts: 'outside-only' });
    (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    expect(dom.window.document.querySelector('.lang-selector')).toBeNull();
  });
});

describe('lang.js: fechas según el idioma (FACT-108)', () => {
  it('periodos y fechas completas, también en datos y avisos, en los dos sentidos', () => {
    const { d, en, es } = abrir('<main><p>marzo 2024</p><p>Dato nuevo: marzo de 2024</p><p><time data-testid="fecha-actualizacion">19/12/2026</time></p><section class="source"><dl><dd>octubre 2026</dd></dl></section><p class="notice notice-stale" data-testid="aviso-datos">Aviso, 19/12/2026</p><p>1/2/2025 y 2024/12/5/7</p></main>', false);
    const ver = (): string[] => [...d.querySelectorAll('main p, main dd')].map((e) => e.textContent ?? '');
    expect(ver()).toEqual(['marzo de 2024', 'Dato nuevo: marzo de 2024', '19/12/2026', 'octubre de 2026', 'Aviso, 19/12/2026', '1/2/2025 y 2024/12/5/7']);
    en();
    expect(ver()).toEqual(['March 2024', 'New data: March 2024', '12/19/2026', 'October 2026', 'Aviso, 12/19/2026', '2/1/2025 y 2024/12/5/7']);
    es();
    expect(ver()).toEqual(['marzo de 2024', 'Dato nuevo: marzo de 2024', '19/12/2026', 'octubre de 2026', 'Aviso, 19/12/2026', '1/2/2025 y 2024/12/5/7']);
  });
});

describe('lang.js: el idioma pasa a la página siguiente al pulsar un enlace (FACT-108)', () => {
  const ENLACES = '<main><a id="rel" href="relaciones.html">Relaciones</a><a id="exp" href="explorador.html?indicadores=a,b#tabla">Explorador</a>' +
    '<a id="ine" href="https://www.ine.es/jaxiT3/Tabla.htm?t=76125">INE</a><a id="ancla" href="#fuentes">Fuentes</a><a id="misma" href="index.html?x=1">Portada</a>' +
    '<a id="otra" href="relaciones.html?lang=es">Rel</a><a id="sin">Sin enlace</a><span id="texto">Texto</span></main>';
  interface Caso { d: Document; href: (id: string) => string | null }
  function pagina(ingles: boolean): Caso {
    const dom = new JSDOM(`<!doctype html><html lang="es"><head></head><body><header class="site-header"><a href="./">Portada</a></header>${ENLACES}</body></html>`, { runScripts: 'outside-only', url: 'https://ejemplo.test/base/index.html?vista=1' });
    (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    const d = dom.window.document;
    d.addEventListener('click', (e) => { e.preventDefault(); });
    if (ingles) (d.querySelector('[data-lang="en"]') as HTMLElement).click();
    for (const id of ['rel', 'exp', 'ine', 'ancla', 'misma', 'otra', 'sin']) (d.getElementById(id) as HTMLElement).click();
    (d.querySelector('header a') as HTMLElement).click();
    (d.getElementById('texto') as HTMLElement).click();
    return { d, href: (id) => d.getElementById(id)?.getAttribute('href') ?? null };
  }
  let en: Caso;
  let es: Caso;
  beforeAll(() => { en = pagina(true); es = pagina(false); }, 20000);

  it('con English, los enlaces a Relaciones y Explorador llevan lang=en y conservan la ruta base y sus parámetros', () => {
    expect(en.href('rel')).toBe('/base/relaciones.html?lang=en');
    expect(en.href('exp')).toBe('/base/explorador.html?indicadores=a%2Cb&lang=en#tabla');
    expect(en.href('otra')).toBe('/base/relaciones.html?lang=en');
    expect(en.d.querySelector('header a')?.getAttribute('href')).toBe('/base/?lang=en');
  });
  it('con English, los enlaces a otro sitio o a la misma página no cambian', () => {
    expect(en.href('ine')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=76125');
    expect(en.href('ancla')).toBe('#fuentes');
    expect(en.href('misma')).toBe('index.html?x=1');
    expect(en.href('sin')).toBeNull();
  });
  it('con Español, ningún enlace cambia', () => {
    expect(es.href('rel')).toBe('relaciones.html');
    expect(es.href('exp')).toBe('explorador.html?indicadores=a,b#tabla');
    expect(es.href('otra')).toBe('relaciones.html?lang=es');
    expect(es.d.querySelector('header a')?.getAttribute('href')).toBe('./');
  });
  it('al volver a Español después de English, los enlaces que aún no se han pulsado no cambian', () => {
    const p = pagina(true);
    p.d.querySelector<HTMLElement>('[data-lang="es"]')?.click();
    const a = p.d.createElement('a');
    a.setAttribute('href', 'relaciones.html');
    p.d.querySelector('main')?.appendChild(a);
    a.click();
    expect(a.getAttribute('href')).toBe('relaciones.html');
  });
});
