/* What a file is as a picture, read from its first bytes without decoding it: its format, how large it shows, and
   whether it moves. A JPEG file may say that it is to be shown turned (its Exif orientation), which every browser
   does, so its size here is the size it is seen at. And a picture written as a BMP file, which no browser does. */

export type ImageFormat = 'png' | 'jpeg' | 'gif' | 'bmp';

export interface ImageInfo {
  readonly format: ImageFormat;
  readonly width: number;
  readonly height: number;
  /* a GIF file with more than one picture in it */
  readonly moves: boolean;
}

export const FORMAT_LABELS: Readonly<Record<ImageFormat, string>> = {
  png: 'PNG',
  jpeg: 'JPEG',
  gif: 'GIF',
  bmp: 'BMP',
};
export const MEDIA_TYPES: Readonly<Record<ImageFormat, string>> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
};
/* the endings the names of such files have */
export const IMAGE_ENDINGS = ['.png', '.jpg', '.jpeg', '.bmp', '.gif'] as const;
export const isImageName = (name: string): boolean => IMAGE_ENDINGS.some(ending => name.toLowerCase().endsWith(ending));

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const starts = (bytes: Uint8Array, ...first: number[]): boolean => first.every((byte, at) => bytes[at] === byte);

function pngInfo(view: DataView): ImageInfo {
  return { format: 'png', width: view.getUint32(16), height: view.getUint32(20), moves: false };
}

function bmpInfo(view: DataView): ImageInfo {
  /* the oldest header keeps the size in two bytes each; a height under nought is a picture kept from its top */
  const old = view.getUint32(14, true) === 12;
  return {
    format: 'bmp',
    width: old ? view.getUint16(18, true) : view.getInt32(18, true),
    height: old ? view.getUint16(20, true) : Math.abs(view.getInt32(22, true)),
    moves: false,
  };
}

/* the place after the blocks of data that start at a place, each with its length before it, up to an empty one */
function afterBlocks(bytes: Uint8Array, from: number): number {
  let at = from;
  while (at < bytes.length && bytes[at]) {
    at += bytes[at] + 1;
  }
  return at + 1;
}
/* how many bytes the table of colours takes that a byte of flags says is there */
const tableOf = (flags: number): number => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
function gifInfo(bytes: Uint8Array, view: DataView): ImageInfo {
  let pictures = 0;
  let at = 13 + tableOf(bytes[10]);
  while (at < bytes.length && pictures < 2) {
    if (bytes[at] === 0x21) {
      at = afterBlocks(bytes, at + 2);
    } else if (bytes[at] === 0x2c) {
      pictures++;
      at = afterBlocks(bytes, at + 11 + tableOf(bytes[at + 9]));
    } else {
      break;
    }
  }
  return { format: 'gif', width: view.getUint16(6, true), height: view.getUint16(8, true), moves: pictures > 1 };
}

/* whether the Exif part of a JPEG file at a place says the picture is shown on its side */
function onItsSide(view: DataView, from: number, to: number): boolean {
  if (to - from < 14 || view.getUint32(from) !== 0x45786966) {
    return false;
  }
  const base = from + 6;
  const little = view.getUint16(base) === 0x4949;
  const list = base + view.getUint32(base + 4, little);
  if (list + 2 > to) {
    return false;
  }
  const entries = view.getUint16(list, little);
  for (let entry = 0; entry < entries && list + 14 + entry * 12 <= to; entry++) {
    const at = list + 2 + entry * 12;
    if (view.getUint16(at, little) === 0x0112) {
      return view.getUint16(at + 8, little) >= 5;
    }
  }
  return false;
}
/* the marks of a JPEG file that say the size of the picture: every kind of frame, without the three marks among them
   that are something else */
const isFrame = (mark: number): boolean => mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark);
function jpegInfo(bytes: Uint8Array, view: DataView): ImageInfo | undefined {
  let turned = false;
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) {
      return undefined;
    }
    const mark = bytes[at + 1];
    if (mark === 0xff) {
      at++;
      continue;
    }
    const length = view.getUint16(at + 2);
    if (isFrame(mark)) {
      const [height, width] = [view.getUint16(at + 5), view.getUint16(at + 7)];
      return { format: 'jpeg', width: turned ? height : width, height: turned ? width : height, moves: false };
    }
    if (mark === 0xe1) {
      turned ||= onItsSide(view, at + 4, Math.min(at + 2 + length, bytes.length));
    }
    at += 2 + length;
  }
  return undefined;
}

/** What a file is as a picture, whatever its name says; nothing where it is no PNG, JPEG, GIF or BMP picture. */
export function imageInfo(bytes: Uint8Array): ImageInfo | undefined {
  const view = viewOf(bytes);
  try {
    const info = starts(bytes, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
      ? pngInfo(view)
      : starts(bytes, 0x47, 0x49, 0x46, 0x38)
        ? gifInfo(bytes, view)
        : starts(bytes, 0x42, 0x4d)
          ? bmpInfo(view)
          : starts(bytes, 0xff, 0xd8, 0xff)
            ? jpegInfo(bytes, view)
            : undefined;
    return info && info.width > 0 && info.height > 0 ? info : undefined;
  } catch {
    /* a file that ends before it said how large its picture is */
    return undefined;
  }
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
      bytes[to] = pixels[from + 2];
      bytes[to + 1] = pixels[from + 1];
      bytes[to + 2] = pixels[from];
    }
  }
  return bytes;
}
