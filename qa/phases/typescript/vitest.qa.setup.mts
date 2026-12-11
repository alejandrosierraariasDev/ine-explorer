// Fichero de setup que el harness añade a los tests unitarios (preset: real_network false, real_clock false).
// - Red: cualquier conexión que no sea a la propia máquina falla. Los mocks (msw, vi.fn) siguen funcionando
//   porque interceptan antes de llegar a la red.
// - Reloj: Date está congelado en una fecha fija en cada test; los temporizadores los falsea cada test si los usa.
import net from 'node:net';
import { afterEach, beforeEach, vi } from 'vitest';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '0:0:0:0:0:0:0:1']);
const FIXED_NOW = new Date(process.env.QA_FIXED_NOW ?? '2026-01-01T00:00:00.000Z');

function blocked(target: string): Error {
  return new Error(`[qa] red real prohibida en tests unitarios: ${target}. Usa msw o un doble de prueba.`);
}

function hostOf(input: unknown): string | undefined {
  try {
    if (typeof input === 'string' || input instanceof URL) return new URL(String(input), 'http://localhost').hostname;
    if (input && typeof input === 'object' && 'url' in input) return new URL(String((input as Request).url)).hostname;
  } catch {
    return undefined;
  }
  return undefined;
}

const realFetch = globalThis.fetch;
if (typeof realFetch === 'function') {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const host = hostOf(input);
    if (host !== undefined && !LOOPBACK.has(host.replace(/^\[|\]$/g, ''))) throw blocked(host);
    return realFetch(input, init);
  }) as typeof fetch;
}

const realConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function connect(this: net.Socket, ...args: unknown[]) {
  const first = args[0] as { host?: string; path?: string } | number | string | undefined;
  let host: string | undefined;
  if (typeof first === 'object' && first !== null) {
    host = first.path ? undefined : (first.host ?? 'localhost');
  } else if (typeof first === 'number' || (typeof first === 'string' && /^\d+$/.test(first))) {
    host = typeof args[1] === 'string' ? (args[1] as string) : 'localhost';
  }
  if (host !== undefined && !LOOPBACK.has(host)) throw blocked(host);
  return (realConnect as (...a: unknown[]) => net.Socket).apply(this, args);
} as typeof net.Socket.prototype.connect;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});
