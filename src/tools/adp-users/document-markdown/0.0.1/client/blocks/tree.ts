/* Reads the text of a Markdown document into a tree, in parts where it is long. */

import type { RootContent, Root, Nodes } from 'mdast';
import type { BlockKind } from './shapes';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfm } from 'micromark-extension-gfm';
import { frontmatter } from 'micromark-extension-frontmatter';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { frontmatterFromMarkdown } from 'mdast-util-frontmatter';
import { nth, present } from '../../../../../../core/platform/present';
export const TYPES: Partial<Record<RootContent['type'], BlockKind>> = {
  heading: 'heading',
  paragraph: 'paragraph',
  list: 'list',
  blockquote: 'quote',
  code: 'code',
  table: 'table',
  thematicBreak: 'rule',
  html: 'html',
};

export const EDITABLE: ReadonlySet<BlockKind> = new Set<BlockKind>([
  'heading',
  'paragraph',
  'list',
  'quote',
  'code',
  'table',
]);

/* the tree of a text, with its places; a front matter of YAML at its top is a part of its own, kept as it is */
export const treeOf = (text: string): Root =>
  fromMarkdown(text, {
    extensions: [gfm(), frontmatter()],
    mdastExtensions: [gfmFromMarkdown(), frontmatterFromMarkdown()],
  });

export const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;

export const offsets = (node: Nodes): [number, number] => [
  node.position?.start.offset ?? 0,
  node.position?.end.offset ?? 0,
];

/* ---- a large text, read in parts ----------------------------------------------------------------------------- */

/* A text larger than this is read in parts of about PART characters, each read once and kept while it is unchanged:
   reading a text takes longer than its length alone says, so that a megabyte read at once takes seconds, and a change
   of one part reads that part again (spec 107, SC-004). A smaller text is read whole. */
const WHOLE = 64 * 1024;

/* A part ends before a line of its own choosing, as its words say (a cut made by what is there, not by counting), so
   that a change in one part leaves where the others start as it was, and they are not read again: at the first such
   line after PART characters, and at the latest after LONGEST. */
const PART = 4 * 1024;

const LONGEST = 32 * 1024;

const KEPT = 4096;

const chosen = (line: string): boolean => {
  let hash = 2166136261;
  for (let at = 0; at < Math.min(line.length, 64); at++) {
    hash = Math.imul(hash ^ line.charCodeAt(at), 16777619);
  }
  return (hash >>> 0) % 4 === 0;
};

/* each part read: its nodes, moved to where it was last in the text */
const parts = new Map<string, { at: number; children: RootContent[] }>();

/* Where a text may be cut into parts that read as the whole does: before a line that follows a blank line, starts at
   its first column and is not a list item, outside a front matter, a fenced code block, a comment and a raw HTML
   block. A definition of a link or a footnote holds for the whole text, so each part is read with them after it. */
function cutsOf(text: string): number[] {
  const cuts: number[] = [];
  let fence: string | null = null;
  let raw: RegExp | null = null;
  let blank = false;
  let at = 0;
  let last = 0;
  if (/^---\r?\n/.test(text)) {
    const end = /\n---[ \t]*\r?\n/.exec(text);
    at = end ? end.index + end[0].length : text.length;
  }
  while (at < text.length) {
    const next = text.indexOf('\n', at);
    const line = text.slice(at, next < 0 ? text.length : next).replace(/\r$/, '');
    if (fence) {
      if (line.trimStart().startsWith(fence)) {
        fence = null;
      }
    } else if (raw) {
      if (raw.test(line)) {
        raw = null;
      }
    } else if (!line.trim()) {
      blank = true;
    } else {
      if (
        blank &&
        !/^[ \t]/.test(line) &&
        !/^(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/.test(line) &&
        ((at - last >= PART && chosen(line)) || at - last >= LONGEST)
      ) {
        cuts.push(at);
        last = at;
      }
      blank = false;
      const opened = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (opened) {
        fence = nth(opened, 1);
      } else if (/^ {0,3}<!--/.test(line) && !line.includes('-->')) {
        raw = /-->/;
      } else if (/^ {0,3}<(pre|script|style|textarea)\b/i.test(line)) {
        const tag = present(/^ {0,3}<(\w+)/.exec(line), '/^ {0,3}<(\\w+)/.exec(line)')[1];
        if (!new RegExp(`</${tag}>`, 'i').test(line)) {
          raw = new RegExp(`</${tag}>`, 'i');
        }
      }
    }
    at = next < 0 ? text.length : next + 1;
  }
  return cuts;
}

/* a node, and every node in it, moved by an offset in the text */
function moved<N extends Nodes>(node: N, by: number): N {
  const position = node.position;
  if (position) {
    position.start = { ...position.start, offset: (position.start.offset ?? 0) + by };
    position.end = { ...position.end, offset: (position.end.offset ?? 0) + by };
  }
  if ('children' in node) {
    for (const child of node.children as Nodes[]) {
      moved(child, by);
    }
  }
  return node;
}

/* the nodes of a text at its top level, read in parts where it is large; within a number of milliseconds, the nodes
   read by then and where the rest starts */
export function childrenOf(text: string, within = Infinity): { children: RootContent[]; rest?: number | undefined } {
  if (text.length <= WHOLE) {
    return { children: treeOf(text).children };
  }
  const definitions = (text.match(/^ {0,3}\[[^\]\n]+\]:.*$/gm) ?? []).join('\n');
  const after = definitions ? '\n\n' + definitions + '\n' : '';
  const cuts = [0, ...cutsOf(text), text.length];
  const children: RootContent[] = [];
  /* only the reading of parts not read before counts against the time, so that a change of one part is never shown
     in parts */
  let reading = 0;
  const used = new Set<string>();
  for (let at = 0; at + 1 < cuts.length; at++) {
    const part = text.slice(cuts[at], cuts[at + 1]);
    const key = part + after;
    let read = parts.get(key);
    if (!read) {
      if (reading > within) {
        return { children, rest: cuts[at] };
      }
      const began = performance.now();
      if (parts.size >= KEPT) {
        parts.clear();
      }
      const tree = treeOf(key);
      /* the definitions read after the part are not of it */
      const own = tree.children.filter(node => (node.position?.start.offset ?? 0) < part.length);
      parts.set(key, (read = { at: 0, children: own }));
      reading += performance.now() - began;
    }
    /* a part's nodes are its own, and are moved where the part is now; a part that is twice in the text is copied for
       its second place */
    if (used.has(key)) {
      children.push(...read.children.map(node => moved(structuredClone(node), nth(cuts, at) - read.at)));
    } else {
      used.add(key);
      if (read.at !== cuts[at]) {
        for (const node of read.children) {
          moved(node, nth(cuts, at) - read.at);
        }
      }
      read.at = nth(cuts, at);
      children.push(...read.children);
    }
  }
  return { children };
}
