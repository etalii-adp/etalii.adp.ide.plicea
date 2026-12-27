/* GeoJSON data as a shared document (spec 102, applied to GeoJSON data): each feature an object of its own, known by
   the id it has in the file, so that a change is the features it adds, changes or takes away, and two participants
   that change two features at once change two objects. Each property of a feature is a member of its object (`p.` and
   its name), beside its geometry (`g`), so that Undo of one takes back that property and leaves one another changed
   since. The order of the features is the order of their objects, which every participant keeps alike: a new one comes
   last. Nothing here draws. */
import { perhaps } from '../../../../../../core/platform/present';
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { GeoDocument, GeoFeature, GeoValue, Geometry, Position } from '../../document';
import { newShortGuidBeside } from '../../../../../../core/platform/ids';

/* a feature as an object: its id, its geometry, and its properties as members of their own */
export type GeoObject = { id: string; t: 'f'; g: Geometry } & Record<`p.${string}`, GeoValue>;
export type GeoShared = Shared<GeoObject>;

/* the member of an object that holds a property */
const PROPERTY = 'p.';
/* what an id of the protocol may be */
const MOST_ID = 64;
const MOST_TEXT = 100_000;
const MOST_PLACES = 100_000;

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MOST_ID;
const isPlace = (value: unknown): value is Position =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every(one => typeof one === 'number' && Number.isFinite(one)) &&
  Math.abs(value[1] as number) <= 90;
const places = (value: unknown): value is Position[] =>
  Array.isArray(value) && value.length <= MOST_PLACES && value.every(isPlace);
function isGeometry(value: unknown): value is Geometry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const { type, coordinates, ...rest } = value as Record<string, unknown>;
  if (Object.keys(rest).length) {
    return false;
  }
  if (type === 'Point') {
    return isPlace(coordinates);
  }
  if (type === 'LineString') {
    return places(coordinates);
  }
  return (
    type === 'Polygon' && Array.isArray(coordinates) && coordinates.length <= MOST_PLACES && coordinates.every(places)
  );
}
const isValue = (value: unknown): value is GeoValue =>
  (typeof value === 'string' && value.length <= MOST_TEXT) ||
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value));

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfGeo(object: GeoObject): string {
  const line: Record<string, unknown> = { id: object.id, t: 'f', g: object.g };
  for (const [key, value] of Object.entries(object)) {
    if (key.startsWith(PROPERTY)) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is a feature GeoJSON data can hold */
export function geoOfLine(line: string): GeoObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  if (object.t !== 'f' || !isId(object.id) || !isGeometry(object.g)) {
    return undefined;
  }
  for (const [key, held] of Object.entries(object)) {
    if (key === 'id' || key === 't' || key === 'g') {
      continue;
    }
    if (!key.startsWith(PROPERTY) || key.length === PROPERTY.length || !isValue(held)) {
      return undefined;
    }
  }
  return object as GeoObject;
}

export const GEO_LINES: Lines<GeoObject> = { lineOf: lineOfGeo, objectOf: geoOfLine };

/* the GeoJSON data, made of its objects: its features in the order of their objects */
export function geoDocOf(shared: GeoShared): GeoDocument {
  return {
    type: 'FeatureCollection',
    features: shared.objects.map((object): GeoFeature => {
      const properties: Record<string, GeoValue> = {};
      for (const [key, value] of Object.entries(object)) {
        if (key.startsWith(PROPERTY)) {
          properties[key.slice(PROPERTY.length)] = value as GeoValue;
        }
      }
      return { type: 'Feature', id: object.id, geometry: object.g, properties };
    }),
  };
}

/* The objects of GeoJSON data. A feature whose id another has already, or one that is no id of the protocol, gets a
   new one, a ShortGuid (src/core/platform/ids.ts). */
export function geoSharedOf(doc: GeoDocument): GeoShared {
  const taken = new Set<string>();
  const all = doc.features.map(feature => feature.id);
  const free = (): string => newShortGuidBeside([...all, ...taken]);
  return {
    objects: doc.features.map(feature => {
      const id = isId(feature.id) && !taken.has(feature.id) ? feature.id : free();
      taken.add(id);
      const object: Record<string, unknown> = { id, t: 'f', g: feature.geometry };
      for (const [name, value] of Object.entries(perhaps(feature.properties) ?? {})) {
        object[PROPERTY + name] = value;
      }
      return object as GeoObject;
    }),
  };
}

/* whether a feature has an id that is no id of the protocol, or one another feature has too */
export function geoNeedIds(doc: GeoDocument): boolean {
  const seen = new Set<string>();
  return doc.features.some(feature => {
    if (!isId(feature.id) || seen.has(feature.id)) {
      return true;
    }
    seen.add(feature.id);
    return false;
  });
}

export const isGeoDocument = (value: unknown): value is GeoDocument =>
  typeof value === 'object' &&
  value !== null &&
  perhaps<unknown>((value as GeoDocument).type) === 'FeatureCollection' &&
  Array.isArray((value as GeoDocument).features);
