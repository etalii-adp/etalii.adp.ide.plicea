/* The blocks of an HTML document as its page shows them, and where each stands in the text. */
import { type DefaultTreeAdapterTypes, parse } from 'parse5';
import type { ShownNode } from '../../../../../core/client/common/tool/kit';

export type Node = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;
export type ParentNode = DefaultTreeAdapterTypes.ParentNode;

export type Shown = ShownNode;
export type BlockKind = 'heading' | 'paragraph' | 'list' | 'quote' | 'code' | 'rule' | 'other';

export interface Block {
  /* the stretch of the text the block's element takes */
  readonly start: number;
  readonly end: number;
  readonly type: BlockKind;
  readonly editable: boolean;
  /* the element, or nothing for a block that is added after the last one */
  readonly node?: Element;
}

export const isElement = (node: Node | ParentNode): node is Element => 'tagName' in node;
export const children = (node: Node | ParentNode): Node[] => ('childNodes' in node ? node.childNodes : []);
export const placeOf = (node: Node): [number, number] | undefined => {
  const at = node.sourceCodeLocation;
  return at ? [at.startOffset, at.endOffset] : undefined;
};

/* what holds blocks and is looked into */
const HOLDS = new Set(['div', 'main', 'section', 'article', 'header', 'footer', 'nav', 'aside', 'body']);
/* what is not shown at all, and is no block */
const UNSHOWN = new Set(['script', 'style', 'template', 'noscript', 'link', 'meta', 'base', 'title']);
const TYPES: Record<string, BlockKind> = {
  p: 'paragraph',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading',
  ul: 'list',
  ol: 'list',
  blockquote: 'quote',
  pre: 'code',
  hr: 'rule',
};
/* what a block that is typed in may hold: text and its marks, links and pictures */
const INLINE = new Set([
  'a',
  'strong',
  'b',
  'em',
  'i',
  'code',
  's',
  'del',
  'strike',
  'br',
  'img',
  'span',
  'u',
  'sub',
  'sup',
  'mark',
  'small',
  'abbr',
  'kbd',
  'q',
  'cite',
  'time',
]);

/* the tree of a text, with the places of its parts */
/* the tree of a text; the last one read is kept, as its blocks, its styles and its title are each read from it, and a
   large text takes a moment to read (spec 107, SC-004). Nothing changes a tree once it is read. */
let lastRead: { text: string; tree: DefaultTreeAdapterTypes.Document } | null = null;
export const treeOf = (text: string): DefaultTreeAdapterTypes.Document => {
  if (lastRead?.text !== text) {
    lastRead = { text, tree: parse(text, { sourceCodeLocationInfo: true }) };
  }
  return lastRead.tree;
};

const bodyOf = (document: DefaultTreeAdapterTypes.Document): Element | undefined => {
  const html = document.childNodes.find(isElement);
  return html?.childNodes.filter(isElement).find(node => node.tagName === 'body');
};

/* whether an element holds only what a person types in: text, its marks, and for a list its items, for a quote its
   paragraphs */
function typedIn(element: Element): boolean {
  const tag = element.tagName;
  const inline = (node: Node): boolean =>
    !isElement(node)
      ? true
      : INLINE.has(node.tagName) &&
        children(node).every(
          child => inline(child) && !(isElement(child) && child.tagName === 'a' && node.tagName === 'a'),
        );
  if (tag === 'ul' || tag === 'ol') {
    return children(element).every(child =>
      !isElement(child)
        ? !(child as { value?: string }).value?.trim() || child.nodeName === '#comment'
        : child.tagName === 'li' && children(child).every(inline),
    );
  }
  if (tag === 'blockquote') {
    return children(element).every(child =>
      isElement(child) && child.tagName === 'p' ? children(child).every(inline) : inline(child),
    );
  }
  if (tag === 'pre') {
    return children(element).every(
      child => !isElement(child) || (child.tagName === 'code' && children(child).every(one => !isElement(one))),
    );
  }
  if (tag === 'hr') {
    return false;
  }
  return children(element).every(inline);
}

/* the blocks of a text */
export function blocksOf(text: string, tree = treeOf(text)): Block[] {
  const blocks: Block[] = [];
  const walk = (parent: Element): void => {
    for (const node of children(parent)) {
      const place = placeOf(node);
      if (!place) {
        continue;
      }
      if (!isElement(node)) {
        if (node.nodeName === '#text' && (node as { value: string }).value.trim()) {
          blocks.push({ start: place[0], end: place[1], type: 'other', editable: false });
        }
        continue;
      }
      if (UNSHOWN.has(node.tagName)) {
        continue;
      }
      if (
        HOLDS.has(node.tagName) &&
        node.childNodes.some(
          child => isElement(child) && (TYPES[child.tagName] !== undefined || HOLDS.has(child.tagName)),
        )
      ) {
        walk(node);
        continue;
      }
      const type = TYPES[node.tagName] ?? 'other';
      blocks.push({
        start: place[0],
        end: place[1],
        type,
        editable: type !== 'other' && type !== 'rule' && typedIn(node),
        node,
      });
    }
  };
  const body = bodyOf(tree);
  if (body) {
    walk(body);
  }
  return blocks;
}

/* ---- what the rich view shows of a block ---------------------------------------------------------------------- */

export const rangeOf = (node: Node, base: number): string => (placeOf(node) ?? [0, 0]).map(at => at - base).join(':');
const textNode = (text: string): Shown => ({ tag: '#text', text, attrs: {}, children: [] });
export const attribute = (element: Element, name: string): string | undefined =>
  element.attrs.find(one => one.name === name)?.value;
export const SHOWN_AS: Record<string, string> = { b: 'strong', i: 'em', del: 's', strike: 's' };

/* the shown form of a node of a block, its stretch counted from base */
export function shownOf(node: Node, text: string, base: number): Shown {
  if (!isElement(node)) {
    if (node.nodeName === '#text') {
      return { ...textNode((node as { value: string }).value), attrs: { 'data-r': rangeOf(node, base) } };
    }
    const [from, to] = placeOf(node) ?? [0, 0];
    return {
      tag: '#keep',
      text: text.slice(from, to),
      attrs: { 'data-r': rangeOf(node, base), 'data-k': 'comment' },
      children: [],
    };
  }
  const tag = node.tagName;
  const attrs: Record<string, string> = { 'data-r': rangeOf(node, base) };
  const all = (): Shown[] =>
    children(node)
      .filter(child => child.nodeName !== '#comment')
      .map(child => shownOf(child, text, base));
  if (tag === 'a') {
    return { tag: 'a', attrs: { ...attrs, 'data-h': attribute(node, 'href') ?? '' }, children: all() };
  }
  if (tag === 'img') {
    return {
      tag: 'img',
      attrs: { ...attrs, 'data-h': attribute(node, 'src') ?? '', alt: attribute(node, 'alt') ?? '' },
      children: [],
    };
  }
  if (tag === 'pre') {
    return { tag: 'pre', attrs, children: [textNode(textContent(node))] };
  }
  if (
    [
      'strong',
      'em',
      'code',
      's',
      'br',
      'p',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'ul',
      'ol',
      'li',
      'blockquote',
    ].includes(tag) ||
    SHOWN_AS[tag]
  ) {
    return { tag: SHOWN_AS[tag] ?? tag, attrs, children: tag === 'br' ? [] : all() };
  }
  /* any other mark is shown as it is written, and kept so */
  const [from, to] = placeOf(node) ?? [0, 0];
  return { tag: '#keep', text: text.slice(from, to), attrs: { ...attrs, 'data-k': 'htmlInline' }, children: [] };
}

/* The text of a node with all it holds. */
export function textContent(node: Node): string {
  return isElement(node) ? children(node).map(textContent).join('') : ((node as { value?: string }).value ?? '');
}

/* the shown form of a block: its element, or the block as it is written where the view does not type in it */
export const shownOfBlock = (block: Block, text: string): Shown[] =>
  !block.node
    ? []
    : block.editable
      ? [shownOf(block.node, text, block.start)]
      : [
          {
            tag: '#keep',
            text: text.slice(block.start, block.end),
            attrs: { 'data-r': `0:${block.end - block.start}`, 'data-k': 'block' },
            children: [],
          },
        ];
