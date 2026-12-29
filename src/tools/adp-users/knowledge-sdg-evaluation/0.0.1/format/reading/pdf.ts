/* The pages of a PDF file as blocks: each paragraph of a page, and which of them are headings. A PDF file says how large
   its letters are and never what a heading is, so a short paragraph in letters larger than most is taken for one. */
import type { PdfPage, PdfRange } from '../../../../../libraries/library-pdf-reader/0.0.1/public';
import type { Block, BlockKind } from './source';

const MOST_HEADING = 140;
/* how many times the letters of the text a heading is, for each level */
const LEVELS: ReadonlyArray<readonly [times: number, kind: BlockKind]> = [
  [1.9, 'h1'],
  [1.35, 'h2'],
  [1.12, 'h3'],
];

/* the size most letters of the file have */
function usualSize(pages: readonly PdfPage[]): number {
  const letters = new Map<number, number>();
  for (const page of pages) {
    for (const piece of page.pieces) {
      const size = Math.round(piece.size * 2) / 2;
      letters.set(size, (letters.get(size) ?? 0) + piece.text.trim().length);
    }
  }
  return [...letters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
}
/* the size of most letters of a stretch of a page */
function sizeOf(page: PdfPage, { from, to }: PdfRange): number {
  let [most, size] = [0, 0];
  for (const piece of page.pieces) {
    if (piece.from >= from && piece.from < to && piece.text.trim().length > most) {
      [most, size] = [piece.text.trim().length, piece.size];
    }
  }
  return size;
}
function kindOf(page: PdfPage, range: PdfRange, usual: number): BlockKind {
  const text = page.text.slice(range.from, range.to).trim();
  if (/^[•▪–‣◦]\s/.test(text)) {
    return 'li';
  }
  if (text.length > MOST_HEADING || !/\p{L}{2}/u.test(text) || /[.;,]$/.test(text)) {
    return 'p';
  }
  const size = sizeOf(page, range);
  return LEVELS.find(([times]) => size >= usual * times)?.[1] ?? 'p';
}

/** The blocks of the pages of a PDF file: its paragraphs, and as headings the lines that are set larger than the text. */
export function blocksOfPages(pages: readonly PdfPage[]): Block[] {
  const usual = usualSize(pages);
  return pages.flatMap(page =>
    page.paragraphs.flatMap((range): Block[] => {
      const text = page.text.slice(range.from, range.to);
      return text.trim() ? [{ kind: kindOf(page, range, usual), text, page: page.number, from: range.from }] : [];
    }),
  );
}
