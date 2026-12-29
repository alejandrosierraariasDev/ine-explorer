import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { EXPLORADOR_HTML, EXPLORADOR_SCRIPT } from '../../src/explorador-page.js';
import { conAyudantesDeMutacion } from '../stryker-jsdom.js';

// El script publicado del Explorador guarda los indicadores elegidos en la query (`?indicadores=`), como la vista IPC.
const abrir = (search: string) => {
  const d = new JSDOM(EXPLORADOR_HTML, { runScripts: 'outside-only', url: `https://localhost/explorador.html${search}` });
  const w = d.window as unknown as { fetch: unknown; eval(s: string): void };
  w.fetch = () => new Promise(() => undefined);
  conAyudantesDeMutacion(w, EXPLORADOR_SCRIPT);
  w.eval(EXPLORADOR_SCRIPT);
  const doc = d.window.document;
  const a = doc.getElementById('exp-a') as HTMLSelectElement;
  const b = doc.getElementById('exp-b') as HTMLSelectElement;
  const elegir = (sel: HTMLSelectElement, v: string): void => {
    sel.value = v;
    sel.dispatchEvent(new d.window.Event('change'));
  };
  return { a, b, elegir, url: () => d.window.location.search, salida: () => doc.getElementById('exp-salida')?.textContent };
};

describe('Explorador publicado: la dirección refleja los indicadores elegidos', () => {
  it('sin parámetros, los de inicio; quitar los dos deja indicadores= y elegir A y B los refleja', () => {
    const p = abrir('');
    expect([p.a.value, p.b.value]).toEqual(['tasa-paro', 'renta-neta-media-persona']);
    expect(p.url()).toBe('');
    p.elegir(p.b, '');
    expect(p.url()).toBe('?indicadores=tasa-paro');
    expect(p.salida()).toBe('Elige dos indicadores para compararlos.');
    p.elegir(p.a, '');
    expect(p.url()).toBe('?indicadores=');
    p.elegir(p.a, 'ipc');
    expect(p.url()).toBe('?indicadores=ipc');
    p.elegir(p.b, 'poblacion');
    expect(p.url()).toBe('?indicadores=ipc%2Cpoblacion');
  });
  it('abrir la dirección restaura los indicadores; con indicadores= vacío, ninguno', () => {
    const dos = abrir('?indicadores=ipc%2Cpoblacion');
    expect([dos.a.value, dos.b.value]).toEqual(['ipc', 'poblacion']);
    const ninguno = abrir('?indicadores=');
    expect([ninguno.a.value, ninguno.b.value]).toEqual(['', '']);
    expect(ninguno.salida()).toBe('Elige dos indicadores para compararlos.');
  });
});
