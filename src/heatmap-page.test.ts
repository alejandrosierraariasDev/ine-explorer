import { describe, expect, it } from 'vitest';
import { fakeEpaMcp } from '../tests/fake.js';
import { HEAT_SCRIPT, HEAT_SECTION, HEAT_STYLE, heatFigure } from './heatmap-page.js';
import { HEAT_BOOT, HEAT_FUNCTIONS, HEAT_LOADER, HEAT_SCRIPT_PATH, heatFilter, heatGrid, heatLegendSvg, mountHeatmap } from './heatmap-view.js';
import type { HeatDoc, HeatWin } from './heatmap-view.js';
import { downloadParo, paroCompararOf } from './paro-data.js';
import { RELACIONES_HTML } from './relaciones-page.js';
import { scriptOf } from './relaciones-view.js';

describe('sección de la cuadrícula en «Relaciones»', () => {
  it('está dentro de la sección marcada, tras el gráfico del IPC, con su script', () => {
    expect(RELACIONES_HTML).toContain('<main data-testid="section-relaciones">');
    expect(RELACIONES_HTML.split('data-testid="section-relaciones"')).toHaveLength(2);
    expect(RELACIONES_HTML).toContain(HEAT_SECTION);
    expect(RELACIONES_HTML.indexOf(HEAT_SECTION)).toBeGreaterThan(RELACIONES_HTML.indexOf('data-testid="ipc-chart"'));
    expect(RELACIONES_HTML.indexOf(HEAT_SECTION)).toBeLessThan(RELACIONES_HTML.indexOf('</main>'));
    expect(HEAT_SECTION).toContain(`<script src="${HEAT_SCRIPT_PATH.slice(1)}" defer></script>`);
  });
  it('va en la figura del sistema de gráficos (chart-figure), con sitio para el dibujo, sus avisos y su fuente', () => {
    expect(HEAT_SECTION).toContain('<div class="rel-figure" data-testid="chart-figure">');
    expect(HEAT_SECTION).not.toContain('<figure');
    expect(HEAT_SECTION).toContain('<div class="rel-chart" id="heat-grid" data-testid="heatmap-grid">');
    expect(HEAT_SECTION).toContain('<div class="rel-avisos" id="heat-avisos" role="status" aria-live="polite"></div>');
    expect(HEAT_SECTION).toContain('<p class="rel-source" data-testid="source">Fuente: <a href="https://www.ine.es/');
    expect(HEAT_SECTION).toContain('Encuesta de Población Activa');
    expect(HEAT_SECTION.split('data-testid="chart-figure"')).toHaveLength(2);
  });
});

describe('marcado y hoja de la cuadrícula', () => {
  it('es exactamente la sección publicada', () => {
    expect(HEAT_SECTION).toBe(
      HEAT_STYLE +
        '<section class="rel-card heat-card" aria-labelledby="heat-titulo" data-testid="heatmap-section"><div style="display:contents" data-testid="paro-heatmap"><div class="rel-figure" data-testid="chart-figure">' +
        '<div class="conclusion"><h2 id="heat-titulo">Tasa de paro por comunidad autónoma, en los últimos 12 trimestres</h2></div>' +
        '<div class="heat-filtros" id="heat-filtros" data-testid="heatmap-filters"></div><p class="notice heat-mensaje" id="heat-mensaje" data-testid="filter-message" role="alert" hidden></p>' +
        '<div class="rel-chart" id="heat-grid" data-testid="heatmap-grid"><p>Cargando la tasa de paro…</p></div><div class="heat-leyenda" id="heat-leyenda"></div>' +
        '<p class="heat-conclusion" id="heat-conclusion" data-testid="heatmap-conclusion" aria-live="polite"></p><div id="heat-tabla"></div>' +
        '<div class="rel-avisos" id="heat-avisos" role="status" aria-live="polite"></div>' +
        '<p class="rel-source" data-testid="source">Fuente: <a href="https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&amp;cid=1254736176918&amp;menu=ultiDatos&amp;idp=1254735976595">INE – Encuesta de Población Activa (EPA)</a>. Tasa de paro en %, ambos sexos y total de edades, por trimestre.</p></div>' +
        '</div><script src="relaciones-calor.js" defer></script></section>',
    );
  });
});

describe('hoja de la cuadrícula', () => {
  it('la hoja solo usa tokens', () => {
    expect(HEAT_STYLE).toBe(
      '<style>.heat-card h2{margin:var(--space-0);font-size:var(--font-size-lede)}' +
        '.heat-conclusion{font-weight:700;max-width:var(--rel-measure);margin:var(--space-0)}' +
        '.heat-tabla-caja{overflow-x:auto;width:100%;container-type:inline-size;border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}' +
        '.heat-tabla{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:var(--font-size-small);min-width:0}' +
        '.heat-tabla caption{text-align:left;font-weight:700;padding:var(--space-2);position:sticky;left:0;max-width:100cqi}' +
        '.heat-tabla th,.heat-tabla td{white-space:nowrap;overflow-wrap:normal;padding-block:var(--space-1);padding-inline:var(--space-2);border-bottom:var(--border-width) solid var(--color-border);text-align:right}' +
        '.heat-tabla thead th{background:var(--color-surface)}' +
        '.heat-tabla tbody th{text-align:left;position:sticky;left:0;background:var(--color-surface)}' +
        '.heat-filtros{display:flex;flex-wrap:wrap;gap:var(--space-3)}' +
        '.heat-campo{flex:1 1 100%;min-width:0;margin:var(--space-0);padding:var(--space-2);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}' +
        '.heat-checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(10rem,1fr));gap:var(--space-1) var(--space-3)}' +
        '.heat-rango{display:flex;flex-wrap:wrap;align-items:flex-end;gap:var(--space-3)}.heat-filtros label{display:flex;align-items:center;gap:var(--space-1)}' +
        '.heat-filtros input,.heat-filtros button{font:inherit}.heat-filtros select{font:inherit;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-1) var(--space-2)}' +
        '.heat-mensaje{margin:var(--space-0)}.heat-mensaje[hidden]{display:none}' +
        '.heat-foco{position:relative;outline:none}.heat-valor{position:absolute;z-index:1;max-width:100%;white-space:nowrap;padding:var(--space-1) var(--space-2);background:var(--color-text);color:var(--color-bg);border-radius:var(--radius-md);font-size:var(--font-size-small);font-variant-numeric:tabular-nums;pointer-events:none}.heat-valor[hidden]{display:none}' +
        '.heat-capa{fill:transparent;cursor:crosshair}.heat-capa[data-highlighted="true"]{stroke:var(--color-text);stroke-width:1}.heat-indicador{stroke:var(--color-focus-chart);stroke-width:3;pointer-events:none}' +
        '.heat-svg{display:block;width:100%;max-width:100%;height:auto;overflow:visible}' +
        '.heat-empty{fill:var(--color-grid)}.heat-legend-text{dominant-baseline:central}.heat-svg .heat-axis-rot{text-anchor:end;dominant-baseline:central}.heat-tick{stroke:var(--color-border);stroke-width:1}' +
        '@keyframes heat-in{from{opacity:0}to{opacity:1}}' +
        '@media (prefers-reduced-motion:no-preference){.heat-svg rect[data-period]{animation:heat-in .24s ease-out}}</style>',
    );
    for (const c of ['heat-conclusion', 'heat-tabla-caja', 'heat-tabla', 'heat-axis-rot', 'heat-tick']) expect(HEAT_STYLE).toMatch(new RegExp('\\.' + c + '[{ ,]'));
    expect(HEAT_STYLE).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(HEAT_STYLE).not.toMatch(/\dpx/);
    expect(HEAT_STYLE).toContain('.heat-empty{fill:var(--color-grid)}');
  });
});

describe('tarjeta de la cuadrícula sin extras', () => {
  it('sin extras no lleva conclusión, tabla ni marca de fuente', () => {
    expect(heatFigure('h3')).toBe(
      '<div class="rel-figure" data-testid="chart-figure"><div class="conclusion"><h3 id="heat-titulo">Tasa de paro por comunidad autónoma, en los últimos 12 trimestres</h3></div>' +
        '<div class="rel-chart" id="heat-grid" data-testid="heatmap-grid"><p>Cargando la tasa de paro…</p></div><div class="heat-leyenda" id="heat-leyenda"></div>' +
        '<div class="rel-avisos" id="heat-avisos" role="status" aria-live="polite"></div>' +
        '<p class="rel-source">Fuente: <a href="https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&amp;cid=1254736176918&amp;menu=ultiDatos&amp;idp=1254735976595">INE – Encuesta de Población Activa (EPA)</a>. Tasa de paro en %, ambos sexos y total de edades, por trimestre.</p></div>',
    );
    expect(heatFigure('h2', false)).toBe(heatFigure('h2'));
    expect(heatFigure('h2')).toBe(heatFigure('h3').replace('<h3 ', '<h2 ').replace('</h3>', '</h2>'));
  });
});

describe('script de la cuadrícula', () => {
  it('es el script autocontenido de sus funciones y su arranque', () => {
    expect(HEAT_SCRIPT).toBe(scriptOf(HEAT_FUNCTIONS, HEAT_BOOT));
  });
  it('arranca con su propio lector, que guarda el estado de la descarga en su variable', () => {
    expect(HEAT_BOOT).toBe(`var heatEstado=null;mountHeatmap(document,${HEAT_LOADER},window,function(){return heatEstado});`);
    expect(HEAT_LOADER).toBe("function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);heatEstado=r.headers.get('x-ipc-estado');return r.json()})}");
  });
  it('pide la consulta al propio sitio, dibuja 228 celdas con la leyenda y pinta el aviso de la cabecera', async () => {
    const data = paroCompararOf(await downloadParo({ url: 'u', fetcher: fakeEpaMcp().fetcher }));
    const nodes: Record<string, { innerHTML: string; clientWidth: number }> = { 'heat-grid': { innerHTML: '', clientWidth: 390 }, 'heat-leyenda': { innerHTML: '', clientWidth: 0 }, 'heat-avisos': { innerHTML: '', clientWidth: 0 } };
    const asked: string[] = [];
    const estado = JSON.stringify({ ultima_descarga: '2026-12-20', fallo: true, cambios: [] });
    const doc: HeatDoc = { getElementById: (id: string) => nodes[id] ?? null };
    const win: HeatWin = { addEventListener: () => undefined };
    const load = (u: string): Promise<unknown> => {
      asked.push(u);
      return Promise.resolve(data);
    };
    await mountHeatmap(doc, load, win, () => estado);
    expect(asked).toEqual(['comparar/paro-ccaa.json']);
    const html = nodes['heat-grid']?.innerHTML ?? '';
    expect(html.match(/data-testid="heatmap-cell"/g)).toHaveLength(228);
    expect(html.match(/data-testid="heatmap-row"/g)).toHaveLength(19);
    expect(html).not.toContain('data-testid="heatmap-legend"');
    const full = heatGrid(data, 1000);
    const n = full.periodos.length;
    expect(nodes['heat-leyenda']?.innerHTML).toBe(heatLegendSvg(heatFilter(full, full.filas.map((_, k) => k), n - 12, n - 1), 390));
    expect(nodes['heat-avisos']?.innerHTML).toContain('20/12/2026');
  });
});
