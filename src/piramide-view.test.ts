import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { PIRAMIDE_SCRIPT, PIRAMIDE_STYLE } from './piramide-page.js';
import { montarPiramide, pirEsperar, pirError, pirFila, pirFilaTabla, pirFrase, pirFuente, pirHtml, pirMayor, pirTabla, pirLeyenda, pirMax, pirNum, pirPct, pirSitio, pirTexto, type PirDoc, type PirObservador, type PirWin } from './piramide-view.js';
import type { Piramide } from './piramide.js';
import { fakeMcp } from '../tests/fake.js';
import { ETIQUETAS_GRABADAS, poblacionFixtures } from '../tests/fake-poblacion.js';
import { fetchPiramide } from './piramide-data.js';
import { connect } from './session.js';

const datos: Piramide = {
  territorio: 'España',
  unidad: 'personas',
  fuente: 'INE – Tabla',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios: [2002, 2024],
  grupos: [
    { grupo: '0-4', hombres: [100, 50], mujeres: [90, 40] },
    { grupo: '5-9', hombres: [200, 100], mujeres: [180, 80] },
    { grupo: '100+', hombres: [10, 20], mujeres: [12, 24] },
  ],
};

describe('piezas', () => {
  it('formatea y escala', () => {
    expect(pirNum(1234567.4)).toBe('1.234.567');
    expect(pirNum(12)).toBe('12');
    expect(pirNum(1000)).toBe('1.000');
    expect(pirNum(999)).toBe('999');
    expect(pirNum(123456)).toBe('123.456');
    expect(pirNum(-123)).toBe('-123');
    expect(pirNum(-1234)).toBe('-1.234');
    expect(pirMax(datos)).toBe(200);
    expect(pirMax({ ...datos, grupos: [] })).toBe(1);
    expect(pirPct(50, 200)).toBe('25.000%');
    expect(pirTexto('<a href="x">&\'')).toBe('a href=x');
  });
  it('la fila lleva etiqueta y las barras y contornos de los dos lados', () => {
    const f = pirFila(datos.grupos[0] as Piramide['grupos'][number], 200, [2002, 2024]);
    expect(f).toContain('data-testid="piramide-etiqueta-edad">0-4<');
    expect(f).toContain('data-sexo="hombres" data-anio="2024" style="width:25.000%"');
    expect(f).toContain('data-sexo="hombres" data-anio="2002" style="width:50.000%"');
    expect(f).toContain('data-sexo="mujeres" data-anio="2024" style="width:20.000%"');
    expect(f).toContain('data-sexo="mujeres" data-anio="2002" style="width:45.000%"');
    expect(f).toContain('aria-label="Hombres, 0-4: 50 personas"');
  });
  it('la leyenda tiene dos entradas: último año con barra y primero con contorno', () => {
    const l = pirLeyenda([2002, 2024]);
    expect(l.indexOf('2024')).toBeLessThan(l.indexOf('2002'));
    expect(l).toContain('pir-marca-barra" data-testid="piramide-leyenda-marca-barra"></span>2024');
    expect(l).toContain('pir-marca-contorno" data-testid="piramide-leyenda-marca-contorno"></span>2002');
    expect(pirError()).toContain('No se han podido cargar');
  });
});

const DIBUJADA = '[data-testid="piramide"], [data-testid="data-warning"]';

/**
 * Espera (sondeando cada 5 ms) a que el documento tenga `sel`; si no aparece en unos `max` ms, sigue igualmente.
 * Cuenta vueltas en vez de mirar `Date.now()`: el harness congela `Date` y el bucle no acabaría nunca.
 */
async function hasta(dom: JSDOM, sel: string, max = 1500): Promise<void> {
  for (let i = 0; i < max / 5 && dom.window.document.querySelector(sel) === null; i++) await new Promise((r) => setTimeout(r, 5));
}

type Ns = { activeMutant?: string; currentTestId?: string; mutantCoverage?: { static: Record<string, number>; perTest: Record<string, Record<string, number>> } };

/**
 * Bajo mutación (Stryker) el texto de cada función lleva llamadas a sus ayudantes (`stryMutAct_…`, `stryCov_…`), que viven
 * en el módulo y no en la ventana de JSDOM: se las damos ahí, conectadas al mismo espacio de nombres del proceso, para que
 * el script servido funcione igual y cada mutante se active y se cubra como en el resto de pruebas. Sin mutación, no hace nada.
 */
function porPrueba(perTest: Record<string, Record<string, number>>, id: string): Record<string, number> {
  const actual = perTest[id] ?? {};
  perTest[id] = actual;
  return actual;
}

function conAyudantesDeMutacion(w: Record<string, unknown>, script: string): void {
  const g = globalThis as unknown as Record<string, Ns | undefined>;
  const ns = (): Ns => (g.__stryker__ ??= {});
  const cubrir = (...ids: string[]): void => {
    const n = ns();
    const cov = (n.mutantCoverage ??= { static: {}, perTest: {} });
    const c = n.currentTestId === undefined ? cov.static : porPrueba(cov.perTest, n.currentTestId);
    for (const id of ids) c[id] = (c[id] ?? 0) + 1;
  };
  for (const nombre of new Set(script.match(/\bstry(?:MutAct|Cov|NS)_\w+/g) ?? [])) {
    if (nombre.startsWith('stryMutAct')) w[nombre] = (id: string): boolean => ns().activeMutant === id;
    else if (nombre.startsWith('stryCov')) w[nombre] = cubrir;
    else w[nombre] = ns;
  }
}

/** Monta el script servido en un documento y espera a que dibuje la pirámide o su aviso (`espera` = 0: solo deja correr el script). */
async function montar(html: string, respuesta: () => Promise<unknown>, espera = 1500): Promise<JSDOM> {
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true } as ConstructorParameters<typeof JSDOM>[1]);
  const w = dom.window as unknown as { fetch: unknown; eval: (s: string) => void };
  w.fetch = respuesta;
  conAyudantesDeMutacion(w, PIRAMIDE_SCRIPT);
  w.eval(PIRAMIDE_SCRIPT);
  await new Promise((r) => setTimeout(r, 20));
  await hasta(dom, DIBUJADA, espera);
  return dom;
}
const resp = (cuerpo: unknown, estado: string | null = null, ok = true) => () => Promise.resolve({ ok, status: ok ? 200 : 503, headers: { get: () => estado }, json: () => Promise.resolve(cuerpo) });

describe('script de la pirámide', () => {
  it('en «Relaciones» pone el bloque en su hueco, con las filas de arriba abajo (la edad mayor arriba) y su hoja', async () => {
    const dom = await montar('<body><div id="relaciones-piramide"></div></body>', resp(datos));
    const d = dom.window.document;
    expect([...d.querySelectorAll('[data-testid="piramide-etiqueta-edad"]')].map((e) => e.textContent)).toEqual(['100+', '5-9', '0-4']);
    expect(d.querySelectorAll('[data-testid="piramide-leyenda-entrada"]')).toHaveLength(2);
    expect(d.querySelector('[data-testid="piramide"]')?.textContent).toContain('Hombres');
    expect(d.head.innerHTML).toContain('--pir-etiqueta');
    expect(d.querySelectorAll('.pir-aviso')).toHaveLength(0);
  });
  it('con las respuestas grabadas del INE (edades simples) dibuja 18 filas, de 0-4 a 85+, y dos entradas de leyenda', async () => {
    const fake = fakeMcp(poblacionFixtures);
    const completa = await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }), new Date('2026-12-25T10:00:00Z'));
    const d = (await montar('<body><div id="relaciones-piramide"></div></body>', resp(completa))).window.document;
    expect([...d.querySelectorAll('[data-testid="piramide-etiqueta-edad"]')].map((e) => e.textContent)).toEqual([...ETIQUETAS_GRABADAS].reverse());
    expect(d.querySelectorAll('[data-testid="pyramid-bar"][data-sexo="hombres"]')).toHaveLength(36);
    expect(d.querySelectorAll('.pir-contorno[data-sexo="mujeres"]')).toHaveLength(18);
    expect([...d.querySelectorAll('[data-testid="piramide-leyenda-entrada"]')].map((e) => e.textContent)).toEqual(['2026', '1971']);
  });
  it('avisa con el último dato bueno cuando la descarga falló', async () => {
    const dom = await montar('<body><div id="relaciones-piramide"></div></body>', resp(datos, JSON.stringify({ ultima_descarga: '2026-01-02', fallo: true })));
    expect(dom.window.document.querySelector('.pir-aviso')?.textContent).toContain('02/01/2026');
    const sin = await montar('<body><div id="relaciones-piramide"></div></body>', resp(datos, 'no json'));
    expect(sin.window.document.querySelectorAll('.pir-aviso')).toHaveLength(0);
  });
});

describe('script de la pirámide: errores y portada', () => {
  it('si la petición falla dice que no hay datos', async () => {
    const dom = await montar('<body><div id="relaciones-piramide"></div></body>', resp({}, null, false));
    expect(dom.window.document.querySelector('[data-testid="data-warning"]')).not.toBeNull();
  });
  it('en la portada espera a que otros scripts creen la sección y se añade a su tarjeta', async () => {
    const dom = new JSDOM('<body><main></main></body>', { runScripts: 'outside-only', pretendToBeVisual: true } as ConstructorParameters<typeof JSDOM>[1]);
    const w = dom.window as unknown as { fetch: unknown; eval: (s: string) => void };
    w.fetch = resp(datos);
    conAyudantesDeMutacion(w, PIRAMIDE_SCRIPT);
    w.eval(PIRAMIDE_SCRIPT);
    await new Promise((r) => setTimeout(r, 10));
    dom.window.document.querySelector('main')?.insertAdjacentHTML('beforeend', '<section id="relaciones"></section>');
    await new Promise((r) => setTimeout(r, 10));
    expect(dom.window.document.querySelector('[data-testid="piramide"]')).toBeNull();
    dom.window.document.querySelector('#relaciones')?.insertAdjacentHTML('beforeend', '<div class="oc-card"></div>');
    await hasta(dom, '#relaciones .oc-card [data-testid="piramide"]');
    expect(dom.window.document.querySelector('#relaciones .oc-card [data-testid="piramide"]')).not.toBeNull();
  });
  it('sin sección ni hueco no pone nada (sigue esperando)', async () => {
    const dom = await montar('<body><main></main></body>', resp(datos), 0);
    expect(dom.window.document.querySelector('[data-testid="piramide"]')).toBeNull();
    expect(dom.window.document.head.innerHTML).not.toContain('--pir-etiqueta');
  });
  it('la hoja solo usa tokens', () => {
    expect(PIRAMIDE_STYLE).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});

const docDe = (html: string): { dom: JSDOM; doc: PirDoc } => {
  const dom = new JSDOM(html);
  return { dom, doc: dom.window.document };
};

/** MutationObserver de prueba: guarda la función y si se desconectó. */
function fakeWin(): { win: PirWin; disparar: () => void; desconectado: () => boolean; observado: () => unknown } {
  let cb: () => void = () => undefined;
  let fuera = false;
  let target: unknown;
  class Obs implements PirObservador {
    constructor(f: () => void) {
      cb = f;
    }
    observe(t: unknown): void {
      target = t;
    }
    disconnect(): void {
      fuera = true;
    }
  }
  return { win: { MutationObserver: Obs }, disparar: () => cb(), desconectado: () => fuera, observado: () => target };
}

describe('sitio de la pirámide', () => {
  it('prefiere su hueco, si no la tarjeta de «Relaciones», y si no nada', () => {
    const ambos = docDe('<body><section id="relaciones"><div class="oc-card" id="c"></div></section><div id="relaciones-piramide"></div></body>');
    expect((pirSitio(ambos.doc) as unknown as Element).id).toBe('relaciones-piramide');
    expect((pirSitio(docDe('<body><section id="relaciones"><div class="oc-card" id="c"></div></section></body>').doc) as unknown as Element).id).toBe('c');
    expect(pirSitio(docDe('<body><div class="oc-card"></div></body>').doc)).toBeNull();
  });
  it('pirEsperar resuelve enseguida si el sitio ya existe', async () => {
    const { doc } = docDe('<body><div id="relaciones-piramide"></div></body>');
    const f = fakeWin();
    expect((await pirEsperar(doc, f.win)) as unknown as Element).toBe(doc.querySelector('#relaciones-piramide'));
    expect(f.observado()).toBeUndefined();
  });
  it('pirEsperar ignora cambios sin sitio y resuelve (y se desconecta) cuando aparece', async () => {
    const { dom, doc } = docDe('<body><main></main></body>');
    const f = fakeWin();
    let hecho: unknown = null;
    const p = pirEsperar(doc, f.win).then((n) => (hecho = n));
    expect(f.observado()).toBe(doc.body);
    f.disparar();
    await Promise.resolve();
    expect(hecho).toBeNull();
    expect(f.desconectado()).toBe(false);
    dom.window.document.body.insertAdjacentHTML('beforeend', '<div id="relaciones-piramide"></div>');
    f.disparar();
    await p;
    expect(hecho).toBe(dom.window.document.querySelector('#relaciones-piramide'));
    expect(f.desconectado()).toBe(true);
  });
});

describe('montarPiramide', () => {
  const piezas = { estilo: '<style>.pir{--pir-etiqueta:1}</style>', url: '/datos.json', territorios: [{ nombre: 'España', slug: 'espana' }] };
  const hueco = '<body><div id="relaciones-piramide"></div></body>';
  it('sin estado no pone avisos, con la hoja y la url pedida', async () => {
    const { dom, doc } = docDe(hueco);
    const pedidas: string[] = [];
    await montarPiramide(doc, piezas, (u) => {
        pedidas.push(u);
        return Promise.resolve({ datos, estado: null });
      }, fakeWin().win);
    const d = dom.window.document;
    expect(pedidas).toEqual(['/datos.json']);
    expect(d.head.innerHTML).toContain('--pir-etiqueta');
    expect(d.querySelector('#relaciones-piramide [data-testid="piramide"]')).not.toBeNull();
    expect(d.querySelectorAll('.pir-aviso')).toHaveLength(0);
  });
  it('con el fallo marcado avisa', async () => {
    const { dom, doc } = docDe(hueco);
    await montarPiramide(doc, piezas, () => Promise.resolve({ datos, estado: JSON.stringify({ ultima_descarga: '2026-01-02', fallo: true }) }), fakeWin().win);
    expect(dom.window.document.querySelector('.pir-aviso')?.textContent).toContain('02/01/2026');
  });
  it('si la carga falla pone el aviso de error', async () => {
    const { dom, doc } = docDe(hueco);
    await montarPiramide(doc, piezas, () => Promise.reject(new Error('x')), fakeWin().win);
    expect(dom.window.document.querySelector('[data-testid="data-warning"]')).not.toBeNull();
    expect(dom.window.document.querySelector('[data-testid="piramide"]')).toBeNull();
  });
});

describe('pirHtml', () => {
  it('sin avisos: bloque, años, filas de la edad mayor a la menor y fuente', () => {
    const h = pirHtml(datos, []);
    expect(h).not.toContain('pir-aviso');
    expect(h).toContain('2024 en barras y 2002 como contorno');
    expect(h.indexOf('>100+<')).toBeLessThan(h.indexOf('>0-4<'));
    expect(h).toContain('<a href="https://www.ine.es/t">Estadística Continua de Población</a>');
    expect(h).toContain('<span class="pir-izq">Hombres</span> <span></span> <span class="pir-der">Mujeres</span>');
    expect(datos.grupos[0]?.grupo).toBe('0-4');
  });
  it('con un aviso lo pone sin marcado', () => {
    const h = pirHtml(datos, ['<b>ojo</b>']);
    expect(h).toContain('<p class="pir-aviso notice" role="status" data-testid="data-warning">bojo/b</p>');
  });
});

const con = (grupos: Piramide['grupos'], url = 'https://www.ine.es/t'): Piramide => ({ ...datos, fuente_url: url, grupos });

describe('frase, fuente y tabla', () => {
  it('mayor grupo por año, con empate al de menor edad', () => {
    const g = [
      { grupo: '30-34', hombres: [5, 1] as [number, number], mujeres: [5, 1] as [number, number] },
      { grupo: '40-44', hombres: [1, 5] as [number, number], mujeres: [1, 5] as [number, number] },
      { grupo: '45-49', hombres: [1, 5] as [number, number], mujeres: [1, 5] as [number, number] },
    ];
    expect(pirMayor(con(g), 0)).toBe('30-34');
    expect(pirMayor(con(g), 1)).toBe('40-44');
    expect(pirFrase(con(g))).toBe('En España, en 2024 el grupo más poblado es 40-44, frente a 30-34 en 2002.');
  });
  it('mismo grupo en los dos años', () => {
    expect(pirFrase(con([{ grupo: '40-44', hombres: [3, 4], mujeres: [3, 4] }]))).toBe('En España, en 2002 y en 2024 el grupo más poblado es el mismo, 40-44: no cambia.');
  });
  it('fuente: enlace de ine.es o el de respaldo', () => {
    expect(pirFuente(datos)).toBe('<p class="pir-fuente" data-testid="pyramid-source">Fuente: INE, <a href="https://www.ine.es/t">Estadística Continua de Población</a>.</p>');
    expect(pirFuente(con([], 'https://ine.es/x'))).toContain('href="https://ine.es/x"');
    expect(pirFuente(con([], 'https://evil.com/ine.es'))).toContain('href="https://www.ine.es/"');
    expect(pirFuente(con([], 'https://ine.es.evil.com/'))).toContain('href="https://www.ine.es/"');
    expect(pirFuente(con([], 'javascript:ine.es'))).toContain('href="https://www.ine.es/"');
  });
  it('tabla: una fila por grupo y valores numéricos del gráfico', () => {
    expect(pirFilaTabla({ grupo: '0-4', hombres: [1000, 2], mujeres: [3, 4000000] })).toBe('<tr><th scope="row">0-4</th><td>1.000</td><td>3</td><td>2</td><td>4.000.000</td></tr>');
    const t = pirTabla(datos);
    expect(t.match(/<tr>/g)?.length).toBe(4);
    expect(t.match(/scope="col"/g)?.length).toBe(5);
    expect(t).toContain('España, 2002 y 2024');
  });
});
