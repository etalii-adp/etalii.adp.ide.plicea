/* The nodes of a dependency graph as Link lists them (src/core/platform/service/items.ts): each by its id, which every node
   has; and one that was linked and updated elsewhere takes its id and its label here too, with the dependencies that
   name it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { DependencyDocument } from '../../document';
import { agent } from '../agent/agent';

type Doc = DependencyDocument;
/* what an id of a node may be, as the graph's collaboration reads it */
const ID = /^\S{1,60}$/;

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc => doc.elements.map((node): LinkableItem => ({ key: node.id, id: node.id, name: node.label, path: [] })),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.elements.find(node => node.id === update.key);
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      for (const relation of copy.relations) {
        if (relation.from === found.id) {
          relation.from = update.newId;
        }
        if (relation.to === found.id) {
          relation.to = update.newId;
        }
      }
      found.id = update.newId;
    }
    if (update.name !== undefined) {
      found.label = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
