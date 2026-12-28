import { describe, expect, it } from 'vitest';
import { anioDePath, cruceAnioPath, CRUCE_PERIODOS_PATH, cruceRentaParoAnio, PARO, periodosComunes, periodosRentaParo, RENTA, type CruceSource } from './cruce.js';
import { DISPERSION_RUTAS } from './dispersion-view.js';
import { RELACIONES_STYLE } from './relaciones-page.js';
import { animarPuntos, aniosDe, conectarAnio, desplazamiento, montarDispersion, opcionesAnio, pintarDispersion, posiciones, puntosDe, type NodoDisp, type PuntoDisp, type WinDisp } from './relaciones-view.js';

const ind = (datos: Record<string, number>): CruceSource['indicadores'][string] => ({ nombre: 'n', unidad: 'u', fuente: 'f', territorios: { x: { nombre: 'X', datos } } });
const src = (a: Record<string, number>, b: Record<string, number>): CruceSource => ({ fecha_descarga: '2026-01-01', indicadores: { [RENTA]: ind(a), [PARO]: ind(b) } });

describe('años con renta y paro (SC-DISP-1-1-1, 1-2-1, 1-3-1)', () => {
  const s = src({ '2019': 1, '2020': 1, '2021': 1, '2022': 1 }, { '2018': 1, '2019': 1, '2020': 1, '2021': 1 });
  it('solo los años de las dos series, de menor a mayor', () => {
    expect(periodosComunes(s, RENTA, PARO)).toEqual(['2019', '2020', '2021']);
    expect(periodosRentaParo(s)).toMatchObject({ ok: true, value: { periodos: ['2019', '2020', '2021'] } });
  });
  it('sin indicador o sin años comunes: vacío y 404', () => {
    expect(periodosComunes(s, 'nada', PARO)).toEqual([]);
    expect(periodosComunes(s, RENTA, 'nada')).toEqual([]);
    expect(periodosRentaParo(src({ '2020': 1 }, { '2021': 1 }))).toEqual({ ok: false, status: 404, error: 'Sin datos de ese periodo' });
  });
  it('rutas', () => {
    expect(CRUCE_PERIODOS_PATH).toBe('/data/cruce/renta-neta-media-persona/tasa-paro/periodos.json');
    expect(DISPERSION_RUTAS).toStrictEqual({ periodos: 'data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', cruce: 'data/cruce/renta-neta-media-persona/tasa-paro/' });
    expect(cruceAnioPath('2020')).toBe('/data/cruce/renta-neta-media-persona/tasa-paro/2020.json');
  });
  it('el fichero de cada año: su año, y nada para otras rutas', () => {
    expect(anioDePath('/data/cruce/renta-neta-media-persona/tasa-paro/2020.json')).toBe('2020');
    for (const p of ['/data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', '/data/cruce/renta-neta-media-persona/tasa-paro/20201.json', 'x/data/cruce/renta-neta-media-persona/tasa-paro/2020.json', '/data/cruce/renta-neta-media-persona/tasa-paro/2020.json.x', '/data/cruce/renta-neta-media-persona/tasa-paro/2020xjson', '/data/cruce/renta-neta-media-persona/tasa-paro/202.json']) expect(anioDePath(p)).toBeUndefined();
  });
  it('la respuesta de «cruce» de un año trae ese año en las dos series', () => {
    const r = cruceRentaParoAnio(s, '2020');
    expect(r.ok && [r.value.periodo, r.value.territorios]).toStrictEqual(['2020', [{ codigo: 'x', nombre: 'X', valor_a: 1, valor_b: 1 }]]);
    expect(cruceRentaParoAnio(s, '2022').ok).toBe(false);
  });
});

const punto = (nombre: string, cx: string, cy: string): PuntoDisp & { at: Record<string, string>; log: string[] } => {
  const at: Record<string, string> = { 'data-territorio': nombre, cx, cy };
  const log: string[] = [];
  const style = { get transform() { return at.transform ?? ''; }, set transform(v: string) { at.transform = v; log.push(`transform=${v}`); } };
  return { at, log, style, getAttribute: (k) => at[k] ?? null, setAttribute: (k, v) => { at[k] = v; log.push(`${k}=${v}`); }, getBoundingClientRect: () => { log.push('reflow'); return {}; } };
};
const caja = (ps: PuntoDisp[]): NodoDisp => ({ innerHTML: '', textContent: null, clientWidth: 0, querySelectorAll: () => ps });

const DATOS = (p: string): unknown => ({ periodo: p, territorios: [{ codigo: 'a', nombre: 'A', valor_a: p === '2020' ? 1 : 5, valor_b: 2 }] });
const nodos = (): { control: NodoDisp; selector: NodoDisp; change: () => void } => {
  let change = (): void => undefined;
  return {
    control: { innerHTML: '', textContent: null, clientWidth: 0, hidden: true },
    selector: { innerHTML: '', textContent: null, clientWidth: 0, value: '', addEventListener: (_t, f) => { change = f; } },
    change: () => change(),
  };
};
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
const montar = (respuestas: Record<string, unknown>, quitar: string[] = [], conRutas = true, retraso: Record<string, Promise<void>> = {}) => {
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
const BIEN = { 'f.json': DATOS('2021'), [DISPERSION_RUTAS.periodos]: { periodos: ['2019', '2020', '2021'] }, [`${DISPERSION_RUTAS.cruce}2020.json`]: DATOS('2020') };

describe('selector y animación en el navegador', () => {
  it('aniosDe filtra, ordena y rechaza lo inválido; opcionesAnio marca el elegido', () => {
    expect(aniosDe({ periodos: ['2021', '2019', '2019', 'x', 2020, '20'] })).toEqual(['2019', '2021']);
    for (const x of [null, {}, { periodos: 'a' }]) expect(() => aniosDe(x)).toThrow('años');
    expect(opcionesAnio(['2020', '2021'], '2021')).toBe('<option value="2020">2020</option><option value="2021" selected>2021</option>');
  });

  it('sin querySelectorAll no hay puntos', () => {
    expect(puntosDe({ innerHTML: '', textContent: null, clientWidth: 0 })).toEqual([]);
    expect([...posiciones({ innerHTML: '', textContent: null, clientWidth: 0 })]).toEqual([]);
  });
  it('los puntos que estaban salen de su posición anterior (transform) y vuelven a cero tras forzar el estilo; los nuevos aparecen; cx y cy no cambian', () => {
    const a = punto('A', '10', '20.5');
    const b = punto('B', '30', '40');
    const antes = new Map([['A', ['1', '2']]]);
    animarPuntos(caja([a, b]), antes);
    expect(a.log).toEqual(['transform=translate(-9px,-18.5px)', 'reflow', 'transform=', 'opacity=1']);
    expect(b.log).toEqual(['opacity=0', 'reflow', 'transform=', 'opacity=1']);
    expect(desplazamiento(punto('C', '5', '7'), ['8', '3'])).toBe('translate(3px,-4px)');
    expect([...posiciones(caja([a, b]))]).toEqual([['A', ['10', '20.5']], ['B', ['30', '40']]]);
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

});

describe('conectarAnio', () => {
  it('conectarAnio ofrece los años, elige el actual y pinta el año pedido; una respuesta vieja no pisa a la nueva', async () => {
    const { control, selector, change } = nodos();
    const pintados: string[] = [];
    const resolvers: Array<(v: unknown) => void> = [];
    conectarAnio({ control, selector }, { periodos: ['2020', '2021'] }, '2021', () => new Promise((r) => resolvers.push(r)), (d) => pintados.push(d.periodo));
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
    conectarAnio({ control, selector }, { periodos: ['2020'] }, '2022', () => Promise.reject(new Error('x')), (d) => pintados.push(d.periodo));
    expect(selector.innerHTML).toBe(opcionesAnio(['2020', '2022'], '2022'));
    change();
    await new Promise((r) => setTimeout(r, 0));
    expect(pintados).toEqual([]);
  });

});

describe('montarDispersion con selector de año', () => {
  it('montarDispersion con selector: el año por defecto es el del fichero y cambiar pide solo «cruce»', async () => {
    const r = montar(BIEN);
    await r.fin;
    expect(r.selector.value).toBe('2021');
    expect(r.selector.innerHTML).toBe(opcionesAnio(['2019', '2020', '2021'], '2021'));
    r.selector.value = '2020';
    r.change();
    await new Promise((x) => setTimeout(x, 0));
    expect(r.c.innerHTML).toContain('data-anio="2020"');
    expect(r.pedidos.at(-1)).toBe(`${DISPERSION_RUTAS.cruce}2020.json`);
    expect(r.c.ocultoAlPintar).toEqual([true, false]);
  });
  it('el año por defecto se dibuja sin esperar a los años del selector, que se piden a la vez', async () => {
    let soltar = (): void => undefined;
    const espera = new Promise<void>((r) => { soltar = r; });
    const r = montar(BIEN, [], true, { [DISPERSION_RUTAS.periodos]: espera });
    await new Promise((x) => setTimeout(x, 0));
    expect(r.pedidos).toEqual([DISPERSION_RUTAS.periodos, 'f.json']);
    expect(r.c.ocultoAlPintar).toEqual([true]);
    expect(r.c.innerHTML).toContain('data-anio="2021"');
    expect(r.control.hidden).toBe(true);
    soltar();
    await r.fin;
    expect(r.control.hidden).toBe(false);
    expect(r.selector.value).toBe('2021');
    expect(r.c.ocultoAlPintar).toEqual([true]);
  });
});

describe('montarDispersion sin selector de año', () => {
  it('sin fichero de años o con años inválidos no hay selector pero el gráfico sigue', async () => {
    const sin = montar({ 'f.json': DATOS('2021') });
    await sin.fin;
    expect(sin.control.hidden).toBe(true);
    expect(sin.c.innerHTML).toContain('data-anio="2021"');
    expect(sin.c.ocultoAlPintar).toEqual([true]);
    const mal = montar({ 'f.json': DATOS('2021'), [DISPERSION_RUTAS.periodos]: { periodos: 3 } });
    await mal.fin;
    expect(mal.control.hidden).toBe(true);
    expect(mal.c.innerHTML).toContain('data-anio="2021"');
    expect(mal.c.ocultoAlPintar).toEqual([true]);
  });
  it('sin rutas, sin etiqueta o sin selector no se piden años y el gráfico se dibuja', async () => {
    for (const [quitar, conRutas] of [[[], false], [['rel-dispersion-control'], true], [['rel-dispersion-anio'], true]] as Array<[string[], boolean]>) {
      const r = montar(BIEN, quitar, conRutas);
      await r.fin;
      expect(r.pedidos).toEqual(['f.json']);
      expect(r.c.innerHTML).toContain('data-anio="2021"');
      expect(r.control.hidden).toBe(true);
    }
  });
  it('si los datos fallan, aviso de error aunque haya años y sin selector', async () => {
    const r = montar({ [DISPERSION_RUTAS.periodos]: { periodos: ['2021'] } });
    await r.fin;
    expect(r.c.innerHTML).toBe('');
    expect(r.n.textContent).toContain('No se han podido cargar');
    expect(r.control.hidden).toBe(true);
  });
});

describe('hoja de la dispersión con selector de año', () => {
  it('los puntos se animan con transform y opacidad en 0,3 s (sin animación con prefers-reduced-motion) y la etiqueta oculta guarda su sitio', () => {
    for (const regla of [
      '@media (prefers-reduced-motion:no-preference){.punto-disp{transition:transform .3s ease-out,opacity .3s ease-out}}',
      '@media (prefers-reduced-motion:reduce){.punto-disp{transition:none}}',
      '.rel-disp-anio{display:flex;gap:var(--space-2);align-items:center;margin-bottom:var(--space-4);font-weight:700}.rel-disp-anio[hidden]{display:flex;visibility:hidden}',
      '.rel-disp-anio select{font:inherit;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2)}',
    ]) expect(RELACIONES_STYLE).toContain(regla);
    expect(RELACIONES_STYLE).not.toMatch(/transition:[^}]*\bc[xy]\b/);
  });
});

describe('estado de la descarga que lleva la nota de la dispersión', () => {
  const FALLO = '{"ultima_descarga":"2026-11-15","fallo":true}';
  const GUARDADOS = '1 territorios, año 2021. Se muestran los últimos datos guardados: datos del 15/11/2026.';
  const preparar = () => {
    const { control, selector, change } = nodos();
    const [c, n] = [cajaQueMira(control), { innerHTML: '', textContent: null, clientWidth: 0 } as NodoDisp];
    const ids: Record<string, NodoDisp> = { 'rel-dispersion': c, 'rel-dispersion-aviso': n, 'rel-dispersion-control': control, 'rel-dispersion-anio': selector };
    const oyentes = new Map<string, () => void>();
    const win: WinDisp = { cruceEstado: null, addEventListener: (t, f) => { oyentes.set(t, f); }, setTimeout: (f) => { f(); return 0; } };
    let soltarAnios = (): void => undefined;
    const anios = new Promise<void>((r) => { soltarAnios = r; });
    const estados: Record<string, string | null> = { 'f.json': FALLO, [DISPERSION_RUTAS.periodos]: null, [`${DISPERSION_RUTAS.cruce}2020.json`]: '{"ultima_descarga":"2026-12-01","fallo":false}' };
    const load = async (u: string): Promise<unknown> => {
      if (u === DISPERSION_RUTAS.periodos) await anios;
      win.cruceEstado = estados[u] ?? null;
      return BIEN[u];
    };
    const fin = montarDispersion({ getElementById: (i) => ids[i] ?? null }, load, win, 'f.json', DISPERSION_RUTAS);
    return { fin, n, win, oyentes, soltarAnios, selector, change };
  };
  it('los años del selector, que llegan después, no borran el aviso de datos guardados (ni al redibujar)', async () => {
    const { fin, n, win, oyentes, soltarAnios } = preparar();
    await new Promise((r) => setTimeout(r, 0));
    expect(n.textContent).toBe(GUARDADOS);
    soltarAnios();
    await fin;
    expect(win.cruceEstado).toBeNull();
    oyentes.get('resize')?.();
    expect(n.textContent).toBe(GUARDADOS);
  });
  it('al cambiar de año la nota usa el estado de la respuesta de ese año', async () => {
    const { fin, n, soltarAnios, selector, change } = preparar();
    await new Promise((r) => setTimeout(r, 0));
    soltarAnios();
    await fin;
    expect(n.textContent).toBe(GUARDADOS);
    selector.value = '2020';
    change();
    await new Promise((r) => setTimeout(r, 0));
    expect(n.textContent).toBe('1 territorios, año 2020');
  });
});
