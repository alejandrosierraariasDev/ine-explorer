// MCP de prueba para compose (datos de ejemplo, no reales).
import http from 'node:http';

const DATA = {
  ipc: [{ Anyo: 2010, Valor: 100 }, { Anyo: 2011, Valor: 103.2 }, { Anyo: 2012, Valor: 105.7 }, { Anyo: 2013, Valor: 107.2 }, { Anyo: 2014, Valor: 107.0 }, { Anyo: 2015, Valor: 104.53 }, { Anyo: 2016, Valor: 104.3 }, { Anyo: 2017, Valor: 106.4 }, { Anyo: 2018, Valor: 108.2 }, { Anyo: 2019, Valor: 109.0 }, ...Array.from({ length: 10 }, (_, i) => ({ Anyo: 2020, FK_Periodo: i + 1, Valor: 108.6 }))],
  salarios: [{ Anyo: 2010, Valor: 25000 }, { Anyo: 2011, Valor: 25100 }, { Anyo: 2012, Valor: 24900 }, { Anyo: 2013, Valor: 24700 }, { Anyo: 2014, Valor: 24600 }, { Anyo: 2015, Valor: 24800 }, { Anyo: 2016, Valor: 24700 }, { Anyo: 2017, Valor: 24900 }, { Anyo: 2018, Valor: 25100 }, { Anyo: 2019, Valor: 25300 }, ...[19, 20, 21].map((FK_Periodo) => ({ Anyo: 2020, FK_Periodo, Valor: 24500 }))],
};
const OPS = [
  { Id: 25, Codigo: 'IPC', Nombre: 'Índice de Precios de Consumo (IPC)' },
  { Id: 28, Codigo: 'EAES', Nombre: 'Encuesta Anual de Estructura Salarial' },
];

const TABLES = {
  25: { Id: 50902, Nombre: 'Índices nacionales: general y de grupos ECOICOP' },
  28: { Id: 28191, Nombre: 'Ganancia media anual por trabajador. Total nacional' },
};
const GROUPS = {
  25: [{ Id: 1, Nombre: 'Tipo de dato', values: ['Índice', 'Variación anual'] }, { Id: 2, Nombre: 'Grupos ECOICOP', values: ['Índice general'] }],
  28: [{ Id: 3, Nombre: 'Sexo', values: ['Ambos sexos'] }, { Id: 4, Nombre: 'Tipo de jornada', values: ['Total'] }],
};
// Series de cada operación con la selección (grupo → valor) que las define; ine_datos filtra por los pares recibidos.
const decoy = (rows) => rows.map((r) => ({ ...r, Valor: 1.5 }));
const NAMED = {
  25: [
    { Nombre: 'Total Nacional. Índice general. Variación anual.', sel: { 1: 2, 2: 1 }, Data: decoy(DATA.ipc) },
    { Nombre: 'Total Nacional. Índice general. Índice.', sel: { 1: 1, 2: 1 }, Data: DATA.ipc },
  ],
  28: [{ Nombre: 'Total Nacional. Ambos sexos. Total.', sel: { 3: 1, 4: 1 }, Data: DATA.salarios }],
};

function pairsOf(a) {
  if (Array.isArray(a.filtros)) return a.filtros.map((f) => [Number(f.grupo), Number(f.valor)]);
  return a.grupo === undefined ? [] : [[Number(a.grupo), Number(a.valor)]];
}

function datos(a) {
  const pairs = pairsOf(a);
  const series = NAMED[Number(a.operacion)] ?? [];
  return series.filter((s) => pairs.every(([g, v]) => s.sel[g] === v)).map(({ Nombre, Data }) => ({ Nombre, Data }));
}

function opOf(a) {
  return Number(a.operacion ?? (Number(a.tabla) === TABLES[28].Id ? 28 : 25));
}

function answer(name, a) {
  if (name === 'ine_operaciones') return OPS;
  if (name === 'ine_datos') return datos(a);
  const op = opOf(a);
  if (name === 'ine_tablas') return [TABLES[op]];
  const groups = GROUPS[op] ?? [];
  if (name === 'ine_grupos') return groups.map(({ Id, Nombre }) => ({ Id, Nombre }));
  const g = groups.find((x) => x.Id === Number(a.grupo));
  return (g?.values ?? []).map((Nombre, i) => ({ Id: i + 1, Nombre }));
}

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const { id, params } = JSON.parse(body || '{}');
      const { name, arguments: a = {} } = params ?? {};
      const out = answer(name, a);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out) }] } }));
    });
  })
  .listen(3000);
