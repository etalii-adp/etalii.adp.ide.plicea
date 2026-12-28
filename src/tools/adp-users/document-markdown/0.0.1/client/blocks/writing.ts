/* Writes a block that was changed on the page back as Markdown. */
import type { Nodes } from 'mdast';
import type { Shown, Block } from './shapes';
import { same, shownOf, byRange } from '../blocks';
import { offsets } from './tree';
import { nth, nonEmpty } from '../../../../../../core/platform/present';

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
  if (!node) {
    return undefined;
  }
  if (!same(shown, shownOf(node, writing.text, false, writing.base))) {
    return undefined;
  }
  const [from, to] = offsets(node);
  return writing.text.slice(from, to);
}

/* text that is wrapped in a mark keeps its spaces outside the mark, where Markdown reads it */
function marked(mark: string, inner: string): string {
  const content = inner.trim();
  if (!content) {
    return inner;
  }
  const lead = inner.slice(0, inner.length - inner.trimStart().length);
  const trail = inner.slice(inner.trimEnd().length);
  return lead + mark + content + mark + trail;
}

function inlineOf(nodes: readonly Shown[], writing: Writing): string {
  return nodes.map(node => inline(node, writing)).join('');
}

function inline(shown: Shown, writing: Writing): string {
  if (shown.tag === '#text') {
    return escaped((shown.text ?? '').replace(/\n/g, ' '));
  }
  const same = kept(shown, writing);
  if (same !== undefined) {
    return same;
  }
  if (shown.tag === '#keep') {
    return shown.text ?? '';
  }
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
  (shown.tag === '#keep' && shown.attrs['data-k'] === 'html' && (shown.text ?? '').includes('\n'));

/* Shown nodes as blocks: inline nodes that stand among blocks, as the browser leaves them after a line was typed, make
   a paragraph of their own. */
function asBlocks(nodes: readonly Shown[]): Shown[] {
  const blocks: Shown[] = [];
  let loose: Shown[] = [];
  const close = (): void => {
    if (loose.some(node => textOf(node).trim() || node.tag === 'img' || node.tag === '#keep')) {
      blocks.push({ tag: 'p', attrs: {}, children: loose });
    }
    loose = [];
  };
  for (const node of nodes) {
    if (isBlock(node)) {
      close();
      blocks.push(node);
    } else if (node.tag === 'br' && !node.attrs['data-r']) {
      close();
    } else {
      loose.push(node);
    }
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
  if (same !== undefined) {
    return same;
  }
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
        ...[...code.matchAll(new RegExp(`^${fence.startsWith('~') ? '~' : '`'}{3,}`, 'gm'))].map(run => run[0].length),
      );
      const fenced = fence.length > longest ? fence : nth(fence, 0).repeat(longest + 1);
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
  const under = nonEmpty(shown.attrs['data-d']) ?? '|' + ' --- |'.repeat(columns);
  return [lines[0] ?? '', under, ...lines.slice(1)].join('\n');
}

/* The text of a block once a person changed it in the rich view: what the block's element holds, written as Markdown
   in place of the block's node; the blank lines after it and everything else of the text stay as they were. An
   element that holds nothing any more takes the block away, with its blank lines. */
export function writeBlock(text: string, at: Block, shown: readonly Shown[]): string {
  const writing: Writing = {
    text,
    nodes: at.node.position ? byRange(at.node, at.start) : new Map<string, Nodes>(),
    base: at.start,
  };
  /* the block is written with the line end the text has */
  const written = blocksOfShown(shown, writing).replace(/\r?\n/g, text.includes('\r\n') ? '\r\n' : '\n');
  if (!written) {
    return text.slice(0, at.from) + text.slice(at.to);
  }
  /* a block that is added at the end of the text is a paragraph of its own */
  if (!at.node.position) {
    return text + (text && !text.endsWith('\n\n') ? (text.endsWith('\n') ? '\n' : '\n\n') : '') + written + '\n';
  }
  return text.slice(0, at.start) + written + text.slice(at.end);
}
