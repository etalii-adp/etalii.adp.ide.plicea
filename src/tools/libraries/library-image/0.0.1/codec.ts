/* A picture file read as its pixels, and pixels written as a picture file, without a browser: what the agent edits a
   picture with wherever it runs, and what makes a large picture small enough to be sent to a guest. A page reads and
   writes its pictures with the browser instead (client/public.ts). PNG files are read and written by fast-png (MIT), JPEG files by
   jpeg-js (BSD-3-Clause), GIF files by omggif and gifenc (MIT) and BMP files by bmp.ts. */
import { decode as decodePng, encode as encodePng, type DecodedPng } from 'fast-png';
// @ts-expect-error -- gifenc has no types of its own: what is used of it is Gifenc (gif.ts)
import * as gifenc from 'gifenc';
import * as jpeg from 'jpeg-js';
// @ts-expect-error -- omggif has no types of its own: what is used of it is GifReading
import * as omggif from 'omggif';
import { bmpOf, bmpPixels } from './bmp';
import { imageInfo, jpegParts, orientationIn, type ImageFormat } from './format';
import { gifencOf, gifOf } from './gif';
import { mirroredPixels, newPixels, onWhite, turnedPixels, type Pixels } from './pixels';
import { leading, nth } from '../../../../core/platform/present';

/** How much of a JPEG file's picture is kept, of 1: hardly anything of it is seen to be gone. */
export const QUALITY = 0.92;
/** The largest picture read here, in pixels: more takes too much time and memory without a browser. */
export const MOST_PIXELS = 50_000_000;

/* ---- reading ---- */

/* the pixels of a PNG file, whatever its colours are kept as */
function pngPixels(bytes: Uint8Array): Pixels {
  const { width, height, data, depth, channels, palette, transparency }: DecodedPng = decodePng(bytes);
  const made = newPixels(width, height);
  const row = Math.ceil((width * channels * depth) / 8);
  const most = 2 ** depth - 1;
  const sample = (y: number, x: number): number =>
    depth === 16
      ? nth(data, y * width * channels + x)
      : depth === 8
        ? nth(data, y * row + x)
        : (nth(data, y * row + ((x * depth) >> 3)) >> (8 - depth - ((x * depth) & 7))) & most;
  const coloured = channels > 2;
  const shows = channels === 2 || channels === 4;
  for (let y = 0, to = 0; y < height; y++) {
    for (let x = 0; x < width; x++, to += 4) {
      const at = x * channels;
      const first = sample(y, at);
      if (palette) {
        const [red, green, blue, covers = 255] = leading(palette[first] ?? [0, 0, 0], 3);
        made.data[to] = red;
        made.data[to + 1] = green;
        made.data[to + 2] = blue;
        made.data[to + 3] = covers;
        continue;
      }
      const second = coloured ? sample(y, at + 1) : first;
      const third = coloured ? sample(y, at + 2) : first;
      made.data[to] = (first * 255) / most;
      made.data[to + 1] = (second * 255) / most;
      made.data[to + 2] = (third * 255) / most;
      /* one colour of a picture without a share of its own for it may be the one that shows through */
      const through =
        transparency?.length &&
        first === transparency[0] &&
        (!coloured || (second === transparency[1] && third === transparency[2]));
      made.data[to + 3] = shows ? (sample(y, at + channels - 1) * 255) / most : through ? 0 : 255;
    }
  }
  return made;
}

/* the picture of a JPEG file as it is to be shown, by what its Exif part says */
function upright(of: Pixels, bytes: Uint8Array): Pixels {
  let orientation = 1;
  for (const { mark, at, length } of jpegParts(bytes)) {
    if (mark === 0xe1) {
      orientation = orientationIn(bytes, at, Math.min(at + length, bytes.length))?.orientation ?? orientation;
    }
  }
  switch (orientation) {
    case 2:
      return mirroredPixels(of);
    case 3:
      return turnedPixels(of, 180);
    case 4:
      return mirroredPixels(of, true);
    case 5:
      return mirroredPixels(turnedPixels(of, 90));
    case 6:
      return turnedPixels(of, 90);
    case 7:
      return mirroredPixels(turnedPixels(of, 270));
    case 8:
      return turnedPixels(of, 270);
    default:
      return of;
  }
}
function jpegPixels(bytes: Uint8Array): Pixels {
  const { width, height, data } = jpeg.decode(bytes, {
    useTArray: true,
    maxResolutionInMP: MOST_PIXELS / 1_000_000,
    maxMemoryUsageInMB: 4096,
  });
  return upright({ width, height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) }, bytes);
}

interface GifReading {
  readonly width: number;
  readonly height: number;
  decodeAndBlitFrameRGBA: (frame: number, pixels: Uint8ClampedArray) => void;
}
function gifPixels(bytes: Uint8Array): Pixels {
  const { GifReader } = omggif as { GifReader: new (bytes: Uint8Array) => GifReading };
  const read = new GifReader(bytes);
  const made = newPixels(read.width, read.height);
  read.decodeAndBlitFrameRGBA(0, made.data);
  return made;
}

/** The pixels of a picture file, as the picture is shown; of one that moves, its first picture. A file that cannot be read
    is refused with why. */
export function decoded(bytes: Uint8Array): Pixels {
  const info = imageInfo(bytes);
  if (!info) {
    throw new Error('it is no PNG, JPEG, BMP or GIF picture');
  }
  if (info.width * info.height > MOST_PIXELS) {
    throw new Error('it has more than 50 million pixels, which is too large to be changed here');
  }
  switch (info.format) {
    case 'png':
      return pngPixels(bytes);
    case 'jpeg':
      return jpegPixels(bytes);
    case 'gif':
      return gifPixels(bytes);
    case 'bmp':
      return bmpPixels(bytes);
  }
}

/* ---- writing ---- */

function pngOf(of: Pixels): Uint8Array {
  const { width, height, data } = of;
  let clear = false;
  for (let at = 3; at < data.length && !clear; at += 4) {
    clear = nth(data, at) < 255;
  }
  if (clear) {
    return encodePng({ width, height, data, channels: 4, depth: 8 }, { zlib: { level: 6 } });
  }
  const opaque = new Uint8Array(width * height * 3);
  for (let from = 0, to = 0; from < data.length; from += 4) {
    opaque[to++] = nth(data, from);
    opaque[to++] = nth(data, from + 1);
    opaque[to++] = nth(data, from + 2);
  }
  return encodePng({ width, height, data: opaque, channels: 3, depth: 8 }, { zlib: { level: 6 } });
}

/** A picture as a JPEG file, with notes in it that no one sees. */
export function jpegOf(of: Pixels, quality = QUALITY, comments: readonly string[] = []): Uint8Array {
  /* jpeg-js makes what it wrote a Buffer, which only Node has: for as long as it writes, an array of bytes is one */
  const page = globalThis as { Buffer?: unknown };
  const lent = page.Buffer === undefined;
  if (lent) {
    page.Buffer = Uint8Array;
  }
  try {
    const { data } = jpeg.encode({ ...onWhite(of), comments: [...comments] }, Math.round(quality * 100)) as {
      data: Uint8Array;
    };
    return new Uint8Array(data.buffer, data.byteOffset, data.length);
  } finally {
    if (lent) {
      delete page.Buffer;
    }
  }
}

/** A picture as a file of a format. JPEG and BMP keep nothing of what shows through, which is white in them; a GIF file has
    256 colours at most and is a still picture. */
export function encoded(of: Pixels, format: ImageFormat): Uint8Array {
  switch (format) {
    case 'png':
      return pngOf(of);
    case 'jpeg':
      return jpegOf(of);
    case 'gif':
      return gifOf(gifencOf(gifenc), of);
    case 'bmp':
      return bmpOf(onWhite(of).data, of.width, of.height);
  }
}
