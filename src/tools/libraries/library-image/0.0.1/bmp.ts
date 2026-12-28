/* BMP files: a picture written as one, which no browser does, and one read without a browser, of the kinds that are met:
   1, 4, 8, 16, 24 or 32 bits a pixel, not compressed. */
import { newPixels, type Pixels } from './pixels';
import { leading, nth } from '../../../../core/platform/present';

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/* the part of a number a mask lets through, as one of 256 steps */
function step(value: number, mask: number): number {
  if (!mask) {
    return 0;
  }
  const low = 31 - Math.clz32(mask & -mask);
  const most = mask >>> low;
  return (((value & mask) >>> low) * 255) / most;
}
/* how the colours of 16 and 32 bits lie where a file does not say */
const MASKS: Readonly<Record<number, readonly number[]>> = {
  16: [0x7c00, 0x03e0, 0x001f, 0],
  32: [0xff0000, 0x00ff00, 0x0000ff, 0],
};

/** The pixels of a BMP file. */
export function bmpPixels(bytes: Uint8Array): Pixels {
  const view = viewOf(bytes);
  const start = view.getUint32(10, true);
  const head = view.getUint32(14, true);
  const old = head === 12;
  const width = old ? view.getUint16(18, true) : view.getInt32(18, true);
  const high = old ? view.getUint16(20, true) : view.getInt32(22, true);
  const bits = view.getUint16(old ? 24 : 28, true);
  const packed = old ? 0 : view.getUint32(30, true);
  const height = Math.abs(high);
  if (![1, 4, 8, 16, 24, 32].includes(bits) || ![0, 3, 6].includes(packed)) {
    throw new Error('it is a compressed BMP file, which is not read here');
  }
  const masks =
    packed && head >= 40
      ? [54, 58, 62, 66].map((at, which) => (which < 3 || head >= 56 || packed === 6 ? view.getUint32(at, true) : 0))
      : (MASKS[bits] ?? []);
  const table = 14 + head + (packed && head === 40 ? (packed === 6 ? 16 : 12) : 0);
  const entry = old ? 3 : 4;
  const row = Math.ceil((width * bits) / 32) * 4;
  const made = newPixels(width, height);
  for (let y = 0; y < height; y++) {
    const from = start + (high < 0 ? y : height - 1 - y) * row;
    if (from + row > bytes.length) {
      throw new Error('it ends before its picture does');
    }
    for (let x = 0; x < width; x++) {
      const to = (y * width + x) * 4;
      if (bits <= 8) {
        const byte = nth(bytes, from + ((x * bits) >> 3));
        const colour = table + ((byte >> (8 - bits - ((x * bits) & 7))) & (2 ** bits - 1)) * entry;
        made.data.set([nth(bytes, colour + 2), nth(bytes, colour + 1), nth(bytes, colour), 255], to);
      } else if (bits === 24) {
        const at = from + x * 3;
        made.data.set([nth(bytes, at + 2), nth(bytes, at + 1), nth(bytes, at), 255], to);
      } else {
        const value = bits === 16 ? view.getUint16(from + x * 2, true) : view.getUint32(from + x * 4, true);
        const [red, green, blue, covers] = leading(masks, 3);
        made.data.set(
          [step(value, red), step(value, green), step(value, blue), covers ? step(value, covers) : 255],
          to,
        );
      }
    }
  }
  return made;
}

/** A picture as a BMP file of 24 bits a pixel, from its pixels as a canvas has them, four bytes each. BMP keeps nothing
    of what shows through, so the pixels are to be opaque. */
export function bmpOf(pixels: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const HEAD = 54;
  /* a row takes a whole number of four bytes, and the lowest row comes first */
  const row = Math.ceil((width * 3) / 4) * 4;
  const bytes = new Uint8Array(HEAD + row * height);
  const view = viewOf(bytes);
  bytes.set([0x42, 0x4d]);
  view.setUint32(2, bytes.length, true);
  view.setUint32(10, HEAD, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, row * height, true);
  for (let y = 0; y < height; y++) {
    let to = HEAD + (height - 1 - y) * row;
    let from = y * width * 4;
    for (let x = 0; x < width; x++, from += 4, to += 3) {
      bytes[to] = nth(pixels, from + 2);
      bytes[to + 1] = nth(pixels, from + 1);
      bytes[to + 2] = nth(pixels, from);
    }
  }
  return bytes;
}
