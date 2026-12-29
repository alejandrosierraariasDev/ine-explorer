import { describe, expect, it } from 'vitest';
import { AREAS_STYLE } from './ocupados-page.js';
import { AREAS_FUNCTIONS, avisoUltimo, controlHtml, cuerpoHtml, esFila, graficoAreas, leyendaHtml, marco, tablaAreas, tramoHtml, type Fila } from './ocupados-view.js';

const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const fila = (periodo: string, a: number, i: number, c: number, s: number): Fila => ({ periodo, agricultura: a, industria: i, construccion: c, servicios: s });
const DOS = [fila('2026-T1', 1, 2, 3, 4), fila('2026-T2', 2, 2, 2, 4)];

const LEYENDA =
  '<li data-sector-id="agricultura" data-testid="grafico-ocupados-leyenda-agricultura"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-ley-in" data-testid="sector-conmutador"><button type="button" class="oc-ley-boton" data-boton="agricultura" data-testid="leyenda-entrada-agricultura" aria-pressed="true"><span class="oc-muestra oc-muestra-agricultura" aria-hidden="true"></span>Agricultura</button></span></span></li>' +
  '<li data-sector-id="industria" data-testid="grafico-ocupados-leyenda-industria"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-ley-in" data-testid="sector-conmutador"><button type="button" class="oc-ley-boton" data-boton="industria" data-testid="leyenda-entrada-industria" aria-pressed="true"><span class="oc-muestra oc-muestra-industria" aria-hidden="true"></span>Industria</button></span></span></li>' +
  '<li data-sector-id="construccion" data-testid="grafico-ocupados-leyenda-construccion"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-ley-in" data-testid="sector-conmutador"><button type="button" class="oc-ley-boton" data-boton="construccion" data-testid="leyenda-entrada-construccion" aria-pressed="true"><span class="oc-muestra oc-muestra-construccion" aria-hidden="true"></span>Construcción</button></span></span></li>' +
  '<li data-sector-id="servicios" data-testid="grafico-ocupados-leyenda-servicios"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-ley-in" data-testid="sector-conmutador"><button type="button" class="oc-ley-boton" data-boton="servicios" data-testid="leyenda-entrada-servicios" aria-pressed="true"><span class="oc-muestra oc-muestra-servicios" aria-hidden="true"></span>Servicios</button></span></span></li>';

const TABLA =
  '<table data-testid="ocupados-tabla"><caption>Ocupados por sector y trimestre, España (miles de personas)</caption>' +
  '<thead><tr><th scope="col">Trimestre</th><th scope="col">Agricultura</th><th scope="col">Industria</th><th scope="col">Construcción</th><th scope="col">Servicios</th></tr></thead>' +
  '<tbody><tr data-periodo="2026-T1"><th scope="row">T1 2026</th><td data-testid="tabla-celda-agricultura">1</td><td data-testid="tabla-celda-industria">2</td><td data-testid="tabla-celda-construccion">3</td><td data-testid="tabla-celda-servicios">4</td></tr>' +
  '<tr data-periodo="2026-T2"><th scope="row">T2 2026</th><td data-testid="tabla-celda-agricultura">2</td><td data-testid="tabla-celda-industria">2</td><td data-testid="tabla-celda-construccion">2</td><td data-testid="tabla-celda-servicios">4</td></tr></tbody></table>';

const rejilla = (y: string, t: string): string => `<line class="oc-grid" x1="56" x2="496" y1="${y}" y2="${y}"/><text class="oc-axis oc-axis-y" data-testid="eje-y-etiqueta" x="48" y="${y}">${t}</text>`;
const area = (id: string, nombre: string, d: string): string =>
  `<g class="oc-g oc-g-${id}" data-sector-id="${id}" data-testid="grafico-ocupados-area-${id}"><g data-testid="area-${id}"><path class="oc-area oc-area-${id}" data-testid="relaciones-area" data-sector="${nombre}" d="${d}"></path></g></g>`;
const nombre = (y: string, n: string): string => `<text class="oc-nombre" x="504" y="${y}">${n}</text>`;

describe('graficoAreas: salida exacta', () => {
  it('rejilla, eje X, áreas apiladas y nombres en el centro de cada banda', () => {
    expect(graficoAreas(DOS, 600, NOMBRES)).toBe(
      '<svg class="oc-svg" viewBox="0 0 600 330" width="600" height="330" role="img" tabindex="0" aria-label="Ocupados por sector en España por trimestre, en miles de personas, áreas apiladas" aria-describedby="oc-frase">' +
        '<g data-testid="eje-x-etiqueta"><g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre"><text class="oc-axis oc-axis-x" data-testid="chart-x-tick" x="56" y="322">2026T1</text></g></g></g><g data-testid="eje-x-etiqueta"><g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre"><text class="oc-axis oc-axis-x" data-testid="chart-x-tick" x="496" y="322">2026T2</text></g></g></g>' +
        rejilla('298', '0') +
        rejilla('241.6', '2') +
        rejilla('185.2', '4') +
        rejilla('128.8', '6') +
        rejilla('72.4', '8') +
        rejilla('16', '10') +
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
      '<div data-testid="grafico-ocupados-conclusion"><div data-testid="conclusion-ocupados-sector"><div data-testid="conclusion-relaciones"><p class="oc-conclusion" id="oc-frase" data-testid="ocupados-conclusion">En el T2 2026, los servicios concentran el 40,0 % de los ocupados en España.</p></div></div></div>' +
        `<div class="oc-wrap" id="oc-wrap" data-testid="grafico-ocupados">${controlHtml('miles')}<div class="oc-zona" data-testid="grafico-ocupados-sector"><div class="oc-chart" data-testid="chart"><div class="oc-arrastre" id="oc-arrastre" data-testid="grafico-relaciones"><div class="oc-grafico" id="oc-grafico" data-testid="relaciones-areas-grafico"></div>` +
        '<div class="oc-pista" id="oc-pista" data-testid="tramo-zona" aria-hidden="true"><div class="oc-pista-in" data-testid="range-brush"><span class="oc-pista-sel" id="oc-pista-sel"></span></div></div></div>' +
        '<p class="oc-pista-texto">Arrastra sobre el gráfico para elegir un tramo de trimestres, o usa «Desde» y «Hasta».</p></div>' +
        '<div class="oc-detalle" id="oc-detalle" role="status" data-testid="grafico-ocupados-detalle" hidden></div></div>' +
        `<div data-testid="leyenda-relaciones"><ul class="oc-leyenda" aria-label="Leyenda: sectores" data-testid="leyenda-ocupados-sector">${LEYENDA}</ul></div></div>` +
        `${tramoHtml(DOS)}` +
        '<div data-testid="grafico-ocupados-fuente"><div data-testid="fuente-ocupados-sector"><div data-testid="fuente-relaciones"><p class="oc-fuente" data-testid="ocupados-fuente">Fuente: <a href="https://www.ine.es/">INE – Encuesta de Población Activa (EPA)</a>. Ocupados por sector, España, un dato por trimestre.</p></div></div></div>' +
        `<div data-testid="tabla-relaciones"><div class="oc-tabla" role="region" aria-label="Tabla de ocupados por sector" tabindex="0" data-testid="grafico-ocupados-tabla"><div id="oc-tabla-datos" data-testid="tabla-ocupados-sector">${TABLA}</div></div></div>`,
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

describe('graficoAreas: tres trimestres de tamaños muy distintos, salida exacta', () => {
  it('la escala Y llega al mayor total, las columnas se reparten el ancho y sin sitio no hay nombres', () => {
    const filas = [fila('2026-T1', 1, 1, 1, 1), fila('2026-T2', 800, 3000, 1500, 17000), fila('2026-T3', 800, 3000, 1500, 17000)];
    expect(graficoAreas(filas, 300, ['A', 'B', 'C', 'D'])).toBe(
      '<svg class="oc-svg" viewBox="0 0 300 240" width="300" height="240" role="img" tabindex="0" aria-label="Ocupados por sector en España por trimestre, en miles de personas, áreas apiladas" aria-describedby="oc-frase"><g data-testid="eje-x-etiqueta"><g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre"><text class="oc-axis oc-axis-x" data-testid="chart-x-tick" x="56" y="232">2026T1</text></g></g></g><g data-testid="eje-x-etiqueta"><g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre"><text class="oc-axis oc-axis-x" data-testid="chart-x-tick" x="174" y="232">2026T2</text></g></g></g><g data-testid="eje-x-etiqueta"><g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre"><text class="oc-axis oc-axis-x" data-testid="chart-x-tick" x="292" y="232">2026T3</text></g></g></g><line class="oc-grid" x1="56" x2="292" y1="208" y2="208"/><text class="oc-axis oc-axis-y" data-testid="eje-y-etiqueta" x="48" y="208">0</text><line class="oc-grid" x1="56" x2="292" y1="169.6" y2="169.6"/><text class="oc-axis oc-axis-y" data-testid="eje-y-etiqueta" x="48" y="169.6">5.000</text><line class="oc-grid" x1="56" x2="292" y1="131.2" y2="131.2"/><text class="oc-axis oc-axis-y" data-testid="eje-y-etiqueta" x="48" y="131.2">10.000</text><line class="oc-grid" x1="56" x2="292" y1="92.8" y2="92.8"/><text class="oc-axis oc-axis-y" data-testid="eje-y-etiqueta" x="48" y="92.8">15.000</text><line class="oc-grid" x1="56" x2="292" y1="54.4" y2="54.4"/><text class="oc-axis oc-axis-y" data-testid="eje-y-etiqueta" x="48" y="54.4">20.000</text><line class="oc-grid" x1="56" x2="292" y1="16" y2="16"/><text class="oc-axis oc-axis-y" data-testid="eje-y-etiqueta" x="48" y="16">25.000</text><g class="oc-g oc-g-agricultura" data-sector-id="agricultura" data-testid="grafico-ocupados-area-agricultura"><g data-testid="area-agricultura"><path class="oc-area oc-area-agricultura" data-testid="relaciones-area" data-sector="A" d="M56,208 L174,201.9 L292,201.9 L292,208 L174,208 L56,208 Z"></path></g></g><g class="oc-g oc-g-industria" data-sector-id="industria" data-testid="grafico-ocupados-area-industria"><g data-testid="area-industria"><path class="oc-area oc-area-industria" data-testid="relaciones-area" data-sector="B" d="M56,208 L174,178.8 L292,178.8 L292,201.9 L174,201.9 L56,208 Z"></path></g></g><g class="oc-g oc-g-construccion" data-sector-id="construccion" data-testid="grafico-ocupados-area-construccion"><g data-testid="area-construccion"><path class="oc-area oc-area-construccion" data-testid="relaciones-area" data-sector="C" d="M56,208 L174,167.3 L292,167.3 L292,178.8 L174,178.8 L56,208 Z"></path></g></g><g class="oc-g oc-g-servicios" data-sector-id="servicios" data-testid="grafico-ocupados-area-servicios"><g data-testid="area-servicios"><path class="oc-area oc-area-servicios" data-testid="relaciones-area" data-sector="D" d="M56,208 L174,36.7 L292,36.7 L292,167.3 L174,167.3 L56,208 Z"></path></g></g><line class="oc-guia" x1="0" x2="0" y1="16" y2="208" visibility="hidden"/></svg>',
    );
  });
});

describe('script y hoja de la sección', () => {
  it('el script publica todas las funciones de la sección, en orden', () => {
    expect(AREAS_FUNCTIONS.map((f) => f.name)).toEqual(['ids', 'repartir', 'vistaFila', 'vista', 'valorTexto', 'unidadNombre', 'controlHtml', 'alternar', 'pulsar', 'marcarControles', 'esFila', 'filasDe', 'trimestre', 'cifra', 'total', 'pesoServicios', 'conclusionAreas', 'apilar', 'marco', 'milesTexto', 'etiquetasX', 'n1', 'ticksY', 'ticksDe', 'etiquetaY', 'avisoUltimo', 'graficoAreas', 'conAnimacion', 'totalCifra', 'detalleHtml', 'xDe', 'indiceDe', 'destinoTecla', 'moverGuia', 'conectar', 'leyendaHtml', 'celdaCabecera', 'celda', 'filaTabla', 'tablaAreas', 'enlaceFuente', 'fuenteHtml', 'avisoHtml', 'cuerpoHtml', 'dibujar', 'cargarOcupados', 'esperarEn', 'cargarConReintento', 'enRelaciones', 'cuerpoCargando', 'selectorHtml', 'urlTerritorio', 'pintarOcupados', 'periodoAreasHtml', 'ponerPeriodoAreas', 'mostrarOcupados', 'bloquearPeriodo', 'corregirPeriodo', 'montarAreas', 'trimestreEje', 'recorte', 'tramoEntre', 'normalizarTramo', 'moverAsa', 'pasoTecla', 'pistaEstilo', 'fijarAsa', 'asaHtml', 'tramoHtml', 'resetHtml', 'marcarAsas', 'actualizarTramo', 'indiceEnGrafico', 'arrastrar', 'arrastrarAsas', 'conectarTramo', 'consulta', 'valido', 'guardar', 'leerFiltros', 'guardarFiltros', 'aniosAreas', 'tramoDeAnio', 'anioDeTramo', 'periodoDeTramo', 'tramoDePeriodo', 'periodoValido', 'ocultosDeSerie', 'serieDe', 'estadoInicial', 'aplicarInicio']);
  });
  it('la tarjeta de la sección tiene fondo de superficie, borde fino y relleno', () => {
    expect(AREAS_STYLE).toContain('.oc-card{display:grid;gap:var(--space-4);min-width:0;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4)}.oc-section h2{');
  });
  it('el cuerpo del bloque (aviso de carga, datos o aviso de error) reparte sus piezas con el mismo hueco que el bloque', () => {
    expect(AREAS_STYLE).toContain('.oc-cuerpo{display:grid;gap:var(--space-4);min-width:0}.oc-cuerpo>*{margin:var(--space-0);min-width:0}.oc-aviso{max-width:var(--oc-measure)}');
  });
});
