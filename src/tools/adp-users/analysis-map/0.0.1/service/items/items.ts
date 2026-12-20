/* The layers of a map view as Link lists them (src/core/platform/service/items.ts): each by its id, or, where it has none yet,
   by its place (l.0 for the first, which is drawn over the others); nothing else in a map names a layer by its id. */
import { namedLists } from '../../../../../../core/platform/service/items';
import { LAYER_ID, type MapDocument } from '../../document';
import { agent } from '../agent/agent';

export const LAYERS = { list: 'layers', sort: 'l', name: 'name', what: 'Layer' } as const;

export const items = namedLists<MapDocument>([LAYERS], {
  read: agent.read,
  write: agent.write,
  accepts: id => LAYER_ID.test(id),
});
