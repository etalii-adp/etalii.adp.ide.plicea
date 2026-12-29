/* Reads a document that is written as text, Markdown or HTML, for an evaluation; a page of the IDE reads a PDF file with
   the page's own reader instead, which draws it as well. */
import { readHtml } from './html';
import { readMarkdown } from './markdown';
import { type Source, type SourceKind, onOnePage } from './source';

/** A Markdown or HTML document, from its bytes, as one page of blocks. */
export function readText(type: Exclude<SourceKind, 'pdf'>, bytes: Uint8Array): Source {
  const text = new TextDecoder().decode(bytes);
  return onOnePage(type, type === 'md' ? readMarkdown(text) : readHtml(text));
}
