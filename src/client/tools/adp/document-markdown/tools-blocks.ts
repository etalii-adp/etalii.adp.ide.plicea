/* The blocks of a Markdown document, and a block written back from what the rich view shows of it (etalii.adp spec
   107, research R4, contract section 3). A document is its text; its blocks are its top-level parts, each a stretch of
   that text, which together are the text, byte for byte. The rich view draws a block as the elements of shownOf, a
   closed list, and hands back what a person made of them; writeBlock turns that into the block's new text, and an
   element whose shown form did not change is written as the text it was read from, so that nothing a person did not
   change is written in another way. Nothing here knows a page: it runs in Node too. */
import { fromMarkdown } from 'mdast-util-from-markdown';
import { frontmatterFromMarkdown } from 'mdast-util-frontmatter';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { frontmatter } from 'micromark-extension-frontmatter';
import { gfm } from 'micromark-extension-gfm';
import type { Nodes, Root, RootContent } from 'mdast';

import type { Form, ShownNode } from '../../../common/tool/kit';

/* A node as the rich view shows it (the kit's ShownNode). attrs holds what the view writes on the element to read it
   back: data-r the stretch of the block's text it was read from, counted from the start of the block, so that it
   holds while other blocks change; data-m the marker of a list, data-s the start of an ordered list, data-c whether an
   item is ticked, data-f and data-l the fence and the language of a code block, data-d the line under a table's
   header, data-h the address of a link or a picture, data-k what a part that is kept as it is was read as. */
export type Shown = ShownNode;

export type BlockType = 'heading' | 'paragraph' | 'list' | 'quote' | 'code' | 'table' | 'rule' | 'html' | 'other';

export interface Block {
  /* where the block starts and ends in the text: the blocks cover the text without a gap */
  readonly from: number;
  readonly to: number;
  /* the stretch its node takes, from the start of the line it starts on; what is after it up to `to` is blank lines */
  readonly start: number;
  readonly end: number;
  readonly type: BlockType;
  /* whether the rich view lets a person type in it and writes it back */
  readonly editable: boolean;
  readonly node: RootContent;
}

const TYPES: Partial<Record<RootContent['type'], BlockType>> = {
  heading: 'heading',
  paragraph: 'paragraph',
  list: 'list',
  blockquote: 'quote',
  code: 'code',
  table: 'table',
  thematicBreak: 'rule',
  html: 'html',
};
const EDITABLE = new Set<BlockType>(['heading', 'paragraph', 'list', 'quote', 'code', 'table']);

/* the tree of a text, with its places; a front matter of YAML at its top is a part of its own, kept as it is */
export const treeOf = (text: string): Root =>
  fromMarkdown(text, {
    extensions: [gfm(), frontmatter()],
    mdastExtensions: [gfmFromMarkdown(), frontmatterFromMarkdown()],
  });

const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
const offsets = (node: Nodes): [number, number] => [node.position?.start.offset ?? 0, node.position?.end.offset ?? 0];

/* the blocks of a text */
export function blocksOf(text: string, tree: Root = treeOf(text)): Block[] {
  const children = tree.children.filter(node => node.position);
  const starts = children.map(node => lineStart(text, offsets(node)[0]));
  return children.map((node, at) => {
    const type = TYPES[node.type] ?? 'other';
    return {
      from: at === 0 ? 0 : starts[at],
      to: at + 1 < children.length ? starts[at + 1] : text.length,
      start: starts[at],
      end: offsets(node)[1],
      type,
      editable: EDITABLE.has(type),
      node,
    };
  });
}

/* ---- what the rich view shows of a node --------------------------------------------------------------------- */

/* the stretch of a node, counted from base */
const rangeOf = (node: Nodes, base: number): string =>
  offsets(node)
    .map(at => at - base)
    .join(':');
const textNode = (text: string): Shown => ({ tag: '#text', text, attrs: {}, children: [] });

/* The shown form of a node of a text. A list item of a tight list holds its paragraph's content without the
   paragraph, as it shows. */
export function shownOf(node: Nodes, text: string, tight = false, base = 0): Shown {
  const element = (tag: string, of: Nodes, children: Shown[], attrs: Record<string, string> = {}): Shown => ({
    tag,
    attrs: { 'data-r': rangeOf(of, base), ...attrs },
    children,
  });
  const all = (of: { children: Nodes[] }, inTight = false): Shown[] =>
    of.children.flatMap(child =>
      inTight && child.type === 'paragraph'
        ? child.children.map(inline => shownOf(inline, text, false, base))
        : [shownOf(child, text, false, base)],
    );
  switch (node.type) {
    case 'heading':
      return element('h' + node.depth, node, all(node));
    case 'paragraph':
      return element('p', node, all(node));
    case 'thematicBreak':
      return element('hr', node, []);
    case 'blockquote':
      return element('blockquote', node, all(node));
    case 'list': {
      const [from] = offsets(node);
      const marker = node.ordered ? (/^\s*\d+([.)])/.exec(text.slice(from))?.[1] ?? '.') : text[from] || '-';
      const attrs: Record<string, string> = { 'data-m': marker };
      if (node.ordered) attrs['data-s'] = String(node.start ?? 1);
      return element(
        node.ordered ? 'ol' : 'ul',
        node,
        node.children.map(item => shownOf(item, text, !node.spread, base)),
        attrs,
      );
    }
    case 'listItem': {
      const attrs: Record<string, string> = {};
      if (typeof node.checked === 'boolean') attrs['data-c'] = node.checked ? 'x' : ' ';
      return element('li', node, all(node, tight && !node.spread), attrs);
    }
    case 'code': {
      const [from] = offsets(node);
      const fence = /^\s*(`{3,}|~{3,})/.exec(text.slice(from))?.[1];
      const attrs: Record<string, string> = fence ? { 'data-f': fence } : {};
      if (node.lang) attrs['data-l'] = node.lang + (node.meta ? ' ' + node.meta : '');
      return element('pre', node, [textNode(node.value)], attrs);
    }
    case 'table': {
      const [from] = offsets(node);
      const lines = text.slice(from).split('\n');
      return element(
        'table',
        node,
        node.children.map((row, at) =>
          element(
            'tr',
            row,
            row.children.map(cell => element(at === 0 ? 'th' : 'td', cell, all(cell))),
          ),
        ),
        { 'data-d': lines[1] ?? '' },
      );
    }
    case 'text':
      return element('span', node, [textNode(node.value)]);
    case 'emphasis':
      return element('em', node, all(node));
    case 'strong':
      return element('strong', node, all(node));
    case 'delete':
      return element('s', node, all(node));
    case 'inlineCode':
      return element('code', node, [textNode(node.value)]);
    case 'break':
      return element('br', node, []);
    case 'link':
      return element('a', node, all(node), { 'data-h': node.url });
    case 'image':
      return element('img', node, [], { 'data-h': node.url, alt: node.alt ?? '' });
    default: {
      /* HTML, references, footnotes and whatever else is shown as it is written, and kept so */
      const [from, to] = offsets(node);
      return {
        tag: '#keep',
        text: text.slice(from, to),
        attrs: { 'data-r': rangeOf(node, base), 'data-k': node.type },
        children: [],
      };
    }
  }
}

/* the shown form of a block: what its element holds */
export const shownOfBlock = (block: Block, text: string): Shown[] =>
  block.node.position ? [shownOf(block.node, text, false, block.start)] : [];

/* ---- a block written back ------------------------------------------------------------------------------------ */

const same = (a: Shown, b: Shown): boolean =>
  a.tag === b.tag &&
  (a.tag === '#keep' ? a.attrs['data-r'] === b.attrs['data-r'] : (a.text ?? '') === (b.text ?? '')) &&
  (a.attrs['data-c'] ?? '') === (b.attrs['data-c'] ?? '') &&
  (a.attrs['data-h'] ?? '') === (b.attrs['data-h'] ?? '') &&
  a.children.length === b.children.length &&
  a.children.every((child, at) => same(child, b.children[at]));

/* the nodes of a tree by the stretch they were read from */
function byRange(node: Nodes, base: number, into = new Map<string, Nodes>()): Map<string, Nodes> {
  const key = rangeOf(node, base);
  if (!into.has(key)) into.set(key, node);
  if ('children' in node) for (const child of node.children as Nodes[]) byRange(child, base, into);
  return into;
}

/* A text as Markdown, written so that it reads as itself: what would start a construct is escaped. */
export function escaped(text: string): string {
  return text
    .replace(/ /g, ' ')
    .replace(/[\\`*[\]<]/g, character => '\\' + character)
    .replace(/~~/g, '\\~\\~')
    .replace(/(^|\W)_|_(?=\W|$)/g, (_all, before?: string) => (before !== undefined ? before + '\\_' : '\\_'));
}
/* what starts a line and would read as a construct there */
const lineSafe = (line: string): string => line.replace(/^(\s*)([#>+=-]|\d+[.)])/, '$1\\$2');

interface Writing {
  readonly text: string;
  readonly nodes: Map<string, Nodes>;
  readonly base: number;
}

const tagOf = (shown: Shown): string => (shown.tag === 'b' ? 'strong' : shown.tag === 'i' ? 'em' : shown.tag);

/* the text of what a person left as it was read, or nothing where it changed */
function kept(shown: Shown, writing: Writing): string | undefined {
  const range = shown.attrs['data-r'];
  const node = range ? writing.nodes.get(range) : undefined;
  if (!node) return undefined;
  if (!same(shown, shownOf(node, writing.text, false, writing.base))) return undefined;
  const [from, to] = offsets(node);
  return writing.text.slice(from, to);
}

/* text that is wrapped in a mark keeps its spaces outside the mark, where Markdown reads it */
function marked(mark: string, inner: string): string {
  const content = inner.trim();
  if (!content) return inner;
  const lead = inner.slice(0, inner.length - inner.trimStart().length);
  const trail = inner.slice(inner.trimEnd().length);
  return lead + mark + content + mark + trail;
}

function inlineOf(nodes: readonly Shown[], writing: Writing): string {
  return nodes.map(node => inline(node, writing)).join('');
}
function inline(shown: Shown, writing: Writing): string {
  if (shown.tag === '#text') return escaped((shown.text ?? '').replace(/\n/g, ' '));
  const same = kept(shown, writing);
  if (same !== undefined) return same;
  if (shown.tag === '#keep') return shown.text ?? '';
  const inner = (): string => inlineOf(shown.children, writing);
  switch (tagOf(shown)) {
    case 'strong':
      return marked('**', inner());
    case 'em':
      return marked('*', inner());
    case 's':
    case 'strike':
    case 'del':
      return marked('~~', inner());
    case 'code': {
      const code = textOf(shown).replace(/\n/g, ' ');
      const ticks = '`'.repeat(Math.max(0, ...[...code.matchAll(/`+/g)].map(run => run[0].length)) + 1);
      const pad = code.startsWith('`') || code.endsWith('`') ? ' ' : '';
      return code ? ticks + pad + code + pad + ticks : '';
    }
    case 'a':
      return `[${inner()}](${(shown.attrs['data-h'] ?? '').replace(/[ ()]/g, character => encodeURIComponent(character))})`;
    case 'img':
      return `![${escaped(shown.attrs.alt ?? '')}](${shown.attrs['data-h'] ?? ''})`;
    case 'br':
      return '\\\n';
    default:
      return inner();
  }
}

/* the text a shown node holds */
export const textOf = (shown: Shown): string =>
  shown.tag === '#text'
    ? (shown.text ?? '')
    : shown.tag === '#keep'
      ? (shown.text ?? '')
      : shown.children.map(textOf).join('');

const BLOCK_TAGS = new Set([
  'p',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'blockquote',
  'pre',
  'table',
  'hr',
]);
const isBlock = (shown: Shown): boolean =>
  BLOCK_TAGS.has(shown.tag) ||
  (shown.tag === '#keep' && shown.attrs['data-k'] === 'html' && /\n/.test(shown.text ?? ''));

/* Shown nodes as blocks: inline nodes that stand among blocks, as the browser leaves them after a line was typed, make
   a paragraph of their own. */
function asBlocks(nodes: readonly Shown[]): Shown[] {
  const blocks: Shown[] = [];
  let loose: Shown[] = [];
  const close = (): void => {
    if (loose.some(node => textOf(node).trim() || node.tag === 'img' || node.tag === '#keep'))
      blocks.push({ tag: 'p', attrs: {}, children: loose });
    loose = [];
  };
  for (const node of nodes) {
    if (isBlock(node)) {
      close();
      blocks.push(node);
    } else if (node.tag === 'br' && !node.attrs['data-r']) close();
    else loose.push(node);
  }
  close();
  return blocks;
}

const indent = (lines: string, by: string): string =>
  lines
    .split('\n')
    .map((line, at) => (at === 0 || !line ? line : by + line))
    .join('\n');

/* a block's Markdown, from what is shown of it */
function block(shown: Shown, writing: Writing): string {
  const same = kept(shown, writing);
  if (same !== undefined) return same;
  switch (shown.tag) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return '#'.repeat(Number(shown.tag[1])) + ' ' + inlineOf(shown.children, writing).trim();
    case 'hr':
      return '---';
    case 'pre': {
      const fence = shown.attrs['data-f'] ?? '```';
      const code = textOf(shown).replace(/\n$/, '');
      const longest = Math.max(
        0,
        ...[...code.matchAll(new RegExp(`^${fence[0] === '~' ? '~' : '`'}{3,}`, 'gm'))].map(run => run[0].length),
      );
      const fenced = fence.length > longest ? fence : fence[0].repeat(longest + 1);
      return `${fenced}${shown.attrs['data-l'] ?? ''}\n${code}\n${fenced}`;
    }
    case 'blockquote':
      return blocksOfShown(shown.children, writing)
        .split('\n')
        .map(line => (line ? '> ' + line : '>'))
        .join('\n');
    case 'ul':
    case 'ol':
      return listOf(shown, writing);
    case 'table':
      return tableOf(shown, writing);
    case '#keep':
      return shown.text ?? '';
    default:
      return lineSafe(inlineOf(shown.children, writing).trim());
  }
}

function blocksOfShown(nodes: readonly Shown[], writing: Writing, between = '\n\n'): string {
  return asBlocks(nodes)
    .map(node => block(node, writing))
    .filter(text => text !== '')
    .join(between);
}

function listOf(shown: Shown, writing: Writing): string {
  const ordered = shown.tag === 'ol';
  const marker = shown.attrs['data-m'] ?? (ordered ? '.' : '-');
  let number = Number(shown.attrs['data-s'] ?? '1') || 1;
  const items = shown.children.filter(child => child.tag === 'li');
  const loose = items.some(
    item => item.children.filter(isBlock).length > 1 && item.children.some(child => child.tag === 'p'),
  );
  return items
    .map(item => {
      const lead = ordered ? `${number++}${marker} ` : `${marker} `;
      const tick = item.attrs['data-c'] !== undefined ? `[${item.attrs['data-c'] === 'x' ? 'x' : ' '}] ` : '';
      const body = blocksOfShown(item.children, writing, loose ? '\n\n' : '\n');
      return lead + tick + indent(body, ' '.repeat(lead.length));
    })
    .join(loose ? '\n\n' : '\n');
}

function tableOf(shown: Shown, writing: Writing): string {
  const rows = shown.children.filter(child => child.tag === 'tr');
  const cell = (node: Shown): string => inlineOf(node.children, writing).trim().replace(/\|/g, '\\|');
  const lines = rows.map(
    row =>
      '| ' +
      row.children
        .filter(c => c.tag === 'th' || c.tag === 'td')
        .map(cell)
        .join(' | ') +
      ' |',
  );
  const columns = rows[0]?.children.filter(c => c.tag === 'th' || c.tag === 'td').length ?? 0;
  const under = shown.attrs['data-d'] || '|' + ' --- |'.repeat(columns);
  return [lines[0] ?? '', under, ...lines.slice(1)].join('\n');
}

/* The text of a block once a person changed it in the rich view: what the block's element holds, written as Markdown
   in place of the block's node; the blank lines after it and everything else of the text stay as they were. An
   element that holds nothing any more takes the block away, with its blank lines. */
export function writeBlock(text: string, at: Block, shown: readonly Shown[]): string {
  const writing: Writing = { text, nodes: at.node.position ? byRange(at.node, at.start) : new Map(), base: at.start };
  /* the block is written with the line end the text has */
  const written = blocksOfShown(shown, writing).replace(/\r?\n/g, text.includes('\r\n') ? '\r\n' : '\n');
  if (!written) return text.slice(0, at.from) + text.slice(at.to);
  /* a block that is added at the end of the text is a paragraph of its own */
  if (!at.node.position)
    return text + (text && !/\n\n$/.test(text) ? (text.endsWith('\n') ? '\n' : '\n\n') : '') + written + '\n';
  return text.slice(0, at.start) + written + text.slice(at.end);
}

/* The text with one block's stretch from its start to its end put in place of another: used where a change is made
   on the Markdown of a block, as a heading made of a paragraph. */
export const spliced = (text: string, at: Block, markdown: string): string =>
  text.slice(0, at.start) + markdown + text.slice(at.end);

/* the Markdown of a block's node, as it is written in the text */
export const markdownOf = (text: string, at: Block): string => text.slice(at.start, at.end);

/* A block after the last one, where a person types in a document that has no block yet. */
export const lastBlock = (text: string): Block => ({
  from: text.length,
  to: text.length,
  start: text.length,
  end: text.length,
  type: 'paragraph',
  editable: true,
  node: { type: 'paragraph', children: [] },
});

/* what a block holds as lines of text, without what makes it the block it is */
function linesOf(text: string, at: Block): string[] {
  const markdown = markdownOf(text, at);
  if (at.type === 'code') return markdown.split(/\r?\n/).slice(1, -1);
  return markdown
    .split(/\r?\n/)
    .map(line =>
      line
        .replace(/^\s*>\s?/, '')
        .replace(/^#{1,6}\s+/, '')
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, ''),
    )
    .filter(line => line.trim() !== '' && !/^\s*(?:=+|-+)\s*$/.test(line));
}

/* The text once a block takes another form: a paragraph made a heading, a list, a quote or a code block, a heading made
   a paragraph, and a rule put after the block. Only the block's own lines change. */
export function formOf(text: string, at: Block, form: Form): string | undefined {
  if (!at.editable || at.type === 'table')
    return form === 'rule' ? text.slice(0, at.end) + '\n\n---' + text.slice(at.end) : undefined;
  if (form === 'rule') return text.slice(0, at.end) + '\n\n---' + text.slice(at.end);
  const lines = linesOf(text, at);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const made = ((): string => {
    switch (form) {
      case 'h1':
      case 'h2':
      case 'h3':
        return '#'.repeat(Number(form[1])) + ' ' + lines.map(line => line.trim()).join(' ');
      case 'p':
        return lines.map(line => line.trim()).join(eol);
      case 'ul':
        return lines.map(line => '- ' + line.trim()).join(eol);
      case 'ol':
        return lines.map((line, place) => `${place + 1}. ` + line.trim()).join(eol);
      case 'check':
        return lines.map(line => '- [ ] ' + line.trim()).join(eol);
      case 'quote':
        return lines.map(line => '> ' + line).join(eol);
      case 'pre':
        return '```' + eol + lines.join(eol) + eol + '```';
    }
    return markdownOf(text, at);
  })();
  return spliced(text, at, made);
}
