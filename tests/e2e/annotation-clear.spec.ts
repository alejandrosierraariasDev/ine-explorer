import { expect, test, type Page } from '@playwright/test';
import { after } from '../baseline.js';
import type { ChartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

// FACT-34 (REQ-GRAF-4): la nota «IPC sube más que salarios en 2022» se lee limpia. Ninguna serie atraviesa su
// texto, la línea del IPC queda a 4 px o más de él, y la guía (el x del punto de 2022) cae bajo el texto, a 375,
// 768 y 1280 px. Como el resto de la suite, la portada se monta con setContent: una serie 2018–2026 como la que
// publica el INE y la portada completa con la serie larga real grabada (tests/fixtures/serie-larga).
const WIDTHS = [375, 768, 1280];
const HALO = 2;
const MIN_GAP = 4;

const chart = (ipc: number[], salarios: number[]): ChartData => ({
  years: ipc.map((_, i) => 2018 + i),
  series: [{ name: 'IPC', values: ipc }, { name: 'Salarios', values: salarios }],
});
const LIKE_REAL = chart([100, 100.7, 100.4, 103.5, 112.2, 116.1, 119.4, 122.6, 126], [100, 101.9, 102.2, 105.4, 110.2, 115.5, 119.9, 124.3, 128.9]);

interface Box { left: number; right: number; top: number; bottom: number }
interface Measures { text: Box; guideX: number; hits: number; ipcGap: number }

async function measure(page: Page, html: string, width: number): Promise<Measures> {
  await page.setViewportSize({ width, height: 900 });
  await page.setContent(html);
  await expect(page.getByTestId('anotacion-2022')).toBeVisible();
  // Sin animación de entrada a medias: se mide la geometría final.
  await page.evaluate(() => document.querySelector('.chart')?.classList.remove('js-draw'));
  return page.evaluate(
    ({ halo }) => {
      const r = (document.querySelector('[data-testid="anotacion-2022"] text') as Element).getBoundingClientRect();
      const text = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      const sample = (id: string): DOMPoint[] => {
        const line = document.querySelector(`[data-testid="${id}"]`) as SVGPolylineElement;
        const m = line.getScreenCTM() as DOMMatrix;
        const out: DOMPoint[] = [];
        for (let d = 0; d <= line.getTotalLength(); d += 2) out.push(line.getPointAtLength(d).matrixTransform(m));
        return out;
      };
      const inside = (p: DOMPoint): boolean => p.x >= text.left - halo && p.x <= text.right + halo && p.y >= text.top - halo && p.y <= text.bottom + halo;
      const dist = (p: DOMPoint): number => Math.hypot(Math.max(text.left - p.x, 0, p.x - text.right), Math.max(text.top - p.y, 0, p.y - text.bottom));
      const ipc = sample('serie-ipc');
      const all = [...ipc, ...sample('serie-salarios')];
      const guide = document.querySelector('[data-testid="anotacion-conector"]') as SVGLineElement;
      const gx = new DOMPoint(guide.x1.baseVal.value, guide.y1.baseVal.value).matrixTransform(guide.getScreenCTM() as DOMMatrix).x;
      return { text, guideX: gx, hits: all.filter(inside).length, ipcGap: Math.min(...ipc.map(dist)) };
    },
    { halo: HALO },
  );
}

const pages: [string, () => Promise<string>][] = [
  ['serie como la publicada', () => Promise.resolve(renderPage('frase', renderChart(LIKE_REAL)))],
  ['portada con la serie larga grabada', async () => (await after('larga')).toString('utf8')],
];

for (const [name, html] of pages) {
  for (const width of WIDTHS) {
    test(`ninguna serie pisa la nota y la guía cae bajo su texto: ${name} (${width} px)`, async ({ page }) => {
      const m = await measure(page, await html(), width);
      expect(m.hits).toBe(0);
      expect(m.ipcGap).toBeGreaterThanOrEqual(MIN_GAP);
      expect(m.guideX).toBeGreaterThanOrEqual(m.text.left);
      expect(m.guideX).toBeLessThanOrEqual(m.text.right);
    });
  }
}
