/* An SVG drawing as the designer reads it whenever it is drawn: its document, what of it is drawn, and what is wrong in
   it. The last text read is kept, so that the many draws of one text (a hover, a selection, another's pointer) read it
   once. And where the page measured its elements, for the Properties. */
import { findingsOf, type SvgFinding } from '../format/findings';
import { boxOfNode } from '../format/geometry';
import { boxOnto, type Box } from '../format/matrix';
import { readSvg, type SvgDocument, type SvgNode } from '../format/read';
import { safeTree, type SafeNode } from '../format/safe';
import type { Placed } from './drawing/paper';

export interface ReadSvg {
  readonly document: SvgDocument;
  readonly tree: SafeNode | undefined;
  readonly findings: readonly SvgFinding[];
}
let last: { text: string; read: ReadSvg } | undefined;
/* An SVG text read: its document, the tree that is safe to draw, and its findings; read again only when the text
   changed. */
export function readOf(text: string): ReadSvg {
  if (last?.text !== text) {
    const document = readSvg(text);
    last = { text, read: { document, tree: safeTree(document), findings: findingsOf(document) } };
  }
  return last.read;
}
export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* where the page measured the elements of the text it drew last */
let measured: { text: string; placed: (key: string) => Placed | undefined } | undefined;
/* Sets how the elements of the text that shows were measured on the page, which boxNow reads. */
export function measuredBy(text: string, placed: (key: string) => Placed | undefined): void {
  measured = { text, placed };
}
/** The box of an element on the drawing: as it was measured where the page shows this text, else worked out. */
export function boxNow(document: SvgDocument, node: SvgNode): Box | undefined {
  const placed = measured?.text === document.text ? measured.placed(node.key) : undefined;
  return placed ? boxOnto(placed.matrix, placed.box) : boxOfNode(document, node);
}
