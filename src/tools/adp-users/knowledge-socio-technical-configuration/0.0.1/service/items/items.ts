/* The topics, the rings, the segments and the elements of a socio-technical configuration as Link lists them
   (src/core/platform/service/items.ts): each by its id, under what it is; and one that was linked and updated
   elsewhere takes its id and its name here too, with what names it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { ConfigDocument } from '../../document';
import { ID } from '../../disk/values';
import { placeNamed } from '../../format/words';
import { agent } from '../agent/agent';

const listed = (list: ReadonlyArray<{ id: string; name: string }>, ...under: string[]): LinkableItem[] =>
  list.map(one => ({ key: one.id, id: one.id, name: one.name, path: under }));

export const items: ItemsForm<ConfigDocument> = {
  read: agent.read,
  write: agent.write,
  items: doc => [
    ...listed(doc.topics, 'Topics'),
    ...listed(doc.rings, 'Rings'),
    ...doc.segments.flatMap(one => listed([one], 'Segments', doc.rings.find(ring => ring.id === one.ring)?.name ?? '')),
    ...doc.elements.flatMap(one => listed([one], 'Elements', placeNamed(doc, one.in))),
  ],
  update: (doc: ConfigDocument, { key, newId, name }: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = [...copy.topics, ...copy.rings, ...copy.segments, ...copy.elements].find(one => one.id === key);
    if (!found) {
      return undefined;
    }
    if (newId) {
      const next = (id: string): string => (id === key ? newId : id);
      for (const segment of copy.segments) {
        segment.ring = next(segment.ring);
      }
      for (const element of copy.elements) {
        element.in = next(element.in);
        element.topics = element.topics.map(next);
      }
      for (const one of copy.alike) {
        [one.a, one.b] = [next(one.a), next(one.b)];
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
