/* Where the nodes of a mind map are once somebody else changed it: a node is named by its path, and known again by its
   id, so that what is typed, moved or taken away is the node it was meant for. */
import { type DeepReadonly, followIds } from '../../../../../core/client/common/tool/kit';
import type { MindMapDocument, MindNode } from '../document';

type Walked = Array<readonly [path: string, id: string | undefined]>;
const walk = (node: DeepReadonly<MindNode>, path: string): Walked => [
  [path, node.id],
  ...(node.children ?? []).flatMap((child, place) => walk(child, `${path}.${place}`)),
];

export const followNodes = followIds<MindMapDocument>(doc => walk(doc.root, 'r'));
