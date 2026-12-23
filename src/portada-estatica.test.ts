import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { mcpGrabado } from './grabado.js';
import { ENLACES_DOCS, portadaEstatica, portadaPublicada } from './portada-estatica.js';
import { mount, type Doc, type Nodo } from './relaciones-view.js';
import { buildPage, htmlOf } from './server.js';

// El documento de referencia va con extensión .txt: Stryker, al copiar el repositorio a su carpeta de trabajo, añade un
// comentario dentro de los <script> de los ficheros .html, y entonces dejaría de ser idéntico.
const fixture = (name: string): string => readFileSync(new URL(`../tests/fixtures/portada-estatica/${name}`, import.meta.url), 'utf8');
const NOW = new Date('2026-12-20T00:00:00Z');
const grabado = { url: 'grabado:', fetcher: mcpGrabado() };
const CABECERA = '<header><a href=relaciones.html>Relaciones</a></header>';

describe('portada publicada (FACT-55)', () => {
  it('es la portada de la app con las respuestas grabadas, icono relativo y enlaces a los documentos (documento de referencia)', async () => {
    expect(await portadaPublicada(grabado, NOW)).toBe(fixture('index.html.txt'));
  });

  it('parte exactamente de la portada que sirve la app', async () => {
    const app = htmlOf(await buildPage(grabado, NOW)).toString('utf8');
    expect(await portadaPublicada(grabado, NOW)).toBe(portadaEstatica(app));
    expect(app).toContain('<script src="explore.js" defer></script>');
  });

  it('pone el icono relativo y añade los enlaces al final de la cabecera, sin tocar lo demás', () => {
    expect(portadaEstatica(`<link href="/favicon.svg">${CABECERA}<main>$&</main>`)).toBe(
      `<link href="favicon.svg"><header><a href=relaciones.html>Relaciones</a>${ENLACES_DOCS}</header><main>$&</main>`,
    );
    expect(ENLACES_DOCS).toBe(
      '<a href="serie.html" data-testid="serie-doc-enlace">Consulta «serie»</a><a href="contrato.html" data-testid="enlace-contrato">Contrato de las consultas</a>',
    );
  });

  it('inserta el texto tal cual, sin interpretar patrones de sustitución', () => {
    expect(portadaEstatica(`<i>$'</i><link href="/favicon.svg">${CABECERA}`)).toBe(`<i>$'</i><link href="favicon.svg"><header><a href=relaciones.html>Relaciones</a>${ENLACES_DOCS}</header>`);
  });

  it.each([
    ['sin icono', CABECERA],
    ['sin cabecera', '<link href="/favicon.svg">'],
    ['con dos iconos', `<link href="/favicon.svg"><link href="/favicon.svg">${CABECERA}`],
    ['con dos cabeceras', `<link href="/favicon.svg">${CABECERA}${CABECERA}`],
  ])('falla si la portada no es la esperada (%s)', (_, html) => {
    expect(() => portadaEstatica(html)).toThrow('la portada no tiene el icono y la cabecera esperados');
  });

  it('falla si el INE no da datos para el gráfico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const roto = { url: 'grabado:', fetcher: () => Promise.resolve(new Response('no', { status: 500 })) };
    await expect(portadaPublicada(roto, NOW)).rejects.toThrow('portada sin gráfico: Datos no disponibles: el INE no responde en este momento.');
    vi.restoreAllMocks();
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
    expect(nodes['rel-filas']?.innerHTML).toBe('<tr data-testid="chart-table-row" data-periodo="2019-04" data-month="2019-04"><td>abril 2019</td><td>150,5</td></tr><tr data-testid="chart-table-row" data-periodo="2019-05" data-month="2019-05"><td>mayo 2019</td><td>160,5</td></tr>');
    expect(nodes['rel-grafico']?.innerHTML).toContain('data-testid="grafico-ipc"');
    expect(nodes['rel-tabla']?.hidden).toBe(false);
  });
});
