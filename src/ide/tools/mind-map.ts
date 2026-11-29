/* Diagram: mind maps. */
import type { DeepReadonly, MindMapDocument, MindNode } from '../types';
import { MindMap } from './mind-map.tsx';
import { leadsTo, viewer } from './shared';

/* the node a path names: the places of the branches from the central topic down, with dots between them */
export function nodeAt(doc: DeepReadonly<MindMapDocument>, path: string): DeepReadonly<MindNode> | undefined {
  let node: DeepReadonly<MindNode> | undefined = doc.root;
  for (const place of path.split('.').slice(1)) node = node?.children?.[Number(place)];
  return node;
}

export const mindMapTool = viewer<MindMapDocument>(MindMap, (doc, path, item, named) => {
  const node = nodeAt(doc, path);
  if (!node) return null;
  const depth = path.split('.').length - 1;
  return {
    icon: 'mindmap',
    title: node.text,
    subtitle: depth ? (depth === 1 ? 'Main branch' : 'Branch') : 'Central topic',
    groups: [
      [
        'Node',
        [
          ['Text', node.text],
          ['In', item.name],
          ['Branches', String(node.children?.length ?? 0)],
        ],
      ],
      !!node.note && ['Note', [['Note', node.note]]],
      leadsTo(named(node.link)),
    ],
  };
});
