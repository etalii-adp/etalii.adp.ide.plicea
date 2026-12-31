/* What keeps the map view's tool from reading a document: layers with a name and a colour, and where they are there
   the middle of the map, how close it is and whether it shows as a map or as a table. */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  place,
  text,
} from '../../../../../core/platform/client/reading';

const layer = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.colour, `${at}.colour`, text),
    maybe(members.data, `${at}.data`, text),
    maybe(members.filter, `${at}.filter`, text),
    maybe(members.hidden, `${at}.hidden`, flag),
    maybe(members.labels, `${at}.labels`, flag),
    maybe(members.filled, `${at}.filled`, flag),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.layers, 'layers', list(layer)),
    maybe(doc.at, 'at', place),
    maybe(doc.zoom, 'zoom', number),
    maybe(doc.shows, 'shows', oneOf('map', 'table')),
    maybe(doc.base, 'base', text),
  ),
);
