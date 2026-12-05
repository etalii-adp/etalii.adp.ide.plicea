/* What the tools of a map share in how they read it: the sheet of a feature, the GeoJSON data of the project, and
   the layers of a map as they are drawn: the features their data has and the ones their filters keep. How a map is
   drawn is in map.tsx, the earth in geo.ts, and the language of a filter in geo-filter.ts. */
import { KINDS } from '../kinds';
import { ofTool } from '../model';
import { project } from '../storage';
import type {
  DeepReadonly,
  GeoDocument,
  GeoFeature,
  GeoValue,
  Item,
  MapDocument,
  MapLayer,
  PropRow,
  PropSheet,
} from '../types';
import { nameOf, placesOf, propertiesOf } from './geo';
import { keep, loaded, ready } from './geo-filter';
import { removes, typed, unread, type Sheets } from './shared';

type Feature = DeepReadonly<GeoFeature>;

/* what the kinds of geometry are called */
export const GEOMETRY = { Point: 'Point', LineString: 'Line', Polygon: 'Area' } as const;
/* what was typed for a property: a number or yes and no where it reads as one, and nothing for nothing */
const valueOf = (text: string): GeoValue | undefined => {
  const said = text.trim();
  if (said === '') return undefined;
  if (said === 'true' || said === 'false') return said === 'true';
  return Number.isFinite(Number(said)) ? Number(said) : said;
};
/* a place as a number of six decimals, which is about a hand's width */
const degrees = (value: number): string => String(Math.round(value * 1e6) / 1e6);

/* The sheet of a feature: what it is called, what it is, where it is, and its properties, which are those the
   features of its collection have. layer is the layer it shows in, where it shows on a map. */
export function featureSheet(
  doc: DeepReadonly<GeoDocument>,
  id: string,
  sheets: Sheets<GeoDocument>,
  layer?: string,
): PropSheet | null {
  const feature = doc.features.find(one => one.id === id);
  if (!feature) return null;
  const { change, locked } = sheets;
  const mine = (doc: GeoDocument): GeoFeature => doc.features.find(one => one.id === id)!;
  const { geometry } = feature;
  const set = (property: string, text: string): void =>
    void change(doc => {
      const value = valueOf(text);
      if (value === undefined) delete mine(doc).properties[property];
      else mine(doc).properties[property] = value;
    });
  /* a point is put somewhere else by its longitude and latitude */
  const put = (which: 0 | 1, text: string): void => {
    const value = Number(text);
    const most = which ? 90 : 180;
    if (text.trim() === '' || !Number.isFinite(value) || Math.abs(value) > most) return;
    void change(doc => {
      const { geometry } = mine(doc);
      if (geometry.type === 'Point') geometry.coordinates[which] = value;
    });
  };
  const where: PropRow[] =
    geometry.type === 'Point'
      ? [
          ['Longitude', typed(degrees(geometry.coordinates[0]), text => put(0, text), locked)],
          ['Latitude', typed(degrees(geometry.coordinates[1]), text => put(1, text), locked)],
        ]
      : [['Drawn through', `${placesOf(geometry).length} places`]];
  return {
    icon: 'pin',
    title: nameOf(feature),
    subtitle: layer ?? 'Feature',
    groups: [
      [
        'Feature',
        [
          ['Name', typed(String(feature.properties.name ?? ''), text => set('name', text), locked)],
          ['Geometry', GEOMETRY[geometry.type]],
          ['Id', feature.id],
        ],
      ],
      ['Place', where],
      [
        'Properties',
        propertiesOf(doc.features)
          .filter(property => property !== 'name')
          .map((property): PropRow => [
            property,
            typed(String(feature.properties[property] ?? ''), text => set(property, text), locked),
          ]),
      ],
      removes(
        'feature',
        () =>
          void change(doc => {
            doc.features = doc.features.filter(one => one.id !== id);
          }, ''),
        locked,
      ),
    ],
  };
}

/* the items of the project that hold GeoJSON data */
export const geoItems = (): readonly Item[] => ofTool('geodata');

/* A layer of a map as it is read: the layer and its place among the layers, the item that holds its data and that
   data, the features the data has and the ones the filter of the layer keeps, and what is wrong with the filter. */
export interface ReadLayer {
  layer: DeepReadonly<MapLayer>;
  at: number;
  item?: Item;
  data?: DeepReadonly<GeoDocument>;
  all: readonly Feature[];
  kept: readonly Feature[];
  wrong?: string;
}
/* The data of the layers as it was last read, by the id of its item. A change to anything of the project has the
   storage read documents again; a map goes on showing what it had until they are there. */
const had = new Map<string, DeepReadonly<GeoDocument> | null>();
const dataOf = (item: Item): DeepReadonly<GeoDocument> | null | undefined => {
  const read = project.content.doc<GeoDocument>(item);
  /* data its own tool cannot read is no data: the layer draws nothing, and the file is the error in the Problems */
  const now = read != null && unread(item, read) ? null : read;
  if (now !== undefined) had.set(item.id, now);
  return now !== undefined ? now : had.get(item.id);
};

/* The layers of a map, read. It answers nothing while the data of a layer or the language of the filters is on its
   way; arrives is called once the language is there. within() and near() of a filter find what they name among all
   the features of the map, whatever the filters keep. */
export function readLayers(
  doc: DeepReadonly<MapDocument>,
  named: (link: string | undefined) => Item | undefined,
  arrives: () => void,
): ReadLayer[] | undefined {
  const read = doc.layers.map((layer, at) => {
    const item = named(layer.data);
    const data = item && KINDS[item.kind].tool === 'geodata' ? dataOf(item) : null;
    return { layer, at, item, data };
  });
  if (read.some(one => one.data === undefined)) return undefined;
  if (doc.layers.some(layer => layer.filter?.trim()) && !ready()) {
    void loaded().then(arrives);
    return undefined;
  }
  const everything = read.flatMap(one => one.data?.features ?? []);
  const called = (name: string): Feature | undefined =>
    everything.find(feature => nameOf(feature).toLowerCase() === name.toLowerCase());
  return read.map(({ layer, at, item, data }): ReadLayer => {
    const all = data?.features ?? [];
    const kept = keep(layer.filter, all, called);
    return 'error' in kept
      ? { layer, at, item, data: data ?? undefined, all, kept: [], wrong: kept.error }
      : { layer, at, item, data: data ?? undefined, all, kept: kept.features };
  });
}
