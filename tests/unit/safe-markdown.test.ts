import { describe, expect, it } from 'vitest';
import { parseBlocks } from '../../src/features/oracle/markdown.js';

describe('SafeMarkdown.parseBlocks', () => {
  it('reconhece títulos, listas, citações e código', () => {
    const b = parseBlocks(
      '## Título\n\nTexto **forte**\ncontinua\n\n- a\n- b\n1. um\n> cite\n```\n<script>x</script>\n```',
    );
    expect(b.map((x) => x.kind)).toEqual(['h', 'p', 'ul', 'ol', 'quote', 'code']);
    expect(b[1]).toEqual({ kind: 'p', text: 'Texto **forte** continua' });
    expect(b[5]).toEqual({ kind: 'code', text: '<script>x</script>' });
  });
  it('não interpreta HTML: o conteúdo segue como texto', () => {
    const b = parseBlocks('<img src=x onerror=alert(1)>');
    expect(b).toEqual([{ kind: 'p', text: '<img src=x onerror=alert(1)>' }]);
  });
});
