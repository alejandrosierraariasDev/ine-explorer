import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FECHA_GRABACION_EPA, FICHEROS_EPA, grabadasEpa, mcpGrabado, paroGrabado } from './grabado.js';
import { heatGrid } from './heatmap-view.js';
import { downloadParo } from './paro-data.js';

const COMUNIDADES = [
  'Andalucía', 'Aragón', 'Asturias, Principado de', 'Balears, Illes', 'Canarias', 'Cantabria', 'Castilla y León', 'Castilla - La Mancha', 'Cataluña',
  'Comunitat Valenciana', 'Extremadura', 'Galicia', 'Madrid, Comunidad de', 'Murcia, Región de', 'Navarra, Comunidad Foral de', 'País Vasco', 'Rioja, La', 'Ceuta', 'Melilla',
];

describe('respuestas grabadas de la tasa de paro (EPA)', () => {
  it('son las cinco del MCP real, en el orden de los pasos, grabadas el 23-12-2026', () => {
    expect(FICHEROS_EPA).toEqual(['epa-grabada/step1.json', 'epa-grabada/step2.json', 'epa-grabada/step3.json', 'epa-grabada/step4.json', 'epa-grabada/step5.json']);
    expect(grabadasEpa()).toHaveLength(5);
    expect(FECHA_GRABACION_EPA.toISOString()).toBe('2026-12-23T00:00:00.000Z');
    const paso5 = grabadasEpa()[4] as { results: Array<{ source: { table: { id: string } } }> };
    expect(paso5.results[0]?.source.table.id).toBe('14506');
  });
  it('el MCP grabado las devuelve con los 5 pasos de la descarga: 19 territorios por 16 trimestres', async () => {
    const records = await downloadParo({ url: 'grabado:', fetcher: mcpGrabado(grabadasEpa()) }, FECHA_GRABACION_EPA);
    expect(records).toHaveLength(19 * 16);
  });
});

describe('«comparar territorios» publicada con la web', () => {
  it('trae las 17 comunidades, Ceuta y Melilla, sin total nacional ni provincias, con al menos 12 trimestres cada una', async () => {
    const c = await paroGrabado();
    expect(c.indicador).toBe('paro-ccaa');
    expect(c.total_territorios).toBe(19);
    expect(c.territorios.map((t) => t.nombre)).toEqual(COMUNIDADES);
    expect(c.territorios.every((t) => t.datos.length >= 12)).toBe(true);
    expect(c.fuente).toBe('INE – Encuesta de Población Activa (EPA) (https://www.ine.es/jaxiT3/Tabla.htm?t=14506)');
    expect(c.fecha_descarga).toBe('2026-12-23');
  });
  it('con ella la cuadrícula tiene 19 filas por los 12 últimos trimestres, el último el más reciente grabado', async () => {
    const g = heatGrid(await paroGrabado());
    expect(g.filas).toHaveLength(19);
    expect(g.periodos).toHaveLength(12);
    expect(g.periodos.at(-1)).toBe('2026T3');
    expect(g.filas.every((f) => f.valores.every((v) => typeof v === 'number'))).toBe(true);
  });
  it('si las respuestas no dan los 19 territorios, falla (no se publica a medias)', async () => {
    const r = grabadasEpa();
    const paso5 = structuredClone(r[4]) as { results: Array<{ results: unknown[] }> };
    paso5.results[0]?.results.splice(0, 1);
    await expect(paroGrabado([...r.slice(0, 4), paso5])).rejects.toThrow('18 territorios');
  });
  it('la construcción la escribe en sus dos direcciones (dist/comparar y dist/data/comparar) y no inventa nada si falla', () => {
    const script = readFileSync(new URL('../scripts/copy-static.mjs', import.meta.url), 'utf8');
    expect(script).toContain("import { mcpGrabado, paroGrabado } from '../dist/grabado.js';");
    expect(script).toContain('(comparar) => writeParo(PARO_PATHS, comparar),');
    const files = readFileSync(new URL('../scripts/paro-files.mjs', import.meta.url), 'utf8');
    expect(files).toContain('const file = `dist${path}`;');
    expect(files).toContain('writeFileSync(file, body);');
    expect(script).toContain("writeFileSync('dist/heatmap-portada.js', HEAT_PORTADA_SCRIPT);");
  });
});
