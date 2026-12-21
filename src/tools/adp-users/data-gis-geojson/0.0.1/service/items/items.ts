/* The features of GeoJSON data as Link lists them (src/core/platform/service/items.ts): each by its id, which every feature
   has, named by its name property (or its id), and said to be a point, a line or an area. A feature that was linked and
   updated elsewhere takes the new id and the new name here too. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { GeoDocument } from '../../document';
import { GEOMETRY, nameOf } from '../../../../../libraries/library-geo/0.0.1/public';
import { agent } from '../agent/agent';

/* what an id of a feature may be, as a collaboration carries it: a text of up to 64 characters, without spaces */
const ID = /^\S{1,64}$/;

export const items: ItemsForm<GeoDocument> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    doc.features.map((feature): LinkableItem => ({
      key: feature.id,
      id: feature.id,
      name: nameOf(feature),
      path: [],
      what: GEOMETRY[feature.geometry.type],
    })),
  update: (doc: GeoDocument, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const found = copy.features.find(feature => feature.id === update.key);
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      found.id = update.newId;
    }
    if (update.name !== undefined) {
      found.properties = { ...found.properties, name: update.name };
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
