/* The nodes of a Sankey diagram as Link lists them (src/core/platform/service/items.ts): each by its id, which every
   node has; and one that was linked and updated elsewhere takes its id and its name here too, with the flows that name
   it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { SankeyDocument } from '../../document';
import { labelOf } from '../../client/operations';
import { agent } from '../agent/agent';

type Doc = SankeyDocument;
/* what an id of a node may be, as the diagram's collaboration reads it */
const ID = /^\S{1,60}$/;

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    doc.nodes.flatMap((node): LinkableItem[] =>
      node.id ? [{ key: node.id, id: node.id, name: labelOf(node), path: [] }] : [],
    ),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.nodes.find(node => node.id === update.key);
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      for (const flow of copy.flows) {
        if (flow.from === found.id) {
          flow.from = update.newId;
        }
        if (flow.to === found.id) {
          flow.to = update.newId;
        }
      }
      found.id = update.newId;
    }
    if (update.name !== undefined) {
      found.name = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
