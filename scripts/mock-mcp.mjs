// MCP de prueba para compose (datos de ejemplo, no reales).
import http from 'node:http';

const DATA = {
  ipc: [{ Anyo: 2010, Valor: 100 }, { Anyo: 2011, Valor: 103.2 }, { Anyo: 2012, Valor: 105.7 }, { Anyo: 2013, Valor: 107.2 }, { Anyo: 2014, Valor: 107.0 }, { Anyo: 2015, Valor: 104.53 }, { Anyo: 2016, Valor: 104.3 }, { Anyo: 2017, Valor: 106.4 }, { Anyo: 2018, Valor: 108.2 }, { Anyo: 2019, Valor: 109.0 }, { Anyo: 2020, Valor: 108.6 }],
  salarios: [{ Anyo: 2010, Valor: 25000 }, { Anyo: 2011, Valor: 25100 }, { Anyo: 2012, Valor: 24900 }, { Anyo: 2013, Valor: 24700 }, { Anyo: 2014, Valor: 24600 }, { Anyo: 2015, Valor: 24800 }, { Anyo: 2016, Valor: 24700 }, { Anyo: 2017, Valor: 24900 }, { Anyo: 2018, Valor: 25100 }, { Anyo: 2019, Valor: 25300 }, { Anyo: 2020, Valor: 24500 }],
};
const OPS = [
  { Id: 25, Codigo: 'IPC', Nombre: 'Índice de Precios de Consumo (IPC)' },
  { Id: 28, Codigo: 'EAES', Nombre: 'Encuesta Anual de Estructura Salarial' },
];
const SERIES = { 25: 'ipc', 28: 'salarios' };

function answer(name, a) {
  if (name === 'ine_operaciones') return OPS;
  if (name === 'ine_datos') return DATA[SERIES[a.operacion]] ?? [];
  return [{ Id: Number(a.operacion ?? a.tabla) }];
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
