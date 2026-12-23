import { describe, expect, it, vi } from 'vitest';
import { destinoFlecha, highlightHtml, interactuar, type Caja, type Etiqueta, type Punta, type Suceso } from './relaciones-view.js';

type Oyente = (e: Suceso) => void;

const CAJA: Caja = { left: 0, top: 50, width: 7, height: 7 };
const punto = (periodo: string, valor: string, cx: string): Punta => {
  const self: Punta = {
    getAttribute: (n) => ({ 'data-periodo': periodo, 'data-valor': valor, cx, cy: '2' })[n] ?? null,
    getBoundingClientRect: () => CAJA,
    closest: (s: string) => (s === '[data-periodo]' ? self : null),
  };
  return self;
};
const PUNTOS = [punto('2024-02', '3.1', '1'), punto('2024-03', '3.2', '5'), punto('2024-04', '3.3', '9')];

interface Montaje {
  down: Oyente;
  tip: Etiqueta;
  remove: ReturnType<typeof vi.fn>;
  html: string[];
  pulsar: (key: string, target?: unknown) => { prevented: boolean };
}

function setup(): Montaje {
  const oyentes = new Map<string, Oyente>();
  const raiz = new Map<string, Oyente>();
  const remove = vi.fn();
  const html: string[] = [];
  const svg = {
    insertAdjacentHTML: (_p: 'beforeend', h: string): void => {
      html.push(h);
    },
    querySelector: (s: string) => (s === '[data-testid="ipc-chart-point-active"]' ? { remove } : null),
  };
  const zona = {
    querySelector: (s: string) => (s === 'svg' ? svg : null),
    querySelectorAll: (s: string) => (s === '[data-periodo]' ? PUNTOS : []),
    addEventListener: (t: string, f: Oyente): void => {
      oyentes.set(t, f);
    },
  };
  const tip: Etiqueta = { textContent: '', hidden: true, offsetWidth: 10, offsetHeight: 10, style: { left: '', top: '' }, getBoundingClientRect: () => CAJA };
  const enRaiz = (t: string, f: Oyente): void => {
    raiz.set(t, f);
  };
  interactuar(zona, { getBoundingClientRect: () => CAJA }, tip, { addEventListener: enRaiz });
  const pulsar = (key: string, target: unknown = svg): { prevented: boolean } => {
    const r = { prevented: false };
    const preventDefault = (): void => {
      r.prevented = true;
    };
    oyentes.get('keydown')?.({ target, key, preventDefault });
    return r;
  };
  return { down: raiz.get('pointerdown') as Oyente, tip, remove, html, pulsar };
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
  it('quita el resalte anterior y resalta el punto del mes nuevo', () => {
    const { down, remove, html, pulsar } = setup();
    down({ target: PUNTOS[1] });
    remove.mockClear();
    pulsar('ArrowRight');
    expect(remove).toHaveBeenCalledTimes(1);
    expect(html.at(-1)).toBe(highlightHtml('9', '2'));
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
  it('tras tocar fuera ya no hay mes activo: derecha vuelve al primero', () => {
    const { down, tip, pulsar } = setup();
    down({ target: PUNTOS[2] });
    down({ target: {} });
    expect(tip.hidden).toBe(true);
    pulsar('ArrowRight');
    expect(tip.textContent).toBe('febrero 2024: 3,1 %');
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
    ['ArrowRight', 0, 3, 1],
    ['ArrowRight', 1, 3, 2],
    ['ArrowLeft', 1, 3, 0],
    ['ArrowLeft', 0, 3, undefined],
    ['ArrowRight', 2, 3, undefined],
    ['ArrowRight', -1, 3, 0],
    ['ArrowLeft', -1, 3, 2],
    ['ArrowRight', -1, 0, undefined],
    ['ArrowLeft', -1, 0, undefined],
    ['ArrowDown', 1, 3, undefined],
    ['Enter', 1, 3, undefined],
    [undefined, 1, 3, undefined],
  ])('%s desde %i de %i → %s', (tecla, actual, total, esperado) => {
    expect(destinoFlecha(tecla, actual, total)).toBe(esperado);
  });
});
