/* The `page.html` of a web page, read (project-format.md, section 12.3): its sections, which are the elements directly
   in `body`, each as the slice of the source its element is; or what is wrong with the file: it is empty, it ends
   inside a tag, a comment or a section, or one `id` is on two sections.

   HTML is read with a parser of the HTML Standard, so a file somebody wrote by hand or with another tool is read as a
   browser reads it. The parser is for Node: the program that serves a real folder and the build that reads the
   examples import this module, and no page does (checks.mjs). Nothing here reads a disk. */
import { ErrorCodes, parse, type DefaultTreeAdapterTypes, type ParserError } from 'parse5';
import { pageOf, PAGE_CSS, PAGE_HTML, type HtmlSection } from './disk';
import type { PageDocument } from '../document';
import { SETTINGS_FILE } from '../../../../ide/ide-hierarchy/0.0.1/disk/public';
import type { FolderReader } from '../../../../../core/platform/disk';

type Node = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;
type Parent = DefaultTreeAdapterTypes.ParentNode;

export type HtmlRead = { sections: HtmlSection[] } | { error: string };

/* what is directly in body and is no section */
const NO_SECTION = new Set(['script', 'style', 'template', 'noscript', 'link', 'meta', 'base', 'title']);
/* the elements that have no end tag, and the ones a browser needs none for: such an element is whole where the file
   ends */
const NEVER_CLOSED = new Set(
  'area base br col embed hr img input link meta param source track wbr'
    .split(' ')
    .concat('html head body p li dt dd option optgroup rt rp tr td th thead tbody tfoot colgroup caption'.split(' ')),
);

const isElement = (node: Node | Parent): node is Element => 'tagName' in node;
const lineAt = (source: string, offset: number): number => source.slice(0, offset).split('\n').length;
const childrenOf = (node: Parent | Node): Node[] =>
  'content' in node ? node.content.childNodes : 'childNodes' in node ? node.childNodes : [];

/* how far the source was read into nodes that are whole: the end of every tag, text and comment */
function readUpTo(node: Parent | Node): number {
  let end = 0;
  const location = 'sourceCodeLocation' in node ? node.sourceCodeLocation : undefined;
  if (location) {
    const tags = location as { startTag?: { endOffset: number }; endTag?: { endOffset: number } };
    end = isElement(node) ? Math.max(tags.startTag?.endOffset ?? 0, tags.endTag?.endOffset ?? 0) : location.endOffset;
  }
  for (const child of childrenOf(node)) {
    end = Math.max(end, readUpTo(child));
  }
  return end;
}
/* the comments of the source, in their order */
function commentsOf(node: Parent | Node, found: DefaultTreeAdapterTypes.CommentNode[] = []): typeof found {
  if (node.nodeName === '#comment') {
    found.push(node as DefaultTreeAdapterTypes.CommentNode);
  }
  for (const child of childrenOf(node)) {
    commentsOf(child, found);
  }
  return found;
}
/* the elements the end of the file is in: from the document down, the last thing of each that is in the source */
function openAtEnd(document: Parent): Element[] {
  const chain: Element[] = [];
  let at: Parent | Node = document;
  for (;;) {
    const last = childrenOf(at)
      .filter(child => child.sourceCodeLocation)
      .at(-1);
    if (!last || !isElement(last)) {
      return chain;
    }
    chain.push(last);
    at = last;
  }
}

/* What a `page.html` holds, from its text. */
export function readPageHtml(source: string): HtmlRead {
  if (!source.trim()) {
    return { error: 'It is empty.' };
  }
  const errors: ParserError[] = [];
  const document = parse(source, { sourceCodeLocationInfo: true, onParseError: error => errors.push(error) });
  const ends = (what: string, offset: number): HtmlRead => ({
    error: `It ends inside ${what} that starts on line ${lineAt(source, offset)}.`,
  });

  /* the file ends inside a tag or a comment: the parser says so, and the tag is what follows the last thing that was
     read whole */
  const cut = errors.find(error => error.code.startsWith('eof-'))?.code;
  if (cut === ErrorCodes.eofInTag || cut === ErrorCodes.eofBeforeTagName) {
    const after = source.indexOf('<', readUpTo(document));
    return ends('a tag', after < 0 ? source.lastIndexOf('<') : after);
  }
  if (cut === ErrorCodes.eofInComment) {
    return ends('a comment', commentsOf(document).at(-1)?.sourceCodeLocation?.startOffset ?? 0);
  }
  if (cut === ErrorCodes.eofInDoctype) {
    return ends('the doctype', 0);
  }

  const html = document.childNodes.find(node => node.nodeName === 'html') as Element | undefined;
  const body = html?.childNodes.find(node => node.nodeName === 'body') as Element | undefined;
  /* where the source says that body ends, or else the document. The parser leaves an element that is open there open
     to the end of the file, as the Standard has it; what a person wrote ends there */
  const bodyEnds =
    body?.sourceCodeLocation?.endTag?.startOffset ?? html?.sourceCodeLocation?.endTag?.startOffset ?? Infinity;
  const endOf = (location: { startOffset: number; endOffset: number }): number =>
    bodyEnds > location.startOffset && bodyEnds < location.endOffset ? bodyEnds : location.endOffset;
  /* the file ends inside an element that needs its end tag: one that has none, that the end of body does not close,
     and that reaches the end of the file, by itself or by what is in it (the parser gives an element of text alone,
     as a script, no end where it has no end tag) */
  const open = openAtEnd(document).find(
    element =>
      !NEVER_CLOSED.has(element.tagName) &&
      !element.sourceCodeLocation?.endTag &&
      !(bodyEnds > (element.sourceCodeLocation?.startOffset ?? 0) && bodyEnds < Infinity) &&
      Math.max(element.sourceCodeLocation?.endOffset ?? 0, readUpTo(element)) >= source.length,
  );
  if (open) {
    const section = body?.childNodes.includes(open) && !NO_SECTION.has(open.tagName);
    return ends(section ? 'a section' : `the element <${open.tagName}>`, open.sourceCodeLocation?.startOffset ?? 0);
  }

  const sections: HtmlSection[] = [];
  const lines = new Map<string, number>();
  for (const node of body?.childNodes ?? []) {
    const location = node.sourceCodeLocation;
    if (!isElement(node) || !location || NO_SECTION.has(node.tagName)) {
      continue;
    }
    const section: HtmlSection = {
      tag: node.tagName,
      html: source.slice(location.startOffset, endOf(location)),
      line: location.startLine,
    };
    const id = node.attrs.find(attribute => attribute.name === 'id')?.value;
    if (id) {
      const earlier = lines.get(id);
      if (earlier !== undefined) {
        return { error: `The id "${id}" is on two sections, on lines ${earlier} and ${section.line}.` };
      }
      lines.set(id, section.line);
      section.id = id;
    }
    sections.push(section);
  }
  return { sections };
}

/* A web page read from its folder (src/core/platform/disk.ts, FolderReader): the sections of its page.html, what its
   .adp says of them, and its page.css. */
export const reader: FolderReader<PageDocument> = {
  read(folder, settings, texts) {
    const html = readPageHtml(texts[PAGE_HTML] ?? '');
    if ('error' in html) {
      return { unreadable: PAGE_HTML, why: html.error };
    }
    const page = pageOf(folder, settings, html.sections, texts[PAGE_CSS] ?? '');
    return 'error' in page ? { error: page.error, files: [SETTINGS_FILE, PAGE_HTML] } : { document: page.page };
  },
};
