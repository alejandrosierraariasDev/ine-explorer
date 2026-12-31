import { beforeAll, describe, expect, it } from 'vitest';
import { abrirVista, PLAZO_PREPARAR, prepararVistas, cuenta, elegir, filtro, PLAZO_VISTA } from '../tests/vistas-dom.js';
import { pirDeUrl } from './piramide-view.js';
import type { Piramide } from './piramide.js';

beforeAll(prepararVistas, PLAZO_PREPARAR);

// FACT-94: en la página propia de la pirámide (piramide.html, dentro de su sección «Relaciones»), el territorio de la
// dirección vale por su nombre (el que se escribe) y por el valor de su opción; uno que no existe, o un año que no existe
// o mal formado, pasa a su valor por defecto sin tocar los demás y sin mensaje de error.
const TERR = [
  { nombre: 'España', slug: 'espana' },
  { nombre: 'Madrid', slug: 'madrid' },
];
const base = { anios: [2000, 2020], anios_disponibles: [2000, 2010, 2020, 2021] } as unknown as Piramide;

describe('pirDeUrl con valores de la página de la vista', () => {
  it('el territorio por el valor de su opción', () => {
    expect(pirDeUrl('?territorio=madrid', TERR, base)).toEqual({ slug: 'madrid', anios: [2000, 2020] });
    expect(pirDeUrl('?territorio=Madrid', TERR, base)).toEqual({ slug: 'madrid', anios: [2000, 2020] });
  });
  it('solo el valor que no existe pasa al de por defecto', () => {
    expect(pirDeUrl('?territorio=territorio-inexistente&periodo=2021', TERR, base)).toEqual({ slug: 'espana', anios: [2000, 2021] });
    expect(pirDeUrl('?territorio=madrid&periodo=valor-inexistente&tramo=%%%', TERR, base)).toEqual({ slug: 'madrid', anios: [2000, 2020] });
    expect(pirDeUrl('?territorio=%%%&tramo=valor-inexistente', TERR, base)).toBeNull();
  });
});

const lista = (doc: Document): boolean => doc.querySelectorAll('[data-testid="filtro-tramo"] option').length > 1;

describe('página de la pirámide', () => {
  it('está en su sección «Relaciones», con una sola marca por filtro, y cada cambio va a la dirección', async () => {
    const v = await abrirVista('/piramide.html', '', lista);
    expect(v.doc.querySelector('#relaciones h2')?.textContent).toBe('Relaciones');
    for (const t of ['filtro-territorio', 'filtro-tramo', 'filtro-periodo', 'vista-principal']) expect(cuenta(v.doc, t), t).toBe(1);
    elegir(v, 'filtro-territorio', 'madrid');
    expect(v.dom.window.location.search).toBe('?territorio=Madrid&periodo=2026&tramo=1971');
    elegir(v, 'filtro-tramo', '1991');
    expect(v.dom.window.location.search).toBe('?territorio=Madrid&periodo=2026&tramo=1991');
  }, PLAZO_VISTA);
  it('un territorio que no existe abre con España y sin error', async () => {
    const v = await abrirVista('/piramide.html', '?territorio=territorio-inexistente&periodo=2011', lista);
    expect([filtro(v.doc, 'filtro-territorio').value, filtro(v.doc, 'filtro-tramo').value, filtro(v.doc, 'filtro-periodo').value]).toEqual(['espana', '1971', '2011']);
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
  }, PLAZO_VISTA);
  it('la marca de la vista principal está en la caja que se ve, con la pirámide y sus filtros dentro', async () => {
    const v = await abrirVista('/piramide.html', '?territorio=territorio-inexistente', lista);
    const principal = v.doc.querySelector('[data-testid="vista-principal"]') as HTMLElement;
    expect(v.dom.window.getComputedStyle(principal).display).toBe('grid');
    for (const t of ['population-pyramid', 'filtro-territorio', 'filtro-tramo', 'filtro-periodo']) expect(principal.querySelector(`[data-testid="${t}"]`), t).not.toBeNull();
  }, PLAZO_VISTA);
});
