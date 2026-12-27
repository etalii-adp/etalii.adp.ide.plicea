/* A picture as its pixels, and what is done to them without a canvas: turning, mirroring, cropping, changing their
   colours and making them fewer. The agent edits a picture with these wherever it runs, as a page does with its canvas;
   the colours are changed as the filters of Fabric.js change them, so that both make the same picture. Nothing here
   changes the pixels it is given, except where it says so. */
import { nth } from '../../../../core/platform/present';

/** The pixels of a picture from its top left, each in four bytes: red, green, blue, and how much it covers. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export const newPixels = (width: number, height: number): Pixels => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
});

/* another picture, each of whose pixels is one of this one: from answers which */
function taken(of: Pixels, width: number, height: number, from: (x: number, y: number) => number): Pixels {
  const source = new Uint32Array(of.data.buffer, of.data.byteOffset, of.width * of.height);
  const made = newPixels(width, height);
  const target = new Uint32Array(made.data.buffer);
  for (let y = 0, to = 0; y < height; y++) {
    for (let x = 0; x < width; x++, to++) {
      target[to] = nth(source, from(x, y));
    }
  }
  return made;
}

/** The picture turned a quarter with the clock (90), a half (180), or a quarter against it (270). */
export function turnedPixels(of: Pixels, turn: 90 | 180 | 270): Pixels {
  const { width, height } = of;
  switch (turn) {
    case 90:
      return taken(of, height, width, (x, y) => (height - 1 - x) * width + y);
    case 180:
      return taken(of, width, height, (x, y) => (height - 1 - y) * width + width - 1 - x);
    case 270:
      return taken(of, height, width, (x, y) => x * width + width - 1 - y);
  }
}
/** The picture mirrored, left for right or top for bottom. */
export const mirroredPixels = (of: Pixels, upsideDown = false): Pixels =>
  taken(of, of.width, of.height, (x, y) =>
    upsideDown ? (of.height - 1 - y) * of.width + x : (y + 1) * of.width - 1 - x,
  );
/** What is in a box of the picture, which has to lie within it, in whole pixels. */
export const croppedPixels = (of: Pixels, box: { x: number; y: number; width: number; height: number }): Pixels =>
  taken(of, box.width, box.height, (x, y) => (box.y + y) * of.width + box.x + x);

/** How the colours of a picture are changed: each of the three from -100 to 100, where 0 is as they are, then an effect. */
export interface Colouring {
  readonly brightness: number;
  readonly contrast: number;
  readonly saturation: number;
  readonly effect: 'none' | 'greyscale' | 'sepia' | 'negative';
}
/** Changes the colours of the pixels themselves. */
export function colourPixels({ data }: Pixels, { brightness, contrast, saturation, effect }: Colouring): void {
  const lighter = Math.round((brightness / 100) * 255);
  const level = Math.floor((contrast / 100) * 255);
  const steeper = (259 * (level + 255)) / (255 * (259 - level));
  /* what the brightness and the contrast make of each of the 256 steps of a colour, clamped after each of them */
  const lit = Uint8ClampedArray.from({ length: 256 }, (_, step) => step + lighter);
  const made = level ? lit.map(step => steeper * (step - 128) + 128) : lit;
  const duller = -saturation / 100;
  const pixel = new Uint8ClampedArray(3);
  for (let at = 0; at < data.length; at += 4) {
    pixel[0] = nth(made, nth(data, at));
    pixel[1] = nth(made, nth(data, at + 1));
    pixel[2] = nth(made, nth(data, at + 2));
    if (duller) {
      const most = Math.max(nth(pixel, 0), nth(pixel, 1), pixel[2]);
      pixel[0] = nth(pixel, 0) + (most - nth(pixel, 0)) * duller;
      pixel[1] = nth(pixel, 1) + (most - nth(pixel, 1)) * duller;
      pixel[2] = nth(pixel, 2) + (most - nth(pixel, 2)) * duller;
    }
    const [red, green, blue] = [nth(pixel, 0), nth(pixel, 1), nth(pixel, 2)];
    if (effect === 'greyscale') {
      pixel.fill((red + green + blue) / 3);
    } else if (effect === 'sepia') {
      pixel[0] = 0.393 * red + 0.769 * green + 0.189 * blue;
      pixel[1] = 0.349 * red + 0.686 * green + 0.168 * blue;
      pixel[2] = 0.272 * red + 0.534 * green + 0.131 * blue;
    } else if (effect === 'negative') {
      pixel[0] = 255 - red;
      pixel[1] = 255 - green;
      pixel[2] = 255 - blue;
    }
    data[at] = nth(pixel, 0);
    data[at + 1] = nth(pixel, 1);
    data[at + 2] = nth(pixel, 2);
  }
}

/** The picture with fewer pixels, each the middle of those it stands for. */
export function smallerPixels(of: Pixels, width: number, height: number): Pixels {
  const made = newPixels(width, height);
  for (let y = 0, to = 0; y < height; y++) {
    const [top, bottom] = [Math.floor((y * of.height) / height), Math.ceil(((y + 1) * of.height) / height)];
    for (let x = 0; x < width; x++, to += 4) {
      const [left, right] = [Math.floor((x * of.width) / width), Math.ceil(((x + 1) * of.width) / width)];
      const sum = [0, 0, 0, 0];
      for (let row = top; row < bottom; row++) {
        for (let at = (row * of.width + left) * 4; at < (row * of.width + right) * 4; at += 4) {
          const covers = nth(of.data, at + 3);
          sum[0] = nth(sum, 0) + nth(of.data, at) * covers;
          sum[1] = nth(sum, 1) + nth(of.data, at + 1) * covers;
          sum[2] = nth(sum, 2) + nth(of.data, at + 2) * covers;
          sum[3] = nth(sum, 3) + covers;
        }
      }
      if (sum[3]) {
        made.data[to] = nth(sum, 0) / sum[3];
        made.data[to + 1] = nth(sum, 1) / sum[3];
        made.data[to + 2] = nth(sum, 2) / sum[3];
        made.data[to + 3] = sum[3] / ((bottom - top) * (right - left));
      }
    }
  }
  return made;
}

/** The picture on white, for a format that keeps nothing of what shows through; the same one where nothing does. */
export function onWhite(of: Pixels): Pixels {
  let made: Pixels | undefined;
  for (let at = 0; at < of.data.length; at += 4) {
    const covers = nth(of.data, at + 3);
    if (covers < 255) {
      made ??= { ...of, data: of.data.slice() };
      for (let part = at; part < at + 3; part++) {
        made.data[part] = (nth(of.data, part) * covers + 255 * (255 - covers)) / 255;
      }
      made.data[at + 3] = 255;
    }
  }
  return made ?? of;
}
