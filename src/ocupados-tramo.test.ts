// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { AREAS_STYLE } from './ocupados-page.js';
import {
  actualizarTramo,
  asaHtml,
  cuerpoHtml,
  dibujar,
  indiceEnPista,
  moverAsa,
  normalizarTramo,
  pasoTecla,
  pistaEstilo,
  recorte,
  resetHtml,
  tramoEntre,
  tramoHtml,
  trimestreEje,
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
  it('indiceEnPista reparte la pista entre los trimestres y se queda dentro', () => {
    const r = { left: 100, width: 700 };
    expect([100, 200, 450, 800].map((x) => indiceEnPista(x, r, 8))).toEqual([0, 1, 4, 7]);
    expect(indiceEnPista(-50, r, 8)).toBe(0);
    expect(indiceEnPista(5000, r, 8)).toBe(7);
    expect(indiceEnPista(10, { left: 0, width: 0 }, 8)).toBe(7);
  });
  it('la pista ocupa la misma franja que el eje', () => {
    expect(pistaEstilo(600)).toBe('margin-left:56px;width:440px');
  });
  it('los extremos son controles deslizantes con su trimestre', () => {
    const html = asaHtml('ini', 4, FILAS);
    expect(html).toContain('role="slider"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('data-testid="range-start-handle"');
    expect(html).toContain('aria-valuemin="0" aria-valuemax="11" aria-valuenow="4" aria-valuetext="2022T1"');
    expect(html).toContain('>Desde 2022T1<');
    const fin = asaHtml('fin', 11, FILAS);
    expect(fin).toContain('data-testid="range-end-handle"');
    expect(fin).toContain('aria-valuetext="2023T4"');
    expect(fin).toContain('>Hasta 2023T4<');
    expect(tramoHtml(FILAS)).toContain('id="oc-reset-hueco"');
    expect(tramoHtml(FILAS)).not.toContain('range-reset');
    expect(resetHtml()).toContain('data-testid="range-reset"');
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
  let resize = (): void => undefined;
  dibujar(document, filas, NOMBRES, { addEventListener: (_t: string, l: () => void) => (resize = l) });
  return {
    ticks: () => [...document.querySelectorAll('[data-testid="chart-x-tick"]')].map((e) => e.textContent ?? ''),
    pista,
    ini: document.getElementById('oc-asa-ini') as HTMLElement,
    fin: document.getElementById('oc-asa-fin') as HTMLElement,
    reset: () => document.querySelector<HTMLElement>('[data-testid="range-reset"]'),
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
const xDe = (i: number, n: number): number => 100 + (700 * i) / (n - 1);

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
    expect(sel.getAttribute('style')).toBe('left:0%;width:0%');
    puntero(m.pista, 'pointermove', xDe(11, 12), 1);
    expect(sel.getAttribute('style')).toBe('left:0%;width:100%');
    puntero(m.pista, 'pointerup', xDe(5, 12), 1);
    expect(sel.getAttribute('style')).toBe('width:0');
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
  it('la pista se alinea con el eje', () => {
    const m = montar();
    expect(m.pista.getAttribute('style')).toBe(pistaEstilo(900));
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
  it('la hoja anima solo con movimiento permitido, una vez, en 400 ms o menos, y sin animación con reduce', () => {
    const solo = /@media \(prefers-reduced-motion:no-preference\)\{\.oc-svg\.oc-anim\{animation:oc-entra var\(--oc-anim\) ease-out 1\}\}/;
    expect(AREAS_STYLE).toMatch(solo);
    expect(AREAS_STYLE).toContain('--oc-anim:.3s');
    expect(AREAS_STYLE).toContain('@keyframes oc-entra{from{opacity:0}to{opacity:1}}');
    expect(AREAS_STYLE).toContain('@media (prefers-reduced-motion:reduce){.oc-svg,.oc-g{animation:none;transition:none}}');
    expect(AREAS_STYLE).not.toMatch(/infinite/);
  });
  it('las transiciones de la hoja duran 400 ms o menos', () => {
    const tiempos = [...AREAS_STYLE.matchAll(/transition:[^;}]*?(\d*\.?\d+)(ms|s)/g)].map((m) => Number(m[1]) * (m[2] === 's' ? 1000 : 1));
    expect(tiempos.length).toBeGreaterThan(0);
    expect(Math.max(...tiempos)).toBeLessThanOrEqual(400);
  });
});
