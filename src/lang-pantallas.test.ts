import { describe, expect, it } from 'vitest';
import { enIngles } from '../tests/lang-dom.js';

// FACT-106 (REQ-I18N-4): textos de las pantallas que salían en español con «English»: títulos y entradillas de las
// vistas, el Explorador y las fichas de fuentes de la portada (nombres del INE y periodos).

const EXPLORADOR: ReadonlyArray<readonly [string, string]> = [
  ['Compara dos indicadores por territorio', 'Compare two indicators by territory'],
  ['Indicador A', 'Indicator A'],
  ['Tasa de paro', 'Unemployment rate'],
  ['Más reciente', 'Most recent'],
  ['Indicadores elegidos', 'Chosen indicators'],
  ['Líneas en el tiempo', 'Lines over time'],
  ['Proponemos un gráfico de dispersión por territorio: un punto por cada uno de los 19 territorios en común, con los datos de 2022.', 'We suggest a scatter plot by territory: one point for each of the 19 territories in common, using data from 2022.'],
  ['Proponemos líneas comparadas en el tiempo: una línea por indicador sobre los 3 periodos en común, de 2024 a 2026.', 'We suggest lines compared over time: one line per indicator over the 3 periods in common, from 2024 to 2026.'],
  ['Dispersión por territorio: Tasa de paro frente a Renta neta media', 'Scatter plot by territory: Unemployment rate versus Average net income'],
  ['Líneas comparadas en el tiempo: IPC y Ocupados totales, cada una a su escala', 'Lines compared over time: CPI and Total employed people, each on its own scale'],
  ['Líneas comparadas en el tiempo: IPC y Ocupados totales', 'Lines compared over time: CPI and Total employed people'],
  ['INE – Encuesta de Población Activa (https://www.ine.es/jaxiT3/Tabla.htm?t=65334)', 'INE – Labour Force Survey (https://www.ine.es/jaxiT3/Tabla.htm?t=65334)'],
  ['INE – Índice de Precios de Consumo (https://www.ine.es/jaxiT3/Tabla.htm?t=76125)', 'INE – Consumer Price Index (https://www.ine.es/jaxiT3/Tabla.htm?t=76125)'],
  ['Castilla - La Mancha: Tasa de paro 12,5; Renta neta media 13600', 'Castile-La Mancha: Unemployment rate 12.5; Average net income 13,600'],
  ['Rioja, La: 21,5; 18100', 'Rioja: 21.5; 18,100'],
  ['Valores por territorio', 'Values by territory'],
];

const FICHAS: ReadonlyArray<readonly [string, string]> = [
  ['Índice de Precios de Consumo (IPC)', 'Consumer Price Index (CPI)'],
  ['Índices nacionales: general y de grupos ECOICOP ver.2', 'National indices: general and ECOICOP ver.2 groups'],
  ['Grupos ECOICOP ver.2: Índice general', 'ECOICOP ver.2 groups: General index'],
  ['Tipo de dato: Índice', 'Data type: Index'],
  ['octubre 2026', 'October 2026'],
  ['Encuesta Trimestral de Coste Laboral (ETCL)', 'Quarterly Labour Cost Survey (ETCL)'],
  ['Coste laboral por trabajador, comunidad autónoma, sectores de actividad', 'Labour cost per worker, autonomous community, activity sectors'],
  ['Coste laboral por trabajador por sectores de actividad', 'Labour cost per worker by activity sector'],
  ['Sectores de actividad CNAE 2009: Industria, construcción y servicios (excepto actividades de los hogares como empleadores y de organizaciones y organismos extraterritoriales)', 'Activity sectors (NACE 2009): Industry, construction and services (except activities of households as employers and of extraterritorial organisations and bodies)'],
  ['Componentes del coste: Coste salarial total', 'Cost components: Total wage cost'],
  ['tercer trimestre 2026', 'third quarter 2026'],
  ['primer trimestre 2025', 'first quarter 2025'],
  ['cuarto trimestre 2024', 'fourth quarter 2024'],
  ['segundo trimestre 2026', 'second quarter 2026'],
];

describe('títulos y entradillas de las vistas', () => {
  it('traduce el título del documento, el titular y la entradilla de cada vista', () => {
    expect(
      enIngles([
        'Tasa de paro por comunidad y trimestre · ine-explorer',
        'Tasa de paro por comunidad y trimestre',
        'Cuadrícula de calor de la tasa de paro de cada comunidad autónoma, trimestre a trimestre.',
        'Cuadrícula de calor del paro',
        'IPC general de España · ine-explorer',
        'Variación anual del IPC general, mes a mes, por territorio y periodo.',
        'Renta neta media por persona frente a la tasa de paro, un punto por territorio.',
        'Áreas apiladas por sector',
        'Población por sexo y edad, de un territorio, entre dos años.',
        'Explorador · compara dos indicadores',
        'Relaciones · IPC general de España, mes a mes',
        'Páginas',
      ]),
    ).toEqual([
      'Unemployment rate by community and quarter · ine-explorer',
      'Unemployment rate by community and quarter',
      'Heat grid of the unemployment rate in each autonomous community, quarter by quarter.',
      'Unemployment heat grid',
      'General CPI for Spain · ine-explorer',
      'Annual change in the general CPI, month by month, by territory and period.',
      'Average net income per person versus the unemployment rate, one point per territory.',
      'Stacked areas by sector',
      'Population by sex and age, for one territory, between two years.',
      'Explorer · compare two indicators',
      'Relationships · General CPI for Spain, month by month',
      'Pages',
    ]);
  });

  it('un título desconocido se queda entero como está', () => {
    expect(enIngles(['Algo nuevo · ine-explorer'])).toEqual(['Algo nuevo · ine-explorer']);
  });
});

describe('Explorador', () => {
  it('traduce selectores, atajos, propuestas, ejes y fuentes', () => {
    expect(enIngles(EXPLORADOR.map(([es]) => es))).toEqual(EXPLORADOR.map(([, en]) => en));
  });

  it('traduce la frase de la relación, entera o partida alrededor de r', () => {
    expect(
      enIngles([
        'Relación positiva fuerte (',
        '): a más tasa de paro suele corresponder más renta neta media. Correlación no es causalidad.',
        'Relación negativa débil (r = −0,12): a más IPC suele corresponder menos ocupados totales. Correlación no es causalidad.',
        'Relación positiva moderada (r = 0,50): a más población suele corresponder más renta neta media. Correlación no es causalidad.',
      ]),
    ).toEqual([
      'Positive strong relationship (',
      '): the higher the unemployment rate, the higher the average net income tends to be. Correlation is not causation.',
      'Negative weak relationship (r = −0.12): the higher the CPI, the lower the total employed people tends to be. Correlation is not causation.',
      'Positive moderate relationship (r = 0.50): the higher the population, the higher the average net income tends to be. Correlation is not causation.',
    ]);
  });

  it('con un indicador o una fuente desconocidos no traduce a medias', () => {
    const textos = [
      '): a más foo suele corresponder más renta neta media. Correlación no es causalidad.',
      '): a más tasa de paro suele corresponder más foo. Correlación no es causalidad.',
      'Dispersión por territorio: Foo frente a Renta neta media',
      'Líneas comparadas en el tiempo: IPC y Foo',
      'INE – Otra encuesta (https://www.ine.es/x)',
      'Lugar raro: Tasa de paro 1; Renta neta media 2',
      'Lugar raro: 1; 2',
    ];
    expect(enIngles(textos)).toEqual(textos);
  });
});

describe('fichas de fuentes de la portada', () => {
  it('traduce operación, tabla, filtros y periodo tal como llegan del INE', () => {
    expect(enIngles(FICHAS.map(([es]) => es))).toEqual(FICHAS.map(([, en]) => en));
  });

  it('un nombre del INE con alguna parte desconocida se queda entero como llega', () => {
    const textos = ['Tipo de dato: Otro valor', 'Coste laboral por trabajador, otra cosa', 'quinto trimestre 2026'];
    expect(enIngles(textos)).toEqual(textos);
  });

  it('traduce el aviso de datos antiguos, con y sin el último dato publicado', () => {
    expect(
      enIngles([
        'Aviso: los datos están desactualizados (datos antiguos).',
        'Aviso: los datos están desactualizados (datos antiguos). El último dato publicado es de tercer trimestre 2026.',
      ]),
    ).toEqual([
      'Notice: the data is out of date (old data).',
      'Notice: the data is out of date (old data). The latest published data point is from third quarter 2026.',
    ]);
  });
});
