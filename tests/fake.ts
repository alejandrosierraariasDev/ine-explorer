import { readFileSync } from 'node:fs';
import type { Fetcher } from '../src/mcp.js';
import type { DataEntry } from '../src/source.js';
import type { GroupsResp, OperationsResp, TablesResp, ValuesResp } from '../src/steps.js';

export type Fixtures = [OperationsResp, TablesResp, GroupsResp, ValuesResp, { results: DataEntry[] }];

const load = (n: number): unknown => JSON.parse(readFileSync(new URL(`./fixtures/step${n}.json`, import.meta.url), 'utf8'));

/** Respuestas grabadas del MCP real; los tests las modifican para simular otras respuestas. */
export function fixtures(): Fixtures {
  return [1, 2, 3, 4, 5].map(load) as Fixtures;
}

export const TOOLS = [
  'ine_select_operation',
  'ine_select_multiple_tables',
  'ine_select_multiple_table_groups',
  'ine_select_multiple_values',
  'ine_select_multiple_table_data',
];
export const SID = 'sid-1';

export interface Fake {
  fetcher: Fetcher;
  calls: string[];
  args: Array<Record<string, unknown>>;
  methods: string[];
}

const json = (body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } });

const envelope = (id: number, body: unknown): unknown => {
  const text = JSON.stringify(body);
  return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: false, structuredContent: { result: text } } };
};

/** Doble del MCP: exige sesión y los 5 pasos en orden, con `params`, como el servidor real. */
export function fakeMcp(getFixtures: () => Fixtures = fixtures): Fake {
  const calls: string[] = [];
  const args: Array<Record<string, unknown>> = [];
  const methods: string[] = [];
  const fetcher: Fetcher = (_url, init) => {
    const body = JSON.parse(init?.body as string) as { id?: number; method: string; params: { name: string; arguments: { params?: Record<string, unknown> } } };
    const headers = init?.headers as Record<string, string>;
    methods.push(body.method);
    if (body.method === 'initialize') calls.length = 0;
    if (body.method === 'initialize') return Promise.resolve(json({ jsonrpc: '2.0', id: body.id, result: {} }, { 'mcp-session-id': SID }));
    if (body.method === 'notifications/initialized') return Promise.resolve(new Response(null, { status: 202 }));
    const step = TOOLS.indexOf(body.params.name);
    const ok = headers['mcp-session-id'] === SID && step === calls.length && body.params.arguments.params !== undefined;
    if (!ok) return Promise.resolve(new Response('bad', { status: 400 }));
    calls.push(body.params.name);
    args.push(body.params.arguments.params ?? {});
    const out = getFixtures()[step];
    return Promise.resolve(json(envelope(Number(body.id), out)));
  };
  return { fetcher, calls, args, methods };
}
