import { memo, useMemo } from 'react';
import basePalette from '@/assets/sprites/palette.json';

export type Palette = Record<string, string>;

/** Converte uma grade de caracteres em caminhos SVG agrupados por cor (um <path> por cor). */
export function spritePaths(rows: readonly string[], pal: Palette): Array<[string, string]> {
  const byColor = new Map<string, string>();
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      if (ch === '.' || ch === ' ') {
        x++;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      const color = pal[ch];
      if (color) byColor.set(color, (byColor.get(color) ?? '') + `M${x} ${y}h${end - x}v1h-${end - x}z`);
      x = end;
    }
  });
  return [...byColor.entries()];
}

interface PixelSpriteProps {
  rows: readonly string[];
  palette?: Palette;
  /** Tamanho de cada pixel lógico em px CSS (escala inteira preserva a nitidez). */
  scale?: number;
  className?: string;
  /** Texto alternativo; omitido = decorativo (aria-hidden). */
  title?: string;
}

/**
 * Renderiza pixel art a partir de uma grade de caracteres. Cada cor vira um único <path>
 * com retângulos agrupados por linha — leve, nítido em qualquer escala e sem bitmaps.
 */
export const PixelSprite = memo(function PixelSprite({
  rows,
  palette,
  scale = 2,
  className,
  title,
}: PixelSpriteProps) {
  const pal = useMemo(() => ({ ...(basePalette as Palette), ...palette }), [palette]);
  const { paths, w, h } = useMemo(() => {
    const byColor = new Map<string, string>();
    const width = Math.max(...rows.map((r) => r.length));
    rows.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x]!;
        if (ch === '.' || ch === ' ') {
          x++;
          continue;
        }
        let end = x + 1;
        while (end < row.length && row[end] === ch) end++;
        const color = pal[ch];
        if (color) byColor.set(color, (byColor.get(color) ?? '') + `M${x} ${y}h${end - x}v1h-${end - x}z`);
        x = end;
      }
    });
    return { paths: [...byColor.entries()], w: width, h: rows.length };
  }, [rows, pal]);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w * scale}
      height={h * scale}
      shapeRendering="crispEdges"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {paths.map(([color, d]) => (
        <path key={color} d={d} fill={color} />
      ))}
    </svg>
  );
});
