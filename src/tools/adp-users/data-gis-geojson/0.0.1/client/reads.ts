/* What keeps the GeoJSON tool from reading a document: a collection of features, each with an id, a geometry that is
   a point, a line or an area with the places that takes, and properties that are texts, numbers, true or false. */
import {
  document,
  first,
  isObject,
  list,
  needed,
  not,
  object,
  oneOf,
  place,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';
import { present } from '../../../../../core/platform/present';

const SHAPES: Record<string, (value: unknown, path: string) => Fault | undefined> = {
  Point: place,
  LineString: list(place),
  Polygon: list(list(place)),
};
const geometry = object((members, at) => {
  const kind = needed(members.type, `${at}.type`, oneOf(...Object.keys(SHAPES)));
  return (
    kind ??
    needed(members.coordinates, `${at}.coordinates`, present(SHAPES[members.type as string], 'the reader of the shape'))
  );
});
const properties = (value: unknown, path: string): Fault | undefined => {
  if (!isObject(value)) {
    return not(path, 'an object');
  }
  for (const [name, held] of Object.entries(value)) {
    if (!['string', 'number', 'boolean'].includes(typeof held)) {
      return not(`${path}.${name}`, 'a text, a number, true or false');
    }
  }
  return undefined;
};
const feature = object((members, at) =>
  first(
    needed(members.type, `${at}.type`, oneOf('Feature')),
    needed(members.id, `${at}.id`, text),
    needed(members.geometry, `${at}.geometry`, geometry),
    needed(members.properties, `${at}.properties`, properties),
  ),
);

export const reads = document(doc =>
  first(needed(doc.type, 'type', oneOf('FeatureCollection')), needed(doc.features, 'features', list(feature))),
);
