import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { AREAS_BOOT, AREAS_LOADER, AREAS_MARCO, AREAS_PATH, AREAS_SCRIPT, AREAS_STYLE, AREAS_TAG, conAreas } from './ocupados-page.js';
import { AREAS_FUNCTIONS } from './ocupados-view.js';
import { OCUPADOS_PATH } from './ocupados.js';
import { EXPLORE_TAG } from './render.js';

describe('hoja y marco', () => {
  it('la hoja solo usa tokens: los colores literales están en su :root', () => {
    const fuera = AREAS_STYLE.replace(/:root\{[^}]*\}/, '');
    expect(fuera).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(fuera).not.toMatch(/\d+px/);
    expect(AREAS_STYLE.match(/:root\{[^}]*\}/)?.[0]).toContain('--oc-servicios:#85CED1');
  });
  it('el texto del SVG va a 12,8 px y no hay tamaños de letra propios', () => {
    expect(AREAS_STYLE).toContain('--oc-font-size-chart:.8rem');
    expect(AREAS_STYLE.match(/font-size:[^;}]+/g)).toEqual(['font-size:var(--font-size-base)', 'font-size:var(--oc-font-size-chart)', 'font-size:inherit', 'font-size:inherit']);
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
    expect(AREAS_BOOT).toContain(AREAS_LOADER);
    expect(AREAS_PATH).toBe('/relaciones-areas.js');
  });
  it('se basta a sí mismo: ejecutado solo, pide la consulta y pinta la sección', async () => {
    const pedidos: string[] = [];
    const main: string[] = [];
    const caja = { innerHTML: '', clientWidth: 650 };
    const body = { datos: [{ periodo: '2026-T1', agricultura: 1, industria: 2, construccion: 3, servicios: 4 }], fuente_url: 'https://www.ine.es/t' };
    const window: Record<string, unknown> = { addEventListener: () => undefined };
    const context = {
      window,
      document: { head: { insertAdjacentHTML: () => undefined }, querySelector: () => ({ insertAdjacentHTML: (_: string, h: string) => main.push(h) }), getElementById: () => caja },
      fetch: (u: string) => {
        pedidos.push(u);
        return Promise.resolve({ ok: true, headers: { get: () => '{"fallo":false}' }, json: () => Promise.resolve(body) });
      },
    };
    vm.runInNewContext(AREAS_SCRIPT, context);
    await new Promise((r) => setTimeout(r, 10));
    expect(pedidos).toEqual(['data/ocupados-sector/espana.json']);
    expect(window.ocupadosEstado).toBe('{"fallo":false}');
    expect(main[0]).toContain('data-testid="seccion-relaciones"');
    expect(main[0]).toContain('El T1 2026'.replace('El', 'En el'));
    expect(caja.innerHTML.match(/data-testid="relaciones-area"/g)).toHaveLength(4);
  });
  it('con una respuesta que no es 2xx pinta el aviso', async () => {
    const main: string[] = [];
    const context = {
      window: { addEventListener: () => undefined },
      document: { head: { insertAdjacentHTML: () => undefined }, querySelector: () => ({ insertAdjacentHTML: (_: string, h: string) => main.push(h) }), getElementById: () => null },
      fetch: () => Promise.resolve({ ok: false }),
    };
    vm.runInNewContext(AREAS_SCRIPT, context);
    await new Promise((r) => setTimeout(r, 10));
    expect(main[0]).toContain('relaciones-aviso');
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
