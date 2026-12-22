/* What a page shows and edits a picture with: Fabric.js (fabric, MIT), which draws on a canvas and lets a person select,
   move, scale and turn what is drawn, and saving a canvas as a file of a format: PNG and JPEG by the browser, BMP by
   ../format.ts and GIF by gifenc (MIT), which a browser writes neither of. Both libraries are loaded the first time
   they are asked for. */
import type * as Fabric from 'fabric';
import { bmpOf, MEDIA_TYPES, type ImageFormat } from '../format';

export * from '../format';
export type { Fabric };

let taking: Promise<typeof Fabric> | undefined;
/** Fabric.js, loaded once. Its filters work out the pixels themselves, rather than with WebGL, which cuts off a picture
    larger than the graphics card takes. */
export const fabric = (): Promise<typeof Fabric> =>
  (taking ??= import('fabric').then(loaded => {
    loaded.config.configure({ enableGLFiltering: false });
    return loaded;
  }));

/* what is used of gifenc */
type Colour = readonly number[];
interface Gifenc {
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

/* how much of a JPEG file's picture is kept: hardly anything of it is seen to be gone */
const QUALITY = 0.92;
/* a pixel of a GIF file shows through or does not: one that shows through more than this does */
const OPAQUE = 128;

/** A canvas as a file of a format. JPEG and BMP keep nothing of what shows through, which is white in them; a GIF file
    has 256 colours at most and is a still picture. */
export async function savedAs(canvas: HTMLCanvasElement, format: ImageFormat): Promise<Uint8Array> {
  const { width, height } = canvas;
  let from = canvas;
  if (format === 'jpeg' || format === 'bmp') {
    from = document.createElement('canvas');
    [from.width, from.height] = [width, height];
    const on = from.getContext('2d');
    if (on) {
      on.fillStyle = '#fff';
      on.fillRect(0, 0, width, height);
      on.drawImage(canvas, 0, 0);
    }
  }
  if (format === 'png' || format === 'jpeg') {
    const blob = await new Promise<Blob | null>(done => {
      from.toBlob(done, MEDIA_TYPES[format], QUALITY);
    });
    if (!blob) {
      throw new Error('the browser could not write it: it may be too large');
    }
    return new Uint8Array(await blob.arrayBuffer());
  }
  const pixels = from.getContext('2d')?.getImageData(0, 0, width, height).data;
  if (!pixels) {
    throw new Error('the browser could not read its pixels');
  }
  if (format === 'bmp') {
    return bmpOf(pixels, width, height);
  }
  // @ts-expect-error -- gifenc has no types of its own: what is used of it is Gifenc
  const loaded = (await import('gifenc')) as Gifenc | { default: Gifenc };
  /* it is bundled as a module of either kind, whose members are its own or its default's */
  const { GIFEncoder, quantize, applyPalette } = 'quantize' in loaded ? loaded : loaded.default;
  let clear = false;
  for (let at = 3; at < pixels.length; at += 4) {
    if (pixels[at] < OPAQUE) {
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
