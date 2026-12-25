import { describe, expect, it } from 'vitest';
import { AREAS_STYLE } from './ocupados-page.js';
import { etiquetasX, graficoAreas, marco, type Fila } from './ocupados-view.js';

// FACT-75: el eje X muestra los trimestres sin que se pisen: rectos si caben todos, girados si caben todos así, y si no, rectos y aclarados.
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
  it('a 958 px no caben las 40 ni giradas: quedan rectas, una por año (cada cuatro), sin alto añadido', () => {
    const svg = graficoAreas(serie(40), 958, NOMBRES);
    const f = marco(958);
    expect(etiquetas(svg)).toEqual(['2017T1', '2018T1', '2019T1', '2020T1', '2021T1', '2022T1', '2023T1', '2024T1', '2025T1', '2026T1']);
    expect(svg).not.toContain('oc-axis-xv');
    expect(svg).toContain(`viewBox="0 0 958 ${f.h}" width="958" height="${f.h}"`);
  });

  it('en móvil (300 px) quedan rectas y separadas al menos 64 px: no se pisan', () => {
    const svg = graficoAreas(serie(40), 300, NOMBRES);
    expect(etiquetas(svg)).toEqual(['2017T1', '2019T4', '2022T3', '2025T2']);
    expect(svg).not.toContain('rotate(');
    const xs = [...svg.matchAll(/data-testid="chart-x-tick" x="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(xs.every((x, k) => k === 0 || x - (xs[k - 1] as number) >= 64)).toBe(true);
  });

  it('si todas caben giradas (≥ 28 px) pero no rectas, se giran todas y el gráfico gana 32 px de alto', () => {
    const svg = graficoAreas(serie(8), 309, NOMBRES);
    const f = marco(309);
    expect(etiquetas(svg)).toEqual(['2017T1', '2017T2', '2017T3', '2017T4', '2018T1', '2018T2', '2018T3', '2018T4']);
    expect(svg).toContain(`viewBox="0 0 309 ${f.h + 32}" width="309" height="${f.h + 32}"`);
    expect(svg).toContain(`<text class="oc-axis oc-axis-x oc-axis-xv" transform="rotate(-90 56 ${f.h - f.b + 8})" data-testid="chart-x-tick" x="56" y="${f.h - f.b + 8}">2017T1</text>`);
  });

  it('justo en el límite: 64 px por trimestre caben rectas; 28 px, giradas; 27 px, rectas y aclaradas', () => {
    expect(graficoAreas(serie(3), 64 + 128, NOMBRES)).not.toContain('rotate(');
    expect(etiquetas(graficoAreas(serie(3), 64 + 128, NOMBRES))).toHaveLength(3);
    expect(graficoAreas(serie(3), 63 + 128, NOMBRES)).toContain('rotate(');
    expect(etiquetas(graficoAreas(serie(3), 63 + 128, NOMBRES))).toHaveLength(3);
    expect(etiquetas(graficoAreas(serie(3), 28 * 2 + 64, NOMBRES))).toHaveLength(3);
    const estrecho = graficoAreas(serie(3), 27 * 2 + 64, NOMBRES);
    expect(estrecho).not.toContain('rotate(');
    expect(etiquetas(estrecho)).toEqual(['2017T1']);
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
