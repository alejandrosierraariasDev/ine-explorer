import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import {
  montarPiramide,
  pirAnchos,
  pirAnimar,
  pirBloquear,
  pirControles,
  pirDatos,
  pirElegir,
  pirLeer,
  pirOpcion,
  pirPintar,
  pirSelectAnio,
  pirUrl,
  pirValorDe,
  type PirControl,
  type PirEl,
  type PirWin,
} from './piramide-view.js';
import type { Piramide } from './piramide.js';

const datos = (territorio: string, anios: [number, number], k = 1): Piramide => ({
  territorio,
  unidad: 'personas',
  fuente: 'INE',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios,
  anios_disponibles: [2000, 2010, 2020],
  grupos: [
    { grupo: '0-4', hombres: [100 * k, 50 * k], mujeres: [90 * k, 40 * k] },
    { grupo: '5+', hombres: [200, 100], mujeres: [180, 80] },
  ],
});

const TERR = [
  { nombre: 'España', slug: 'espana' },
  { nombre: 'Galicia', slug: 'galicia' },
];
const piezas = { estilo: '<style></style>', url: 'data/piramide/espana.json', territorios: TERR };
const win = { MutationObserver: class {} } as unknown as PirWin;

type Carga = (url: string) => Promise<{ datos: Piramide; estado: unknown }>;

async function montar(load: Carga): Promise<{ doc: Document; bloque: PirEl; dom: JSDOM }> {
  const dom = new JSDOM('<head></head><body><div id="relaciones-piramide"></div></body>');
  await montarPiramide(dom.window.document, piezas, load, win);
  const bloque = dom.window.document.querySelector('[data-testid="piramide-bloque"]') as unknown as PirEl;
  return { doc: dom.window.document, bloque, dom };
}

const cambiar = (dom: JSDOM, id: string, valor: string): void => {
  const sel = dom.window.document.querySelector(`[data-testid="${id}"]`) as HTMLSelectElement;
  sel.value = valor;
  sel.dispatchEvent(new dom.window.Event('change'));
};

const esperar = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('selectores: marcado', () => {
  it('una opción lleva su valor, su texto y sus marcas', () => {
    expect(pirOpcion('a', 'A', { elegida: false, bloqueada: false })).toBe('<option value="a">A</option>');
    expect(pirOpcion('a', 'A', { elegida: true, bloqueada: false })).toBe('<option value="a" selected>A</option>');
    expect(pirOpcion('a', 'A', { elegida: false, bloqueada: true })).toBe('<option value="a" disabled>A</option>');
    expect(pirOpcion('a<', 'A<b', { elegida: true, bloqueada: true })).toBe('<option value="a" selected disabled>Ab</option>');
  });
  it('el selector de año lista todos los años y bloquea el del otro', () => {
    expect(pirSelectAnio('pyramid-range', 'Año de inicio', { disponibles: [2000, 2010, 2020], elegido: 2000, otro: 2020 })).toBe(
      '<label class="pir-campo">Año de inicio<select class="pir-select" data-testid="pyramid-range"><option value="2000" selected>2000</option><option value="2010">2010</option><option value="2020" disabled>2020</option></select></label>',
    );
  });
  it('los controles: territorio y los dos años', () => {
    const h = pirControles(TERR, [2000, 2020], { slug: 'galicia', anios: [2000, 2020] });
    expect(h).toBe(
      '<div class="pir-controles" role="group" aria-label="Elegir territorio y años" data-testid="filtros-piramide">' +
        '<label class="pir-campo">Territorio<select class="pir-select" data-testid="filtro-cambio-piramide"><option value="espana">España</option><option value="galicia" selected>Galicia</option></select></label>' +
        '<label class="pir-campo">Año de inicio<select class="pir-select" data-testid="pyramid-range"><option value="2000" selected>2000</option><option value="2020" disabled>2020</option></select></label>' +
        '<label class="pir-campo">Año final<select class="pir-select" data-testid="pyramid-period"><option value="2000" disabled>2000</option><option value="2020" selected>2020</option></select></label></div>',
    );
  });
  it('los datos nombran el territorio y los dos años en el gráfico y en la tabla', () => {
    const h = pirDatos(datos('Galicia', [2010, 2020]), []);
    expect(h).toContain('<div data-testid="pyramid-chart"><h3>Población por sexo y edad, Galicia, 2010 y 2020</h3>');
    expect(h).toContain('<caption>Población por grupo de edad y sexo, Galicia, 2010 y 2020</caption>');
  });
  it('la dirección de cada territorio y años', () => {
    expect(pirUrl('data/piramide/espana.json', 'galicia', null)).toBe('data/piramide/galicia.json');
    expect(pirUrl('data/piramide/espana.json', 'espana', [2010, 2020])).toBe('data/piramide/espana.json?anio1=2010&anio2=2020');
    expect(pirUrl('/d/espana.json', 'madrid', [1971, 2026])).toBe('/d/madrid.json?anio1=1971&anio2=2026');
  });
});

describe('selectores: comportamiento', () => {
  it('al montar: España y los años por defecto, y todos los años disponibles', async () => {
    const { bloque } = await montar(() => Promise.resolve({ datos: datos('España', [2000, 2020]), estado: null }));
    expect(pirLeer(bloque)).toEqual({ slug: 'espana', anios: [2000, 2020] });
    expect(bloque.querySelectorAll('[data-testid="pyramid-range"] option')).toHaveLength(3);
    expect(bloque.querySelectorAll('[data-testid="filtro-cambio-piramide"] option')).toHaveLength(2);
    expect(pirValorDe(bloque, 'filtro-cambio-piramide')).toBe('espana');
  });
  it('no se puede elegir el mismo año: la opción del otro selector está deshabilitada y se actualiza', async () => {
    const { bloque, dom } = await montar(() => Promise.resolve({ datos: datos('España', [2000, 2020]), estado: null }));
    const dis = (id: string): string[] =>
      Array.from(bloque.querySelectorAll(`[data-testid="${id}"] option`)).filter((o) => o.getAttribute('disabled') !== null).map((o) => String(o.getAttribute('value')));
    expect(dis('pyramid-range')).toEqual(['2020']);
    expect(dis('pyramid-period')).toEqual(['2000']);
    cambiar(dom, 'pyramid-range', '2010');
    await esperar();
    expect(dis('pyramid-range')).toEqual(['2020']);
    expect(dis('pyramid-period')).toEqual(['2010']);
  });
  it('al elegir territorio y años pide esa consulta y pone sus datos', async () => {
    const pedidas: string[] = [];
    const { dom, doc } = await montar((u) => {
      pedidas.push(u);
      const m = /galicia/.test(u) ? datos('Galicia', [2010, 2020], 2) : datos('España', [2000, 2020]);
      return Promise.resolve({ datos: m, estado: null });
    });
    cambiar(dom, 'filtro-cambio-piramide', 'galicia');
    await esperar();
    expect(pedidas).toEqual(['data/piramide/espana.json', 'data/piramide/galicia.json?anio1=2000&anio2=2020']);
    cambiar(dom, 'pyramid-range', '2010');
    await esperar();
    expect(pedidas[2]).toBe('data/piramide/galicia.json?anio1=2010&anio2=2020');
    expect(doc.querySelector('[data-testid="pyramid-chart"] h3')?.textContent).toBe('Población por sexo y edad, Galicia, 2010 y 2020');
    expect(doc.querySelector('[data-testid="pyramid-table"] caption')?.textContent).toContain('Galicia, 2010 y 2020');
    expect(doc.querySelectorAll('[data-testid="pyramid-bar"]')).toHaveLength(8);
    expect(doc.querySelector('[data-testid="pyramid-conclusion"]')).not.toBeNull();
  });
});

describe('selectores: fallos y años iguales', () => {
  it('si fallan los datos: aviso, selectores habilitados; al elegir bien, el aviso desaparece', async () => {
    const { dom, doc } = await montar((u) => (/galicia/.test(u) ? Promise.reject(new Error('x')) : Promise.resolve({ datos: datos('España', [2000, 2020]), estado: null })));
    cambiar(dom, 'filtro-cambio-piramide', 'galicia');
    await esperar();
    expect(doc.querySelectorAll('[data-testid="data-warning"]')).toHaveLength(1);
    expect(doc.querySelector('[data-testid="pyramid-chart"]')).toBeNull();
    for (const id of ['filtro-cambio-piramide', 'pyramid-range', 'pyramid-period']) expect((doc.querySelector(`[data-testid="${id}"]`) as HTMLSelectElement).disabled).toBe(false);
    cambiar(dom, 'filtro-cambio-piramide', 'espana');
    await esperar();
    expect(doc.querySelector('[data-testid="data-warning"]')).toBeNull();
    expect(doc.querySelector('[data-testid="pyramid-chart"]')).not.toBeNull();
  });
  it('si dos años fueran iguales no pide nada', async () => {
    let n = 0;
    const { dom } = await montar(() => {
      n++;
      return Promise.resolve({ datos: datos('España', [2000, 2020]), estado: null });
    });
    cambiar(dom, 'pyramid-range', '2020');
    await esperar();
    expect(n).toBe(1);
  });
});

describe('selectores: peticiones solapadas y casos límite', () => {
  it('una respuesta anterior no pisa a la última petición', async () => {
    const pend: Array<(r: { datos: Piramide; estado: unknown }) => void> = [];
    const { dom, doc } = await montar((u) => (u === piezas.url ? Promise.resolve({ datos: datos('España', [2000, 2020]), estado: null }) : new Promise((r) => pend.push(r))));
    cambiar(dom, 'filtro-cambio-piramide', 'galicia');
    cambiar(dom, 'pyramid-range', '2010');
    pend[1]?.({ datos: datos('Galicia', [2010, 2020]), estado: null });
    await esperar();
    pend[0]?.({ datos: datos('Vieja', [2000, 2020]), estado: null });
    await esperar();
    expect(doc.querySelector('[data-testid="pyramid-chart"] h3')?.textContent).toContain('Galicia, 2010 y 2020');
  });
  it('un fallo anterior no pisa a la última petición', async () => {
    const pend: Array<{ ok: (r: { datos: Piramide; estado: unknown }) => void; ko: (e: Error) => void }> = [];
    const { dom, doc } = await montar((u) => (u === piezas.url ? Promise.resolve({ datos: datos('España', [2000, 2020]), estado: null }) : new Promise((ok, ko) => pend.push({ ok, ko }))));
    cambiar(dom, 'filtro-cambio-piramide', 'galicia');
    cambiar(dom, 'pyramid-range', '2010');
    pend[1]?.ok({ datos: datos('Galicia', [2010, 2020]), estado: null });
    await esperar();
    pend[0]?.ko(new Error('x'));
    await esperar();
    expect(doc.querySelector('[data-testid="data-warning"]')).toBeNull();
  });
  it('sin zona de datos no hace nada', async () => {
    const dom = new JSDOM('<body><div id="b"><select data-testid="filtro-cambio-piramide"></select></div></body>');
    let n = 0;
    const ctl: PirControl = { bloque: dom.window.document.querySelector('#b') as unknown as PirEl, piezas, load: () => (n++, Promise.reject(new Error('x'))), n: 0 };
    await pirElegir(ctl);
    expect(n).toBe(0);
    expect(ctl.n).toBe(0);
  });
  it('sin años disponibles ofrece los dos de la respuesta', async () => {
    const d = { ...datos('España', [2000, 2020]) };
    delete d.anios_disponibles;
    const { bloque } = await montar(() => Promise.resolve({ datos: d, estado: null }));
    expect(bloque.querySelectorAll('[data-testid="pyramid-period"] option')).toHaveLength(2);
  });
  it('si la primera carga falla, solo el aviso', async () => {
    const { doc } = await montar(() => Promise.reject(new Error('x')));
    expect(doc.querySelector('[data-testid="data-warning"]')).not.toBeNull();
    expect(doc.querySelector('[data-testid="filtro-cambio-piramide"]')).toBeNull();
  });
  it('pirBloquear con un selector que no existe no falla', () => {
    expect(() => pirBloquear(null, 2020)).not.toThrow();
  });
});

describe('animación de las barras', () => {
  const zonaDe = (html: string): { zona: PirEl; dom: JSDOM } => {
    const dom = new JSDOM(`<body><div id="z">${html}</div></body>`);
    return { zona: dom.window.document.querySelector('#z') as unknown as PirEl, dom };
  };
  const barras = '<span class="pir-barra" style="width:10%"></span><span class="pir-contorno" style="width:20%"></span>';
  it('lee los anchos en orden', () => {
    expect(pirAnchos(zonaDe(barras).zona)).toEqual(['10%', '20%']);
  });
  it('al aparecer parte de 0% y termina en su ancho; con los anteriores parte de ellos', () => {
    const a = zonaDe(barras);
    const vistos: string[][] = [];
    const orig = Object.getOwnPropertyDescriptor(a.dom.window.HTMLElement.prototype, 'offsetWidth');
    Object.defineProperty(a.dom.window.HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => {
        vistos.push(pirAnchos(a.zona));
        return 0;
      },
    });
    pirAnimar(a.zona, []);
    expect(vistos).toEqual([['0%', '0%']]);
    expect(pirAnchos(a.zona)).toEqual(['10%', '20%']);
    pirAnimar(a.zona, ['30%']);
    expect(vistos[1]).toEqual(['30%', '0%']);
    expect(pirAnchos(a.zona)).toEqual(['10%', '20%']);
    if (orig !== undefined) Object.defineProperty(a.dom.window.HTMLElement.prototype, 'offsetWidth', orig);
  });
  it('pintar sustituye el contenido y anima desde los anchos anteriores', () => {
    const a = zonaDe(barras);
    pirPintar(a.zona, '<span class="pir-barra" style="width:50%"></span>');
    expect(pirAnchos(a.zona)).toEqual(['50%']);
    expect(a.zona.innerHTML).toContain('50%');
  });
  it('sin barras no falla', () => {
    const a = zonaDe('');
    expect(() => pirAnimar(a.zona, [])).not.toThrow();
  });
});
