import { describe, expect, it } from 'vitest';
import { CRUCE_PERIODOS_PATH, PARO, periodosComunes, periodosRentaParo, RENTA, type CruceSource } from './cruce.js';
import { DISPERSION_RUTAS } from './dispersion-view.js';
import { animarPuntos, aniosDe, conectarAnio, montarDispersion, opcionesAnio, pintarDispersion, posiciones, puntosDe, type NodoDisp, type PuntoDisp, type WinDisp } from './relaciones-view.js';

const ind = (datos: Record<string, number>): CruceSource['indicadores'][string] => ({ nombre: 'n', unidad: 'u', fuente: 'f', territorios: { x: { nombre: 'X', datos } } });
const src = (a: Record<string, number>, b: Record<string, number>): CruceSource => ({ fecha_descarga: '2026-01-01', indicadores: { [RENTA]: ind(a), [PARO]: ind(b) } });

describe('años con renta y paro (SC-DISP-1-1-1, 1-2-1, 1-3-1)', () => {
  const s = src({ '2019': 1, '2020': 1, '2021': 1, '2022': 1 }, { '2018': 1, '2019': 1, '2020': 1, '2021': 1 });
  it('solo los años de las dos series, de menor a mayor', () => {
    expect(periodosComunes(s, RENTA, PARO)).toEqual(['2019', '2020', '2021']);
    expect(periodosRentaParo(s)).toEqual({ ok: true, value: { periodos: ['2019', '2020', '2021'] } });
  });
  it('sin indicador o sin años comunes: vacío y 404', () => {
    expect(periodosComunes(s, 'nada', PARO)).toEqual([]);
    expect(periodosComunes(s, RENTA, 'nada')).toEqual([]);
    expect(periodosRentaParo(src({ '2020': 1 }, { '2021': 1 }))).toEqual({ ok: false, status: 404, error: 'Sin datos de ese periodo' });
  });
  it('rutas', () => {
    expect(CRUCE_PERIODOS_PATH).toBe('/data/cruce/renta-neta-media-persona/tasa-paro/periodos.json');
    expect(DISPERSION_RUTAS).toEqual({ periodos: 'data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', cruce: 'cruce?indicador_a=renta-neta-media-persona&indicador_b=tasa-paro&periodo=' });
  });
});

describe('selector y animación en el navegador', () => {
  it('aniosDe filtra, ordena y rechaza lo inválido; opcionesAnio marca el elegido', () => {
    expect(aniosDe({ periodos: ['2021', '2019', '2019', 'x', 2020, '20'] })).toEqual(['2019', '2021']);
    for (const x of [null, {}, { periodos: 'a' }]) expect(() => aniosDe(x)).toThrow('años');
    expect(opcionesAnio(['2020', '2021'], '2021')).toBe('<option value="2020">2020</option><option value="2021" selected>2021</option>');
  });

  const punto = (nombre: string, cx: string, cy: string): PuntoDisp & { at: Record<string, string>; log: string[] } => {
    const at: Record<string, string> = { 'data-territorio': nombre, cx, cy };
    const log: string[] = [];
    return { at, log, getAttribute: (k) => at[k] ?? null, setAttribute: (k, v) => { at[k] = v; log.push(`${k}=${v}`); }, getBoundingClientRect: () => { log.push('reflow'); return {}; } };
  };
  const caja = (ps: PuntoDisp[]): NodoDisp => ({ innerHTML: '', textContent: null, clientWidth: 0, querySelectorAll: () => ps });

  it('sin querySelectorAll no hay puntos', () => {
    expect(puntosDe({ innerHTML: '', textContent: null, clientWidth: 0 })).toEqual([]);
    expect([...posiciones({ innerHTML: '', textContent: null, clientWidth: 0 })]).toEqual([]);
  });
  it('los puntos que estaban salen de su posición anterior y llegan a la nueva tras forzar el estilo; los nuevos aparecen', () => {
    const a = punto('A', '10', '20');
    const b = punto('B', '30', '40');
    const antes = new Map([['A', ['1', '2']]]);
    animarPuntos(caja([a, b]), antes);
    expect(a.log).toEqual(['cx=1', 'cy=2', 'reflow', 'cx=10', 'cy=20', 'opacity=1']);
    expect(b.log).toEqual(['opacity=0', 'reflow', 'cx=30', 'cy=40', 'opacity=1']);
    expect([...posiciones(caja([a, b]))]).toEqual([['A', ['10', '20']], ['B', ['30', '40']]]);
  });
  it('pintarDispersion dibuja, anima y escribe la nota', () => {
    const c = { innerHTML: '', textContent: null, clientWidth: 640 } as NodoDisp;
    const n = { innerHTML: '', textContent: null, clientWidth: 0 } as NodoDisp;
    const win: WinDisp = { cruceEstado: null, addEventListener: () => undefined, setTimeout: () => undefined };
    pintarDispersion(c, n, { periodo: '2020', territorios: [{ codigo: 'a', nombre: 'A', valor_a: 1, valor_b: 2 }] }, win);
    expect(c.innerHTML).toContain('data-anio="2020"');
    expect(n.textContent).toBe('1 territorios, año 2020');
    pintarDispersion(c, null, { periodo: '2021', territorios: [{ codigo: 'a', nombre: 'A', valor_a: 1, valor_b: 2 }] }, win);
    expect(c.innerHTML).toContain('data-anio="2021"');
  });

  const DATOS = (p: string): unknown => ({ periodo: p, territorios: [{ codigo: 'a', nombre: 'A', valor_a: p === '2020' ? 1 : 5, valor_b: 2 }] });
  const nodos = (): { control: NodoDisp; selector: NodoDisp; change: () => void } => {
    let change = (): void => undefined;
    return {
      control: { innerHTML: '', textContent: null, clientWidth: 0, hidden: true },
      selector: { innerHTML: '', textContent: null, clientWidth: 0, value: '', addEventListener: (_t, f) => { change = f; } },
      change: () => change(),
    };
  };
  it('conectarAnio ofrece los años, elige el actual y pinta el año pedido; una respuesta vieja no pisa a la nueva', async () => {
    const { control, selector, change } = nodos();
    const pintados: string[] = [];
    const resolvers: Array<(v: unknown) => void> = [];
    conectarAnio(control, selector, { periodos: ['2020', '2021'] }, '2021', () => new Promise((r) => resolvers.push(r)), (d) => pintados.push(d.periodo));
    expect(selector.innerHTML).toBe(opcionesAnio(['2020', '2021'], '2021'));
    expect([selector.value, control.hidden]).toEqual(['2021', false]);
    selector.value = '2020';
    change();
    selector.value = '2021';
    change();
    (resolvers[1] as (v: unknown) => void)(DATOS('2021'));
    (resolvers[0] as (v: unknown) => void)(DATOS('2020'));
    await new Promise((r) => setTimeout(r, 0));
    expect(pintados).toEqual(['2021']);
  });
  it('si el año actual no está en la lista, se añade; un fallo al pedir deja el gráfico como está', async () => {
    const { control, selector, change } = nodos();
    const pintados: string[] = [];
    conectarAnio(control, selector, { periodos: ['2020'] }, '2022', () => Promise.reject(new Error('x')), (d) => pintados.push(d.periodo));
    expect(selector.innerHTML).toBe(opcionesAnio(['2020', '2022'], '2022'));
    change();
    await new Promise((r) => setTimeout(r, 0));
    expect(pintados).toEqual([]);
  });

  /** Caja que apunta, en cada dibujo con puntos, si la etiqueta del selector estaba oculta. */
  const cajaQueMira = (control: NodoDisp): NodoDisp & { ocultoAlPintar: Array<boolean | undefined> } => {
    let html = '';
    const ocultoAlPintar: Array<boolean | undefined> = [];
    return {
      ocultoAlPintar,
      textContent: null,
      clientWidth: 640,
      get innerHTML() { return html; },
      set innerHTML(v: string) {
        html = v;
        if (v.includes('dispersion-point')) ocultoAlPintar.push(control.hidden);
      },
    };
  };
  const montar = async (respuestas: Record<string, unknown>, quitar: string[] = [], conRutas = true, retraso: Record<string, Promise<void>> = {}) => {
    const { control, selector, change } = nodos();
    const c = cajaQueMira(control);
    const n = { innerHTML: '', textContent: null, clientWidth: 0 } as NodoDisp;
    const ids: Record<string, NodoDisp> = { 'rel-dispersion': c, 'rel-dispersion-aviso': n, 'rel-dispersion-control': control, 'rel-dispersion-anio': selector };
    for (const q of quitar) delete ids[q];
    const pedidos: string[] = [];
    const load = async (u: string): Promise<unknown> => {
      pedidos.push(u);
      await retraso[u];
      if (u in respuestas) return respuestas[u];
      throw new Error('404');
    };
    const win: WinDisp = { cruceEstado: null, addEventListener: () => undefined, setTimeout: (f) => { f(); return 0; } };
    const fin = montarDispersion({ getElementById: (i) => ids[i] ?? null }, load, win, 'f.json', conRutas ? DISPERSION_RUTAS : undefined);
    return { fin, c, n, selector, control, change, pedidos };
  };
  const BIEN = { 'f.json': DATOS('2021'), [DISPERSION_RUTAS.periodos]: { periodos: ['2019', '2020', '2021'] }, [`${DISPERSION_RUTAS.cruce}2020`]: DATOS('2020') };
  it('montarDispersion con selector: el año por defecto es el del fichero y cambiar pide solo «cruce»', async () => {
    const r = await montar(BIEN);
    await r.fin;
    expect(r.selector.value).toBe('2021');
    expect(r.selector.innerHTML).toBe(opcionesAnio(['2019', '2020', '2021'], '2021'));
    r.selector.value = '2020';
    r.change();
    await new Promise((x) => setTimeout(x, 0));
    expect(r.c.innerHTML).toContain('data-anio="2020"');
    expect(r.pedidos.at(-1)).toBe(`${DISPERSION_RUTAS.cruce}2020`);
    expect(r.c.ocultoAlPintar).toEqual([false, false]);
  });
  it('el selector ya se ve en el primer dibujo: los puntos no se mueven al aparecer la etiqueta (SC-DISP-2-3-2)', async () => {
    let soltar = (): void => undefined;
    const espera = new Promise<void>((r) => { soltar = r; });
    const r = await montar(BIEN, [], true, { 'f.json': espera });
    await new Promise((x) => setTimeout(x, 0));
    expect(r.pedidos).toEqual(['f.json', DISPERSION_RUTAS.periodos]);
    expect(r.c.ocultoAlPintar).toEqual([]);
    soltar();
    await r.fin;
    expect(r.c.ocultoAlPintar).toEqual([false]);
    expect(r.control.hidden).toBe(false);
  });
  it('sin fichero de años o con años inválidos no hay selector pero el gráfico sigue', async () => {
    const sin = await montar({ 'f.json': DATOS('2021') });
    await sin.fin;
    expect(sin.control.hidden).toBe(true);
    expect(sin.c.innerHTML).toContain('data-anio="2021"');
    expect(sin.c.ocultoAlPintar).toEqual([true]);
    const mal = await montar({ 'f.json': DATOS('2021'), [DISPERSION_RUTAS.periodos]: { periodos: 3 } });
    await mal.fin;
    expect(mal.control.hidden).toBe(true);
    expect(mal.c.innerHTML).toContain('data-anio="2021"');
    expect(mal.c.ocultoAlPintar).toEqual([true]);
  });
  it('sin rutas, sin etiqueta o sin selector no se piden años y el gráfico se dibuja', async () => {
    for (const [quitar, conRutas] of [[[], false], [['rel-dispersion-control'], true], [['rel-dispersion-anio'], true]] as Array<[string[], boolean]>) {
      const r = await montar(BIEN, quitar, conRutas);
      await r.fin;
      expect(r.pedidos).toEqual(['f.json']);
      expect(r.c.innerHTML).toContain('data-anio="2021"');
      expect(r.control.hidden).toBe(true);
    }
  });
  it('si los datos fallan, aviso de error aunque haya años y sin selector', async () => {
    const r = await montar({ [DISPERSION_RUTAS.periodos]: { periodos: ['2021'] } });
    await r.fin;
    expect(r.c.innerHTML).toBe('');
    expect(r.n.textContent).toContain('No se han podido cargar');
    expect(r.control.hidden).toBe(true);
  });
});
