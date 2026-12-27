/* A picture as a GIF file, which no browser writes: gifenc (MIT) chooses its colours, 256 at most, and writes it. The
   packages are handed in, since a page loads them only once it writes such a file. */
import type { Pixels } from './pixels';
import { nth } from '../../../../core/platform/present';

/* what is used of gifenc, which has no types of its own */
type Colour = readonly number[];
export interface Gifenc {
  quantize: (
    pixels: Uint8ClampedArray,
    colours: number,
    how: { format: string; oneBitAlpha: number | false },
  ) => Colour[];
  applyPalette: (pixels: Uint8ClampedArray, palette: readonly Colour[], format: string) => Uint8Array;
  GIFEncoder: () => {
    writeFrame: (
      places: Uint8Array,
      width: number,
      height: number,
      how: { palette: readonly Colour[]; transparent: boolean; transparentIndex: number },
    ) => void;
    finish: () => void;
    bytes: () => Uint8Array;
  };
}
/** gifenc as it was loaded: it is bundled as a module of either kind, whose members are its own or its default's. */
export const gifencOf = (loaded: unknown): Gifenc =>
  'quantize' in (loaded as object) ? (loaded as Gifenc) : (loaded as { default: Gifenc }).default;

/* a pixel of a GIF file shows through or does not: one that shows through more than this does */
const OPAQUE = 128;

/** A picture as a GIF file: a still one of 256 colours at most. */
export function gifOf(
  { GIFEncoder, quantize, applyPalette }: Gifenc,
  { data: pixels, width, height }: Pixels,
): Uint8Array {
  let clear = false;
  for (let at = 3; at < pixels.length; at += 4) {
    if (nth(pixels, at) < OPAQUE) {
      clear = true;
      break;
    }
  }
  const way = clear ? 'rgba4444' : 'rgb565';
  const palette = quantize(pixels, 256, { format: way, oneBitAlpha: clear ? OPAQUE : false });
  const places = applyPalette(pixels, palette, way);
  const none = clear ? palette.findIndex(colour => colour[3] === 0) : -1;
  const file = GIFEncoder();
  file.writeFrame(places, width, height, { palette, transparent: none >= 0, transparentIndex: Math.max(none, 0) });
  file.finish();
  return file.bytes();
}
