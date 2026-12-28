import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { fakeRes } from '../tests/fake-res.js';
import { fakeMcp } from '../tests/fake.js';
import { ccaaFixtures } from '../tests/fake-poblacion.js';
import { createPiramideTerritorios, pedidoDe, servePiramidePedido } from './piramide-route.js';
import { pirAnchos, pirElegir, pirHtml, pirInteractuar, pirPintar, type PirControl, type PirEl } from './piramide-view.js';
import type { Piramide } from './piramide.js';

const datos: Piramide = {
  territorio: 'España',
  unidad: 'personas',
  fuente: 'INE',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios: [2002, 2024],
  grupos: [
    { grupo: '20-24', hombres: [1, 2], mujeres: [3, 4] },
    { grupo: '25-29', hombres: [5, 6], mujeres: [7, 8] },
  ],
};

function montar(): { doc: Document; win: JSDOM['window']; fila: (g: string) => Element; detalle: Element } {
  const dom = new JSDOM(`<body>${pirHtml(datos, [])}</body>`);
  const doc = dom.window.document;
  pirInteractuar(doc.querySelector('.pir') as unknown as PirEl);
  return { doc, win: dom.window, fila: (g) => doc.querySelector(`[data-testid="piramide-grupo-${g}"]`) as Element, detalle: doc.querySelector('[data-testid="piramide-detalle"]') as Element };
}
const resaltadas = (doc: Document): string[] => Array.from(doc.querySelectorAll('[data-highlighted="true"]'), (e) => String(e.getAttribute('data-grupo')));

describe('pirámide: detalle y foco', () => {
  it('el detalle nombra el año en barras y el año en contorno', () => {
    const { win, fila, detalle } = montar();
    fila('20-24').dispatchEvent(new win.Event('pointerover', { bubbles: true }));
    const textos = Array.from(detalle.querySelectorAll('[data-testid="piramide-valor"]'), (e) => String(e.textContent));
    expect(textos).toEqual(['Hombres 2024: 2 personas', 'Mujeres 2024: 4 personas', 'Hombres 2002: 1 personas', 'Mujeres 2002: 3 personas']);
  });
  it('el foco que pasa a otro grupo de la pirámide no borra el resalte', () => {
    const { doc, win, fila } = montar();
    fila('20-24').dispatchEvent(new win.Event('pointerover', { bubbles: true }));
    fila('20-24').dispatchEvent(new win.FocusEvent('focusout', { bubbles: true, relatedTarget: fila('25-29') }));
    expect(resaltadas(doc)).toEqual(['20-24']);
  });
  it('una tecla que no es una flecha no se intercepta', () => {
    const { win, fila } = montar();
    const e = new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    fila('20-24').dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });
});

describe('pirámide: pintar y elegir', () => {
  it('pintar fuerza el cálculo de estilos con las barras aún en los anchos anteriores', () => {
    const dom = new JSDOM('<body><div id="z"><span class="pir-barra" style="width:10%"></span></div></body>');
    const zona = dom.window.document.getElementById('z') as unknown as PirEl;
    const vistos: string[][] = [];
    Object.defineProperty(zona, 'offsetWidth', { get: () => (vistos.push(pirAnchos(zona)), 0) });
    pirPintar(zona, '<span class="pir-barra" style="width:50%"></span>');
    expect(vistos).toEqual([['10%']]);
    expect(pirAnchos(zona)).toEqual(['50%']);
  });
  it('cada elección cuenta como una petición nueva', async () => {
    const dom = new JSDOM(`<body>${pirHtml(datos, [])}</body>`);
    const bloque = dom.window.document.querySelector('[data-testid="piramide-bloque"]') as unknown as PirEl;
    const ctl: PirControl = { bloque, piezas: { estilo: '', url: 'data/piramide/espana.json', territorios: [] }, load: () => Promise.resolve({ datos, estado: null }), n: 0 };
    await pirElegir(ctl);
    expect(ctl.n).toBe(1);
    await pirElegir(ctl);
    expect(ctl.n).toBe(2);
  });
});

describe('pirámide: caché de un territorio sin años', () => {
  it('la consulta sin años tiene su propia clave, distinta de la de unos años', async () => {
    const fake = fakeMcp(ccaaFixtures);
    const t = createPiramideTerritorios();
    for (const ruta of ['/data/piramide/galicia.json', '/data/piramide/galicia.json?anio1=2010&anio2=2020']) {
      const pedido = pedidoDe(ruta);
      if (pedido === undefined) throw new Error('sin pedido');
      await servePiramidePedido({ url: 'u', fetcher: fake.fetcher }, t, pedido, fakeRes().res, 1000);
    }
    expect([...t.caches.keys()]).toEqual(['galicia|undefined', 'galicia|2010-2020']);
  });
});
