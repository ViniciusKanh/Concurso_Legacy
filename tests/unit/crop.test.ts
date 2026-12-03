import { describe, expect, it } from 'vitest';
import { centered, clamp, toSourceRect, zoomAt } from '../../src/features/profile/cropMath.js';

describe('recorte de foto', () => {
  const W = 1200;
  const H = 800;
  const V = 300;
  it('centraliza cobrindo a janela e recorta o quadrado central', () => {
    const st = centered(W, H, V);
    expect(toSourceRect(st, W, H, V)).toEqual({ sx: 200, sy: 0, side: 800 });
  });
  it('não deixa áreas vazias ao arrastar', () => {
    const st = clamp({ zoom: 1, x: 50, y: -999 }, W, H, V);
    expect(st.x).toBe(0);
    expect(st.y).toBe(0);
    expect(toSourceRect(clamp({ zoom: 1, x: -9999, y: 0 }, W, H, V), W, H, V).sx).toBe(400);
  });
  it('zoom mantém o centro e reduz a área de origem', () => {
    const st = zoomAt(centered(W, H, V), 2, W, H, V);
    const r = toSourceRect(st, W, H, V);
    expect(r.side).toBe(400);
    expect(r.sx).toBeCloseTo(400);
    expect(r.sy).toBeCloseTo(200);
    expect(zoomAt(st, 99, W, H, V).zoom).toBe(4);
    expect(zoomAt(st, 0.1, W, H, V).zoom).toBe(1);
  });
});
