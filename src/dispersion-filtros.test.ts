import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { DISPERSION_FILTROS_PATH, DISPERSION_FILTROS_SCRIPT, elegirTerritorio, guardarFiltros, iniciarDispersionFiltros, montarFiltros, prepararVista, territoriosDe } from './dispersion-filtros.js';

const PUNTOS = ['Madrid', 'Cataluña', 'Madrid'].map((t) => `<g data-testid="scatter-point" data-territorio="${t}" aria-pressed="false"></g>`).join('');
const ANIOS = '<option value="2021">2021</option><option value="2022">2022</option>';

function pagina(url = 'https://sitio.test/relaciones.html', puntos = PUNTOS, anios = ANIOS, conVista = true): JSDOM {
  const vista = conVista
    ? `<div data-testid="dispersion-renta-paro"><label id="rel-dispersion-control" hidden>Año <select id="rel-dispersion-anio" data-testid="dispersion-year-select">${anios}</select></label><div id="rel-dispersion">${puntos}</div></div>`
    : '';
  return new JSDOM(`<body><main><div id="x">${vista}</div></main></body>`, { url, runScripts: 'outside-only' });
}

const sel = (w: JSDOM['window'], id: string): HTMLSelectElement => w.document.getElementById(id) as HTMLSelectElement;

function cambiar(w: JSDOM['window'], id: string, valor: string): void {
  sel(w, id).value = valor;
  sel(w, id).dispatchEvent(new w.Event('change'));
}

describe('filtros de la dispersión en la dirección', () => {
  it('la ruta del script y su arranque', () => {
    expect(DISPERSION_FILTROS_PATH).toBe('/relaciones-filtros.js');
    expect(DISPERSION_FILTROS_SCRIPT).toContain('iniciarDispersionFiltros(document,window);');
  });

  it('territoriosDe lista cada territorio una vez', () => {
    expect(territoriosDe(pagina().window.document)).toEqual(['Madrid', 'Cataluña']);
    expect(territoriosDe(pagina('https://sitio.test/r', '').window.document)).toEqual([]);
  });

  it('prepararVista agrupa los filtros con sus marcas y deja el selector de año', () => {
    const d = pagina().window.document;
    const t = prepararVista(d) as HTMLSelectElement;
    expect(t.getAttribute('data-testid')).toBe('filter-territorio');
    expect(d.getElementById('rel-dispersion-anio')?.getAttribute('data-testid')).toBe('filter-periodo');
    const grupo = d.querySelector('[data-testid="scatter-filters"]') as HTMLElement;
    expect(grupo.getAttribute('role')).toBe('group');
    expect(grupo.contains(t) && grupo.contains(d.getElementById('rel-dispersion-control'))).toBe(true);
    expect(d.querySelector('[data-testid="scatter-view"]')?.contains(d.querySelector('[data-testid="dispersion-renta-paro"]'))).toBe(true);
    expect(d.querySelector('[data-testid="scatter-view"]')?.contains(grupo)).toBe(true);
    expect(prepararVista(pagina(undefined, undefined, undefined, false).window.document)).toBeNull();
  });

  it('elegirTerritorio hace clic en el punto del territorio y en ningún otro', () => {
    const w = pagina().window;
    const clics: string[] = [];
    w.document.addEventListener('click', (e) => clics.push((e.target as Element).getAttribute('data-territorio') as string));
    elegirTerritorio(w.document, w as unknown as Window, 'Cataluña');
    elegirTerritorio(w.document, w as unknown as Window, 'Nadie');
    expect(clics).toEqual(['Cataluña']);
  });

  it('guardarFiltros escribe ambos valores y quita el territorio vacío', () => {
    const w = pagina().window;
    guardarFiltros(w as unknown as Window, 'Madrid', '2022');
    expect(w.location.search).toBe('?territorio=Madrid&periodo=2022');
    guardarFiltros(w as unknown as Window, '', '2021');
    expect(w.location.search).toBe('?periodo=2021');
  });

  it('cada cambio de filtro cambia la dirección y la mantiene entera', () => {
    const w = pagina().window;
    iniciarDispersionFiltros(w.document, w as unknown as Window);
    expect(Array.from(sel(w, 'rel-dispersion-territorio').options, (o) => o.value)).toEqual(['', 'Madrid', 'Cataluña']);
    const d0 = w.location.href;
    cambiar(w, 'rel-dispersion-territorio', 'Madrid');
    const d1 = w.location.href;
    expect(d1).not.toBe(d0);
    expect(d1).toContain('territorio=Madrid');
    cambiar(w, 'rel-dispersion-anio', '2022');
    expect(w.location.href).not.toBe(d1);
    expect(w.location.search).toBe('?territorio=Madrid&periodo=2022');
  });

  it('abre con la dirección: elige el territorio, el año y lo avisa', () => {
    const w = pagina('https://sitio.test/relaciones.html?territorio=Cataluña&periodo=2022').window;
    const clics: string[] = [];
    const anios: string[] = [];
    w.document.addEventListener('click', (e) => clics.push((e.target as Element).getAttribute('data-territorio') as string));
    sel(w, 'rel-dispersion-anio').addEventListener('change', () => anios.push(sel(w, 'rel-dispersion-anio').value));
    iniciarDispersionFiltros(w.document, w as unknown as Window);
    expect(sel(w, 'rel-dispersion-territorio').value).toBe('Cataluña');
    expect(sel(w, 'rel-dispersion-anio').value).toBe('2022');
    expect(clics).toEqual(['Cataluña']);
    expect(anios).toEqual(['2022']);
  });

  it('ignora los valores que no existen y no avisa si el año ya es el elegido', () => {
    const w = pagina('https://sitio.test/relaciones.html?territorio=Marte&periodo=1900').window;
    const clics: string[] = [];
    w.document.addEventListener('click', () => clics.push('x'));
    iniciarDispersionFiltros(w.document, w as unknown as Window);
    expect(sel(w, 'rel-dispersion-territorio').value).toBe('');
    expect(sel(w, 'rel-dispersion-anio').value).toBe('2021');
    expect(clics).toEqual([]);
    const v = pagina('https://sitio.test/relaciones.html?periodo=2021').window;
    const cambios: string[] = [];
    sel(v, 'rel-dispersion-anio').addEventListener('change', () => cambios.push('c'));
    iniciarDispersionFiltros(v.document, v as unknown as Window);
    expect(cambios).toEqual([]);
  });

  it('espera a los puntos y a los años', async () => {
    const w = pagina('https://sitio.test/relaciones.html?territorio=Madrid&periodo=2022', '', '').window;
    iniciarDispersionFiltros(w.document, w as unknown as Window);
    expect(sel(w, 'rel-dispersion-territorio').options).toHaveLength(1);
    sel(w, 'rel-dispersion-anio').innerHTML = ANIOS;
    await new Promise((r) => setTimeout(r, 0));
    expect(sel(w, 'rel-dispersion-territorio').options).toHaveLength(1);
    w.document.getElementById('rel-dispersion')!.innerHTML = PUNTOS;
    await new Promise((r) => setTimeout(r, 0));
    expect(sel(w, 'rel-dispersion-territorio').value).toBe('Madrid');
    expect(sel(w, 'rel-dispersion-anio').value).toBe('2022');
    w.document.getElementById('rel-dispersion')!.innerHTML = PUNTOS;
    await new Promise((r) => setTimeout(r, 0));
    expect(sel(w, 'rel-dispersion-territorio').options).toHaveLength(3);
  });

  it('montarFiltros sin puntos ni años no hace nada', () => {
    const w = pagina('https://sitio.test/relaciones.html', '').window;
    const t = prepararVista(w.document) as HTMLSelectElement;
    expect(montarFiltros(w.document, w as unknown as Window, t)).toBe(false);
  });
});
