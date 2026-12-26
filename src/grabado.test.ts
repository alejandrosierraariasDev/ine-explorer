import { describe, expect, it } from 'vitest';
import { FECHA_GRABACION, FECHA_GRABACION_POB, FICHEROS, FICHEROS_POB, grabadas, grabadasPob, HERRAMIENTAS, mcpGrabado, piramideGrabada, registrosGrabados, SESION, serieGrabada, URL_GRABADO, variacionAnual } from './grabado.js';
import { FUENTE, INDICADOR, TERRITORIO, UNIDAD } from './ipc-data.js';
import type { Obs } from './points.js';

const mes = (anyo: number, codigo: string, valor: number): Obs => ({ Anyo: anyo, Periodo: { Codigo: codigo }, Valor: valor });

const llamar = async (cuerpo: unknown, url = URL_GRABADO): Promise<Response> => mcpGrabado(['r1', 'r2', 'r3', 'r4', 'r5'])(url, { body: JSON.stringify(cuerpo) });

describe('variación anual a partir del índice', () => {
  it('es (índice / índice del mismo mes del año anterior − 1) × 100, con un decimal', () => {
    const v = variacionAnual([mes(2026, '02', 104), mes(2026, '01', 103.3), mes(2025, '02', 100), mes(2025, '01', 100.743)]);
    expect(v).toEqual([
      { Anyo: 2026, Periodo: { Codigo: '02' }, Valor: 4 },
      { Anyo: 2026, Periodo: { Codigo: '01' }, Valor: 2.5 },
    ]);
  });

  it('redondea hacia abajo y hacia arriba al décimo más cercano, también con signo negativo', () => {
    expect(variacionAnual([mes(2021, '03', 100.04), mes(2020, '03', 100)]).map((o) => o.Valor)).toEqual([0]);
    expect(variacionAnual([mes(2021, '03', 100.06), mes(2020, '03', 100)]).map((o) => o.Valor)).toEqual([0.1]);
    expect(variacionAnual([mes(2021, '03', 98.94), mes(2020, '03', 100)]).map((o) => o.Valor)).toEqual([-1.1]);
  });

  it('solo compara con el mismo mes del año anterior (no con otro mes ni con otro año)', () => {
    expect(variacionAnual([mes(2026, '03', 110), mes(2025, '02', 100), mes(2024, '03', 100)])).toEqual([]);
  });
});

describe('MCP grabado', () => {
  it('abre la sesión como el MCP real', async () => {
    const init = await llamar({ jsonrpc: '2.0', id: 7, method: 'initialize', params: {} });
    expect(init.headers.get('mcp-session-id')).toBe('grabado');
    expect(SESION).toBe('grabado');
    expect(init.headers.get('content-type')).toBe('application/json');
    expect(await init.json()).toEqual({ jsonrpc: '2.0', id: 7, result: {} });
    const nota = await llamar({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
    expect(nota.status).toBe(202);
  });

  it.each(HERRAMIENTAS.map((h, i) => [h, `r${String(i + 1)}`]))('responde a %s con su respuesta grabada', async (name, esperada) => {
    const res = await llamar({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: { params: {} } } });
    const text = JSON.stringify(esperada);
    expect(await res.json()).toEqual({ jsonrpc: '2.0', id: 3, result: { content: [{ type: 'text', text }], isError: false, structuredContent: { result: text } } });
  });

  it.each([
    ['otro método', { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { name: HERRAMIENTAS[0] } }],
    ['herramienta desconocida', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'otra' } }],
    ['sin herramienta', { jsonrpc: '2.0', id: 1, method: 'tools/call' }],
  ])('rechaza lo que no está grabado (%s)', async (_, cuerpo) => {
    const res = await llamar(cuerpo);
    expect(res.status).toBe(400);
    expect(await res.text()).toBe('petición no grabada');
  });
});

describe('respuestas grabadas', () => {
  it('son las cinco del flujo, con la serie larga en el paso 5', () => {
    expect(FICHEROS).toEqual(['step1.json', 'step2.json', 'step3.json', 'step4.json', 'serie-larga/step5.json']);
    expect(grabadas()).toHaveLength(5);
    expect(HERRAMIENTAS).toEqual(['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data']);
    expect(FECHA_GRABACION.toISOString()).toBe('2026-12-18T00:00:00.000Z');
  });

  it('dan la variación anual mensual del IPC, del más antiguo al más reciente, con los metadatos del fichero propio', () => {
    const r = registrosGrabados();
    expect(r).toHaveLength(88);
    expect(r[0]).toEqual({ indicador: INDICADOR, territorio: TERRITORIO, periodo: '2019-08', valor: 0.3, unidad: UNIDAD, fuente: FUENTE, fecha_descarga: '2026-12-18' });
    expect(r.at(-1)).toMatchObject({ periodo: '2026-11', valor: 4 });
    expect(r.find((x) => x.periodo === '2022-07')).toMatchObject({ valor: 10.8 });
  });

  it('sin observaciones del IPC no hay serie', () => {
    expect(() => registrosGrabados([0, 0, 0, 0, { results: [] }])).toThrow('El INE no devolvió datos mensuales del IPC');
    expect(() => registrosGrabados([0, 0, 0, 0, { results: [{ results: [] }] }])).toThrow('El INE no devolvió datos mensuales del IPC');
  });

  it('la respuesta de «serie» va de su primer a su último periodo', () => {
    const s = serieGrabada();
    expect([s.desde, s.hasta, s.datos.length]).toEqual(['2019-08', '2026-11', 88]);
    expect(s.indicador).toBe(INDICADOR);
  });
});

describe('dirección del MCP grabado', () => {
  it('es «grabado:», la misma con la que la web publicada genera la portada', () => {
    expect(URL_GRABADO).toBe('grabado:');
  });
});

describe('pirámide grabada', () => {
  it('son las cinco respuestas de la población, en el orden de los pasos', () => {
    expect(FICHEROS_POB).toEqual(['pob-grabada/step1.json', 'pob-grabada/step2.json', 'pob-grabada/step3.json', 'pob-grabada/step4.json', 'pob-grabada/step5.json']);
    expect(grabadasPob()).toHaveLength(5);
  });
  it('da la pirámide de 1971 y 2026, de 0-4 a 85+, con el día de grabación', async () => {
    const p = await piramideGrabada();
    expect(p.anios).toEqual([1971, 2026]);
    expect(p.grupos).toHaveLength(18);
    expect(p.grupos[17]).toEqual({ grupo: '85+', hombres: [61628, 554888], mujeres: [126724, 1070251] });
    expect(p.fecha_descarga).toBe('2026-12-25');
    expect(FECHA_GRABACION_POB.toISOString()).toBe('2026-12-25T00:00:00.000Z');
  });
  it('con otras respuestas usa esas', async () => {
    await expect(piramideGrabada([{ operations: [] }, {}, {}, {}, {}])).rejects.toThrow('incompleta');
  });
});
