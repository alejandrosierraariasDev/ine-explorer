/// <reference lib="dom" />
/**
 * Atajos de vista del Explorador: cada botón `.exp-vista` pone sus indicadores (`data-a`, `data-b`) en los dos selectores y
 * avisa del cambio, de modo que el Explorador dibuja el gráfico de ese par. Se publica como parte del script de la página.
 */
export function montarVistas(doc: Document): void {
  const a = doc.getElementById('exp-a') as HTMLSelectElement | null;
  const b = doc.getElementById('exp-b') as HTMLSelectElement | null;
  for (const boton of Array.from(doc.querySelectorAll<HTMLElement>('.exp-vista'))) {
    boton.addEventListener('click', () => {
      if (a === null || b === null) return;
      a.value = String(boton.getAttribute('data-a'));
      b.value = String(boton.getAttribute('data-b'));
      a.dispatchEvent(new Event('change'));
    });
  }
}
