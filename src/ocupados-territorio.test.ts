import { describe, expect, it, vi } from 'vitest';
import { montarAreas, mostrarOcupados, selectorHtml, urlTerritorio, type DocAreas, type Fila, type PiezasAreas, type Resultado, type WinAreas } from './ocupados-view.js';

// FACT-74: selector de territorio de la sección «Relaciones».
const fila = (periodo: string, s: number): Fila => ({ periodo, agricultura: 1, industria: 2, construccion: 3, servicios: s });
const ESP = { datos: [fila('2026-T1', 4), fila('2026-T2', 4)] };
const AND = { datos: [fila('2026-T1', 10), fila('2026-T2', 10)] };
const CAT = { datos: [fila('2026-T1', 20), fila('2026-T2', 20)] };
const TERR = [
  { nombre: 'España', slug: 'espana' },
  { nombre: 'Andalucía', slug: 'andalucia' },
  { nombre: 'Cataluña', slug: 'cataluna' },
];
const PIEZAS: PiezasAreas = { estilo: '', marco: '<section>(<!--cuerpo-->)</section>', nombres: ['A', 'I', 'C', 'S'], seccion: { marco: '<!--relaciones-ocupados-->', script: 'd.js' }, territorios: TERR };

type Listener = () => void;
function entorno(): { doc: DocAreas; main: string[]; cuerpo: { innerHTML: string }; elegir: (slug: string) => void; resize: Listener[] } {
  const main: string[] = [];
  const caja = { innerHTML: '', clientWidth: 700 };
  const cuerpo = { innerHTML: '' };
  let onChange: Listener = () => undefined;
  const selector = { value: 'espana', addEventListener: (_: string, l: Listener) => (onChange = l) };
  const nodos: Record<string, unknown> = { main: { insertAdjacentHTML: (_: string, h: string) => main.push(h) } };
  const doc = {
    head: { insertAdjacentHTML: () => undefined, appendChild: () => undefined },
    createElement: () => ({ src: '' }),
    querySelector: (s: string) => nodos[s] ?? null,
    getElementById: (id: string) => ({ 'oc-grafico': caja, 'oc-cuerpo': cuerpo, 'oc-territorio': selector })[id] ?? null,
  } as unknown as DocAreas;
  const elegir = (slug: string): void => {
    selector.value = slug;
    onChange();
  };
  return { doc, main, cuerpo, elegir, resize: [] };
}

const sinAyuda = (): WinAreas => ({ addEventListener: vi.fn() });
const respuestas: Record<string, unknown> = { 'd/espana.json': ESP, 'd/andalucia.json': AND, 'd/cataluna.json': CAT };
const load = vi.fn((u: string) => (u in respuestas ? Promise.resolve(respuestas[u]) : Promise.reject(new Error('HTTP 404'))));
const vaciar = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('selectorHtml', () => {
  it('sin territorios no hay selector', () => {
    expect(selectorHtml([])).toBe('');
  });
  it('lista las opciones y deja la primera (España) elegida', () => {
    const h = selectorHtml(TERR);
    expect(h).toContain('data-testid="filtro-territorio"');
    expect(h).toContain('<option value="espana" selected>España</option>');
    expect(h).toContain('<option value="cataluna">Cataluña</option>');
    expect(h.match(/selected/g)).toHaveLength(1);
  });
});

describe('urlTerritorio', () => {
  it('cambia el fichero de la consulta', () => {
    expect(urlTerritorio('data/ocupados-sector/espana.json', 'galicia')).toBe('data/ocupados-sector/galicia.json');
  });
});

describe('montarAreas con selector de territorio', () => {
  it('pone el selector en el bloque', async () => {
    const { doc, main } = entorno();
    await montarAreas(doc, PIEZAS, 'd/espana.json', load, sinAyuda());
    expect(main[0]).toContain('data-testid="filtro-territorio"');
  });
  it('sin territorios no hay selector ni cambio', async () => {
    const { doc, main } = entorno();
    await montarAreas(doc, { ...PIEZAS, territorios: undefined }, 'd/espana.json', load, sinAyuda());
    expect(main[0]).not.toContain('filtro-territorio');
  });
  it('al elegir una comunidad pide su consulta y pinta sus datos; al volver a España, los de la carga inicial sin pedir otra vez', async () => {
    load.mockClear();
    const { doc, cuerpo, elegir } = entorno();
    await montarAreas(doc, PIEZAS, 'd/espana.json', load, sinAyuda());
    const inicial = cuerpo.innerHTML;
    expect(inicial).toContain('40,0 %');
    elegir('andalucia');
    await vaciar();
    expect(load).toHaveBeenLastCalledWith('d/andalucia.json');
    expect(cuerpo.innerHTML).toContain('62,5 %');
    elegir('cataluna');
    await vaciar();
    expect(cuerpo.innerHTML).toContain('76,9 %');
    expect(cuerpo.innerHTML).not.toContain('62,5 %');
    load.mockClear();
    elegir('espana');
    await vaciar();
    expect(load).not.toHaveBeenCalled();
    expect(cuerpo.innerHTML).toBe(inicial);
  });
  it('sin cuerpo, elegir otro territorio pide su consulta sin fallar', async () => {
    const base = entorno();
    const doc: DocAreas = { ...base.doc, getElementById: (id: string) => (id === 'oc-cuerpo' ? null : base.doc.getElementById(id)) };
    load.mockClear();
    await montarAreas(doc, PIEZAS, 'd/espana.json', load, sinAyuda());
    expect(() => {
      base.elegir('andalucia');
    }).not.toThrow();
    await vaciar();
    expect(load).toHaveBeenCalledWith('d/andalucia.json');
    expect(base.cuerpo.innerHTML).toBe('');
  });
});

describe('montarAreas con selector de territorio: fallos', () => {
  it('si la carga de una comunidad falla, muestra el aviso, sin reintentos, y se puede volver a elegir', async () => {
    load.mockClear();
    const { doc, cuerpo, elegir } = entorno();
    await montarAreas(doc, PIEZAS, 'd/espana.json', load, sinAyuda());
    elegir('galicia');
    await vaciar();
    expect(load).toHaveBeenCalledTimes(2);
    expect(cuerpo.innerHTML).toContain('data-testid="mensaje-error"');
    elegir('andalucia');
    await vaciar();
    expect(cuerpo.innerHTML).toContain('62,5 %');
  });
  it('si España falló al cargar, volver a elegirla la pide de nuevo', async () => {
    load.mockClear();
    const { doc, cuerpo, elegir } = entorno();
    const fallo = vi.fn().mockRejectedValueOnce(new Error("x")).mockRejectedValueOnce(new Error("x")).mockRejectedValueOnce(new Error("x")).mockResolvedValue(ESP);
    await montarAreas(doc, PIEZAS, 'd/espana.json', fallo, { addEventListener: vi.fn() });
    expect(cuerpo.innerHTML).toContain('mensaje-error');
    elegir('espana');
    await vaciar();
    expect(cuerpo.innerHTML).toContain('40,0 %');
  });
});

describe('montarAreas con selector de territorio: respuestas tardías y estado', () => {
  it('una respuesta tardía de un territorio ya abandonado se descarta', async () => {
    const { doc, cuerpo, elegir } = entorno();
    const resolvers: Array<(v: unknown) => void> = [];
    const tardia = {
      promise: new Promise<unknown>((r) => {
        resolvers.push(r);
      }),
      resolve: (v: unknown): void => resolvers.forEach((r) => r(v)),
    };
    const rapida = (u: string): unknown => (u.includes('cataluna') ? CAT : ESP);
    const lento = vi.fn((u: string) => (u.includes('andalucia') ? tardia.promise : Promise.resolve(rapida(u))));
    await montarAreas(doc, PIEZAS, 'd/espana.json', lento, sinAyuda());
    elegir('andalucia');
    elegir('cataluna');
    await vaciar();
    tardia.resolve(AND);
    await vaciar();
    expect(cuerpo.innerHTML).toContain('76,9 %');
    expect(cuerpo.innerHTML).not.toContain('62,5 %');
  });
  it('el aviso de último dato bueno de la comunidad usa su propia cabecera de estado', async () => {
    const { doc, cuerpo, elegir } = entorno();
    const win: WinAreas = { addEventListener: vi.fn() };
    const conEstado = vi.fn((u: string) => {
      win.ocupadosEstado = u.includes('andalucia') ? JSON.stringify({ ultima_descarga: '2026-12-18', fallo: true }) : null;
      return Promise.resolve(u.includes('andalucia') ? AND : ESP);
    });
    await montarAreas(doc, PIEZAS, 'd/espana.json', conEstado, win);
    expect(cuerpo.innerHTML).not.toContain('ultimo-dato');
    elegir('andalucia');
    await vaciar();
    expect(cuerpo.innerHTML).toContain('relaciones-aviso-ultimo-dato');
  });
});

describe('mostrarOcupados', () => {
  it('sin cuerpo no hace nada', () => {
    const doc = { getElementById: () => null } as unknown as DocAreas;
    const r: Resultado = { data: ESP, filas: ESP.datos, estado: null };
    expect(() => mostrarOcupados(doc, PIEZAS, r, sinAyuda(), { vigente: () => true, filtros: { slug: 'espana', periodo: '', serie: '' } })).not.toThrow();
  });
});

describe('montarAreas en un documento sin eventos en el selector', () => {
  it('pinta España y no falla si el selector no oye cambios', async () => {
    const { doc, cuerpo } = entorno();
    const sinEventos = { ...doc, getElementById: (id: string) => (id === 'oc-territorio' ? { value: 'espana' } : doc.getElementById(id)) } as unknown as DocAreas;
    await expect(montarAreas(sinEventos, PIEZAS, 'd/espana.json', load, sinAyuda())).resolves.toBeUndefined();
    expect(cuerpo.innerHTML).toContain('2026-T2');
  });
});

describe('montarAreas: periodo de la dirección al cambiar de territorio', () => {
  it('un año que el territorio nuevo no tiene se quita también de la dirección', async () => {
    const { doc, elegir } = entorno();
    const location = { pathname: '/areas.html', search: '?periodo=2026', hash: '' };
    const pushState = (_e: unknown, _t: string, u: string): void => {
      location.search = u.slice(location.pathname.length);
    };
    const win = { addEventListener: vi.fn(), location, history: { pushState }, document: { title: '' } } as unknown as WinAreas;
    const otroAnio = { datos: [fila('2025-T1', 10), fila('2025-T2', 10)] };
    const carga = (u: string): Promise<unknown> => Promise.resolve(u === 'd/andalucia.json' ? otroAnio : ESP);
    await montarAreas(doc, PIEZAS, 'd/espana.json', carga, win);
    elegir('andalucia');
    await vaciar();
    expect(location.search).toBe('?territorio=Andaluc%C3%ADa');
  });
});
