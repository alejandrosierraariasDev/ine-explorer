import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { DataEntry } from '../../src/source.js';
import { FICHA_STYLE, PAGE_STYLE } from '../../src/render.js';
import { createApp, createPageCache } from '../../src/server.js';
import { fakeMcp, fixtures, SID, type Fixtures } from '../fake.js';

const servers: Array<{ close: () => unknown }> = [];
afterEach(() => servers.splice(0).forEach((s) => s.close()));

function page(getFx: () => Fixtures, cache = createPageCache()) {
  const fake = fakeMcp(getFx);
  const app = createApp({ url: 'u', fetcher: fake.fetcher }, cache).listen(0);
  servers.push(app);
  const port = (app.address() as AddressInfo).port;
  return { fake, get: async () => (await fetch(`http://127.0.0.1:${port}/`)).text() };
}

const blocks = (html: string): string[] => html.match(/<article class="source".*?<\/article>/g) ?? [];

describe('source blocks from the MCP responses', () => {
  it('shows operation, linked table, filters and last period per series', async () => {
    const { get } = page(fixtures);
    const html = await get();
    const [ipc = '', sal = ''] = blocks(html);
    expect(blocks(html)).toHaveLength(2);
    expect(html.indexOf('</figure>')).toBeLessThan(html.indexOf('class="sources"'));
    expect(ipc).toContain('Índice de Precios de Consumo (IPC)');
    expect(ipc).toContain('<a href="https://www.ine.es/jaxiT3/Tabla.htm?t=76125">Índices nacionales: general y de grupos ECOICOP ver.2</a>');
    expect(ipc).toContain('<li class="filter">Grupos ECOICOP ver.2: Índice general</li>');
    expect(ipc).toContain('data-period="2026-10">octubre 2026</time>');
    expect(sal).toContain('Encuesta Trimestral de Coste Laboral (ETCL)');
    expect(sal).toContain('href="https://www.ine.es/jaxiT3/Tabla.htm?t=6030"');
    expect(sal).toContain('Componentes del coste: Coste salarial total');
    expect(sal).toContain('data-period="2026-T2">segundo trimestre 2026</time>');
    expect(sal).not.toContain('octubre');
  });

  it('follows the session: initialize, initialized, five tools in order', async () => {
    const { fake, get } = page(fixtures);
    await get();
    expect(fake.methods.slice(0, 2)).toEqual(['initialize', 'notifications/initialized']);
    expect(fake.calls).toHaveLength(5);
    expect(SID).toBe('sid-1');
    expect(fake.args[0]).toEqual({ queries: ['IPC', 'índice de precios de consumo', 'coste laboral', 'encuesta trimestral de coste laboral'] });
    expect(fake.args[3]?.det).toBe(0);
    expect(fake.args[4]?.requests).toEqual([
      { table_id: '76125', tv: ['762:304092', '3:83'], nult: 100 },
      { table_id: '6030', tv: ['506:284446', '230:12086'], nult: 100 },
    ]);
  });
});

describe('source blocks after the cache expires', () => {
  it('changes with the MCP answers after refreshing, without code changes', () => {
    const fx = fixtures();
    let now = 0;
    const { get } = page(() => fx, createPageCache(3_600_000, () => now));
    const first = get();
    return first.then(async (before) => {
      expect(before).not.toContain('Tabla de prueba');
      mutate(fx);
      now = 3_600_001;
      const [a, b] = blocks(await get());
      expect(a).toContain('Tabla de prueba IPC');
      expect(a).toContain('noviembre 2025');
      expect(b).toContain('Operación de prueba');
      expect(b).toContain('href="https://www.ine.es/jaxiT3/Tabla.htm?t=99999"');
      expect(b).toContain('Sector: Servicios');
      expect(b).not.toContain('Encuesta Trimestral');
      expect(b).not.toContain('Componentes del coste');
    });
  });
});

function mutate(fx: Fixtures): void {
  const [ipc, sal] = fx[4].results as [DataEntry, DataEntry];
  ipc.source.table.name = 'Tabla de prueba IPC';
  ipc.results[0] = { Data: [{ Fecha: '2025-11-01T00:00:00.000+01:00', Anyo: 2025, Periodo: { Codigo: '11', Nombre: 'M11' }, Valor: 100 }] };
  sal.source.operation.name = 'Operación de prueba';
  sal.source.table.url = 'https://www.ine.es/jaxiT3/Tabla.htm?t=99999';
  sal.source.applied_filters = ['1:2'];
  fx[2].results_by_table[1]?.selected_variables.push({ Id: 9, Nombre: 'Sector' });
  fx[3].results.push({ table_id: '6030', group_id: '9', selected_values: [{ Id: 2, FK_Variable: 1, Nombre: 'Servicios' }] });
}

describe('ficha técnica y pie en la portada servida', () => {
  // Texto sin etiquetas, sin expresiones regulares con retroceso: corta en cada «<» y descarta hasta su «>».
  const text = (html: string): string =>
    html
      .split('<')
      .map((part, i) => (i === 0 ? part : part.slice(part.indexOf('>') + 1)))
      .join('');
  const between = (html: string, open: string, close: string): string => html.slice(html.indexOf(open) + open.length, html.lastIndexOf(close));
  const pairs = (card: string): string[][] =>
    card
      .split('<div class="pair ')
      .slice(1)
      .map((chunk) => [between(chunk, '<dt>', '</dt>'), text(between(chunk, '<dd>', '</dd>'))]);

  it('cada tarjeta tiene los 4 pares etiqueta–valor con los valores de la fuente', async () => {
    const html = await page(fixtures).get();
    const [ipc = '', sal = ''] = blocks(html);
    expect(ipc).toContain('<h2>IPC</h2><dl class="pairs">');
    expect(sal).toContain('<h2>Salarios</h2><dl class="pairs">');
    expect(pairs(ipc)).toEqual([
      ['Operación', 'Índice de Precios de Consumo (IPC)'],
      ['Tabla', 'Índices nacionales: general y de grupos ECOICOP ver.2'],
      ['Último dato', 'octubre 2026'],
      ['Filtros', 'Grupos ECOICOP ver.2: Índice generalTipo de dato: Índice'],
    ]);
    expect(pairs(sal).map(([label]) => label)).toEqual(['Operación', 'Tabla', 'Último dato', 'Filtros']);
    expect(pairs(sal)[2]).toEqual(['Último dato', 'segundo trimestre 2026']);
  });

  it('los metadatos solo aparecen dentro de su tarjeta y el pie cita al INE tras el contenido principal', async () => {
    const html = await page(fixtures).get();
    const outside = blocks(html).reduce((rest, card) => rest.replace(card, ''), html).replace(/<style>.*?<\/style>/g, '');
    for (const text of ['Índice de Precios de Consumo (IPC)', 'ECOICOP', 'octubre 2026', 'Encuesta Trimestral', 'segundo trimestre 2026', 'Coste salarial total']) {
      expect(outside).not.toContain(text);
      expect(html.split(text).length).toBeGreaterThan(1);
    }
    expect(html.match(/<footer /g)).toHaveLength(1);
    expect(html.indexOf('</article></section>')).toBeLessThan(html.indexOf('</main><footer data-testid="pie">'));
    expect(html).toMatch(/<\/main><footer data-testid="pie"><p class="chart-source" data-testid="pie-contenido">Fuente: <a href="https:\/\/www\.ine\.es\/">Instituto Nacional de Estadística \(INE\)<\/a>.*<\/footer><\/body>/);
  });

  it('la hoja de las fichas se sirve una sola vez, al final de la cabecera y detrás de la hoja general', async () => {
    const html = await page(fixtures).get();
    const head = html.slice(0, html.indexOf('</head>'));
    expect(html.split(FICHA_STYLE)).toHaveLength(2);
    expect(head).toContain(`${PAGE_STYLE}${FICHA_STYLE}`);
    expect(head.slice(-FICHA_STYLE.length)).toBe(FICHA_STYLE);
  });
});
