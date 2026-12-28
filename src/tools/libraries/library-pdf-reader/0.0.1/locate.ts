/* Finds a passage of a PDF document again, by its words and what stood around it. */
import { type PdfGiven, type PdfPage, type PdfQuote, type PdfRange, trimmed } from './text';
import { leading, nth } from '../../../../core/platform/present';

/* What two texts are compared by: letters alone, so that a space, the end of a line, a hyphen a word was cut with and a
   ligature make no difference; and where in the text each of them is. */
function compared(text: string): { text: string; at: number[] } {
  let out = '';
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (/[\s\u00ad\u2010\u2011-]/.test(nth(text, i))) {
      continue;
    }
    const plain = nth(text, i).normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
    for (const letter of plain) {
      out += letter;
      at.push(i);
    }
  }
  return { text: out, at };
}
/* how much of what stood around a passage stands around a place: letters that are the same, counted from the place */
function around(text: string, from: number, to: number, before: string, after: string): number {
  let same = 0;
  while (same < before.length && text[from - 1 - same] === before[before.length - 1 - same]) {
    same++;
  }
  let next = 0;
  while (next < after.length && text[to + next] === after[next]) {
    next++;
  }
  return same + next;
}

/** Where a passage is now: on the page it was on, at the place whose surroundings are most like those it had, or on
    another page where its own no longer has it, the nearest first. Nothing where the file no longer says it. */
export function locate(pages: readonly PdfPage[], quoted: PdfQuote): (PdfRange & { page: number }) | undefined {
  const quote = compared(quoted.quote).text;
  if (!quote) {
    return undefined;
  }
  const before = compared(quoted.before ?? '').text;
  const after = compared(quoted.after ?? '').text;
  const order = [...pages].sort((a, b) => Math.abs(a.number - quoted.page) - Math.abs(b.number - quoted.page));
  for (const page of order) {
    const { text, at } = compared(page.text);
    let best: { from: number; to: number; like: number } | undefined;
    for (let from = text.indexOf(quote); from >= 0; from = text.indexOf(quote, from + 1)) {
      const to = from + quote.length;
      const like = around(text, from, to, before, after);
      if (!best || like > best.like) {
        best = { from: nth(at, from), to: nth(at, to - 1) + 1, like };
      }
    }
    if (best) {
      return { page: page.number, from: best.from, to: best.to };
    }
  }
  return undefined;
}

const AROUND = 40;
/** What finds a stretch of the text of a page again (locate). */
export function quoteOf(page: PdfPage, given: PdfRange): PdfQuote {
  const range = trimmed(page.text, given);
  const flat = (text: string): string => text.replace(/\s+/g, ' ');
  const before = flat(page.text.slice(Math.max(0, range.from - AROUND), range.from)).trimStart();
  const after = flat(page.text.slice(range.to, range.to + AROUND)).trimEnd();
  return {
    page: page.number,
    quote: flat(page.text.slice(range.from, range.to)),
    ...(before.trim() ? { before } : {}),
    ...(after.trim() ? { after } : {}),
  };
}

/** Every place that says a text, whatever the case of its letters and the spaces in it, in the order of the pages. */
export function findIn(pages: readonly PdfPage[], words: string): Array<PdfRange & { page: number }> {
  const sought = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!sought.length) {
    return [];
  }
  const pattern = new RegExp(sought.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'gi');
  return pages.flatMap(page =>
    [...page.text.matchAll(pattern)].map(found => ({
      page: page.number,
      from: found.index,
      to: found.index + found[0].length,
    })),
  );
}

/* why a file could not be opened, in words for a person */
export class PdfRefused extends Error {}
/** The words for what PDF.js refused a file with. */
export function refusalOf(error: unknown): PdfRefused {
  const name = error instanceof Error ? error.name : '';
  return new PdfRefused(
    name === 'PasswordException'
      ? 'it is locked with a password, which Plicea does not ask for'
      : name === 'InvalidPDFException'
        ? 'it is no PDF file'
        : `it cannot be read: ${error instanceof Error ? error.message : String(error)}`,
  );
}
/* what the library that reads the text of a page gives of it, as far as pieceOf reads it */
export interface PdfItem {
  readonly str: string;
  readonly transform: readonly number[];
  readonly width: number;
}
/** A piece of text by its item and the place PDF.js puts its transform at on the page (viewport). */
export function pieceOf(item: PdfItem, viewport: readonly number[]): PdfGiven {
  const [a, b, c, d, e, f] = leading(viewport, 6);
  const [, , m2, m3, x, y] = leading(item.transform, 6);
  const tall = Math.hypot(a * m2 + c * m3, b * m2 + d * m3);
  return {
    text: item.str,
    x: a * x + c * y + e,
    base: b * x + d * y + f,
    width: item.width,
    size: Math.round(tall * 100) / 100 || 1,
  };
}
