import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { pirDetalle, pirFilaDe, pirHtml, pirInteractuar, pirMarcar, pirPaso, pirValor, type PirEl } from './piramide-view.js';
import type { Piramide } from './piramide.js';

const datos: Piramide = {
  territorio: 'España',
  unidad: 'personas',
  fuente: 'INE',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios: [2002, 2024],
  grupos: [
    { grupo: '20-24', hombres: [1234567, 2345678], mujeres: [3456789, 4567890] },
    { grupo: '25-29', hombres: [11, 22], mujeres: [33, 44] },
    { grupo: '30-34', hombres: [55, 66], mujeres: [77, 88] },
  ],
};

function montar(): { doc: Document; raiz: PirEl; fila: (g: string) => Element; detalle: Element } {
  const dom = new JSDOM(`<body>${pirHtml(datos, [])}<button id="fuera">x</button></body>`);
  const doc = dom.window.document;
  const raiz = doc.querySelector('.pir') as unknown as PirEl;
  pirInteractuar(raiz);
  return { doc, raiz, fila: (g) => doc.querySelector(`[data-testid="piramide-grupo-${g}"]`) as Element, detalle: doc.querySelector('[data-testid="piramide-detalle"]') as Element };
}
const resaltadas = (doc: Document): string[] => Array.from(doc.querySelectorAll('[data-highlighted="true"]')).map((e) => e.getAttribute('data-grupo') ?? '');
const ev = (doc: Document, el: Element, tipo: string, init: Record<string, unknown> = {}): void => {
  const E = (doc.defaultView as unknown as { Event: typeof Event }).Event;
  const e = Object.assign(new E(tipo, { bubbles: true, cancelable: true }), init);
  el.dispatchEvent(e);
};

describe('pirámide: valores y ratón/dedo', () => {
  it('pirValor y pirPaso', () => {
    expect(pirValor('Hombres', '2024', '1234567')).toBe('<li class="pir-valor" data-testid="piramide-valor">Hombres 2024: <strong class="pir-cifra" data-testid="piramide-cifra">1.234.567</strong> personas</li>');
    expect(pirPaso('ArrowUp')).toBe(-1);
    expect(pirPaso('ArrowRight')).toBe(-1);
    expect(pirPaso('ArrowDown')).toBe(1);
    expect(pirPaso('ArrowLeft')).toBe(1);
    expect(pirPaso('Tab')).toBe(0);
    expect(pirPaso(undefined)).toBe(0);
  });
  it('el detalle trae cuatro valores: año en barras primero y año en contorno después', () => {
    const { fila } = montar();
    expect(pirDetalle(fila('20-24') as unknown as PirEl, ['2002', '2024'])).toBe(
      '<p class="pir-detalle-grupo">Grupo 20-24</p><ul class="pir-valores">' +
        pirValor('Hombres', '2024', '2345678') + pirValor('Mujeres', '2024', '4567890') + pirValor('Hombres', '2002', '1234567') + pirValor('Mujeres', '2002', '3456789') + '</ul>',
    );
  });
  it('el ratón resalta un solo grupo, cambia de grupo y deja de resaltar al salir', () => {
    const { doc, fila, detalle } = montar();
    expect(resaltadas(doc)).toEqual([]);
    ev(doc, fila('20-24'), 'pointerover');
    expect(resaltadas(doc)).toEqual(['20-24']);
    expect(Array.from(detalle.querySelectorAll('[data-testid="piramide-cifra"]')).map((e) => e.textContent)).toEqual(['2.345.678', '4.567.890', '1.234.567', '3.456.789']);
    ev(doc, fila('25-29'), 'pointerover');
    expect(resaltadas(doc)).toEqual(['25-29']);
    ev(doc, fila('25-29'), 'pointerleave', { pointerType: 'mouse' });
    expect(resaltadas(doc)).toEqual([]);
    expect(detalle.innerHTML).toBe('');
  });
  it('el dedo resalta y no se pierde al levantarlo', () => {
    const { doc, raiz, fila, detalle } = montar();
    ev(doc, fila('25-29'), 'pointerdown', { pointerType: 'touch' });
    (raiz as unknown as Element).dispatchEvent(Object.assign(new (doc.defaultView as unknown as { Event: typeof Event }).Event('pointerleave'), { pointerType: 'touch' }));
    expect(resaltadas(doc)).toEqual(['25-29']);
    ev(doc, fila('30-34'), 'click');
    expect(resaltadas(doc)).toEqual(['30-34']);
    expect(detalle.querySelectorAll('[data-testid="piramide-valor"]')).toHaveLength(4);
  });
  it('fuera de las filas el resaltado se quita', () => {
    const { doc, detalle } = montar();
    ev(doc, doc.querySelector('.pir-fila') as Element, 'pointerover');
    ev(doc, doc.querySelector('.pir-leyenda') as Element, 'pointerover');
    expect(resaltadas(doc)).toEqual([]);
    expect(detalle.innerHTML).toBe('');
  });
});

describe('pirámide: teclado', () => {
  it('con teclado: Tab llega a una fila, las flechas mueven el foco y salir quita el resaltado', () => {
    const { doc, fila } = montar();
    const filas = Array.from(doc.querySelectorAll('.pir-fila'));
    expect(filas.map((f) => f.getAttribute('data-grupo'))).toEqual(['30-34', '25-29', '20-24']);
    expect(filas.map((f) => f.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    (filas[2] as HTMLElement).focus();
    expect(resaltadas(doc)).toEqual(['20-24']);
    ev(doc, fila('20-24'), 'keydown', { key: 'ArrowUp' });
    expect(doc.activeElement).toBe(filas[1]);
    expect(resaltadas(doc)).toEqual(['25-29']);
    expect(filas.map((f) => f.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    ev(doc, fila('25-29'), 'keydown', { key: 'ArrowDown' });
    expect(doc.activeElement).toBe(filas[2]);
    expect(resaltadas(doc)).toEqual(['20-24']);
    ev(doc, fila('20-24'), 'keydown', { key: 'ArrowDown' });
    expect(doc.activeElement).toBe(filas[2]);
    ev(doc, fila('20-24'), 'keydown', { key: 'ArrowRight' });
    ev(doc, fila('25-29'), 'keydown', { key: 'ArrowRight' });
    expect(doc.activeElement).toBe(filas[0]);
    ev(doc, fila('30-34'), 'keydown', { key: 'ArrowUp' });
    expect(doc.activeElement).toBe(filas[0]);
    ev(doc, fila('30-34'), 'keydown', { key: 'a' });
    expect(doc.activeElement).toBe(filas[0]);
    (doc.getElementById('fuera') as HTMLElement).focus();
    expect(resaltadas(doc)).toEqual([]);
  });
  it('una tecla sin fila de origen no hace nada', () => {
    const { doc, raiz } = montar();
    const E = (doc.defaultView as unknown as { Event: typeof Event }).Event;
    const e = Object.assign(new E('keydown', { bubbles: true, cancelable: true }), { key: 'ArrowUp' });
    (raiz as unknown as Element).dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });
  it('mover el foco entre filas no deja el resaltado vacío y flecha previene el desplazamiento', () => {
    const { doc, fila } = montar();
    (fila('30-34') as HTMLElement).focus();
    const E = (doc.defaultView as unknown as { Event: typeof Event }).Event;
    const e = Object.assign(new E('keydown', { bubbles: true, cancelable: true }), { key: 'ArrowDown' });
    fila('30-34').dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(resaltadas(doc)).toEqual(['25-29']);
  });
});

describe('pirámide: casos límite de marcado', () => {
  it('pirMarcar sin recuadro o sin figura no falla; pirFilaDe devuelve null fuera de filas', () => {
    const dom = new JSDOM('<div id="a"><div class="pir"><div class="pir-fila" data-grupo="x"></div></div></div>');
    const raiz = dom.window.document.querySelector('.pir') as unknown as PirEl;
    expect(() => pirMarcar(raiz, null)).not.toThrow();
    const fila = dom.window.document.querySelector('.pir-fila') as unknown as PirEl;
    pirMarcar(raiz, fila);
    expect(fila.getAttribute('data-highlighted')).toBe('true');
    expect(pirFilaDe({ target: raiz, preventDefault: () => undefined })).toBeNull();
  });
  it('sin recuadro con figura no falla', () => {
    const dom = new JSDOM('<div data-anio1="1" data-anio2="2"><div class="pir"><div class="pir-fila" data-grupo="x"></div></div></div>');
    const raiz = dom.window.document.querySelector('.pir') as unknown as PirEl;
    expect(() => pirMarcar(raiz, raiz.querySelector('.pir-fila'))).not.toThrow();
  });
  it('sin figura el recuadro queda vacío', () => {
    const dom = new JSDOM('<div class="pir-detalle">viejo</div><div class="pir"><div class="pir-fila" data-grupo="x"></div></div>');
    const raiz = dom.window.document.querySelector('.pir') as unknown as PirEl;
    expect(() => pirMarcar(raiz, raiz.querySelector('.pir-fila'))).not.toThrow();
  });
  it('sin filas no falla', () => {
    const dom = new JSDOM('<div class="pir"></div>');
    expect(() => pirInteractuar(dom.window.document.querySelector('.pir') as unknown as PirEl)).not.toThrow();
  });
});
