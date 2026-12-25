// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { activarPuntos, dispersion, puntoMarcado, seleccionarPuntos, type CruceDatos } from './chart.js';

const DATOS: CruceDatos = {
  periodo: '2022',
  territorios: [
    { codigo: 'a', nombre: 'Andalucía', valor_a: 11000, valor_b: 20.5 },
    { codigo: 'b', nombre: 'Aragón', valor_a: 16717, valor_b: 8.1 },
    { codigo: 'c', nombre: 'Ceuta', valor_a: 13000, valor_b: 25 },
  ],
};

interface Montaje {
  caja: HTMLElement;
  grupos: Element[];
  nombre: HTMLElement;
  renta: HTMLElement;
  paro: HTMLElement;
  remarcar: () => void;
}

function montar(): Montaje {
  document.body.innerHTML = '<div id="c"></div><p id="n"></p><p id="r"></p><p id="p"></p>';
  const [caja, nombre, renta, paro] = ['c', 'n', 'r', 'p'].map((id) => document.getElementById(id) as HTMLElement) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  caja.innerHTML = dispersion(DATOS, 360);
  const remarcar = seleccionarPuntos(caja, { nombre, renta, paro });
  return { caja, grupos: Array.from(caja.querySelectorAll('[data-testid="scatter-point"]')), nombre, renta, paro, remarcar };
}

function tecla(el: Element, key: string): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  el.dispatchEvent(e);
  return e;
}

const pulsados = (m: Montaje): (string | null)[] => m.grupos.map((g) => g.getAttribute('aria-pressed'));

describe('puntoMarcado', () => {
  it('es un grupo enfocable con nombre, estado y los datos del territorio, y una zona de 24 px centrada en el punto', () => {
    const html = puntoMarcado({ codigo: 'x', nombre: 'Ceuta', valor_a: 1, valor_b: 2.5 }, { x: 10, y: 20 }, '2022');
    expect(html).toContain('<g data-testid="scatter-point" tabindex="0" role="button" aria-pressed="false" aria-label="Ceuta" data-codigo="x" data-renta="1" data-paro="2.5" data-territorio="Ceuta">');
    expect(html).toContain('<circle class="punto-zona" cx="10" cy="20" r="12" fill="transparent" clip-path="url(#scatter-clip-ceuta)">');
    expect(html).toContain('data-testid="scatter-point-ceuta" class="punto punto-disp" tabindex="-1" cx="10" cy="20" r="6"');
  });
});

describe('seleccionarPuntos', () => {
  let m: Montaje;
  beforeEach(() => {
    m = montar();
  });

  it('dibuja los puntos sin selección y con el contenedor marcado', () => {
    expect(m.grupos).toHaveLength(3);
    expect(m.caja.querySelector('[data-testid="scatter-chart"]')?.querySelectorAll('[data-testid="scatter-point"]')).toHaveLength(3);
    expect(m.nombre.textContent).toBe('');
  });

  it('un clic (ratón o toque) sobre el círculo o la zona selecciona ese territorio y no otro', () => {
    (m.grupos[1] as Element).querySelector('.punto-disp')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(pulsados(m)).toEqual(['false', 'true', 'false']);
    expect([m.nombre.textContent, m.renta.textContent, m.paro.textContent]).toEqual(['Aragón', '16\u00a0717 €', '8,1 %']);
    (m.grupos[2] as Element).querySelector('.punto-zona')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(pulsados(m)).toEqual(['false', 'false', 'true']);
    expect(m.nombre.textContent).toBe('Ceuta');
  });

  it('un clic fuera de un punto no cambia la selección', () => {
    (m.grupos[0] as Element).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    m.caja.querySelector('svg')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(pulsados(m)).toEqual(['true', 'false', 'false']);
  });

  it('un clic o una tecla desde un nodo sin closest (texto) no selecciona nada ni se bloquea', () => {
    const texto = document.createTextNode('x');
    m.caja.appendChild(texto);
    texto.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    texto.dispatchEvent(e);
    expect(pulsados(m)).toEqual(['false', 'false', 'false']);
    expect(e.defaultPrevented).toBe(false);
  });
});

describe('seleccionarPuntos con teclado', () => {
  let m: Montaje;
  beforeEach(() => {
    m = montar();
  });

  it('Enter y espacio seleccionan el punto enfocado', () => {
    expect(tecla(m.grupos[1] as Element, 'Enter').defaultPrevented).toBe(true);
    expect(pulsados(m)).toEqual(['false', 'true', 'false']);
    tecla(m.grupos[2] as Element, ' ');
    expect(pulsados(m)).toEqual(['false', 'false', 'true']);
  });

  it('otras teclas no hacen nada y no se bloquean', () => {
    expect(tecla(m.grupos[0] as Element, 'a').defaultPrevented).toBe(false);
    expect(pulsados(m)).toEqual(['false', 'false', 'false']);
    expect(tecla(m.caja, 'Enter').defaultPrevented).toBe(false);
  });

  it('las flechas pasan al punto siguiente o anterior, dando la vuelta', () => {
    (m.grupos[0] as HTMLElement).focus();
    tecla(m.grupos[0] as Element, 'ArrowRight');
    expect(document.activeElement).toBe(m.grupos[1]);
    tecla(m.grupos[1] as Element, 'ArrowDown');
    expect(document.activeElement).toBe(m.grupos[2]);
    tecla(m.grupos[2] as Element, 'ArrowRight');
    expect(document.activeElement).toBe(m.grupos[0]);
    tecla(m.grupos[0] as Element, 'ArrowLeft');
    expect(document.activeElement).toBe(m.grupos[2]);
    tecla(m.grupos[2] as Element, 'ArrowUp');
    expect(document.activeElement).toBe(m.grupos[1]);
    expect(pulsados(m)).toEqual(['false', 'false', 'false']);
  });

  it('al redibujar se vuelve a marcar el mismo territorio', () => {
    tecla(m.grupos[1] as Element, 'Enter');
    m.caja.innerHTML = dispersion(DATOS, 700);
    m.remarcar();
    expect(Array.from(m.caja.querySelectorAll('[data-testid="scatter-point"]')).map((g) => g.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
  });

  it('sin selección, redibujar deja los puntos sin marcar y los textos vacíos', () => {
    m.remarcar();
    expect(pulsados(m)).toEqual(['false', 'false', 'false']);
    expect(m.paro.textContent).toBe('');
  });
});

describe('activarPuntos con el foco en el grupo del punto', () => {
  it('muestra el territorio al enfocar el grupo', () => {
    document.body.innerHTML = '<div id="f"><div id="c"></div><div id="t" hidden></div></div>';
    const [figura, caja, tip] = ['f', 'c', 't'].map((id) => document.getElementById(id) as HTMLElement) as [HTMLElement, HTMLElement, HTMLElement];
    caja.innerHTML = dispersion(DATOS, 360);
    figura.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 200 }) as DOMRect;
    activarPuntos(document, caja, figura, tip);
    caja.querySelector('[data-testid="scatter-point"]')?.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toContain('Andalucía');
  });
});

describe('página «Relaciones»', () => {
  it('la sección «relaciones-section» contiene la dispersión, su selección y los ejes, una sola vez', async () => {
    const { RELACIONES_HTML } = await import('./relaciones-page.js');
    expect(RELACIONES_HTML.split('data-testid="relaciones-section"')).toHaveLength(2);
    const dentro = RELACIONES_HTML.slice(RELACIONES_HTML.indexOf('data-testid="relaciones-section"'), RELACIONES_HTML.indexOf('</main>'));
    for (const id of ['scatter-selected-name', 'scatter-selected-renta', 'scatter-selected-paro']) expect(dentro.split(`data-testid="${id}"`)).toHaveLength(2);
    expect(dentro).toContain('id="rel-dispersion"');
  });
});
