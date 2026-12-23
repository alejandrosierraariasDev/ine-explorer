import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { HEAT_SCRIPT, HEAT_SECTION, HEAT_STYLE } from './heatmap-page.js';
import { HEAT_SCRIPT_PATH } from './heatmap-view.js';
import { RELACIONES_HTML } from './relaciones-page.js';

describe('sección de la cuadrícula en «Relaciones»', () => {
  it('está dentro de la sección marcada, tras el gráfico del IPC, con su script', () => {
    expect(RELACIONES_HTML).toContain('<main data-testid="section-relaciones">');
    expect(RELACIONES_HTML.split('data-testid="section-relaciones"')).toHaveLength(2);
    expect(RELACIONES_HTML).toContain(HEAT_SECTION);
    expect(RELACIONES_HTML.indexOf(HEAT_SECTION)).toBeGreaterThan(RELACIONES_HTML.indexOf('data-testid="ipc-chart"'));
    expect(RELACIONES_HTML.indexOf(HEAT_SECTION)).toBeLessThan(RELACIONES_HTML.indexOf('</main>'));
    expect(HEAT_SECTION).toContain(`<script src="${HEAT_SCRIPT_PATH.slice(1)}" defer></script>`);
  });
  it('tiene los sitios donde el script pinta la cuadrícula y la leyenda, y su fuente', () => {
    expect(HEAT_SECTION).toContain('id="heat-grid"');
    expect(HEAT_SECTION).toContain('id="heat-legend"');
    expect(HEAT_SECTION).toContain('Encuesta de Población Activa');
  });
  it('la hoja solo usa tokens y declara los suyos', () => {
    const decl = HEAT_STYLE.slice(HEAT_STYLE.indexOf(':root{') + 6, HEAT_STYLE.indexOf('}'));
    for (const t of ['--heat-label', '--heat-cell', '--heat-gap', '--heat-ramp-max']) expect(decl).toContain(`${t}:`);
    expect(HEAT_STYLE).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(HEAT_STYLE).toContain('repeat(12,minmax(0,1fr))');
    expect(HEAT_STYLE).not.toContain('overflow-x');
  });
});

describe('script de la cuadrícula', () => {
  it('es un script autocontenido que pide la consulta y pinta 228 celdas', async () => {
    expect(HEAT_SCRIPT.startsWith('(function(){\n')).toBe(true);
    const data = JSON.parse(readFileSync(new URL('../public/data/comparar/paro-ccaa.json', import.meta.url), 'utf8')) as unknown;
    const nodes: Record<string, { innerHTML: string }> = { 'heat-grid': { innerHTML: '' }, 'heat-legend': { innerHTML: '' } };
    const asked: string[] = [];
    const sandbox = {
      document: { getElementById: (id: string) => nodes[id] ?? null },
      fetch: (u: string) => {
        asked.push(u);
        return Promise.resolve({ ok: true, json: () => Promise.resolve(data) });
      },
    };
    vm.runInNewContext(HEAT_SCRIPT, sandbox);
    await new Promise((r) => setTimeout(r, 20));
    expect(asked).toEqual(['data/comparar/paro-ccaa.json']);
    expect(nodes['heat-grid']?.innerHTML.match(/data-testid="heatmap-cell"/g)).toHaveLength(228);
    expect(nodes['heat-legend']?.innerHTML).toContain('heatmap-legend-max');
  });
});
