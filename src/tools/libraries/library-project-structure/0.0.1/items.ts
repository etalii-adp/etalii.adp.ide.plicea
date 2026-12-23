/* The elements of a project's structure as Link lists them (src/core/platform/service/items.ts): each by its id, which
   every element has; and one that was linked and updated elsewhere takes its id here too, with the arrows that name it.
   A shape takes its name as its label; a type is called what its source calls it, and a note by its first line. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../core/platform/service/items';
import { calledOf } from './operations';
import type { StructureDocument } from './document';
import type { TextForm } from '../../../../core/platform/disk';
import { textFormOf } from './text';

type Doc = StructureDocument;
/* what an id of an element may be, as the collaboration reads it */
const ID = /^\S{1,60}$/;

export const structureItems = (text: TextForm<Doc>): ItemsForm<Doc> => ({
  ...textFormOf(text),
  items: doc => doc.elements.map((one): LinkableItem => ({ key: one.id, id: one.id, name: calledOf(one), path: [] })),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.elements.find(one => one.id === update.key);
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
    if (update.name !== undefined && found.is === 'figure') {
      found.label = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
});
