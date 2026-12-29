/* What a map reads of its layers: the data of the project that has places, GeoJSON data and that of every tool that
   offers library-geo a source of features (as NATO Vector Graphics data does, etalii.adp spec 117), and each layer as
   it is drawn, with the features its data has and the ones its filter keeps. How a map is drawn is in the tool library-geo's map.tsx, the earth in its
   geo.ts (library-geo/), and the language of a filter in filter.ts. */
import type { DeepReadonly, Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { GeoDocument, GeoFeature } from '../../../../libraries/library-geo/0.0.1/public';
import {
  addDrawn,
  emptyCollection,
  erase,
  nameOf,
  offerSource,
  reshape,
  sourceKinds,
  sourceOf,
} from '../../../../libraries/library-geo/0.0.1/public';
import type { GeoSource } from '../../../../libraries/library-geo/0.0.1/public';
import { kind as geodata } from '../../../data-gis-geojson/0.0.1/public';
import type { MapDocument, MapLayer } from '../document';
import { keep, loaded, ready } from '../format/filter';

type Feature = DeepReadonly<GeoFeature>;

/* GeoJSON data as a source of features: its features as they are, changed as its own designer changes them */
offerSource({
  kind: geodata.name,
  empty: emptyCollection,
  features: doc =>
    doc && typeof doc === 'object' && Array.isArray((doc as GeoDocument).features) ? (doc as GeoDocument).features : [],
  apply: (doc, edit) => {
    const data = doc as GeoDocument;
    if ('add' in edit) {
      return addDrawn(data, edit.add);
    }
    if ('reshape' in edit) {
      reshape(data, edit.reshape, edit.geometry);
    } else {
      erase(data, edit.delete);
    }
    return '';
  },
});

/* the items of the project whose data a layer can show: GeoJSON data first, then that of the other sources */
export const geoItems = (host: ToolHost): readonly Item[] =>
  [geodata.name, ...sourceKinds().filter(kind => kind !== geodata.name)].flatMap(kind => host.hierarchy.ofKind(kind));

/* A layer of a map as it is read: the layer, its place, the item that holds its data and that data, the features it
   has and the ones its filter keeps, and what is wrong with the filter. */
export interface ReadLayer {
  layer: DeepReadonly<MapLayer>;
  at: number;
  item?: Item | undefined;
  /* the source of its features, and its data as a collection of them */
  source?: GeoSource | undefined;
  data?: DeepReadonly<GeoDocument> | undefined;
  all: ReadonlyArray<DeepReadonly<GeoFeature>>;
  kept: ReadonlyArray<DeepReadonly<GeoFeature>>;
  wrong?: string;
}
/* The data of the layers as it was last read, by the id of its item. A change to anything of the project has the
   storage read documents again; a map goes on showing what it had until they are there. */
const had = new Map<string, DeepReadonly<GeoDocument> | null>();
const dataOf = (
  host: ToolHost,
  item: Item,
  source: GeoSource,
  zoom: number | undefined,
): DeepReadonly<GeoDocument> | null | undefined => {
  const read = host.hierarchy.doc<unknown>(item);
  /* data its own tool cannot read is no data: the layer draws nothing, and the file is the error in the Problems */
  const now: DeepReadonly<GeoDocument> | null | undefined =
    read === undefined
      ? undefined
      : read === null || host.shell.unread(item, read)
        ? null
        : {
            type: 'FeatureCollection',
            features: source.features(read, zoom === undefined ? undefined : { zoom }),
          };
  if (now !== undefined) {
    had.set(item.id, now);
  }
  return now !== undefined ? now : had.get(item.id);
};

/* The layers of a map, read. It answers nothing while the data of a layer or the language of the filters is on its
   way; arrives is called once the language is there. within() and near() of a filter find what they name among all
   the features of the map, whatever the filters keep. zoom is the whole zoom the map shows, where it is known: what
   is drawn as large as the map's scale says (a tactical graphic) is drawn for it. */
export function readLayers(
  host: ToolHost,
  doc: DeepReadonly<MapDocument>,
  named: (link: string | undefined) => Item | undefined,
  arrives: () => void,
  zoom?: number,
): ReadLayer[] | undefined {
  const read = doc.layers.map((layer, at) => {
    const item = named(layer.data);
    const source = item ? sourceOf(item.kind) : undefined;
    const data = item && source ? dataOf(host, item, source, zoom) : null;
    return { layer, at, item, source, data };
  });
  if (read.some(one => one.data === undefined)) {
    return undefined;
  }
  if (doc.layers.some(layer => layer.filter?.trim()) && !ready()) {
    void loaded().then(arrives);
    return undefined;
  }
  const everything = read.flatMap(one => one.data?.features ?? []);
  const called = (name: string): Feature | undefined =>
    everything.find(feature => nameOf(feature).toLowerCase() === name.toLowerCase());
  return read.map(({ layer, at, item, source, data }): ReadLayer => {
    const all = data?.features ?? [];
    const kept = keep(layer.filter, all, called);
    return 'error' in kept
      ? { layer, at, item, source, data: data ?? undefined, all, kept: [], wrong: kept.error }
      : { layer, at, item, source, data: data ?? undefined, all, kept: kept.features };
  });
}
