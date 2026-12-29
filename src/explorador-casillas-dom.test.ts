// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { montarCasillasExp, montarUrlExp } from './explorador-view.js';
import { EXPLORADOR_SECCION, INDICADORES } from './explorador-page.js';

const VALIDOS = INDICADORES.map(([v]) => v);
const PARO = 'tasa-paro';
const RENTA = 'renta-neta-media-persona';

const casillas = (): HTMLInputElement[] => Array.from(document.querySelectorAll<HTMLInputElement>('[data-testid="explorador-indicadores"] input'));
const marcadas = (): string[] => casillas().filter((c) => c.checked).map((c) => c.value);
const casilla = (v: string): HTMLInputElement => casillas().find((c) => c.value === v)!;
const enDireccion = (): string | null => new URLSearchParams(window.location.search).get('indicadores');
const selector = (id: string): HTMLSelectElement => document.getElementById(id) as HTMLSelectElement;

const montar = (): void => {
  document.body.innerHTML = EXPLORADOR_SECCION;
  const doc = document as unknown as Parameters<typeof montarCasillasExp>[0] & Parameters<typeof montarUrlExp>[0];
  montarUrlExp(doc, window, VALIDOS, []);
  montarCasillasExp(doc, window, VALIDOS);
};

const pulsar = (v: string): number => {
  const antes = window.history.length;
  casilla(v).click();
  return window.history.length - antes;
};

describe('casillas del Explorador con DOM real: cada cambio es un estado propio', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/explorador.html');
    montar();
  });
  it('de inicio están marcados paro y renta', () => {
    expect(marcadas()).toEqual([PARO, RENTA]);
  });
  it('marcar IPC, luego ocupados y desmarcar IPC deja cada vez lo elegido, una entrada por cambio y la dirección al día', () => {
    expect(pulsar('ipc')).toBe(1);
    expect(marcadas()).toEqual(['ipc', PARO, RENTA]);
    expect(enDireccion()).toBe(`${PARO},${RENTA},ipc`);
    expect([selector('exp-a').value, selector('exp-b').value]).toEqual([PARO, RENTA]);
    expect(pulsar('ocupados-total')).toBe(1);
    expect(marcadas()).toEqual(['ipc', PARO, RENTA, 'ocupados-total']);
    expect(enDireccion()).toBe(`${PARO},${RENTA},ipc,ocupados-total`);
    expect(pulsar('ipc')).toBe(1);
    expect(marcadas()).toEqual([PARO, RENTA, 'ocupados-total']);
    expect(enDireccion()).toBe(`${PARO},${RENTA},ocupados-total`);
  });
});

describe('casillas del Explorador con DOM real: selectores y dirección', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/explorador.html');
    montar();
  });
  it('tras un cambio de casilla, un cambio manual del selector A reajusta las casillas a los dos selectores', () => {
    pulsar('ipc');
    pulsar('ocupados-total');
    const a = selector('exp-a');
    a.value = 'poblacion';
    a.dispatchEvent(new Event('change'));
    expect(marcadas()).toEqual([RENTA, 'poblacion']);
    expect(enDireccion()).toBe(`poblacion,${RENTA}`);
  });
  it('al abrir la dirección de un estado se marcan sus indicadores', () => {
    pulsar('ipc');
    pulsar('ocupados-total');
    window.history.replaceState(null, '', `/explorador.html${window.location.search}`);
    montar();
    expect(marcadas()).toEqual(['ipc', PARO, RENTA, 'ocupados-total']);
    expect([selector('exp-a').value, selector('exp-b').value]).toEqual([PARO, RENTA]);
  });
});
