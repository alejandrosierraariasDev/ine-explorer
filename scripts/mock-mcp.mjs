// MCP de prueba para compose (datos de ejemplo, no reales).
import http from 'node:http';

const DATA = {
  ipc: [{ Anyo: 2020, Valor: 105 }, { Anyo: 2022, Valor: 112 }],
  salarios: [{ Anyo: 2020, Valor: 23000 }, { Anyo: 2022, Valor: 24000 }],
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
