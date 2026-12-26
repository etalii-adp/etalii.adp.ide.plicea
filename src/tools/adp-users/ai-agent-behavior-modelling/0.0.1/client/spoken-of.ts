/* What a node is called by a screen reader. */
import type { AbmNode } from '../format/abm-shapes';
import { keywordOfNode } from '../format/body';
import type { ComponentChildren } from 'preact';

/* the words of a node for assistive technology: its keyword and its label */
export const spokenOf = (node: AbmNode): string => `${keywordOfNode(node)}: ${node.label}`;

/* nothing to show but a text */
export type Children = ComponentChildren;
