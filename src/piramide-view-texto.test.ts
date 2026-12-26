import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { pirHtml } from './piramide-view.js';
import type { Piramide } from './piramide.js';

// FACT-77: el texto del gráfico no pega números (las etiquetas «15-19» y «10-14» no dan «15-1910-14») y el contenedor
// dice sus dos años, los mismos que la frase y las cabeceras de la tabla.
const datos: Piramide = {
  territorio: 'España',
  unidad: 'personas',
  fuente: 'INE – Tabla',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios: [2002, 2026],
  grupos: ['10-14', '15-19'].map((grupo, i) => ({ grupo, hombres: [10 + i, 20 + i], mujeres: [30 + i, 40 + i] })),
};

describe('texto de la pirámide', () => {
  it('separa etiquetas y leyenda y lleva sus dos años', () => {
    const doc = new JSDOM(pirHtml(datos, [])).window.document;
    const fig = doc.querySelector('[data-testid="population-pyramid"]');
    expect(fig?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Hombres Mujeres 15-19 10-14 2026 2002');
    expect(fig?.getAttribute('role')).toBe('figure');
    expect(fig?.getAttribute('data-anio1')).toBe('2002');
    expect(fig?.getAttribute('data-anio2')).toBe('2026');
  });
});
