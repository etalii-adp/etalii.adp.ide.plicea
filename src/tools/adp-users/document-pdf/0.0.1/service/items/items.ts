/* The passages of a PDF document as Link lists them (src/core/platform/service/items.ts): each by its id, which every
   passage has, under the page it is on; and one that was linked and updated elsewhere takes its id and its name here
   too. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import { KIND_LABELS } from '../../client/operations';
import type { PdfDocument } from '../../document';
import { agent } from '../agent/agent';

/* what an id of a passage may be, as the document's collaboration reads it */
const ID = /^\S{1,60}$/;

export const items: ItemsForm<PdfDocument> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    doc.passages.map((passage): LinkableItem => ({
      key: passage.id,
      id: passage.id,
      name: passage.name,
      path: [`Page ${passage.page}`],
      what: KIND_LABELS[passage.kind],
    })),
  update: (doc: PdfDocument, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.passages.find(passage => passage.id === update.key);
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      found.id = update.newId;
    }
    if (update.name !== undefined) {
      found.name = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
