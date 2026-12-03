import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import gifenc from 'gifenc';

const { GIFEncoder, applyPalette, quantize } = gifenc;

/** Monta um GIF animado a partir de quadros PNG (mesmo tamanho). Puro JS: roda em qualquer SO e no CI. */
export function writeGif(path: string, frames: Buffer[], delayMs = 1600): void {
  const gif = GIFEncoder();
  for (const buf of frames) {
    const png = PNG.sync.read(buf);
    const rgba = new Uint8Array(png.data.buffer, png.data.byteOffset, png.data.length);
    const palette = quantize(rgba, 256);
    gif.writeFrame(applyPalette(rgba, palette), png.width, png.height, { palette, delay: delayMs });
  }
  gif.finish();
  writeFileSync(path, gif.bytes());
}
