import { describe, expect, it } from 'vitest';
import {
  DISPERSION_CONCLUSION, DISPERSION_DETALLE_STYLE, DISPERSION_FUENTE, DISPERSION_FUNCTIONS, DISPERSION_SELECCION, DISPERSION_RUTAS, DISPERSION_SCRIPT, DISPERSION_SCRIPT_PATH, DISPERSION_TABLA, DISPERSION_URL, dispersionDetalle, ECV_URL, EPA_URL, LOADER_CRUCE, SISTEMA_FUNCTIONS,
} from './dispersion-view.js';
import {
  cargarConReintentos, conclusionDispersion, cruceDatos, paroText, pearson, tablaDispersion, dispersion, escalas, eurosText, frame, isTerritorio, montarDispersion, notaDispersion, puntoTitulo, scriptOf, ticksIn, yTicks, type CruceDatos, type NodoDisp, type WinDisp,
} from './relaciones-view.js';

const T = (codigo: string, nombre: string, valor_a: number, valor_b: number) => ({ codigo, nombre, valor_a, valor_b });
const DATOS: CruceDatos = { periodo: '2022', territorios: [T('a', 'Alfa', 10000, 5), T('b', 'Beta', 20000, 25)] };
/** 19 territorios de prueba: renta y paro crecen con la posición. */
const DIECINUEVE: CruceDatos = { periodo: '2022', territorios: Array.from({ length: 19 }, (_, i) => T(`t${i}`, `Territorio ${i}`, 11000 + i * 500, 6 + i)) };
const num = (svg: string, re: RegExp): number[] => [...svg.matchAll(re)].map((m) => Number(m[1]));

describe('datos de «cruce» para la dispersión', () => {
  it('isTerritorio exige código, nombre y dos números', () => {
    expect(isTerritorio(T('a', 'A', 1, 2))).toBe(true);
    for (const x of [null, 3, {}, { ...T('a', 'A', 1, 2), valor_b: '2' }, { ...T('a', 'A', 1, 2), valor_a: NaN }, { ...T('a', 'A', 1, 2), nombre: 1 }, { ...T('a', 'A', 1, 2), codigo: 1 }]) expect(isTerritorio(x)).toBe(false);
  });
  it('cruceDatos deja cada territorio una vez y rechaza lo inválido', () => {
    const d = cruceDatos({ periodo: '2022', territorios: [T('a', 'A', 1, 2), T('a', 'A', 3, 4), { x: 1 }, T('b', 'B', 5, 6)] });
    expect(d).toEqual({ periodo: '2022', territorios: [T('a', 'A', 1, 2), T('b', 'B', 5, 6)] });
    for (const x of [null, {}, { periodo: 2022, territorios: [] }, { periodo: '2022', territorios: 'x' }, { periodo: '2022', territorios: [] }]) expect(() => cruceDatos(x)).toThrow('cruce');
  });
  it('cifras del sistema: marcas en un rango, euros y título del punto', () => {
    expect(ticksIn(9000, 17000)).toEqual([8000, 10000, 12000, 14000, 16000, 18000]);
    expect(ticksIn(5, 5)).toEqual([5, 5.5]);
    expect(yTicks([2.7, -0.4, 3.1])).toEqual(ticksIn(-0.4, 3.1));
    expect([eurosText(12345.6), eurosText(900), eurosText(1000), eurosText(-1234), eurosText(-0.4), eurosText(0)]).toEqual(['12\u00a0346 €', '900 €', '1\u00a0000 €', '-1\u00a0234 €', '0 €', '0 €']);
    expect(puntoTitulo(T('a', 'Aragón', 16717, 8.04))).toBe('Aragón: 16\u00a0717 €, 8,04 %');
  });
  it('ruta relativa del fichero propio de renta y paro', () => {
    expect(DISPERSION_URL).toBe('data/cruce/renta-neta-media-persona/tasa-paro.json');
    expect(DISPERSION_SCRIPT_PATH).toBe('/relaciones-dispersion.js');
  });
});

describe('dispersion(): un punto por territorio en (renta, paro)', () => {
  const svg = dispersion(DIECINUEVE, 640);
  it('19 círculos marcados, con el nombre del territorio y sus dos valores exactos', () => {
    expect(svg.match(/<circle data-testid="scatter-point-/g)).toHaveLength(19);
    expect(svg).toContain('aria-label="Territorio 0"');
    expect(svg).toContain('data-codigo="t18" data-renta="20000" data-paro="24" data-territorio="Territorio 18" data-anio="2022" role=');
    expect(svg).not.toContain('<title>');
  });
  it('X crece con la renta e Y baja con el paro, en la escala de las marcas', () => {
    const e = escalas(DIECINUEVE, 640);
    expect(e.xs).toEqual(ticksIn(11000, 20000));
    expect(e.ys).toEqual(yTicks(DIECINUEVE.territorios.map((t) => t.valor_b)));
    expect(e.g).toEqual({ ...frame(640), l: 72, r: 24, t: 16, b: 60 });
    expect([e.x(e.xs[0] as number), e.x(e.xs[e.xs.length - 1] as number)]).toEqual([72, 616]);
    expect([e.y(e.ys[e.ys.length - 1] as number), e.y(0)]).toEqual([16, e.g.h - 60]);
    const cx = num(svg, / cx="([\d.]+)"/g);
    const cy = num(svg, / cy="([\d.]+)"/g);
    expect(cx).toEqual([...cx].sort((a, b) => a - b));
    expect(cy).toEqual([...cy].sort((a, b) => b - a));
    expect(cx[0]).toBe(Number(e.x(11000).toFixed(1)));
    expect(cy[0]).toBe(Number(e.y(6).toFixed(1)));
  });
  it('rotula los ejes con la magnitud y su unidad, y las marcas en € y %', () => {
    expect(svg).toContain('data-testid="relaciones-eje-x" x="344" y="314" text-anchor="middle"><tspan data-testid="scatter-axis-x-label">Renta neta media por persona (€)</tspan></text>');
    expect(svg).toContain('data-testid="relaciones-eje-y" x="-138" y="14" text-anchor="middle" transform="rotate(-90)"><tspan data-testid="scatter-axis-y-label">Tasa de paro (%)</tspan></text>');
    expect(svg).toContain('>10\u00a0000 €</text>');
    expect(svg).toContain('>20 %</text>');
    expect(svg).toContain('<line class="rel-zero" x1="72" x2="616"');
    expect(svg).toContain('<text class="rel-axis rel-axis-y" x="64" y="');
    expect(svg).toContain(`<text class="rel-axis rel-axis-x" x="72" y="${frame(640).h - 60 + 18}">10\u00a0000 €</text>`);
    expect(svg).toContain('aria-label="Renta neta media por persona y tasa de paro por comunidad autónoma, 2022"');
    expect(svg).toContain('data-periodo="2022"');
  });
  it('en estrecho solo rotula las marcas de X que caben (≥ 72 px entre etiquetas), sin perder la rejilla ni los puntos', () => {
    const d = { periodo: '2025', territorios: [T('a', 'A', 12554, 12), T('b', 'B', 19923, 7)] };
    const etiquetas = (w: number): string[] => [...dispersion(d, w).matchAll(/rel-axis-x" x="[\d.]+" y="[\d.]+">([^<]+)</g)].map((m) => String(m[1]));
    expect(escalas(d, 320).xs).toEqual([12000, 14000, 16000, 18000, 20000]);
    expect(etiquetas(320)).toEqual(['12\u00a0000 €', '16\u00a0000 €', '20\u00a0000 €']);
    expect(etiquetas(640)).toHaveLength(5);
    expect(dispersion(d, 320).match(/class="rel-grid"/g)).toHaveLength(3);
    expect(dispersion(d, 320).match(/data-testid="scatter-point-/g)).toHaveLength(2);
  });
  it('sin ancho usa 640; la altura es la de frame()', () => {
    expect(dispersion(DATOS, 0)).toContain(`viewBox="0 0 640 ${frame(640).h}"`);
    expect(dispersion(DATOS, 1200)).toContain(`viewBox="0 0 1200 ${frame(1200).h}" width="1200" height="${frame(1200).h}"`);
  });
});

describe('nota bajo el gráfico', () => {
  it('cuenta los territorios y el año; si falló la descarga, dice desde cuándo son los datos', () => {
    expect(notaDispersion(DATOS, null)).toBe('2 territorios, año 2022');
    expect(notaDispersion(DATOS, '{"ultima_descarga":"2026-11-15","fallo":false}')).toBe('2 territorios, año 2022');
    expect(notaDispersion(DATOS, '{"ultima_descarga":"2026-11-15","fallo":true}')).toBe('2 territorios, año 2022. Se muestran los últimos datos guardados: datos del 15/11/2026.');
    expect(notaDispersion(DATOS, '{"ultima_descarga":"ayer","fallo":true}')).toBe('2 territorios, año 2022');
    expect(notaDispersion(DATOS, 'no es json')).toBe('2 territorios, año 2022');
  });
});

const nodo = (): NodoDisp => ({ innerHTML: '', textContent: '', clientWidth: 500 });
/** Ventana que apunta cada pausa pedida y la da por cumplida al momento. */
const win0 = (pausas: number[] = []): WinDisp => ({
  addEventListener: () => undefined,
  setTimeout: (f: () => void, ms: number) => (pausas.push(ms), f()),
});
const doc = (caja: NodoDisp | null, nota: NodoDisp | null) => ({ getElementById: (id: string) => new Map([['rel-dispersion', caja], ['rel-dispersion-aviso', nota]]).get(id) ?? null });

describe('montaje', () => {
  it('pide la url dada, dibuja con la respuesta y redibuja al cambiar el ancho', async () => {
    const [caja, nota, oyentes, pedidos] = [nodo(), nodo(), new Map<string, () => void>(), [] as string[]];
    const win = { cruceEstado: '{"ultima_descarga":"2026-11-15","fallo":true}', addEventListener: (t: string, f: () => void) => oyentes.set(t, f), setTimeout: () => undefined };
    await montarDispersion(doc(caja, nota), (u) => (pedidos.push(u), Promise.resolve(DATOS)), win, 'x.json');
    expect(pedidos).toEqual(['x.json']);
    expect(caja.innerHTML).toBe(dispersion(DATOS, 500));
    expect(nota.textContent).toBe(notaDispersion(DATOS, win.cruceEstado));
    caja.innerHTML = '';
    caja.clientWidth = 900;
    oyentes.get('resize')?.();
    expect(caja.innerHTML).toBe(dispersion(DATOS, 900));
  });
  it('sin nota también dibuja; sin caja no pide nada', async () => {
    const caja = nodo();
    await montarDispersion(doc(caja, null), () => Promise.resolve(DATOS), win0(), 'x');
    expect(caja.innerHTML).toContain('<svg');
    const pedidos: string[] = [];
    await montarDispersion(doc(null, nodo()), (u) => (pedidos.push(u), Promise.resolve(DATOS)), win0(), 'x');
    expect(pedidos).toEqual([]);
  });
  it('si «cruce» falla tres veces, con 5 s entre intentos, lo dice y no dibuja', async () => {
    const [caja, nota, pausas, pedidos] = [nodo(), nodo(), [] as number[], [] as string[]];
    caja.innerHTML = 'viejo';
    await montarDispersion(doc(caja, nota), (u) => (pedidos.push(u), Promise.reject(new Error('HTTP 503'))), win0(pausas), 'x');
    expect([caja.innerHTML, nota.textContent]).toEqual(['', 'No se han podido cargar los datos de renta y paro. Vuelve a intentarlo más tarde.']);
    expect(pedidos).toEqual(['x', 'x', 'x']);
    expect(pausas).toEqual([5000, 5000]);
    caja.innerHTML = 'viejo';
    await montarDispersion(doc(caja, null), () => Promise.resolve({}), win0(), 'x');
    expect(caja.innerHTML).toBe('');
  });
  it('si «cruce» aún no está (503 al arrancar), espera y lo vuelve a pedir hasta dibujar', async () => {
    const [caja, nota, pausas] = [nodo(), nodo(), [] as number[]];
    const respuestas = [(): Promise<unknown> => Promise.reject(new Error('HTTP 503')), (): Promise<unknown> => Promise.resolve(DATOS)];
    await montarDispersion(doc(caja, nota), () => (respuestas.shift() as () => Promise<unknown>)(), win0(pausas), 'x');
    expect(caja.innerHTML).toBe(dispersion(DATOS, 500));
    expect(pausas).toEqual([5000]);
  });
});

describe('montaje del valor exacto', () => {
  const docTip = (ids: Record<string, unknown>, oyentes?: string[]) => ({
    getElementById: (id: string) => (ids[id] ?? null) as NodoDisp | null,
    ...(oyentes === undefined ? {} : { addEventListener: (t: string) => { oyentes.push(t); } }),
  });
  const figura = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300 }) };
  it('con figura, texto y documento con eventos conecta los puntos y oculta el texto al dibujar', async () => {
    const [caja, tip, oyentes] = [{ ...nodo(), addEventListener: () => undefined }, { hidden: false }, [] as string[]];
    await montarDispersion(docTip({ 'rel-dispersion': caja, 'rel-dispersion-figura': figura, 'rel-dispersion-tip': tip }, oyentes), () => Promise.resolve(DATOS), win0(), 'x');
    expect(oyentes).toEqual(['pointerdown']);
    expect(tip.hidden).toBe(true);
  });
  it('sin eventos en el documento no conecta, pero oculta el texto; sin texto no conecta', async () => {
    const tip = { hidden: false };
    await montarDispersion(docTip({ 'rel-dispersion': nodo(), 'rel-dispersion-figura': figura, 'rel-dispersion-tip': tip }), () => Promise.resolve(DATOS), win0(), 'x');
    expect(tip.hidden).toBe(true);
    const oyentes: string[] = [];
    const caja = nodo();
    await montarDispersion(docTip({ 'rel-dispersion': caja, 'rel-dispersion-figura': figura }, oyentes), () => Promise.resolve(DATOS), win0(), 'x');
    expect(oyentes).toEqual([]);
    expect(caja.innerHTML).toContain('<svg');
  });
});

describe('reintentos y script', () => {
  it('cargarConReintentos: devuelve la primera respuesta buena y no pide más; el último fallo se propaga', async () => {
    const pausas: number[] = [];
    const pedidos: string[] = [];
    const ok = (u: string): Promise<unknown> => (pedidos.push(u), Promise.resolve(u.length));
    await expect(cargarConReintentos(ok, 'abc', win0(pausas), 4, 7)).resolves.toBe(3);
    expect([pedidos, pausas]).toEqual([['abc'], []]);
    let n = 0;
    await expect(cargarConReintentos(() => Promise.reject(new Error(String(++n))), 'u', win0(pausas), 2, 7)).rejects.toThrow('2');
    expect(pausas).toEqual([7]);
    await expect(cargarConReintentos(() => Promise.reject(new Error('solo')), 'u', win0(pausas), 1, 7)).rejects.toThrow('solo');
    expect(pausas).toEqual([7]);
  });
  it('el script publica las funciones del sistema (sin copias) y las propias, y arranca con el fichero propio', () => {
    expect(SISTEMA_FUNCTIONS.map((f) => f.name)).toEqual(['n1', 'decimal', 'niceStep', 'ticksIn', 'yTicks', 'tickText', 'eurosText', 'frame', 'dmy', 'leerEstado']);
    expect(DISPERSION_FUNCTIONS.map((f) => f.name)).toEqual(['isTerritorio', 'cruceDatos', 'puntoSlug', 'puntoTitulo', 'escalas', 'ejesDispersion', 'recorteSemiplano', 'celdaPunto', 'puntoMarcado', 'puntosDispersion', 'dispersion', 'territorioDe', 'posicionTip', 'activarPuntos', 'seleccionarPuntos', 'pearson', 'conclusionDispersion', 'paroText', 'tablaDispersion', 'notaDispersion', 'cargarConReintentos', 'puntosDe', 'posiciones', 'desplazamiento', 'animarPuntos', 'opcionesAnio', 'aniosDe', 'pintarDispersion', 'conectarAnio', 'prepararAnio', 'remarcadorDe', 'montarDispersion']);
    expect(DISPERSION_SCRIPT).toBe(scriptOf([...SISTEMA_FUNCTIONS, ...DISPERSION_FUNCTIONS], `montarDispersion(document,${LOADER_CRUCE},window,"${DISPERSION_URL}",${JSON.stringify(DISPERSION_RUTAS)});`));
    expect(LOADER_CRUCE).toBe(`function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json().then(function(j){if(u!=="${DISPERSION_RUTAS.periodos}")window.cruceEstado=r.headers.get('x-cruce-estado');return j})})}`);
  });
});

const neg: CruceDatos = { periodo: '2021', territorios: [T('a', 'A', 10000, 20), T('b', 'B', 15000, 10), T('c', 'C', 20000, 5)] };

describe('conclusión y tabla de la dispersión', () => {
  it('pearson: signo, cero y casos degenerados', () => {
    expect(pearson(neg.territorios)).toBeLessThan(-0.9);
    expect(pearson(DIECINUEVE.territorios)).toBeCloseTo(1, 10);
    expect(pearson([T('a', 'A', 1, 2)])).toBe(0);
    expect(pearson([T('a', 'A', 1, 2), T('b', 'B', 1, 3)])).toBe(0);
    expect(pearson([T('a', 'A', 1, 2), T('b', 'B', 2, 2)])).toBe(0);
  });
  it('la frase es una oración con el año y el sentido de la relación', () => {
    expect(conclusionDispersion(neg)).toBe('En 2021, la relación entre la renta y el paro de las comunidades autónomas es negativa: a más renta, menos paro.');
    expect(conclusionDispersion(DIECINUEVE)).toBe('En 2022, la relación entre la renta y el paro de las comunidades autónomas es positiva: a más renta, más paro.');
    expect(conclusionDispersion({ periodo: '2020', territorios: [T('a', 'A', 1, 2)] })).toBe('En 2020, no se ve una relación clara entre la renta y el paro de las comunidades autónomas.');
  });
  it('paroText: una cifra decimal si basta y dos si el dato las tiene', () => {
    expect([paroText(9), paroText(8.04), paroText(12.68), paroText(12.6875), paroText(7.1), paroText(10.25)]).toEqual(['9,0', '8,04', '12,68', '12,69', '7,1', '10,25']);
  });
  it('la tabla tiene título con el año, tres cabeceras y una fila por territorio con sus valores', () => {
    const d: CruceDatos = { periodo: '2023', territorios: [T('a', 'Aragón', 16717, 8.04), T('b', 'Ceuta', 12500.4, 25)] };
    expect(tablaDispersion(d)).toBe(
      '<caption>Renta y paro por territorio, 2023</caption><thead><tr><th scope="col">Territorio</th><th scope="col">Renta: renta neta media por persona (€, ECV del INE)</th><th scope="col">Paro: tasa de paro, media anual (%, EPA del INE)</th></tr></thead><tbody>' +
        '<tr data-testid="relaciones-fila" data-territorio="Aragón" data-renta="16717" data-paro="8.04"><td>Aragón</td><td>16\u00a0717 €</td><td>8,04 %</td></tr>' +
        '<tr data-testid="relaciones-fila" data-territorio="Ceuta" data-renta="12500.4" data-paro="25"><td>Ceuta</td><td>12\u00a0500 €</td><td>25,0 %</td></tr></tbody>',
    );
    expect(tablaDispersion(DIECINUEVE).match(/<tr data-testid="relaciones-fila"/g)).toHaveLength(19);
  });
});

describe('bloque y hoja de la frase, la fuente y la tabla de la dispersión', () => {
  it('el bloque lleva la frase, la figura, la fuente de la ECV y la EPA con enlace y la tabla con nombre', () => {
    expect(DISPERSION_CONCLUSION).toBe('<p class="rel-disp-conclusion" id="rel-conclusion" data-testid="relaciones-conclusion" aria-live="polite"></p>');
    expect(ECV_URL).toBe('https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&cid=1254736176807&menu=ultiDatos&idp=1254735976608');
    expect(EPA_URL).toBe('https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&cid=1254736176918&menu=ultiDatos&idp=1254735976595');
    expect(DISPERSION_FUENTE).toBe(
      '<p class="rel-disp-fuente" data-testid="relaciones-fuente">Fuente: INE. Renta neta media por persona: ' +
        `<a href="${ECV_URL}">Encuesta de Condiciones de Vida (ECV)</a>. Tasa de paro, media anual: <a href="${EPA_URL}">Encuesta de Población Activa (EPA)</a>.</p>`,
    );
    expect(DISPERSION_TABLA).toBe('<div class="rel-disp-tabla" role="region" aria-label="Tabla de renta y paro por territorio" tabindex="0"><table id="rel-tabla-disp" data-testid="relaciones-tabla"><caption>Renta y paro por territorio</caption></table></div>');
    expect(dispersionDetalle('<FIG>')).toBe(`${DISPERSION_CONCLUSION}<FIG>${DISPERSION_SELECCION}${DISPERSION_FUENTE}${DISPERSION_TABLA}`);
  });
  it('la hoja del bloque solo usa tokens y deja desplazar la tabla dentro de su caja', () => {
    const fuera = DISPERSION_DETALLE_STYLE.replace(':root{--disp-measure:65ch;--disp-col-min:8rem}', '');
    expect(fuera).not.toMatch(/#[0-9a-f]{3,8}\b|\dpx|\drem|\dch|font-size/i);
    expect(DISPERSION_DETALLE_STYLE).toBe(
      ':root{--disp-measure:65ch;--disp-col-min:8rem}' +
      '.rel-disp-conclusion{margin:var(--space-0);font-weight:700;line-height:1.3;max-width:var(--disp-measure);color:var(--color-text);overflow-wrap:anywhere}' +
      '.rel-disp-fuente{margin:var(--space-0);color:var(--color-text-muted);max-width:var(--disp-measure);overflow-wrap:anywhere}' +
      '.rel-disp-tabla{min-width:0;max-width:100%;overflow-x:auto;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}' +
      '.rel-disp-tabla table{width:100%;min-width:var(--space-0);border-collapse:collapse;font-variant-numeric:tabular-nums}' +
      '.rel-disp-tabla caption{text-align:left;font-weight:700;padding:var(--space-2) var(--space-3)}' +
      '.rel-disp-tabla th,.rel-disp-tabla td{padding:var(--space-2) var(--space-3);border-top:var(--border-width) solid var(--color-border);text-align:right;vertical-align:bottom}' +
      '.rel-disp-tabla thead th{background:var(--color-table-head);color:var(--color-text);font-weight:700;min-width:var(--disp-col-min)}.rel-disp-tabla td{white-space:nowrap}' +
      '.rel-disp-tabla th:first-child,.rel-disp-tabla td:first-child{text-align:left;position:sticky;left:var(--space-0);background:var(--color-surface)}' +
      '.rel-disp-tabla thead th:first-child{background:var(--color-table-head)}' +
      '.rel-disp-sel dd:empty::before{content:"—"/"";color:var(--color-text-muted)}',
    );
  });
  it('montarDispersion escribe frase y tabla si la página las trae', async () => {
    const [caja, frase, tabla] = [nodo(), nodo(), nodo()];
    const d = { getElementById: (id: string) => new Map([['rel-dispersion', caja], ['rel-conclusion', frase], ['rel-tabla-disp', tabla]]).get(id) ?? null };
    await montarDispersion(d, () => Promise.resolve(neg), win0(), 'x');
    expect(frase.textContent).toBe(conclusionDispersion(neg));
    expect(tabla.innerHTML).toBe(tablaDispersion(neg));
  });
});
