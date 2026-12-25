// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { alternar, controlHtml, cuerpoHtml, detalleHtml, dibujar, graficoAreas, leyendaHtml, marcarControles, pulsar, repartir, tablaAreas, unidadNombre, valorTexto, vista, vistaFila, type Elem, type EstadoAreas, type Fila } from './ocupados-view.js';

const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const fila = (periodo: string, a: number, i: number, c: number, s: number): Fila => ({ periodo, agricultura: a, industria: i, construccion: c, servicios: s });
const FILAS = [fila('2026-T1', 800.3, 3000.1, 1500.2, 17000.4), fila('2026-T2', 1, 1, 1, 0)];

describe('reparto y vista en porcentaje', () => {
  it('repartir suma exactamente 1000 décimas y sin pesos da ceros', () => {
    expect(repartir([1, 1, 1])).toEqual([334, 333, 333]);
    expect(repartir([0, 0])).toEqual([0, 0]);
    expect(repartir([2, 1]).reduce((a, b) => a + b, 0)).toBe(1000);
  });
  it('en % los visibles suman 100 y los ocultos valen 0', () => {
    const v = vistaFila(FILAS[0] as Fila, 'pct', ['industria']);
    expect(v.industria).toBe(0);
    expect(Math.round((v.agricultura + v.construccion + v.servicios) * 10)).toBe(1000);
    const t = vistaFila(FILAS[0] as Fila, 'pct', []);
    expect(Math.round((t.agricultura + t.industria + t.construccion + t.servicios) * 10)).toBe(1000);
  });
  it('en miles conserva los valores y solo anula los ocultos', () => {
    expect(vista(FILAS, 'miles', ['servicios'])[0]).toEqual({ periodo: '2026-T1', agricultura: 800.3, industria: 3000.1, construccion: 1500.2, servicios: 0 });
  });
});

describe('textos de unidad', () => {
  it('valorTexto, unidadNombre y alternar', () => {
    expect(valorTexto(3.5, 'pct', false)).toBe('3,5 %');
    expect(valorTexto(780.3, 'miles', false)).toBe('780,3');
    expect(valorTexto(5, 'miles', true)).toBe('–');
    expect(unidadNombre('pct')).toBe('% del total');
    expect(unidadNombre('miles')).toBe('miles de personas');
    expect(alternar([], 'industria')).toEqual(['industria']);
    expect(alternar(['industria', 'servicios'], 'industria')).toEqual(['servicios']);
  });
  it('el control tiene solo dos opciones y marca la elegida', () => {
    const html = controlHtml('pct');
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain('data-testid="unidad-opcion-miles" aria-checked="false">miles de personas');
    expect(html).toContain('data-testid="unidad-opcion-porcentaje" aria-checked="true">% del total');
  });
});

describe('gráfico, detalle, tabla y leyenda en % y con sectores ocultos', () => {
  it('el eje llega a 100 % y las 4 áreas se dibujan', () => {
    const svg = graficoAreas(FILAS, 600, NOMBRES, 'pct');
    expect([...svg.matchAll(/data-testid="eje-y-etiqueta"[^>]*>([^<]*)</g)].map((m) => m[1])).toEqual(['0 %', '20 %', '40 %', '60 %', '80 %', '100 %']);
    expect(svg.match(/data-testid="area-/g)).toHaveLength(4);
    expect(svg).toContain('en porcentaje del total');
  });
  it('un sector oculto no se dibuja ni lleva nombre y en miles el eje es de miles', () => {
    const svg = graficoAreas(FILAS, 600, NOMBRES, 'miles', ['industria']);
    expect(svg).not.toContain('data-testid="area-industria"');
    expect(svg).not.toContain('>Industria<');
    expect(svg.match(/data-testid="area-/g)).toHaveLength(3);
    expect(svg).toContain('>5.000<');
  });
  it('con todo oculto no falla', () => {
    expect(() => graficoAreas(FILAS, 600, NOMBRES, 'miles', ['agricultura', 'industria', 'construccion', 'servicios'])).not.toThrow();
  });
  it('detalle y tabla muestran la unidad elegida', () => {
    const d = detalleHtml(FILAS[1] as Fila, NOMBRES, 'pct', ['servicios']);
    expect(d).toContain('detalle-valor-agricultura">33,4 %<');
    expect(d).toContain('detalle-valor-servicios">–<');
    expect(d).toContain('detalle-valor-total">100,0 %<');
    const t = tablaAreas(FILAS, NOMBRES, 'pct');
    expect(t).toContain('(% del total)');
    expect(t).toContain('<td data-testid="tabla-celda-agricultura">3,6 %</td>');
  });
  it('la leyenda marca como no pulsada la entrada oculta', () => {
    const l = leyendaHtml(NOMBRES, ['industria']);
    expect(l).toContain('data-testid="leyenda-entrada-industria" aria-pressed="false"');
    expect(l).toContain('data-testid="leyenda-entrada-servicios" aria-pressed="true"');
  });
});

function pagina(): { doc: Document; caja: HTMLElement; clic: (sel: string) => void } {
  document.body.innerHTML = cuerpoHtml(FILAS, {}, NOMBRES, null);
  const caja = document.getElementById('oc-grafico') as HTMLElement;
  dibujar(document as never, FILAS, NOMBRES, { addEventListener: () => undefined });
  return { doc: document, caja, clic: (sel) => (document.querySelector(sel) as HTMLElement).click() };
}
const texto = (sel: string): string[] => [...document.querySelectorAll(sel)].map((e) => e.textContent ?? '');

describe('dibujar: control de unidad y leyenda en un documento real', () => {
  it('al elegir % cambian eje, tabla y control, y al volver a miles quedan como al principio', () => {
    const { clic, caja } = pagina();
    const inicial = { eje: texto('[data-testid=eje-y-etiqueta]'), tabla: document.getElementById('oc-tabla-datos')?.innerHTML };
    clic('[data-testid=unidad-opcion-porcentaje]');
    expect(texto('[data-testid=eje-y-etiqueta]').at(-1)).toBe('100 %');
    expect(document.querySelector('[data-testid=unidad-opcion-porcentaje]')?.getAttribute('aria-checked')).toBe('true');
    expect(document.querySelector('[data-testid=unidad-opcion-miles]')?.getAttribute('aria-checked')).toBe('false');
    expect(texto('[data-testid=tabla-celda-servicios]')[0]).toMatch(/ %$/);
    clic('[data-testid=unidad-opcion-miles]');
    expect(texto('[data-testid=eje-y-etiqueta]')).toEqual(inicial.eje);
    expect(document.getElementById('oc-tabla-datos')?.innerHTML).toBe(inicial.tabla);
    expect(caja.querySelectorAll('[data-testid^=area-]')).toHaveLength(4);
  });
  it('pulsar un sector en la leyenda lo oculta y pulsarlo otra vez lo restaura', () => {
    const { clic } = pagina();
    clic('[data-testid=leyenda-entrada-industria]');
    expect(document.querySelector('[data-testid=area-industria]')).toBeNull();
    expect(document.querySelectorAll('[data-testid^=area-]')).toHaveLength(3);
    expect(document.querySelector('[data-testid=leyenda-entrada-industria]')?.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('[data-testid=leyenda-entrada-servicios]')?.getAttribute('aria-pressed')).toBe('true');
    clic('[data-testid=leyenda-entrada-industria]');
    expect(document.querySelector('[data-testid=area-industria]')).not.toBeNull();
    expect(document.querySelector('[data-testid=leyenda-entrada-industria]')?.getAttribute('aria-pressed')).toBe('true');
  });
  it('un clic en otro sitio no cambia nada', () => {
    const { clic } = pagina();
    const antes = document.getElementById('oc-grafico')?.innerHTML;
    clic('#oc-wrap');
    expect(document.getElementById('oc-grafico')?.innerHTML).toBe(antes);
  });
  it('el detalle sigue la unidad elegida', () => {
    const { clic } = pagina();
    clic('[data-testid=unidad-opcion-porcentaje]');
    document.getElementById('oc-grafico')?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 0 }));
    document.querySelector('svg')?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 100 }));
    expect(document.querySelector('[data-testid=detalle-valor-servicios]')?.textContent).toMatch(/ %$/);
  });
});

describe('pulsar y marcarControles con dobles', () => {
  it('pulsar ignora lo que no es control ni leyenda', () => {
    const estado: EstadoAreas = { unidad: 'miles', ocultos: [] };
    const t = { closest: () => null } as unknown as Elem;
    expect(pulsar({ target: t }, estado)).toBe(false);
    const u = { closest: (s: string) => (s === '[data-unidad]' ? { getAttribute: () => 'otra' } : null) } as unknown as Elem;
    expect(pulsar({ target: u }, estado)).toBe(false);
    expect(estado).toEqual({ unidad: 'miles', ocultos: [] });
  });
  it('marcarControles pone aria-pressed y aria-checked según el estado', () => {
    const puestos: Record<string, string> = {};
    const wrap = { querySelector: (s: string) => ({ setAttribute: (n: string, v: string) => (puestos[`${s}|${n}`] = v) }) } as unknown as Elem;
    marcarControles(wrap, { unidad: 'pct', ocultos: ['servicios'] });
    expect(puestos['[data-boton="servicios"]|aria-pressed']).toBe('false');
    expect(puestos['[data-boton="industria"]|aria-pressed']).toBe('true');
    expect(puestos['[data-unidad="pct"]|aria-checked']).toBe('true');
    expect(puestos['[data-unidad="miles"]|aria-checked']).toBe('false');
  });
});

describe('eje Y', () => {
  it('ticksDe y etiquetaY según la unidad', async () => {
    const { ticksDe, etiquetaY } = await import('./ocupados-view.js');
    expect(ticksDe('pct', [1])).toEqual([0, 20, 40, 60, 80, 100]);
    expect(ticksDe('miles', [5000]).at(-1)).toBe(5000);
    expect(ticksDe('miles', [0])).toHaveLength(6);
    expect(etiquetaY(40, 'pct')).toBe('40 %');
    expect(etiquetaY(5000, 'miles')).toBe('5.000');
  });
});
