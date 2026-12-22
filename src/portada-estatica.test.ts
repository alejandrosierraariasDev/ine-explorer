import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FICHAS_IPC, PORTADA_ESTATICA_STYLE, PORTADA_SERIE_SCRIPT, PORTADA_SERIE_SCRIPT_PATH, SECCION_IPC, SECCION_STYLE, TRAS_MAIN, portadaEstatica } from './portada-estatica.js';
import { mount, type Doc, type Nodo } from './relaciones-view.js';

const fixture = (name: string): string => readFileSync(new URL(`../tests/fixtures/portada-estatica/${name}`, import.meta.url), 'utf8');
const esqueleto = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('portada publicada con el gráfico del IPC (FACT-55)', () => {
  it('es el esqueleto index.html con las hojas, la sección, las fichas, el pie y el script (documento de referencia)', () => {
    expect(portadaEstatica(esqueleto)).toBe(fixture('index.html'));
  });

  it('el script arranca el gráfico leyendo solo la consulta «serie», relativa a la portada', () => {
    const boot = PORTADA_SERIE_SCRIPT.split('\n').at(-2) ?? '';
    expect(boot.startsWith('mount(document,function(u){return fetch(u)')).toBe(true);
    expect(boot.endsWith('},window,"data/serie/ipc-general/espana.json");})();')).toBe(true);
    expect(PORTADA_SERIE_SCRIPT.startsWith('(function(){\nfunction n1(')).toBe(true);
    expect(PORTADA_SERIE_SCRIPT).not.toContain('ine.es');
    expect(PORTADA_SERIE_SCRIPT_PATH).toBe('/portada-ipc.js');
  });

  it('conserva todo lo del esqueleto y añade cada pieza en su sitio, una sola vez', () => {
    const html = portadaEstatica('<head><title>t</title></head><main><h1>h</h1></main>');
    expect(html).toBe(`<head><title>t</title>${PORTADA_ESTATICA_STYLE}</head><main><h1>h</h1>${SECCION_IPC}${FICHAS_IPC}</main>${TRAS_MAIN}`);
  });

  it('inserta el texto tal cual, sin interpretar patrones de sustitución', () => {
    expect(portadaEstatica('<head></head><main>$</main>')).toContain(`<main>$${SECCION_IPC}`);
  });

  it('la sección lleva las marcas del gráfico, la frase y la tabla a la vista (sin botón ni hidden)', () => {
    expect(SECCION_IPC).toContain('data-testid="seccion-grafico"');
    expect(SECCION_IPC).toContain('data-testid="frase-conclusion"');
    expect(SECCION_IPC).toContain('data-testid="tabla-ipc"');
    expect(SECCION_IPC).not.toContain(' hidden');
    expect(SECCION_IPC).not.toContain('rel-boton');
    expect(FICHAS_IPC).toContain('data-testid="fichas-fuentes"');
    expect(TRAS_MAIN).toBe('<footer data-testid="pie"><p class="chart-source" data-testid="pie-contenido">Fuente: <a href="https://www.ine.es/">Instituto Nacional de Estadística (INE)</a>. <a href="https://www.ine.es/dyngs/INEbase/listaoperaciones.htm">Operaciones estadísticas del INE</a></p></footer><script src="portada-ipc.js" defer></script>');
    expect(SECCION_STYLE).toContain('clamp(var(--ipc-chart-min),50cqw,var(--ipc-chart-max))');
  });

  it.each([
    ['sin cabecera', '<main></main>'],
    ['sin main', '<head></head>'],
    ['con dos cabeceras', '<head></head><head></head><main></main>'],
    ['con dos main', '<head></head><main></main><main></main>'],
  ])('falla si el esqueleto no es el esperado (%s)', (_, html) => {
    expect(() => portadaEstatica(html)).toThrow('index.html debe tener un </head> y un </main>');
  });
});

describe('gráfico sin botón de tabla (la tabla siempre a la vista)', () => {
  it('dibuja con los datos de «serie» aunque no haya botón', async () => {
    const nodes: Record<string, Nodo> = {};
    for (const id of ['rel-frase', 'rel-grafico', 'rel-filas', 'rel-tabla', 'rel-avisos']) {
      nodes[id] = { innerHTML: '', textContent: '', hidden: false, clientWidth: 640, setAttribute: vi.fn(), addEventListener: vi.fn() };
    }
    const doc: Doc = { getElementById: (id) => nodes[id] ?? null };
    const load = vi.fn(() => Promise.resolve({ datos: [{ periodo: '2019-04', valor: 150.5 }, { periodo: '2019-05', valor: 160.5 }] }));
    await mount(doc, load, { addEventListener: vi.fn() }, 'data/serie/ipc-general/espana.json');
    expect(load).toHaveBeenCalledWith('data/serie/ipc-general/espana.json');
    expect(nodes['rel-frase']?.textContent).toBe('En mayo 2019, la variación anual del IPC general de España fue de +160,5 %.');
    expect(nodes['rel-filas']?.innerHTML).toBe('<tr data-periodo="2019-04"><td>abril 2019</td><td>150,5</td></tr><tr data-periodo="2019-05"><td>mayo 2019</td><td>160,5</td></tr>');
    expect(nodes['rel-grafico']?.innerHTML).toContain('data-testid="grafico-ipc"');
    expect(nodes['rel-tabla']?.hidden).toBe(false);
  });
});
