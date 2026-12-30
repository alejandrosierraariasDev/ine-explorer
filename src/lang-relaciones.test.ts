import { describe, expect, it } from 'vitest';
import { enIngles } from '../tests/lang-dom.js';

// FACT-103: los textos de «Relaciones» que seguían en español con «English» elegido.
describe('traducción de «Relaciones»', () => {
  it('títulos, botón de la tabla, entradilla y navegación', () => {
    expect(
      enIngles([
        'Renta y paro por comunidad autónoma',
        'Empleo por sector económico',
        'IPC general de España',
        'Ver tabla de datos',
        'Cómo cambian los precios en España: la variación anual del IPC general, mes a mes.',
        'Páginas',
      ]),
    ).toEqual([
      'Income and unemployment by autonomous community',
      'Employment by economic sector',
      'General CPI for Spain',
      'Show data table',
      'How prices change in Spain: the annual change in the general CPI, month by month.',
      'Pages',
    ]);
  });
  it('los avisos de los datos guardados y de error de cada gráfico', () => {
    expect(
      enIngles([
        '19 territorios, año 2025. Se muestran los últimos datos guardados: datos del 28/12/2026.',
        'Cargando los datos de ocupados por sector…',
        'Mostrando el último dato disponible del 30/12/2026: no se pudo actualizar desde el INE',
        'No se han podido cargar los datos de ocupados por sector. Vuelve a intentarlo más tarde.',
      ]),
    ).toEqual([
      '19 territories, year 2025. Showing the latest saved data: data from 28/12/2026.',
      'Loading the employment by sector data…',
      'Showing the latest available data from 30/12/2026: it could not be updated from the INE',
      'The employment by sector data could not be loaded. Please try again later.',
    ]);
  });
});
