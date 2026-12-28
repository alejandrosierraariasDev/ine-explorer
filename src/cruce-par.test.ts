import { describe, expect, it, vi } from 'vitest';
import { parDePath, parRespuesta, type CruceSource } from './cruce.js';
import { createCruceCache, servePar } from './cruce-route.js';

const SIN_MCP = { url: 'http://mcp.test/mcp', fetcher: vi.fn() };
import { EXPLORADOR_STYLE } from './explorador-page.js';

const FUENTE: CruceSource = JSON.parse(JSON.stringify({
  fecha_descarga: '2026-12-01',
  indicadores: {
    a: { nombre: 'A', unidad: 'u', fuente: 'f', territorios: { espana: { nombre: 'España', datos: { '2023': 1 } } } },
    b: { nombre: 'B', unidad: 'u', fuente: 'f', territorios: { espana: { nombre: 'España', datos: { '2024': 5 } } } },
  },
})) as CruceSource;

describe('parDePath: ruta anclada', () => {
  it('la ruta válida', () => {
    expect(parDePath('/data/cruce/a/b/periodos.json')).toEqual({ a: 'a', b: 'b', fichero: 'periodos' });
  });
  it('no vale con algo delante ni detrás', () => {
    expect(parDePath('/x/data/cruce/a/b/2024.json')).toBeUndefined();
    expect(parDePath('/data/cruce/a/b/2024.jsonx')).toBeUndefined();
    expect(parDePath('/data/cruce/a/b/periodos.json/x')).toBeUndefined();
  });
});

describe('parRespuesta y servePar: 404 con su mensaje', () => {
  it('un par sin periodos en común', () => {
    expect(parRespuesta(FUENTE, { a: 'a', b: 'b', fichero: 'periodos' })).toEqual({ ok: false, status: 404, error: 'Sin datos de ese periodo' });
  });
  it('una ruta que no es de un par', async () => {
    const res = { writeHead: vi.fn(), end: vi.fn() };
    res.writeHead.mockReturnValue(res);
    await servePar(SIN_MCP, createCruceCache(), '/no/es/par', res as never);
    expect(res.writeHead.mock.calls[0]?.[0]).toBe(404);
    expect(res.end).toHaveBeenCalledWith(JSON.stringify({ error: 'Sin datos de ese periodo' }));
  });
  it('una ruta de un par servida con los datos publicados', async () => {
    const res = { writeHead: vi.fn(), end: vi.fn() };
    res.writeHead.mockReturnValue(res);
    await servePar(SIN_MCP, createCruceCache(), '/data/cruce/ipc/ocupados-total/periodos.json', res as never);
    expect(SIN_MCP.fetcher).not.toHaveBeenCalled();
    expect(res.writeHead.mock.calls[0]?.[0]).toBe(200);
    expect(JSON.parse(String(res.end.mock.calls[0]?.[0]))).toMatchObject({ periodos: ['2024', '2025', '2026'] });
  });
});

describe('hoja del Explorador: piezas del gráfico de líneas', () => {
  it('cada regla nueva está en la hoja', () => {
    for (const trozo of [
      '--exp-duration:200ms',
      '.exp-frase{margin:var(--space-0);max-width:var(--exp-measure);font-weight:700}.exp-chart{display:grid',
      '.exp-leyenda{display:flex;flex-wrap:wrap',
      '.exp-leyenda-1::before{background:var(--color-series-wages);block-size:var(--space-2)}',
      '.exp-tabla{min-width:0;max-width:100%;overflow-x:auto',
      '.exp-linea{fill:none;stroke-width:2.5',
      '.exp-linea.exp-serie-1,.exp-marca-linea.exp-serie-1{stroke:var(--color-series-wages)',
      '@media (prefers-reduced-motion:no-preference){.exp-chart .exp-linea{animation:exp-trazo var(--exp-duration) ease-out both}',
      '@media (prefers-reduced-motion:reduce){.exp-chart .exp-linea{animation:none}}',
    ]) expect(EXPLORADOR_STYLE).toContain(trozo);
  });
});
