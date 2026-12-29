/** Presupuesto de peso de la carga inicial de la portada: JS+CSS comprimidos con gzip, 1 KB = 1024 bytes. */
export const PRESUPUESTO_KB = 200;
export const BYTES_POR_KB = 1024;
export const PRESUPUESTO_BYTES = PRESUPUESTO_KB * BYTES_POR_KB;

export interface RecursosIniciales {
  /** Rutas (tal como están en el documento) de los scripts y hojas de estilo externos. */
  externos: string[];
  /** Contenido de los <script> y <style> en línea. */
  enLinea: string[];
}

const ETIQUETA = /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>|<link\b([^>]*)>/gi;

function atributo(atributos: string, nombre: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${nombre}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(atributos);
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
}

function esJs(atributos: string): boolean {
  const tipo = atributo(atributos, 'type');
  return tipo === undefined || /^(module|(text|application)\/(javascript|ecmascript))$/i.test(tipo);
}

/** Recursos JS y CSS de la carga inicial del documento (los que se cargan al abrirlo, sin los dinámicos). */
export function recursosIniciales(html: string): RecursosIniciales {
  const externos: string[] = [];
  const enLinea: string[] = [];
  for (const m of html.matchAll(ETIQUETA)) {
    const etiqueta = (m[1] ?? 'link').toLowerCase();
    const atributos = m[2] ?? m[4] ?? '';
    if (etiqueta === 'link') {
      const href = atributo(atributos, 'href');
      if (href !== undefined && /\bstylesheet\b/i.test(atributo(atributos, 'rel') ?? '')) externos.push(href);
    } else if (etiqueta === 'script' && !esJs(atributos)) {
      continue;
    } else {
      const src = etiqueta === 'script' ? atributo(atributos, 'src') : undefined;
      if (src !== undefined) externos.push(src);
      else if ((m[3] ?? '').trim() !== '') enLinea.push(m[3] ?? '');
    }
  }
  return { externos, enLinea };
}

/** Peso en KB con una cifra decimal. */
export function formatoKb(bytes: number): string {
  return `${(bytes / BYTES_POR_KB).toFixed(1)} KB`;
}

export interface Veredicto {
  bytes: number;
  ok: boolean;
  linea: string;
  mensaje: string;
}

/** Línea de registro y veredicto: solo falla si el peso supera el presupuesto (200.0 KB exactos cumplen). */
export function evaluarPeso(bytes: number): Veredicto {
  const linea = `Peso comprimido de JS+CSS de la carga inicial de la portada: ${formatoKb(bytes)}`;
  const ok = bytes <= PRESUPUESTO_BYTES;
  const mensaje = ok
    ? `Dentro del presupuesto de peso de ${PRESUPUESTO_KB} KB`
    : `Se superó el presupuesto de peso de ${PRESUPUESTO_KB} KB: ${formatoKb(bytes)} medidos, ${formatoKb(bytes - PRESUPUESTO_BYTES)} de exceso`;
  return { bytes, ok, linea, mensaje };
}
