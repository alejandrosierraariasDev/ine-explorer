import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { montarPiramide, pirEsperar, pirError, pirFila, pirHtml, pirLado, pirLeyenda, type PirDoc, type PirObservador, type PirWin } from './piramide-view.js';
import type { Piramide } from './piramide.js';

const datos: Piramide = {
  territorio: 'España',
  unidad: 'personas',
  fuente: 'INE – Tabla',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios: [2002, 2024],
  grupos: [
    { grupo: '0-4', hombres: [100, 50], mujeres: [90, 40] },
    { grupo: '100+', hombres: [10, 20], mujeres: [12, 200] },
  ],
};

const LADO_H =
  '<div class="pir-lado pir-izq">' +
  '<span class="pir-contorno" data-testid="pyramid-bar" data-sexo="hombres" data-anio="2002" style="width:50.000%"></span>' +
  '<span class="pir-barra" data-testid="pyramid-bar" data-sexo="hombres" data-anio="2024" style="width:25.000%" role="img" aria-label="Hombres, 0-4: 50 personas"></span></div>';
const LADO_M =
  '<div class="pir-lado pir-der">' +
  '<span class="pir-contorno" data-testid="pyramid-bar" data-sexo="mujeres" data-anio="2002" style="width:45.000%"></span>' +
  '<span class="pir-barra" data-testid="pyramid-bar" data-sexo="mujeres" data-anio="2024" style="width:20.000%" role="img" aria-label="Mujeres, 0-4: 40 personas"></span></div>';
const FILA_0 = `<div class="pir-fila" tabindex="-1" role="group" aria-label="Grupo de edad 0-4" data-testid="piramide-grupo-0-4" data-grupo="0-4" data-h0="100" data-m0="90" data-h1="50" data-m1="40">${LADO_H} <span class="pir-edad" data-testid="piramide-etiqueta-edad">0-4</span> ${LADO_M}</div>`;
const FILA_100 =
  '<div class="pir-fila" tabindex="-1" role="group" aria-label="Grupo de edad 100+" data-testid="piramide-grupo-100+" data-grupo="100+" data-h0="10" data-m0="12" data-h1="20" data-m1="200">' +
  '<div class="pir-lado pir-izq"><span class="pir-contorno" data-testid="pyramid-bar" data-sexo="hombres" data-anio="2002" style="width:5.000%"></span>' +
  '<span class="pir-barra" data-testid="pyramid-bar" data-sexo="hombres" data-anio="2024" style="width:10.000%" role="img" aria-label="Hombres, 100+: 20 personas"></span></div> ' +
  '<span class="pir-edad" data-testid="piramide-etiqueta-edad">100+</span> ' +
  '<div class="pir-lado pir-der"><span class="pir-contorno" data-testid="pyramid-bar" data-sexo="mujeres" data-anio="2002" style="width:6.000%"></span>' +
  '<span class="pir-barra" data-testid="pyramid-bar" data-sexo="mujeres" data-anio="2024" style="width:100.000%" role="img" aria-label="Mujeres, 100+: 200 personas"></span></div>' +
  '</div>';
const LEYENDA =
  '<ul class="pir-leyenda" data-testid="pyramid-legend">' +
  '<li class="pir-entrada" data-testid="piramide-leyenda-entrada"><span class="pir-marca pir-marca-barra" data-testid="piramide-leyenda-marca-barra"></span>2024</li> ' +
  '<li class="pir-entrada" data-testid="piramide-leyenda-entrada"><span class="pir-marca pir-marca-contorno" data-testid="piramide-leyenda-marca-contorno"></span>2002</li></ul>';
const LADOS = '<div class="pir-lados" aria-hidden="true"><span class="pir-izq">Hombres</span> <span></span> <span class="pir-der">Mujeres</span></div>';
const CONTROLES =
  '<div class="pir-controles" role="group" aria-label="Elegir territorio y años" data-testid="filtros-piramide">' +
  '<label class="pir-campo" data-testid="filtro-cambio-piramide">Territorio<select class="pir-select" data-testid="filtro-territorio"><option value="espana" selected>España</option></select></label>' +
  '<label class="pir-campo">Año de inicio<select class="pir-select" data-testid="filtro-tramo"><option value="2002" selected>2002</option><option value="2024" disabled>2024</option></select></label>' +
  '<label class="pir-campo">Año final<select class="pir-select" data-testid="filtro-periodo"><option value="2002" disabled>2002</option><option value="2024" selected>2024</option></select></label></div>';
const enDom = (h: string): string => h.replace(/ (selected|disabled)>/g, ' $1="">').replace(/width:([\d.]+)%/g, (_m, n: string) => `width: ${String(Number(n))}%;`);
const html = (notas: string, montada = false): string =>
  (montada ? enDom : (h: string) => h)(htmlBase(notas)).replace(montada ? 'class="pir-fila" tabindex="-1" role="group" aria-label="Grupo de edad 100+"' : '\u0000', 'class="pir-fila" tabindex="0" role="group" aria-label="Grupo de edad 100+"');
const htmlBase = (notas: string): string =>
  '<div class="oc-bloque pir-bloque" data-testid="piramide-bloque">' + CONTROLES + '<div class="pir-datos" data-testid="piramide-datos">' +
  '<div data-testid="pyramid-chart"><h3>Población por sexo y edad, España, 2002 y 2024</h3>' +
  '<p class="oc-sub">Personas por grupo de edad de 5 años: 2024 en barras y 2002 como contorno.</p>' +
  '<div data-testid="population-pyramid" role="figure" aria-label="Pirámide de población de España: 2024 en barras y 2002 como contorno" data-anio1="2002" data-anio2="2024">' +
  '<div class="pir-detalle" data-testid="piramide-detalle" role="status" aria-live="polite"></div>' +
  `<div class="pir" data-testid="piramide">${LADOS} ${FILA_100} ${FILA_0} ${LEYENDA}</div></div></div>${notas}` +
  '<p class="pir-conclusion" data-testid="pyramid-conclusion">En España, en 2024 el grupo más poblado es 100+, frente a 0-4 en 2002.</p>' +
  '<p class="pir-fuente" data-testid="pyramid-source">Fuente: INE, <a href="https://www.ine.es/t">Estadística Continua de Población</a>.</p>' +
  '<div class="pir-tabla-caja"><table class="pir-tabla" data-testid="pyramid-table">' +
  '<caption>Población por grupo de edad y sexo, España, 2002 y 2024</caption>' +
  '<thead><tr><th scope="col">Grupo de edad</th><th scope="col">Hombres 2002</th><th scope="col">Mujeres 2002</th><th scope="col">Hombres 2024</th><th scope="col">Mujeres 2024</th></tr></thead>' +
  '<tbody><tr><th scope="row">0-4</th><td>100</td><td>90</td><td>50</td><td>40</td></tr><tr><th scope="row">100+</th><td>10</td><td>12</td><td>20</td><td>200</td></tr></tbody></table></div></div></div>';
const ERROR = '<div class="pir-error" data-testid="mensaje-error"><p class="pir-aviso notice" role="status" data-testid="data-warning">No se han podido cargar los datos de población.</p></div>';

describe('marcado exacto de la pirámide', () => {
  it('cada lado lleva su clase, sus marcas de prueba, sus anchos y su etiqueta accesible', () => {
    expect(pirLado({ grupo: '0-4', valores: [100, 50] }, { sexo: 'hombres', max: 200, clase: 'pir-izq', anios: [2002, 2024] })).toBe(LADO_H);
    expect(pirLado({ grupo: '0-4', valores: [90, 40] }, { sexo: 'mujeres', max: 200, clase: 'pir-der', anios: [2002, 2024] })).toBe(LADO_M);
  });
  it('la fila: hombres, etiqueta y mujeres', () => {
    expect(pirFila(datos.grupos[0] as Piramide['grupos'][number], 200, [2002, 2024])).toBe(FILA_0);
  });
  it('la leyenda: el último año con barra y el primero con contorno', () => {
    expect(pirLeyenda([2002, 2024])).toBe(LEYENDA);
  });
  it('el bloque: título, entradilla, títulos de lado, filas de la edad mayor a la menor, leyenda, avisos y fuente', () => {
    expect(pirHtml(datos, [])).toBe(html(''));
    expect(pirHtml(datos, ['uno', 'dos'])).toBe(html('<div data-testid="notice-last-good"><p class="pir-aviso notice" role="status" data-testid="data-warning">uno</p></div><div data-testid="notice-last-good"><p class="pir-aviso notice" role="status" data-testid="data-warning">dos</p></div>'));
    expect(datos.grupos.map((g) => g.grupo)).toEqual(['0-4', '100+']);
  });
  it('el aviso de error', () => {
    expect(pirError()).toBe(ERROR);
  });
});

function fakeWin(): { win: PirWin; opciones: () => unknown } {
  let opts: unknown;
  class Obs implements PirObservador {
    observe(_t: unknown, o: { childList: boolean; subtree: boolean }): void {
      opts = o;
    }
    disconnect(): void {
      opts = 'fuera';
    }
  }
  return { win: { MutationObserver: Obs }, opciones: () => opts };
}

describe('montaje exacto', () => {
  const piezas = { estilo: '<style>.pir{}</style>', url: '/d.json', territorios: [{ nombre: 'España', slug: 'espana' }] };
  const montar = (): { dom: JSDOM; doc: PirDoc } => {
    const dom = new JSDOM('<head><title>t</title></head><body><div id="relaciones-piramide"><p>antes</p></div></body>');
    return { dom, doc: dom.window.document };
  };
  it('añade la hoja al final de la cabecera y el bloque al final de su hueco', async () => {
    const { dom, doc } = montar();
    await montarPiramide(doc, piezas, () => Promise.resolve({ datos, estado: null }), fakeWin().win);
    expect(dom.window.document.head.innerHTML).toBe('<title>t</title><style>.pir{}</style>');
    expect(dom.window.document.querySelector('#relaciones-piramide')?.innerHTML).toBe(`<p>antes</p>${html('', true)}`);
  });
  it('con el fallo marcado añade el aviso; si la carga falla, solo el error', async () => {
    const a = montar();
    await montarPiramide(a.doc, piezas, () => Promise.resolve({ datos, estado: JSON.stringify({ ultima_descarga: '2026-01-02', fallo: true }) }), fakeWin().win);
    expect(a.dom.window.document.querySelector('#relaciones-piramide')?.innerHTML).toBe(
      `<p>antes</p>${html('<div data-testid="notice-last-good"><p class="pir-aviso notice" role="status" data-testid="data-warning">Mostrando el último dato disponible del 02/01/2026: no se pudo actualizar desde el INE</p></div>', true)}`,
    );
    const b = montar();
    await montarPiramide(b.doc, piezas, () => Promise.reject(new Error('x')), fakeWin().win);
    expect(b.dom.window.document.querySelector('#relaciones-piramide')?.innerHTML).toBe(`<p>antes</p>${ERROR}`);
  });
  it('espera observando todo el árbol del documento', () => {
    const dom = new JSDOM('<body></body>');
    const f = fakeWin();
    void pirEsperar(dom.window.document, f.win);
    expect(f.opciones()).toEqual({ childList: true, subtree: true });
  });
});
