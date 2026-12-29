/* The values and the parties of a tension graph as Link lists them (src/core/platform/service/items.ts): each by its id,
   under what it is; and one that was linked and updated elsewhere takes its id and its name here too, with the wishes,
   influences and attempts that name it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { TensionDocument } from '../../document';
import { ID } from '../../disk/values';
import { agent } from '../agent/agent';

type Doc = TensionDocument;

const listed = (list: ReadonlyArray<{ id: string; name: string }>, under: string): LinkableItem[] =>
  list.map(one => ({ key: one.id, id: one.id, name: one.name, path: [under] }));

/* gives what has an id another one, wherever the graph names it */
function identified(doc: Doc, was: string, now: string): void {
  const next = (id: string): string => (id === was ? now : id);
  for (const wish of doc.wishes) {
    [wish.party, wish.value] = [next(wish.party), next(wish.value)];
  }
  for (const one of doc.influences) {
    [one.from, one.to] = [next(one.from), next(one.to)];
  }
  for (const attempt of doc.attempts) {
    for (const setting of attempt.settings) {
      setting.value = next(setting.value);
    }
  }
}

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc => [...listed(doc.values, 'Values'), ...listed(doc.parties, 'Parties')],
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = [...copy.values, ...copy.parties].find(one => one.id === update.key);
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      identified(copy, found.id, update.newId);
      found.id = update.newId;
    }
    if (update.name !== undefined) {
      found.name = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
