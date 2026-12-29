import { describe, expect, it, vi } from 'vitest';
import {
  pearsonExp,
  textoRExp,
  fuerzaExp,
  fraseExp,
  chartBaseExp,
  fuentesExp,
  partirFuenteExp,
  fuentesHtmlExp,
  marcaPuntoExp,
  tablaDatosExp,
  avisoExp,
  pocosDatosExp,
  cargandoExp,
  cifraExp,
  escExp,
  graficoExp,
  montarExp,
  parExp,
  periodosExp,
  pintarExp,
  posExp,
  propuestaExp,
  puntoExp,
  rutaParExp,
  vistaExp,
  type CruceExp,
  type ElementoExp,
  type PeticionExp,
  type TerritorioCruce,
} from './explorador-view.js';

const T = (nombre: string, valor_a: number, valor_b: number): TerritorioCruce => ({ nombre, valor_a, valor_b });
const TRES = [T('Uno', 10, 5), T('Dos', 20, 7.25), T('Tres', 30, 9)];
const detalleDe = (invertido: boolean, a: string, b: string): string =>
  fuentesHtmlExp([a, b], ['', '']) + tablaDatosExp('Territorio', TRES.map((t) => ({ etiqueta: t.nombre, a: invertido ? t.valor_b : t.valor_a, b: invertido ? t.valor_a : t.valor_b })), a, b);
const CRUCE: CruceExp = { periodo: '2024', territorios: TRES };

describe('piezas del Explorador: texto y escala', () => {
  it('escapa los caracteres de HTML', () => {
    expect(escExp('a&b<c>d"e')).toBe('a&amp;b&lt;c&gt;d&quot;e');
    expect(escExp('&&<<>>""')).toBe('&amp;&amp;&lt;&lt;&gt;&gt;&quot;&quot;');
  });
  it('da una cifra decimal con coma', () => {
    expect(cifraExp(7.25)).toBe('7,3');
    expect(cifraExp(12)).toBe('12');
    expect(cifraExp(0.04)).toBe('0');
    expect(cifraExp(-3.14)).toBe('-3,1');
  });
  it('mapea al rango, o al centro si min = max', () => {
    expect(posExp(15, 10, 20, 100, 300)).toBe(200);
    expect(posExp(10, 10, 20, 100, 300)).toBe(100);
    expect(posExp(20, 10, 20, 100, 300)).toBe(300);
    expect(posExp(5, 5, 5, 100, 300)).toBe(200);
    expect(posExp(12, 10, 20, 280, 30)).toBe(230);
  });
  it('avisa con un texto escapado', () => {
    expect(avisoExp('a<b')).toBe('<p class="exp-aviso" data-testid="explorador-aviso" role="status">a&lt;b</p>');
  });

});

describe('piezas del Explorador: gráfico', () => {
  it('dibuja un punto exacto', () => {
    expect(puntoExp(T('A<b', 1, 2), 80, 280, 1.5, 2)).toBe(
      '<g class="exp-punto-grupo" data-testid="grafico-punto"><circle class="exp-punto" data-testid="chart-point" data-label="A&lt;b" data-a="1.5" data-b="2" cx="80" cy="280" r="6"><title>A&lt;b: 1,5; 2</title></circle></g>',
    );
  });
  it('dibuja el gráfico completo, con sus ejes y sus rótulos', () => {
    const svg = graficoExp(TRES, false, 'Renta', 'Paro');
    expect(svg).toBe(
      '<svg class="exp-svg" data-testid="grafico-propuesto" viewBox="0 0 640 360" role="img" aria-label="Dispersión por territorio: Renta frente a Paro">' +
        '<line class="exp-eje" x1="60" y1="300" x2="620" y2="300"/><line class="exp-eje" x1="60" y1="20" x2="60" y2="300"/>' +
        '<text class="exp-marca" x="80" y="318" text-anchor="start">10</text>' +
        '<text class="exp-marca" x="600" y="318" text-anchor="end">30</text>' +
        '<text class="exp-marca" x="54" y="280" text-anchor="end">5</text>' +
        '<text class="exp-marca" x="54" y="34" text-anchor="end">9</text>' +
        '<text class="exp-titulo-eje" x="340" y="346" text-anchor="middle">Renta</text>' +
        '<text transform="rotate(-90 14 160)" class="exp-titulo-eje" x="14" y="160" text-anchor="middle">Paro</text>' +
        '<g class="exp-punto-grupo" data-testid="grafico-punto"><circle class="exp-punto" data-testid="chart-point" data-label="Uno" data-a="10" data-b="5" cx="80" cy="280" r="6"><title>Uno: 10; 5</title></circle></g>' +
        '<g class="exp-punto-grupo" data-testid="grafico-punto"><circle class="exp-punto" data-testid="chart-point" data-label="Dos" data-a="20" data-b="7.25" cx="340" cy="139.375" r="6"><title>Dos: 20; 7,3</title></circle></g>' +
        '<g class="exp-punto-grupo" data-testid="grafico-punto"><circle class="exp-punto" data-testid="chart-point" data-label="Tres" data-a="30" data-b="9" cx="600" cy="30" r="6"><title>Tres: 30; 9</title></circle></g>' +
        '</svg>',
    );
  });
  it('con el par invertido, A va en el eje y', () => {
    const svg = graficoExp(TRES, true, 'Paro', 'Renta');
    expect(svg).toContain('<text class="exp-marca" x="80" y="318" text-anchor="start">5</text>');
    expect(svg).toContain('<text class="exp-marca" x="54" y="34" text-anchor="end">30</text>');
    expect(svg).toContain('<title>Uno: 5; 10</title>');
  });
  it('anuncia la propuesta', () => {
    expect(propuestaExp(3, '2024')).toBe(
      '<p class="exp-propuesta" data-testid="chart-proposal">Proponemos un gráfico de dispersión por territorio: un punto por cada uno de los 3 territorios en común, con los datos de 2024.</p>',
    );
  });
});

describe('vista del cruce', () => {
  it('con 3 territorios propone y dibuja', () => {
    expect(vistaExp(CRUCE, false, 'renta', 'paro')).toBe(`${propuestaExp(3, '2024')}${chartBaseExp('dispersion', 'Dispersión por territorio: renta frente a paro', graficoExp(TRES, false, 'renta', 'paro'), fraseExp(pearsonExp([10, 20, 30], [5, 7.25, 9]), 'renta', 'paro'), detalleDe(false, 'renta', 'paro'))}`);
  });
  it('con el par invertido, cada eje lleva el nombre del indicador cuyos valores muestra', () => {
    expect(vistaExp(CRUCE, true, 'paro', 'renta')).toBe(`${propuestaExp(3, '2024')}${chartBaseExp('dispersion', 'Dispersión por territorio: paro frente a renta', graficoExp(TRES, true, 'paro', 'renta'), fraseExp(pearsonExp([10, 20, 30], [5, 7.25, 9]), 'paro', 'renta'), detalleDe(true, 'paro', 'renta'))}`);
  });
  it('con 2 territorios solo avisa', () => {
    expect(vistaExp({ periodo: '2024', territorios: TRES.slice(0, 2) }, false, 'a', 'b')).toBe(pocosDatosExp());
  });
  it('con 0 territorios solo avisa', () => {
    expect(vistaExp({ periodo: '2024', territorios: [] }, false, 'a', 'b')).toBe(pocosDatosExp());
  });
});

describe('periodos de la lista', () => {
  it('son los de la lista, en su orden', () => {
    expect(periodosExp({ periodos: ['2022', '2023', '2024'] })).toEqual(['2022', '2023', '2024']);
  });
  it.each([[null], [undefined], [{}], [{ periodos: 'x' }], [{ periodos: [] }], ['x']])('ninguno con %j', (v) => {
    expect(periodosExp(v)).toEqual([]);
  });
});

const elemento = (value = ''): ElementoExp & { cambios: Array<() => void>; tipos: string[] } => {
  const cambios: Array<() => void> = [];
  const tipos: string[] = [];
  return { value, innerHTML: '', cambios, tipos, addEventListener: (t, fn) => {
      cambios.push(fn);
      tipos.push(t);
    } };
};
const espera = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
const NOMBRES = { renta: 'Renta', paro: 'Paro', ipc: 'IPC' };
const ORDEN = ['renta', 'paro', 'ipc'];
const pet = (a: string, b: string, vigente = true): PeticionExp => ({ a, b, nombreA: a, nombreB: b, orden: ORDEN, vigente: () => vigente });
const FALLO = avisoExp('No se han podido cargar los datos del cruce.');

describe('par en el orden de los datos', () => {
  it('directo si A va antes en el orden; invertido si va detrás, con el par en el orden de los datos', () => {
    expect(parExp('renta', 'paro', ORDEN)).toEqual({ x: 'renta', y: 'paro', invertido: false });
    expect(parExp('paro', 'renta', ORDEN)).toEqual({ x: 'renta', y: 'paro', invertido: true });
  });
  it('dos indicadores fuera del orden se piden tal cual, A primero', () => {
    expect(parExp('q', 'w', ORDEN)).toEqual({ x: 'q', y: 'w', invertido: false });
  });
  it('ruta del fichero del par', () => {
    expect(rutaParExp({ x: 'ipc', y: 'paro', invertido: false }, 'periodos')).toBe('data/cruce/ipc/paro/periodos.json');
    expect(rutaParExp({ x: 'ipc', y: 'paro', invertido: true }, '2024')).toBe('data/cruce/ipc/paro/2024.json');
  });
});

describe('pintar', () => {
  it('pide primero los periodos y luego el último, y pinta', async () => {
    const salida = elemento();
    const cargar = vi.fn((r: string) => Promise.resolve(r.endsWith('periodos.json') ? { periodos: ['2023', '2024'] } : CRUCE));
    await pintarExp(salida, cargar, { ...pet('renta', 'paro'), nombreA: 'Renta', nombreB: 'Paro' });
    expect(cargar.mock.calls).toEqual([['data/cruce/renta/paro/periodos.json'], ['data/cruce/renta/paro/2024.json']]);
    expect(salida.innerHTML).toBe(vistaExp(CRUCE, false, 'Renta', 'Paro'));
  });
  it('invertido pide el par en el orden de los datos y pinta con A en el eje x y su nombre', async () => {
    const salida = elemento();
    const cargar = vi.fn((r: string) => Promise.resolve(r.endsWith('periodos.json') ? { periodos: ['2024'] } : CRUCE));
    await pintarExp(salida, cargar, { ...pet('paro', 'renta'), nombreA: 'Paro', nombreB: 'Renta' });
    expect(cargar.mock.calls).toEqual([['data/cruce/renta/paro/periodos.json'], ['data/cruce/renta/paro/2024.json']]);
    expect(salida.innerHTML).toBe(vistaExp(CRUCE, true, 'Paro', 'Renta'));
  });
  it('sin periodos (lista vacía o 404) avisa de datos insuficientes sin pedir ningún cruce', async () => {
    for (const lista of [{ periodos: [] }, null]) {
      const salida = elemento();
      const cargar = vi.fn(() => Promise.resolve(lista));
      await pintarExp(salida, cargar, pet('ipc', 'paro'));
      expect(salida.innerHTML).toBe(pocosDatosExp());
      expect(cargar.mock.calls).toEqual([['data/cruce/paro/ipc/periodos.json']]);
    }
  });
  it('avisa del fallo si la carga falla', async () => {
    const salida = elemento();
    await pintarExp(salida, () => Promise.reject(new Error('x')), pet('renta', 'paro'));
    expect(salida.innerHTML).toBe(FALLO);
  });
  it('no pinta si ya no es la petición vigente (ni éxito ni fallo)', async () => {
    const ok = elemento();
    await pintarExp(ok, (r) => Promise.resolve(r.endsWith('periodos.json') ? { periodos: ['2024'] } : CRUCE), pet('renta', 'paro', false));
    expect(ok.innerHTML).toBe('');
    const mal = elemento();
    await pintarExp(mal, () => Promise.reject(new Error('x')), pet('renta', 'paro', false));
    expect(mal.innerHTML).toBe('');
  });
});

const montar = (a: string, b: string, cargar: (r: string) => Promise<unknown> = vi.fn(() => Promise.resolve(CRUCE as unknown))) => {
  const [ea, eb, salida] = [elemento(a), elemento(b), elemento()];
  const ids: Record<string, ElementoExp> = { 'exp-a': ea, 'exp-b': eb, 'exp-salida': salida };
  montarExp({ getElementById: (id) => ids[id] ?? null }, cargar, ORDEN, NOMBRES);
  return { ea, eb, salida, cargar };
};
const conPeriodos = (): ((r: string) => Promise<unknown>) => (r) => Promise.resolve(r.endsWith('periodos.json') ? { periodos: ['2024'] } : CRUCE);

describe('montar: avisos', () => {
  it('no hace nada si falta un elemento', () => {
    const cargar = vi.fn(() => Promise.resolve(null));
    for (const falta of ['exp-a', 'exp-b', 'exp-salida']) {
      const ids: Record<string, ElementoExp> = { 'exp-a': elemento(), 'exp-b': elemento(), 'exp-salida': elemento() };
      delete ids[falta];
      expect(() => montarExp({ getElementById: (id) => ids[id] ?? null }, cargar, ORDEN, NOMBRES)).not.toThrow();
    }
    expect(cargar).not.toHaveBeenCalled();
  });
  it('con el mismo indicador en los dos, pide elegir dos distintos', () => {
    const { salida, cargar } = montar('renta', 'renta');
    expect(salida.innerHTML).toBe(avisoExp('Elige dos indicadores distintos para compararlos.'));
    expect(cargar).not.toHaveBeenCalled();
  });
  it('con cualquier par distinto pide sus datos (no hay pares preparados)', async () => {
    const cargar = vi.fn((r: string) => Promise.resolve(r.endsWith('periodos.json') ? { periodos: ['2024'] } : { periodo: '2024', territorios: TRES.slice(0, 2) }));
    const { salida } = montar('ipc', 'paro', cargar);
    await espera();
    expect(cargar.mock.calls).toEqual([['data/cruce/paro/ipc/periodos.json'], ['data/cruce/paro/ipc/2024.json']]);
    expect(salida.innerHTML).toBe(pocosDatosExp());
  });
});

describe('montar: estado de carga', () => {
  it('mientras llegan los datos del par muestra la carga, sin gráfico ni aviso', () => {
    const { salida } = montar('renta', 'paro', () => new Promise(() => undefined));
    expect(salida.innerHTML).toBe(cargandoExp());
    expect(cargandoExp()).toBe('<div class="exp-cargando" data-testid="chart-block" aria-busy="true"><p class="exp-aviso" data-testid="explorador-cargando" role="status">Cargando los datos del cruce…</p></div>');
  });
});

describe('montar: gráfico y peticiones', () => {
  it('con paro y renta propone el gráfico al cambiar cualquiera de los selectores', async () => {
    const { ea, eb, salida } = montar('ipc', 'ipc', conPeriodos());
    expect([ea.cambios.length, eb.cambios.length]).toEqual([1, 1]);
    expect([ea.tipos, eb.tipos]).toEqual([['change'], ['change']]);
    ea.value = 'paro';
    eb.value = 'renta';
    eb.cambios[0]?.();
    await espera();
    expect(salida.innerHTML).toBe(vistaExp(CRUCE, true, 'Paro', 'Renta'));
    ea.value = 'renta';
    eb.value = 'paro';
    ea.cambios[0]?.();
    await espera();
    expect(salida.innerHTML).toBe(vistaExp(CRUCE, false, 'Renta', 'Paro'));
  });
  it('arranca ya con el par inicial', async () => {
    const { salida } = montar('renta', 'paro', conPeriodos());
    await espera();
    expect(salida.innerHTML).toContain('data-testid="chart-proposal"');
  });
  it('usa el id si no hay nombre', async () => {
    const [ea, eb, salida] = [elemento('renta'), elemento('paro'), elemento()];
    const ids: Record<string, ElementoExp> = { 'exp-a': ea, 'exp-b': eb, 'exp-salida': salida };
    montarExp({ getElementById: (id) => ids[id] ?? null }, conPeriodos(), ORDEN, {});
    await espera();
    expect(salida.innerHTML).toBe(vistaExp(CRUCE, false, 'renta', 'paro'));
  });
});

describe('montar: respuestas fuera de orden', () => {
  it('una respuesta tardía de una elección anterior no pisa la última', async () => {
    let soltar: ((v: unknown) => void) | undefined;
    const lenta = new Promise<unknown>((r) => {
      soltar = r;
    });
    let n = 0;
    const cargar = (r: string): Promise<unknown> => {
      if (!r.endsWith('periodos.json')) return Promise.resolve(CRUCE);
      n += 1;
      if (n === 1) return lenta;
      return Promise.resolve({ periodos: [] });
    };
    const { ea, eb, salida } = montar('renta', 'paro', cargar);
    ea.value = 'ipc';
    eb.value = 'renta';
    ea.cambios[0]?.();
    await espera();
    expect(salida.innerHTML).toBe(pocosDatosExp());
    soltar?.({ periodos: ['2024'] });
    await espera();
    expect(salida.innerHTML).toBe(pocosDatosExp());
  });
});

describe('correlación de Pearson', () => {
  it('calcula r de referencia', () => {
    expect(pearsonExp([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])).toBeCloseTo(0.7746, 3);
    expect(pearsonExp([1, 2, 3], [6, 4, 2])).toBeCloseTo(-1, 10);
    expect(pearsonExp([1, 1, 1], [1, 2, 3])).toBeNaN();
  });
  it('da formato con coma y signo menos', () => {
    expect(textoRExp(-0.516)).toBe('r = \u22120,52');
    expect(textoRExp(0.25)).toBe('r = 0,25');
  });
  it('clasifica la fuerza con límites cerrados', () => {
    expect([0.25, 0.3, 0.7, 0.85, -0.7, -0.85, -0.25].map(fuerzaExp)).toEqual(['débil', 'moderada', 'moderada', 'fuerte', 'moderada', 'fuerte', 'débil']);
  });
  it('compone la frase', () => {
    expect(fraseExp(-0.52, 'Tasa de paro', 'Renta neta media')).toBe('Relación negativa moderada (r = \u22120,52): a más tasa de paro suele corresponder menos renta neta media. Correlación no es causalidad.');
    expect(fraseExp(0.6, 'IPC', 'Coste')).toBe('Relación positiva moderada (r = 0,60): a más IPC suele corresponder más coste. Correlación no es causalidad.');
  });
  it('vista con la frase de r en la conclusión; sin ella si la varianza es nula', () => {
    const t = (v: number[], w: number[]) => v.map((a, i) => ({ nombre: `T${i}`, valor_a: a, valor_b: w[i] as number }));
    const con = vistaExp({ periodo: '2020', territorios: t([1, 2, 3, 4, 5], [2, 4, 5, 4, 5]) }, false, 'A', 'B');
    expect(con).toContain('data-chart-type="dispersion"');
    expect(con).toContain('data-testid="chart-conclusion"><span data-testid="frase-relacion">Relación positiva fuerte (<span data-testid="valor-r">r = 0,77</span>)');
    const sin = vistaExp({ periodo: '2020', territorios: t([1, 1, 1], [1, 2, 3]) }, false, 'A', 'B');
    expect(sin).not.toContain('chart-conclusion');
    expect(sin).toContain('data-testid="grafico-propuesto"');
    expect(vistaExp({ periodo: '2020', territorios: t([1, 2, 3], [3, 2, 1]) }, false, 'A', 'B')).toContain('r = \u22121,00');
  });
});

describe('fuentes y tabla de datos del gráfico', () => {
  it('cada indicador lleva su fuente; la combinada se parte en dos', () => {
    expect(fuentesExp({ periodo: '1', territorios: [], indicador_a: { fuente: 'FA' }, indicador_b: { fuente: 'FB' } }, false)).toEqual(['FA', 'FB']);
    expect(fuentesExp({ periodo: '1', territorios: [], indicador_a: { fuente: 'FA' }, indicador_b: { fuente: 'FB' } }, true)).toEqual(['FB', 'FA']);
    expect(fuentesExp({ periodo: '1', territorios: [], fuente: 'X; Y' }, false)).toEqual(['X', 'Y']);
    expect(fuentesExp({ periodo: '1', territorios: [], fuente: 'X; Y' }, true)).toEqual(['Y', 'X']);
    expect(fuentesExp({ periodo: '1', territorios: [], fuente: 'Z' }, false)).toEqual(['Z', 'Z']);
    expect(fuentesExp({ periodo: '1', territorios: [] }, false)).toEqual(['', '']);
  });
  it('el bloque de fuentes junta nombre y fuente, escapados', () => {
    expect(fuentesHtmlExp(['A<', 'B'], ['F&', ''])).toBe(
      '<ul class="exp-fuentes" data-testid="explorador-fuente" aria-label="Fuentes"><li class="exp-fuente" data-testid="chart-source"><span class="exp-fuente-nombre">A&lt;</span>: <span>F&amp;</span></li>' +
        '<li class="exp-fuente" data-testid="chart-source"><span class="exp-fuente-nombre">B</span>: <span>fuente no disponible</span></li></ul>',
    );
  });
  it('la tabla tiene tres encabezados y una fila por punto', () => {
    const t = tablaDatosExp('Territorio', [{ etiqueta: 'Uno', a: 1.25, b: 2 }], 'A', 'B');
    expect(t).toBe(
      '<div class="exp-tabla" data-testid="chart-data-table" role="region" aria-label="Datos del gráfico" tabindex="0"><table data-testid="explorador-tabla"><caption>Valores por territorio</caption><thead><tr><th scope="col">Territorio</th><th scope="col">A</th><th scope="col">B</th></tr></thead>' +
        '<tbody><tr><th scope="row">Uno</th><td data-value="1.25">1,3</td><td data-value="2">2</td></tr></tbody></table></div>',
    );
  });
  it('el marcador de carga y el atributo de punto', () => {
    expect(cargandoExp()).toContain('aria-busy="true"');
    expect(cargandoExp()).toContain('data-testid="chart-block"');
    expect(marcaPuntoExp(0, { periodo: '2024', a: 1.5, b: 2 })).toBe(' data-testid="chart-point" data-label="2024" data-a="1.5" data-b="2"');
    expect(marcaPuntoExp(1, { periodo: '2024', a: 1, b: 2 })).toBe('');
    expect(marcaPuntoExp(0, undefined)).toBe('');
  });
  it('la dispersión lleva fuentes (por indicador) y tabla con las mismas cifras', () => {
    const c: CruceExp = { ...CRUCE, indicador_a: { fuente: 'FA' }, indicador_b: { fuente: 'FB' } };
    const v = vistaExp(c, true, 'paro', 'renta');
    expect(v).toContain('<span class="exp-fuente-nombre">paro</span>: <span>FB</span>');
    expect(v).toContain('<span class="exp-fuente-nombre">renta</span>: <span>FA</span>');
    expect(v).toContain('<tr><th scope="row">Dos</th><td data-value="7.25">7,3</td><td data-value="20">20</td></tr>');
    expect(v.match(/data-testid="chart-point"/g)).toHaveLength(3);
  });
});

describe('carga y fuentes de las líneas en el montaje', () => {
  const ORDEN = ['ipc', 'oc'];
  const doc = (a: string, b: string): { d: { getElementById: (i: string) => ElementoExp | null }; salida: ElementoExp } => {
    const mk = (value: string): ElementoExp => ({ value, innerHTML: '', addEventListener: () => undefined });
    const els: Record<string, ElementoExp> = { 'exp-a': mk(a), 'exp-b': mk(b), 'exp-salida': mk('') };
    return { d: { getElementById: (i) => els[i] ?? null }, salida: els['exp-salida'] as ElementoExp };
  };
  it('mientras carga, el bloque del gráfico está ocupado', () => {
    const { d, salida } = doc('ipc', 'oc');
    montarExp(d, () => new Promise(() => undefined), ORDEN, {});
    expect(salida.innerHTML).toContain('data-testid="chart-block" aria-busy="true"');
  });
  it('las líneas muestran la fuente de cada indicador en el orden elegido', async () => {
    const fila = (p: string, a: number, b: number): unknown => ({ periodo: p, indicador_a: { fuente: 'FIPC' }, indicador_b: { fuente: 'FOC' }, territorios: [{ nombre: 'España', valor_a: a, valor_b: b }] });
    const dir = 'data/cruce/ipc/oc/';
    const datos: Record<string, unknown> = { [`${dir}periodos.json`]: { periodos: ['1', '2', '3'] }, [`${dir}1.json`]: fila('1', 1, 5), [`${dir}2.json`]: fila('2', 2, 9), [`${dir}3.json`]: fila('3', 3, 6) };
    const { d, salida } = doc('oc', 'ipc');
    montarExp(d, (r) => Promise.resolve(datos[r]), ORDEN, { oc: 'Ocupados', ipc: 'IPC' });
    await vi.waitFor(() => expect(salida.innerHTML).toContain('data-chart-type="lineas"'));
    expect(salida.innerHTML).toContain('<span class="exp-fuente-nombre">Ocupados</span>: <span>FOC</span>');
    expect(salida.innerHTML).toContain('<span class="exp-fuente-nombre">IPC</span>: <span>FIPC</span>');
    expect(salida.innerHTML).not.toContain('aria-busy');
  });
});

describe('partirFuenteExp', () => {
  it('parte en dos solo si hay exactamente un «; »', () => {
    expect(partirFuenteExp('X; Y')).toEqual(['X', 'Y']);
    expect(partirFuenteExp('Z')).toEqual(['Z', 'Z']);
    expect(partirFuenteExp('X; Y; W')).toEqual(['X; Y; W', 'X; Y; W']);
  });
  it('corta en la posición exacta del separador', () => {
    expect(partirFuenteExp('; Y')).toEqual(['', 'Y']);
    expect(partirFuenteExp('AB; C')).toEqual(['AB', 'C']);
  });
  it('mezcla la fuente propia de A con la parte común de B', () => {
    expect(fuentesExp({ periodo: '1', territorios: [], indicador_a: { fuente: 'FA' }, fuente: 'X; Y' }, false)).toEqual(['FA', 'Y']);
  });
});

describe('montar: con un selector en «Ninguno»', () => {
  const ELIGE = avisoExp('Elige dos indicadores para compararlos.');
  it('con A, B o los dos vacíos pide elegir dos y no carga nada', () => {
    for (const [a, b] of [['', 'renta'], ['renta', ''], ['', '']] as const) {
      const { salida, cargar } = montar(a, b);
      expect(salida.innerHTML).toBe(ELIGE);
      expect(cargar).not.toHaveBeenCalled();
    }
  });
  it('al elegir el que faltaba, pide el par', () => {
    const cargar = vi.fn(conPeriodos());
    const { ea, salida } = montar('', 'paro', cargar);
    expect(salida.innerHTML).toBe(ELIGE);
    ea.value = 'renta';
    ea.cambios[0]?.();
    expect(salida.innerHTML).toBe(cargandoExp());
    expect(cargar).toHaveBeenCalledWith('data/cruce/renta/paro/periodos.json');
  });
});
