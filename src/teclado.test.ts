import { describe, expect, it } from 'vitest';
import { destinoFlecha, interactuar, type Caja, type Etiqueta, type Punta, type Suceso } from './relaciones-view.js';

type Oyente = (e: Suceso) => void;

const CAJA: Caja = { left: 0, top: 50, width: 7, height: 7 };
const punto = (periodo: string, valor: string): Punta => {
  const self: Punta = { getAttribute: (n) => ({ 'data-periodo': periodo, 'data-valor': valor, cx: '1', cy: '2' })[n] ?? null, getBoundingClientRect: () => CAJA, closest: () => self };
  return self;
};
const PUNTOS = [punto('2024-02', '3.1'), punto('2024-03', '3.2'), punto('2024-04', '3.3')];

function setup(): { keydown: Oyente; down: Oyente; tip: Etiqueta; svg: object; pulsar: (key: string, target?: unknown) => { prevented: boolean } } {
  const oyentes = new Map<string, Oyente>();
  const raiz = new Map<string, Oyente>();
  const svg = { insertAdjacentHTML: (): void => undefined, querySelector: () => ({ remove: (): void => undefined }) };
  const zona = { querySelector: () => svg, querySelectorAll: () => PUNTOS, addEventListener: (t: string, f: Oyente): void => void oyentes.set(t, f) };
  const tip: Etiqueta = { textContent: '', hidden: true, offsetWidth: 10, offsetHeight: 10, style: { left: '', top: '' }, getBoundingClientRect: () => CAJA };
  interactuar(zona, { getBoundingClientRect: () => CAJA }, tip, { addEventListener: (t, f) => void raiz.set(t, f) });
  const pulsar = (key: string, target: unknown = svg): { prevented: boolean } => {
    const r = { prevented: false };
    oyentes.get('keydown')?.({ target, key, preventDefault: () => void (r.prevented = true) });
    return r;
  };
  return { keydown: oyentes.get('keydown') as Oyente, down: raiz.get('pointerdown') as Oyente, tip, svg, pulsar };
}

describe('flechas con el foco en el gráfico', () => {
  it('derecha e izquierda pasan al mes siguiente y al anterior', () => {
    const { down, tip, pulsar } = setup();
    down({ target: PUNTOS[1] });
    expect(pulsar('ArrowRight').prevented).toBe(true);
    expect(tip.textContent).toBe('abril 2024: 3,3 %');
    pulsar('ArrowLeft');
    pulsar('ArrowLeft');
    expect(tip.textContent).toBe('febrero 2024: 3,1 %');
  });
  it('en los extremos la flecha hacia fuera no hace nada', () => {
    const { down, tip, pulsar } = setup();
    down({ target: PUNTOS[0] });
    expect(pulsar('ArrowLeft').prevented).toBe(false);
    expect(tip.textContent).toBe('febrero 2024: 3,1 %');
    down({ target: PUNTOS[2] });
    expect(pulsar('ArrowRight').prevented).toBe(false);
    expect(tip.textContent).toBe('abril 2024: 3,3 %');
  });
  it('sin mes activo, derecha empieza por el primero e izquierda por el último', () => {
    const a = setup();
    a.pulsar('ArrowRight');
    expect(a.tip.textContent).toBe('febrero 2024: 3,1 %');
    const b = setup();
    b.pulsar('ArrowLeft');
    expect(b.tip.textContent).toBe('abril 2024: 3,3 %');
  });
});

describe('flechas sin el foco en el gráfico', () => {
  it('no cambian el mes ni muestran la etiqueta', () => {
    const { tip, pulsar } = setup();
    expect(pulsar('ArrowRight', {}).prevented).toBe(false);
    pulsar('ArrowLeft', {});
    expect(tip.hidden).toBe(true);
    expect(tip.textContent).toBe('');
  });
  it('otras teclas no actúan', () => {
    const { tip, pulsar } = setup();
    pulsar('Home');
    pulsar('Tab');
    expect(tip.hidden).toBe(true);
  });
});

describe('destinoFlecha', () => {
  it.each([
    ['ArrowRight', 1, 3, 2],
    ['ArrowLeft', 1, 3, 0],
    ['ArrowRight', 2, 3, undefined],
    ['ArrowLeft', 0, 3, undefined],
    ['ArrowRight', -1, 3, 0],
    ['ArrowLeft', -1, 3, 2],
    ['ArrowRight', -1, 0, undefined],
    ['ArrowDown', 1, 3, undefined],
    [undefined, 1, 3, undefined],
  ])('%s desde %i de %i → %s', (tecla, actual, total, esperado) => {
    expect(destinoFlecha(tecla, actual, total)).toBe(esperado);
  });
});
