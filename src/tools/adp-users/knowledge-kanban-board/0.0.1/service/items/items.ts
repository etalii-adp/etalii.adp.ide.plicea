/* The items, the columns and the swimlanes of a board as Link lists them (src/core/platform/service/items.ts): each by
   its id, under what it is; and one that was linked and updated elsewhere takes its id and its name here too, with what
   is in it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { KanbanDocument } from '../../document';
import { ID } from '../../disk/values';
import { partsIn } from '../../format/board';
import { rename } from '../../format/operations';
import { agent } from '../agent/agent';

const listed = (list: ReadonlyArray<{ id: string; name: string }>, under: string): LinkableItem[] =>
  list.map(one => ({ key: one.id, id: one.id, name: one.name, path: [under] }));

export const items: ItemsForm<KanbanDocument> = {
  read: agent.read,
  write: agent.write,
  items: doc => [
    ...listed(
      doc.items.map(({ id, title }) => ({ id, name: title })),
      'Items',
    ),
    ...listed(doc.columns, 'Columns'),
    ...listed(doc.lanes, 'Swimlanes'),
  ],
  update: (doc: KanbanDocument, { key, newId, name }: ItemUpdate) => {
    const copy = structuredClone(doc);
    if (!partsIn(copy).some(one => one.id === key)) {
      return undefined;
    }
    if (name !== undefined) {
      rename(copy, key, name);
    }
    if (newId) {
      for (const one of [...copy.columns, ...copy.lanes, ...copy.items]) {
        one.id = one.id === key ? newId : one.id;
      }
      for (const one of copy.items) {
        one.column = one.column === key ? newId : one.column;
        if (one.lane === key) {
          one.lane = newId;
        }
      }
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
