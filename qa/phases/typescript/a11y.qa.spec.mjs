// Barrido de accesibilidad del harness (propiedad del QE) con @axe-core/playwright.
// Recorre la app efímera desde su raíz (enlaces internos, hasta QA_A11Y_MAX_PAGES páginas, más QA_PAGES)
// y guarda todas las violaciones WCAG 2.0 A/AA, 2.1 AA y 2.2 AA en QA_A11Y_OUT. La métrica la calcula F7
// contando las de impacto serious o critical.
import fs from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test } from '@playwright/test';

const APP = process.env.QA_APP_URL;
const OUT = process.env.QA_A11Y_OUT;
const MAX_PAGES = Number(process.env.QA_A11Y_MAX_PAGES ?? '25');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

test('accesibilidad de la app (axe)', async ({ page }) => {
  test.setTimeout(15 * 60 * 1000);
  const root = new URL(APP.endsWith('/') ? APP : `${APP}/`);
  const extra = (process.env.QA_PAGES ?? '').split(',').map((p) => p.trim()).filter(Boolean);
  const queue = [root.href, ...extra.map((p) => new URL(p.replace(/^\//, ''), root).href)];
  const seen = new Set();
  const pages = [];
  while (queue.length && pages.length < MAX_PAGES) {
    const url = queue.shift().split('#')[0];
    if (seen.has(url)) continue;
    seen.add(url);
    const entry = { url, violations: [] };
    try {
      const res = await page.goto(url, { waitUntil: 'networkidle' });
      if (!res || res.status() >= 400) throw new Error(`HTTP ${res ? res.status() : 'sin respuesta'}`);
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      entry.violations = results.violations.map((v) => ({
        id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl,
        nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
      }));
      const links = await page.$$eval('a[href]', (as) => as.map((a) => a.href));
      for (const href of links) {
        const u = new URL(href);
        if (u.origin === root.origin && u.pathname.startsWith(root.pathname) && !/\.[a-z0-9]{2,5}$/i.test(u.pathname)) {
          u.hash = '';
          if (!seen.has(u.href)) queue.push(u.href);
        }
      }
    } catch (err) {
      entry.error = String(err);
    }
    pages.push(entry);
  }
  fs.writeFileSync(OUT, JSON.stringify({ tags: TAGS, pages }, null, 2));
});
