import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { PIRAMIDE_INTERACT_STYLE, PIRAMIDE_SCRIPT } from './piramide-page.js';
import {
  pirActivar,
  pirApuntar,
  pirColocar,
  pirFoco,
  pirFuera,
  pirIndice,
  pirInteractuar,
  pirItems,
  pirLimpiar,
  pirSeleccionar,
  pirTecla,
  pirValor,
  pirValoresHtml,
  type PirCtx,
  type PirDocI,
  type PirEl,
  type PirEvento,
  type PirObsI,
  type PirWinI,
} from './piramide-interact.js';
import { montarPiramide, pirHtml, type PirDoc, type PirObservador } from './piramide-view.js';
import type { Piramide } from './piramide.js';

const datos: Piramide = {
  territorio: 'España',
  unidad: 'personas',
  fuente: 'INE',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios: [2002, 2024],
  grupos: [
    { grupo: '0-4', hombres: [1234567, 2345678], mujeres: [3456789, 4567890] },
    { grupo: '5-9', hombres: [10, 20], mujeres: [30, 40] },
    { grupo: '10-14', hombres: [1000, 2000], mujeres: [3000, 4000] },
  ],
};

const ESTILO = '<style>.x{}</style>';

function montar(): { dom: JSDOM; doc: PirDocI; raiz: PirEl; ctx: PirCtx } {
  const dom = new JSDOM(`<head></head><body><p id="fuera">fuera</p><div id="c">${pirHtml(datos, [])}</div></body>`);
  const doc = dom.window.document as unknown as PirDocI;
  const raiz = doc.querySelector('[data-testid="piramide"]') as PirEl;
  doc.pirDatos = datos;
  pirActivar(doc, raiz, datos, ESTILO);
  const panel = doc.createElement('div');
  const ctx: PirCtx = { raiz, panel, items: pirItems(datos, raiz.querySelectorAll('.pir-fila')), anios: datos.anios, actual: -1 };
  return { dom, doc, raiz, ctx };
}

const ev = (target: PirEl | null, key?: string): PirEvento & { evitado: boolean } => {
  const e = { target, key, evitado: false, preventDefault: () => { e.evitado = true; } };
  return e;
};

const textos = (doc: PirDocI, id: string): string[] => Array.from((doc.querySelector('[data-testid="piramide"]') as PirEl).querySelectorAll(`[data-testid="${id}"]`)).map((n) => n.textContent ?? '');
const fila = (raiz: PirEl, grupo: string): PirEl => Array.from(raiz.querySelectorAll('.pir-fila')).find((f) => f.querySelector('.pir-edad')?.textContent === grupo) as PirEl;
const lanzar = (dom: JSDOM, el: PirEl, tipo: string, init: Record<string, unknown> = {}): void => {
  const E = tipo === 'keydown' ? dom.window.KeyboardEvent : dom.window.MouseEvent;
  (el as unknown as Element).dispatchEvent(new E(tipo, { bubbles: true, cancelable: true, ...init }));
};
const valoresVisibles = (doc: PirDocI): string[] => textos(doc, 'piramide-valor');

describe('contenido del recuadro', () => {
  it('un valor lleva sexo, año y cifra con punto de miles', () => {
    expect(pirValor('Hombres', 2002, 1234567)).toBe(
      '<li class="pir-valor" data-testid="piramide-valor">Hombres 2002: <span class="pir-cifra" data-testid="piramide-valor-cifra">1.234.567</span></li>',
    );
  });
  it('cuatro valores: hombres y mujeres del primer año y del último, con el nombre del grupo sin marcado', () => {
    const g: Piramide['grupos'][number] = { grupo: '<5>', hombres: [1, 2], mujeres: [3, 4] };
    expect(pirValoresHtml(g, [2002, 2024])).toBe(
      '<strong class="pir-valores-grupo" data-testid="piramide-valores-grupo">5</strong><ul class="pir-valores-lista">' +
        pirValor('Hombres', 2002, 1) + pirValor('Mujeres', 2002, 3) + pirValor('Hombres', 2024, 2) + pirValor('Mujeres', 2024, 4) + '</ul>',
    );
  });
});

describe('pirItems', () => {
  it('une cada grupo con su fila y se salta los que no tienen', () => {
    const { raiz } = montar();
    const extra: Piramide['grupos'][number] = { grupo: '99', hombres: [1, 1], mujeres: [1, 1] };
    const sin = { ...datos, grupos: [...datos.grupos, extra] };
    const items = pirItems(sin, raiz.querySelectorAll('.pir-fila'));
    expect(items.map((i) => i.g.grupo)).toEqual(['0-4', '5-9', '10-14']);
    expect(items[0]?.fila).toBe(fila(raiz, '0-4'));
  });
  it('ignora filas sin etiqueta de edad o con etiqueta sin texto', () => {
    const { raiz } = montar();
    const sinEdad = { querySelector: () => null } as unknown as PirEl;
    const edadNula = { querySelector: () => ({ textContent: null }) } as unknown as PirEl;
    const real = fila(raiz, '5-9');
    const items = pirItems(datos, [sinEdad, edadNula, real]);
    expect(items).toHaveLength(1);
    expect(items[0]?.g.grupo).toBe('5-9');
    expect(items[0]?.fila).toBe(real);
  });
});

describe('activación: tabulación', () => {
  it('un único punto de tabulación, marcas por grupo y hoja añadida', () => {
    const { doc, raiz } = montar();
    expect((raiz as unknown as Element).getAttribute('tabindex')).toBe('0');
    expect((raiz as unknown as Element).getAttribute('role')).toBe('group');
    expect((raiz as unknown as Element).getAttribute('aria-label')).toContain('flechas');
    expect(Array.from(raiz.querySelectorAll('[data-testid="piramide-grupo"]'))).toHaveLength(3);
    expect((doc as unknown as Document).head.innerHTML).toBe(ESTILO);
  });
});

describe('activación: ratón y toque', () => {
  it('el ratón sobre un grupo enseña sus 4 valores exactos y resalta solo su fila', () => {
    const { dom, doc, raiz } = montar();
    lanzar(dom, fila(raiz, '5-9').querySelector('.pir-edad') as PirEl, 'mouseover');
    expect(textos(doc, 'piramide-valores-grupo')).toEqual(['5-9']);
    expect(valoresVisibles(doc)).toEqual(['Hombres 2002: 10', 'Mujeres 2002: 30', 'Hombres 2024: 20', 'Mujeres 2024: 40']);
    expect(textos(doc, 'piramide-valor-cifra')).toEqual(['10', '30', '20', '40']);
    expect(raiz.querySelectorAll('.pir-activo')).toHaveLength(1);
    expect(fila(raiz, '5-9').className).toContain('pir-activo');
    lanzar(dom, fila(raiz, '10-14'), 'mouseover');
    expect(textos(doc, 'piramide-valores-grupo')).toEqual(['10-14']);
    expect(valoresVisibles(doc)).toHaveLength(4);
    expect(fila(raiz, '5-9').className).not.toContain('pir-activo');
  });
  it('sacar el ratón limpia el resalte y los valores', () => {
    const { dom, doc, raiz } = montar();
    lanzar(dom, fila(raiz, '5-9'), 'mouseover');
    lanzar(dom, raiz, 'mouseleave');
    expect(valoresVisibles(doc)).toEqual([]);
    expect(raiz.querySelectorAll('.pir-activo')).toHaveLength(0);
  });
  it('un toque selecciona y un toque fuera limpia; uno dentro no', () => {
    const { dom, doc, raiz } = montar();
    lanzar(dom, fila(raiz, '0-4'), 'click');
    expect(textos(doc, 'piramide-valores-grupo')).toEqual(['0-4']);
    expect(textos(doc, 'piramide-valor-cifra')).toEqual(['1.234.567', '3.456.789', '2.345.678', '4.567.890']);
    lanzar(dom, raiz, 'click');
    expect(valoresVisibles(doc)).toHaveLength(4);
    lanzar(dom, (doc as unknown as Document).querySelector('#fuera') as unknown as PirEl, 'click');
    expect(valoresVisibles(doc)).toEqual([]);
    expect(raiz.querySelectorAll('.pir-activo')).toHaveLength(0);
  });
});

describe('activación: teclado', () => {
  it('el teclado: el foco señala el primero, las flechas se mueven y no dan la vuelta', () => {
    const { dom, doc, raiz } = montar();
    lanzar(dom, raiz, 'focus');
    expect(textos(doc, 'piramide-valores-grupo')).toEqual(['0-4']);
    lanzar(dom, raiz, 'keydown', { key: 'ArrowLeft' });
    expect(textos(doc, 'piramide-valores-grupo')).toEqual(['0-4']);
    lanzar(dom, raiz, 'keydown', { key: 'ArrowRight' });
    expect(textos(doc, 'piramide-valores-grupo')).toEqual(['5-9']);
    lanzar(dom, raiz, 'keydown', { key: 'ArrowRight' });
    lanzar(dom, raiz, 'keydown', { key: 'ArrowRight' });
    expect(textos(doc, 'piramide-valores-grupo')).toEqual(['10-14']);
    lanzar(dom, raiz, 'keydown', { key: 'ArrowLeft' });
    expect(textos(doc, 'piramide-valores-grupo')).toEqual(['5-9']);
    lanzar(dom, raiz, 'blur');
    expect(valoresVisibles(doc)).toEqual([]);
  });
});

describe('manejadores: índice, apuntar y seleccionar', () => {
  it('pirIndice: -1 sin destino o fuera de las filas', () => {
    const { ctx, raiz } = montar();
    expect(pirIndice(ctx, ev(null))).toBe(-1);
    expect(pirIndice(ctx, ev(raiz))).toBe(-1);
    expect(pirIndice(ctx, ev(fila(raiz, '10-14')))).toBe(2);
  });
  it('pirApuntar fuera de las filas no cambia nada', () => {
    const { ctx, raiz } = montar();
    pirApuntar(ctx, ev(raiz));
    expect(ctx.actual).toBe(-1);
    expect(ctx.panel.isConnected).toBe(false);
  });
  it('pirSeleccionar ignora índices que no existen y el mismo grupo', () => {
    const { ctx } = montar();
    pirSeleccionar(ctx, 7);
    pirSeleccionar(ctx, -1);
    expect(ctx.actual).toBe(-1);
    pirSeleccionar(ctx, 1);
    ctx.panel.innerHTML = 'x';
    pirSeleccionar(ctx, 1);
    expect(ctx.panel.innerHTML).toBe('x');
  });
});

describe('manejadores: tecla, foco, fuera y limpiar', () => {
  it('pirTecla: otras teclas se ignoran; las flechas evitan el desplazamiento; sin grupo, la flecha elige el primero', () => {
    const { ctx } = montar();
    const otra = ev(null, 'a');
    pirTecla(ctx, otra);
    expect(otra.evitado).toBe(false);
    expect(ctx.actual).toBe(-1);
    const izq = ev(null, 'ArrowLeft');
    pirTecla(ctx, izq);
    expect(izq.evitado).toBe(true);
    expect(ctx.actual).toBe(0);
    pirTecla(ctx, ev(null, 'ArrowRight'));
    pirTecla(ctx, ev(null, 'ArrowRight'));
    pirTecla(ctx, ev(null, 'ArrowRight'));
    expect(ctx.actual).toBe(2);
    pirTecla(ctx, ev(null, 'ArrowLeft'));
    expect(ctx.actual).toBe(1);
  });
  it('pirFoco no cambia un grupo ya señalado', () => {
    const { ctx } = montar();
    pirSeleccionar(ctx, 2);
    pirFoco(ctx);
    expect(ctx.actual).toBe(2);
  });
  it('pirFuera solo limpia con un destino de fuera', () => {
    const { ctx, raiz } = montar();
    pirSeleccionar(ctx, 0);
    pirFuera(ctx, ev(fila(raiz, '0-4')));
    expect(ctx.actual).toBe(0);
    pirFuera(ctx, ev(null));
    expect(ctx.actual).toBe(-1);
  });
  it('pirLimpiar sin grupo no falla', () => {
    const { ctx } = montar();
    pirLimpiar(ctx);
    expect(ctx.actual).toBe(-1);
  });
});

describe('posición del recuadro', () => {
  const caja = (top: number, alto: number, altoRaiz: number, altoPanel: number): { top: string } => {
    const { ctx } = montar();
    const f = { offsetTop: top, offsetHeight: alto } as PirEl;
    Object.defineProperty(ctx.raiz, 'offsetHeight', { value: altoRaiz });
    Object.defineProperty(ctx.panel, 'offsetHeight', { value: altoPanel });
    pirColocar(ctx, f);
    return ctx.panel.style;
  };
  it('debajo de la fila si cabe (justo en el borde también)', () => {
    expect(caja(10, 20, 100, 66).top).toBe('34px');
    expect(caja(10, 20, 100, 66).top).toBe('34px');
    expect(caja(10, 20, 99, 66).top).toBe('0px');
  });
  it('encima si abajo no cabe, y nunca por encima de 0', () => {
    expect(caja(100, 20, 130, 50).top).toBe('46px');
    expect(caja(10, 20, 40, 50).top).toBe('0px');
  });
});

describe('espera al montaje', () => {
  class Obs implements PirObsI {
    static readonly vivo: Obs[] = [];
    desconectado = false;
    constructor(public cb: () => void) { Obs.vivo.push(this); }
    observe(): void {}
    disconnect(): void { this.desconectado = true; }
  }
  it('si no está montada espera a los cambios y se desconecta al activarla', () => {
    const dom = new JSDOM('<head></head><body><div id="c"></div></body>');
    const doc = dom.window.document as unknown as PirDocI;
    const win: PirWinI = { MutationObserver: Obs };
    pirInteractuar(doc, win, ESTILO);
    const o = Obs.vivo[Obs.vivo.length - 1] as Obs;
    o.cb();
    expect(o.desconectado).toBe(false);
    (dom.window.document.querySelector('#c') as Element).innerHTML = pirHtml(datos, []);
    o.cb();
    expect(o.desconectado).toBe(false);
    doc.pirDatos = datos;
    o.cb();
    expect(o.desconectado).toBe(true);
    expect(dom.window.document.head.innerHTML).toBe(ESTILO);
  });
  it('si ya está montada no observa', () => {
    const dom = new JSDOM(`<head></head><body>${pirHtml(datos, [])}</body>`);
    const doc = dom.window.document as unknown as PirDocI;
    doc.pirDatos = datos;
    const antes = Obs.vivo.length;
    pirInteractuar(doc, { MutationObserver: Obs }, ESTILO);
    expect(Obs.vivo).toHaveLength(antes);
    expect(dom.window.document.querySelector('[tabindex="0"]')).not.toBeNull();
  });
});

describe('montaje + interacción de punta a punta y script', () => {
  it('montarPiramide deja los datos y la interacción se activa sola', async () => {
    const dom = new JSDOM('<head></head><body><div id="relaciones-piramide"></div></body>');
    const doc = dom.window.document;
    class W { constructor(public cb: () => void) {} observe(): void {} disconnect(): void {} }
    const win = { MutationObserver: W as unknown as new (cb: () => void) => PirObservador };
    await montarPiramide(doc, { estilo: '', url: '/d' }, () => Promise.resolve({ datos, estado: null }), win);
    expect((doc as unknown as PirDoc).pirDatos).toBe(datos);
    pirInteractuar(doc, win, ESTILO);
    expect(doc.querySelector('[data-testid="piramide"]')?.getAttribute('tabindex')).toBe('0');
  });
  it('el script publica las funciones y arranca la interacción con su hoja', () => {
    expect(PIRAMIDE_SCRIPT).toContain('function pirInteractuar');
    expect(PIRAMIDE_SCRIPT).toContain(`pirInteractuar(document,window,${JSON.stringify(PIRAMIDE_INTERACT_STYLE)});`);
    expect(PIRAMIDE_SCRIPT).not.toContain('__vite_ssr');
  });
  it('la hoja da foco visible, resalte y recuadro sin eventos de puntero', () => {
    expect(PIRAMIDE_INTERACT_STYLE).toContain('.pir:focus-visible{outline:3px solid var(--color-accent)');
    expect(PIRAMIDE_INTERACT_STYLE).toContain('.pir-fila.pir-activo{');
    expect(PIRAMIDE_INTERACT_STYLE).toContain('pointer-events:none');
    expect(PIRAMIDE_INTERACT_STYLE).toContain('width:min(20rem,100%)');
  });
});
