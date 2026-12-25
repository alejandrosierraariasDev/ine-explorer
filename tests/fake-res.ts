import type http from 'node:http';

/** Lo que una ruta escribió en la respuesta: estado, cabeceras y cuerpo. */
export interface Salida {
  status?: number;
  headers?: Record<string, string | number>;
  body?: string;
}

/** Respuesta HTTP mínima que guarda lo que la ruta escribe en ella. */
export function fakeRes(): { res: http.ServerResponse; out: Salida } {
  const out: Salida = {};
  const res = {
    writeHead(status: number, headers: Record<string, string | number>) {
      out.status = status;
      out.headers = headers;
      return res;
    },
    end(body: string) {
      out.body = body;
    },
  };
  return { res: res as unknown as http.ServerResponse, out };
}
