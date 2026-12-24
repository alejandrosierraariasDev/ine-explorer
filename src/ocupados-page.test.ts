import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AREAS_BOOT, AREAS_LOADER, AREAS_MARCO, AREAS_PATH, AREAS_SCRIPT, AREAS_STYLE, AREAS_TAG, conAreas } from './ocupados-page.js';
import { AREAS_FUNCTIONS, avisoHtml, cuerpoHtml, graficoAreas } from './ocupados-view.js';
import { OCUPADOS_PATH } from './ocupados.js';
import { EXPLORE_TAG } from './render.js';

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
    expect([...AREAS_STYLE.matchAll(/font-size:[^;}]+/g)].map((m) => m[0])).toEqual(['font-size:var(--font-size-base)', 'font-size:var(--oc-font-size-chart)', 'font-size:inherit', 'font-size:inherit']);
  });
  it('el marco lleva el título «Relaciones», la marca de la sección y el sitio del cuerpo, sin controles', () => {
    expect(AREAS_MARCO).toContain('data-testid="seccion-relaciones"');
    expect(AREAS_MARCO).toContain('<h2 id="relaciones-titulo">Relaciones</h2>');
    expect(AREAS_MARCO).toContain('<!--cuerpo-->');
    expect(AREAS_MARCO).toContain('miles de personas');
    expect(AREAS_MARCO).not.toMatch(/<button|<select|<input/);
  });
});

describe('script', () => {
  it('lleva todas las funciones y arranca con la consulta, relativa a la portada', () => {
    for (const f of AREAS_FUNCTIONS) expect(AREAS_SCRIPT).toContain(String(f));
    expect(AREAS_SCRIPT.startsWith('(function(){\n')).toBe(true);
    expect(AREAS_SCRIPT.endsWith(`${AREAS_BOOT}})();\n`)).toBe(true);
    expect(AREAS_BOOT).toContain(`"${OCUPADOS_PATH.slice(1)}"`);
    expect(AREAS_BOOT).toContain(',cargarOcupados,window);');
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
    const html = AREAS_MARCO + cuerpoHtml([{ periodo: '2026-T1', agricultura: 1, industria: 2, construccion: 3, servicios: 4 }], {}, ['A', 'B', 'C', 'D'], null) + svg + avisoHtml('x', 'y');
    const clases = new Set([...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => String(m[1]).split(' ')).filter((c) => c.startsWith('oc-')));
    expect(clases.size).toBeGreaterThan(20);
    for (const c of clases) expect(AREAS_STYLE).toMatch(new RegExp(`\\.${c}[{,: >]`));
    for (const regla of ['<style>:root{', '.oc-section h2{', '.oc-card>*{', '.oc-tabla table{', '.oc-tabla tbody th{', '.oc-leyenda li{', '}</style>']) expect(AREAS_STYLE).toContain(regla);
  });
  it('la sección y los hijos de la tarjeta pueden encogerse sin márgenes', () => {
    expect(AREAS_STYLE).toContain('.oc-section h2{font-size:var(--font-size-base);font-weight:700;color:var(--color-text);margin:var(--space-0)}.oc-section{min-width:0}.oc-card>*{margin:var(--space-0);min-width:0}.oc-conclusion{');
  });
  it('el arranque lleva la hoja, el marco y los nombres de los 4 sectores', () => {
    expect(AREAS_BOOT.startsWith(`montarAreas(document,{"estilo":${JSON.stringify(AREAS_STYLE)},"marco":${JSON.stringify(AREAS_MARCO)},"nombres":["Agricultura","Industria","Construcción","Servicios"]},`)).toBe(true);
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
