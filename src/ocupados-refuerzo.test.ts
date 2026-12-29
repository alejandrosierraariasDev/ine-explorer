import { describe, expect, it } from 'vitest';
import { TERRITORIOS } from './ocupados.js';
import { detalleHtml, graficoAreas, montarAreas, repartir, selectorHtml, type DocAreas, type Fila, type PiezasAreas, type WinAreas } from './ocupados-view.js';

// Refuerzo de la sección de ocupados: reparto por mayor resto, sectores ocultos, total del detalle, selector exacto,
// aviso de carga al cambiar de territorio y redibujo solo del territorio vigente.
const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const fila = (periodo: string, a: number, i: number, c: number, s: number): Fila => ({ periodo, agricultura: a, industria: i, construccion: c, servicios: s });
const DOS = [fila('2026-T1', 1, 2, 3, 4), fila('2026-T2', 2, 2, 2, 4)];

describe('repartir: mayor resto', () => {
  it('la décima que sobra va al de mayor resto, aunque no sea el primero', () => {
    expect(repartir([1, 2])).toEqual([333, 667]);
  });
  it('las décimas que sobran van por orden de resto, no de valor ni de posición', () => {
    expect(repartir([2, 1, 4])).toEqual([286, 143, 571]);
  });
});

describe('graficoAreas con un sector oculto', () => {
  const svg = graficoAreas(DOS, 600, NOMBRES, 'miles', ['agricultura']);
  it('no deja nada en el sitio del área oculta', () => {
    expect(svg).toContain('</text><g class="oc-g oc-g-industria"');
  });
  it('no deja nada en el sitio del nombre oculto', () => {
    expect(svg).toMatch(/visibility="hidden"\/><text class="oc-nombre" x="504" y="[\d.]+">Industria<\/text>/);
  });
});

describe('detalleHtml en miles', () => {
  it('el total es la suma con todos sus decimales, sin redondear a uno ni el signo de porcentaje', () => {
    expect(detalleHtml(fila('2026-T2', 1, 2, 3, 4.25), NOMBRES, 'miles', [])).toContain('data-testid="grafico-ocupados-detalle-valor-total">10,25</span>');
  });
});

describe('selectorHtml: salida exacta', () => {
  it('solo la primera opción va elegida y las demás no llevan nada más', () => {
    const terr = [
      { nombre: 'España', slug: 'espana' },
      { nombre: 'Galicia', slug: 'galicia' },
    ];
    expect(selectorHtml(terr)).toBe(
      '<div data-testid="filtros-sectores"><label class="oc-territorio" data-testid="filtro-cambio-sectores">Territorio <select class="oc-select" id="oc-territorio" data-testid="filtro-territorio"><option value="espana" selected>España</option><option value="galicia">Galicia</option></select></label></div>',
    );
  });
});

describe('TERRITORIOS', () => {
  it('España y las 17 comunidades, en el orden del selector', () => {
    expect(TERRITORIOS.map((t) => `${t.nombre}|${t.slug}`)).toEqual([
      'España|espana',
      'Andalucía|andalucia',
      'Aragón|aragon',
      'Asturias|asturias',
      'Baleares|baleares',
      'Canarias|canarias',
      'Cantabria|cantabria',
      'Castilla y León|castilla-y-leon',
      'Castilla-La Mancha|castilla-la-mancha',
      'Cataluña|cataluna',
      'Comunidad Valenciana|comunidad-valenciana',
      'Extremadura|extremadura',
      'Galicia|galicia',
      'Madrid|madrid',
      'Murcia|murcia',
      'Navarra|navarra',
      'País Vasco|pais-vasco',
      'La Rioja|la-rioja',
    ]);
  });
});

const respuesta = (s: number): unknown => ({ datos: [fila('2026-T1', 1, 2, 3, s), fila('2026-T2', 1, 2, 3, s)] });
const PIEZAS: PiezasAreas = {
  estilo: '',
  marco: '<section>(<!--cuerpo-->)</section>',
  nombres: NOMBRES,
  seccion: { marco: '<!--relaciones-ocupados-->', script: 'd.js' },
  territorios: [
    { nombre: 'España', slug: 'espana' },
    { nombre: 'Andalucía', slug: 'andalucia' },
    { nombre: 'Cataluña', slug: 'cataluna' },
  ],
};
const CARGANDO = '<p class="notice oc-aviso" role="status" data-testid="relaciones-ocupados-cargando">Cargando los datos de ocupados por sector…</p>';

interface Entorno {
  doc: DocAreas;
  win: WinAreas;
  caja: { innerHTML: string; clientWidth: number };
  cuerpo: { innerHTML: string };
  tipos: string[];
  resize: Array<() => void>;
  elegir: (slug: string) => void;
}

function entorno(): Entorno {
  const caja = { innerHTML: '', clientWidth: 700 };
  const cuerpo = { innerHTML: '' };
  const tipos: string[] = [];
  const resize: Array<() => void> = [];
  const oyentes: Array<() => void> = [];
  const selector = {
    value: 'espana',
    addEventListener: (tipo: string, l: () => void): void => {
      tipos.push(tipo);
      oyentes.push(l);
    },
  };
  const nodos: Record<string, unknown> = { main: { insertAdjacentHTML: () => undefined } };
  const ids: Record<string, unknown> = { 'oc-grafico': caja, 'oc-cuerpo': cuerpo, 'oc-territorio': selector };
  const doc = {
    head: { insertAdjacentHTML: () => undefined, appendChild: () => undefined },
    createElement: () => ({ src: '' }),
    querySelector: (s: string) => nodos[s] ?? null,
    getElementById: (id: string) => ids[id] ?? null,
  } as unknown as DocAreas;
  const win: WinAreas = {
    addEventListener: (tipo: string, l: () => void): void => {
      if (tipo === 'resize') resize.push(l);
    },
  };
  const elegir = (slug: string): void => {
    selector.value = slug;
    oyentes.forEach((l) => l());
  };
  return { doc, win, caja, cuerpo, tipos, resize, elegir };
}

const vaciar = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** Carga en la que la respuesta de Andalucía espera a que el test la suelte. */
function cargaConEspera(): { load: (u: string) => Promise<unknown>; soltar: () => void } {
  let soltar = (): void => undefined;
  const andalucia = new Promise<unknown>((resolve) => {
    soltar = () => resolve(respuesta(10));
  });
  const inmediatas: Record<string, unknown> = { 'd/espana.json': respuesta(4), 'd/cataluna.json': respuesta(20) };
  const load = (u: string): Promise<unknown> => (u === 'd/andalucia.json' ? andalucia : Promise.resolve(inmediatas[u]));
  return { load, soltar: () => soltar() };
}

describe('montarAreas: cambio de territorio', () => {
  it('oye el cambio del selector y, mientras llega la respuesta, solo muestra el aviso de carga', async () => {
    const e = entorno();
    const { load } = cargaConEspera();
    await montarAreas(e.doc, PIEZAS, 'd/espana.json', load, e.win);
    expect(e.tipos).toEqual(['change']);
    e.elegir('andalucia');
    await vaciar();
    expect(e.cuerpo.innerHTML).toBe(CARGANDO);
  });
  it('una respuesta que llega tarde no sustituye a la del territorio vigente', async () => {
    const e = entorno();
    const { load, soltar } = cargaConEspera();
    await montarAreas(e.doc, PIEZAS, 'd/espana.json', load, e.win);
    e.elegir('andalucia');
    e.elegir('cataluna');
    await vaciar();
    soltar();
    await vaciar();
    expect(e.cuerpo.innerHTML).toContain('76,9 %');
  });
});

describe('montarAreas: redibujo al cambiar el tamaño de la ventana', () => {
  it('redibuja la carga inicial mientras sigue vigente', async () => {
    const e = entorno();
    await montarAreas(e.doc, PIEZAS, 'd/espana.json', cargaConEspera().load, e.win);
    e.caja.innerHTML = '';
    (e.resize[0] as () => void)();
    expect(e.caja.innerHTML).toContain('<svg');
  });
  it('tras elegir otro territorio, solo redibuja el gráfico del territorio vigente', async () => {
    const e = entorno();
    const { load, soltar } = cargaConEspera();
    await montarAreas(e.doc, PIEZAS, 'd/espana.json', load, e.win);
    e.elegir('andalucia');
    soltar();
    await vaciar();
    expect(e.resize).toHaveLength(2);
    e.caja.innerHTML = '';
    (e.resize[0] as () => void)();
    expect(e.caja.innerHTML).toBe('');
    (e.resize[1] as () => void)();
    expect(e.caja.innerHTML).toContain('<svg');
    e.elegir('cataluna');
    await vaciar();
    e.caja.innerHTML = '';
    (e.resize[1] as () => void)();
    expect(e.caja.innerHTML).toBe('');
  });
});
