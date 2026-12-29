import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCATTER_STYLE, scatterFigure } from './chart.js';
import { DISPERSION_DETALLE_STYLE, DISPERSION_SCRIPT_PATH, dispersionDetalle } from './dispersion-view.js';
import { AREAS_BOOT, AREAS_LOADER, AREAS_MARCO, AREAS_PATH, AREAS_SCRIPT, AREAS_STYLE, AREAS_TAG, conAreas, DISPERSION_BLOQUE, DISPERSION_STYLE, RELACIONES_MARCO, SECCION_RELACIONES } from './ocupados-page.js';
import { AREAS_FUNCTIONS, avisoHtml, cuerpoHtml, graficoAreas } from './ocupados-view.js';
import { OCUPADOS_PATH, TERRITORIOS } from './ocupados.js';
import { EXPLORE_TAG } from './render.js';
import { fuenteDe } from './relaciones-view.js';

describe('hoja y marco', () => {
  it('la hoja solo usa tokens: los colores literales están en su :root', () => {
    const i = AREAS_STYLE.indexOf(':root{');
    const j = AREAS_STYLE.indexOf('}', i);
    const root = AREAS_STYLE.slice(i, j + 1);
    const fuera = AREAS_STYLE.slice(0, i) + AREAS_STYLE.slice(j + 1);
    expect(i).toBeGreaterThan(-1);
    expect(fuera).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(fuera).not.toMatch(/\dpx/);
    expect(root).toContain('--oc-servicios:#85CED1');
  });
  it('el texto del SVG va a 12,8 px y no hay tamaños de letra propios', () => {
    expect(AREAS_STYLE).toContain('--oc-font-size-chart:.8rem');
    // FACT-62: la dispersión de renta y paro lleva la hoja del componente (su tamaño de eje queda anulado por «inherit»).
    expect([...AREAS_STYLE.matchAll(/font-size:[^;}]+/g)].map((m) => m[0])).toEqual([
      'font-size:var(--font-size-base)',
      'font-size:var(--oc-font-size-chart)',
      'font-size:inherit',
      'font-size:inherit',
      'font-size:var(--font-size-base)',
      'font-size:var(--oc-font-size-chart)',
      'font-size:var(--font-size-axis)',
      'font-size:inherit',
      'font-size:inherit',
    ]);
    expect(AREAS_STYLE.indexOf('.oc-section .rel-axis,.oc-section .rel-axis-title{font-size:inherit}')).toBeGreaterThan(AREAS_STYLE.indexOf(SCATTER_STYLE));
  });
  it('el marco lleva el título «Relaciones», la marca de la sección y el sitio del cuerpo', () => {
    expect(RELACIONES_MARCO).toContain('data-testid="seccion-relaciones"');
    expect(RELACIONES_MARCO).toContain('<h2 id="relaciones-titulo">Relaciones</h2>');
    expect(RELACIONES_MARCO).not.toMatch(/<button|<select|<input/);
    expect(AREAS_MARCO).toContain('<!--cuerpo-->');
    expect(AREAS_MARCO).toContain('miles de personas');
  });
});

describe('dispersión de renta y paro en la sección (FACT-62)', () => {
  it('el bloque es la caja del componente de dispersión del sistema de gráficos y su nota, antes de los ocupados', () => {
    expect(DISPERSION_BLOQUE).toBe(
      '<div class="oc-bloque" data-testid="relaciones-dispersion"><h3>Renta neta media por persona y tasa de paro, por comunidad autónoma</h3>' +
        '<p class="oc-sub">Un punto por territorio (las 17 comunidades autónomas, Ceuta y Melilla), con el último año que tienen las dos series.</p>' +
        dispersionDetalle(scatterFigure('rel-dispersion', '<p class="rel-disp-note" id="rel-dispersion-aviso" role="status">Cargando los datos de renta y paro…</p>')) +
        '</div>',
    );
    expect(RELACIONES_MARCO).toBe(
      '<section class="oc-section" id="relaciones" aria-labelledby="relaciones-titulo" data-testid="seccion-relaciones"><div class="oc-card">' +
        '<h2 id="relaciones-titulo">Relaciones</h2>' +
        DISPERSION_BLOQUE +
        '<div class="oc-hueco" id="relaciones-calor"><!--relaciones-calor--></div>' +
        '<div class="oc-hueco" id="relaciones-ocupados"><!--relaciones-ocupados--></div>' +
        '</div></section>',
    );
    expect(AREAS_MARCO).toBe(
      '<div class="oc-hueco" data-testid="vista-areas-sector"><div class="oc-bloque" data-testid="relaciones-ocupados"><div class="oc-bloque" data-testid="grafico-trimestres"><h3>Ocupados por sector</h3>' +
        '<p class="oc-sub">Ocupados por sector (agricultura, industria, construcción y servicios), España, por trimestre, en miles de personas o como % del total.</p>' +
        '<!--cuerpo--></div></div></div>',
    );
    for (const hook of ['relaciones-grafico', 'relaciones-conclusion', 'relaciones-fuente', 'relaciones-tabla']) expect(RELACIONES_MARCO.split(`data-testid="${hook}"`)).toHaveLength(2);
  });
  it('la hoja de la dispersión es la del componente, con el texto del SVG al tamaño pequeño de la portada', () => {
    expect(DISPERSION_STYLE).toContain(SCATTER_STYLE);
    expect(AREAS_STYLE).toContain(DISPERSION_STYLE);
    expect(AREAS_STYLE.endsWith(`${DISPERSION_STYLE}</style>`)).toBe(true);
    expect(DISPERSION_STYLE.endsWith(`max-width:var(--oc-measure)}${DISPERSION_DETALLE_STYLE}`)).toBe(true);
    for (const regla of ['.oc-bloque{display:grid;', '.oc-bloque>*{margin:var(--space-0);', '.oc-section h3{font-size:var(--font-size-base);font-weight:700;', '.oc-section .rel-chart{min-width:0;max-width:100%}', '.oc-section .rel-figure{display:grid;gap:var(--space-4);min-width:0;padding:var(--space-0);border:var(--space-0);background:none}', '.oc-section .rel-svg{display:block;width:100%;max-width:100%;height:auto;overflow:visible;font-size:var(--oc-font-size-chart)}', '.oc-section .rel-grid{stroke:var(--color-grid);', '.oc-section .rel-zero{stroke:var(--color-axis);', '.oc-section .rel-axis{fill:var(--color-text-muted);font-variant-numeric:tabular-nums}', '.oc-section .rel-axis-y{text-anchor:end;dominant-baseline:central}', '.oc-section .rel-axis-x{text-anchor:middle}', '.oc-section .rel-disp-note{color:var(--color-text-muted);font-size:inherit;max-width:var(--oc-measure)}'])
      expect(DISPERSION_STYLE).toContain(regla);
  });
  it('la sección común carga al crearla el script de la dispersión con su ruta relativa', () => {
    expect(DISPERSION_SCRIPT_PATH).toBe('/relaciones-dispersion.js');
    expect(SECCION_RELACIONES).toStrictEqual({ marco: RELACIONES_MARCO, script: 'relaciones-dispersion.js' });
    expect(AREAS_BOOT.endsWith(`,"seccion":${JSON.stringify(SECCION_RELACIONES)},"territorios":${JSON.stringify(TERRITORIOS)}},"data/ocupados-sector/espana.json",cargarOcupados,window);`)).toBe(true);
  });
});

describe('script', () => {
  it('lleva todas las funciones y arranca con la consulta, relativa a la portada', () => {
    for (const f of AREAS_FUNCTIONS) expect(AREAS_SCRIPT).toContain(fuenteDe(f));
    expect(AREAS_SCRIPT.startsWith('(function(){\n')).toBe(true);
    expect(AREAS_SCRIPT.endsWith(`${AREAS_BOOT}})();\n`)).toBe(true);
    expect(AREAS_BOOT).toContain(`"${OCUPADOS_PATH.slice(1)}"`);
    expect(AREAS_BOOT).toContain(',cargarOcupados,window);');
    expect(AREAS_BOOT).not.toContain('.then(');
    expect(AREAS_LOADER).toBe('cargarOcupados');
    expect(AREAS_PATH).toBe('/relaciones-areas.js');
  });
});

describe('carga desde la portada', () => {
  it('public/explore.js carga el script de la sección con su ruta relativa', () => {
    expect(readFileSync(new URL('../public/explore.js', import.meta.url), 'utf8')).toContain(`s.src = '${AREAS_PATH.slice(1)}'`);
  });
  it('sin el script de exploración se añade su etiqueta antes de </body>', () => {
    expect(AREAS_TAG).toBe('<script src="relaciones-areas.js" defer></script>');
    expect(conAreas('<body><main>x</main>$&</body>\n</html>')).toBe(`<body><main>x</main>$&${AREAS_TAG}</body>\n</html>`);
  });
  it('con el script de exploración la portada no cambia', () => {
    const html = `<body>${EXPLORE_TAG}</body>`;
    expect(conAreas(html)).toBe(html);
  });
});

describe('reglas de la hoja y arranque', () => {
  it('cada clase que usa la sección tiene su regla en la hoja', () => {
    const svg = graficoAreas([{ periodo: '2026-T1', agricultura: 1, industria: 2, construccion: 3, servicios: 4 }], 700, ['A', 'B', 'C', 'D']);
    const html = RELACIONES_MARCO + AREAS_MARCO + cuerpoHtml([{ periodo: '2026-T1', agricultura: 1, industria: 2, construccion: 3, servicios: 4 }], {}, ['A', 'B', 'C', 'D'], null) + svg + avisoHtml('x', 'y');
    const clases = new Set([...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => String(m[1]).split(' ')).filter((c) => c.startsWith('oc-')));
    expect(clases.size).toBeGreaterThan(20);
    for (const c of clases) expect(AREAS_STYLE).toMatch(new RegExp(`\\.${c}[{,: >]`));
    for (const regla of ['<style>:root{', '.oc-section h2{', '.oc-card>*{', '.oc-tabla table{', '.oc-tabla tbody th{', '.oc-leyenda li{', '}</style>']) expect(AREAS_STYLE).toContain(regla);
  });
  it('la sección y los hijos de la tarjeta pueden encogerse sin márgenes', () => {
    expect(AREAS_STYLE).toContain('.oc-section h2{font-size:var(--font-size-base);font-weight:700;color:var(--color-text);margin:var(--space-0)}.oc-section{min-width:0}.oc-card>*{margin:var(--space-0);min-width:0}.oc-conclusion{');
  });
  it('el arranque lleva la hoja, el marco y los nombres de los 4 sectores', () => {
    expect(AREAS_BOOT.startsWith(`montarAreas(document,{"estilo":${JSON.stringify(AREAS_STYLE)},"marco":${JSON.stringify(AREAS_MARCO)},"nombres":["Agricultura","Industria","Construcción","Servicios"],"seccion":${JSON.stringify(SECCION_RELACIONES)},"territorios":${JSON.stringify(TERRITORIOS)}},`)).toBe(true);
  });
});

describe('tabla legible en móvil', () => {
  it('las celdas no se parten: ni cabeceras ni cifras; la caja se desplaza con la columna del trimestre fija', () => {
    expect(AREAS_STYLE).toContain('.oc-tabla th,.oc-tabla td{padding-inline:var(--space-2);white-space:nowrap;overflow-wrap:normal}');
    expect(AREAS_STYLE).toContain('.oc-tabla tbody th{text-align:left;font-weight:400;position:sticky;left:var(--space-0);background:var(--color-surface)}');
    expect(AREAS_STYLE).toContain('.oc-tabla thead th:first-child{position:sticky;left:var(--space-0)}');
    expect(AREAS_STYLE).toContain('overflow-x:auto;width:100%;max-width:var(--oc-table-max)}');
  });
});
