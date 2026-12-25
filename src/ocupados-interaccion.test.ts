import { describe, expect, it, vi } from 'vitest';
import { AREAS_STYLE } from './ocupados-page.js';
import { conectar, destinoTecla, detalleHtml, dibujar, indiceDe, totalCifra, xDe, type Elem, type Evento, type Fila } from './ocupados-view.js';

const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const fila = (periodo: string, a: number, i: number, c: number, s: number): Fila => ({ periodo, agricultura: a, industria: i, construccion: c, servicios: s });
const FILAS = [fila('2026-T1', 800, 3000, 1500, 17000), fila('2026-T2', 810.1, 3010.2, 1510.3, 17100.4), fila('2026-T3', 820, 3020, 1520, 17200.4)];

describe('detalle de un trimestre', () => {
  it('lleva el trimestre, 4 filas de sector con su cifra y la fila del total', () => {
    const html = detalleHtml(fila('2026-T2', 1, 2, 3, 4.5), NOMBRES);
    expect(html).toBe(
      '<div data-testid="detalle-trimestre"><div class="oc-det-tit" data-testid="grafico-ocupados-detalle-trimestre">T2 2026</div>' +
        '<div class="oc-det-fila" data-testid="grafico-ocupados-detalle-fila-sector"><span class="oc-det-nombre"><span class="oc-muestra oc-muestra-agricultura" aria-hidden="true"></span>Agricultura</span><span class="oc-det-valor" data-testid="grafico-ocupados-detalle-valor-agricultura"><span data-testid="detalle-valor-agricultura">1</span></span></div>' +
        '<div class="oc-det-fila" data-testid="grafico-ocupados-detalle-fila-sector"><span class="oc-det-nombre"><span class="oc-muestra oc-muestra-industria" aria-hidden="true"></span>Industria</span><span class="oc-det-valor" data-testid="grafico-ocupados-detalle-valor-industria"><span data-testid="detalle-valor-industria">2</span></span></div>' +
        '<div class="oc-det-fila" data-testid="grafico-ocupados-detalle-fila-sector"><span class="oc-det-nombre"><span class="oc-muestra oc-muestra-construccion" aria-hidden="true"></span>Construcción</span><span class="oc-det-valor" data-testid="grafico-ocupados-detalle-valor-construccion"><span data-testid="detalle-valor-construccion">3</span></span></div>' +
        '<div class="oc-det-fila" data-testid="grafico-ocupados-detalle-fila-sector"><span class="oc-det-nombre"><span class="oc-muestra oc-muestra-servicios" aria-hidden="true"></span>Servicios</span><span class="oc-det-valor" data-testid="grafico-ocupados-detalle-valor-servicios"><span data-testid="detalle-valor-servicios">4,5</span></span></div>' +
        '<div class="oc-det-fila oc-det-total" data-testid="grafico-ocupados-detalle-fila-total"><span>Total</span><span class="oc-det-valor" data-testid="grafico-ocupados-detalle-valor-total">10,5</span></div></div>',
    );
  });
  it('el total es la suma de las 4 cifras, sin restos de coma flotante', () => {
    expect(totalCifra(FILAS[1] as Fila)).toBe('22431');
    expect(totalCifra(fila('2026-T1', 0.1, 0.2, 0, 0))).toBe('0,3');
  });
});

describe('geometría y teclas', () => {
  it('xDe e indiceDe son inversas y se quedan dentro del rango', () => {
    expect(xDe(0, 3, 600)).toBe(56);
    expect(xDe(1, 3, 600)).toBe(276);
    expect(xDe(2, 3, 600)).toBe(496);
    expect(xDe(1, 1, 600)).toBe(496);
    expect(indiceDe(56, 3, 600)).toBe(0);
    expect(indiceDe(165, 3, 600)).toBe(0);
    expect(indiceDe(167, 3, 600)).toBe(1);
    expect(indiceDe(385, 3, 600)).toBe(1);
    expect(indiceDe(386, 3, 600)).toBe(2);
    expect(indiceDe(-100, 3, 600)).toBe(0);
    expect(indiceDe(9999, 3, 600)).toBe(2);
    expect(indiceDe(400, 1, 600)).toBe(0);
  });
  it('destinoTecla avanza de uno en uno y no se sale del rango', () => {
    expect(destinoTecla('ArrowRight', 1, 3)).toBe(2);
    expect(destinoTecla('ArrowRight', 2, 3)).toBe(2);
    expect(destinoTecla('ArrowLeft', 1, 3)).toBe(0);
    expect(destinoTecla('ArrowLeft', 0, 3)).toBe(0);
    expect(destinoTecla('ArrowRight', -1, 3)).toBe(1);
    expect(destinoTecla('ArrowLeft', -1, 3)).toBe(0);
    expect(destinoTecla('Home', 2, 3)).toBe(0);
    expect(destinoTecla('End', 0, 3)).toBe(2);
    expect(destinoTecla('a', 0, 3)).toBeUndefined();
    expect(destinoTecla(undefined, 0, 3)).toBeUndefined();
    expect(destinoTecla('toString', 0, 3)).toBeUndefined();
  });
});

type Oyente = (e: Evento) => void;
interface Falso extends Elem {
  attrs: Record<string, string>;
  oyentes: Record<string, Oyente>;
  hijos: Record<string, Falso | null>;
  cierra: Record<string, Falso | null>;
}
function falso(extra: Partial<Falso> = {}): Falso {
  const f: Falso = {
    hidden: true,
    innerHTML: '',
    offsetWidth: 100,
    clientWidth: 600,
    style: { left: '' },
    attrs: {},
    oyentes: {},
    hijos: {},
    cierra: {},
    setAttribute: (n, v) => {
      f.attrs[n] = v;
    },
    removeAttribute: (n) => {
      delete f.attrs[n];
    },
    getAttribute: (n) => f.attrs[n] ?? null,
    querySelector: (s) => f.hijos[s] ?? null,
    closest: (s) => f.cierra[s] ?? null,
    getBoundingClientRect: () => ({ left: 10, width: 600 }),
    addEventListener: (t, l) => {
      f.oyentes[t] = l;
    },
    ...extra,
  };
  return f;
}
function montaje(): { wrap: Falso; det: Falso; svg: Falso; guia: Falso; ocultar: () => void } {
  const det = falso();
  const guia = falso();
  const svg = falso({ attrs: { width: '600' } });
  const wrap = falso();
  wrap.hijos = { '#oc-detalle': det, svg, '.oc-guia': guia };
  const ocultar = conectar(wrap, FILAS, NOMBRES);
  return { wrap, det, svg, guia, ocultar };
}
const sobreSvg = (svg: Falso, clientX: number): Evento => ({ target: falso({ cierra: { svg } }), clientX });

describe('conectar: ratón y toque', () => {
  it('al mover el ratón sobre un trimestre muestra su detalle, centrado en su columna', () => {
    const { wrap, det, svg, guia } = montaje();
    wrap.oyentes.mousemove?.(sobreSvg(svg, 10 + 276));
    expect(det.hidden).toBe(false);
    expect(det.innerHTML).toBe(detalleHtml(FILAS[1] as Fila, NOMBRES));
    expect(det.style.left).toBe('226px');
    expect(guia.attrs).toEqual({ x1: '276', x2: '276', visibility: 'visible' });
  });
  it('el detalle no se sale del contenedor por ninguno de los dos lados', () => {
    const { wrap, det, svg } = montaje();
    wrap.oyentes.mousemove?.(sobreSvg(svg, 10 + 56));
    expect(det.style.left).toBe('6px');
    wrap.clientWidth = 520;
    wrap.oyentes.mousemove?.(sobreSvg(svg, 10 + 496));
    expect(det.style.left).toBe('420px');
    det.offsetWidth = 700;
    wrap.oyentes.mousemove?.(sobreSvg(svg, 10 + 496));
    expect(det.style.left).toBe('0px');
  });
  it('un toque (click) muestra el mismo detalle y el ancho del SVG escala la posición', () => {
    const { wrap, det, svg } = montaje();
    svg.getBoundingClientRect = () => ({ left: 0, width: 300 });
    wrap.oyentes.click?.(sobreSvg(svg, 248));
    expect(det.innerHTML).toBe(detalleHtml(FILAS[2] as Fila, NOMBRES));
  });
  it('fuera del SVG o sin posición no hace nada', () => {
    const { wrap, det, svg } = montaje();
    wrap.oyentes.mousemove?.({ target: falso(), clientX: 100 });
    wrap.oyentes.mousemove?.({ target: falso({ cierra: { svg } }) });
    expect(det.hidden).toBe(true);
  });
  it('al salir el ratón se oculta el detalle, la guía y el resalte', () => {
    const { wrap, det, svg, guia } = montaje();
    wrap.oyentes.mousemove?.(sobreSvg(svg, 100));
    wrap.setAttribute('data-resalta', 'servicios');
    wrap.oyentes.mouseleave?.({ target: wrap });
    expect(det.hidden).toBe(true);
    expect(guia.attrs.visibility).toBe('hidden');
    expect(wrap.attrs['data-resalta']).toBeUndefined();
  });
});

describe('conectar: teclado', () => {
  it('al entrar el foco muestra el primer trimestre y la flecha derecha pasa al siguiente', () => {
    const { wrap, det } = montaje();
    const prevent = vi.fn();
    const e: Evento = { target: wrap, key: 'ArrowRight', preventDefault: prevent };
    wrap.oyentes.focusin?.({ target: wrap });
    expect(det.innerHTML).toBe(detalleHtml(FILAS[0] as Fila, NOMBRES));
    wrap.oyentes.keydown?.(e);
    expect(det.innerHTML).toBe(detalleHtml(FILAS[1] as Fila, NOMBRES));
    expect(prevent).toHaveBeenCalledTimes(1);
    wrap.oyentes.keydown?.({ target: wrap, key: 'ArrowLeft' });
    expect(det.innerHTML).toBe(detalleHtml(FILAS[0] as Fila, NOMBRES));
  });
  it('en los extremos el detalle se queda en el mismo trimestre', () => {
    const { wrap, det } = montaje();
    wrap.oyentes.keydown?.({ target: wrap, key: 'End' });
    wrap.oyentes.keydown?.({ target: wrap, key: 'ArrowRight' });
    expect(det.innerHTML).toBe(detalleHtml(FILAS[2] as Fila, NOMBRES));
    wrap.oyentes.keydown?.({ target: wrap, key: 'Home' });
    wrap.oyentes.keydown?.({ target: wrap, key: 'ArrowLeft' });
    expect(det.innerHTML).toBe(detalleHtml(FILAS[0] as Fila, NOMBRES));
  });
  it('otras teclas no hacen nada y el foco que ya tiene detalle no lo cambia', () => {
    const { wrap, det } = montaje();
    const prevent = vi.fn();
    const e: Evento = { target: wrap, key: 'a', preventDefault: prevent };
    wrap.oyentes.keydown?.(e);
    expect(det.hidden).toBe(true);
    expect(prevent).not.toHaveBeenCalled();
    wrap.oyentes.keydown?.({ target: wrap, key: 'End' });
    wrap.oyentes.focusin?.({ target: wrap });
    expect(det.innerHTML).toBe(detalleHtml(FILAS[2] as Fila, NOMBRES));
    wrap.oyentes.keydown?.({ target: wrap, key: 'ArrowLeft' });
    expect(det.innerHTML).toBe(detalleHtml(FILAS[1] as Fila, NOMBRES));
  });
  it('al perder el foco se oculta el detalle', () => {
    const { wrap, det } = montaje();
    wrap.oyentes.focusin?.({ target: wrap });
    wrap.oyentes.focusout?.({ target: wrap });
    expect(det.hidden).toBe(true);
    wrap.oyentes.focusin?.({ target: wrap });
    expect(det.hidden).toBe(false);
  });
  it('sin guía en el SVG no falla al ocultar', () => {
    const { wrap, ocultar } = montaje();
    wrap.hijos['.oc-guia'] = null;
    expect(() => ocultar()).not.toThrow();
  });
});

describe('conectar: resalte del sector', () => {
  it('al pasar por un sector (área o leyenda) lo marca y al pasar por otro lugar lo quita', () => {
    const { wrap } = montaje();
    const sector = falso({ attrs: { 'data-sector-id': 'industria' } });
    wrap.oyentes.mouseover?.({ target: falso({ cierra: { '[data-sector-id]': sector } }) });
    expect(wrap.attrs['data-resalta']).toBe('industria');
    wrap.oyentes.mouseover?.({ target: falso() });
    expect(wrap.attrs['data-resalta']).toBeUndefined();
    wrap.oyentes.mouseover?.({ target: falso({ cierra: { '[data-sector-id]': falso() } }) });
    expect(wrap.attrs['data-resalta']).toBeUndefined();
  });
});

describe('dibujar con interacción', () => {
  it('conecta el contenedor y al cambiar el tamaño redibuja y oculta el detalle', () => {
    const { wrap, det, svg } = montaje();
    const caja = falso({ clientWidth: 600 });
    const porId: Record<string, Falso> = { 'oc-grafico': caja, 'oc-wrap': wrap };
    const doc = { getElementById: (id: string) => porId[id] ?? null };
    const oyentes: Record<string, () => void> = {};
    dibujar(doc as never, FILAS, NOMBRES, {
      addEventListener: (t, l) => {
        oyentes[t] = l;
      },
    });
    wrap.oyentes.mousemove?.(sobreSvg(svg, 100));
    expect(det.hidden).toBe(false);
    oyentes.resize?.();
    expect(det.hidden).toBe(true);
  });
});

describe('hoja', () => {
  it('trae las reglas del detalle, el resalte de cada sector y la atenuación visible', () => {
    for (const regla of ['.oc-detalle{position:absolute', '.oc-detalle[hidden]{display:none}', 'pointer-events:none', '.oc-wrap[data-resalta] .oc-g{opacity:var(--oc-atenuado)}', '--oc-atenuado:.3', '@media (prefers-reduced-motion:no-preference){.oc-g{transition:opacity .2s}}']) expect(AREAS_STYLE).toContain(regla);
    for (const id of ['agricultura', 'industria', 'construccion', 'servicios']) expect(AREAS_STYLE).toContain(`.oc-wrap[data-resalta=${id}] .oc-g-${id}`);
    const html = detalleHtml(FILAS[0] as Fila, NOMBRES);
    const clases = new Set([...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => String(m[1]).split(' ')));
    for (const c of ['oc-wrap', 'oc-ley', 'oc-guia', 'oc-g', ...clases]) expect(AREAS_STYLE).toMatch(new RegExp(`\\.${c}[{,: >\\[]`));
  });
});

describe('conectar: posición real del ratón y foco repetido', () => {
  it('resta el borde izquierdo del SVG en pantalla antes de buscar el trimestre', () => {
    const { wrap, det, svg } = montaje();
    svg.getBoundingClientRect = () => ({ left: 300, width: 600 });
    wrap.oyentes.mousemove?.(sobreSvg(svg, 300 + 56));
    expect(det.innerHTML).toBe(detalleHtml(FILAS[0] as Fila, NOMBRES));
  });
  it('si el foco vuelve con el primer trimestre ya mostrado, no lo vuelve a pintar', () => {
    const { wrap, det } = montaje();
    wrap.oyentes.focusin?.({ target: wrap });
    expect(det.innerHTML).toBe(detalleHtml(FILAS[0] as Fila, NOMBRES));
    det.innerHTML = 'sin tocar';
    wrap.oyentes.focusin?.({ target: wrap });
    expect(det.innerHTML).toBe('sin tocar');
  });
});
