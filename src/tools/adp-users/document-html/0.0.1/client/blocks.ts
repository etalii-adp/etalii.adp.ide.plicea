/* The blocks of an HTML document, and a block written back from what the rich view shows of it (etalii.adp spec 107,
   research R3, contract section 3). A document is its text, read as a browser reads it with the places of its parts
   (parse5). Its blocks are the elements of its body that hold text: a paragraph, a heading, a list, a quote, code, and
   what the view only shows, as a table or a form; an element that only holds others, as a section or a div, is looked
   into. The head, scripts, styles, comments and whatever the view does not show stay in the text as they are.

   A block is written back in its place, its own text and no other: an element keeps its start tag and its end tag as
   they were written, with every attribute, and an element whose shown form did not change is written as the text it
   was read from. Nothing here knows a page: it runs in Node too. */
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import type { Form, ShownNode } from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';

type Node = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;
type ParentNode = DefaultTreeAdapterTypes.ParentNode;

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

const isElement = (node: Node | ParentNode): node is Element => 'tagName' in node;
const children = (node: Node | ParentNode): Node[] => ('childNodes' in node ? node.childNodes : []);
const placeOf = (node: Node): [number, number] | undefined => {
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
        node.childNodes.some(child => isElement(child) && (TYPES[child.tagName] || HOLDS.has(child.tagName)))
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

const rangeOf = (node: Node, base: number): string => (placeOf(node) ?? [0, 0]).map(at => at - base).join(':');
const textNode = (text: string): Shown => ({ tag: '#text', text, attrs: {}, children: [] });
const attribute = (element: Element, name: string): string | undefined =>
  element.attrs.find(one => one.name === name)?.value;
const SHOWN_AS: Record<string, string> = { b: 'strong', i: 'em', del: 's', strike: 's' };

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

function textContent(node: Node): string {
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

/* ---- a block written back ------------------------------------------------------------------------------------ */

const same = (a: Shown, b: Shown): boolean =>
  a.tag === b.tag &&
  (a.tag === '#keep' ? a.attrs['data-r'] === b.attrs['data-r'] : (a.text ?? '') === (b.text ?? '')) &&
  (a.attrs['data-h'] ?? '') === (b.attrs['data-h'] ?? '') &&
  a.children.length === b.children.length &&
  a.children.every((child, at) => same(child, b.children[at]));

/* the nodes of a block by the stretch they were read from */
function byRange(node: Node, base: number, into = new Map<string, Node>()): Map<string, Node> {
  const key = rangeOf(node, base);
  if (!into.has(key)) {
    into.set(key, node);
  }
  for (const child of children(node)) {
    byRange(child, base, into);
  }
  return into;
}

/* a text as HTML text: what would be read as a tag or an entity is written as one */
export const escaped = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
const quoted = (value: string): string => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

interface Writing {
  readonly text: string;
  readonly nodes: Map<string, Node>;
  readonly base: number;
}

/* the element a shown node was read from, if it is still there */
const nodeOf = (shown: Shown, writing: Writing): Node | undefined => {
  const range = shown.attrs['data-r'];
  return range ? writing.nodes.get(range) : undefined;
};

/* the text of what a person left as it was read, or nothing where it changed */
function kept(shown: Shown, writing: Writing): string | undefined {
  const node = nodeOf(shown, writing);
  if (!node || !same(shown, shownOf(node, writing.text, writing.base))) {
    return undefined;
  }
  const [from, to] = present(placeOf(node), 'placeOf(node)');
  return writing.text.slice(from, to);
}

/* an element written anew around what it holds now: its tags as they were written where it was read from an element
   of the same name, and new ones otherwise */
function wrapped(shown: Shown, tag: string, inner: string, writing: Writing, more = ''): string {
  const node = nodeOf(shown, writing);
  if (node && isElement(node) && (SHOWN_AS[node.tagName] ?? node.tagName) === tag) {
    const at = present(node.sourceCodeLocation, 'node.sourceCodeLocation');
    const start = at.startTag ? writing.text.slice(at.startTag.startOffset, at.startTag.endOffset) : '';
    const end = at.endTag ? writing.text.slice(at.endTag.startOffset, at.endTag.endOffset) : '';
    if (tag === 'a' && shown.attrs['data-h'] !== (attribute(node, 'href') ?? '')) {
      return `<a href="${quoted(shown.attrs['data-h'] ?? '')}">${inner}</a>`;
    }
    return start + inner + end;
  }
  return `<${tag}${more}>${inner}</${tag}>`;
}

function inlineOf(nodes: readonly Shown[], writing: Writing): string {
  return nodes.map(node => inline(node, writing)).join('');
}
function inline(shown: Shown, writing: Writing): string {
  if (shown.tag === '#text') {
    const node = nodeOf(shown, writing);
    /* a text that reads as it was read is written as it was written, with its entities */
    if (node && !isElement(node) && (node as { value: string }).value === shown.text) {
      const [from, to] = present(placeOf(node), 'placeOf(node)');
      return writing.text.slice(from, to);
    }
    return escaped(shown.text ?? '');
  }
  const same = kept(shown, writing);
  if (same !== undefined) {
    return same;
  }
  if (shown.tag === '#keep') {
    return shown.text ?? '';
  }
  const inner = (): string => inlineOf(shown.children, writing);
  switch (shown.tag) {
    case 'b':
      return wrapped(shown, 'strong', inner(), writing);
    case 'i':
      return wrapped(shown, 'em', inner(), writing);
    case 'strike':
    case 'del':
      return wrapped(shown, 's', inner(), writing);
    case 'strong':
    case 'em':
    case 's':
    case 'code':
      return wrapped(shown, shown.tag, inner(), writing);
    case 'a':
      return wrapped(shown, 'a', inner(), writing, ` href="${quoted(shown.attrs['data-h'] ?? '')}"`);
    case 'img':
      return `<img src="${quoted(shown.attrs['data-h'] ?? '')}" alt="${quoted(shown.attrs.alt ?? '')}">`;
    case 'br':
      return '<br>';
    default:
      return inner();
  }
}

const BLOCK_TAGS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'pre', 'hr']);
const textOf = (shown: Shown): string =>
  shown.tag === '#text' || shown.tag === '#keep' ? (shown.text ?? '') : shown.children.map(textOf).join('');

/* shown nodes as blocks: inline nodes among blocks, as the browser leaves them after a line was typed, are a paragraph */
function asBlocks(nodes: readonly Shown[]): Shown[] {
  const blocks: Shown[] = [];
  let loose: Shown[] = [];
  const close = (): void => {
    if (loose.some(node => textOf(node).trim() || node.tag === 'img')) {
      blocks.push({ tag: 'p', attrs: {}, children: loose });
    }
    loose = [];
  };
  for (const node of nodes) {
    if (BLOCK_TAGS.has(node.tag)) {
      close();
      blocks.push(node.tag === 'div' ? { ...node, tag: 'p' } : node);
    } else if (node.tag === 'br' && !node.attrs['data-r']) {
      close();
    } else {
      loose.push(node);
    }
  }
  close();
  return blocks;
}

function block(shown: Shown, writing: Writing, indent: string): string {
  const same = kept(shown, writing);
  if (same !== undefined) {
    return same;
  }
  switch (shown.tag) {
    case 'ul':
    case 'ol': {
      const items = shown.children.filter(child => child.tag === 'li');
      const lines = items.map(item =>
        wrapped(
          item,
          'li',
          inlineOf(
            item.children.filter(child => !BLOCK_TAGS.has(child.tag)),
            writing,
          ),
          writing,
        ),
      );
      const kept = nodeOf(shown, writing);
      const inner = kept ? lines.map(line => `\n${indent}  ${line}`).join('') + `\n${indent}` : lines.join('');
      return wrapped(shown, shown.tag, inner, writing);
    }
    case 'blockquote': {
      const inner = asBlocks(shown.children)
        .map(one => block(one, writing, indent))
        .join('');
      return wrapped(shown, 'blockquote', inner, writing);
    }
    case 'pre':
      return wrapped(shown, 'pre', escaped(textOf(shown)), writing);
    case 'hr':
      return '<hr>';
    default:
      return wrapped(
        shown,
        /^h[1-6]$/.test(shown.tag) ? shown.tag : 'p',
        inlineOf(shown.children, writing).trim(),
        writing,
      );
  }
}

const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
const indentAt = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(lineStart(text, at), at))?.[0] ?? '';

/* The text of a block once a person changed it in the rich view: the element written in place of the block's, and
   everything else of the text as it was. An element that holds nothing any more takes the block away, with its line
   where it had one of its own. */
export function writeBlock(text: string, at: Block, shown: readonly Shown[]): string {
  /* what is only shown is changed in the text */
  if (at.node && !at.editable) {
    return text;
  }
  const writing: Writing = { text, nodes: at.node ? byRange(at.node, at.start) : new Map(), base: at.start };
  const lineEnd = text.includes('\r\n') ? '\r\n' : '\n';
  const indent = indentAt(text, at.start);
  const written = asBlocks(shown)
    .map(one => block(one, writing, indent))
    .filter(Boolean)
    .join(lineEnd + indent)
    .replace(/\r?\n/g, lineEnd);
  if (!at.node) {
    if (!written) {
      return text;
    }
    const body = /<\/body\s*>/i.exec(text);
    const place = body ? body.index : text.length;
    return text.slice(0, place) + written + lineEnd + text.slice(place);
  }
  if (!written) {
    const from = lineStart(text, at.start);
    const alone = !text.slice(from, at.start).trim() && /^[ \t]*\r?\n/.test(text.slice(at.end));
    return alone
      ? text.slice(0, from) + text.slice(at.end).replace(/^[ \t]*\r?\n/, '')
      : text.slice(0, at.start) + text.slice(at.end);
  }
  return text.slice(0, at.start) + written + text.slice(at.end);
}

/* A block after the last one, where a person types in a document whose body holds no block yet. */
export const lastBlock = (text: string): Block => ({
  start: text.length,
  end: text.length,
  type: 'paragraph',
  editable: true,
});

/* The text once a block takes another form: a paragraph or a heading another of them, a list or a quote; a list the
   other list; code; a rule after it. Undefined where the block cannot take that form. */
export function formOf(text: string, at: Block, form: Form): string | undefined {
  const node = at.node;
  if (!node || !at.editable) {
    return undefined;
  }
  const indent = indentAt(text, at.start);
  const lineEnd = text.includes('\r\n') ? '\r\n' : '\n';
  const location = present(node.sourceCodeLocation, 'node.sourceCodeLocation');
  const startTag = location.startTag
    ? text.slice(location.startTag.startOffset, location.startTag.endOffset)
    : `<${node.tagName}>`;
  const inner =
    location.startTag && location.endTag
      ? text.slice(location.startTag.endOffset, location.endTag.startOffset)
      : text.slice(location.startTag?.endOffset ?? at.start, at.end);
  const put = (written: string): string => text.slice(0, at.start) + written + text.slice(at.end);
  const renamed = (tag: string): string => startTag.replace(/^<[a-z0-9]+/i, '<' + tag) + inner + `</${tag}>`;
  const flat = at.type === 'paragraph' || at.type === 'heading';
  switch (form) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'p':
      return flat ? put(renamed(form)) : undefined;
    case 'ul':
    case 'ol':
      if (at.type === 'list') {
        return node.tagName === form ? undefined : put(renamed(form));
      }
      return flat
        ? put(`<${form}>${lineEnd}${indent}  <li>${inner.trim()}</li>${lineEnd}${indent}</${form}>`)
        : undefined;
    case 'quote':
      return at.type === 'quote' ? undefined : put(`<blockquote>${text.slice(at.start, at.end)}</blockquote>`);
    case 'pre':
      return at.type === 'code' ? undefined : put(`<pre>${escaped(textContent(node).trim())}</pre>`);
    case 'rule':
      return text.slice(0, at.end) + lineEnd + indent + '<hr>' + text.slice(at.end);
    default:
      return undefined;
  }
}

/* ---- what the document says of itself ---------------------------------------------------------------------- */

/* the style sheets of the document, as one text, and its title */
export function stylesOf(text: string, tree = treeOf(text)): string {
  const found: string[] = [];
  const walk = (node: Node | ParentNode): void => {
    if (isElement(node) && node.tagName === 'style') {
      found.push(textContent(node));
    } else {
      for (const child of children(node)) {
        walk(child);
      }
    }
  };
  walk(tree);
  return found.join('\n');
}
/* The title of an HTML document, from its title element. */
export function titleOf(text: string, tree = treeOf(text)): string {
  let title = '';
  const walk = (node: Node | ParentNode): void => {
    if (isElement(node) && node.tagName === 'title') {
      title ||= textContent(node).trim();
    } else {
      for (const child of children(node)) {
        walk(child);
      }
    }
  };
  walk(tree);
  return title;
}
