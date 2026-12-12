/* What GeoJSON data offers the agent a person set (src/tools/_service/agent.ts; an experiment): its features in words,
   each with its id, what it is (a point, a line or an area), where it is and its properties; and the functions that
   add features, give them another place or shape, set and take away their properties, and take them away. A place is
   longitude and latitude in degrees, as GeoJSON has it. Features are added and reshaped as the designer's own drawing
   does (_lib/geo/draw.ts). Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../_service/agent';
import {
  agentFunction as fn,
  copyOf,
  importEach,
  refusedSaid,
  textArg,
  textsArg,
  withMeta,
} from '../../../../_service/agent-kit';
import type { GeoDocument, GeoFeature, GeoValue, Geometry, Position } from '../../document';
import { addDrawn, AREA, drawn, erase, LINE, POINT, reshape, rounded, type DrawWay } from '../../../_lib/geo/draw';
import { meta } from './meta';

type Doc = GeoDocument;
type Args = Readonly<Record<string, unknown>>;

/* the most features the data in words lists, and the most places it lists of one */
const MOST_FEATURES = 400;
const MOST_PLACES = 12;

const featureOf = (doc: Doc, id: string): GeoFeature => {
  const found = doc.features.find(one => one.id === id);
  if (!found) {
    const ids = doc.features.slice(0, 40).map(one => one.id);
    throw new Error(`The data has no feature ${id}. Its features include: ${ids.join(', ') || 'none yet'}.`);
  }
  return found;
};
const WAYS: Record<string, DrawWay> = { point: POINT, line: LINE, area: AREA };
const placeText = ([longitude, latitude]: Readonly<Position>): string => `${longitude} ${latitude}`;
function whereOf(geometry: Geometry): string {
  if (geometry.type === 'Point') return `point at ${placeText(geometry.coordinates)}`;
  const places = geometry.type === 'LineString' ? geometry.coordinates : (geometry.coordinates[0] ?? []).slice(0, -1);
  const shown = places.slice(0, MOST_PLACES).map(placeText).join(', ');
  const more = places.length > MOST_PLACES ? ` and ${places.length - MOST_PLACES} more` : '';
  return `${geometry.type === 'LineString' ? 'line' : 'area'} of ${places.length} places: ${shown}${more}`;
}

export function describe(doc: Doc): string {
  const lines = [`Features (${doc.features.length}); a place is longitude latitude:`];
  for (const feature of doc.features.slice(0, MOST_FEATURES)) {
    const properties = Object.entries(feature.properties)
      .filter(([key]) => key !== 'name')
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
    const name = feature.properties.name !== undefined ? `"${String(feature.properties.name)}" ` : '';
    lines.push(
      `- ${name}(id ${feature.id}), ${whereOf(feature.geometry)}${properties.length ? `; ${properties.join(', ')}` : ''}`,
    );
  }
  if (doc.features.length > MOST_FEATURES) lines.push(`… and ${doc.features.length - MOST_FEATURES} features more.`);
  return lines.join('\n');
}

/* the places a function was given, longitude and latitude by turns */
function placesOf(args: Args): Position[] {
  const value = args.places;
  if (!Array.isArray(value) || value.length < 2 || value.length % 2 || !value.every(one => typeof one === 'number'))
    throw new Error('places is a list of numbers: longitude, latitude, longitude, latitude and so on.');
  const places: Position[] = [];
  for (let at = 0; at < value.length; at += 2) {
    const place: Position = [value[at] as number, value[at + 1] as number];
    if (Math.abs(place[0]) > 180 || Math.abs(place[1]) > 90)
      throw new Error(`${placeText(place)} is not a place: longitude is -180 to 180, latitude -90 to 90.`);
    places.push(rounded(place));
  }
  return places;
}
function geometryOf(way: string, args: Args): Geometry {
  const drawing = WAYS[way];
  if (!drawing) throw new Error('kind is point, line or area.');
  const geometry = drawn(drawing, placesOf(args));
  if (!geometry) throw new Error(`A ${way} needs ${way === 'line' ? 'two' : 'three'} different places at least.`);
  return geometry;
}
/* a value as it is kept: a number or a yes or no where it reads as one, and a text otherwise */
function valueOf(text: string, as: string): GeoValue {
  if (as === 'number' || (as === '' && /^-?\d+(\.\d+)?$/.test(text))) {
    const number = Number(text);
    if (!Number.isFinite(number)) throw new Error(`"${text}" is not a number.`);
    return number;
  }
  if (as === 'boolean' || (as === '' && /^(true|false)$/.test(text))) return /^(true|yes)$/i.test(text);
  return text;
}

/* the most features one import takes, the most places of one, and how long an id and a text may be, as a shared
   collection takes them (service/collaborate/objects.ts) */
const MOST_IMPORTED_FEATURES = 1000;
const MOST_IMPORTED_PLACES = 100_000;
const MOST_ID = 64;
const MOST_TEXT = 100_000;

/* a place of GeoJSON that is being imported, rounded as the designer keeps it */
function importedPlace(value: unknown): Position {
  if (
    !Array.isArray(value) ||
    value.length < 2 ||
    typeof value[0] !== 'number' ||
    typeof value[1] !== 'number' ||
    !Number.isFinite(value[0]) ||
    !Number.isFinite(value[1])
  )
    throw new Error('a place is not a pair of numbers, longitude and latitude.');
  const place: Position = [value[0], value[1]];
  if (Math.abs(place[0]) > 180 || Math.abs(place[1]) > 90)
    throw new Error(`${placeText(place)} is not a place: longitude is -180 to 180, latitude -90 to 90.`);
  return rounded(place);
}
function importedPlaces(value: unknown, least: number, what: string): Position[] {
  if (!Array.isArray(value)) throw new Error(`the places of a ${what} are not a list.`);
  if (value.length > MOST_IMPORTED_PLACES)
    throw new Error(`a ${what} has ${value.length} places, more than ${MOST_IMPORTED_PLACES}.`);
  const places = value.map(importedPlace);
  if (places.length < least) throw new Error(`a ${what} needs ${least} places at least.`);
  return places;
}
function importedRing(value: unknown): Position[] {
  /* a ring that is not closed is closed, as add_feature closes one */
  const ring = importedPlaces(value, 3, 'ring of an area');
  const [first, last] = [ring[0]!, ring.at(-1)!];
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
  if (ring.length < 4) throw new Error('a ring of an area needs three different places at least.');
  return ring;
}
/* the geometries a GeoJSON geometry is as features of the designer: a point, a line and an area are one each, and a
   multi-point, a multi-line and a multi-area are one feature for each of their parts */
function importedGeometries(value: unknown): Geometry[] {
  if (typeof value !== 'object' || value === null) throw new Error('it has no geometry.');
  const { type, coordinates } = value as { type?: unknown; coordinates?: unknown };
  const parts = (what: string): unknown[] => {
    if (!Array.isArray(coordinates) || !coordinates.length) throw new Error(`a ${what} has no parts.`);
    return coordinates;
  };
  switch (type) {
    case 'Point':
      return [{ type: 'Point', coordinates: importedPlace(coordinates) }];
    case 'LineString':
      return [{ type: 'LineString', coordinates: importedPlaces(coordinates, 2, 'line') }];
    case 'Polygon':
      return [{ type: 'Polygon', coordinates: parts('area').map(importedRing) }];
    case 'MultiPoint':
      return parts('multi-point').map(one => ({ type: 'Point' as const, coordinates: importedPlace(one) }));
    case 'MultiLineString':
      return parts('multi-line').map(one => ({
        type: 'LineString' as const,
        coordinates: importedPlaces(one, 2, 'line'),
      }));
    case 'MultiPolygon':
      return parts('multi-area').map(one => {
        if (!Array.isArray(one) || !one.length) throw new Error('an area of a multi-area has no rings.');
        return { type: 'Polygon' as const, coordinates: one.map(importedRing) };
      });
    default:
      throw new Error(
        `its geometry is ${typeof type === 'string' ? `a ${type}` : 'of no type'}: a point, a line, an area or a multi-point, multi-line or multi-area is imported.`,
      );
  }
}
/* the properties of a feature that is imported: a text, a number and a yes or no as they are, another value as its
   JSON, and nothing where it is null */
function importedProperties(value: unknown): Record<string, GeoValue> {
  if (value === undefined || value === null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('its properties are not an object.');
  const properties: Record<string, GeoValue> = {};
  for (const [key, held] of Object.entries(value)) {
    if (held === null || held === undefined || !key) continue;
    const kept: GeoValue =
      typeof held === 'string' || typeof held === 'boolean' || (typeof held === 'number' && Number.isFinite(held))
        ? held
        : JSON.stringify(held);
    if (typeof kept === 'string' && kept.length > MOST_TEXT)
      throw new Error(`its property ${key} is longer than ${MOST_TEXT} characters.`);
    properties[key] = kept;
  }
  return properties;
}
/* the features of a text of GeoJSON: a collection, a list of features, one feature, or one geometry */
function featuresOfText(text: string): unknown[] {
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch (error) {
    throw new Error(`geojson is not JSON: ${error instanceof Error ? error.message : String(error)}.`);
  }
  if (Array.isArray(read)) return read;
  if (typeof read !== 'object' || read === null) throw new Error('geojson is not GeoJSON: it is no object.');
  const { type, features } = read as { type?: unknown; features?: unknown };
  if (type === 'FeatureCollection') {
    if (!Array.isArray(features)) throw new Error('geojson is a FeatureCollection without a list of features.');
    return features;
  }
  if (type === 'Feature') return [read];
  return [{ type: 'Feature', geometry: read, properties: {} }];
}

const PLACES = {
  type: 'array',
  items: { type: 'number' },
  minItems: 2,
  description:
    'Its places, as longitude, latitude, longitude, latitude and so on: one place for a point, two or more for a line, three or more for an area (not closed: it is closed for you).',
} as const;
const FEATURES = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  description: 'The ids of the features.',
} as const;

export const functions: readonly AgentFunction<Doc>[] = [
  fn(
    'add_feature',
    'Adds a feature: a point, a line or an area, with its name.',
    {
      kind: { type: 'string', description: 'What it is.', enum: ['point', 'line', 'area'] },
      places: PLACES,
      name: { type: 'string', description: 'What it is called.' },
    },
    ['kind', 'places', 'name'],
    (before, args) => {
      const doc = copyOf(before);
      const id = addDrawn(doc, geometryOf(textArg(args, 'kind'), args));
      const name = textArg(args, 'name');
      featureOf(doc, id).properties.name = name;
      return { document: doc, said: `Added "${name}" (id ${id}).`, label: `Add ${name}` };
    },
  ),
  fn(
    'import_features',
    `Imports GeoJSON as features of the data, as one change: a FeatureCollection, a list of features, one feature or one geometry, as text. Points, lines and areas are taken as they are, and each part of a multi-point, multi-line or multi-area as a feature of its own; their properties come along. A feature that is wrong is refused alone, with its place in the list and why, and the others are imported. ${MOST_IMPORTED_FEATURES} features at most in one call.`,
    {
      geojson: {
        type: 'string',
        description:
          'The GeoJSON, as text: a FeatureCollection, a list of features, one feature or one geometry. Places are longitude, latitude in degrees (RFC 7946).',
      },
      name_property: {
        type: 'string',
        description:
          'The property of the features that holds what each is called (as NAME or title); it is kept as name. name where none is given.',
      },
    },
    ['geojson'],
    (before, args) => {
      const doc = copyOf(before);
      const list = featuresOfText(textArg(args, 'geojson'));
      const naming = textArg(args, 'name_property', true) || 'name';
      let added = 0;
      const { taken, refused } = importEach(
        { features: list },
        'features',
        entry => {
          if (entry.type !== 'Feature') throw new Error('it is not a Feature.');
          const geometries = importedGeometries(entry.geometry);
          const properties = importedProperties(entry.properties);
          if (naming !== 'name' && properties[naming] !== undefined) {
            properties.name = properties[naming]!;
            delete properties[naming];
          }
          const given = typeof entry.id === 'number' ? String(entry.id) : entry.id;
          const ids = new Set(doc.features.map(feature => feature.id));
          geometries.forEach((geometry, part) => {
            const id = addDrawn(doc, geometry);
            const feature = featureOf(doc, id);
            const wanted =
              typeof given === 'string' && given ? (geometries.length > 1 ? `${given}-${part + 1}` : given) : '';
            if (wanted && wanted.length <= MOST_ID && !ids.has(wanted)) feature.id = wanted;
            feature.properties = { ...feature.properties, ...properties };
            ids.add(feature.id);
            added++;
          });
        },
        MOST_IMPORTED_FEATURES,
      );
      return {
        document: doc,
        said: [
          `Imported ${taken} feature${taken === 1 ? '' : 's'}${added !== taken ? ` as ${added} features of the data` : ''}.`,
          refusedSaid(refused),
        ]
          .filter(Boolean)
          .join(' '),
        label: `Import ${added} feature${added === 1 ? '' : 's'}`,
      };
    },
  ),
  fn(
    'reshape_feature',
    'Gives a feature other places: a point another place, a line or an area another shape.',
    { feature: { type: 'string', description: 'The id of the feature.' }, places: PLACES },
    ['feature', 'places'],
    (before, args) => {
      const doc = copyOf(before);
      const feature = featureOf(doc, textArg(args, 'feature'));
      const kind =
        feature.geometry.type === 'Point' ? 'point' : feature.geometry.type === 'LineString' ? 'line' : 'area';
      reshape(doc, feature.id, geometryOf(kind, args));
      return {
        document: doc,
        said: `Reshaped ${feature.id}.`,
        label: `Reshape ${String(feature.properties.name ?? feature.id)}`,
      };
    },
  ),
  fn(
    'set_property',
    'Sets a property of features, as name, status or homes; an empty value takes it away.',
    {
      features: FEATURES,
      property: { type: 'string', description: 'The name of the property.' },
      value: { type: 'string', description: 'Its value; a number or true or false is kept as one.' },
      as: {
        type: 'string',
        description: 'What the value is kept as, where it reads as another.',
        enum: ['text', 'number', 'boolean'],
      },
    },
    ['features', 'property'],
    (before, args) => {
      const doc = copyOf(before);
      const features = textsArg(args, 'features').map(id => featureOf(doc, id));
      if (!features.length) throw new Error('features names at least one feature.');
      const property = textArg(args, 'property');
      const text = typeof args.value === 'string' ? args.value.trim() : '';
      const as = textArg(args, 'as', true);
      for (const feature of features)
        if (text) feature.properties[property] = valueOf(text, as === 'text' ? 'text' : as);
        else delete feature.properties[property];
      const which = features.length === 1 ? features[0]!.id : `${features.length} features`;
      return {
        document: doc,
        said: text
          ? `${property} of ${which} is ${JSON.stringify(features[0]!.properties[property])}.`
          : `Took ${property} of ${which} away.`,
        label: `Set ${property}`,
      };
    },
  ),
  fn('remove_features', 'Takes features away.', { features: FEATURES }, ['features'], (before, args) => {
    const doc = copyOf(before);
    const ids = textsArg(args, 'features').map(id => featureOf(doc, id).id);
    erase(doc, ids);
    return {
      document: doc,
      said: `Took ${ids.join(', ')} away.`,
      label: `Remove ${ids.length === 1 ? ids[0] : `${ids.length} features`}`,
    };
  }),
];

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' &&
  value !== null &&
  (value as Doc).type === 'FeatureCollection' &&
  Array.isArray((value as Doc).features);

export const agent: AgentForm<Doc> = {
  name: 'geojson',
  about:
    'GeoJSON data holds features: points, lines and areas, each at places of longitude and latitude in degrees, with properties, of which name is what it is called. A map view shows it in a layer. Read the data before you change it, and give places as precise as you know them.',
  read: source => {
    const doc: unknown = source.trim() ? JSON.parse(source) : { type: 'FeatureCollection', features: [] };
    if (!isDocument(doc)) throw new Error('GeoJSON data is a FeatureCollection with features.');
    return doc;
  },
  write: doc => JSON.stringify(doc, null, 2) + '\n',
  describe,
  functions: withMeta(functions, meta),
};
