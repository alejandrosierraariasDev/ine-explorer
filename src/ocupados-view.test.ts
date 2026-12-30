import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  apilar,
  avisoHtml,
  avisoUltimo,
  cargarOcupados,
  celda,
  celdaCabecera,
  filaTabla,
  n1,
  ticksY,
  cifra,
  conclusionAreas,
  cuerpoHtml,
  dibujar,
  enlaceFuente,
  esFila,
  etiquetasX,
  filasDe,
  fuenteHtml,
  graficoAreas,
  ids,
  leyendaHtml,
  marco,
  milesTexto,
  montarAreas,
  pesoServicios,
  tablaAreas,
  total,
  trimestre,
  type DocAreas,
  type Fila,
  type WinAreas,
} from './ocupados-view.js';
import type { Nodo } from './relaciones-view.js';

const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const fila = (periodo: string, a = 800, i = 3000, c = 1500, s = 17000): Fila => ({ periodo, agricultura: a, industria: i, construccion: c, servicios: s });
const FILAS = [fila('2026-T1'), fila('2026-T2', 810, 3010.5, 1510, 17100), fila('2026-T3', 820, 3020, 1520, 17200.4)];

describe('datos', () => {
  it('ids lista los sectores de abajo arriba', () => {
    expect(ids()).toEqual(['agricultura', 'industria', 'construccion', 'servicios']);
  });
  it('esFila exige un trimestre AAAA-Tn y los 4 valores numéricos', () => {
    expect(esFila(fila('2026-T4'))).toBe(true);
    for (const mala of [null, 'x', 5, { ...fila('2026-T5') }, { ...fila('2026-T0') }, { ...fila('2026-01') }, { ...fila('x2026-T1') }, { ...fila('2026-T1x') }, { ...fila('2026-T1'), servicios: '1' }, { ...fila('2026-T1'), industria: Number.NaN }, { periodo: 1 }]) {
      expect(esFila(mala)).toBe(false);
    }
    expect(esFila({ ...fila('2026-T1'), agricultura: undefined })).toBe(false);
    expect(esFila({ ...fila('2026-T1'), construccion: undefined })).toBe(false);
  });
  it('filasDe ordena del trimestre más antiguo al más reciente y descarta lo mal formado', () => {
    expect(filasDe({ datos: [fila('2026-T3'), { periodo: 'mal' }, fila('2025-T4')] }).map((f) => f.periodo)).toEqual(['2025-T4', '2026-T3']);
  });
  it('filasDe lanza si no hay lista o está vacía', () => {
    expect(() => filasDe(null)).toThrow('no es una lista');
    expect(() => filasDe({})).toThrow('no es una lista');
    expect(() => filasDe({ datos: 'x' })).toThrow('no es una lista');
    expect(() => filasDe({ datos: [{ periodo: 'x' }] })).toThrow('no trae trimestres');
  });
});

describe('cifras y frase', () => {
  it('formatea trimestre, cifras y total', () => {
    expect(trimestre('2026-T3')).toBe('T3 2026');
    expect(cifra(17200.4)).toBe('17200,4');
    expect(cifra(790)).toBe('790');
    expect(total(fila('2026-T1'))).toBe(22300);
    expect(milesTexto(5000)).toBe('5.000');
    expect(milesTexto(20000)).toBe('20.000');
    expect(milesTexto(500)).toBe('500');
    expect(milesTexto(0)).toBe('0');
    expect(milesTexto(1234567)).toBe('1.234.567');
  });
  it('el peso de servicios es servicios/total con un decimal', () => {
    expect(pesoServicios(fila('2026-T1'))).toBe('76,2 %');
    expect(pesoServicios(fila('2026-T1', 0, 0, 0, 5))).toBe('100,0 %');
    expect(pesoServicios(fila('2026-T1', 100, 100, 100, 100))).toBe('25,0 %');
  });
  it('la frase da el peso del último trimestre disponible', () => {
    expect(conclusionAreas(FILAS)).toBe(`En el T3 2026, los servicios concentran el ${pesoServicios(FILAS[2] as Fila)} de los ocupados en España.`);
    expect(conclusionAreas(FILAS)).toContain('76,');
  });
});

describe('apilar', () => {
  it('acumula de abajo arriba por trimestre', () => {
    expect(apilar([fila('2026-T1', 1, 2, 3, 4), fila('2026-T2', 10, 20, 30, 40)])).toEqual([
      [1, 10],
      [3, 30],
      [6, 60],
      [10, 100],
    ]);
  });
});

describe('auxiliares', () => {
  it('n1 deja un decimal como mucho', () => {
    expect([n1(1.25), n1(3), n1(2.04), n1(10.0)]).toEqual(['1.3', '3', '2', '10']);
  });
  it('ticksY va de 0 a un múltiplo redondo que cubre el máximo', () => {
    expect(ticksY(22300)).toEqual([0, 5000, 10000, 15000, 20000, 25000]);
    expect(ticksY(20000)).toEqual([0, 5000, 10000, 15000, 20000]);
    expect(ticksY(7)).toEqual([0, 2, 4, 6, 8]);
    expect(ticksY(100)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(ticksY(3)).toEqual([0, 1, 2, 3]);
  });
  it('avisoUltimo solo avisa si la última actualización falló y trae el día', () => {
    const f = (o: unknown): string => avisoUltimo(JSON.stringify(o));
    expect(f({ ultima_descarga: '2026-12-18', fallo: true })).toBe(avisoHtml('Mostrando el último dato disponible del 18/12/2026: no se pudo actualizar desde el INE', 'relaciones-aviso-ultimo-dato'));
    expect(f({ ultima_descarga: '2026-12-18', fallo: false })).toBe('');
    expect(f({ ultima_descarga: '18-12-2026', fallo: true })).toBe('');
    expect(f({ fallo: true })).toBe('');
    expect(f(null)).toBe('');
    expect(avisoUltimo('no es json')).toBe('');
    expect(avisoUltimo(null)).toBe('');
    expect(avisoUltimo(undefined)).toBe('');
  });
});

describe('marco y ejes', () => {
  it('el marco crece con el ancho y solo deja sitio a los nombres si cabe', () => {
    expect(marco(300)).toEqual({ w: 300, h: 240, l: 56, r: 8, t: 16, b: 32, nombres: false });
    expect(marco(519).r).toBe(8);
    expect(marco(520).r).toBe(104);
    expect(marco(1000)).toMatchObject({ h: 360 });
    expect(marco(600).h).toBe(330);
  });
  it('rotula un trimestre de cada tantos como hagan falta para no pisarse', () => {
    expect(etiquetasX(5, 400)).toEqual([0, 1, 2, 3, 4]);
    expect(etiquetasX(40, 200)).toEqual([0, 11, 22, 33]);
    expect(etiquetasX(1, 200)).toEqual([0]);
    expect(etiquetasX(3, 100)).toEqual([0, 2]);
    expect(etiquetasX(3, 104)).toEqual([0, 1, 2]);
  });
});

describe('graficoAreas', () => {
  const svg = graficoAreas(FILAS, 700, NOMBRES);
  it('dibuja exactamente 4 áreas marcadas, una por sector, dentro de un SVG a escala 1', () => {
    expect(svg.match(/data-testid="relaciones-area"/g)).toHaveLength(4);
    expect(NOMBRES.every((n) => svg.includes(`data-sector="${n}"`))).toBe(true);
    expect(svg).toContain('viewBox="0 0 700 360"');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('width="700"');
    expect(svg).toContain('height="360"');
    expect(svg.startsWith('<svg class="oc-svg"')).toBe(true);
    expect(svg).not.toContain('<title>');
    expect(svg).not.toMatch(/onclick|pointer/);
  });
  it('cada área es un polígono cerrado entre el acumulado de su sector y el de abajo', () => {
    const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => String(m[1]));
    expect(d).toHaveLength(4);
    for (const x of d) {
      expect(x.startsWith('M')).toBe(true);
      expect(x.endsWith(' Z')).toBe(true);
      expect(x.match(/ L/g)).toHaveLength(FILAS.length * 2 - 1);
    }
  });
  it('el primer área apoya su base en el eje y el último llega al tope del eje Y', () => {
    const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => String(m[1]));
    expect(String(d[0]).split(' L').slice(-1)[0]).toBe('56,328 Z');
  });
  it('pone las marcas del eje Y con puntos de millar y las del X con el trimestre, y los nombres a la derecha', () => {
    expect(svg).toContain('>20.000<');
    expect(svg).toContain('>0<');
    expect(svg).toContain('>2026T1<');
    expect(NOMBRES.every((n) => svg.includes(`class="oc-nombre"`) && svg.includes(`>${n}</text>`))).toBe(true);
    expect(svg.match(/class="oc-nombre"/g)).toHaveLength(4);
  });
});

describe('graficoAreas: nombres y casos límite', () => {
  const svg = graficoAreas(FILAS, 700, NOMBRES);
  it('los nombres van en el centro de cada banda, a la derecha del último trimestre', () => {
    const ys = [...svg.matchAll(/class="oc-nombre" x="(\S+)" y="(\S+)"/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    expect(ys.map((p) => p[0])).toEqual([604, 604, 604, 604]);
    expect(ys.map((p) => p[1])).toEqual([...ys.map((p) => p[1])].sort((a, b) => b - a));
  });
  it('en pantalla estrecha no pone nombres junto al área (están en la leyenda)', () => {
    const estrecho = graficoAreas(FILAS, 300, NOMBRES);
    expect(estrecho).not.toContain('oc-nombre');
    expect(estrecho.match(/data-testid="relaciones-area"/g)).toHaveLength(4);
    expect(estrecho).toContain('viewBox="0 0 300 240"');
  });
  it('sin ancho usa 640 y con un solo trimestre dibuja áreas con anchura', () => {
    expect(graficoAreas(FILAS, 0, NOMBRES)).toContain('viewBox="0 0 640 352"');
    const uno = graficoAreas([fila('2026-T1')], 700, NOMBRES);
    expect(uno.match(/data-testid="relaciones-area"/g)).toHaveLength(4);
    expect(uno).toContain('M56,');
    expect(uno).toContain(' L596,');
  });
});

describe('leyenda, tabla y fuente', () => {
  it('la leyenda tiene una entrada por sector con su nombre visible', () => {
    const html = leyendaHtml(NOMBRES);
    expect(html.match(/<span class="oc-ley" data-testid="relaciones-leyenda-entrada">/g)).toHaveLength(4);
    expect(html).toContain('oc-muestra-agricultura" aria-hidden="true"></span>Agricultura</button></span></span></li>');
    expect(html).toContain('oc-muestra-servicios" aria-hidden="true"></span>Servicios</button></span></span></li>');
    expect(html.match(/<span class="oc-ley-in" data-testid="sector-conmutador"><button/g)).toHaveLength(4);
    expect(html).toContain('oc-muestra-construccion');
    expect(html).toContain('oc-muestra-industria');
  });
  it('la tabla tiene una fila por trimestre y una columna por sector, con los valores de los datos', () => {
    const html = tablaAreas(FILAS, NOMBRES);
    expect(html.startsWith('<table data-testid="ocupados-tabla"><caption>')).toBe(true);
    expect(html.match(/<tr data-periodo=/g)).toHaveLength(3);
    expect(html).toContain('<th scope="col">Trimestre</th><th scope="col">Agricultura</th><th scope="col">Industria</th><th scope="col">Construcción</th><th scope="col">Servicios</th>');
    expect(html).toContain('<tr data-periodo="2026-T2"><th scope="row">T2 2026</th><td data-testid="tabla-celda-agricultura">810</td><td data-testid="tabla-celda-industria">3010,5</td><td data-testid="tabla-celda-construccion">1510</td><td data-testid="tabla-celda-servicios">17100</td></tr>');
    expect(html).toContain('<td data-testid="tabla-celda-servicios">17200,4</td>');
  });
  it('la fuente cita la EPA del INE y enlaza a la tabla que dice la respuesta, solo si es del INE', () => {
    const url = 'https://www.ine.es/jaxiT3/Tabla.htm?t=4128';
    expect(enlaceFuente({ fuente_url: url })).toBe(url);
    for (const mala of [{ fuente_url: 'https://otro.es/' }, { fuente_url: 5 }, {}, null]) expect(enlaceFuente(mala)).toBe('https://www.ine.es/');
    const html = fuenteHtml({ fuente_url: url });
    expect(html).toContain('data-testid="ocupados-fuente"');
    expect(html).toContain(`<a href="${url}">INE – Encuesta de Población Activa (EPA)</a>`);
  });
  it('el aviso lleva su marca', () => {
    expect(avisoHtml('texto', 'relaciones-aviso')).toBe('<p class="notice oc-aviso" role="status" data-testid="relaciones-aviso">texto</p>');
  });
});

describe('cuerpoHtml', () => {
  it('junta frase, gráfico, leyenda, fuente y tabla', () => {
    const html = cuerpoHtml(FILAS, { fuente_url: 'https://www.ine.es/x' }, NOMBRES, null);
    for (const hook of ['ocupados-conclusion', 'relaciones-areas-grafico', 'ocupados-fuente', 'ocupados-tabla']) expect(html).toContain(`data-testid="${hook}"`);
    expect(html).toContain('id="oc-frase"');
    expect(html).toContain('id="oc-grafico"');
    expect(html).toContain('aria-label="Leyenda: sectores"');
    expect(html).toContain('role="region" aria-label="Tabla de ocupados por sector" tabindex="0"');
    expect(html).not.toMatch(/<select|<input|relaciones-aviso/);
    expect(html.match(/<button/g)).toHaveLength(6);
  });
  it('si la última actualización falló, avisa del último dato bueno junto a los datos', () => {
    const estado = JSON.stringify({ ultima_descarga: '2026-12-18', fallo: true, cambios: [] });
    const html = cuerpoHtml(FILAS, {}, NOMBRES, estado);
    expect(html).toContain('data-testid="relaciones-aviso-ultimo-dato">Mostrando el último dato disponible del 18/12/2026: no se pudo actualizar desde el INE</p>');
    expect(cuerpoHtml(FILAS, {}, NOMBRES, JSON.stringify({ ultima_descarga: '2026-12-18', fallo: false }))).not.toContain('aviso');
    expect(cuerpoHtml(FILAS, {}, NOMBRES, 'no es json')).not.toContain('aviso');
  });
});

interface Nodos {
  caja: Nodo & { ancho: number };
  doc: DocAreas;
  head: string[];
  main: string[];
  antesIpc: string[];
  cuerpo: { innerHTML: string };
}

const CARGANDO = '<div class="oc-cuerpo" id="oc-cuerpo" data-testid="vista-principal"><p class="notice oc-aviso" role="status" data-testid="relaciones-ocupados-cargando">Cargando los datos de ocupados por sector…</p></div>';

function entorno(mainExiste = true, ipcExiste = false): Nodos {
  const head: string[] = [];
  const main: string[] = [];
  const antesIpc: string[] = [];
  const hueco = (lista: string[], donde: string) => ({ insertAdjacentHTML: (p: string, h: string) => lista.push(p === donde ? h : `${p}:${h}`) });
  const nodos: Record<string, unknown> = { main: mainExiste ? hueco(main, 'beforeend') : null, '#ipc': ipcExiste ? hueco(antesIpc, 'beforebegin') : null };
  const caja = { innerHTML: '', textContent: '', hidden: false, clientWidth: 700, ancho: 700, setAttribute: () => undefined, addEventListener: () => undefined };
  const cuerpo = { innerHTML: '' };
  const doc = {
    head: { insertAdjacentHTML: (_: string, h: string) => head.push(h), appendChild: () => undefined },
    createElement: () => ({ src: '' }),
    querySelector: (selector: string) => nodos[selector] ?? null,
    getElementById: (id: string) => ({ 'oc-grafico': caja, 'oc-cuerpo': cuerpo })[id] ?? null,
  } as unknown as DocAreas;
  return { caja, doc, head, main, antesIpc, cuerpo };
}

const PIEZAS = { estilo: '<style>x</style>', marco: '<section>(<!--cuerpo-->)</section>', nombres: NOMBRES, seccion: { marco: '<!--relaciones-ocupados-->', script: 'd.js' } };

describe('dibujar', () => {
  it('pinta el gráfico al ancho de su caja y lo repinta al cambiar la ventana', () => {
    const { caja, doc } = entorno();
    const oyentes: Record<string, () => void> = {};
    dibujar(doc, FILAS, NOMBRES, { addEventListener: (t, l) => (oyentes[t] = l) });
    expect(caja.innerHTML).toContain('viewBox="0 0 700 360"');
    caja.clientWidth = 300;
    oyentes.resize?.();
    expect(caja.innerHTML).toContain('viewBox="0 0 300 240"');
  });
  it('una gráfica ya no vigente no se repinta al cambiar la ventana', () => {
    const { caja, doc } = entorno();
    const oyentes: Record<string, () => void> = {};
    dibujar(doc, FILAS, NOMBRES, { addEventListener: (t, l) => (oyentes[t] = l) }, { vigente: () => false });
    expect(caja.innerHTML).toContain('viewBox="0 0 700 360"');
    caja.clientWidth = 300;
    oyentes.resize?.();
    expect(caja.innerHTML).toContain('viewBox="0 0 700 360"');
    expect(caja.innerHTML).not.toContain('viewBox="0 0 300 240"');
  });
  it('sin la caja del gráfico no dibuja ni oye la ventana (y no lanza)', () => {
    const { doc } = entorno();
    const sinCaja = { ...doc, getElementById: () => null } as unknown as DocAreas;
    const oyente = vi.fn();
    expect(() => dibujar(sinCaja, FILAS, NOMBRES, { addEventListener: oyente })).not.toThrow();
    expect(oyente).not.toHaveBeenCalled();
  });
});

describe('montarAreas', () => {
  it('con datos añade la hoja y la sección, y dibuja el gráfico', async () => {
    const { doc, head, main, caja, cuerpo } = entorno();
    const addEventListener = vi.fn();
    const win: WinAreas = { addEventListener };
    const load = vi.fn().mockResolvedValue({ datos: FILAS, fuente_url: 'https://www.ine.es/t' });
    await montarAreas(doc, PIEZAS, 'data/ocupados-sector/espana.json', load, win);
    expect(load).toHaveBeenCalledWith('data/ocupados-sector/espana.json');
    expect(head).toEqual(['<style>x</style>']);
    expect(main).toEqual([`<section>(${CARGANDO})</section>`]);
    expect(cuerpo.innerHTML).toContain('data-testid="ocupados-tabla"');
    expect(cuerpo.innerHTML.startsWith('<div data-testid="grafico-ocupados-conclusion">')).toBe(true);
    expect(caja.innerHTML.split('data-testid="relaciones-area"')).toHaveLength(5);
    expect(addEventListener).toHaveBeenCalledWith('resize', expect.any(Function));
  });
  it('si la sección del IPC ya está, la sección va justo antes de ella y no al final de <main>', async () => {
    const { doc, main, antesIpc, caja } = entorno(true, true);
    await montarAreas(doc, PIEZAS, 'u', () => Promise.resolve({ datos: FILAS }), { addEventListener: vi.fn() });
    expect(main).toEqual([]);
    expect(antesIpc).toEqual([`<section>(${CARGANDO})</section>`]);
    expect(caja.innerHTML).toContain('data-testid="relaciones-area"');
  });
  it('sin la sección del IPC, la sección va al final de <main>', async () => {
    const { doc, main, antesIpc, cuerpo } = entorno(true, false);
    await montarAreas(doc, PIEZAS, 'u', () => Promise.reject(new Error('x')), { addEventListener: vi.fn() });
    expect(antesIpc).toEqual([]);
    expect(main).toEqual([`<section>(${CARGANDO})</section>`]);
    expect(cuerpo.innerHTML.startsWith('<div data-testid="mensaje-error"><p class="notice oc-aviso"')).toBe(true);
  });
});

describe('montarAreas con estado', () => {
  it('con el estado de la respuesta, avisa del último dato bueno', async () => {
    const { doc, cuerpo } = entorno();
    const win: WinAreas = { addEventListener: vi.fn(), ocupadosEstado: JSON.stringify({ ultima_descarga: '2026-12-18', fallo: true }) };
    await montarAreas(doc, PIEZAS, 'u', () => Promise.resolve({ datos: FILAS }), win);
    expect(cuerpo.innerHTML).toContain('relaciones-aviso-ultimo-dato');
  });
  it('si la consulta falla muestra el aviso de la capa de datos y ningún gráfico', async () => {
    const { doc, head, main, caja, cuerpo } = entorno();
    const addEventListener = vi.fn();
    const win: WinAreas = { addEventListener };
    await montarAreas(doc, PIEZAS, 'u', () => Promise.reject(new Error('HTTP 503')), win);
    expect(head).toEqual(['<style>x</style>']);
    expect(main).toEqual([`<section>(${CARGANDO})</section>`]);
    expect(cuerpo.innerHTML).toBe('<div data-testid="mensaje-error"><p class="notice oc-aviso" role="status" data-testid="relaciones-aviso">No se han podido cargar los datos de ocupados por sector. Vuelve a intentarlo más tarde.</p></div>');
    expect(caja.innerHTML).toBe('');
    expect(addEventListener).not.toHaveBeenCalled();
  });
  it('si no trae trimestres también muestra el aviso', async () => {
    const { doc, cuerpo } = entorno();
    await montarAreas(doc, PIEZAS, 'u', () => Promise.resolve({ datos: [] }), { addEventListener: vi.fn() });
    expect(cuerpo.innerHTML).toContain('relaciones-aviso');
    expect(cuerpo.innerHTML).not.toContain('relaciones-area');
  });
  it('el texto del cuerpo se inserta tal cual, aunque lleve «$&»', async () => {
    const { doc, cuerpo } = entorno();
    await montarAreas(doc, PIEZAS, 'u', () => Promise.resolve({ datos: FILAS, fuente_url: 'https://www.ine.es/$&' }), { addEventListener: vi.fn() });
    expect(cuerpo.innerHTML).toContain('https://www.ine.es/$&');
  });
  it('sin <main> no hace nada, ni pide los datos', async () => {
    const { doc, head } = entorno(false);
    const load = vi.fn();
    await montarAreas(doc, PIEZAS, 'u', load, { addEventListener: vi.fn() });
    expect(load).not.toHaveBeenCalled();
    expect(head).toEqual([]);
  });
});

describe('cargarOcupados', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('con 2xx pide la URL exacta, guarda el estado en la ventana y devuelve el JSON', async () => {
    const pedidos: string[] = [];
    const body = { datos: FILAS };
    const win: WinAreas = { addEventListener: vi.fn() };
    vi.stubGlobal('window', win);
    vi.stubGlobal('fetch', (u: string) => {
      pedidos.push(u);
      return Promise.resolve({ ok: true, status: 200, headers: { get: (h: string) => (h === 'x-ipc-estado' ? '{"fallo":false}' : null) }, json: () => Promise.resolve(body) });
    });
    await expect(cargarOcupados('data/ocupados-sector/espana.json')).resolves.toBe(body);
    expect(pedidos).toEqual(['data/ocupados-sector/espana.json']);
    expect(win.ocupadosEstado).toBe('{"fallo":false}');
  });
  it('si no es 2xx rechaza con el estado y no toca la ventana', async () => {
    const win: WinAreas = { addEventListener: vi.fn() };
    vi.stubGlobal('window', win);
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 503, headers: { get: () => 'x' }, json: () => Promise.resolve({}) }));
    await expect(cargarOcupados('u')).rejects.toThrow('HTTP 503');
    expect(win.ocupadosEstado).toBeUndefined();
  });
  it('montarAreas con cargarOcupados: si la consulta falla, pinta el aviso', async () => {
    const { doc, cuerpo } = entorno();
    vi.stubGlobal('window', {});
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 500 }));
    await montarAreas(doc, PIEZAS, 'data/ocupados-sector/espana.json', cargarOcupados, { addEventListener: vi.fn() });
    expect(cuerpo.innerHTML).toContain('data-testid="relaciones-aviso"');
  });
});

// FACT-73: el bloque aparece enseguida con su aviso de carga y se rellena al llegar la respuesta.
describe('montarAreas: antes y después de la respuesta', () => {
  it('el bloque y el aviso de carga están antes de que llegue la respuesta', async () => {
    const { doc, head, main, cuerpo } = entorno();
    let soltar: ((v: unknown) => void) | undefined;
    const pendiente = montarAreas(doc, PIEZAS, 'u', () => new Promise((r) => (soltar = r)), { addEventListener: vi.fn() });
    expect(head).toEqual(['<style>x</style>']);
    expect(main).toEqual([`<section>(${CARGANDO})</section>`]);
    expect(cuerpo.innerHTML).toBe('');
    soltar?.({ datos: FILAS });
    await pendiente;
    expect(cuerpo.innerHTML).toContain('data-testid="ocupados-tabla"');
  });
  it('usa el estado de la respuesta que llega, aunque otra lo cambie después de dibujar', async () => {
    const { doc, cuerpo } = entorno();
    const win: WinAreas = { addEventListener: vi.fn() };
    const load = (): Promise<unknown> => {
      win.ocupadosEstado = JSON.stringify({ ultima_descarga: '2026-12-18', fallo: true });
      return Promise.resolve({ datos: FILAS });
    };
    await montarAreas(doc, PIEZAS, 'u', load, win);
    win.ocupadosEstado = null;
    expect(cuerpo.innerHTML).toContain('relaciones-aviso-ultimo-dato');
  });
  it('si el cuerpo del bloque ya no está, no pinta nada ni dibuja', async () => {
    const { doc, caja } = entorno();
    const sinCuerpo = { ...doc, getElementById: (id: string) => (id === 'oc-grafico' ? caja : null) } as unknown as DocAreas;
    const addEventListener = vi.fn();
    await montarAreas(sinCuerpo, PIEZAS, 'u', () => Promise.resolve({ datos: FILAS }), { addEventListener });
    expect(caja.innerHTML).toBe('');
    expect(addEventListener).not.toHaveBeenCalled();
  });
});

describe('cargarOcupados: plazo de cada intento y estado de la respuesta', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('cada intento lleva su tiempo máximo: si la app no responde a tiempo, rechaza sin tocar la ventana', async () => {
    const win: WinAreas = { addEventListener: vi.fn() };
    vi.stubGlobal('window', win);
    const signals: AbortSignal[] = [];
    vi.stubGlobal('fetch', (_: string, init: { signal: AbortSignal }) => {
      signals.push(init.signal);
      return new Promise((_ok, ko) => init.signal.addEventListener('abort', () => ko(new Error('abortado'))));
    });
    await expect(cargarOcupados('u', 5)).rejects.toThrow('abortado');
    expect(signals[0]?.aborted).toBe(true);
    expect(win.ocupadosEstado).toBeUndefined();
  });
  it('por defecto espera 20 s por intento', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    vi.stubGlobal('window', {});
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 500 }));
    await expect(cargarOcupados('u')).rejects.toThrow('HTTP 500');
    expect(timeout).toHaveBeenCalledWith(20_000);
    timeout.mockRestore();
  });
  it('guarda el estado cuando ya tiene el cuerpo, no al recibir las cabeceras', async () => {
    const win: WinAreas = { addEventListener: vi.fn() };
    vi.stubGlobal('window', win);
    let soltar: ((v: unknown) => void) | undefined;
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, status: 200, headers: { get: () => 'e' }, json: () => new Promise((r) => (soltar = r)) }));
    const p = cargarOcupados('u');
    await vi.waitFor(() => expect(soltar).toBeDefined());
    expect(win.ocupadosEstado).toBeUndefined();
    soltar?.({ datos: [] });
    await expect(p).resolves.toEqual({ datos: [] });
    expect(win.ocupadosEstado).toBe('e');
  });
});

describe('celdas de la tabla', () => {
  it('cabecera, celda y fila', () => {
    expect(celdaCabecera('Servicios')).toBe('<th scope="col">Servicios</th>');
    expect(celda(3010.5, "industria")).toBe('<td data-testid="tabla-celda-industria">3010,5</td>');
    expect(filaTabla(fila('2026-T2', 1, 2, 3, 4))).toBe('<tr data-periodo="2026-T2"><th scope="row">T2 2026</th><td data-testid="tabla-celda-agricultura">1</td><td data-testid="tabla-celda-industria">2</td><td data-testid="tabla-celda-construccion">3</td><td data-testid="tabla-celda-servicios">4</td></tr>');
  });
});

describe('graficoAreas: escala y posiciones exactas', () => {
  const filas = [fila('2026-T1'), fila('2026-T2', 10, 10, 10, 10), fila('2026-T3', 10, 10, 10, 10)];
  const svg = graficoAreas(filas, 300, NOMBRES);
  it('el tope del eje Y sale del trimestre con la pila más alta', () => {
    expect(svg).toContain('>25.000</text>');
    expect(svg).not.toContain('>40</text>');
  });
  it('los trimestres se reparten por el ancho interior', () => {
    expect(svg).toContain('<g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre"><text class="oc-axis oc-axis-x" data-testid="chart-x-tick" x="56" y="232">2026T1</text></g></g>');
    expect(svg).toContain('<g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre"><text class="oc-axis oc-axis-x" data-testid="chart-x-tick" x="174" y="232">2026T2</text></g></g>');
    expect(svg).toContain('<g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre"><text class="oc-axis oc-axis-x" data-testid="chart-x-tick" x="292" y="232">2026T3</text></g></g>');
  });
  it('en estrecho el SVG acaba con la última área y la guía oculta', () => {
    expect(svg.endsWith('</path></g></g><line class="oc-guia" x1="0" x2="0" y1="16" y2="208" visibility="hidden"/></svg>')).toBe(true);
  });
});

describe('script de la sección', () => {
  it('publica todas sus funciones, en orden', async () => {
    const { AREAS_FUNCTIONS } = await import('./ocupados-view.js');
    expect(AREAS_FUNCTIONS.map((f) => f.name)).toEqual(['ids', 'repartir', 'vistaFila', 'vista', 'valorTexto', 'unidadNombre', 'controlHtml', 'alternar', 'pulsar', 'marcarControles', 'esFila', 'filasDe', 'trimestre', 'cifra', 'total', 'pesoServicios', 'conclusionAreas', 'apilar', 'marco', 'milesTexto', 'etiquetasX', 'n1', 'ticksY', 'ticksDe', 'etiquetaY', 'avisoUltimo', 'graficoAreas', 'conAnimacion', 'totalCifra', 'detalleHtml', 'xDe', 'indiceDe', 'destinoTecla', 'moverGuia', 'conectar', 'leyendaHtml', 'celdaCabecera', 'celda', 'filaTabla', 'tablaAreas', 'enlaceFuente', 'fuenteHtml', 'avisoHtml', 'cuerpoHtml', 'dibujar', 'cargarOcupados', 'esperarEn', 'cargarConReintento', 'enRelaciones', 'cuerpoCargando', 'selectorHtml', 'urlTerritorio', 'pintarOcupados', 'periodoAreasHtml', 'ponerPeriodoAreas', 'mostrarOcupados', 'bloquearPeriodo', 'corregirPeriodo', 'montarAreas', 'trimestreEje', 'recorte', 'tramoEntre', 'normalizarTramo', 'moverAsa', 'pasoTecla', 'pistaEstilo', 'fijarAsa', 'asaHtml', 'tramoHtml', 'resetHtml', 'marcarAsas', 'actualizarTramo', 'indiceEnGrafico', 'arrastrar', 'arrastrarAsas', 'conectarTramo', 'consulta', 'valido', 'guardar', 'leerFiltros', 'guardarFiltros', 'aniosAreas', 'tramoDeAnio', 'anioDeTramo', 'periodoDeTramo', 'tramoDePeriodo', 'periodoValido', 'ocultosDeSerie', 'serieDe', 'estadoInicial', 'aplicarInicio']);
  });
});
