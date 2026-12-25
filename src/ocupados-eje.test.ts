import { describe, expect, it } from 'vitest';
import { AREAS_STYLE } from './ocupados-page.js';
import { etiquetasX, graficoAreas, marco, type Fila } from './ocupados-view.js';

// FACT-75: el eje X muestra todos los trimestres que caben; si no caben en horizontal, las etiquetas se giran.
const NOMBRES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
const serie = (n: number): Fila[] =>
  Array.from({ length: n }, (_, k) => ({ periodo: `${2017 + Math.floor(k / 4)}-T${(k % 4) + 1}`, agricultura: 800, industria: 2700, construccion: 1300, servicios: 17000 }));
const etiquetas = (svg: string): string[] => [...svg.matchAll(/<g data-testid="eje-x-etiqueta">.*?>(\d{4}T[1-4])<\/text><\/g><\/g><\/g>/g)].map((m) => m[1] as string);

describe('etiquetasX con un mínimo propio', () => {
  it('reparte las etiquetas con la separación pedida', () => {
    expect(etiquetasX(40, 546, 13)).toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(etiquetasX(40, 234, 13)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39]);
    expect(etiquetasX(40, 546)).toHaveLength(10);
  });
});

describe('graficoAreas: eje X de la serie completa', () => {
  it('a 958 px las 40 etiquetas se ven, giradas, en el orden de la serie y con 32 px más de alto', () => {
    const svg = graficoAreas(serie(40), 958, NOMBRES);
    const f = marco(958);
    const lista = etiquetas(svg);
    expect(lista).toHaveLength(40);
    expect(lista[0]).toBe('2017T1');
    expect(lista[39]).toBe('2026T4');
    expect(svg).toContain(`viewBox="0 0 958 ${f.h + 32}" width="958" height="${f.h + 32}"`);
    expect(svg).toContain(`<text class="oc-axis oc-axis-x oc-axis-xv" transform="rotate(-90 56 ${f.h - f.b + 8})" data-testid="chart-x-tick" x="56" y="${f.h - f.b + 8}">2017T1</text>`);
  });

  it('en móvil se giran y se aclaran (una de cada tres), sin solaparse', () => {
    const lista = etiquetas(graficoAreas(serie(40), 300, NOMBRES));
    expect(lista).toHaveLength(14);
    expect(lista.slice(0, 3)).toEqual(['2017T1', '2017T4', '2018T3']);
  });

  it('un tramo corto que cabe en horizontal: todas las etiquetas rectas y sin alto añadido', () => {
    const svg = graficoAreas(serie(8), 958, NOMBRES);
    const f = marco(958);
    expect(etiquetas(svg)).toEqual(['2017T1', '2017T2', '2017T3', '2017T4', '2018T1', '2018T2', '2018T3', '2018T4']);
    expect(svg).not.toContain('oc-axis-xv');
    expect(svg).not.toContain('rotate(');
    expect(svg).toContain(`viewBox="0 0 958 ${f.h}" width="958" height="${f.h}"`);
    expect(svg).toContain(`data-testid="chart-x-tick" x="56" y="${f.h - f.b + 24}">2017T1</text>`);
  });

  it('el estilo ancla las etiquetas giradas al eje', () => {
    expect(AREAS_STYLE).toContain('.oc-axis-xv{text-anchor:end;dominant-baseline:central}');
  });
});
