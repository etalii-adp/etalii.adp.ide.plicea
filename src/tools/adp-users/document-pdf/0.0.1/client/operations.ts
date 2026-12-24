/* What is done to a PDF document, by the page and the agent alike: passages marked and taken away, and what each is
   called. Nothing here reads a file or draws. */
import { newShortGuid } from '../../../../../core/platform/ids';
import { quoteOf, type PdfPage, type PdfRange } from '../../../../libraries/library-pdf-reader/0.0.1/public';
import type { Passage, PassageKind, PdfDocument } from '../document';

const MOST_NAME = 60;
/** What a passage is called where nobody said: its first words, as many as fit a name. */
export function nameOf(quote: string): string {
  const said = quote.replace(/\s+/g, ' ').trim();
  if (said.length <= MOST_NAME) {
    return said.replace(/[.,;:]$/, '');
  }
  const cut = said.slice(0, MOST_NAME);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 20)).replace(/(?<![\s.,;:])[\s.,;:]+$/, '') + '…';
}

/** Marks a stretch of a page, and answers its id: the one there is where the same stretch is marked already. */
export function markPassage(
  doc: PdfDocument,
  page: PdfPage,
  range: PdfRange,
  kind: PassageKind,
  name?: string,
): string {
  const quoted = quoteOf(page, range);
  if (!quoted.quote) {
    return '';
  }
  const same = doc.passages.find(
    one => one.page === quoted.page && one.quote === quoted.quote && (one.before ?? '') === (quoted.before ?? ''),
  );
  if (same) {
    if (name) {
      same.name = name;
    }
    return same.id;
  }
  const passage: Passage = { id: newShortGuid(), name: name ?? nameOf(quoted.quote), ...quoted, kind };
  const after = doc.passages.findIndex(one => one.page > passage.page);
  doc.passages.splice(after < 0 ? doc.passages.length : after, 0, passage);
  return passage.id;
}

/* Takes away the passages with these ids. */
export function removePassages(doc: PdfDocument, ids: readonly string[]): void {
  doc.passages = doc.passages.filter(passage => !ids.includes(passage.id));
}

export const KIND_LABELS: Readonly<Record<PassageKind, string>> = {
  sentence: 'Sentence',
  paragraph: 'Paragraph',
  text: 'Text',
};
