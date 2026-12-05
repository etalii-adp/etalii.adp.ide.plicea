/* What of a file is text (research R8, R9): a file that reads as UTF-8, with or without a byte order mark, or as UTF-16
   with one, holds no NUL character and is at most 2 MB. Any other file is listed and never opened, and what is said of
   it is why. A document that is an .adp of its own is read by its tool, and is read up to 16 MB. A file's version is
   the SHA-256 of its bytes: it is another whenever the content is. */
import { createHash } from 'node:crypto';
import { isAdpDocument } from '../src/storage/rules';

/* the most that is opened as text */
export const LARGEST = 2 * 1024 * 1024;
/* the most that is read of a document that is an .adp of its own: its tool reads it and no person reads it as text,
   and a drawing of five thousand objects with two hundred thousand points is 3 MB (spec 100, SC-005) */
export const LARGEST_DOCUMENT = 16 * 1024 * 1024;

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
export const TOO_LARGE_DOCUMENT = 'It is larger than 16 MB, which is the most that is read as a document.';
export const NOT_TEXT = 'It is not text: it does not read as UTF-8, or as UTF-16 with a byte order mark.';

/* the most the file at a path holds to be read, and what is said of one that holds more; a file whose path is not
   said is a text */
const limitOf = (path = ''): { most: number; said: string } =>
  isAdpDocument(path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1))
    ? { most: LARGEST_DOCUMENT, said: TOO_LARGE_DOCUMENT }
    : { most: LARGEST, said: TOO_LARGE };
/* the size of a file says enough where it is too large: its bytes are never read */
export const tooLarge = (size: number, path?: string): boolean => size > limitOf(path).most;
/* what is said of a file at a path that is too large */
export const tooLargeSaid = (path?: string): string => limitOf(path).said;

/* a file's text as its bytes hold it, with the line endings it has */
function decodedOf(bytes: Uint8Array, path?: string): Read {
  if (tooLarge(bytes.length, path)) return { notText: tooLargeSaid(path) };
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
  return { text, encoding, mark };
}
/* a file as a page is sent it: its text with \n at the end of every line, however the file ends them */
export function read(bytes: Uint8Array, path?: string): Read {
  const raw = decodedOf(bytes, path);
  return 'notText' in raw ? raw : { ...raw, text: raw.text.replace(/\r\n?/g, '\n') };
}

/* ---- saving (research R9) -------------------------------------------------------------------------------------- */

/* the lines of a text, and what each ends in: nothing for a last line without a newline */
function linesOf(raw: string): { lines: string[]; endings: string[] } {
  const lines: string[] = [];
  const endings: string[] = [];
  const ending = /\r\n|\r|\n/g;
  let from = 0;
  for (let found = ending.exec(raw); found; found = ending.exec(raw)) {
    lines.push(raw.slice(from, found.index));
    endings.push(found[0]);
    from = ending.lastIndex;
  }
  if (from < raw.length) {
    lines.push(raw.slice(from));
    endings.push('');
  }
  return { lines, endings };
}
/* the ending most lines have, and of as many the one that comes first; that of Unix where no line has one */
function mostOf(endings: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const ending of endings) if (ending) counts.set(ending, (counts.get(ending) ?? 0) + 1);
  let most = '\n';
  let count = 0;
  for (const [ending, times] of counts)
    if (times > count) {
      most = ending;
      count = times;
    }
  return most;
}
/* how many lines are compared before two texts are taken to differ too much to say which line was which */
const FARTHEST = 2000;
/* For each line of the new text, the line of the old text it is: the same line where it was not edited, and the line
   it stands in the place of where it was. Lines that are the same are found by the shortest way from the one text to
   the other (Myers); nothing where a line is new. */
function wasOf(old: readonly string[], now: readonly string[]): (number | undefined)[] {
  const was: (number | undefined)[] = new Array(now.length).fill(undefined);
  let start = 0;
  while (start < old.length && start < now.length && old[start] === now[start]) was[start] = start++;
  let endOld = old.length;
  let endNow = now.length;
  while (endOld > start && endNow > start && old[endOld - 1] === now[endNow - 1]) was[--endNow] = --endOld;
  const [n, m] = [endOld - start, endNow - start];
  /* a line of each text in turn, where one stands in the place of the other */
  const beside = (fromOld: number, toOld: number, fromNow: number, toNow: number): void => {
    for (let at = 0; fromOld + at < toOld && fromNow + at < toNow; at++) was[fromNow + at] = fromOld + at;
  };
  if (!n || !m) return was;
  const limit = Math.min(n + m, FARTHEST);
  const offset = limit + 1;
  const trace: Int32Array[] = [];
  let furthest = new Int32Array(2 * limit + 3);
  let reached = -1;
  search: for (let d = 0; d <= limit; d++) {
    trace.push(furthest.slice());
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && furthest[offset + k - 1] < furthest[offset + k + 1])
          ? furthest[offset + k + 1]
          : furthest[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && old[start + x] === now[start + y]) {
        x++;
        y++;
      }
      furthest[offset + k] = x;
      if (x >= n && y >= m) {
        reached = d;
        break search;
      }
    }
  }
  if (reached < 0) {
    /* too much differs: each line is taken for the one at its place */
    beside(start, endOld, start, endNow);
    return was;
  }
  /* back along the way that was found: the lines that are the same, and between them the ones that changed */
  let [x, y] = [n, m];
  let [gapOld, gapNow] = [n, m];
  for (let d = reached; d >= 0; d--) {
    const before = trace[d];
    const k = x - y;
    const previous =
      d === 0 ? 0 : k === -d || (k !== d && before[offset + k - 1] < before[offset + k + 1]) ? k + 1 : k - 1;
    const fromX = d === 0 ? 0 : before[offset + previous];
    const fromY = d === 0 ? 0 : fromX - previous;
    /* the end of this step is a run of lines that are the same */
    const [midX, midY] = d === 0 ? [0, 0] : previous === k + 1 ? [fromX, fromY + 1] : [fromX + 1, fromY];
    if (x > midX) {
      beside(start + x, start + gapOld, start + y, start + gapNow);
      for (let at = 0; at < x - midX; at++) was[start + midY + at] = start + midX + at;
      [gapOld, gapNow] = [midX, midY];
    }
    [x, y] = [fromX, fromY];
  }
  beside(start, start + gapOld, start, start + gapNow);
  return was;
}
function encoded(written: string, encoding: Encoding, mark: boolean): Uint8Array {
  const bytes =
    encoding === 'utf-8'
      ? Buffer.from(written, 'utf8')
      : encoding === 'utf-16le'
        ? Buffer.from(written, 'utf16le')
        : Buffer.from(written, 'utf16le').swap16();
  const marks = { 'utf-8': [0xef, 0xbb, 0xbf], 'utf-16le': [0xff, 0xfe], 'utf-16be': [0xfe, 0xff] };
  return mark ? Buffer.concat([Buffer.from(marks[encoding]), bytes]) : bytes;
}
/* A file as it is saved: bytes is the file as it is, and written the text of it as a page has it now, with \n at the
   end of every line. A line that was not edited keeps the ending it had, a line that was edited the ending of the
   line it was, and a new line gets the ending most lines of the file have. The last line has a newline where the
   written text has one. The encoding and the byte order mark stay. The path says which file it is, for how large it
   may be. */
export function saved(bytes: Uint8Array, written: string, path?: string): Uint8Array {
  const was = decodedOf(bytes, path);
  if ('notText' in was) throw new Error(`The file is not text, and is not saved as text. ${was.notText}`);
  const old = linesOf(was.text);
  const now = linesOf(written);
  const most = mostOf(old.endings);
  /* where every line ends the same, no line has to be found again */
  const mixed = old.endings.some(ending => ending && ending !== most);
  const from = mixed ? wasOf(old.lines, now.lines) : [];
  const text = now.lines
    .map((line, at) => line + (now.endings[at] ? (from[at] !== undefined && old.endings[from[at]]) || most : ''))
    .join('');
  return encoded(text, was.encoding, was.mark);
}
/* a new file with a text: UTF-8 without a byte order mark, and the line endings of Unix */
export const fresh = (written: string): Uint8Array => Buffer.from(written, 'utf8');
