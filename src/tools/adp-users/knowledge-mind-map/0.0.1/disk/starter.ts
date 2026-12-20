/* What a new mind map starts with: a small document that shows what the tool is for, which a person makes their
   own. Every node has an id of its own from the start, as every node a person adds gets one. */
import type { MindMapDocument, MindNode } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';

/* a new id of a node: a ShortGuid, as every id (src/core/platform/ids.ts) */
const nodeId = newShortGuid;
/* a node with its id, and its branches */
const node = (text: string, children?: MindNode[]): MindNode => ({
  id: nodeId(),
  text,
  ...(children ? { children } : {}),
});

export const newExampleFile = (name: string): MindMapDocument => ({
  root: node(name, [
    node('Why', [node('The need'), node('Who it is for')]),
    node('What', [node('In scope'), node('Out of scope')]),
    node('How', [node('First step'), node('Risks')]),
    node('Open questions'),
  ]),
});

/* What a new one starts with where the agent adds it, to fill it itself: its root, of its name, and no branch. */
export const newEmptyFile = (name: string): MindMapDocument => ({ root: node(name) });
