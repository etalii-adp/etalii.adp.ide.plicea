import { MindMap } from './tools-view.tsx';
import type { MindMapDocument, MindNode } from './tools-document';
import { host } from '../../../common/tool/host';
import { removes, typed, type DeepReadonly, toolBy, type Tool } from '../../../common/tool/kit';

/* the node a path names: the places of the branches from the central topic down, with dots between them */
export function nodeAt<T extends MindMapDocument | DeepReadonly<MindMapDocument>>(
  doc: T,
  path: string,
): (T extends MindMapDocument ? MindNode : DeepReadonly<MindNode>) | undefined {
  let node: DeepReadonly<MindNode> | undefined = doc.root;
  for (const place of path.split('.').slice(1)) node = node?.children?.[Number(place)];
  return node as (T extends MindMapDocument ? MindNode : DeepReadonly<MindNode>) | undefined;
}

export const view: Tool = toolBy(() =>
  host.documents.editor<MindMapDocument>({
    View: MindMap,
    empty: () => ({ root: { text: 'Central topic' } }),
    offers: [{ title: 'Nodes', entries: [{ id: 'branch', label: 'Branch', icon: 'mindmap', colour: 'purple' }] }],
    /* a branch goes under the node that is marked, and under the central topic when none is */
    add: (doc, { picked }) => {
      const path = nodeAt(doc, picked || 'r') ? picked || 'r' : 'r';
      const under = nodeAt(doc, path)!;
      under.children ??= [];
      return `${path}.${under.children.push({ text: 'New branch' }) - 1}`;
    },
    sheet: (doc, path, sheets) => {
      const node = nodeAt(doc, path);
      if (!node) return null;
      const { change, locked } = sheets;
      const places = path.split('.');
      const depth = places.length - 1;
      return {
        icon: 'mindmap',
        title: node.text,
        subtitle: depth ? (depth === 1 ? 'Main branch' : 'Branch') : 'Central topic',
        groups: [
          [
            'Node',
            [
              [
                'Text',
                typed(node.text, text => void change(doc => void (nodeAt(doc, path)!.text = text || 'Branch')), locked),
              ],
              ['In', sheets.item.name],
              ['Branches', String(node.children?.length ?? 0)],
            ],
          ],
          [
            'Note',
            [
              [
                'Note',
                typed(
                  node.note ?? '',
                  note => void change(doc => void (nodeAt(doc, path)!.note = note || undefined)),
                  locked,
                  true,
                ),
              ],
            ],
          ],
          host.documents.leads(node.link, sheets, (doc, link) => void (nodeAt(doc, path)!.link = link)),
          /* the central topic stays: a mind map is around one */
          !!depth &&
            removes(
              'branch',
              () =>
                void change(doc => {
                  nodeAt(doc, places.slice(0, -1).join('.'))?.children?.splice(Number(places[depth]), 1);
                }, ''),
              locked,
            ),
        ],
      };
    },
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
