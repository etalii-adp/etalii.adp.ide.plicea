/* The blocks of a Markdown document, and a block written back from what the rich view shows of it (etalii.adp spec
   107, research R4, contract section 3). A document is its text; its blocks are its top-level parts, each a stretch of
   that text, which together are the text, byte for byte. The rich view draws a block as the elements of shownOf, a
   closed list, and hands back what a person made of them; writeBlock turns that into the block's new text, and an
   element whose shown form did not change is written as the text it was read from, so that nothing a person did not
   change is written in another way. Nothing here knows a page: it runs in Node too. */
import type { Nodes, Root, RootContent } from 'mdast';

import type { Form } from '../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../core/platform/present';
import type { Block, Shown } from './blocks/shapes';
import { childrenOf, lineStart, offsets, TYPES, EDITABLE } from './blocks/tree';

/* The blocks of a text read within a number of milliseconds: a large text is read a part after another, and what is
   not read by then is one block, shown as nothing, which more says is still to be read (SC-004). */
export function blocksWithin(text: string, within: number): Block[] & { more?: boolean } {
  const { children, rest } = childrenOf(text, within);
  const blocks: Block[] & { more?: boolean } = blocksOfNodes(text.slice(0, rest ?? text.length), children);
  if (rest === undefined) {
    return blocks;
  }
  if (blocks.length) {
    blocks[blocks.length - 1] = { ...nth(blocks, blocks.length - 1), to: rest };
  }
  blocks.push({
    from: rest,
    to: text.length,
    start: rest,
    end: text.length,
    type: 'other',
    editable: false,
    node: { type: 'html', value: '' },
  });
  blocks.more = true;
  return blocks;
}

/* the blocks of a text */
export function blocksOf(text: string, tree?: Root): Block[] {
  return blocksOfNodes(text, tree ? tree.children : childrenOf(text).children);
}
function blocksOfNodes(text: string, nodes: readonly RootContent[]): Block[] {
  const children = nodes.filter(node => node.position);
  const starts = children.map(node => lineStart(text, offsets(node)[0]));
  return children.map((node, at) => {
    const type = TYPES[node.type] ?? 'other';
    return {
      from: at === 0 ? 0 : nth(starts, at),
      to: at + 1 < children.length ? nth(starts, at + 1) : text.length,
      start: nth(starts, at),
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
      const marker = node.ordered ? (/^\s*\d+([.)])/.exec(text.slice(from))?.[1] ?? '.') : (text[from] ?? '-');
      const attrs: Record<string, string> = { 'data-m': marker };
      if (node.ordered) {
        attrs['data-s'] = String(node.start ?? 1);
      }
      return element(
        node.ordered ? 'ol' : 'ul',
        node,
        node.children.map(item => shownOf(item, text, !node.spread, base)),
        attrs,
      );
    }
    case 'listItem': {
      const attrs: Record<string, string> = {};
      if (typeof node.checked === 'boolean') {
        attrs['data-c'] = node.checked ? 'x' : ' ';
      }
      return element('li', node, all(node, tight && !node.spread), attrs);
    }
    case 'code': {
      const [from] = offsets(node);
      const fence = /^\s*(`{3,}|~{3,})/.exec(text.slice(from))?.[1];
      const attrs: Record<string, string> = fence ? { 'data-f': fence } : {};
      if (node.lang) {
        attrs['data-l'] = node.lang + (node.meta ? ' ' + node.meta : '');
      }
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

export const same = (a: Shown, b: Shown): boolean =>
  a.tag === b.tag &&
  (a.tag === '#keep' ? a.attrs['data-r'] === b.attrs['data-r'] : (a.text ?? '') === (b.text ?? '')) &&
  (a.attrs['data-c'] ?? '') === (b.attrs['data-c'] ?? '') &&
  (a.attrs['data-h'] ?? '') === (b.attrs['data-h'] ?? '') &&
  a.children.length === b.children.length &&
  a.children.every((child, at) => same(child, nth(b.children, at)));

/* the nodes of a tree by the stretch they were read from */
export function byRange(node: Nodes, base: number, into = new Map<string, Nodes>()): Map<string, Nodes> {
  const key = rangeOf(node, base);
  if (!into.has(key)) {
    into.set(key, node);
  }
  if ('children' in node) {
    for (const child of node.children as Nodes[]) {
      byRange(child, base, into);
    }
  }
  return into;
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
  if (at.type === 'code') {
    return markdown.split(/\r?\n/).slice(1, -1);
  }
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
  if (!at.editable || at.type === 'table') {
    return form === 'rule' ? text.slice(0, at.end) + '\n\n---' + text.slice(at.end) : undefined;
  }
  if (form === 'rule') {
    return text.slice(0, at.end) + '\n\n---' + text.slice(at.end);
  }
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
