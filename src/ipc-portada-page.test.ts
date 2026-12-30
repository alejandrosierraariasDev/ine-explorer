import { describe, expect, it, vi } from 'vitest';
import { conGraficoIpc, HEADER_RULES, PORTADA_FUNCTIONS, PORTADA_IPC_TAG, PORTADA_IPC_HTML, PORTADA_IPC_PATH, PORTADA_IPC_SCRIPT, PORTADA_IPC_STYLE, PORTADA_STYLE, PORTADA_TABLE, ZOOM_CONTROLS } from './ipc-portada-page.js';
import { cargaIdioma } from './i18n.js';
import { DATA_TABLE, FIGURE, RELACIONES_STYLE, TABLE } from './relaciones-page.js';
import { EXPLORE_TAG, renderPage } from './render.js';
import { CLIENT_FUNCTIONS, LOADER, chart, finAnual, montarPortada, scriptOf, type DocPortada, type Nodo } from './relaciones-view.js';

const SERIE = { datos: [{ periodo: '2019-04', valor: 150.5 }, { periodo: '2019-05', valor: 160.5 }, { periodo: '2019-06', valor: 170.5 }] };

function node(width = 0): Nodo {
  return { innerHTML: '', textContent: '', hidden: true, clientWidth: width, setAttribute: vi.fn(), addEventListener: vi.fn() };
}

/** Documento mínimo: la cabecera y el <main> guardan lo que se les añade; los ids de la sección se crean al añadirla. */
function portada(withMain = true): { doc: DocPortada; head: string[]; main: string[]; nodes: Record<string, Nodo> } {
  const head: string[] = [];
  const main: string[] = [];
  const nodes: Record<string, Nodo> = {};
  const doc: DocPortada = {
    head: { insertAdjacentHTML: (pos, html) => head.push(`${pos}|${html}`) },
    querySelector: (selector) =>
      withMain && selector === 'main'
        ? {
            insertAdjacentHTML: (pos, html) => {
              main.push(`${pos}|${html}`);
              for (const id of ['rel-frase', 'rel-filas', 'rel-boton', 'rel-tabla', 'rel-avisos', 'rel-datos', 'rel-marcas']) nodes[id] = node();
              nodes['rel-grafico'] = node(640);
            },
          }
        : null,
    getElementById: (id) => nodes[id] ?? null,
  };
  return { doc, head, main, nodes };
}

describe('etiqueta final del gráfico de la portada', () => {
  it('lleva el valor con signo y la palabra «anual», nunca solo la cifra', () => {
    expect(finAnual(3.1)).toBe('+3,1 % anual');
    expect(finAnual(-0.4)).toBe('-0,4 % anual');
    expect(finAnual(170.5)).not.toMatch(/^[+−-]\d+,\d\s%$/);
  });
});

describe('montarPortada', () => {
  it('añade la hoja a la cabecera y la sección al final de <main>, y dibuja con los datos de «serie»', async () => {
    const { doc, head, main, nodes } = portada();
    const urls: string[] = [];
    const win = { ipcEstado: JSON.stringify({ ultima_descarga: '2026-11-15', fallo: true, cambios: [] }), addEventListener: vi.fn() };
    await montarPortada(doc, { estilo: 'ESTILO', html: 'HTML' }, 'data/serie/x.json', (u) => (urls.push(u), Promise.resolve(SERIE)), win);
    expect(head).toEqual(['beforeend|ESTILO']);
    expect(main).toEqual(['beforeend|HTML']);
    expect(urls).toEqual(['data/serie/x.json']);
    expect(nodes['rel-grafico']?.innerHTML).toBe(chart(SERIE.datos, 640, finAnual));
    expect(nodes['rel-grafico']?.innerHTML).toContain('+170,5 % anual');
    expect(nodes['rel-marcas']?.innerHTML).toContain('<span data-testid="ipc-periodo">2019-04</span> <span data-testid="ipc-valor">150.5</span>');
    expect(nodes['rel-avisos']?.innerHTML).toContain('Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE');
    expect(nodes['rel-frase']?.textContent).toBe('En junio 2019, la variación anual del IPC general de España fue de +170,5 %.');
  });
  it('añade la sección solo cuando llega la respuesta de «serie», ya con sus datos', async () => {
    const { doc, head, main, nodes } = portada();
    const resolvers: Array<(v: unknown) => void> = [];
    const promise = new Promise<unknown>((r) => {
      resolvers.push(r);
    });
    const resolve = (v: unknown): void => resolvers.forEach((r) => r(v));
    const pending = montarPortada(doc, { estilo: 'ESTILO', html: 'HTML' }, 'u', () => promise, { addEventListener: vi.fn() });
    await Promise.resolve();
    expect(head).toEqual([]);
    expect(main).toEqual([]);
    resolve(SERIE);
    await pending;
    expect(main).toEqual(['beforeend|HTML']);
    expect(nodes['rel-filas']?.innerHTML).toContain('<tr data-testid="chart-table-row" data-periodo="2019-06" data-month="2019-06">');
  });
  it('si «serie» falla, añade la sección con el mensaje de error y sin gráfico', async () => {
    const { doc, head, main, nodes } = portada();
    const load = vi.fn(() => Promise.reject(new Error('HTTP 503')));
    await montarPortada(doc, { estilo: 'ESTILO', html: 'HTML' }, 'u', load, { addEventListener: vi.fn() });
    expect(load).toHaveBeenCalledTimes(1);
    expect(head).toEqual(['beforeend|ESTILO']);
    expect(main).toEqual(['beforeend|HTML']);
    expect(nodes['rel-frase']?.textContent).toBe('No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.');
    expect(nodes['rel-grafico']?.innerHTML).toBe('');
  });
  it('sin <main> no añade nada ni pide datos', async () => {
    const { doc, head } = portada(false);
    const load = vi.fn(() => Promise.resolve(SERIE as unknown));
    await montarPortada(doc, { estilo: 'ESTILO', html: 'HTML' }, 'u', load, { addEventListener: vi.fn() });
    expect(head).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });
});

describe('sección, hoja y script de la portada', () => {
  it('la sección lleva título, la figura de «Relaciones» y su tabla a la vista, sin botón, con caja propia', () => {
    expect(PORTADA_IPC_HTML).toBe(
      `<section class="rel-card ipc-portada" id="ipc" aria-labelledby="ipc-titulo" data-testid="seccion-ipc"><h2 id="ipc-titulo">Variación anual del IPC general, mes a mes</h2><div class="rel-card" data-testid="ipc-chart">${ZOOM_CONTROLS}${FIGURE}${PORTADA_TABLE}</div></section>`,
    );
    expect(TABLE).toContain('class="table-card"');
    expect(PORTADA_TABLE).toBe(`<div class="ipc-tabla" id="rel-tabla" data-testid="chart-table" role="region" aria-label="Tabla de datos del gráfico" tabindex="0">${DATA_TABLE}</div>`);
    expect(PORTADA_TABLE).not.toContain('hidden');
    expect(PORTADA_IPC_HTML).not.toContain('rel-boton');
    expect(PORTADA_IPC_HTML.match(/<button/g)).toHaveLength(1);
  });
  it('la hoja es la de «Relaciones» sin sus reglas de cabecera, la caja de la tabla y los ajustes de tamaño', () => {
    expect(RELACIONES_STYLE).toContain(HEADER_RULES);
    expect(PORTADA_IPC_STYLE).not.toContain('.brand');
    expect(PORTADA_IPC_STYLE).not.toContain('.site-header');
    expect(PORTADA_IPC_STYLE.startsWith(RELACIONES_STYLE.replace(HEADER_RULES, ''))).toBe(true);
    expect(PORTADA_IPC_STYLE.endsWith(PORTADA_STYLE)).toBe(true);
    expect(PORTADA_IPC_STYLE).toContain(
      '<style>.ipc-tabla{background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);margin-block:var(--space-4) var(--space-0);overflow-x:auto;width:100%;max-width:var(--rel-table-max)}' +
        '.ipc-tabla td:first-child{white-space:nowrap}</style>',
    );
    expect(PORTADA_IPC_STYLE).not.toContain('max-height');
    expect(PORTADA_IPC_STYLE).not.toContain('overflow-y');
    expect(PORTADA_STYLE).toBe(
      '<style>.ipc-portada{--ipc-font-size-chart:.8rem}' +
        '.ipc-portada h2{font-size:var(--font-size-base);font-weight:700;color:var(--color-text);margin:var(--space-0)}' +
        '.ipc-portada .conclusion{font-size:var(--font-size-base);font-weight:400;color:var(--color-text-muted);margin-bottom:var(--space-2)}' +
        '.ipc-portada .rel-svg{font-size:var(--ipc-font-size-chart)}' +
        '.ipc-portada .rel-axis,.ipc-portada .rel-end-name,.ipc-portada .rel-peak{font-size:inherit}' +
        '.ipc-portada .rel-source{font-size:var(--font-size-base)}</style>',
    );
  });
  it('el script tiene las funciones de «Relaciones» y las propias, y arranca con la consulta «serie» relativa a la portada', () => {
    expect(PORTADA_IPC_PATH).toBe('/ipc-portada.js');
    expect(PORTADA_FUNCTIONS).toEqual([...CLIENT_FUNCTIONS, finAnual, montarPortada]);
    const boot = `${cargaIdioma()}montarPortada(document,{"estilo":${JSON.stringify(PORTADA_IPC_STYLE)},"html":${JSON.stringify(PORTADA_IPC_HTML)}},"data/serie/ipc-general/espana.json",${LOADER},window);`;
    expect(PORTADA_IPC_SCRIPT).toBe(scriptOf(PORTADA_FUNCTIONS, boot));
  });
});

describe('gráfico del IPC en cualquier portada servida', () => {
  it('la etiqueta pide el script del gráfico con ruta relativa a la portada', () => {
    expect(PORTADA_IPC_TAG).toBe('<script src="ipc-portada.js" defer></script>');
  });
  it('sin script de exploración (portada sin el gráfico de salarios) añade el del IPC antes de </body>', () => {
    expect(conGraficoIpc('<body><main>Datos no disponibles</main><footer>$&</footer></body>\n</html>')).toBe(
      '<body><main>Datos no disponibles</main><footer>$&</footer><script src="ipc-portada.js" defer></script></body>\n</html>',
    );
  });
  it('con el script de exploración no añade nada: ese script ya carga el del IPC', () => {
    const html = `<body><main></main>${EXPLORE_TAG}</body>`;
    expect(conGraficoIpc(html)).toBe(html);
  });
  it('la portada sin datos y la portada sin gráfico cargan el gráfico del IPC una sola vez; la portada con gráfico, por explore.js', () => {
    for (const html of [renderPage('Datos no disponibles: el INE no responde en este momento.'), renderPage('frase', '<svg></svg>')]) {
      expect(conGraficoIpc(html).split(PORTADA_IPC_TAG)).toHaveLength(2);
      expect(conGraficoIpc(html).endsWith(`${PORTADA_IPC_TAG}</body>\n</html>`)).toBe(true);
    }
    const withChart = renderPage('frase', '<figure><script>1</script></figure>');
    expect(conGraficoIpc(withChart)).toBe(withChart);
  });
});

describe('selección de tramo de la portada', () => {
  it('trae «Desde», «Hasta» y «Ver todo» con nombre y sus estilos con tokens', () => {
    expect(ZOOM_CONTROLS).toBe(
      '<div class="rel-zoom" role="group" aria-label="Tramo de fechas"><label for="rel-desde">Desde</label><select id="rel-desde" data-testid="ipc-chart-tramo"></select><label for="rel-hasta">Hasta</label><select id="rel-hasta" data-testid="ipc-chart-tramo"></select><button type="button" class="rel-toggle" id="rel-todo">Ver todo</button></div>',
    );
    expect(PORTADA_IPC_STYLE).toContain(
      '<style>.rel-zoom{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2) var(--space-4)}.rel-zoom label{font-size:var(--font-size-base);font-weight:700;color:var(--color-text)}.rel-zoom select{font:inherit;font-size:var(--font-size-base);color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2);max-width:100%;min-width:0}',
    );
    expect(PORTADA_IPC_STYLE).toContain('.rel-zoom select:focus-visible{outline:var(--space-1) solid var(--color-accent);outline-offset:var(--border-width)}</style>');
  });
});
