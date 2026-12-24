import { describe, expect, it } from 'vitest';
import { avisoUltimo, cuerpoHtml, esFila, graficoAreas, leyendaHtml, marco, tablaAreas, type Fila } from './ocupados-view.js';

const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const fila = (periodo: string, a: number, i: number, c: number, s: number): Fila => ({ periodo, agricultura: a, industria: i, construccion: c, servicios: s });
const DOS = [fila('2026-T1', 1, 2, 3, 4), fila('2026-T2', 2, 2, 2, 4)];

const LEYENDA =
  '<li data-sector-id="agricultura" data-testid="grafico-ocupados-leyenda-agricultura"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-muestra oc-muestra-agricultura" aria-hidden="true"></span>Agricultura</span></li>' +
  '<li data-sector-id="industria" data-testid="grafico-ocupados-leyenda-industria"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-muestra oc-muestra-industria" aria-hidden="true"></span>Industria</span></li>' +
  '<li data-sector-id="construccion" data-testid="grafico-ocupados-leyenda-construccion"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-muestra oc-muestra-construccion" aria-hidden="true"></span>Construcción</span></li>' +
  '<li data-sector-id="servicios" data-testid="grafico-ocupados-leyenda-servicios"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-muestra oc-muestra-servicios" aria-hidden="true"></span>Servicios</span></li>';

const TABLA =
  '<table data-testid="relaciones-tabla"><caption>Ocupados por sector y trimestre, España (miles de personas)</caption>' +
  '<thead><tr><th scope="col">Trimestre</th><th scope="col">Agricultura</th><th scope="col">Industria</th><th scope="col">Construcción</th><th scope="col">Servicios</th></tr></thead>' +
  '<tbody><tr data-periodo="2026-T1"><th scope="row">T1 2026</th><td>1</td><td>2</td><td>3</td><td>4</td></tr>' +
  '<tr data-periodo="2026-T2"><th scope="row">T2 2026</th><td>2</td><td>2</td><td>2</td><td>4</td></tr></tbody></table>';

const rejilla = (y: string, t: string): string => `<line class="oc-grid" x1="56" x2="496" y1="${y}" y2="${y}"/><text class="oc-axis oc-axis-y" x="48" y="${y}">${t}</text>`;
const area = (id: string, nombre: string, d: string): string =>
  `<g class="oc-g oc-g-${id}" data-sector-id="${id}" data-testid="grafico-ocupados-area-${id}"><path class="oc-area oc-area-${id}" data-testid="relaciones-area" data-sector="${nombre}" d="${d}"></path></g>`;
const nombre = (y: string, n: string): string => `<text class="oc-nombre" x="504" y="${y}">${n}</text>`;

describe('graficoAreas: salida exacta', () => {
  it('rejilla, eje X, áreas apiladas y nombres en el centro de cada banda', () => {
    expect(graficoAreas(DOS, 600, NOMBRES)).toBe(
      '<svg class="oc-svg" viewBox="0 0 600 330" width="600" height="330" role="img" tabindex="0" aria-label="Ocupados por sector en España por trimestre, en miles de personas, áreas apiladas" aria-describedby="oc-frase">' +
        rejilla('298', '0') +
        rejilla('241.6', '2') +
        rejilla('185.2', '4') +
        rejilla('128.8', '6') +
        rejilla('72.4', '8') +
        rejilla('16', '10') +
        '<text class="oc-axis oc-axis-x" data-testid="grafico-ocupados-eje-trimestre" x="56" y="322">T1 2026</text><text class="oc-axis oc-axis-x" data-testid="grafico-ocupados-eje-trimestre" x="496" y="322">T2 2026</text>' +
        area('agricultura', 'Agricultura', 'M56,269.8 L496,241.6 L496,298 L56,298 Z') +
        area('industria', 'Industria', 'M56,213.4 L496,185.2 L496,241.6 L56,269.8 Z') +
        area('construccion', 'Construcción', 'M56,128.8 L496,128.8 L496,185.2 L56,213.4 Z') +
        area('servicios', 'Servicios', 'M56,16 L496,16 L496,128.8 L56,128.8 Z') +
        '<line class="oc-guia" x1="0" x2="0" y1="16" y2="298" visibility="hidden"/>' +
        nombre('269.8', 'Agricultura') +
        nombre('213.4', 'Industria') +
        nombre('157', 'Construcción') +
        nombre('72.4', 'Servicios') +
        '</svg>',
    );
  });
  it('los nombres junto al área aparecen desde 520 px', () => {
    expect(graficoAreas(DOS, 520, NOMBRES)).toContain('class="oc-nombre"');
    expect(graficoAreas(DOS, 519, NOMBRES)).not.toContain('class="oc-nombre"');
    expect(marco(520).nombres).toBe(true);
    expect(marco(519).nombres).toBe(false);
  });
});

describe('leyenda, tabla y cuerpo: salida exacta', () => {
  it('leyenda y tabla', () => {
    expect(leyendaHtml(NOMBRES)).toBe(LEYENDA);
    expect(tablaAreas(DOS, NOMBRES)).toBe(TABLA);
  });
  it('cuerpo en orden: frase, gráfico, leyenda, fuente y tabla', () => {
    expect(cuerpoHtml(DOS, {}, NOMBRES, null)).toBe(
      '<div data-testid="grafico-ocupados-conclusion"><p class="oc-conclusion" id="oc-frase" data-testid="relaciones-conclusion">En el T2 2026, los servicios concentran el 40,0 % de los ocupados en España.</p></div>' +
        '<div class="oc-wrap" id="oc-wrap" data-testid="grafico-ocupados"><div class="oc-grafico" id="oc-grafico" data-testid="relaciones-areas-grafico"></div>' +
        '<div class="oc-detalle" id="oc-detalle" role="status" data-testid="grafico-ocupados-detalle" hidden></div>' +
        `<ul class="oc-leyenda" aria-label="Leyenda: sectores">${LEYENDA}</ul></div>` +
        '<div data-testid="grafico-ocupados-fuente"><p class="oc-fuente" data-testid="relaciones-fuente">Fuente: <a href="https://www.ine.es/">INE – Encuesta de Población Activa (EPA)</a>. Ocupados por sector, España, miles de personas, un dato por trimestre.</p></div>' +
        `<div class="oc-tabla" role="region" aria-label="Tabla de ocupados por sector" tabindex="0" data-testid="grafico-ocupados-tabla">${TABLA}</div>`,
    );
  });
});

describe('entradas límite', () => {
  it('esFila solo acepta objetos, no funciones con las mismas propiedades', () => {
    expect(esFila(Object.assign(() => 0, fila('2026-T1', 1, 2, 3, 4)))).toBe(false);
  });
  it('avisoUltimo exige el día completo AAAA-MM-DD, sin nada antes ni después', () => {
    const f = (dia: string): string => avisoUltimo(JSON.stringify({ ultima_descarga: dia, fallo: true }));
    expect(f('x2026-12-18')).toBe('');
    expect(f('2026-12-18x')).toBe('');
    expect(f('2026-12-18')).toContain('del 18/12/2026:');
  });
});
