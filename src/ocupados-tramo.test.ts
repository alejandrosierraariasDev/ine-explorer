// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AREAS_STYLE } from './ocupados-page.js';
import {
  actualizarTramo,
  asaHtml,
  conAnimacion,
  cuerpoHtml,
  dibujar,
  fijarAsa,
  indiceEnGrafico,
  marcarAsas,
  moverAsa,
  normalizarTramo,
  pasoTecla,
  pistaEstilo,
  recorte,
  resetHtml,
  tramoEntre,
  tramoHtml,
  trimestreEje,
  xDe as xSvg,
  type Elem,
  type Fila,
} from './ocupados-view.js';

// FACT-75: selección de un tramo de trimestres con ratón, dedo y teclado.
const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const FILAS: Fila[] = Array.from({ length: 12 }, (_, k) => ({
  periodo: `${2021 + Math.floor(k / 4)}-T${(k % 4) + 1}`,
  agricultura: 800 + k,
  industria: 3000 + k,
  construccion: 1500 + k,
  servicios: 17000 + k,
}));

describe('funciones del tramo', () => {
  it('el eje escribe el trimestre como AAAATn', () => {
    expect(trimestreEje('2022-T1')).toBe('2022T1');
  });
  it('recorte incluye los dos extremos y sin tramo devuelve todo', () => {
    expect(recorte(FILAS, [4, 11]).map((r) => r.periodo)).toEqual(['2022-T1', '2022-T2', '2022-T3', '2022-T4', '2023-T1', '2023-T2', '2023-T3', '2023-T4']);
    expect(recorte(FILAS, null)).toBe(FILAS);
    expect(recorte(FILAS)).toBe(FILAS);
  });
  it('tramoEntre ordena los extremos y los mantiene dentro de la serie', () => {
    expect(tramoEntre(5, 2, 12)).toEqual([2, 5]);
    expect(tramoEntre(2, 5, 12)).toEqual([2, 5]);
    expect(tramoEntre(-3, 40, 12)).toEqual([0, 11]);
  });
  it('un tramo que abarca toda la serie no es tramo', () => {
    expect(normalizarTramo([0, 11], 12)).toBeNull();
    expect(normalizarTramo([1, 11], 12)).toEqual([1, 11]);
    expect(normalizarTramo([0, 10], 12)).toEqual([0, 10]);
  });
  it('moverAsa mueve un trimestre sin cruzar el otro extremo ni salirse', () => {
    expect(moverAsa([2, 6], 'ini', 1, 12)).toEqual([3, 6]);
    expect(moverAsa([2, 6], 'ini', -1, 12)).toEqual([1, 6]);
    expect(moverAsa([0, 6], 'ini', -1, 12)).toEqual([0, 6]);
    expect(moverAsa([5, 6], 'ini', 1, 12)).toEqual([5, 6]);
    expect(moverAsa([2, 6], 'fin', 1, 12)).toEqual([2, 7]);
    expect(moverAsa([2, 6], 'fin', -1, 12)).toEqual([2, 5]);
    expect(moverAsa([2, 3], 'fin', -1, 12)).toEqual([2, 3]);
    expect(moverAsa([2, 11], 'fin', 1, 12)).toEqual([2, 11]);
  });
  it('pasoTecla: derecha y arriba suben, izquierda y abajo bajan, el resto nada', () => {
    expect(['ArrowRight', 'ArrowUp'].map(pasoTecla)).toEqual([1, 1]);
    expect(['ArrowLeft', 'ArrowDown'].map(pasoTecla)).toEqual([-1, -1]);
    expect(pasoTecla('a')).toBeUndefined();
    expect(pasoTecla(undefined)).toBeUndefined();
  });
});

describe('funciones del tramo: extremos y zona', () => {
  it('fijarAsa pone un extremo en un trimestre sin cruzar el otro ni salirse', () => {
    expect(fijarAsa([2, 6], 'ini', 4, 12)).toEqual([4, 6]);
    expect(fijarAsa([2, 6], 'ini', 6, 12)).toEqual([5, 6]);
    expect(fijarAsa([2, 6], 'ini', -3, 12)).toEqual([0, 6]);
    expect(fijarAsa([2, 6], 'fin', 9, 12)).toEqual([2, 9]);
    expect(fijarAsa([2, 6], 'fin', 2, 12)).toEqual([2, 3]);
    expect(fijarAsa([2, 6], 'fin', 40, 12)).toEqual([2, 11]);
  });
  it('indiceEnGrafico usa la escala del eje del SVG y sin SVG da -1', () => {
    const svg = { getBoundingClientRect: () => ({ left: 10, width: 450 }), getAttribute: () => '900' } as unknown as Elem;
    const sup = { querySelector: () => svg } as unknown as Elem;
    expect(indiceEnGrafico(sup, 10 + xSvg(4, 12, 900) / 2, 12)).toBe(4);
    expect(indiceEnGrafico(sup, 10 + xSvg(11, 12, 900) / 2, 12)).toBe(11);
    const plano = { getBoundingClientRect: () => ({ left: 0, width: 0 }), getAttribute: () => '900' } as unknown as Elem;
    expect(indiceEnGrafico({ querySelector: () => plano } as unknown as Elem, xSvg(3, 12, 900), 12)).toBe(3);
    expect(indiceEnGrafico({ querySelector: () => null } as unknown as Elem, 100, 12)).toBe(-1);
  });
  it('la zona de selección cubre el área del gráfico, del primer al último trimestre', () => {
    expect(pistaEstilo(600)).toBe('left:56px;top:16px;width:440px;height:282px');
  });
  it('los extremos son controles deslizantes con su trimestre', () => {
    const html = asaHtml('ini', 4, FILAS);
    expect(html).toContain('role="slider"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('data-testid="tramo-desde"');
    expect(html).toContain('aria-valuemin="0" aria-valuemax="11" aria-valuenow="4" aria-valuetext="2022T1"');
    expect(html).toContain('>Desde 2022T1<');
    const fin = asaHtml('fin', 11, FILAS);
    expect(fin).toContain('data-testid="tramo-hasta"');
    expect(fin).toContain('aria-valuetext="2023T4"');
    expect(fin).toContain('>Hasta 2023T4<');
    expect(tramoHtml(FILAS)).toContain('id="oc-reset-hueco"');
    expect(tramoHtml(FILAS)).not.toContain('tramo-ver-todos');
    expect(resetHtml()).toContain('data-testid="tramo-ver-todos"');
    expect(resetHtml()).toContain('<button type="button"');
  });
});

interface Montaje {
  ticks: () => string[];
  pista: HTMLElement;
  ini: HTMLElement;
  fin: HTMLElement;
  reset: () => HTMLElement | null;
  resize: () => void;
  caja: HTMLElement;
  wrap: HTMLElement;
}

function montar(filas: Fila[] = FILAS): Montaje {
  document.body.innerHTML = `<div id="oc-cuerpo">${cuerpoHtml(filas, {}, NOMBRES, null)}</div>`;
  const caja = document.getElementById('oc-grafico') as HTMLElement;
  Object.defineProperty(caja, 'clientWidth', { value: 900 });
  const pista = document.getElementById('oc-pista') as HTMLElement;
  pista.getBoundingClientRect = () => ({ left: 100, width: 700 }) as DOMRect;
  // El SVG mide en pantalla lo mismo que su ancho (900): una unidad del SVG es un px desde el borde izquierdo (10).
  SVGElement.prototype.getBoundingClientRect = () => ({ left: 10, width: 900 }) as DOMRect;
  let resize = (): void => undefined;
  dibujar(document, filas, NOMBRES, { addEventListener: (_t: string, l: () => void) => (resize = l) });
  return {
    ticks: () => [...document.querySelectorAll('[data-testid="eje-x-trimestre"]')].map((e) => e.textContent ?? ''),
    pista: document.getElementById('oc-arrastre') as HTMLElement,
    ini: document.getElementById('oc-asa-ini') as HTMLElement,
    fin: document.getElementById('oc-asa-fin') as HTMLElement,
    reset: () => document.querySelector<HTMLElement>('[data-testid="tramo-ver-todos"]'),
    resize: () => resize(),
    caja,
    wrap: document.getElementById('oc-wrap') as HTMLElement,
  };
}

function puntero(el: Element, tipo: string, x: number, id?: number): void {
  const e = new Event(tipo, { bubbles: true });
  Object.assign(e, { clientX: x, pointerId: id });
  el.dispatchEvent(e);
}
const xDe = (i: number, n: number): number => 10 + xSvg(i, n, 900);

function arrastre(m: Montaje, de: number, a: number, n = 12): void {
  puntero(m.pista, 'pointerdown', xDe(de, n), 1);
  puntero(m.pista, 'pointermove', xDe(a, n), 1);
  puntero(m.pista, 'pointerup', xDe(a, n), 1);
}

function tecla(el: Element, key: string): boolean {
  return el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

const TODOS = FILAS.map((r) => trimestreEje(r.periodo));

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('selección con ratón o dedo (arrastre sobre la pista)', () => {
  it('sin tramo el eje muestra todos los trimestres y no hay opción de volver', () => {
    const m = montar();
    expect(m.ticks()).toEqual(TODOS);
    expect(m.reset()).toBeNull();
  });
  it('arrastrar de 2022T1 a 2023T4 deja solo esos 8 trimestres, con los dos extremos', () => {
    const m = montar();
    arrastre(m, 4, 11);
    expect(m.ticks()).toEqual(['2022T1', '2022T2', '2022T3', '2022T4', '2023T1', '2023T2', '2023T3', '2023T4']);
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2022T1');
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2023T4');
    expect(m.ini.textContent).toBe('Desde 2022T1');
  });
  it('arrastrar hacia la izquierda da el mismo tramo', () => {
    const m = montar();
    arrastre(m, 7, 3);
    expect(m.ticks()).toEqual(['2021T4', '2022T1', '2022T2', '2022T3', '2022T4']);
  });
  it('mientras se arrastra se marca el tramo y al soltar se quita la marca', () => {
    const m = montar();
    const sel = document.getElementById('oc-pista-sel') as HTMLElement;
    puntero(m.pista, 'pointerdown', xDe(0, 12), 1);
    expect(sel.getAttribute('style')).toBeNull();
    puntero(m.pista, 'pointermove', xDe(0, 12), 1);
    expect(sel.getAttribute('style')).toBeNull();
    puntero(m.pista, 'pointermove', xDe(11, 12), 1);
    expect(sel.getAttribute('style')).toBe('left:0%;width:100%');
    puntero(m.pista, 'pointermove', xDe(4, 12), 1);
    expect(sel.getAttribute('style')).toBe(`left:0%;width:${(4 / 11) * 100}%`);
    puntero(m.pista, 'pointerup', xDe(5, 12), 1);
    expect(sel.getAttribute('style')).toBe('width:0');
  });
});

describe('arrastre sobre el gráfico: captura y detalle', () => {
  it('el puntero solo se captura cuando ya es un arrastre, una vez', () => {
    const m = montar();
    const captura = vi.fn();
    m.pista.setPointerCapture = captura;
    puntero(m.pista, 'pointerdown', xDe(2, 12), 7);
    puntero(m.pista, 'pointermove', xDe(2, 12), 7);
    expect(captura).not.toHaveBeenCalled();
    puntero(m.pista, 'pointermove', xDe(3, 12), 7);
    puntero(m.pista, 'pointermove', xDe(6, 12), 7);
    expect(captura).toHaveBeenCalledTimes(1);
    expect(captura).toHaveBeenCalledWith(7);
    puntero(m.pista, 'pointerup', xDe(6, 12), 7);
    expect(m.ticks()).toEqual(TODOS.slice(2, 7));
    puntero(m.pista, 'pointerdown', xDe(0, 5));
    puntero(m.pista, 'pointermove', xDe(3, 5));
    puntero(m.pista, 'pointerup', xDe(3, 5));
    expect(captura).toHaveBeenCalledTimes(1);
    expect(m.ticks()).toEqual(TODOS.slice(2, 6));
  });
  it('tras un arrastre solo se descarta el primer clic', () => {
    const m = montar();
    const det = document.getElementById('oc-detalle') as HTMLElement;
    arrastre(m, 4, 11);
    const svg = (): SVGElement => m.caja.querySelector('svg') as SVGElement;
    puntero(svg(), 'click', xDe(2, 8), 1);
    expect(det.hidden).toBe(true);
    puntero(svg(), 'click', xDe(2, 8), 1);
    expect(det.hidden).toBe(false);
    expect(det.textContent).toContain('T3 2022');
  });
});

describe('arrastre sobre el gráfico: el detalle sigue', () => {
  it('un clic o un toque sin moverse no fija tramo y sigue abriendo el detalle', () => {
    const m = montar();
    const captura = vi.fn();
    m.pista.setPointerCapture = captura;
    const svg = m.caja.querySelector('svg') as SVGElement;
    puntero(svg, 'pointerdown', xDe(5, 12), 1);
    puntero(svg, 'pointerup', xDe(5, 12), 1);
    puntero(svg, 'click', xDe(5, 12), 1);
    expect(captura).not.toHaveBeenCalled();
    expect(m.ticks()).toEqual(TODOS);
    const det = document.getElementById('oc-detalle') as HTMLElement;
    expect(det.hidden).toBe(false);
    expect(det.textContent).toContain('T2 2022');
  });
  it('el clic que llega tras un arrastre no abre el detalle, y el siguiente sí', () => {
    const m = montar();
    const det = document.getElementById('oc-detalle') as HTMLElement;
    arrastre(m, 4, 11);
    puntero(m.caja.querySelector('svg') as SVGElement, 'click', xDe(7, 8), 1);
    expect(det.hidden).toBe(true);
    const svg = m.caja.querySelector('svg') as SVGElement;
    puntero(svg, 'pointerdown', xDe(1, 8), 1);
    puntero(svg, 'pointerup', xDe(1, 8), 1);
    puntero(svg, 'click', xDe(1, 8), 1);
    expect(det.hidden).toBe(false);
    expect(det.textContent).toContain('T2 2022');
  });
});

describe('arrastre sobre el gráfico: dónde y cuánto', () => {
  it('arrastrar sobre una marca del eje también selecciona', () => {
    const m = montar();
    const marca = m.caja.querySelector('[data-testid="eje-x-trimestre"]') as Element;
    puntero(marca, 'pointerdown', xDe(4, 12), 1);
    puntero(marca, 'pointermove', xDe(11, 12), 1);
    puntero(marca, 'pointerup', xDe(11, 12), 1);
    expect(m.ticks()).toEqual(TODOS.slice(4));
  });
  it('un evento en la zona de selección llega al arrastre del gráfico', () => {
    const m = montar();
    const zona = document.querySelector('[data-testid="tramo-zona"]') as Element;
    puntero(zona, 'pointerdown', xDe(4, 12), 1);
    puntero(zona, 'pointermove', xDe(11, 12), 1);
    puntero(zona, 'pointerup', xDe(11, 12), 1);
    expect(m.ticks()).toEqual(['2022T1', '2022T2', '2022T3', '2022T4', '2023T1', '2023T2', '2023T3', '2023T4']);
    expect(m.reset()).not.toBeNull();
  });
  it('arrastrar dentro de un tramo ya elegido lo acota sobre la serie entera', () => {
    const m = montar();
    arrastre(m, 2, 9);
    arrastre(m, 5, 2, 8);
    expect(m.ticks()).toEqual(TODOS.slice(4, 8));
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2022T1');
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2022T4');
  });
  it('un segundo arrastre se mide sobre los trimestres que se ven', () => {
    const m = montar();
    arrastre(m, 4, 11);
    arrastre(m, 1, 3, 8);
    expect(m.ticks()).toEqual(['2022T2', '2022T3', '2022T4']);
  });
  it('soltar en el mismo trimestre o mover sin pulsar no cambia nada', () => {
    const m = montar();
    arrastre(m, 3, 3);
    puntero(m.pista, 'pointermove', xDe(9, 12), 1);
    puntero(m.pista, 'pointerup', xDe(9, 12), 1);
    expect(m.ticks()).toEqual(TODOS);
  });
});

describe('arrastre sobre el gráfico: gestos que no cambian nada', () => {
  it('cancelar el gesto no cambia nada', () => {
    const m = montar();
    puntero(m.pista, 'pointerdown', xDe(2, 12), 1);
    puntero(m.pista, 'pointercancel', xDe(2, 12), 1);
    puntero(m.pista, 'pointerup', xDe(8, 12), 1);
    expect(m.ticks()).toEqual(TODOS);
  });
  it('arrastrar de punta a punta equivale a toda la serie', () => {
    const m = montar();
    arrastre(m, 0, 11);
    expect(m.ticks()).toEqual(TODOS);
    expect(m.reset()).toBeNull();
  });
  it('el puntero sin identificador también funciona', () => {
    const m = montar();
    puntero(m.pista, 'pointerdown', xDe(4, 12));
    puntero(m.pista, 'pointerup', xDe(6, 12));
    expect(m.ticks()).toEqual(['2022T1', '2022T2', '2022T3']);
  });
  it('la zona de selección se alinea con el eje', () => {
    montar();
    expect(document.getElementById('oc-pista')?.getAttribute('style')).toBe(pistaEstilo(900));
  });
  it('sin gráfico dibujado el gesto no hace nada', () => {
    const m = montar();
    m.caja.innerHTML = '';
    puntero(m.pista, 'pointerdown', xDe(4, 12), 1);
    puntero(m.pista, 'pointermove', xDe(9, 12), 1);
    puntero(m.pista, 'pointerup', xDe(9, 12), 1);
    expect(m.reset()).toBeNull();
  });
});

describe('gestos sin coordenada', () => {
  it('un puntero sin clientX cuenta como el borde izquierdo', () => {
    const m = montar();
    const sinX = (el: Element, tipo: string): void => {
      el.dispatchEvent(new Event(tipo, { bubbles: true }));
    };
    puntero(m.pista, 'pointerdown', xDe(6, 12), 1);
    sinX(m.pista, 'pointermove');
    sinX(m.pista, 'pointerup');
    expect(m.ticks()).toEqual(TODOS.slice(0, 7));
    sinX(m.ini, 'pointerdown');
    sinX(m.ini, 'pointermove');
    sinX(m.ini, 'pointerup');
    expect(m.ticks()).toEqual(TODOS.slice(0, 7));
  });
  it('los extremos con un trimestre que no existe muestran el primero', () => {
    const m = montar();
    marcarAsas(document, FILAS, [40, 50]);
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2021T1');
    expect(m.fin.getAttribute('aria-valuenow')).toBe('50');
  });
});

// La zona mide 700 px: con 12 trimestres, cada 700 / 11 px es un trimestre.
const PASO = 700 / 11;

describe('selección arrastrando los extremos (ratón o dedo)', () => {
  it('arrastrar «Desde» y «Hasta» fija el tramo al soltar, con su texto mientras se mueve', () => {
    const m = montar();
    const captura = vi.fn();
    m.ini.setPointerCapture = captura;
    puntero(m.ini, 'pointerdown', 200, 3);
    expect(captura).toHaveBeenCalledWith(3);
    puntero(m.ini, 'pointermove', 200 + 4 * PASO, 3);
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2022T1');
    expect(m.ticks()).toEqual(TODOS);
    puntero(m.ini, 'pointerup', 200 + 4 * PASO, 3);
    expect(m.ticks()).toEqual(TODOS.slice(4));
    const sinId = vi.fn();
    m.fin.setPointerCapture = sinId;
    puntero(m.fin, 'pointerdown', 500);
    expect(sinId).not.toHaveBeenCalled();
    puntero(m.fin, 'pointermove', 500 - 2 * PASO);
    puntero(m.fin, 'pointerup', 500 - 2 * PASO);
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2023T2');
    expect(m.ticks()).toEqual(TODOS.slice(4, 10));
  });
  it('un extremo no cruza el otro ni sale de la serie', () => {
    const m = montar();
    puntero(m.ini, 'pointerdown', 300);
    puntero(m.ini, 'pointermove', 300 + 40 * PASO);
    puntero(m.ini, 'pointerup', 300 + 40 * PASO);
    expect(m.ticks()).toEqual(TODOS.slice(10));
    puntero(m.fin, 'pointerdown', 300);
    puntero(m.fin, 'pointermove', 300 - 40 * PASO);
    puntero(m.fin, 'pointerup', 300 - 40 * PASO);
    expect(m.ticks()).toEqual(TODOS.slice(10));
  });
});

describe('arrastre de los extremos: sin cambios', () => {
  it('pulsar un extremo sin moverlo no redibuja; cancelar devuelve su texto', () => {
    const m = montar();
    const antes = m.caja.querySelector('svg');
    puntero(m.ini, 'pointerdown', 300);
    puntero(m.ini, 'pointerup', 300);
    expect(m.caja.querySelector('svg')).toBe(antes);
    puntero(m.fin, 'pointerdown', 300);
    puntero(m.fin, 'pointermove', 300 - 3 * PASO);
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2023T1');
    puntero(m.fin, 'pointercancel', 300 - 3 * PASO);
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2023T4');
    puntero(m.fin, 'pointerup', 300 - 3 * PASO);
    expect(m.ticks()).toEqual(TODOS);
    expect(m.caja.querySelector('svg')).toBe(antes);
  });
  it('mover o soltar sin haber pulsado un extremo no hace nada', () => {
    const m = montar();
    const barra = document.getElementById('oc-tramo') as HTMLElement;
    puntero(barra, 'pointerdown', 300);
    puntero(barra, 'pointermove', 600);
    puntero(barra, 'pointerup', 600);
    puntero(barra, 'pointercancel', 600);
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2021T1');
    expect(m.ticks()).toEqual(TODOS);
  });
  it('sin zona de selección cada px es un trimestre', () => {
    const m = montar();
    document.getElementById('oc-pista')?.remove();
    puntero(m.ini, 'pointerdown', 300);
    puntero(m.ini, 'pointermove', 303);
    puntero(m.ini, 'pointerup', 303);
    expect(m.ticks()).toEqual(TODOS.slice(3));
  });
});

describe('selección con el teclado (extremos del tramo)', () => {
  it('los extremos empiezan en la serie completa', () => {
    const m = montar();
    expect(m.ini.getAttribute('role')).toBe('slider');
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2021T1');
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2023T4');
  });
  it('las flechas mueven el extremo un trimestre y el gráfico lo aplica al momento', () => {
    const m = montar();
    expect(tecla(m.ini, 'ArrowRight')).toBe(false);
    expect(m.ticks()).toEqual(TODOS.slice(1));
    expect(m.ini.getAttribute('aria-valuenow')).toBe('1');
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2021T2');
    tecla(m.fin, 'ArrowLeft');
    expect(m.ticks()).toEqual(TODOS.slice(1, 11));
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2023T3');
    tecla(m.ini, 'ArrowLeft');
    tecla(m.fin, 'ArrowRight');
    expect(m.ticks()).toEqual(TODOS);
    expect(m.reset()).toBeNull();
  });
  it('llegar a 2022T1–2023T4 con las flechas da el mismo resultado que el arrastre', () => {
    const m = montar();
    for (let i = 0; i < 4; i++) tecla(m.ini, 'ArrowRight');
    expect(m.ticks()).toEqual(TODOS.slice(4));
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2022T1');
  });
  it('el extremo inicial no pasa del final ni el final del inicial', () => {
    const m = montar();
    arrastre(m, 4, 5);
    tecla(m.ini, 'ArrowRight');
    tecla(m.fin, 'ArrowLeft');
    expect(m.ticks()).toEqual(['2022T1', '2022T2']);
  });
  it('otras teclas, o teclas fuera de un extremo, no hacen nada', () => {
    const m = montar();
    expect(tecla(m.ini, 'a')).toBe(true);
    expect(tecla(document.getElementById('oc-tramo') as HTMLElement, 'ArrowRight')).toBe(true);
    expect(m.ticks()).toEqual(TODOS);
  });
  it('las flechas de los extremos no mueven el detalle del gráfico', () => {
    const m = montar();
    const det = document.getElementById('oc-detalle') as HTMLElement;
    tecla(m.ini, 'ArrowRight');
    expect(det.hidden).toBe(true);
    expect(m.wrap.contains(m.ini)).toBe(false);
  });
});

describe('volver a ver todos los trimestres', () => {
  it('con un tramo hay un botón y al activarlo vuelve toda la serie y el foco al extremo inicial', () => {
    const m = montar();
    arrastre(m, 4, 11);
    const boton = m.reset() as HTMLElement;
    expect(boton.tagName).toBe('BUTTON');
    boton.click();
    expect(m.ticks()).toEqual(TODOS);
    expect(m.reset()).toBeNull();
    expect(m.ini.getAttribute('aria-valuetext')).toBe('2021T1');
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2023T4');
    expect(document.activeElement).toBe(m.ini);
  });
  it('pulsar otra cosa de la barra no lo reinicia', () => {
    const m = montar();
    arrastre(m, 4, 11);
    m.ini.click();
    expect(m.ticks()).toHaveLength(8);
  });
  it('actualizarTramo no rehace el botón si ya está', () => {
    const m = montar();
    arrastre(m, 4, 11);
    const antes = m.reset();
    tecla(m.fin, 'ArrowLeft');
    expect(m.reset()).toBe(antes);
  });
  it('actualizarTramo sin controles en el documento no falla', () => {
    const doc = { getElementById: () => null } as never;
    expect(() => actualizarTramo(doc, FILAS, { unidad: 'miles', ocultos: [], tramo: [1, 3] })).not.toThrow();
  });
});

describe('el tramo con el resto de funciones', () => {
  it('el detalle por trimestre usa los trimestres del tramo', () => {
    const m = montar();
    arrastre(m, 4, 11);
    const det = document.getElementById('oc-detalle') as HTMLElement;
    m.wrap.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(det.textContent).toContain('T1 2022');
    tecla(m.wrap, 'End');
    expect(det.textContent).toContain('T4 2023');
    tecla(m.wrap, 'ArrowRight');
    expect(det.textContent).toContain('T4 2023');
  });
  it('cambiar de unidad o ocultar un sector mantiene el tramo', () => {
    const m = montar();
    arrastre(m, 4, 11);
    (document.querySelector('[data-unidad="pct"]') as HTMLElement).click();
    expect(m.ticks()).toHaveLength(8);
    (document.querySelector('[data-boton="industria"]') as HTMLElement).click();
    expect(m.ticks()).toHaveLength(8);
    expect(document.querySelectorAll('[data-testid="relaciones-area"]')).toHaveLength(3);
  });
  it('una serie de dos trimestres también se puede acortar sin romperse', () => {
    const m = montar(FILAS.slice(0, 2));
    tecla(m.ini, 'ArrowRight');
    tecla(m.fin, 'ArrowLeft');
    expect(m.ticks()).toEqual(['2021T1', '2021T2']);
  });
});

describe('animación', () => {
  it('la aparición y cada cambio dibujan el gráfico con la clase de animación; al cambiar el tamaño, no', () => {
    const m = montar();
    const anim = (): boolean => (m.caja.querySelector('svg') as Element).classList.contains('oc-anim');
    expect(anim()).toBe(true);
    m.resize();
    expect(anim()).toBe(false);
    tecla(m.ini, 'ArrowRight');
    expect(anim()).toBe(true);
    m.resize();
    (document.querySelector('[data-unidad="pct"]') as HTMLElement).click();
    expect(anim()).toBe(true);
  });
  it('conAnimacion añade la clase de animación solo si se pide', () => {
    expect(conAnimacion('<svg class="oc-svg" x="1"></svg>', true)).toBe('<svg class="oc-svg oc-anim" x="1"></svg>');
    expect(conAnimacion('<svg class="oc-svg" x="1"></svg>', false)).toBe('<svg class="oc-svg" x="1"></svg>');
  });
  it('la hoja anima solo con movimiento permitido, una vez, en 400 ms o menos, y sin animación con reduce', () => {
    const solo = /@media \(prefers-reduced-motion:no-preference\)\{\.oc-svg\.oc-anim\{animation:oc-entra var\(--oc-anim\) ease-out 1\}\}/;
    expect(AREAS_STYLE).toMatch(solo);
    expect(AREAS_STYLE).toContain('--oc-anim:.3s');
    expect(AREAS_STYLE).toContain('@keyframes oc-entra{from{opacity:0}to{opacity:1}}');
    expect(AREAS_STYLE).toContain('@media (prefers-reduced-motion:reduce){.oc-svg,.oc-g{animation:none;transition:none}}');
    expect(AREAS_STYLE).not.toMatch(/infinite/);
  });
  it('las transiciones de la hoja duran 400 ms o menos', () => {
    const valores = AREAS_STYLE.split('transition:').slice(1).map((v) => v.split(/[;}]/)[0] ?? '');
    const tiempos = valores.flatMap((v) => v.split(/[\s,]+/)).filter((t) => /^\.?\d[\d.]*m?s$/.test(t)).map((t) => (t.endsWith('ms') ? Number(t.slice(0, -2)) : Number(t.slice(0, -1)) * 1000));
    expect(tiempos.length).toBeGreaterThan(0);
    expect(Math.max(...tiempos)).toBeLessThanOrEqual(400);
  });
});

describe('estado inicial de los gestos', () => {
  it('un clic sobre el gráfico sin gesto previo abre el detalle', () => {
    const m = montar();
    puntero(m.caja.querySelector('svg') as SVGElement, 'click', xDe(5, 12), 1);
    const det = document.getElementById('oc-detalle') as HTMLElement;
    expect(det.hidden).toBe(false);
    expect(det.textContent).toContain('T2 2022');
  });
  it('mover o soltar sobre el gráfico sin haber pulsado no marca ni fija tramo', () => {
    const m = montar();
    const sel = document.getElementById('oc-pista-sel') as HTMLElement;
    puntero(m.pista, 'pointermove', xDe(9, 12), 1);
    expect(sel.getAttribute('style')).toBeNull();
    puntero(m.pista, 'pointerup', xDe(9, 12), 1);
    expect(m.ticks()).toEqual(TODOS);
    expect(m.reset()).toBeNull();
  });
  it('un gesto cancelado tras un arrastre no se come el clic siguiente', () => {
    const m = montar();
    const det = document.getElementById('oc-detalle') as HTMLElement;
    const svg = (): SVGElement => m.caja.querySelector('svg') as SVGElement;
    puntero(m.pista, 'pointerdown', xDe(4, 12), 1);
    puntero(m.pista, 'pointermove', xDe(11, 12), 1);
    puntero(m.pista, 'pointerup', xDe(11, 12), 1);
    puntero(svg(), 'pointerdown', xDe(2, 8), 1);
    puntero(svg(), 'pointercancel', xDe(2, 8), 1);
    puntero(svg(), 'click', xDe(2, 8), 1);
    expect(det.hidden).toBe(false);
    expect(det.textContent).toContain('T3 2022');
  });
});

describe('marca del tramo mientras se arrastra', () => {
  it('la marca empieza en el primer trimestre elegido y mide hasta el último', () => {
    const m = montar();
    const sel = document.getElementById('oc-pista-sel') as HTMLElement;
    puntero(m.pista, 'pointerdown', xDe(4, 12), 1);
    puntero(m.pista, 'pointermove', xDe(9, 12), 1);
    expect(sel.getAttribute('style')).toBe(`left:${(4 / 11) * 100}%;width:${(5 / 11) * 100}%`);
  });
  it('el puntero se captura en cuanto el gesto pasa a otro trimestre', () => {
    const m = montar();
    const captura = vi.fn();
    m.pista.setPointerCapture = captura;
    puntero(m.pista, 'pointerdown', xDe(2, 12), 7);
    puntero(m.pista, 'pointermove', xDe(3, 12), 7);
    expect(captura).toHaveBeenCalledTimes(1);
    puntero(m.pista, 'pointermove', xDe(5, 12), 7);
    expect(captura).toHaveBeenCalledTimes(1);
  });
});

describe('rótulos de los extremos y botón de volver', () => {
  it('marcarAsas escribe «Desde» en el inicial y «Hasta» en el final', () => {
    const m = montar();
    marcarAsas(document, FILAS, [4, 11]);
    expect(m.ini.textContent).toBe('Desde 2022T1');
    expect(m.fin.textContent).toBe('Hasta 2023T4');
  });
  it('sin tramo (null o sin definir) el hueco del botón queda vacío', () => {
    montar();
    const hueco = document.getElementById('oc-reset-hueco') as HTMLElement;
    actualizarTramo(document, FILAS, { unidad: 'miles', ocultos: [], tramo: [1, 3] });
    expect(hueco.innerHTML).toBe(resetHtml());
    actualizarTramo(document, FILAS, { unidad: 'miles', ocultos: [] });
    expect(hueco.innerHTML).toBe('');
    actualizarTramo(document, FILAS, { unidad: 'miles', ocultos: [], tramo: [1, 3] });
    actualizarTramo(document, FILAS, { unidad: 'miles', ocultos: [], tramo: null });
    expect(hueco.innerHTML).toBe('');
  });
  it('mover sobre la barra sin pulsar un extremo no cambia el final', () => {
    const m = montar();
    const barra = document.getElementById('oc-tramo') as HTMLElement;
    puntero(barra, 'pointermove', 300);
    expect(m.fin.getAttribute('aria-valuetext')).toBe('2023T4');
    expect(m.fin.textContent).toBe('Hasta 2023T4');
  });
  it('volver a ver todo deja la serie completa y los extremos en sus puntas', () => {
    const m = montar();
    arrastre(m, 4, 11);
    (m.reset() as HTMLElement).click();
    expect(m.ini.getAttribute('aria-valuenow')).toBe('0');
    expect(m.fin.getAttribute('aria-valuenow')).toBe('11');
    expect(m.ticks()).toEqual(TODOS);
  });
});

describe('zona de selección sin ancho medido', () => {
  it('con la caja sin ancho la zona usa el ancho por defecto', () => {
    document.body.innerHTML = `<div id="oc-cuerpo">${cuerpoHtml(FILAS, {}, NOMBRES, null)}</div>`;
    Object.defineProperty(document.getElementById('oc-grafico') as HTMLElement, 'clientWidth', { value: 0 });
    dibujar(document, FILAS, NOMBRES, { addEventListener: () => undefined });
    expect(document.getElementById('oc-pista')?.getAttribute('style')).toBe(pistaEstilo(640));
  });
});
