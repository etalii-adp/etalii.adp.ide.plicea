/* The values of a compass as Link lists them (src/core/platform/service/items.ts), each by its id; and one that was
   linked and updated elsewhere takes its id and its name here too, with the comparisons that name it. */
import type { ItemsForm, ItemUpdate } from '../../../../../../core/platform/service/items';
import type { CompassDocument } from '../../document';
import { ID } from '../../disk/values';
import { agent } from '../agent/agent';

export const items: ItemsForm<CompassDocument> = {
  read: agent.read,
  write: agent.write,
  items: doc => doc.values.map(one => ({ key: one.id, id: one.id, name: one.name, path: ['Values'] })),
  update: (doc: CompassDocument, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.values.find(one => one.id === update.key);
    if (!found) {
      return undefined;
    }
    const { newId } = update;
    if (newId) {
      const next = (id: string): string => (id === update.key ? newId : id);
      for (const one of copy.comparisons) {
        [one.from, one.to] = [next(one.from), next(one.to)];
      }
      found.id = newId;
    }
    if (update.name !== undefined) {
      found.name = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
