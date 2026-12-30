// Selector de idioma (FACT-100): «Español» (por defecto) y «English». Con English traduce los textos visibles de la página
// (también los que otros scripts añaden después) y con Español devuelve los originales. Los datos del INE
// (data-testid="data-content": fichas y avisos) se traducen también (FACT-106: ninguna pantalla mezcla idiomas) cuando
// se conoce su nombre en inglés; el propio selector no. El atributo lang de <html> sigue al idioma elegido.
(function (document) {
  'use strict';
  // Cargado más de una vez (por el documento y por el script de la página), solo actúa la primera: ni selector, ni hoja,
  // ni escuchas repetidas.
  if (document.__langListo === true) return;
  document.__langListo = true;
  // Traducción por frases enteras (FACT-100): primero el texto exacto (EXACT), después las frases que se arman con datos
  // (RULES) y, al final, los términos sueltos (TERMS: territorios, meses, sectores). Lo que no está en ninguna lista se
  // queda tal cual: nunca se mezclan los dos idiomas dentro de un mismo texto.
  var TERMS = {
    'España': 'Spain', 'Andalucía': 'Andalusia', 'Aragón': 'Aragon', 'Asturias, Principado de': 'Principality of Asturias',
    'Balears': 'Balearic Islands', 'Baleares': 'Balearic Islands', 'Balears, Illes': 'Balearic Islands', 'Illes Balears': 'Balearic Islands',
    'Canarias': 'Canary Islands', 'Castilla y León': 'Castile and Leon', 'Castilla - La Mancha': 'Castile-La Mancha',
    'Castilla-La Mancha': 'Castile-La Mancha', 'Cataluña': 'Catalonia', 'Comunitat Valenciana': 'Valencian Community',
    'Comunidad Valenciana': 'Valencian Community', 'Madrid, Comunidad de': 'Community of Madrid', 'Comunidad de Madrid': 'Community of Madrid',
    'Murcia, Región de': 'Region of Murcia', 'Región de Murcia': 'Region of Murcia', 'Navarra': 'Navarre',
    'Navarra, Comunidad Foral de': 'Navarre', 'Comunidad Foral de Navarra': 'Navarre', 'País Vasco': 'Basque Country',
    'La Rioja': 'Rioja', 'Rioja, La': 'Rioja', 'Rioja': 'Rioja', 'Asturias': 'Asturias', 'Cantabria': 'Cantabria', 'Extremadura': 'Extremadura',
    'Galicia': 'Galicia', 'Madrid': 'Madrid', 'Murcia': 'Murcia', 'Ceuta': 'Ceuta', 'Melilla': 'Melilla', 'Total Nacional': 'Spain', 'Nacional': 'Spain',
    'Agricultura': 'Agriculture', 'Industria': 'Industry', 'Construcción': 'Construction', 'Servicios': 'Services',
    'Hombres': 'Men', 'Mujeres': 'Women', 'Total': 'Total', 'sin dato': 'no data',
    'miles de personas': 'thousands of people', '% del total': '% of the total', 'porcentaje del total': 'percentage of the total'
  };
  var MONTHS = {
    enero: 'January', febrero: 'February', marzo: 'March', abril: 'April', mayo: 'May', junio: 'June', julio: 'July',
    agosto: 'August', septiembre: 'September', octubre: 'October', noviembre: 'November', diciembre: 'December'
  };
  var EXACT = {
    // Cabecera, navegación y pie.
    'IPC frente a salarios': 'CPI versus wages', 'Gráfico': 'Chart', 'Datos': 'Data', 'Fuentes': 'Sources', 'Relaciones': 'Relationships',
    'Portada': 'Home', 'Explorador': 'Explorer', 'Vistas': 'Views', 'Renta y paro': 'Income and unemployment',
    'Paro por trimestre': 'Unemployment by quarter', 'Empleo por sector': 'Employment by sector', 'Pirámide de población': 'Population pyramid',
    'Consulta «serie»': '«Series» query', 'Contrato de las consultas': 'Query contract', 'Fuente:': 'Source:', 'Fuente: INE,': 'Source: INE,',
    'Instituto Nacional de Estadística (INE)': 'National Statistics Institute (INE)', 'Operaciones estadísticas del INE': 'INE statistical operations',
    // IPC frente a salarios: fichas, tabla y anotación.
    'Fuente de los datos': 'Data sources', 'Operación': 'Operation', 'Tabla': 'Table', 'Último dato': 'Latest data point', 'Filtros': 'Filters',
    'Tabla de datos': 'Data table', 'IPC y salarios por año': 'CPI and wages by year', 'Año': 'Year', 'IPC': 'CPI', 'Salarios': 'Wages', 'IPC sube más que': 'CPI outpaces',
    'Datos no disponibles: el INE no responde en este momento.': 'Data not available: the INE is not responding right now.',
    // Variación anual del IPC.
    'Variación anual del IPC general, mes a mes': 'Annual change in the general CPI, month by month',
    'Variación anual del IPC general de España, mes a mes': 'Annual change in the general CPI for Spain, month by month',
    'Variación anual del IPC general de España, por mes': 'Annual change in the general CPI for Spain, by month',
    'Filtros del IPC': 'CPI filters', 'Territorio': 'Territory', 'Periodo': 'Period', 'Todo': 'All', 'Todos': 'All', 'Toda la serie': 'Whole series',
    'Solo hay datos del IPC del total nacional: se muestra España.': 'There is only CPI data for the national total: Spain is shown.',
    'Tramo de fechas': 'Date range', 'Desde': 'From', 'Hasta': 'To', 'Ver todo': 'Show all', 'IPC general': 'General CPI',
    'Cargando los datos del IPC…': 'Loading the CPI data…', 'INE – Índice de Precios de Consumo': 'INE – Consumer Price Index',
    '. Variación anual en %, un punto por mes.': '. Annual change in %, one point per month.',
    'Tabla de datos del gráfico': 'Chart data table', 'Mes': 'Month', 'Variación anual %': 'Annual change %',
    'No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.': 'The CPI data could not be loaded. Please try again later.',
    // Renta y paro (dispersión).
    'Renta neta media por persona y tasa de paro, por comunidad autónoma': 'Average net income per person and unemployment rate, by autonomous community',
    'Un punto por territorio (las 17 comunidades autónomas, Ceuta y Melilla), con el último año que tienen las dos series.':
      'One point per territory (the 17 autonomous communities, Ceuta and Melilla), using the latest year both series cover.',
    'Cargando los datos de renta y paro…': 'Loading the income and unemployment data…',
    'No se han podido cargar los datos de renta y paro. Vuelve a intentarlo más tarde.': 'The income and unemployment data could not be loaded. Please try again later.',
    'Renta neta media por persona (€)': 'Average net income per person (€)', 'Tasa de paro (%)': 'Unemployment rate (%)', 'Territorios': 'Territories',
    'Territorio seleccionado': 'Selected territory', 'Renta neta media por persona': 'Average net income per person',
    'Tasa de paro (media anual)': 'Unemployment rate (annual average)', 'Fuente: INE. Renta neta media por persona:': 'Source: INE. Average net income per person:',
    'Encuesta de Condiciones de Vida (ECV)': 'Living Conditions Survey (ECV)', '. Tasa de paro, media anual:': '. Unemployment rate, annual average:',
    'Encuesta de Población Activa (EPA)': 'Labour Force Survey (EPA)', 'Tabla de renta y paro por territorio': 'Income and unemployment table by territory',
    'Renta y paro por territorio': 'Income and unemployment by territory',
    'Renta neta media por persona y tasa de paro por comunidad autónoma': 'Average net income per person and unemployment rate by autonomous community', 'Filtros de la dispersión': 'Scatter plot filters',
    'Renta: renta neta media por persona (€, ECV del INE)': 'Income: average net income per person (€, INE ECV)',
    'Paro: tasa de paro, media anual (%, EPA del INE)': 'Unemployment: unemployment rate, annual average (%, INE EPA)',
    // Tasa de paro por trimestre (mapa de calor).
    'Tasa de paro por comunidad autónoma, en los últimos 12 trimestres': 'Unemployment rate by autonomous community, over the last 12 quarters',
    'Cargando la tasa de paro…': 'Loading the unemployment rate…', 'Aplicar filtro': 'Apply filter',
    'Celdas de la tasa de paro: usa las flechas para moverte': 'Unemployment rate cells: use the arrow keys to move',
    'Tabla de datos de la tasa de paro': 'Unemployment rate data table',
    'Tasa de paro por comunidad autónoma y trimestre, en %': 'Unemployment rate by autonomous community and quarter, in %',
    'No hay datos de paro en el último trimestre mostrado.': 'There is no unemployment data for the latest quarter shown.',
    'Rango no válido: el inicio es posterior al fin.': 'Invalid range: the start is after the end.',
    'No se han podido cargar los datos de la tasa de paro. Vuelve a intentarlo más tarde.': 'The unemployment rate data could not be loaded. Please try again later.',
    'INE – Encuesta de Población Activa (EPA)': 'INE – Labour Force Survey (EPA)',
    '. Tasa de paro en %, ambos sexos y total de edades, por trimestre.': '. Unemployment rate in %, both sexes and all ages, by quarter.',
    // Ocupados por sector.
    'Ocupados por sector': 'Employed people by sector',
    'Ocupados por sector (agricultura, industria, construcción y servicios), España, por trimestre, en miles de personas o como % del total.':
      'Employed people by sector (agriculture, industry, construction and services), Spain, by quarter, in thousands of people or as % of the total.',
    'Cargando los datos de ocupados por sector…': 'Loading the employment by sector data…',
    'No se han podido cargar los datos de ocupados por sector. Vuelve a intentarlo más tarde.': 'The employment by sector data could not be loaded. Please try again later.',
    'Unidad de los valores': 'Unit of the values', 'Leyenda: sectores': 'Legend: sectors', 'Tramo de trimestres': 'Quarter range',
    'Arrastra sobre el gráfico para elegir un tramo de trimestres, o usa «Desde» y «Hasta».': 'Drag across the chart to choose a range of quarters, or use «From» and «To».',
    'Ver todos los trimestres': 'Show all quarters', '. Ocupados por sector, España, un dato por trimestre.': '. Employed people by sector, Spain, one data point per quarter.',
    'Tabla de ocupados por sector': 'Employment by sector table', 'Trimestre': 'Quarter',
    // Pirámide de población.
    'Población por sexo y edad': 'Population by sex and age', 'Población por grupo de edad y sexo': 'Population by age group and sex', 'Cargando los datos de población…': 'Loading the population data…',
    'No se han podido cargar los datos de población.': 'The population data could not be loaded.', 'Elegir territorio y años': 'Choose territory and years',
    'Año de inicio': 'Start year', 'Año final': 'End year', 'Estadística Continua de Población': 'Continuous Population Statistics',
    'Grupo de edad': 'Age group', 'personas': 'people',
    // Descripción del papel de cada gráfico (lectores de pantalla).
    'gráfico de líneas': 'line chart', 'gráfico de dispersión': 'scatter plot', 'mapa de calor': 'heat map',
    // FACT-106: cabecera, títulos y entradillas de las páginas de cada vista y de «Relaciones».
    'Páginas': 'Pages', 'Filtros aplicados': 'Applied filters', 'IPC general de España': 'General CPI for Spain',
    'Explorador · compara dos indicadores': 'Explorer · compare two indicators',
    'Relaciones · IPC general de España, mes a mes': 'Relationships · General CPI for Spain, month by month',
    'Variación anual del IPC general, mes a mes, por territorio y periodo.': 'Annual change in the general CPI, month by month, by territory and period.',
    'Renta y paro por comunidad autónoma': 'Income and unemployment by autonomous community',
    'Renta neta media por persona frente a la tasa de paro, un punto por territorio.': 'Average net income per person versus the unemployment rate, one point per territory.',
    'Tasa de paro por comunidad y trimestre': 'Unemployment rate by community and quarter',
    'Cuadrícula de calor de la tasa de paro de cada comunidad autónoma, trimestre a trimestre.': 'Heat grid of the unemployment rate in each autonomous community, quarter by quarter.',
    'Cuadrícula de calor del paro': 'Unemployment heat grid', 'Empleo por sector económico': 'Employment by economic sector',
    'Ocupados por sector (agricultura, industria, construcción y servicios), trimestre a trimestre.': 'Employed people by sector (agriculture, industry, construction and services), quarter by quarter.',
    'Áreas apiladas por sector': 'Stacked areas by sector', 'Población por sexo y edad, de un territorio, entre dos años.': 'Population by sex and age, for one territory, between two years.',
    'Cómo cambian los precios en España: la variación anual del IPC general, mes a mes.': 'How prices change in Spain: the annual change in the general CPI, month by month.',
    'Ver tabla de datos': 'Show data table',
    // Explorador.
    'Compara dos indicadores por territorio': 'Compare two indicators by territory', 'Compara dos indicadores del INE por territorio': 'Compare two INE indicators by territory',
    'Indicador A': 'Indicator A', 'Indicador B': 'Indicator B', 'Opciones A': 'Options A', 'Opciones B': 'Options B', 'Ninguno': 'None',
    'Tasa de paro': 'Unemployment rate', 'Renta neta media': 'Average net income', 'Ocupados totales': 'Total employed people', 'Población': 'Population',
    'Más reciente': 'Most recent', 'Indicadores elegidos': 'Chosen indicators', 'Vista': 'View', 'Leyenda': 'Legend',
    'Dispersión por territorio': 'Scatter by territory', 'Líneas en el tiempo': 'Lines over time', 'Datos del gráfico': 'Chart data',
    'fuente no disponible': 'source not available', 'Valores por territorio': 'Values by territory', 'Valores por periodo': 'Values by period',
    'No hay suficientes datos en común para comparar estos indicadores': 'There is not enough data in common to compare these indicators',
    'No se han podido cargar los datos del cruce.': 'The comparison data could not be loaded.',
    'Elige dos indicadores para compararlos.': 'Choose two indicators to compare them.',
    'Elige dos indicadores distintos para compararlos.': 'Choose two different indicators to compare them.',
    // Fichas de fuentes: operaciones, tablas y filtros tal como los nombra el INE.
    'Índice de Precios de Consumo (IPC)': 'Consumer Price Index (CPI)', 'Índice de Precios de Consumo': 'Consumer Price Index',
    'Encuesta Trimestral de Coste Laboral (ETCL)': 'Quarterly Labour Cost Survey (ETCL)', 'Encuesta Trimestral de Coste Laboral': 'Quarterly Labour Cost Survey',
    'Encuesta de Población Activa': 'Labour Force Survey', 'Encuesta de Condiciones de Vida': 'Living Conditions Survey',
    'Índices nacionales: general y de grupos ECOICOP ver.2': 'National indices: general and ECOICOP ver.2 groups',
    'Índices nacionales: general y de grupos ECOICOP': 'National indices: general and ECOICOP groups',
    'Grupos ECOICOP ver.2': 'ECOICOP ver.2 groups', 'Grupos ECOICOP': 'ECOICOP groups', 'Índice general': 'General index',
    'Tipo de dato': 'Data type', 'Índice': 'Index', 'Variación anual': 'Annual change', 'Variación mensual': 'Monthly change',
    'Variación en lo que va de año': 'Year-to-date change', 'Coste laboral por trabajador': 'Labour cost per worker',
    'Coste laboral por trabajador por sectores de actividad': 'Labour cost per worker by activity sector',
    'Coste laboral por trabajador y sectores de actividad': 'Labour cost per worker and activity sector',
    'Coste laboral por trabajador por secciones de la CNAE-09': 'Labour cost per worker by NACE-09 section',
    'Coste laboral por trabajador por divisiones de la CNAE-09': 'Labour cost per worker by NACE-09 division',
    'Coste laboral por trabajador por tamaño del establecimiento y sectores de actividad': 'Labour cost per worker by establishment size and activity sector',
    'Coste laboral por trabajador por tamaño del establecimiento': 'Labour cost per worker by establishment size',
    'comunidad autónoma': 'autonomous community', 'Comunidad autónoma': 'Autonomous community', 'sectores de actividad': 'activity sectors',
    'Sectores de actividad CNAE 2009': 'Activity sectors (NACE 2009)', 'Industria, construcción y servicios': 'Industry, construction and services',
    'Industria, construcción y servicios (excepto actividades de los hogares como empleadores y de organizaciones y organismos extraterritoriales)':
      'Industry, construction and services (except activities of households as employers and of extraterritorial organisations and bodies)',
    'Componentes del coste': 'Cost components', 'Coste salarial total': 'Total wage cost', 'Coste laboral total': 'Total labour cost',
    'Población residente por fecha, sexo y edad (desde 1971)': 'Resident population by date, sex and age (since 1971)',
    'Población residente por fecha, sexo y grupo quinquenal de edad. Total nacional': 'Resident population by date, sex and five-year age group. National total'
  };
  var QUARTERS = { primer: 'first', segundo: 'second', tercer: 'third', cuarto: 'fourth' };
  var FUERZA = { 'débil': 'Weak', moderada: 'Moderate', fuerte: 'Strong' };
  function T(s) { return core(s); }
  var RULES = [
    [/^Entre (\d+) y (\d+), los salarios han (ganado|perdido) un ([\d,.]+) % de poder adquisitivo frente al IPC\.$/, function (m) { return 'Between ' + m[1] + ' and ' + m[2] + ', wages have ' + (m[3] === 'ganado' ? 'gained' : 'lost') + ' ' + m[4] + ' % of purchasing power against the CPI.'; }],
    [/^Los salarios han (ganado|perdido) poder adquisitivo frente al IPC$/, function (m) { return 'Wages have ' + (m[1] === 'ganado' ? 'gained' : 'lost') + ' purchasing power against the CPI'; }],
    [/^(IPC sube más que )?salarios( en|:) (\S+)$/, function (m) { return (m[1] === undefined ? '' : 'CPI outpaces ') + 'wages' + (m[2] === ':' ? ':' : ' in') + ' ' + m[3]; }],
    [/^(IPC frente a salarios|IPC y salarios por año), base 100 en (\d{4})$/, function (m) { return T(m[1]) + ', base 100 in ' + m[2]; }],
    [/^(IPC|Salarios) (\d{4}): ([\d.,]+)$/, function (m) { return T(m[1]) + ' ' + m[2] + ': ' + m[3]; }],
    [/^(\d{4}): IPC ([^;]+); Salarios (.+)$/, function (m) { return m[1] + ': CPI ' + m[2] + '; Wages ' + m[3]; }],
    [/^(\p{L}+)(?: de)? (\d{4})([^\p{L}]*)$/u, mes],
    [/^Máximo: ([^(]+) \(([^)]+)\)$/, function (m) { return 'Peak: ' + m[1] + ' (' + T(m[2]) + ')'; }],
    [/^([+-]?[\d.,]+ %) anual$/, function (m) { return m[1] + ' annual'; }],
    [/^En ([^,]+), la variación anual del IPC general de (.+) fue de (\S+ %)\.$/, function (m) { return 'In ' + T(m[1]) + ', the annual change in the general CPI for ' + T(m[2]) + ' was ' + m[3] + '.'; }],
    [/^En (\d{4}), la relación entre la renta y el paro de las comunidades autónomas es (negativa|positiva): a más renta, (?:menos|más) paro\.$/, function (m) { return 'In ' + m[1] + ', the relationship between income and unemployment across the autonomous communities is ' + (m[2] === 'negativa' ? 'negative: more income, less unemployment.' : 'positive: more income, more unemployment.'); }],
    [/^En (\d{4}), no se ve una relación clara entre la renta y el paro de las comunidades autónomas\.$/, function (m) { return 'In ' + m[1] + ', there is no clear relationship between income and unemployment across the autonomous communities.'; }],
    [/^(\d+) territorios, año (\d{4})(?:\. Se muestran los últimos datos guardados: datos del ([^.]+)\.)?$/, function (m) { return m[1] + ' territories, year ' + m[2] + (m[3] === undefined ? '' : '. Showing the latest saved data: data from ' + m[3] + '.'); }],
    [/^(Renta neta media por persona y tasa de paro por comunidad autónoma|Renta y paro por territorio), (\d{4})$/, function (m) { return T(m[1]) + ', ' + m[2]; }],
    [/^Tasa de paro por comunidad autónoma, del (\S+) al (\S+)$/, function (m) { return 'Unemployment rate by autonomous community, from ' + T(m[1]) + ' to ' + T(m[2]); }],
    [/^Leyenda: de (\S+ %) a (\S+ %)$/, function (m) { return 'Legend: from ' + m[1] + ' to ' + m[2]; }],
    [/^En (T[1-4] \d{4}), el paro es más alto en$/, function (m) { return 'In ' + T(m[1]) + ', unemployment is highest in'; }],
    [/^\(([^)]+)\) y más bajo en$/, function (m) { return '(' + m[1] + ') and lowest in'; }],
    [/^(.+), (\d{4}T[1-4]): (.+)$/, function (m) { return T(m[1]) + ', ' + T(m[2]) + ': ' + T(m[3]); }],
    [/^Dato no disponible en el INE: (.+)\.$/, function (m) { return 'Data not available from the INE: ' + m[1].split('; ').map(hueco).join('; ') + '.'; }],
    [/^T([1-4]) (\d{4})$/, function (m) { return 'Q' + m[1] + ' ' + m[2]; }],
    [/^(\d{4})T([1-4])$/, function (m) { return m[1] + 'Q' + m[2]; }],
    [/^(Desde|Hasta) (\d{4}T[1-4])$/, function (m) { return T(m[1]) + ' ' + T(m[2]); }],
    [/^En el (T[1-4] \d{4}), los servicios concentran el (\S+ %) de los ocupados en (.+)\.$/, function (m) { return 'In ' + T(m[1]) + ', services account for ' + m[2] + ' of employed people in ' + T(m[3]) + '.'; }],
    [/^Ocupados por sector en (.+) por trimestre, en (miles de personas|porcentaje del total), áreas apiladas$/, function (m) { return 'Employed people by sector in ' + T(m[1]) + ' by quarter, in ' + T(m[2]) + ', stacked areas'; }],
    [/^Ocupados por sector y trimestre, (.+) \((miles de personas|% del total)\)$/, function (m) { return 'Employed people by sector and quarter, ' + T(m[1]) + ' (' + T(m[2]) + ')'; }],
    [/^Mostrando el último dato disponible del (.+): no se pudo actualizar desde el INE$/, function (m) { return 'Showing the latest available data from ' + m[1] + ': it could not be updated from the INE'; }],
    [/^Sin conexión: mostrando datos guardados del (.+)\.$/, function (m) { return 'No connection: showing data saved on ' + m[1] + '.'; }],
    [/^Dato nuevo: (\p{L}+) de (\d{4})$/u, function (m) { return MONTHS[m[1]] === undefined ? null : 'New data: ' + MONTHS[m[1]] + ' ' + m[2]; }],
    [/^Dato revisado: (\p{L}+) de (\d{4}), antes ([\d.,]+) %, ahora ([\d.,]+) %$/u, function (m) { return MONTHS[m[1]] === undefined ? null : 'Revised data: ' + MONTHS[m[1]] + ' ' + m[2] + ', previously ' + m[3] + ' %, now ' + m[4] + ' %'; }],
    [/^Se muestran los últimos datos guardados: datos del (.+)\.$/, function (m) { return 'Showing the latest saved data: data from ' + m[1] + '.'; }],
    [/^Grupo(?: de edad)? (\S+)$/, function (m) { return 'Age group ' + m[1]; }],
    [/^(Hombres|Mujeres), (\S+): ([\d.]+) personas$/, function (m) { return T(m[1]) + ', ' + m[2] + ': ' + m[3] + ' people'; }],
    [/^(Hombres|Mujeres) (\d{4})(:?)$/, function (m) { return T(m[1]) + ' ' + m[2] + m[3]; }],
    [/^Población por (sexo y edad|grupo de edad y sexo), (.+), (\d{4}) y (\d{4})$/, function (m) { return T('Población por ' + m[1]) + ', ' + T(m[2]) + ', ' + m[3] + ' and ' + m[4]; }],
    [/^Personas por grupo de edad de 5 años: (\d{4}) en barras y (\d{4}) como contorno\.$/, function (m) { return 'People by 5-year age group: ' + m[1] + ' as bars and ' + m[2] + ' as an outline.'; }],
    [/^Pirámide de población de (.+): (\d{4}) en barras y (\d{4}) como contorno$/, function (m) { return 'Population pyramid of ' + T(m[1]) + ': ' + m[2] + ' as bars and ' + m[3] + ' as an outline'; }],
    [/^En ([^,]+), en (\d{4}) el grupo más poblado es (\S+), frente a (\S+) en (\d{4})\.$/, function (m) { return 'In ' + T(m[1]) + ', the most populated group in ' + m[2] + ' is ' + m[3] + ', compared with ' + m[4] + ' in ' + m[5] + '.'; }],
    [/^En ([^,]+), en (\d{4}) y en (\d{4}) el grupo más poblado es el mismo, (\S+): no cambia\.$/, function (m) { return 'In ' + T(m[1]) + ', the most populated group is the same in ' + m[2] + ' and ' + m[3] + ', ' + m[4] + ': no change.'; }],
    [/^([^:]+): ([\d.]+ €), (\S+ %)$/, function (m) { return T(m[1]) + ': ' + m[2] + ', ' + m[3]; }],
    // FACT-106: títulos de documento, periodos de las fichas, aviso de datos antiguos y textos del Explorador.
    [/^(.+) · ine-explorer$/, function (m) { return todos([m[1]]) && known(m[1]) + ' · ine-explorer'; }],
    [/^(primer|segundo|tercer|cuarto) trimestre (\d{4})$/, function (m) { return QUARTERS[m[1]] + ' quarter ' + m[2]; }],
    [/^Aviso: los datos están desactualizados \(datos antiguos\)\.(?: El último dato publicado es de (.+)\.)?$/, function (m) { return 'Notice: the data is out of date (old data).' + (m[1] === undefined ? '' : ' The latest published data point is from ' + T(m[1]) + '.'); }],
    [/^Proponemos un gráfico de dispersión por territorio: un punto por cada uno de los (\d+) territorios en común, con los datos de (.+)\.$/, function (m) { return 'We suggest a scatter plot by territory: one point for each of the ' + m[1] + ' territories in common, with data from ' + T(m[2]) + '.'; }],
    [/^Proponemos líneas comparadas en el tiempo: una línea por indicador sobre los (\d+) periodos en común, de (.+) a (.+)\.$/, function (m) { return 'We suggest lines compared over time: one line per indicator over the ' + m[1] + ' periods in common, from ' + T(m[2]) + ' to ' + T(m[3]) + '.'; }],
    [/^Relación (positiva|negativa) (débil|moderada|fuerte) \((.*)$/, function (m) { return FUERZA[m[2]] + (m[1] === 'positiva' ? ' positive' : ' negative') + ' relationship (' + (m[3] === '' ? '' : T(m[3])); }],
    [/^(.*)\): a más (.+) suele corresponder (más|menos) (.+)\. Correlación no es causalidad\.$/, relacion],
    [/^(Dispersión por territorio): (.+) frente a (.+)$/, function (m) { return todos([m[2], m[3]]) && T(m[1]) + ': ' + T(m[2]) + ' versus ' + T(m[3]); }],
    [/^Líneas comparadas en el tiempo: (.+?) y (.+?)(, cada una a su escala)?$/, function (m) { return todos([m[1], m[2]]) && 'Lines compared over time: ' + T(m[1]) + ' and ' + T(m[2]) + (m[3] === undefined ? '' : ', each on its own scale'); }],
    [/^INE – (.+) \((https?:\/\/[^\s)]+)\)$/, function (m) { return todos([m[1]]) && 'INE – ' + T(m[1]) + ' (' + m[2] + ')'; }],
    [/^([^:;]+): ([^;]+?) ([−+-]?[\d.,]+); ([^;]+?) ([−+-]?[\d.,]+)$/, function (m) { return todos([m[1], m[2], m[4]]) && T(m[1]) + ': ' + T(m[2]) + ' ' + m[3] + '; ' + T(m[4]) + ' ' + m[5]; }],
    [/^([^:;]+): ([−+-]?[\d.,]+); ([−+-]?[\d.,]+)$/, function (m) { return todos([m[1]]) && T(m[1]) + ': ' + m[2] + '; ' + m[3]; }],
    [/^(.+) y (.+)$/, lista],
    // Lo que el INE nombra «Variable: valor» o «parte, parte»: solo si se conocen todas las partes.
    [/^([^:]+): (.+)$/, function (m) { return todos([m[1], m[2]]) && T(m[1]) + ': ' + T(m[2]); }],
    [/^[^,]+(?:, [^,]+)+$/, function (m) { var p = m[0].split(', '); return todos(p) && p.map(T).join(', '); }]
  ];

  /** ¿Se conoce la traducción de cada parte? (las que no llevan letras, como cifras, valen tal cual); null si no. */
  function todos(partes) {
    return partes.every(function (p) { return !/\p{L}/u.test(p) || known(p) !== undefined; }) || null;
  }

  /** Nombre de un indicador en mitad de frase («tasa de paro»): el de su forma con mayúscula, en minúscula salvo siglas. */
  function enFrase(nombre) {
    var en = known(nombre.charAt(0).toUpperCase() + nombre.slice(1));
    if (en === undefined) return undefined;
    return /^[A-Z][a-z]/.test(en) ? en.charAt(0).toLowerCase() + en.slice(1) : en;
  }

  /** «…): a más X suele corresponder más|menos Y. Correlación no es causalidad.» del Explorador. */
  function relacion(m) {
    var a = enFrase(m[2]);
    var b = enFrase(m[4]);
    if (a === undefined || b === undefined) return null;
    return (m[1] === '' ? '' : T(m[1])) + '): higher ' + a + ' tends to go with ' + (m[3] === 'más' ? 'higher ' : 'lower ') + b + '. Correlation is not causation.';
  }

  /** Mes y año («octubre 2026», «agosto de 2026: 2,1 %») con el resto sin letras; null si la palabra no es un mes. */
  function mes(m) {
    var en = MONTHS[m[1]];
    return en === undefined ? null : en + ' ' + m[2] + m[3];
  }

  /** Un territorio con sus trimestres sin dato: «Madrid (T4 2026, T1 2025)». */
  function hueco(item) {
    var m = /^(.+) \(([^)]+)\)$/.exec(item);
    return m === null ? T(item) : T(m[1]) + ' (' + m[2].split(', ').map(T).join(', ') + ')';
  }

  /** Lista de territorios «A, B y C»: solo si cada uno es un término conocido (si no, null). */
  function lista(m) {
    var partes = m[0].split(', ');
    var ultimo = partes.pop();
    var cortes = ultimo.split(' y ');
    for (var i = 1; i < cortes.length; i++) {
      var todos = partes.concat([cortes.slice(0, i).join(' y '), cortes.slice(i).join(' y ')]);
      if (todos.every(function (t) { return TERMS[t] !== undefined; })) return todos.map(T).slice(0, -1).join(', ') + ' and ' + T(todos[todos.length - 1]);
    }
    return null;
  }

  function exact(text) {
    var en = EXACT[text];
    return en === undefined ? TERMS[text] : en;
  }

  function rule(text) {
    for (var i = 0; i < RULES.length; i++) {
      var m = RULES[i][0].exec(text);
      var en = m === null ? null : RULES[i][1](m);
      if (en !== null) return en;
    }
    return undefined;
  }

  /** Traducción conocida de un texto sin espacios en los extremos; undefined si no se conoce. */
  function known(text) {
    var en = exact(text);
    return en === undefined ? rule(text) : en;
  }

  /** Traducción de un texto sin espacios en los extremos; el texto tal cual si no se conoce. */
  function core(text) {
    var en = known(text);
    return en === undefined ? text : en;
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1 };
  var ATTRS = ['aria-label', 'title', 'placeholder', 'alt', 'aria-roledescription'];
  var records = new Map();
  var observer = null;

  function translate(text) {
    var lead = /^\s*/.exec(text)[0];
    var body = text.trim();
    if (!/\p{L}/u.test(body)) return text;
    return lead + core(body) + text.slice(lead.length + body.length);
  }

  function excluded(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    return el === null || !!SKIP[el.tagName.toUpperCase()] || el.closest('.lang-selector') !== null;
  }

  function put(node, key, value) {
    var rec = records.get(node) || {};
    rec[key] = rec[key] || { orig: value, shown: value };
    records.set(node, rec);
    return rec[key];
  }

  function doText(node) {
    var rec = records.get(node);
    if (rec && rec.t && rec.t.shown === node.nodeValue) return;
    var out = translate(node.nodeValue);
    if (out === node.nodeValue) return;
    records.delete(node);
    var r = put(node, 't', node.nodeValue);
    r.shown = out;
    node.nodeValue = out;
  }

  function doAttr(el, name) {
    var v = el.getAttribute(name);
    if (v === null) return;
    var rec = records.get(el);
    if (rec && rec[name] && rec[name].shown === v) return;
    var out = translate(v);
    if (out === v) return;
    if (rec) delete rec[name];
    var r = put(el, name, v);
    r.shown = out;
    el.setAttribute(name, out);
  }

  function doTree(root) {
    if (root.nodeType === 3) {
      if (!excluded(root)) doText(root);
      return;
    }
    if (root.nodeType !== 1 || excluded(root)) return;
    ATTRS.forEach(function (a) { doAttr(root, a); });
    for (var c = root.firstChild; c !== null; c = c.nextSibling) doTree(c);
  }

  function onMutations(list) {
    list.forEach(function (m) {
      if (m.type === 'characterData') { if (!excluded(m.target)) doText(m.target); }
      else if (m.type === 'attributes') { if (!excluded(m.target)) doAttr(m.target, m.attributeName); }
      else m.addedNodes.forEach(doTree);
    });
  }

  function restore() {
    records.forEach(function (rec, node) {
      if (rec.t && node.nodeValue === rec.t.shown) node.nodeValue = rec.t.orig;
      ATTRS.forEach(function (a) { if (rec[a] && node.getAttribute && node.getAttribute(a) === rec[a].shown) node.setAttribute(a, rec[a].orig); });
    });
    records.clear();
  }

  // Indicador del idioma activo («es» o «en»), oculto a la vista, dentro del selector (que no se traduce).
  function indicador(lang) {
    var grupo = document.querySelector('.lang-selector');
    if (grupo === null) return;
    var el = grupo.querySelector('[data-testid="active-language"]');
    if (el === null) {
      el = document.createElement('span');
      el.setAttribute('data-testid', 'active-language');
      el.className = 'lang-activo';
      grupo.appendChild(el);
    }
    el.textContent = lang;
  }

  function setLang(lang) {
    var root = document.documentElement;
    if (observer !== null) { observer.disconnect(); observer = null; }
    restore();
    root.setAttribute('lang', lang);
    if (lang === 'en') {
      doTree(root);
      observer = new MutationObserver(onMutations);
      observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }
    indicador(lang);
    document.querySelectorAll('.lang-selector [data-lang]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
    });
  }

  // El contenido principal lleva la marca page-content. Si <main> ya tiene otra marca (la de «Relaciones»), la lleva
  // una caja nueva que envuelve todo su contenido.
  function marcarContenido(main) {
    if (!main.hasAttribute('data-testid')) { main.setAttribute('data-testid', 'page-content'); return; }
    var caja = document.createElement('div');
    caja.setAttribute('data-testid', 'page-content');
    while (main.firstChild !== null) caja.appendChild(main.firstChild);
    main.appendChild(caja);
  }

  // La portada no lleva el selector en su documento (su presupuesto de bytes no deja sitio): lo añade este script, junto con
  // las marcas de prueba de su contenido principal y de los datos del INE (fichas y avisos), que no se traducen.
  function prepararPortada() {
    var header = document.querySelector('header.site-header');
    if (header !== null && header.querySelector('.lang-selector') === null) {
      header.insertAdjacentHTML('beforeend', '<div class="lang-selector" data-testid="lang-selector" role="group" aria-label="Idioma / Language">' +
        '<button type="button" data-lang="es" data-testid="lang-option-es" lang="es" aria-pressed="true">Español</button>' +
        '<button type="button" data-lang="en" data-testid="lang-option-en" lang="en" aria-pressed="false">English</button></div>');
      header.setAttribute('data-testid', 'site-header');
    }
    var main = document.querySelector('main');
    if (main !== null && document.querySelector('[data-testid="page-content"]') === null) marcarContenido(main);
    document.querySelectorAll('.source dd, .notice-stale').forEach(function (el) { el.setAttribute('data-testid', 'data-content'); });
  }
  prepararPortada();

  // Su hoja va aparte (adoptada por el documento cuando el navegador lo permite): no se mezcla con las hojas de la página.
  var css = '.lang-activo{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
    '.lang-selector{display:flex;gap:var(--space-1);flex:0 0 auto;margin-left:auto}' +
    '.lang-selector button{font:inherit;color:var(--color-text);background:var(--color-surface);border:1px solid var(--color-border);border-radius:8px;padding:var(--space-1) var(--space-2);min-height:2rem;cursor:pointer}' +
    '.lang-selector button[aria-pressed="true"]{background:var(--color-accent);color:var(--color-bg);font-weight:700}';
  try {
    var hoja = new CSSStyleSheet();
    hoja.replaceSync(css);
    document.adoptedStyleSheets = document.adoptedStyleSheets.concat([hoja]);
  } catch {
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }
  // El idioma viaja en la dirección (?lang=en|es), junto a los filtros, el territorio y el periodo, que se conservan.
  // Sin idioma (o con uno desconocido) la página está en español.
  function idiomaDeUrl() {
    return new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'es';
  }
  function guardarIdioma(lang) {
    if (idiomaDeUrl() === lang) return;
    var p = new URLSearchParams(location.search);
    p.set('lang', lang);
    try { history.pushState(null, '', location.pathname + '?' + p.toString() + location.hash); } catch { /* documento sin dirección propia */ }
  }
  // FACT-106: el idioma elegido se recuerda en el navegador (localStorage) para las páginas que se abren sin ?lang
  // (enlaces de la cabecera, recargas, la app sin conexión). La dirección manda sobre lo guardado. Sin almacenamiento,
  // la página se comporta igual que antes.
  var CLAVE = 'ine-idioma';
  function leerGuardado() {
    try { return localStorage.getItem(CLAVE); } catch { return null; }
  }
  function guardarPreferencia(lang) {
    try { localStorage.setItem(CLAVE, lang); } catch { /* sin almacenamiento */ }
  }
  // Una entrada del historial abierta con «English» guardado ya lleva lang=en en la dirección (se pone al abrirla), así
  // que una recarga o un «atrás»/«adelante» a una dirección sin idioma vuelve a una entrada que estaba en español (el
  // historial de las vistas recarga la página al volver): ahí no manda lo guardado.
  function vuelveAEntrada() {
    var n = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : undefined;
    return n !== undefined && (n.type === 'reload' || n.type === 'back_forward');
  }
  function idiomaInicial() {
    var deUrl = new URLSearchParams(location.search).get('lang');
    if (deUrl === 'en' || deUrl === 'es') { guardarPreferencia(deUrl); return deUrl; }
    if (leerGuardado() !== 'en' || vuelveAEntrada()) return 'es';
    var p = new URLSearchParams(location.search);
    p.set('lang', 'en');
    try { history.replaceState(history.state, '', location.pathname + '?' + p.toString() + location.hash); } catch { /* documento sin dirección propia */ }
    return 'en';
  }
  document.querySelectorAll('.lang-selector [data-lang]').forEach(function (b) {
    b.addEventListener('click', function () {
      var lang = b.getAttribute('data-lang');
      guardarPreferencia(lang);
      guardarIdioma(lang);
      setLang(lang);
    });
  });
  addEventListener('popstate', function () { setLang(idiomaDeUrl()); });
  setLang(idiomaInicial());
})(document);
