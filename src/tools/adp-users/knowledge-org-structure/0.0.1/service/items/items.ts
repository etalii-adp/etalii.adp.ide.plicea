/* The units of an organization structure as Link lists them (src/core/platform/service/items.ts): each by its id, which
   every unit has, with the units it belongs to as its path; and one that was linked and updated elsewhere takes its id
   and its name here too, with the units under it and the lines that name it. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { OrgDocument } from '../../document';
import { above } from '../../format/operations';
import { agent } from '../agent/agent';
import { nth } from '../../../../../../core/platform/present';

type Doc = OrgDocument;
/* what an id of a unit may be, as the chart's collaboration reads it */
const ID = /^\S{1,60}$/;

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    doc.units.map((unit, at): LinkableItem => ({
      key: unit.id,
      id: unit.id,
      name: unit.name,
      path: above(doc, at)
        .reverse()
        .map(up => nth(doc.units, up).name),
    })),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.units.find(unit => unit.id === update.key);
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      for (const unit of copy.units) {
        if (unit.parent === found.id) {
          unit.parent = update.newId;
        }
      }
      for (const line of copy.lines) {
        if (line.from === found.id) {
          line.from = update.newId;
        }
        if (line.to === found.id) {
          line.to = update.newId;
        }
      }
      found.id = update.newId;
    }
    if (update.name !== undefined) {
      found.name = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
