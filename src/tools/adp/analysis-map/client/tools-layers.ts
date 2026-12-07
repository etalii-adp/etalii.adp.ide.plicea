/* What a map reads of its layers: the GeoJSON data of the project, and each layer as it is drawn, with the features
   its data has and the ones its filter keeps. How a map is drawn is in the data's tools-map.tsx, the earth in its
   tools-geo.ts, and the language of a filter in tools-filter.ts. */
import { host } from '../../../../client/common/tool/host';
import type { DeepReadonly, Item } from '../../../../client/common/tool/kit';
import type { GeoDocument, GeoFeature } from '../../data-geojson/tools-document';
import { nameOf } from '../../data-geojson/client/tools-geo';
import { kind as geodata } from '../../data-geojson/disk/tools-kind';
import type { MapDocument, MapLayer } from '../tools-document';
import { keep, loaded, ready } from './tools-filter';

type Feature = DeepReadonly<GeoFeature>;

/* the items of the project that hold GeoJSON data */
export const geoItems = (): readonly Item[] => host.items.ofKind(geodata.name);

/* A layer of a map as it is read: the layer, its place, the item that holds its data and that data, the features it
   has and the ones its filter keeps, and what is wrong with the filter. */
export interface ReadLayer {
  layer: DeepReadonly<MapLayer>;
  at: number;
  item?: Item;
  data?: DeepReadonly<GeoDocument>;
  all: readonly DeepReadonly<GeoFeature>[];
  kept: readonly DeepReadonly<GeoFeature>[];
  wrong?: string;
}
/* The data of the layers as it was last read, by the id of its item. A change to anything of the project has the
   storage read documents again; a map goes on showing what it had until they are there. */
const had = new Map<string, DeepReadonly<GeoDocument> | null>();
const dataOf = (item: Item): DeepReadonly<GeoDocument> | null | undefined => {
  const read = host.stores.doc<GeoDocument>(item);
  /* data its own tool cannot read is no data: the layer draws nothing, and the file is the error in the Problems */
  const now = read != null && host.documents.unread(item, read) ? null : read;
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
    const data = item && item.kind === geodata.name ? dataOf(item) : null;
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
