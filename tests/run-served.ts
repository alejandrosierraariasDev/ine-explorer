import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

type Runner = { default: (document: unknown, fetch: unknown, window: unknown) => void };

/** Ejecuta el texto de un script servido como cuerpo de una función cuyos parámetros hacen de globales del navegador. */
export async function runServed(script: string, document: unknown, fetch: unknown, window: unknown): Promise<void> {
  const file = join(await mkdtemp(join(tmpdir(), 'servido-')), 'script.mjs');
  await writeFile(file, `export default function (document, fetch, window) {\n${script}\n}\n`);
  const runner = (await import(pathToFileURL(file).href)) as Runner;
  runner.default(document, fetch, window);
}
