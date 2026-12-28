import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { conAyudantesDeMutacion } from '../tests/stryker-jsdom.js';
import { EXPLORADOR_HTML, EXPLORADOR_SCRIPT } from './explorador-page.js';
import { abrirLista, aperturaLista, cerrarLista, clicLista, elegirLista, LISTA_FUNCTIONS, montarLista, moverLista, opcionLista, pulsarLista, teclaAbierta, teclaLista } from './explorador-lista.js';

const MARCADO = '<div id="p"><select id="s"><option>Uno</option><option selected>Dos & tres</option><option>Cuatro</option></select><ul id="s-lista" hidden></ul></div><button id="otro">x</button>';

interface Montado {
  w: JSDOM['window'];
  sel: HTMLSelectElement;
  lista: HTMLElement;
  cambios: string[];
}

function montar(conectar = true): Montado {
  const d = new JSDOM(MARCADO);
  const w = d.window;
  const doc = w.document;
  const sel = doc.getElementById('s') as HTMLSelectElement;
  const lista = doc.getElementById('s-lista') as HTMLElement;
  const cambios: string[] = [];
  doc.getElementById('p')?.addEventListener('change', (e) => cambios.push(`${(e.target as HTMLSelectElement).value}:${String(e.bubbles)}`));
  if (conectar) montarLista(doc, 's');
  return { w, sel, lista, cambios };
}

const tecla = (m: Montado, key: string, altKey = false): boolean => {
  const ev = new m.w.KeyboardEvent('keydown', { key, altKey, cancelable: true, bubbles: true });
  m.sel.dispatchEvent(ev);
  return ev.defaultPrevented;
};

const OPS_DOS =
  '<li role="option" id="s-op-0" class="exp-op" data-indice="0" aria-selected="false">Uno</li>' +
  '<li role="option" id="s-op-1" class="exp-op" data-indice="1" aria-selected="true">Dos &amp; tres</li>' +
  '<li role="option" id="s-op-2" class="exp-op exp-op-activa" data-indice="2" aria-selected="false">Cuatro</li>';

describe('listado del selector: piezas puras', () => {
  it('una opción, con y sin elegir y con y sin resaltar', () => {
    expect(opcionLista('a', 3, 'x<y', true, true)).toBe('<li role="option" id="a-op-3" class="exp-op exp-op-activa" data-indice="3" aria-selected="true">x&lt;y</li>');
    expect(opcionLista('b', 0, 'z', false, false)).toBe('<li role="option" id="b-op-0" class="exp-op" data-indice="0" aria-selected="false">z</li>');
  });
  it('mover con el listado abierto, sin salirse', () => {
    expect(moverLista('ArrowDown', 1, 3)).toBe(2);
    expect(moverLista('ArrowDown', 2, 3)).toBe(2);
    expect(moverLista('ArrowUp', 1, 3)).toBe(0);
    expect(moverLista('ArrowUp', 0, 3)).toBe(0);
    expect(moverLista('Home', 2, 3)).toBe(0);
    expect(moverLista('End', 0, 3)).toBe(2);
    expect(moverLista('Enter', 1, 3)).toBeUndefined();
  });
  it('abrir el listado cerrado: la flecha avanza una; Enter, espacio y Alt+flecha abren en la actual', () => {
    expect(aperturaLista('ArrowDown', false, 1, 5)).toBe(2);
    expect(aperturaLista('ArrowUp', false, 1, 5)).toBe(0);
    expect(aperturaLista('Home', false, 3, 5)).toBe(0);
    expect(aperturaLista('End', false, 1, 5)).toBe(4);
    expect(aperturaLista('Enter', false, 1, 5)).toBe(1);
    expect(aperturaLista(' ', false, 1, 5)).toBe(1);
    expect(aperturaLista('ArrowDown', true, 1, 5)).toBe(1);
    expect(aperturaLista('ArrowUp', true, 1, 5)).toBe(1);
    expect(aperturaLista('Enter', true, 1, 5)).toBe(1);
    expect(aperturaLista(' ', true, 1, 5)).toBe(1);
    expect(aperturaLista('Home', true, 3, 5)).toBeUndefined();
    expect(aperturaLista('a', false, 1, 5)).toBeUndefined();
    expect(aperturaLista('Escape', false, 1, 5)).toBeUndefined();
  });
  it('publica sus funciones en orden', () => {
    expect(LISTA_FUNCTIONS).toEqual([opcionLista, abrirLista, cerrarLista, elegirLista, moverLista, aperturaLista, teclaAbierta, teclaLista, pulsarLista, clicLista, montarLista]);
  });
});

describe('listado del selector: abrir, cerrar y elegir', () => {
  it('abrir pinta las opciones, lo enseña y marca el selector', () => {
    const m = montar(false);
    abrirLista(m.sel, m.lista, 2);
    expect(m.lista.innerHTML).toBe(OPS_DOS);
    expect(m.lista.hidden).toBe(false);
    expect(m.sel.getAttribute('aria-expanded')).toBe('true');
    expect(m.sel.getAttribute('aria-activedescendant')).toBe('s-op-2');
    expect(m.sel.dataset.activa).toBe('2');
  });
  it('cerrar lo oculta, lo vacía y desmarca el selector', () => {
    const m = montar(false);
    abrirLista(m.sel, m.lista, 0);
    cerrarLista(m.sel, m.lista);
    expect(m.lista.innerHTML).toBe('');
    expect(m.lista.hidden).toBe(true);
    expect(m.sel.getAttribute('aria-expanded')).toBe('false');
    expect(m.sel.hasAttribute('aria-activedescendant')).toBe(false);
    expect(m.sel.dataset.activa).toBeUndefined();
  });
  it('elegir otra opción la deja puesta y avisa con un change que sube', () => {
    const m = montar(false);
    abrirLista(m.sel, m.lista, 0);
    elegirLista(m.sel, m.lista, 0);
    expect(m.sel.selectedIndex).toBe(0);
    expect(m.cambios).toEqual(['Uno:true']);
    expect(m.lista.hidden).toBe(true);
  });
  it('elegir la misma opción cierra sin avisar', () => {
    const m = montar(false);
    abrirLista(m.sel, m.lista, 1);
    elegirLista(m.sel, m.lista, 1);
    expect(m.cambios).toEqual([]);
    expect(m.lista.hidden).toBe(true);
    expect(m.sel.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('listado del selector: teclado', () => {
  it('flecha abajo abre en la siguiente, otra flecha avanza y Enter elige y cierra', () => {
    const m = montar();
    expect(tecla(m, 'ArrowDown')).toBe(true);
    expect(m.lista.hidden).toBe(false);
    expect(m.sel.dataset.activa).toBe('2');
    expect(m.cambios).toEqual([]);
    expect(tecla(m, 'ArrowUp')).toBe(true);
    expect(m.sel.dataset.activa).toBe('1');
    expect(tecla(m, 'ArrowUp')).toBe(true);
    expect(m.sel.getAttribute('aria-activedescendant')).toBe('s-op-0');
    expect(tecla(m, 'Enter')).toBe(true);
    expect(m.cambios).toEqual(['Uno:true']);
    expect(m.lista.hidden).toBe(true);
  });
  it('Enter abre en la actual, Fin e Inicio saltan y espacio elige', () => {
    const m = montar();
    expect(tecla(m, 'Enter')).toBe(true);
    expect(m.sel.dataset.activa).toBe('1');
    expect(tecla(m, 'End')).toBe(true);
    expect(m.sel.dataset.activa).toBe('2');
    expect(tecla(m, 'Home')).toBe(true);
    expect(m.sel.dataset.activa).toBe('0');
    expect(tecla(m, 'ArrowDown')).toBe(true);
    expect(tecla(m, 'ArrowDown')).toBe(true);
    expect(tecla(m, ' ')).toBe(true);
    expect(m.cambios).toEqual(['Cuatro:true']);
    expect(m.sel.value).toBe('Cuatro');
  });
});

describe('listado del selector: teclas que cierran o no hacen nada', () => {
  it('Escape cierra sin cambiar; Tab cierra sin impedir salir; otra tecla no hace nada', () => {
    const m = montar();
    tecla(m, 'ArrowDown', true);
    expect(m.sel.dataset.activa).toBe('1');
    expect(tecla(m, 'a')).toBe(false);
    expect(m.lista.hidden).toBe(false);
    expect(tecla(m, 'Escape')).toBe(true);
    expect(m.lista.hidden).toBe(true);
    tecla(m, ' ');
    expect(tecla(m, 'Tab')).toBe(false);
    expect(m.lista.hidden).toBe(true);
    expect(m.cambios).toEqual([]);
    expect(m.sel.selectedIndex).toBe(1);
  });
  it('con el listado cerrado, una tecla que no abre lo deja como está', () => {
    const m = montar();
    expect(tecla(m, 'Tab')).toBe(false);
    expect(tecla(m, 'Escape')).toBe(false);
    expect(m.lista.hidden).toBe(true);
    expect(m.sel.hasAttribute('aria-expanded')).toBe(false);
  });
});

describe('listado del selector: ratón y foco', () => {
  const pulsar = (m: Montado, el: Element): boolean => {
    const ev = new m.w.MouseEvent('mousedown', { cancelable: true, bubbles: true });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  it('pulsar el selector lo enfoca y abre su listado en la actual; pulsar otra vez lo cierra', () => {
    const m = montar();
    expect(pulsar(m, m.sel)).toBe(true);
    expect(m.w.document.activeElement).toBe(m.sel);
    expect(m.sel.dataset.activa).toBe('1');
    expect(pulsar(m, m.sel)).toBe(true);
    expect(m.lista.hidden).toBe(true);
  });
  it('pulsar el listado no quita el foco; el clic en una opción la elige y fuera de una opción no hace nada', () => {
    const m = montar();
    pulsar(m, m.sel);
    expect(pulsar(m, m.lista)).toBe(true);
    m.lista.dispatchEvent(new m.w.MouseEvent('click', { bubbles: true }));
    expect(m.lista.hidden).toBe(false);
    (m.lista.querySelector('#s-op-2') as HTMLElement).click();
    expect(m.cambios).toEqual(['Cuatro:true']);
    expect(m.lista.hidden).toBe(true);
  });
  it('al perder el foco se cierra', () => {
    const m = montar();
    pulsar(m, m.sel);
    (m.w.document.getElementById('otro') as HTMLElement).focus();
    expect(m.lista.hidden).toBe(true);
    expect(m.sel.getAttribute('aria-expanded')).toBe('false');
  });
  it('sin selector o sin listado no conecta nada', () => {
    const sinLista = new JSDOM('<select id="s"><option>a</option><option>b</option></select>').window;
    expect(() => montarLista(sinLista.document, 's')).not.toThrow();
    const s = sinLista.document.getElementById('s') as HTMLSelectElement;
    const ev = new sinLista.KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    s.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    const sinSel = new JSDOM('<ul id="s-lista"></ul>').window;
    expect(() => montarLista(sinSel.document, 's')).not.toThrow();
  });
  it('clicLista con un objetivo fuera de opción no elige', () => {
    const m = montar(false);
    abrirLista(m.sel, m.lista, 0);
    clicLista({ target: m.lista } as unknown as Event, m.sel, m.lista);
    expect(m.lista.hidden).toBe(false);
    pulsarLista(new m.w.Event('mousedown'), m.sel, m.lista);
    expect(m.lista.hidden).toBe(true);
  });
});

describe('listado del selector: el script publicado, solo con teclado', () => {
  it('Tab hasta A, flecha abajo y Enter cambia A; en B, Enter, dos flechas y Enter', () => {
    const d = new JSDOM(EXPLORADOR_HTML, { runScripts: 'outside-only', url: 'http://localhost/explorador.html' });
    const w = d.window as unknown as { fetch: unknown; eval(s: string): void };
    w.fetch = () => new Promise(() => undefined);
    conAyudantesDeMutacion(w, EXPLORADOR_SCRIPT);
    w.eval(EXPLORADOR_SCRIPT);
    const doc = d.window.document;
    const a = doc.getElementById('exp-a') as HTMLSelectElement;
    const b = doc.getElementById('exp-b') as HTMLSelectElement;
    const listaA = doc.getElementById('exp-a-lista') as HTMLElement;
    const pulsa = (el: Element, key: string): void => {
      el.dispatchEvent(new d.window.KeyboardEvent('keydown', { key, cancelable: true, bubbles: true }));
    };
    a.focus();
    pulsa(a, 'ArrowDown');
    expect(listaA.hidden).toBe(false);
    expect([...listaA.querySelectorAll('[role="option"]')].map((o) => o.textContent)).toEqual(['IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población']);
    pulsa(a, 'Enter');
    expect(a.value).toBe('renta-neta-media-persona');
    expect(listaA.hidden).toBe(true);
    expect(a.getAttribute('aria-expanded')).toBe('false');
    b.focus();
    pulsa(b, 'Enter');
    pulsa(b, 'ArrowDown');
    pulsa(b, 'ArrowDown');
    pulsa(b, 'ArrowDown');
    pulsa(b, 'Enter');
    expect(b.value).toBe('poblacion');
    expect(doc.getElementById('exp-salida')?.textContent).toBe('No hay al menos 3 territorios en común para estos dos indicadores, así que no se propone ningún gráfico.');
  });
});
