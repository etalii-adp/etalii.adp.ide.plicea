/* What of a file is text (research R8, R9): a file that reads as UTF-8, with or without a byte order mark, or as UTF-16
   with one, holds no NUL character and is at most 2 MB. Any other file is listed and never opened, and what is said of
   it is why. A file's version is the SHA-256 of its bytes: it is another whenever the content is. */
import { createHash } from 'node:crypto';

/* the most that is opened as text */
export const LARGEST = 2 * 1024 * 1024;

export type Encoding = 'utf-8' | 'utf-16le' | 'utf-16be';
export interface Text {
  /* the text, with \n at the end of every line */
  text: string;
  encoding: Encoding;
  /* whether the file starts with a byte order mark */
  mark: boolean;
}
/* a file as it is read: its text, or why it is not opened */
export type Read = Text | { notText: string };

export const versionOf = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const startsWith = (bytes: Uint8Array, ...mark: number[]): boolean =>
  bytes.length >= mark.length && mark.every((byte, at) => bytes[at] === byte);
function decoded(bytes: Uint8Array, encoding: 'utf-8' | 'utf-16le'): string | undefined {
  try {
    return new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return undefined;
  }
}
/* the same bytes with each two the other way around, as UTF-16 with the high byte first has them; half a letter at
   the end stays, and does not read */
function swapped(bytes: Uint8Array): Uint8Array {
  const made = new Uint8Array(bytes);
  for (let at = 0; at + 1 < bytes.length; at += 2) {
    made[at] = bytes[at + 1];
    made[at + 1] = bytes[at];
  }
  return made;
}

export const TOO_LARGE = 'It is larger than 2 MB, which is the most that is opened as text.';
export const NOT_TEXT = 'It is not text: it does not read as UTF-8, or as UTF-16 with a byte order mark.';

/* the size of a file says enough where it is too large: its bytes are never read */
export const tooLarge = (size: number): boolean => size > LARGEST;

export function read(bytes: Uint8Array): Read {
  if (tooLarge(bytes.length)) return { notText: TOO_LARGE };
  let encoding: Encoding = 'utf-8';
  let mark = true;
  let text: string | undefined;
  if (startsWith(bytes, 0xef, 0xbb, 0xbf)) text = decoded(bytes.subarray(3), 'utf-8');
  else if (startsWith(bytes, 0xff, 0xfe)) {
    encoding = 'utf-16le';
    text = decoded(bytes.subarray(2), 'utf-16le');
  } else if (startsWith(bytes, 0xfe, 0xff)) {
    encoding = 'utf-16be';
    text = decoded(swapped(bytes.subarray(2)), 'utf-16le');
  } else {
    mark = false;
    text = decoded(bytes, 'utf-8');
  }
  if (text === undefined || text.includes('\0')) return { notText: NOT_TEXT };
  return { text: text.replace(/\r\n?/g, '\n'), encoding, mark };
}
