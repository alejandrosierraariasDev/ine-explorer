import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('comparar territorios servido por la app', () => {
  it('la portada estática enlaza el documento una vez', () => {
    const home = readFileSync('index.html', 'utf8');
    expect(home.split('data-testid="enlace-contrato"')).toHaveLength(2);
    expect(home).toContain('<a href="contrato.html" data-testid="enlace-contrato">');
  });
});
