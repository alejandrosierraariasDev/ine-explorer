// MCP de prueba para compose (datos de ejemplo, no reales).
import http from 'node:http';

const DATA = {
  ipc: [{ Anyo: 2020, Valor: 105 }, { Anyo: 2022, Valor: 112 }],
  salarios: [{ Anyo: 2020, Valor: 23000 }, { Anyo: 2022, Valor: 24000 }],
};
let last = 'ipc';

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const { id, params } = JSON.parse(body || '{}');
      const { name, arguments: a = {} } = params ?? {};
      if (name === 'ine_operaciones') last = /Salarial/.test(a.busqueda) ? 'salarios' : 'ipc';
      const out = name === 'ine_datos' ? DATA[last] : [{ Id: 1 }];
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out) }] } }));
    });
  })
  .listen(3000);
