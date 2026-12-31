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
    'Fuente de los datos': 'Data sources', 'Operación': 'Operation', 'Tabla': 'Table', 'Último dato': 'Latest data point', 'Actualización': 'Updated', 'Filtros': 'Filters',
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
    // Explorador (FACT-105).
    'Compara dos indicadores por territorio': 'Compare two indicators by territory', 'Explorador · compara dos indicadores': 'Explorer · compare two indicators',
    'Páginas': 'Pages', 'Vista': 'View', 'Dispersión por territorio': 'Scatter plot by territory', 'Líneas en el tiempo': 'Lines over time',
    'Más reciente': 'Most recent', 'Cargando los datos del cruce…': 'Loading the cross data…',
    'No hay suficientes datos en común para comparar estos indicadores': 'There is not enough data in common to compare these indicators',
    'No se han podido cargar los datos del cruce.': 'The cross data could not be loaded.',
    'Elige dos indicadores para compararlos.': 'Choose two indicators to compare them.',
    'Elige dos indicadores distintos para compararlos.': 'Choose two different indicators to compare them.',
    'Datos del gráfico': 'Chart data', 'fuente no disponible': 'source not available',
    'Compara dos indicadores del INE por territorio': 'Compare two INE indicators by territory',
    'Encuesta Trimestral de Coste Laboral': 'Quarterly Labour Cost Survey', 'Encuesta de Condiciones de Vida': 'Living Conditions Survey',
    'Encuesta de Población Activa': 'Labour Force Survey',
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
    'Dispersión por territorio': 'Scatter plot by territory', 'Líneas en el tiempo': 'Lines over time', 'Datos del gráfico': 'Chart data',
    'fuente no disponible': 'source not available', 'Valores por territorio': 'Values by territory', 'Valores por periodo': 'Values by period',
    'No hay suficientes datos en común para comparar estos indicadores': 'There is not enough data in common to compare these indicators',
    'No se han podido cargar los datos del cruce.': 'The cross data could not be loaded.',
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
  var INDICADORES = ['IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población'];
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
    [/^Sin conexión: mostrando datos guardados del ([^.]+)(\.?)$/, function (m) { return 'No connection: showing data saved on ' + m[1] + m[2]; }],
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
    [/^Líneas comparadas en el tiempo: (.+) y (.+?)(, cada una a su escala)?$/, function (m) { return indicadores(m[1], m[2], function (a, b) { return 'Lines compared over time: ' + a + ' and ' + b + (m[3] === undefined ? '' : ', each on its own scale'); }); }],
    [/^Dispersión por territorio: (.+) frente a (.+)$/, function (m) { return indicadores(m[1], m[2], function (a, b) { return 'Scatter plot by territory: ' + a + ' versus ' + b; }); }],
    [/^Relación (positiva|negativa) (débil|moderada|fuerte) \((r = [^)]+)\)(: a más .+)$/, function (m) { var c = conclusion(m[4]); return c === null ? null : relacion(m[1], m[2]) + ' (' + m[3] + ')' + c; }],
    [/^Relación (positiva|negativa) (débil|moderada|fuerte) \($/, function (m) { return relacion(m[1], m[2]) + ' ('; }],
    [/^\)(: a más .+)$/, function (m) { var c = conclusion(m[1]); return c === null ? null : ')' + c; }],
    [/^Opciones ([AB])$/, function (m) { return 'Options ' + m[1]; }],
    [/^Valores por (territorio|periodo)$/, function (m) { return 'Values by ' + (m[1] === 'periodo' ? 'period' : 'territory'); }],
    // Detalle de un punto de los gráficos del Explorador: «2025: IPC 2,7; Ocupados totales 22911,8».
    [/^([^:;]+): (\D+?) ([\u2212-]?[\d.,]+); (\D+?) ([\u2212-]?[\d.,]+)$/, function (m) { return todos([m[1]]) && indicadores(m[2], m[4], function (a, b) { return T(m[1]) + ': ' + a + ' ' + m[3] + '; ' + b + ' ' + m[5]; }); }],
    [/^INE – (.+?) \((https?:\/\/\S+)\)$/, function (m) { var n = T(m[1]); return n === m[1] ? null : 'INE – ' + n + ' (' + m[2] + ')'; }],
    [/^Proponemos un gráfico de dispersión por territorio: un punto por cada uno de los (\d+) territorios en común, con los datos de (.+)\.$/, function (m) { return 'We suggest a scatter plot by territory: one point for each of the ' + m[1] + ' territories in common, using data from ' + T(m[2]) + '.'; }],
    [/^Proponemos líneas comparadas en el tiempo: una línea por indicador sobre los (\d+) periodos en común, de (.+) a (.+)\.$/, function (m) { return 'We suggest lines compared over time: one line per indicator over the ' + m[1] + ' periods in common, from ' + T(m[2]) + ' to ' + T(m[3]) + '.'; }],
    // FACT-106: títulos de documento, periodos de las fichas, aviso de datos antiguos y textos del Explorador.
    [/^(.+) · ine-explorer$/, function (m) { return todos([m[1]]) && known(m[1]) + ' · ine-explorer'; }],
    [/^(primer|segundo|tercer|cuarto) trimestre (\d{4})$/, function (m) { return QUARTERS[m[1]] + ' quarter ' + m[2]; }],
    [/^Aviso: los datos están desactualizados \(datos antiguos\)\.(?: El último dato publicado es de (.+)\.)?$/, function (m) { return 'Notice: the data is out of date (old data).' + (m[1] === undefined ? '' : ' The latest published data point is from ' + T(m[1]) + '.'); }],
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

  /** Traduce dos nombres de indicador (con o sin mayúscula inicial) y arma la frase; null si alguno no es un indicador conocido. */
  function indicadores(a, b, arma) {
    var x = indicador1(a);
    var y = indicador1(b);
    return x === undefined || y === undefined ? null : arma(x, y);
  }

  function enFrase(nombre) { return nombre === 'CPI' ? nombre : nombre.charAt(0).toLowerCase() + nombre.slice(1); }

  function relacion(sentido, fuerza) {
    return (sentido === 'positiva' ? 'Positive' : 'Negative') + ' ' + { débil: 'weak', moderada: 'moderate', fuerte: 'strong' }[fuerza] + ' relationship';
  }

  /** «: a más A suele corresponder más|menos B. Correlación no es causalidad.»; null si no es de dos indicadores conocidos. */
  function conclusion(texto) {
    var m = /^: a más (.+) suele corresponder (más|menos) (.+)\. Correlación no es causalidad\.$/.exec(texto);
    if (m === null) return null;
    return indicadores(m[1], m[3], function (a, b) { return ': the higher the ' + enFrase(a) + ', the ' + (m[2] === 'más' ? 'higher' : 'lower') + ' the ' + enFrase(b) + ' tends to be. Correlation is not causation.'; });
  }

  function indicador1(nombre) {
    var inicial = nombre.charAt(0).toUpperCase() + nombre.slice(1);
    return INDICADORES.indexOf(inicial) < 0 ? undefined : EXACT[inicial];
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

  // Fechas (FACT-108): el texto de origen está en español («marzo 2024», «19/12/2026»). En español los periodos mensuales
  // llevan «de» («marzo de 2024») y las fechas completas siguen día/mes/año; en inglés «March 2024» y mes/día/año.
  var MES_RE = new RegExp('(^|[^\\p{L}])(' + Object.keys(MONTHS).join('|') + ')(?: de)? (\\d{4})(?!\\d)', 'giu');
  var DMY_RE = /(^|[^\d/])(\d{1,2})\/(\d{1,2})\/(\d{4})(?![\d/])/g;
  function fechas(text, lang) {
    if (lang === 'en') {
      return text.replace(MES_RE, function (all, pre, m, y) { return pre + MONTHS[m.toLowerCase()] + ' ' + y; })
        .replace(DMY_RE, function (all, pre, d, m, y) { return pre + m + '/' + d + '/' + y; });
    }
    return text.replace(MES_RE, function (all, pre, m, y) { return pre + m + ' de ' + y; });
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1 };
  var ATTRS = ['aria-label', 'title', 'placeholder', 'alt', 'aria-roledescription'];
  var records = new Map();
  var observer = null;

  // Formato de los números (FACT-107). Las páginas escriben los números a la española; con «Español» se les añade el punto
  // de miles (y el espacio antes de %), con «English» pasan a coma de miles, punto decimal y % pegado.
  // Cada cifra candidata (sin letra, dígito, punto ni coma delante) se reconoce por su comienzo: miles con punto y decimales
  // opcionales, o un decimal con coma; un entero solo si le sigue %. El resto de la cifra y lo que siga se dejan como están.
  var CIFRA = /(?<![\p{L}\d.,])\d[\d.,]*(?:[ \u00a0\u202f]?%)?/gu;
  var PCT = /[ \u00a0\u202f]?%$/;
  var MILES_ES = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?(?!\d)/;
  var DECIMAL_ES = /^\d+,\d+/;
  var NUM_ES = /(?<![\p{L}\d.,])(\d+)(,\d+)?(?:[ \u00a0\u202f]?(%))?(?![\d,])/gu;
  /** Agrupa las cifras de un entero de tres en tres con el separador dado. */
  function agrupa(entero, sep) {
    var out = '';
    for (var i = 0; i < entero.length; i++) out += (i > 0 && (entero.length - i) % 3 === 0 ? sep : '') + entero[i];
    return out;
  }
  function enIngles(n, pct) {
    var partes = n.split(',');
    return agrupa(partes[0].replace(/\./g, ''), ',') + (partes.length > 1 ? '.' + partes[1] : '') + (pct ? '%' : '');
  }
  function cifraEn(m) {
    var cuerpo = m.replace(PCT, '');
    var pct = cuerpo !== m;
    var p = MILES_ES.exec(cuerpo) || DECIMAL_ES.exec(cuerpo);
    if (p === null) return pct && /^\d+$/.test(cuerpo) ? enIngles(cuerpo, true) : m;
    return p[0].length === cuerpo.length ? enIngles(cuerpo, pct) : enIngles(p[0], false) + m.slice(p[0].length);
  }
  function numerosEn(text) {
    return text.replace(CIFRA, cifraEn);
  }
  // Antes, las cifras que algunas vistas escriben a su manera pasan a la española: el punto decimal («18.87 %», «3.2») a coma,
  // los enteros de 5 o más cifras («13079») y los agrupados con espacios ante «€» («10 100 €») llevan punto de miles. No se
  // tocan años, fechas (27.11.2026, 2018-08), códigos pegados a letras (IPC290751, ver.2) ni identificadores (t=76125).
  var SIN_ANTES = '(?<![\\p{L}\\d.,=/:#_?&]|\\d-)';
  var DEC_PUNTO = new RegExp(SIN_ANTES + '(\\d+)\\.(\\d{1,2}|\\d{4,})(?![\\d\\p{L}]|[.,]\\d)', 'gu');
  var ENTERO = new RegExp(SIN_ANTES + '(\\d{5,})(?![\\d\\p{L}]|[.,]\\d)', 'gu');
  var EUROS = /(?<![\p{L}\d.,])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?=[ \u00a0\u202f]?€)/gu;
  function canonico(text) {
    return text.replace(EUROS, function (m) { return m.replace(/[ \u00a0\u202f]/g, '.'); })
      .replace(DEC_PUNTO, function (m, ent, dec) { return ent + ',' + dec; })
      .replace(ENTERO, function (m) { return agrupa(m, '.'); });
  }
  function numerosEs(text) {
    return canonico(text).replace(NUM_ES, function (m, ent, dec, pct) {
      if (dec === undefined && pct === undefined) return m;
      return agrupa(ent, '.') + (dec === undefined ? '' : dec) + (pct === undefined ? '' : ' %');
    });
  }
  var idioma = 'es';

  function translate(text, soloNumeros) {
    var lead = /^\s*/.exec(text)[0];
    var body = text.trim();
    var out = idioma === 'en' && soloNumeros !== true && /\p{L}/u.test(body) ? core(body) : body;
    out = numerosEs(fechas(out, idioma));
    if (idioma === 'en') out = numerosEn(out);
    return lead + out + text.slice(lead.length + body.length);
  }

  // 0: se traduce todo; 1: solo se escriben los números y las fechas al modo del idioma (datos del INE y aviso de datos
  // antiguos); 2: no se toca (selector de idioma, scripts).
  function modo(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    return el === null || !!SKIP[el.tagName.toUpperCase()] || el.closest('.lang-selector') !== null ? 2 : 0;
  }

  function excluded(node) { return modo(node) === 2; }

  function put(node, key, value) {
    var rec = records.get(node) || {};
    rec[key] = rec[key] || { orig: value, shown: value };
    records.set(node, rec);
    return rec[key];
  }

  function doText(node) {
    var rec = records.get(node);
    if (rec && rec.t && rec.t.shown === node.nodeValue) return;
    var out = translate(node.nodeValue, modo(node) === 1);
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
    var out = translate(v, modo(el) === 1);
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

  var OPCIONES = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS };

  function onMutations(list) {
    list.forEach(function (m) {
      if (m.type === 'characterData') { if (!excluded(m.target)) doText(m.target); }
      else if (m.type === 'attributes') { if (!excluded(m.target)) doAttr(m.target, m.attributeName); }
      else m.addedNodes.forEach(doTree);
    });
    // Las marcas de prueba tocan el DOM: se ponen con la escucha parada para no reaccionar a las propias.
    observer.disconnect();
    marcar();
    observer.observe(document.documentElement, OPCIONES);
  }

  function restore() {
    records.forEach(function (rec, node) {
      if (rec.t && node.nodeValue === rec.t.shown) node.nodeValue = rec.t.orig;
      ATTRS.forEach(function (a) { if (rec[a] && node.getAttribute && node.getAttribute(a) === rec[a].shown) node.setAttribute(a, rec[a].orig); });
    });
    records.clear();
  }


  // Marcas de prueba de la rebanada FACT-107: contenedor de cada página, tablas, textos de conclusión y avisos que citan
  // datos, etiqueta del último valor de un gráfico y enlaces de la navegación. Se ponen al cargar y cada vez que cambia el DOM.
  var CONCLUSIONES = '[data-testid="conclusion"],[data-testid="relaciones-conclusion"],[data-testid="frase-conclusion"],[data-testid="chart-conclusion"],' +
    '[data-testid="explorador-r-frase"],[data-testid="frase-relacion"],[data-testid="grafico-ocupados-conclusion"],[data-testid="conclusion-relaciones"],' +
    '[data-testid="conclusion-ocupados-sector"],[data-testid="ocupados-conclusion"],[data-testid="heatmap-conclusion"],[data-testid="conclusion-max"],[data-testid="conclusion-min"]';
  var AVISOS = '.notice,[data-testid$="aviso"],[data-testid^="aviso-"],[data-testid*="-aviso-"]';
  var NAV = { './': 'nav-portada', 'relaciones.html': 'nav-relaciones', 'explorador.html': 'nav-explorador' };

  function tipoPagina() {
    var t = document.title;
    if (/^(Relaciones|Relationships)\b/.test(t)) return ['page-relations', 'relations-table'];
    if (/^(Explorador|Explorer)\b/.test(t)) return ['page-explorer', 'explorer-table'];
    return document.querySelector('[data-testid="marca"]') !== null ? ['page-home', null] : null;
  }

  function envuelve(el, testid) {
    var caja = document.createElement('div');
    caja.setAttribute('data-testid', testid);
    while (el.firstChild !== null) caja.appendChild(el.firstChild);
    el.appendChild(caja);
  }

  function contenidoDe(el, testid) {
    if (el.firstElementChild !== null && el.firstElementChild.getAttribute('data-testid') === testid) return;
    if (el.querySelector('[data-testid="' + testid + '"]') === null) envuelve(el, testid);
  }

  function dentro(el, testid) {
    if (el.querySelector(':scope > [data-testid="' + testid + '"]') !== null) return;
    if (!/\d/.test(el.textContent)) return;
    var span = document.createElementNS(el.namespaceURI, el.namespaceURI === 'http://www.w3.org/2000/svg' ? 'tspan' : 'span');
    span.setAttribute('data-testid', testid);
    while (el.firstChild !== null) span.appendChild(el.firstChild);
    el.appendChild(span);
  }

  // La marca va en la propia tabla; la que ya tenía pasa a una caja que la envuelve (las búsquedas dentro de ella siguen igual).
  function tabla(t, testid) {
    var viejo = t.getAttribute('data-testid');
    if (viejo === testid) return;
    if (viejo !== null) {
      var caja = t.parentElement;
      if (!caja.classList.contains('lang-tabla')) {
        caja = document.createElement('div');
        caja.className = 'lang-tabla';
        t.parentElement.insertBefore(caja, t);
        caja.appendChild(t);
      }
      caja.setAttribute('data-testid', viejo);
    }
    t.setAttribute('data-testid', testid);
  }

  // El idioma elegido viaja en los enlaces internos (?lang=en), para que siga al pasar de una sección a otra. Con «Español»
  // se quita del enlace el lang=en: queda como estaba (un lang=es puesto en la página se respeta). Los enlaces externos,
  // los anclas y los que llevan a la misma página no se tocan.
  function mismaPagina(href) {
    try { return new URL(href, location.href).pathname === location.pathname; } catch { return false; }
  }
  function partirEnlace(href) {
    var h = href.indexOf('#');
    var base = h < 0 ? href : href.slice(0, h);
    var q = base.indexOf('?');
    return {
      ruta: q < 0 ? base : base.slice(0, q),
      p: new URLSearchParams(q < 0 ? '' : base.slice(q + 1)),
      frag: h < 0 ? '' : href.slice(h)
    };
  }
  function conIdioma(href, lang) {
    if (/^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(href) || mismaPagina(href)) return href;
    var e = partirEnlace(href);
    if (lang !== 'en' && e.p.get('lang') !== 'en') return href;
    if (lang === 'en') e.p.set('lang', 'en'); else e.p.delete('lang');
    var query = e.p.toString();
    return e.ruta + (query === '' ? '' : '?' + query) + e.frag;
  }

  function enlaces() {
    document.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      var nuevo = conIdioma(href, idioma);
      if (nuevo !== href) a.setAttribute('href', nuevo);
    });
  }

  // La portada no tiene enlace a sí misma en la cabecera: la marca «ine-explorer» pasa a ser ese enlace.
  function enlacePortada(pagina) {
    if (pagina === null || pagina[0] !== 'page-home' || document.querySelector('[data-testid="nav-portada"]') !== null) return;
    var marca = document.querySelector('[data-testid="marca"]');
    var a = document.createElement('a');
    a.setAttribute('href', './');
    a.setAttribute('aria-current', 'page');
    // Fuera del orden del tabulador: en la portada ya se está en ella, y la cabecera sigue empezando por su navegación.
    a.setAttribute('tabindex', '-1');
    a.setAttribute('data-testid', 'nav-portada');
    a.style.color = 'inherit';
    a.style.textDecoration = 'none';
    while (marca.firstChild !== null) a.appendChild(marca.firstChild);
    marca.appendChild(a);
  }

  function marcar() {
    var pagina = tipoPagina();
    enlacePortada(pagina);
    var contenido = document.querySelector('[data-testid="page-content"]');
    if (pagina !== null && contenido !== null) {
      contenidoDe(contenido, pagina[0]);
      if (pagina[1] !== null) document.querySelectorAll('main table').forEach(function (t) { tabla(t, pagina[1]); });
    }
    document.querySelectorAll('header nav a').forEach(function (a) {
      var id = NAV[conIdioma(a.getAttribute('href'), 'es')];
      if (id !== undefined && !a.hasAttribute('data-testid') && document.querySelector('[data-testid="' + id + '"]') === null) a.setAttribute('data-testid', id);
    });
    document.querySelectorAll('main ' + CONCLUSIONES.split(',').join(',main ')).forEach(function (el) { dentro(el, 'conclusion-text'); });
    document.querySelectorAll('main ' + AVISOS.split(',').join(',main ')).forEach(function (el) { dentro(el, 'data-notice'); });
    document.querySelectorAll('svg text.rel-end,svg text[data-testid="ipc-chart-label"]').forEach(function (el) { dentro(el, 'chart-last-value'); });
    enlaces();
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
    idioma = lang;
    doTree(root);
    marcar();
    observer = new MutationObserver(onMutations);
    observer.observe(root, OPCIONES);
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
        '<button type="button" data-lang="es" data-testid="lang-es" lang="es" aria-pressed="true">Español</button>' +
        '<button type="button" data-lang="en" data-testid="lang-en" lang="en" aria-pressed="false">English</button></div>');
      header.setAttribute('data-testid', 'site-header');
    }
    var main = document.querySelector('main');
    if (main !== null && document.querySelector('[data-testid="page-content"]') === null) marcarContenido(main);
    document.querySelectorAll('.source dd').forEach(function (el) { el.setAttribute('data-testid', 'data-content'); });
  }
  prepararPortada();

  // Las dos opciones van en su propia caja (data-testid="language-select"), dentro del grupo del selector.
  document.querySelectorAll('.lang-selector').forEach(function (grupo) {
    if (grupo.querySelector('[data-testid="language-select"]') !== null) return;
    var caja = document.createElement('div');
    caja.className = 'lang-opciones';
    caja.setAttribute('data-testid', 'language-select');
    grupo.querySelectorAll('[data-lang]').forEach(function (b) { caja.appendChild(b); });
    grupo.insertBefore(caja, grupo.firstChild);
  });

  // Su hoja va aparte (adoptada por el documento cuando el navegador lo permite): no se mezcla con las hojas de la página.
  var css = '.lang-opciones{display:flex;gap:var(--space-1)}.lang-activo{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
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
  // Al pulsar un enlace a otra página del sitio con English activo, su dirección se completa con la ruta y lang=en.
  // En español, nada cambia.
  function aOtraPagina(u) { return u.origin === location.origin && u.pathname !== location.pathname; }
  function alPulsar(e) {
    if (idioma !== 'en') return;
    var a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (a === null) return;
    var u = new URL(a.getAttribute('href'), location.href);
    if (!aOtraPagina(u)) return;
    u.searchParams.set('lang', 'en');
    a.setAttribute('href', u.pathname + u.search + u.hash);
  }
  document.addEventListener('click', alPulsar, true);
  setLang(idiomaInicial());
})(document);
