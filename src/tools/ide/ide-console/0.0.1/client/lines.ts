/* What a line of an output is made of: the text in the colours its escape codes say (ANSI SGR), as a terminal shows them,
   and the files it names with a line, as a compiler, a test runner and a stack trace do, which open where they are clicked
   as they do in a JetBrains IDE. Nothing here is known of the tool that wrote it. */
import type { ConsolePlace } from '../public';

/** A file a line names, as it was written, with its line and column. */
export interface FileLink {
  readonly path: string;
  readonly line: number;
  readonly column?: number;
}
/** A piece of a line: its text, the class of its colour, and the file it names. */
export interface Piece {
  readonly text: string;
  readonly style?: string;
  readonly link?: FileLink;
}

const COLOURS = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
/* the style after the codes of one escape */
function styled(codes: string, now: { colour: string; bold: boolean }): { colour: string; bold: boolean } {
  let next = now;
  const all = (codes || '0').split(';').map(Number);
  for (let at = 0; at < all.length; at++) {
    const code = all[at] ?? 0;
    if (code === 0) {
      next = { colour: '', bold: false };
    } else if (code === 1) {
      next = { ...next, bold: true };
    } else if (code === 22) {
      next = { ...next, bold: false };
    } else if (code === 39) {
      next = { ...next, colour: '' };
    } else if (code >= 30 && code <= 37) {
      next = { ...next, colour: COLOURS[code - 30] ?? '' };
    } else if (code >= 90 && code <= 97) {
      next = { ...next, colour: COLOURS[code - 90] ?? '' };
    } else if (code === 38 || code === 48) {
      /* a colour of a palette or by its parts is left as the text's: 5;n or 2;r;g;b follow */
      at += all[at + 1] === 5 ? 2 : 4;
    }
  }
  return next;
}

/* an escape code: a colour, another command of the screen, a title of the window, or a choice of characters or keys.
   The escape character that begins each and the bell that may end a title are written as what they are */
const [ESC, BELL] = ['\u001b', '\u0007'];
const ESCAPE = new RegExp(
  String.raw`${ESC}(?:\[([\d;]*)m|\[[\d;?]*[A-Za-z]|\][^${BELL}${ESC}]*(?:${BELL}|${ESC}\\)|[()][A-Z0-9]|[=>])`,
  'g',
);

/* where in a file: (12,5) as MSBuild and tsc write it, :12:5 as most do, :line 12 as .NET's stack traces, and
   ", line 12 as Python's */
const PLACE = /\((\d{1,7})(?:,(\d{1,7}))?\)|:(\d{1,7})(?::(\d{1,7}))?|:line (\d{1,7})|", line (\d{1,7})/g;
/* what no file name holds, as a compiler writes one without quotes */
const APART = /[\s:()'"<>|*?,]/;
/* the ending of a file, in the last characters of its path */
const ENDING = /[^\\/]\.[A-Za-z][A-Za-z0-9]{0,7}$/;

/* where the file starts whose place begins at `to`, from no further back than `least`; `to` where none is there */
function startOf(text: string, to: number, least: number): number {
  /* Python writes its files in quotes, in which a space is part of the name */
  if (text.startsWith('", line', to)) {
    const quote = text.lastIndexOf('"', to - 1);
    return quote >= least ? quote + 1 : to;
  }
  let at = to;
  while (at > least && !APART.test(text.charAt(at - 1))) {
    at--;
  }
  const before = text.slice(Math.max(at - 5, least), at);
  if (before.endsWith('file:')) {
    /* file:///C:/a.ts stops at the drive first */
    return at - 5;
  }
  if (/(?:^|[^A-Za-z])[A-Za-z]:$/.test(before) && /[\\/]/.test(text.charAt(at))) {
    const drive = at - 2;
    return text.slice(Math.max(drive - 8, least), drive) === 'file:///' ? drive - 8 : drive;
  }
  return at;
}

function linked(text: string, style: string | undefined): Piece[] {
  const pieces: Piece[] = [];
  let from = 0;
  /* where the last place ended: no file starts before it */
  let least = 0;
  const plain = (to: number): void => {
    if (to > from) {
      pieces.push({ text: text.slice(from, to), ...(style ? { style } : {}) });
    }
  };
  for (const found of text.matchAll(PLACE)) {
    const [whole] = found;
    /* a place is written in one of a few forms, so the groups of the others hold nothing */
    const places: ReadonlyArray<string | undefined> = found.slice(1);
    const [line, column] = places.filter(one => one !== undefined).map(Number);
    const at = startOf(text, found.index, least);
    const path = text.slice(at, found.index);
    least = found.index + whole.length;
    /* the host of an address is no file */
    if (!line || path.startsWith('//') || !ENDING.test(path.slice(-12))) {
      continue;
    }
    plain(at);
    pieces.push({
      text: path + whole,
      ...(style ? { style } : {}),
      link: {
        path: path.replace(/^file:\/\/(?=\/)/, '').replace(/^\/(?=[A-Za-z]:)/, ''),
        line,
        ...(column ? { column } : {}),
      },
    });
    from = least;
  }
  plain(text.length);
  return pieces;
}

/** The pieces of a line. What a carriage return wrote over is left out, as a terminal shows the last of it alone. */
export function piecesOf(line: string): Piece[] {
  const whole = line.replace(/(?<!\r)\r+$/, '');
  const text = whole.slice(whole.lastIndexOf('\r') + 1);
  const pieces: Piece[] = [];
  let now = { colour: '', bold: false };
  let from = 0;
  const styleOf = (): string | undefined =>
    [now.colour && `con-${now.colour}`, now.bold && 'con-bold'].filter(Boolean).join(' ') || undefined;
  for (const found of text.matchAll(ESCAPE)) {
    pieces.push(...linked(text.slice(from, found.index), styleOf()));
    if (found[1] !== undefined) {
      now = styled(found[1], now);
    }
    from = found.index + found[0].length;
  }
  pieces.push(...linked(text.slice(from), styleOf()));
  return pieces;
}

const slashed = (path: string): string => path.replaceAll('\\', '/').replace(/(?<!\/)\/+$/, '');

/** The address of a file from the project's root, by the path a command wrote and where the command ran; undefined where
    it lies outside the project. */
export function addressIn(place: ConsolePlace | undefined, path: string): string | undefined {
  if (!place) {
    return undefined;
  }
  const written = slashed(path);
  const parts: string[] = [];
  for (const part of (/^(\/|[A-Za-z]:\/)/.test(written) ? written : `${slashed(place.folder)}/${written}`).split('/')) {
    if (part === '..') {
      parts.pop();
    } else if (part !== '.') {
      parts.push(part);
    }
  }
  const whole = parts.join('/');
  const root = `${slashed(place.root)}/`;
  /* Windows names one folder in capitals and small letters alike */
  const same = /^[A-Za-z]:/.test(root) ? whole.toLowerCase().startsWith(root.toLowerCase()) : whole.startsWith(root);
  return same ? [slashed(place.at), whole.slice(root.length)].filter(Boolean).join('/') : undefined;
}
