/* The text of a page of a PDF file, for the pages and the service alike. A PDF holds pieces of text at places on a page and
   nothing of lines, paragraphs or sentences, so those are worked out here from where the pieces are, how large they are
   and what they say. The same file reads the same on both sides, so a passage a person marks on the page is the one the
   checks and the agent find. Nothing here reads a file or draws. */

/* a piece of text as PDF.js gives it: what it says, its place and the size of its letters, in points from the top left
   of the page */

import { nth } from '../../../../core/platform/present';
export interface PdfGiven {
  readonly text: string;
  readonly x: number;
  /* the line the letters stand on */
  readonly base: number;
  readonly width: number;
  readonly size: number;
}
/* a piece where it is in the text of its page: its letters are those from `from` on */
export interface PdfPiece extends PdfGiven {
  readonly from: number;
}
/* a stretch of the text of a page, `to` not in it */
export interface PdfRange {
  readonly from: number;
  readonly to: number;
}
export interface PdfPage {
  /* counted from 1 */
  readonly number: number;
  readonly width: number;
  readonly height: number;
  /* what the page says, each paragraph on a line of its own */
  readonly text: string;
  readonly pieces: readonly PdfPiece[];
  readonly paragraphs: readonly PdfRange[];
  readonly sentences: readonly PdfRange[];
}
/* a place on a page, in points from its top left */
export interface PdfBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
/* what finds a passage again: the page it was on, what it says, and a little of what stands before and after it, which
   tells it from another place that says the same */
export interface PdfQuote {
  readonly page: number;
  readonly quote: string;
  readonly before?: string;
  readonly after?: string;
}

interface Line {
  readonly pieces: PdfGiven[];
  readonly x: number;
  readonly base: number;
  readonly size: number;
  readonly right: number;
}

const last = <T>(list: readonly T[]): T | undefined => list[list.length - 1];

/* the pieces on one line, in the order the page has them: a piece on another base line starts a new one, and so does one
   that starts left of where the line is */
function linesOf(given: readonly PdfGiven[]): Line[] {
  const lines: Line[] = [];
  let pieces: PdfGiven[] = [];
  const close = (): void => {
    if (pieces.some(piece => piece.text.trim())) {
      /* the size most of its letters have: a small number of a footnote does not make the line smaller */
      const letters = new Map<number, number>();
      for (const piece of pieces) {
        letters.set(piece.size, (letters.get(piece.size) ?? 0) + piece.text.trim().length);
      }
      const size = nth(
        [...letters].sort((a, b) => b[1] - a[1]),
        0,
      )[0];
      const main = pieces.find(piece => piece.size === size && piece.text.trim()) ?? nth(pieces, 0);
      lines.push({
        pieces,
        x: Math.min(...pieces.filter(piece => piece.text.trim()).map(piece => piece.x)),
        base: main.base,
        size,
        right: Math.max(...pieces.map(piece => piece.x + piece.width)),
      });
    }
    pieces = [];
  };
  for (const piece of given) {
    if (!piece.text) {
      continue;
    }
    const before = last(pieces);
    if (before) {
      const size = Math.max(before.size, piece.size);
      const moved = Math.abs(piece.base - before.base) > size * 0.6;
      const back = piece.x < before.x + before.width - size * 1.5 && piece.x < before.x;
      if (moved || back) {
        close();
      }
    }
    pieces.push(piece);
  }
  close();
  return lines;
}

/* what starts an entry of a list: a bullet, a dash, or a number or letter with a point or bracket */
const ENTRY = /^\s*(?:[•◦▪‣●○■–—*-]\s|\(?(?:\d{1,3}|[a-zA-Z])[.)]\s)/;
/* what a sentence ends in, quotes and brackets after it included */
const ENDS = /[.!?…:]["'”’»)\]]*\s*$/;
const said = (line: Line): string => line.pieces.map(piece => piece.text).join('');

/* whether a line starts a paragraph after the lines there are of the one before it */
function starts(lines: readonly Line[], line: Line, right: number): boolean {
  const before = last(lines);
  if (!before) {
    return true;
  }
  if (Math.abs(line.size - before.size) > before.size * 0.08) {
    return true;
  }
  const step = line.base - before.base;
  const text = said(line);
  if (step <= 0) {
    /* the next column: the paragraph goes on there where its sentence does */
    return ENDS.test(said(before)) || !/^\s*[\p{Ll}\d]/u.test(text);
  }
  const usual = lines.length > 1 ? before.base - nth(lines, lines.length - 2).base : 0;
  if (step > (usual > 0 ? usual * 1.25 : line.size * 1.75)) {
    return true;
  }
  if (ENTRY.test(text)) {
    return true;
  }
  const left = Math.min(...lines.slice(lines.length > 1 ? 1 : 0).map(one => one.x));
  if (ENDS.test(said(before))) {
    /* a first line that is set in, and a line before it that ended well before the others do */
    return (
      (line.x > left + line.size * 0.8 && !ENTRY.test(said(nth(lines, 0)))) ||
      before.right < right - (right - before.x) * 0.25
    );
  }
  return false;
}

/* a sentence goes on after these, whose point is of a word made short */
const SHORT =
  /(?:^|[\s([])(?:e\.g|i\.e|cf|vs|etc|approx|ca|incl|excl|resp|viz|al|Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|Inc|Ltd|Co|Corp|No|Nos|Nr|Fig|Figs|Eq|Eqs|Sec|Ch|Vol|pp?|Art|Ref|Refs|Tab|App|Ed|Eds|bijv|bv|enz|blz|ir|ing|drs|z\.o\.z|[A-Z])\.\s*$/;
/* always followed by what they number or name, whatever it starts with; the others end a sentence before a capital */
const ENDING_TOO = /(?:^|[\s([])(?:etc|al|Inc|Ltd|Co|Corp|Jr|Sr|enz)\.\s*$/;

/* the sentences of a text, each without the space around it */
export function sentencesIn(text: string): PdfRange[] {
  const found: Array<{ from: number; to: number }> = [];
  for (const { segment, index } of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)) {
    const before = last(found);
    const so = before ? text.slice(before.from, index) : '';
    const goesOn =
      !!before &&
      ((SHORT.test(so) && !(ENDING_TOO.test(so) && /^\p{Lu}/u.test(segment))) ||
        /* the number of an entry of a list */
        /^\s*\(?(?:\d{1,3}|[a-zA-Z])[.)]\s*$/.test(so) ||
        /^\s*[\p{Ll},;)\]]/u.test(segment));
    if (goesOn) {
      before.to = index + segment.length;
    } else {
      found.push({ from: index, to: index + segment.length });
    }
  }
  return found.map(one => trimmed(text, one)).filter(one => one.to > one.from);
}

/* a stretch of a text without the space at its ends */
export function trimmed(text: string, range: PdfRange): PdfRange {
  let { from, to } = range;
  while (from < to && /\s/.test(nth(text, from))) {
    from++;
  }
  while (to > from && /\s/.test(nth(text, to - 1))) {
    to--;
  }
  return { from, to };
}

/** A page made of the pieces of text on it, in the order the file has them: its text, and where its paragraphs and its
    sentences are in it. A word cut at the end of a line is one word again, and a line of a paragraph follows the one
    before it after a space. */
export function pageOf(number: number, width: number, height: number, given: readonly PdfGiven[]): PdfPage {
  const lines = linesOf(given);
  const groups: Line[][] = [];
  for (const line of lines) {
    const group = last(groups);
    const right = Math.max(...(group ?? [line]).map(one => one.right));
    if (!group || starts(group, line, Math.max(right, columnRight(lines, line)))) {
      groups.push([line]);
    } else {
      group.push(line);
    }
  }
  let text = '';
  const pieces: PdfPiece[] = [];
  const paragraphs: PdfRange[] = [];
  const sentences: PdfRange[] = [];
  for (const group of groups) {
    if (text) {
      text += '\n';
    }
    const from = text.length;
    for (const line of group) {
      if (text.length > from) {
        const cut = /\p{L}[-\u00ad\u2010]\s*$/u.exec(text.slice(from));
        if (cut && /^\s*\p{Ll}/u.test(said(line))) {
          text = text.trimEnd().slice(0, -1);
        } else if (!/\s$/.test(text)) {
          text += ' ';
        }
      }
      let before: PdfGiven | undefined;
      for (const piece of line.pieces) {
        /* a gap between two pieces is a space the file did not write */
        const gap = before ? piece.x - before.x - before.width : 0;
        if (before && gap > piece.size * 0.18 && !/\s$/.test(text) && !/^\s/.test(piece.text)) {
          text += ' ';
        }
        pieces.push({ ...piece, from: text.length });
        text += piece.text.replace(/[\n\r\t]/g, ' ');
        before = piece;
      }
    }
    const range = trimmed(text, { from, to: text.length });
    paragraphs.push(range);
    for (const one of sentencesIn(text.slice(range.from, range.to))) {
      sentences.push({ from: range.from + one.from, to: range.from + one.to });
    }
  }
  return { number, width, height, text, pieces, paragraphs, sentences };
}
/* where the lines of the column of a line end: of those near it that start where it does, since a page may have text over
   its whole width above its columns or below them */
const columnRight = (lines: readonly Line[], line: Line): number =>
  Math.max(
    ...lines
      .filter(one => Math.abs(one.x - line.x) < line.size * 3 && Math.abs(one.base - line.base) < line.size * 6)
      .map(one => one.right),
  );

/* the stretch of a list a place in the text is in */
export const rangeAt = (ranges: readonly PdfRange[], at: number): PdfRange | undefined =>
  ranges.find(range => at >= range.from && at < range.to);

/** The letters of a piece that are in a stretch of the text, as parts of its width from 0 to 1. How wide its letters are
    is measured by the page that draws (measure); the service, which draws nothing, takes them as equally wide. */
export function boxesOf(
  page: PdfPage,
  range: PdfRange,
  measure: (text: string) => number = text => text.length,
): PdfBox[] {
  const boxes: PdfBox[] = [];
  for (const piece of page.pieces) {
    const from = Math.max(range.from, piece.from) - piece.from;
    const to = Math.min(range.to, piece.from + piece.text.length) - piece.from;
    if (to <= from || !piece.text.slice(from, to).trim()) {
      continue;
    }
    const whole = measure(piece.text) || 1;
    const start = piece.x + (piece.width * measure(piece.text.slice(0, from))) / whole;
    const end = piece.x + (piece.width * measure(piece.text.slice(0, to))) / whole;
    const y = piece.base - piece.size * 0.9;
    const height = piece.size * 1.18;
    const before = last(boxes);
    /* the pieces of one line are one box */
    if (
      before &&
      Math.abs(before.y - y) < piece.size * 0.4 &&
      start >= before.x &&
      start - before.x - before.width < piece.size
    ) {
      const top = Math.min(before.y, y);
      boxes[boxes.length - 1] = {
        x: before.x,
        y: top,
        width: Math.max(before.x + before.width, end) - before.x,
        height: Math.max(before.y + before.height, y + height) - top,
      };
    } else {
      boxes.push({ x: start, y, width: end - start, height });
    }
  }
  return boxes;
}
