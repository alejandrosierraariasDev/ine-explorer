import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCruceCache, createCruceParCache } from '../../src/cruce-route.js';
import { createApp } from '../../src/server.js';
import { abrirExplorador } from '../explorador-dom.js';
import { rentaParoMcp } from '../renta-paro-mcp.js';

// FACT-95: con red, el Explorador dibuja los datos que sirve la app en ese momento. Un servidor delante de la app cambia
// el fichero propio de cada año de renta y paro (como si los datos servidos hubieran cambiado desde la lista de periodos):
// la página tiene que pedirlo a la red y dibujar sus cifras, no la copia que trae la lista.
const PAR = /^\/data\/cruce\/renta-neta-media-persona\/tasa-paro\/\d{4}\.json$/;
const RENTA_NUEVA = 54321;
let app: Server;
let delante: Server;
let base: string;

type Cruce = { territorios: Array<{ valor_a: number }> };
const cambiar = (c: Cruce): Cruce => ({ ...c, territorios: c.territorios.map((t, i) => ({ ...t, valor_a: RENTA_NUEVA + i })) });

async function responder(origen: string, req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const path = String(req.url);
  const r = await fetch(new URL(path, origen));
  const cuerpo = await r.text();
  const nuevo = PAR.test(path) && r.ok ? JSON.stringify(cambiar(JSON.parse(cuerpo) as Cruce)) : cuerpo;
  res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'text/plain' }).end(nuevo);
}

const escuchar = async (s: Server): Promise<string> => {
  await new Promise<void>((resolve) => s.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}/`;
};

beforeAll(async () => {
  const mcp = rentaParoMcp();
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, undefined, undefined, undefined, { deadlineMs: 2000, cruce: createCruceCache(0), crucePar: createCruceParCache(0) });
  const origen = await escuchar(app);
  delante = http.createServer((req, res) => void responder(origen, req, res));
  base = await escuchar(delante);
}, 10000);
afterAll(() => {
  delante.close();
  app.close();
});

describe('Explorador con red: los datos al día del servidor', () => {
  it('dibuja las cifras del fichero del año, pedido a la red, y no las de la copia de la lista', async () => {
    const { elegir, doc, pedidos } = await abrirExplorador(base);
    await elegir('tasa-paro', 'renta-neta-media-persona');
    expect(pedidos).toContain('data/cruce/renta-neta-media-persona/tasa-paro/periodos.json');
    expect(pedidos.filter((p) => PAR.test(`/${p}`))).toHaveLength(1);
    const texto = doc.getElementById('exp-salida')?.textContent ?? '';
    expect(texto).toContain(String(RENTA_NUEVA));
    expect(doc.querySelectorAll('[data-testid="grafico-punto"]').length).toBeGreaterThanOrEqual(3);
  });
});
