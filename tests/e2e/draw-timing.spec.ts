import { expect, test } from '@playwright/test';
import { after } from '../baseline.js';

// FACT-35 (REQ-MOV-1): aunque el gráfico quede fuera de la pantalla al cargar, a los 600 ms
// las dos líneas llegan a 2026 sin que nadie haga scroll.
test('sin reduce y fuera de pantalla: a los 600 ms las dos series están dibujadas enteras', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const html = (await after('larga')).toString();
  await page.setContent(html.replace('<section class="chart-section"', '<div style="height:3000px"></div><section class="chart-section"'));
  const deadline = Date.now() + 600;
  const clips = (): Promise<string[]> => page.locator('svg.chart .series').evaluateAll((gs) => gs.map((g) => getComputedStyle(g).clipPath));
  await expect(page.locator('svg.chart')).toHaveClass(/drawn/, { timeout: 600 });
  await expect.poll(clips, { timeout: Math.max(1, deadline - Date.now()), intervals: [20] }).toEqual(['inset(-20px)', 'inset(-20px)']);
});
