/* The elements of a cascading dependency graph as Link lists them (src/core/platform/service/items.ts): each by its id, which
   every element has; and one that was linked and updated elsewhere takes its id and its name here too, with the
   dependencies that name it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import { ID } from '../../disk/values';
import { agent } from '../agent/agent';

type Doc = Parameters<typeof agent.write>[0];

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    doc.graph.elements.map((element): LinkableItem => ({
      key: element.id,
      id: element.id,
      name: element.name,
      path: [],
    })),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.graph.elements.find(element => element.id === update.key);
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      for (const dependency of copy.graph.dependencies) {
        if (dependency.from === found.id) {
          dependency.from = update.newId;
        }
        if (dependency.to === found.id) {
          dependency.to = update.newId;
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
