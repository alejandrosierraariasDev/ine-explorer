import { describe, expect, it, vi } from 'vitest';
import { cargarConReintento, esperarEn, montarAreas, type DocAreas, type Fila, type WinAreas } from './ocupados-view.js';

// FACT-72: la primera consulta «ocupados-sector» tras arrancar la app puede fallar; la sección lo reintenta antes de
// mostrar el aviso de la capa de datos.
const FILAS: Fila[] = [
  { periodo: '2026-T1', agricultura: 1, industria: 2, construccion: 3, servicios: 4 },
  { periodo: '2026-T2', agricultura: 5, industria: 6, construccion: 7, servicios: 8 },
];
const BUENO = { datos: FILAS };
const PIEZAS = { estilo: '<style>x</style>', marco: '<section>(<!--cuerpo-->)</section>', nombres: ['A', 'I', 'C', 'S'], seccion: { marco: '<!--relaciones-ocupados-->', script: 'd.js' } };

function entorno(): { doc: DocAreas; main: string[]; caja: { innerHTML: string }; cuerpo: { innerHTML: string } } {
  const main: string[] = [];
  const caja = { innerHTML: '', clientWidth: 700 };
  const cuerpo = { innerHTML: '' };
  const nodos: Record<string, unknown> = { main: { insertAdjacentHTML: (_: string, h: string) => main.push(h) } };
  const doc = {
    head: { insertAdjacentHTML: () => undefined, appendChild: () => undefined },
    createElement: () => ({ src: '' }),
    querySelector: (selector: string) => nodos[selector] ?? null,
    getElementById: (id: string) => ({ 'oc-grafico': caja, 'oc-cuerpo': cuerpo })[id] ?? null,
  } as unknown as DocAreas;
  return { doc, main, caja, cuerpo };
}

/** Ventana con un reloj que dispara al momento y anota cada pausa pedida. */
function ventana(): { win: WinAreas; pausas: number[] } {
  const pausas: number[] = [];
  const win: WinAreas = {
    addEventListener: vi.fn(),
    setTimeout: (handler, ms) => {
      pausas.push(ms);
      handler();
    },
  };
  return { win, pausas };
}

describe('cargarConReintento', () => {
  it('si el primer intento falla, espera y lo repite: devuelve los datos y sus trimestres', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('HTTP 503')).mockResolvedValueOnce(BUENO);
    const esperar = vi.fn(() => Promise.resolve());
    await expect(cargarConReintento(load, 'data/x.json', 3, esperar)).resolves.toEqual({ data: BUENO, filas: FILAS });
    expect(load.mock.calls).toEqual([['data/x.json'], ['data/x.json']]);
    expect(esperar).toHaveBeenCalledTimes(1);
  });
  it('una respuesta sin trimestres cuenta como fallo', async () => {
    const load = vi.fn().mockResolvedValueOnce({ datos: [] }).mockResolvedValueOnce(BUENO);
    await expect(cargarConReintento(load, 'u', 2, () => Promise.resolve())).resolves.toEqual({ data: BUENO, filas: FILAS });
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('si fallan todos, lo intenta exactamente `intentos` veces y lanza el último error', async () => {
    let n = 0;
    const load = vi.fn(() => Promise.reject(new Error(`fallo ${String(++n)}`)));
    const esperar = vi.fn(() => Promise.resolve());
    await expect(cargarConReintento(load, 'u', 3, esperar)).rejects.toThrow('fallo 3');
    expect(load).toHaveBeenCalledTimes(3);
    expect(esperar).toHaveBeenCalledTimes(2);
  });
  it('con un solo intento no espera', async () => {
    const load = vi.fn(() => Promise.reject(new Error('x')));
    const esperar = vi.fn(() => Promise.resolve());
    await expect(cargarConReintento(load, 'u', 1, esperar)).rejects.toThrow('x');
    expect(load).toHaveBeenCalledTimes(1);
    expect(esperar).not.toHaveBeenCalled();
  });
});

describe('esperarEn', () => {
  it('sin reloj en la ventana no espera', async () => {
    await expect(esperarEn({ addEventListener: vi.fn() }, 1500)).resolves.toBeUndefined();
  });
  it('con reloj, termina cuando el reloj dispara tras la pausa pedida', async () => {
    let disparar: (() => void) | undefined;
    const setTimeout = vi.fn((handler: () => void) => {
      disparar = handler;
    });
    let hecho = false;
    const p = esperarEn({ addEventListener: vi.fn(), setTimeout }, 7).then(() => (hecho = true));
    await Promise.resolve();
    expect(hecho).toBe(false);
    expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), 7);
    disparar?.();
    await p;
    expect(hecho).toBe(true);
  });
});

describe('montarAreas reintenta la consulta', () => {
  it('si falla una vez y luego responde, dibuja el gráfico sin aviso, tras una pausa de 1,5 s', async () => {
    const { doc, main, caja, cuerpo } = entorno();
    const { win, pausas } = ventana();
    const load = vi.fn().mockRejectedValueOnce(new Error('HTTP 503')).mockResolvedValueOnce(BUENO);
    await montarAreas(doc, PIEZAS, 'data/ocupados-sector/espana.json', load, win);
    expect(load.mock.calls).toEqual([['data/ocupados-sector/espana.json'], ['data/ocupados-sector/espana.json']]);
    expect(pausas).toEqual([1500]);
    expect(main).toHaveLength(1);
    expect(cuerpo.innerHTML).not.toContain('relaciones-aviso');
    expect(cuerpo.innerHTML).toContain('data-testid="grafico-ocupados-tabla"');
    expect(caja.innerHTML.split('data-testid="relaciones-area"')).toHaveLength(5);
  });
  it('si falla siempre, muestra el aviso tras 3 intentos con 2 pausas de 1,5 s', async () => {
    const { doc, main, caja, cuerpo } = entorno();
    const { win, pausas } = ventana();
    const load = vi.fn(() => Promise.reject(new Error('HTTP 503')));
    await montarAreas(doc, PIEZAS, 'u', load, win);
    expect(load).toHaveBeenCalledTimes(3);
    expect(pausas).toEqual([1500, 1500]);
    expect(main).toHaveLength(1);
    expect(main[0]).toContain('data-testid="relaciones-ocupados-cargando"');
    expect(cuerpo.innerHTML).toBe('<div data-testid="mensaje-error"><p class="notice oc-aviso" role="status" data-testid="relaciones-aviso">No se han podido cargar los datos de ocupados por sector. Vuelve a intentarlo más tarde.</p></div>');
    expect(caja.innerHTML).toBe('');
  });
});
