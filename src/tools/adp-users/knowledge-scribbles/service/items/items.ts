/* The shapes and texts of a Scribbles drawing that say something, as Link lists them (src/core/platform/service/items.ts):
   each by its id, which every object of a drawing has, named by its text; and one that was linked and updated elsewhere
   takes its id and its text here too, with the ends of the lines that are attached to it. Strokes, lines and objects
   without text are not listed. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../core/platform/service/items';
import { OBJECT_ID_LENGTH, type ScribblesObject } from '../../document';
import { agent } from '../agent/agent';

type Doc = Parameters<typeof agent.write>[0];
/* what an id of an object may be, as the drawing's file reads it */
/* an object's own id, or that of a document it is linked with (ide-links), which is a ShortGuid of 25 */
const ID = new RegExp(`^(?:[0-9a-z]{${OBJECT_ID_LENGTH}}|[0-9a-z]{25})$`);

const said = (object: ScribblesObject): string | undefined =>
  (object.type === 'shape' || object.type === 'text') && object.text?.trim() ? object.text.trim() : undefined;

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    doc.drawing.objects.flatMap((object): LinkableItem[] => {
      const name = said(object);
      return name
        ? [{ key: object.id, id: object.id, name, path: [], what: object.type === 'shape' ? 'Shape' : 'Text' }]
        : [];
    }),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.drawing.objects.find(object => object.id === update.key);
    if (!found || (found.type !== 'shape' && found.type !== 'text')) return undefined;
    if (update.newId) {
      for (const object of copy.drawing.objects)
        if (object.type === 'line')
          for (const end of [object.from, object.to]) if (end.object === found.id) end.object = update.newId;
      found.id = update.newId;
    }
    if (update.name !== undefined) found.text = update.name;
    return copy;
  },
  accepts: id => ID.test(id),
};
