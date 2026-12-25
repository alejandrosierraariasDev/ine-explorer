import { describe, expect, it } from 'vitest';
import { celdaPunto, dispersion, escalas, n1, puntoSlug, recorteSemiplano, type CruceDatos, type Pt } from './chart.js';

/** Polígono de un atributo `points`. */
const poligono = (s: string): Pt[] => s.split(' ').map((p) => ({ x: Number(p.split(',')[0]), y: Number(p.split(',')[1]) }));

/** ¿Está `p` estrictamente dentro de `poli` (rayo horizontal)? */
function dentro(p: Pt, poli: Pt[]): boolean {
  let si = false;
  poli.forEach((a, k) => {
    const b = poli[(k + 1) % poli.length] as Pt;
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) si = !si;
  });
  return si;
}

// Cifras parecidas a las reales (no son del INE): pares casi iguales como Balears/Aragón o Madrid/Navarra.
const REALES: Array<[string, number, number]> = [
  ['Andalucía', 11041, 19], ['Aragón', 14216, 9.6], ['Asturias, Principado de', 13649, 11.5], ['Balears, Illes', 14186, 9.9],
  ['Canarias', 11101, 17.5], ['Cantabria', 13342, 9.5], ['Castilla y León', 13270, 10.5], ['Castilla - La Mancha', 11468, 13.9],
  ['Cataluña', 14911, 9.9], ['Comunitat Valenciana', 12205, 14.1], ['Extremadura', 10497, 17.6], ['Galicia', 12965, 11.6],
  ['Madrid, Comunidad de', 15584, 10.8], ['Murcia, Región de', 10960, 13.4], ['Navarra, Comunidad Foral de', 15586, 10.2],
  ['País Vasco', 16568, 8.9], ['Rioja, La', 13953, 10.1], ['Ceuta', 12009, 23.2], ['Melilla', 12410, 24.6],
];
const DATOS: CruceDatos = { periodo: '2022', territorios: REALES.map(([nombre, a, b], i) => ({ codigo: `t${i}`, nombre, valor_a: a, valor_b: b })) };

describe('recorteSemiplano: Sutherland–Hodgman por la mediatriz', () => {
  const cuadrado: Pt[] = [{ x: -12, y: -12 }, { x: 12, y: -12 }, { x: 12, y: 12 }, { x: -12, y: 12 }];
  it('una mediatriz que corta el cuadrado deja la mitad cercana con los cortes exactos', () => {
    expect(recorteSemiplano(cuadrado, { x: 0, y: 0 }, { x: 8, y: 0 })).toStrictEqual([{ x: -12, y: -12 }, { x: 4, y: -12 }, { x: 4, y: 12 }, { x: -12, y: 12 }]);
  });
  it('los vértices que caen justo en la mediatriz se quedan, una sola vez', () => {
    expect(recorteSemiplano(cuadrado, { x: 0, y: 0 }, { x: 24, y: 0 })).toStrictEqual(cuadrado);
    expect(recorteSemiplano(cuadrado, { x: 0, y: 0 }, { x: 0, y: -24 })).toStrictEqual(cuadrado);
  });
  it('una mediatriz diagonal y en vertical corta por el punto exacto', () => {
    expect(recorteSemiplano(cuadrado, { x: 0, y: 0 }, { x: 0, y: 6 })).toStrictEqual([{ x: -12, y: -12 }, { x: 12, y: -12 }, { x: 12, y: 3 }, { x: -12, y: 3 }]);
    expect(recorteSemiplano(cuadrado, { x: 0, y: 0 }, { x: 12, y: 12 })).toStrictEqual([{ x: -12, y: -12 }, { x: 12, y: -12 }, { x: 12, y: 0 }, { x: 0, y: 12 }, { x: -12, y: 12 }]);
  });
  it('un vecino lejano o idéntico no recorta nada', () => {
    expect(recorteSemiplano(cuadrado, { x: 0, y: 0 }, { x: 0, y: 0 })).toStrictEqual(cuadrado);
    expect(recorteSemiplano(cuadrado, { x: 0, y: 0 }, { x: -100, y: 50 })).toStrictEqual(cuadrado);
  });
});

describe('celdaPunto: zona de impacto de cada punto', () => {
  it('un punto aislado tiene el cuadrado entero de ±radio', () => {
    expect(celdaPunto(0, [{ x: 50, y: 40.5 }], 12)).toBe('38,28.5 62,28.5 62,52.5 38,52.5');
    expect(celdaPunto(0, [{ x: 50, y: 40.5 }], 5)).toBe('45,35.5 55,35.5 55,45.5 45,45.5');
  });
  it('dos puntos a 4 px en horizontal se reparten el espacio por el punto medio', () => {
    const c = [{ x: 100, y: 50 }, { x: 104, y: 50 }];
    expect(celdaPunto(0, c, 12)).toBe('88,38 102,38 102,62 88,62');
    expect(celdaPunto(1, c, 12)).toBe('102,38 116,38 116,62 102,62');
    expect(dentro({ x: 104, y: 50 }, poligono(celdaPunto(0, c, 12)))).toBe(false);
    expect(dentro({ x: 100, y: 50 }, poligono(celdaPunto(0, c, 12)))).toBe(true);
  });
  it('un centro idéntico no recorta y un vecino en vertical sí', () => {
    expect(celdaPunto(1, [{ x: 10, y: 10 }, { x: 10, y: 10 }], 12)).toBe('-2,-2 22,-2 22,22 -2,22');
    expect(celdaPunto(0, [{ x: 10, y: 10 }, { x: 10, y: 15 }], 12)).toBe('-2,-2 22,-2 22,12.5 -2,12.5');
  });
  it('a 360, 768 y 1280 px cada centro está dentro de su celda y fuera de todas las demás', () => {
    for (const w of [360, 768, 1280]) {
      const e = escalas(DATOS, w);
      const centros = DATOS.territorios.map((q) => ({ x: Number(n1(e.x(q.valor_a))), y: Number(n1(e.y(q.valor_b))) }));
      const celdas = centros.map((_, i) => poligono(celdaPunto(i, centros, 12)));
      centros.forEach((c, i) => celdas.forEach((celda, j) => expect([w, i, j, dentro(c, celda)]).toEqual([w, i, j, i === j])));
    }
  });
});

describe('dispersion(): un recorte por punto', () => {
  const svg = dispersion(DATOS, 360);
  it('lleva 19 clipPath, uno por territorio, y cada círculo usa el suyo', () => {
    expect(svg.match(/<clipPath id="scatter-clip-/g)).toHaveLength(19);
    for (const q of DATOS.territorios) {
      const slug = puntoSlug(q.nombre);
      expect(svg).toContain(`<clipPath id="scatter-clip-${slug}"><polygon points="`);
      expect(svg).toMatch(new RegExp(`<circle data-testid="scatter-point-${slug}" [^>]*r="6" clip-path="url\\(#scatter-clip-${slug}\\)"`));
    }
  });
  it('los recortes van en un <defs> antes de los círculos', () => {
    expect(svg.indexOf('<defs><clipPath')).toBeGreaterThan(0);
    expect(svg.indexOf('</clipPath></defs><circle ')).toBeLessThan(svg.indexOf('<circle '));
  });
});
