/* What the template markdown.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Root, Nodes } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfm } from 'micromark-extension-gfm';
import { frontmatter } from 'micromark-extension-frontmatter';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { frontmatterFromMarkdown } from 'mdast-util-frontmatter';
import { math } from 'micromark-extension-math';
import { mathFromMarkdown } from 'mdast-util-math';

/* a heading of a document: its depth, its text, and the id it is found by */
export interface Heading {
  readonly depth: number;
  readonly text: string;
  readonly id: string;
}

/* With math, $…$ and $$…$$ are read as formulas (inlineMath and math nodes) rather than text, as Jupyter reads them, so
   that a formula's _ and * are never taken for emphasis (etalii.adp spec 123, FR-022, research R3). */
export const treeOf = (text: string, options?: { math?: boolean }): Root =>
  fromMarkdown(text, {
    extensions: options?.math ? [gfm(), frontmatter(), math()] : [gfm(), frontmatter()],
    mdastExtensions: options?.math
      ? [gfmFromMarkdown(), frontmatterFromMarkdown(), mathFromMarkdown()]
      : [gfmFromMarkdown(), frontmatterFromMarkdown()],
  });

/* the text of a node, as a heading's or a link's words */
const plain = (node: Nodes): string =>
  'value' in node && typeof node.value === 'string'
    ? node.value
    : 'children' in node
      ? (node.children as Nodes[]).map(plain).join('')
      : '';

const idOf = (text: string): string =>
  'h-' +
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* the headings of a document, as its table of contents lists them */
export function headingsOf(tree: Root): Heading[] {
  const seen = new Map<string, number>();
  const found: Heading[] = [];
  for (const node of tree.children) {
    if (node.type === 'heading') {
      const text = plain(node);
      const id = idOf(text);
      const times = seen.get(id) ?? 0;
      seen.set(id, times + 1);
      found.push({ depth: node.depth, text, id: times ? `${id}-${times}` : id });
    }
  }
  return found;
}
