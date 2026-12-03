/**
 * Geometria do recorte quadrado (pura, testável).
 * A imagem é desenhada na janela de lado `view` com escala `scale` e canto superior esquerdo em (x, y).
 * Escala mínima = cobrir a janela; a posição é limitada para nunca mostrar áreas vazias.
 */
export interface CropState {
  zoom: number;
  x: number;
  y: number;
}

export const MAX_ZOOM = 4;

export function baseScale(w: number, h: number, view: number) {
  return view / Math.min(w, h);
}

export function clamp(st: CropState, w: number, h: number, view: number): CropState {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, st.zoom));
  const s = baseScale(w, h, view) * zoom;
  const minX = view - w * s;
  const minY = view - h * s;
  return { zoom, x: Math.min(0, Math.max(minX, st.x)), y: Math.min(0, Math.max(minY, st.y)) };
}

export function centered(w: number, h: number, view: number): CropState {
  const s = baseScale(w, h, view);
  return { zoom: 1, x: (view - w * s) / 2, y: (view - h * s) / 2 };
}

/** Muda o zoom mantendo fixo o ponto da janela (px, py) — por padrão, o centro. */
export function zoomAt(
  st: CropState,
  zoom: number,
  w: number,
  h: number,
  view: number,
  px = view / 2,
  py = view / 2,
): CropState {
  const s0 = baseScale(w, h, view) * st.zoom;
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const s1 = baseScale(w, h, view) * z;
  const ix = (px - st.x) / s0;
  const iy = (py - st.y) / s0;
  return clamp({ zoom: z, x: px - ix * s1, y: py - iy * s1 }, w, h, view);
}

/** Converte o estado na área de origem (pixels da imagem). */
export function toSourceRect(st: CropState, w: number, h: number, view: number) {
  const s = baseScale(w, h, view) * st.zoom;
  const side = Math.min(view / s, Math.min(w, h));
  return {
    sx: Math.max(0, Math.min(w - side, -st.x / s)),
    sy: Math.max(0, Math.min(h - side, -st.y / s)),
    side,
  };
}
