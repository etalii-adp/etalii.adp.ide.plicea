/* The elements of a timeline as Link lists them (src/core/platform/service/items.ts): each by its id, or, where it has none
   yet, by its place (e.0 for the first); and one that was linked and updated elsewhere takes its id and its label here
   too, with the connections that name it. */
import {
  placedKey,
  placeOfKey,
  type ItemsForm,
  type ItemUpdate,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import type { TimelineDocument } from '../../document';
import { isId } from '../../client/operations';
import { agent } from '../agent/agent';

type Doc = TimelineDocument;

/* the key of an element: its id, or its place where it has none */
export const keyOfElement = (element: { id?: string }, at: number): string => element.id ?? placedKey(`e.${at}`);

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    doc.elements.map((element, at): LinkableItem => ({
      key: keyOfElement(element, at),
      ...(element.id ? { id: element.id } : {}),
      name: element.label,
      path: [],
    })),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const place = placeOfKey(update.key);
    const at = place
      ? place.startsWith('e.') && !copy.elements[Number(place.slice(2))]?.id
        ? Number(place.slice(2))
        : -1
      : copy.elements.findIndex(element => element.id === update.key);
    const found = copy.elements[at];
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      if (found.id) {
        for (const connection of copy.connections ?? []) {
          if (connection.from === found.id) {
            connection.from = update.newId;
          }
          if (connection.to === found.id) {
            connection.to = update.newId;
          }
        }
      }
      found.id = update.newId;
    }
    if (update.name !== undefined) {
      found.label = update.name;
    }
    return copy;
  },
  accepts: id => isId(id),
};
