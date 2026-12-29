/* A document as it is read for an evaluation: its headings, paragraphs and list items one after another, whether it was
   written in Markdown or HTML or printed to a PDF file. All its text stands on pages: those of a PDF file, and one page
   for the whole of any other, so that a passage is found again the same way in each. It is only read, never written. */
import { type PdfPage, type PdfRange, sentencesIn } from '../../../../../libraries/library-pdf-reader/0.0.1/public';

export type BlockKind = 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'li' | 'quote' | 'pre';
export interface Block {
  readonly kind: BlockKind;
  readonly text: string;
  /* the page it is on, counted from 1, and where its text starts in the text of that page */
  readonly page: number;
  readonly from: number;
}
/* a block that was not put on a page yet */
export type Said = Pick<Block, 'kind' | 'text'>;
export type SourceKind = 'md' | 'html' | 'pdf';
export interface Source {
  readonly type: SourceKind;
  readonly blocks: readonly Block[];
  readonly pages: readonly PdfPage[];
}

/** A document that has no pages of its own, as one page with each block on a line of it. */
export function onOnePage(type: SourceKind, said: readonly Said[]): Source {
  const blocks: Block[] = [];
  const ranges: PdfRange[] = [];
  let from = 0;
  for (const { kind, text } of said) {
    blocks.push({ kind, text, page: 1, from });
    ranges.push({ from, to: from + text.length });
    from += text.length + 1;
  }
  const text = said.map(one => one.text).join('\n');
  return {
    type,
    blocks,
    pages: [
      { number: 1, width: 0, height: 0, text, pieces: [], paragraphs: ranges, sentences: sentencesOf(text, ranges) },
    ],
  };
}

export const squash = (text: string): string => text.replace(/\s+/g, ' ').trim();
export const isHeading = (block: Block): boolean => block.kind.startsWith('h');

/** What a path says a document is written in; nothing for what cannot be evaluated. */
export function typeOfPath(path: string): SourceKind | undefined {
  const ending = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (ending === 'md' || ending === 'markdown') {
    return 'md';
  }
  if (ending === 'html' || ending === 'htm') {
    return 'html';
  }
  return ending === 'pdf' ? 'pdf' : undefined;
}

const sentencesOf = (text: string, ranges: readonly PdfRange[]): PdfRange[] =>
  ranges.flatMap(({ from, to }) =>
    sentencesIn(text.slice(from, to)).map(one => ({ from: from + one.from, to: from + one.to })),
  );
