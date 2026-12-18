import { describe, expect, it } from 'vitest';
import { FICHA_STYLE, GRID_STYLE, PAGE_STYLE } from './render.js';

// AC-GRID-6-1 y AC-GRID-7-1: fichas (.source) y caja de la tabla (.table-card, table, th, td) toman color solo de
// tokens --color-*; las superficies #1B1E21 y #24282C y el borde blanco al 8–12 % son tokens; ninguna lleva sombra.
const css = [GRID_STYLE, PAGE_STYLE, FICHA_STYLE].join('').replace(/<\/?style>/g, '');
const root = (): string => /:root\{([^}]*)\}/.exec(PAGE_STYLE)![1]!;
const token = (name: string): string | undefined => new RegExp(`(?:^|;)${name}:([^;]+)`).exec(root())?.[1];
const CARD = /(\.source|\.table-card|table|th|td|caption)\b/;
/** Cuerpo de cada regla cuyo selector (el último antes de su llave) nombra fichas, tabla o celdas. */
const cardRules = (): string[] =>
  css
    .split('}')
    .map((rule) => rule.split('{'))
    .filter((parts) => parts.length > 1 && CARD.test(parts.at(-2)!))
    .map((parts) => parts.at(-1)!);
const LITERAL = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(/i;

describe('superficies de fichas y tabla', () => {
  it('las superficies escalonadas son tokens --color-*', () => {
    expect(token('--color-surface')).toBe('#1B1E21');
    expect(token('--color-table-head')).toBe('#24282C');
  });
  it('el borde es blanco con opacidad entre 0,08 y 0,12', () => {
    const hex = /^#ffffff([0-9a-f]{2})$/i.exec(token('--color-border')!)![1]!;
    const alpha = parseInt(hex, 16) / 255;
    expect(alpha).toBeGreaterThanOrEqual(0.08);
    expect(alpha).toBeLessThanOrEqual(0.12);
  });
  it('fichas y caja de la tabla usan var(--color-surface) y el borde del token', () => {
    expect(FICHA_STYLE).toContain('.source{background:var(--color-surface);');
    expect(FICHA_STYLE).toMatch(/\.source\{[^}]*border:var\(--border-width\) solid var\(--color-border\)/);
    expect(PAGE_STYLE).toMatch(/\.table-card\{background:var\(--color-surface\);border:var\(--border-width\) solid var\(--color-border\)/);
  });
  it('ninguna regla de fichas o tabla escribe un color literal ni usa sombras', () => {
    const rules = cardRules();
    expect(rules.length).toBeGreaterThanOrEqual(6);
    for (const r of rules) {
      expect(r).not.toMatch(LITERAL);
      expect(r).not.toMatch(/shadow/);
    }
    for (const m of rules.join(';').matchAll(/(?:^|;)(?:background|color|border(?:-top|-bottom|-left|-right)?):([^;]+)/g)) {
      expect(m[1]!.replace(/var\(--color-[a-z-]+\)|var\(--border-width\)|solid|\d+|0/g, '').trim()).toBe('');
    }
  });
});

describe('explore script', () => {
  it('goes after a chart that carries its drawing script, once, and never after another content', async () => {
    const { withExplore } = await import('./render.js');
    const tag = '<script src="explore.js" defer></script>';
    expect(withExplore('<svg></svg><script>x</script>')).toBe(`<svg></svg><script>x</script>${tag}`);
    expect(withExplore('<svg></svg>')).toBe('<svg></svg>');
    expect(withExplore('')).toBe('');
  });
});
