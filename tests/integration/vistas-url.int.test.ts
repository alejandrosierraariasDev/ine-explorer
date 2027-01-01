import { beforeAll, describe, expect, it } from 'vitest';
import { abrirVista, PLAZO_PREPARAR, prepararVistas, cuenta, elegir, filtro, type VistaAbierta, PLAZO_VISTA } from '../vistas-dom.js';

beforeAll(prepararVistas, PLAZO_PREPARAR);

// FACT-94: cada una de las 6 vistas, en su página propia con sus scripts publicados, guarda en la dirección cada filtro al
// cambiarlo y, al abrir una dirección con un valor que no existe (o mal formado), muestra el de por defecto sin error.

interface Caso {
  path: string;
  filtros: readonly string[];
}

const CASOS: readonly Caso[] = [
  { path: '/ipc.html', filtros: ['filtro-territorio', 'filtro-periodo'] },
  { path: '/dispersion.html', filtros: ['filtro-territorio', 'filtro-periodo'] },
  { path: '/calor.html', filtros: ['filtro-territorio', 'filtro-periodo', 'filtro-tramo'] },
  { path: '/areas.html', filtros: ['filtro-territorio', 'filtro-periodo'] },
  { path: '/piramide.html', filtros: ['filtro-territorio', 'filtro-periodo', 'filtro-tramo'] },
  { path: '/explorador.html', filtros: ['filtro-territorio', 'filtro-periodo'] },
];

/** Lista la vista cuando cada filtro está una sola vez y tiene al menos 2 opciones. */
const lista = (c: Caso) => (doc: Document): boolean => c.filtros.every((t) => doc.querySelectorAll(`[data-testid="${t}"] option`).length >= 2 && doc.querySelectorAll(`[data-testid="${t}"]`).length === 1);

const abrir = (c: Caso, search = ''): Promise<VistaAbierta> => abrirVista(c.path, search, lista(c));

/** Valores de todos los filtros de la vista. */
const valores = (v: VistaAbierta, c: Caso): string[] => c.filtros.map((t) => filtro(v.doc, t).value);

/** Primer valor de una opción habilitada distinto del actual. */
const otro = (sel: HTMLSelectElement): string => (Array.from(sel.options).find((o) => !o.disabled && o.value !== sel.value) as HTMLOptionElement).value;

/** Parámetros de la dirección actual de la página. */
const params = (v: VistaAbierta): Map<string, string> => new Map(new URLSearchParams(v.dom.window.location.search));

/**
 * Cambia todos los filtros uno a uno a otro valor (cada cambio cambia la dirección) y devuelve la última dirección y, por
 * parámetro, el filtro que lo cambió el último.
 */
function cambiarTodos(v: VistaAbierta, c: Caso): { search: string; duenos: Map<string, number> } {
  const duenos = new Map<string, number>();
  c.filtros.forEach((t, i) => {
    const antes = params(v);
    elegir(v, t, otro(filtro(v.doc, t)));
    const despues = params(v);
    expect(despues, `${c.path} ${t}`).not.toEqual(antes);
    for (const [k, valor] of despues) if (antes.get(k) !== valor) duenos.set(k, i);
  });
  return { search: v.dom.window.location.search, duenos };
}

describe.each(CASOS)('vista $path: una sola marca por filtro y dirección en los dos sentidos', (c) => {
  it('cada marca está una sola vez y sin error en pantalla', async () => {
    const v = await abrir(c);
    for (const t of [...c.filtros, 'vista-principal']) expect(cuenta(v.doc, t), t).toBe(1);
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
  }, PLAZO_VISTA);
  it('cambiar cada filtro lo escribe en la dirección, y abrir esa dirección deja los mismos valores', async () => {
    const v = await abrir(c);
    const defecto = valores(v, c);
    const { search } = cambiarTodos(v, c);
    const elegidos = valores(v, c);
    expect(elegidos).not.toEqual(defecto);
    const copia = await abrir(c, search);
    expect(valores(copia, c)).toEqual(elegidos);
    expect(cuenta(copia.doc, 'mensaje-error')).toBe(0);
  }, PLAZO_VISTA);
  it('un territorio que no existe, o un valor mal formado, abre con los valores por defecto y sin error', async () => {
    const defecto = valores(await abrir(c), c);
    for (const search of ['?territorio=territorio-inexistente', '?territorio=%%%', '?periodo=valor-inexistente&tramo=valor-inexistente', '?periodo=%%%&tramo=%%%']) {
      const v = await abrir(c, search);
      expect(valores(v, c), search).toEqual(defecto);
      expect(cuenta(v.doc, 'mensaje-error'), search).toBe(0);
    }
  }, PLAZO_VISTA);
});

describe.each(CASOS)('vista $path: solo el valor que no vale pasa al de por defecto', (c) => {
  it('con un parámetro de la dirección que no existe, ese filtro muestra su valor por defecto y los demás, los de la dirección', async () => {
    const defecto = valores(await abrir(c), c);
    const v = await abrir(c);
    const { search, duenos } = cambiarTodos(v, c);
    const elegidos = valores(v, c);
    for (const [clave, i] of duenos) {
      const p = new URLSearchParams(search);
      p.set(clave, clave === 'territorio' ? 'territorio-inexistente' : 'valor-inexistente');
      const copia = await abrir(c, `?${p.toString()}`);
      const esperado = elegidos.map((e, k) => (k === i ? defecto[k] : e));
      expect(valores(copia, c), `${c.path} ${clave}`).toEqual(esperado);
      expect(cuenta(copia.doc, 'mensaje-error')).toBe(0);
    }
  }, PLAZO_VISTA);
});

describe('casos mixtos sin aviso al abrir', () => {
  it('calor: un «Desde» que no existe y un «Hasta» antiguo válido abren sin el aviso de rango', async () => {
    const c = CASOS[2] as Caso;
    const base = await abrir(c);
    const antiguo = (filtro(base.doc, 'filtro-tramo').options[0] as HTMLOptionElement).value;
    const v = await abrir(c, `?paro_desde=valor-inexistente&paro_hasta=${antiguo}`);
    expect(filtro(v.doc, 'filtro-tramo').value).toBe(antiguo);
    expect((v.doc.getElementById('heat-mensaje') as HTMLElement).hidden).toBe(true);
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
  }, PLAZO_VISTA);
});

describe('pirámide: caso mixto sin aviso al abrir', () => {
  it('un año final válido anterior al de inicio por defecto abre sin aviso', async () => {
    const c = CASOS[4] as Caso;
    const base = await abrir(c);
    const primero = (filtro(base.doc, 'filtro-tramo').options[0] as HTMLOptionElement).value;
    const v = await abrir(c, `?periodo=valor-inexistente&tramo=${primero}`);
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
    expect(Array.from(v.doc.querySelectorAll('[role="alert"]:not([hidden])'), (e) => e.textContent?.trim()).filter(Boolean)).toEqual([]);
  }, PLAZO_VISTA);
});
