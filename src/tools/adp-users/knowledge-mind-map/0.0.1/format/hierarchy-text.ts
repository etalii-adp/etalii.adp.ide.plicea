/* A node of a mind map and everything under it as text, as "Copy hierarchy" puts it on the clipboard and the agent reads
   it: a line for each node, further in for each level, behind the bullet of its level. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import { nth } from '../../../../../core/platform/present';
import type { MindNode } from '../document';

/* the bullet of each level, the node itself first; deeper levels than there are bullets start over */
const BULLETS = ['•', '◦', '▪', '▫', '‣'] as const;
const INDENT = '  ';

/** The text of a node and of all under it, folded branches too, with one bullet for every node of the same level. A node
    of several lines has its other lines under the text of its first. */
export function hierarchyText(node: DeepReadonly<MindNode>, level = 0): string {
  const indent = INDENT.repeat(level);
  const own = node.text.split(/\r\n?|\n/).join(`\n${indent}${INDENT}`);
  return [
    `${indent}${nth(BULLETS, level % BULLETS.length)} ${own}`,
    ...(node.children ?? []).map(child => hierarchyText(child, level + 1)),
  ].join('\n');
}
