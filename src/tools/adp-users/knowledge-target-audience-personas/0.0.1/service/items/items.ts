/* The topics, the personas and the opinions of a diagram as Link lists them (src/core/platform/service/items.ts): each by
   its id, under what it is, an opinion without a name by whose it is and on what; and one that was linked and updated
   elsewhere takes its id and its name here too, with what names it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { PersonasDocument } from '../../document';
import { ID } from '../../disk/values';
import { opinionNamed } from '../../format/operations';
import { agent } from '../agent/agent';

const listed = (list: ReadonlyArray<{ id: string; name: string }>, under: string): LinkableItem[] =>
  list.map(one => ({ key: one.id, id: one.id, name: one.name, path: [under] }));

export const items: ItemsForm<PersonasDocument> = {
  read: agent.read,
  write: agent.write,
  items: doc => [
    ...listed(doc.topics, 'Topics'),
    ...listed(doc.personas, 'Personas'),
    ...listed(
      doc.opinions.map(one => ({ id: one.id, name: opinionNamed(doc, one) })),
      'Opinions',
    ),
  ],
  update: (doc: PersonasDocument, { key, newId, name }: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = [...copy.topics, ...copy.personas, ...copy.opinions].find(one => one.id === key);
    if (!found) {
      return undefined;
    }
    if (newId) {
      const next = (id: string): string => (id === key ? newId : id);
      for (const one of copy.opinions) {
        [one.persona, one.topic] = [next(one.persona), next(one.topic)];
      }
      for (const one of copy.texts) {
        one.of = next(one.of);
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
