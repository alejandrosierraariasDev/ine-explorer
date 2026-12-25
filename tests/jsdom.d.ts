// Tipos mínimos de jsdom (el paquete no trae los suyos) para las pruebas que montan un DOM de verdad en Node.
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string, options?: { url?: string; pretendToBeVisual?: boolean });
    readonly window: Window & typeof globalThis;
  }
}
