/* What GeoJSON data offers the agent a person set (src/core/platform/service/agent.ts; an experiment): its features in words,
   each with its id, what it is (a point, a line or an area), where it is and its properties; and the functions that
   add features, give them another place or shape, set and take away their properties, and take them away. A place is
   longitude and latitude in degrees, as GeoJSON has it. Features are added and reshaped as the designer's own drawing
   does (library-geo/draw.ts). Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  copyOf,
  importEach,
  refusedSaid,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import type { GeoDocument, GeoFeature, GeoValue, Geometry, Position } from '../../document';
import {
  addDrawn,
  AREA,
  drawn,
  erase,
  LINE,
  POINT,
  reshape,
  rounded,
  type DrawWay,
} from '../../../../../libraries/library-geo/0.0.1/public';
import { meta } from './meta';
import { perhaps, present } from '../../../../../../core/platform/present';
import { drop } from '../../../../../../core/platform/drop';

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
  if (geometry.type === 'Point') {
    return `point at ${placeText(geometry.coordinates)}`;
  }
  const places = geometry.type === 'LineString' ? geometry.coordinates : (geometry.coordinates[0] ?? []).slice(0, -1);
  const shown = places.slice(0, MOST_PLACES).map(placeText).join(', ');
  const more = places.length > MOST_PLACES ? ` and ${places.length - MOST_PLACES} more` : '';
  return `${geometry.type === 'LineString' ? 'line' : 'area'} of ${places.length} places: ${shown}${more}`;
}

/* What the agent is told of the document: its features, each with its place and properties. */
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
  if (doc.features.length > MOST_FEATURES) {
    lines.push(`… and ${doc.features.length - MOST_FEATURES} features more.`);
  }
  return lines.join('\n');
}

/* the places a function was given, longitude and latitude by turns */
function placesOf(args: Args): Position[] {
  const value = args.places;
  if (!Array.isArray(value) || value.length < 2 || value.length % 2 || !value.every(one => typeof one === 'number')) {
    throw new Error('places is a list of numbers: longitude, latitude, longitude, latitude and so on.');
  }
  const places: Position[] = [];
  for (let at = 0; at < value.length; at += 2) {
    const place: Position = [value[at] as number, value[at + 1] as number];
    if (Math.abs(place[0]) > 180 || Math.abs(place[1]) > 90) {
      throw new Error(`${placeText(place)} is not a place: longitude is -180 to 180, latitude -90 to 90.`);
    }
    places.push(rounded(place));
  }
  return places;
}
function geometryOf(way: string, args: Args): Geometry {
  const drawing = WAYS[way];
  if (!drawing) {
    throw new Error('kind is point, line or area.');
  }
  const geometry = drawn(drawing, placesOf(args));
  if (!geometry) {
    throw new Error(`A ${way} needs ${way === 'line' ? 'two' : 'three'} different places at least.`);
  }
  return geometry;
}
/* a value as it is kept: a number or a yes or no where it reads as one, and a text otherwise */
function valueOf(text: string, as: string): GeoValue {
  if (as === 'number' || (as === '' && /^-?\d+(\.\d+)?$/.test(text))) {
    const number = Number(text);
    if (!Number.isFinite(number)) {
      throw new Error(`"${text}" is not a number.`);
    }
    return number;
  }
  if (as === 'boolean' || (as === '' && /^(true|false)$/.test(text))) {
    return /^(true|yes)$/i.test(text);
  }
  return text;
}

/* the most features one import takes, the most places of one, and how long an id and a text may be, as a shared
   collection takes them (service/collaborate/objects.ts) */
const MOST_IMPORTED_FEATURES = 1000;
const MOST_IMPORTED_PLACES = 100_000;
const MOST_ID = 64;
const MOST_TEXT = 100_000;

/* a ring of an area that is being imported: closed where it is not, as add_feature closes one */
function importedRing(places: Position[]): Position[] {
  const ring = [...places];
  if (ring.length > MOST_IMPORTED_PLACES) {
    throw new Error(`a hole has ${ring.length} places, more than ${MOST_IMPORTED_PLACES}.`);
  }
  const [first, last] = [present(ring[0], 'ring[0]'), present(ring.at(-1), 'ring.at(-1)')];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }
  if (ring.length < 4) {
    throw new Error('a hole of an area needs three different places at least.');
  }
  return ring;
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

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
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
    `Imports many features at once, as one change: each a point, a line or an area, as add_feature adds one, with its name, an id of its own where it has one, and its properties. To import GeoJSON that was fetched or read, give each of its features here, longitude and latitude by turns as add_feature takes them, and each part of a multi-point, multi-line or multi-area as a feature of its own. A feature that does not fit what this function takes refuses the call, with where and why; one that fits and cannot be added, as a place that is no place on earth, is refused alone, with its place in the list and why, and the others are imported. ${MOST_IMPORTED_FEATURES} features at most in one call.`,
    {
      features: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED_FEATURES,
        description: 'The features to import, in their order.',
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', description: 'What it is.', enum: ['point', 'line', 'area'] },
            places: PLACES,
            holes: {
              type: 'array',
              description:
                'Of an area, the holes in it: each its places as longitude, latitude, longitude, latitude and so on, three places at least.',
              items: { type: 'array', items: { type: 'number' }, minItems: 6 },
            },
            name: { type: 'string', description: 'What it is called.' },
            id: {
              type: 'string',
              description: `An id of its own, as the GeoJSON gave it; one the data has already, or longer than ${MOST_ID} characters, is given another.`,
            },
            properties: {
              type: 'array',
              description: 'Its properties besides its name.',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', description: 'The name of the property.', minLength: 1 },
                  value: {
                    type: 'string',
                    description: 'Its value; a number or true or false is kept as one.',
                    maxLength: MOST_TEXT,
                  },
                  as: {
                    type: 'string',
                    description: 'What the value is kept as, where it reads as another.',
                    enum: ['text', 'number', 'boolean'],
                  },
                },
                required: ['name', 'value'],
              },
            },
          },
          required: ['kind', 'places'],
        },
      },
    },
    ['features'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(
        args,
        'features',
        entry => {
          const kind = textArg(entry, 'kind');
          const geometry = geometryOf(kind, entry);
          const holes = Array.isArray(entry.holes) ? entry.holes : [];
          if (holes.length && geometry.type !== 'Polygon') {
            throw new Error(`a ${kind} has no holes.`);
          }
          if (geometry.type === 'Polygon') {
            for (const hole of holes) {
              geometry.coordinates.push(importedRing(placesOf({ places: hole })));
            }
          }
          const properties: Record<string, GeoValue> = {};
          for (const one of Array.isArray(entry.properties) ? (entry.properties as Args[]) : []) {
            const text = textArg(one, 'value', true);
            const as = textArg(one, 'as', true);
            if (text) {
              properties[textArg(one, 'name')] = valueOf(text, as === 'text' ? 'text' : as);
            }
          }
          const name = textArg(entry, 'name', true);
          if (name) {
            properties.name = name;
          }
          const id = addDrawn(doc, geometry);
          const feature = featureOf(doc, id);
          const wanted = textArg(entry, 'id', true);
          if (wanted && wanted.length <= MOST_ID && !doc.features.some(one => one.id === wanted)) {
            feature.id = wanted;
          }
          feature.properties = { ...feature.properties, ...properties };
        },
        MOST_IMPORTED_FEATURES,
      );
      return {
        document: doc,
        said: [`Imported ${taken} feature${taken === 1 ? '' : 's'}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Import ${taken} feature${taken === 1 ? '' : 's'}`,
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
      if (!features.length) {
        throw new Error('features names at least one feature.');
      }
      const property = textArg(args, 'property');
      const text = typeof args.value === 'string' ? args.value.trim() : '';
      const as = textArg(args, 'as', true);
      for (const feature of features) {
        if (text) {
          feature.properties[property] = valueOf(text, as === 'text' ? 'text' : as);
        } else {
          drop(feature.properties, property);
        }
      }
      const which = features.length === 1 ? present(features[0], 'features[0]').id : `${features.length} features`;
      return {
        document: doc,
        said: text
          ? `${property} of ${which} is ${JSON.stringify(present(features[0], 'features[0]').properties[property])}.`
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
  perhaps<unknown>((value as Doc).type) === 'FeatureCollection' &&
  Array.isArray((value as Doc).features);

export const agent: AgentForm<Doc> = {
  name: 'geojson',
  about:
    'GeoJSON data holds features: points, lines and areas, each at places of longitude and latitude in degrees, with properties, of which name is what it is called. A map view shows it in a layer. Read the data before you change it, and give places as precise as you know them.',
  read: source => {
    const doc: unknown = source.trim() ? JSON.parse(source) : { type: 'FeatureCollection', features: [] };
    if (!isDocument(doc)) {
      throw new Error('GeoJSON data is a FeatureCollection with features.');
    }
    return doc;
  },
  write: doc => JSON.stringify(doc, null, 2) + '\n',
  describe,
  functions: withMeta(functions, meta),
};
