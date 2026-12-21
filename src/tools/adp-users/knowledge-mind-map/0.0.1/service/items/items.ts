/* The nodes of a mind map as Link lists them (src/core/platform/service/items.ts): each by its id, or, where it has none yet,
   by its path as the map names it (r for the central topic, r.0 for its first branch), with the texts of the nodes
   above it as its path; and a node that was linked and updated elsewhere takes its id and its text here too. */
import {
  placedKey,
  placeOfKey,
  type ItemsForm,
  type ItemUpdate,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import type { MindMapDocument, MindNode } from '../../document';
import { agent } from '../agent/agent';

type Doc = MindMapDocument;
/* what an id of a node may be, as the map's collaboration reads it */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/* every node with its path and the texts above it, in the order an outline reads them */
function everyNode(doc: Doc): Array<{ path: string; node: MindNode; above: string[] }> {
  const all: Array<{ path: string; node: MindNode; above: string[] }> = [];
  const walk = (node: MindNode, path: string, above: string[]): void => {
    all.push({ path, node, above });
    (node.children ?? []).forEach((child, place) => {
      walk(child, `${path}.${place}`, [...above, node.text]);
    });
  };
  walk(doc.root, 'r', []);
  return all;
}
/* the key of a node: its id, or its path where it has none */
export const keyOfNode = (node: { id?: string }, path: string): string => node.id ?? placedKey(path);

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    everyNode(doc).map(({ path, node, above }): LinkableItem => ({
      key: keyOfNode(node, path),
      ...(node.id ? { id: node.id } : {}),
      name: node.text,
      path: above,
    })),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const place = placeOfKey(update.key);
    const found = everyNode(copy).find(one =>
      place ? one.path === place && !one.node.id : one.node.id === update.key,
    );
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      found.node.id = update.newId;
    }
    if (update.name !== undefined) {
      found.node.text = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
