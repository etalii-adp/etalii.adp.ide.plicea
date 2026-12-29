/* Reads the text of a Markdown document into a tree, in parts where it is long. */

import type { RootContent, Nodes } from 'mdast';
import type { BlockKind } from './shapes';
import { treeOf } from '../../format/tree';
import { placesOf } from '../../format/parts';
import { nth } from '../../../../../../core/platform/present';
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

export const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;

export const offsets = (node: Nodes): [number, number] => [
  node.position?.start.offset ?? 0,
  node.position?.end.offset ?? 0,
];

/* ---- a large text, read in parts ----------------------------------------------------------------------------- */

const KEPT = 4096;

/* each part read: its nodes, moved to where it was last in the text */
const parts = new Map<string, { at: number; children: RootContent[] }>();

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
  const cuts = placesOf(text);
  if (cuts.length === 2) {
    return { children: treeOf(text).children };
  }
  const definitions = (text.match(/^ {0,3}\[[^\]\n]+\]:.*$/gm) ?? []).join('\n');
  const after = definitions ? '\n\n' + definitions + '\n' : '';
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
