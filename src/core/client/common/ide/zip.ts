/* A ZIP archive of files as they are, made in the page: what Save As downloads of a folder in a browser that cannot
   write a folder of the computer itself (save-as.ts). The files are stored and not compressed, which every program
   that opens a ZIP reads, and their names are written as UTF-8 and said to be. An archive of more than 65535 files or
   of 4 GB is no ZIP without its 64-bit extension, which this does not write: it is refused. */
import { present } from '../../../platform/present';

/* the most an archive holds that is written without the 64-bit extension of ZIP */
export const ZIP_MOST_FILES = 0xffff;
export const ZIP_MOST_BYTES = 0xffffffff;

const TABLE = ((): Uint32Array => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

/* the CRC-32 of some bytes, as ZIP checks a file with */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let at = 0; at < bytes.length; at++) {
    crc =
      present(
        TABLE[(crc ^ present(bytes[at], 'bytes[at]')) & 0xff],
        "TABLE[(crc ^ present(bytes[at], 'bytes[at]')) & 0xff]",
      ) ^
      (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/* a moment as the date and the time of a ZIP entry: to two seconds, in local time */
function dosOf(when: Date): { time: number; date: number } {
  const year = Math.max(1980, when.getFullYear());
  return {
    time: (when.getHours() << 11) | (when.getMinutes() << 5) | Math.floor(when.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(),
  };
}

/* A ZIP archive of files, each by its path in it, with / between its parts. Refused (thrown) where there are more
   files or more bytes than a ZIP without its 64-bit extension holds. */
export function zipOf(
  files: ReadonlyArray<{ path: string; bytes: Uint8Array }>,
  when = new Date(),
): Uint8Array<ArrayBuffer> {
  if (files.length > ZIP_MOST_FILES) {
    throw new Error(`A ZIP archive holds ${ZIP_MOST_FILES} files at most.`);
  }
  const encoder = new TextEncoder();
  const { time, date } = dosOf(when);
  const names = files.map(file => encoder.encode(file.path));
  const locals = files.reduce(
    (sum, file, at) => sum + 30 + present(names[at], 'names[at]').length + file.bytes.length,
    0,
  );
  const central = names.reduce((sum, name) => sum + 46 + name.length, 0);
  if (locals + central + 22 > ZIP_MOST_BYTES) {
    throw new Error('A ZIP archive holds 4 GB at most.');
  }
  const out = new Uint8Array(locals + central + 22);
  const view = new DataView(out.buffer);
  let at = 0;
  const offsets: number[] = [];
  const crcs: number[] = [];
  /* the header every entry has before its bytes, and the bytes */
  files.forEach((file, index) => {
    const name = present(names[index], 'names[index]');
    const crc = crc32(file.bytes);
    offsets.push(at);
    crcs.push(crc);
    view.setUint32(at, 0x04034b50, true);
    view.setUint16(at + 4, 20, true);
    view.setUint16(at + 6, 0x0800, true);
    view.setUint16(at + 8, 0, true);
    view.setUint16(at + 10, time, true);
    view.setUint16(at + 12, date, true);
    view.setUint32(at + 14, crc, true);
    view.setUint32(at + 18, file.bytes.length, true);
    view.setUint32(at + 22, file.bytes.length, true);
    view.setUint16(at + 26, name.length, true);
    view.setUint16(at + 28, 0, true);
    out.set(name, at + 30);
    out.set(file.bytes, at + 30 + name.length);
    at += 30 + name.length + file.bytes.length;
  });
  /* the central directory, which is what a program that opens the archive reads first */
  const start = at;
  files.forEach((file, index) => {
    const name = present(names[index], 'names[index]');
    view.setUint32(at, 0x02014b50, true);
    view.setUint16(at + 4, 20, true);
    view.setUint16(at + 6, 20, true);
    view.setUint16(at + 8, 0x0800, true);
    view.setUint16(at + 10, 0, true);
    view.setUint16(at + 12, time, true);
    view.setUint16(at + 14, date, true);
    view.setUint32(at + 16, present(crcs[index], 'crcs[index]'), true);
    view.setUint32(at + 20, file.bytes.length, true);
    view.setUint32(at + 24, file.bytes.length, true);
    view.setUint16(at + 28, name.length, true);
    out.set(name, at + 46);
    view.setUint32(at + 42, present(offsets[index], 'offsets[index]'), true);
    at += 46 + name.length;
  });
  /* the end of the central directory */
  view.setUint32(at, 0x06054b50, true);
  view.setUint16(at + 8, files.length, true);
  view.setUint16(at + 10, files.length, true);
  view.setUint32(at + 12, at - start, true);
  view.setUint32(at + 16, start, true);
  return out;
}
