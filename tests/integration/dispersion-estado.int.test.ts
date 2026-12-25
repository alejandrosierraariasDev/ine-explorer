import { describe, expect, it, vi } from 'vitest';
import { DISPERSION_RUTAS, DISPERSION_SCRIPT, DISPERSION_URL } from '../../src/dispersion-view.js';
import { runServed } from '../run-served.js';

// El script servido de la dispersión pide a la vez la respuesta de «cruce» y el fichero de años del selector. Si el
// fichero de años llega entre la cabecera de «cruce» (X-Cruce-Estado) y sus datos, la nota debe seguir diciendo de
// cuándo son los datos guardados: el estado es de la respuesta de «cruce», no del fichero de años.
const CRUCE = { periodo: '2022', territorios: [{ codigo: 'a', nombre: 'A', valor_a: 11000, valor_b: 12.5 }, { codigo: 'b', nombre: 'B', valor_a: 12000, valor_b: 10 }] };
const FALLO = JSON.stringify({ ultima_descarga: '2026-11-15', fallo: true });

type Nodo = { innerHTML: string; textContent: string; clientWidth: number; hidden?: boolean; value?: string };
const nodo = (): Nodo => ({ innerHTML: '', textContent: '', clientWidth: 640 });
const respuesta = (estado: string | null, json: () => Promise<unknown>): unknown => ({ ok: true, status: 200, headers: { get: (h: string) => (h === 'x-cruce-estado' ? estado : null) }, json });

async function pintar(estadoAnios: string | null): Promise<{ nota: string; control: Nodo; pedidos: string[] }> {
  const nodos: Record<string, Nodo> = { 'rel-dispersion': nodo(), 'rel-dispersion-aviso': nodo(), 'rel-dispersion-control': { ...nodo(), hidden: true }, 'rel-dispersion-anio': nodo() };
  let soltar = (): void => undefined;
  const aniosLeidos = new Promise<void>((r) => { soltar = r; });
  const pedidos: string[] = [];
  const fetchFalso = (u: string): Promise<unknown> => {
    pedidos.push(u);
    if (u === DISPERSION_URL) return Promise.resolve(respuesta(FALLO, () => aniosLeidos.then(() => CRUCE)));
    return new Promise((r) => setTimeout(() => r(respuesta(estadoAnios, () => (soltar(), Promise.resolve({ periodos: ['2021', '2022'] }))), 0)));
  };
  const doc = { getElementById: (id: string) => nodos[id] ?? null };
  await runServed(DISPERSION_SCRIPT, doc, fetchFalso, { addEventListener: () => undefined, setTimeout });
  const nota = nodos['rel-dispersion-aviso'] as Nodo;
  await vi.waitFor(() => expect(nota.textContent).toContain('territorios'));
  const control = nodos['rel-dispersion-control'] as Nodo;
  await vi.waitFor(() => expect(control.hidden).toBe(false));
  return { nota: nota.textContent, control, pedidos };
}

describe('dispersión servida: el aviso de los datos guardados es de la respuesta de «cruce»', () => {
  it('el fichero de años sin cabecera, llegado entre la cabecera y los datos de «cruce», no borra el aviso', async () => {
    const { nota, pedidos } = await pintar(null);
    expect(pedidos).toEqual([DISPERSION_RUTAS.periodos, DISPERSION_URL]);
    expect(nota).toBe('2 territorios, año 2022. Se muestran los últimos datos guardados: datos del 15/11/2026.');
  });
  it('tampoco lo cambia un fichero de años servido sin fallo', async () => {
    const { nota } = await pintar(JSON.stringify({ ultima_descarga: '2026-12-01', fallo: false }));
    expect(nota).toBe('2 territorios, año 2022. Se muestran los últimos datos guardados: datos del 15/11/2026.');
  });
});
