import { JSDOM } from 'jsdom';
import { expect } from 'vitest';

/** Explorador abierto en un DOM real (jsdom): elegir un par y esperar a que acabe de cargar, el documento y lo pedido. */
export interface ExploradorAbierto {
  elegir: (a: string, b: string) => Promise<void>;
  doc: Document;
  pedidos: string[];
}

/** Abre el Explorador servido en `base` con su script, con `fetch` contra la app y apuntando cada ruta pedida. */
export async function abrirExplorador(base: string): Promise<ExploradorAbierto> {
  const html = await (await fetch(new URL('explorador.html', base))).text();
  const script = await (await fetch(new URL('explorador.js', base))).text();
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: base });
  const w = dom.window as unknown as { fetch: unknown; eval(s: string): void; document: Document };
  const pedidos: string[] = [];
  w.fetch = (u: string) => {
    pedidos.push(u);
    return fetch(new URL(u, base));
  };
  w.eval(script);
  const doc = w.document;
  const elegir = async (a: string, b: string): Promise<void> => {
    (doc.getElementById('exp-a') as HTMLSelectElement).value = a;
    const sb = doc.getElementById('exp-b') as HTMLSelectElement;
    sb.value = b;
    sb.dispatchEvent(new dom.window.Event('change'));
    await expect.poll(() => doc.querySelector('[data-testid="explorador-cargando"]')).toBeNull();
  };
  return { elegir, doc, pedidos };
}

/** Elementos con ese `data-testid` en el documento. */
export const cuenta = (doc: Document, testid: string): number => doc.querySelectorAll(`[data-testid="${testid}"]`).length;
