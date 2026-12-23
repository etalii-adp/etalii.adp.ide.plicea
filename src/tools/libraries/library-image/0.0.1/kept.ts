/* What a picture file says beside its picture, kept where the file is written anew: of a JPEG file its Exif part, as when
   and with what a photo was taken, and of a PNG file how large it is meant to be printed. What only held for the picture
   as it was is taken out of it: how it is to be turned, since the new picture stands upright, and the small picture some
   files carry, which would show what was cropped off or covered. */
import { imageInfo, jpegParts, orientationIn, pngParts } from './format';

/** What is kept of a file, whole parts as they stand in it. */
export interface Kept {
  readonly format: 'jpeg' | 'png';
  readonly part: Uint8Array;
}

/* how many bytes a value of each type of Exif takes */
const TAKES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8] as const;
const MAKER_NOTE = 0x927c;
const EXIF_LIST = 0x8769;
/* the Exif part made to fit another picture: upright, without its small picture and without what the maker of the camera
   noted in a form of its own, which may hold a picture too. Nothing where it cannot be read. */
function refitted(part: Uint8Array): Uint8Array | undefined {
  const made = part.slice();
  const view = new DataView(made.buffer);
  /* the mark and the length of the part come before what it holds */
  const from = 4;
  const base = from + 6;
  try {
    const upright = orientationIn(made, from, made.length);
    const little = view.getUint16(base) === 0x4949;
    if (upright) {
      view.setUint16(upright.at, 1, upright.little);
    }
    const first = base + view.getUint32(base + 4, little);
    const lists = [first];
    for (const list of lists) {
      const entries = view.getUint16(list, little);
      for (let entry = 0; entry < entries; entry++) {
        const at = list + 2 + entry * 12;
        const tag = view.getUint16(at, little);
        if (tag === EXIF_LIST && list === first) {
          lists.push(base + view.getUint32(at + 8, little));
        } else if (tag === MAKER_NOTE) {
          const takes = (TAKES[view.getUint16(at + 2, little)] ?? 1) * view.getUint32(at + 4, little);
          const place = takes > 4 ? base + view.getUint32(at + 8, little) : at + 8;
          made.fill(0, place, place + takes);
        }
      }
    }
    /* the list of the small picture comes after the first: it is not led to, and is emptied with its picture */
    const next = first + 2 + view.getUint16(first, little) * 12;
    const second = view.getUint32(next, little);
    if (second) {
      view.setUint32(next, 0, little);
      const list = base + second;
      const entries = view.getUint16(list, little);
      let [place, length] = [0, 0];
      for (let entry = 0; entry < entries; entry++) {
        const at = list + 2 + entry * 12;
        const tag = view.getUint16(at, little);
        if (tag === 0x0201) {
          place = base + view.getUint32(at + 8, little);
        } else if (tag === 0x0202) {
          length = view.getUint32(at + 8, little);
        }
      }
      if (place) {
        made.fill(0, place, place + length);
      }
      made.fill(0, list, list + 2 + entries * 12 + 4);
    }
    return made;
  } catch {
    return undefined;
  }
}

/** What a picture file says that is kept where it is written anew; nothing where it says nothing of the kind. */
export function keptOf(bytes: Uint8Array): Kept | undefined {
  const format = imageInfo(bytes)?.format;
  if (format === 'jpeg') {
    for (const { mark, at, length } of jpegParts(bytes)) {
      if (mark === 0xe1 && length > 14 && String.fromCharCode(...bytes.subarray(at, at + 4)) === 'Exif') {
        const part = refitted(bytes.subarray(at - 4, at + length));
        return part && { format, part };
      }
    }
  }
  if (format === 'png') {
    for (const { name, at, length } of pngParts(bytes)) {
      if (name === 'pHYs') {
        return { format, part: bytes.slice(at - 8, at + length + 4) };
      }
    }
  }
  return undefined;
}
/** A picture file with what was kept of the one it is written over, where both are of one format. */
export function withKept(bytes: Uint8Array, kept: Kept | undefined): Uint8Array {
  if (!kept || imageInfo(bytes)?.format !== kept.format) {
    return bytes;
  }
  /* after the first mark of a JPEG file, and after the head of a PNG file */
  let place = 2;
  if (kept.format === 'png') {
    place = 33;
    if ([...pngParts(bytes)].some(({ name }) => name === 'pHYs')) {
      return bytes;
    }
  }
  const made = new Uint8Array(bytes.length + kept.part.length);
  made.set(bytes.subarray(0, place));
  made.set(kept.part, place);
  made.set(bytes.subarray(place), place + kept.part.length);
  return made;
}
