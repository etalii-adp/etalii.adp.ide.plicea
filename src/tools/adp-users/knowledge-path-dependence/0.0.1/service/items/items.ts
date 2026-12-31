/* The steps, the paths and the gravity of a path dependency graph as Link lists them (src/core/platform/service/items.ts):
   each by its id, under what it is, a path without a name by the steps it joins; and one that was linked and updated
   elsewhere takes its id and its name here too, with what names it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { PathDocument } from '../../document';
import { ID } from '../../disk/values';
import { wayNamed } from '../../format/operations';
import { agent } from '../agent/agent';

const listed = (list: ReadonlyArray<{ id: string; name: string }>, under: string): LinkableItem[] =>
  list.map(one => ({ key: one.id, id: one.id, name: one.name, path: [under] }));

export const items: ItemsForm<PathDocument> = {
  read: agent.read,
  write: agent.write,
  items: doc => [
    ...listed(doc.steps, 'Steps'),
    ...listed(
      doc.ways.map(way => ({ id: way.id, name: wayNamed(doc, way) })),
      'Paths',
    ),
    ...listed(doc.gravity, 'Gravity'),
  ],
  update: (doc: PathDocument, { key, newId, name }: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = [...copy.steps, ...copy.ways, ...copy.gravity].find(one => one.id === key);
    if (!found) {
      return undefined;
    }
    if (newId) {
      const next = (id: string): string => (id === key ? newId : id);
      for (const way of copy.ways) {
        [way.from, way.to] = [next(way.from), next(way.to)];
      }
      for (const one of copy.gravity) {
        one.step = next(one.step);
      }
      found.id = newId;
    }
    if (name !== undefined) {
      found.name = name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
