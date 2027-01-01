// Tipos mínimos de jsdom (el paquete no trae los suyos) para las pruebas que montan un DOM de verdad en Node.
declare module 'jsdom' {
  /** Consola de la ventana: sin oyentes, lo que escriben los scripts de la página no sale por la de Node. */
  export class VirtualConsole {}
  export class JSDOM {
    constructor(
      html?: string,
      options?: {
        url?: string;
        pretendToBeVisual?: boolean;
        runScripts?: 'dangerously' | 'outside-only';
        /** «usable»: carga los recursos de la página (sus scripts, también los que añaden otros scripts) de su URL. */
        resources?: 'usable';
        virtualConsole?: VirtualConsole;
        /** Se llama con la ventana antes de leer el documento (para darle lo que el navegador tiene y jsdom no). */
        beforeParse?: (window: Window & typeof globalThis) => void;
      },
    );
    readonly window: Window & typeof globalThis;
  }
}
