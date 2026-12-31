/* A map view as a shared document (spec 102, applied to the map view): the map itself (where it opens, whether it shows
   as a map or a table, its base layer) and each layer, an object of its own, so that two participants that change two
   layers at once change two objects, and Undo of one member of a layer leaves one another changed since. A layer keeps
   its id in the file (`id`), which is how it is known again in the document a person changed, and its place among the
   layers by a number (order.ts), so that a layer moved up or down changes that layer alone. Nothing here draws. */

import type { SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Position } from '../../../../../libraries/library-geo/0.0.1/public';
import { LAYER_ID, newLayerId, type MapDocument, type MapLayer } from '../../document';
import { nth } from '../../../../../../core/platform/present';
import { spelledNow } from '../../../../../../core/platform/texts/former-keys';

/* the object that is the map itself, and a layer, whose object's id is `l.` and its own */
export type MapObject =
  | { id: 'map'; t: 'm'; at?: Position; zoom?: number; shows?: 'map' | 'table'; base?: string }
  | {
      id: string;
      t: 'l';
      order: number;
      name: string;
      color: string;
      data?: string;
      hidden?: true;
      labels?: true;
      filled?: true;
      filter?: string;
    };
export type MapShared = Shared<MapObject>;
type LayerObject = Extract<MapObject, { t: 'l' }>;

export const MAP_ID = 'map';
const LAYER = 'l.';
const MOST_TEXT = 100_000;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const KEYS = {
  m: ['id', 't', 'at', 'zoom', 'shows', 'base'],
  l: ['id', 't', 'order', 'name', 'color', 'data', 'hidden', 'labels', 'filled', 'filter'],
} as const;

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfMap(object: MapObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a map view can hold */
export function mapOfLine(line: string): MapObject | undefined {
  let value: unknown;
  try {
    value = spelledNow(JSON.parse(line));
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'm' && t !== 'l') {
    return undefined;
  }
  if (Object.keys(object).some(key => !(KEYS[t] as readonly string[]).includes(key))) {
    return undefined;
  }
  if (t === 'm') {
    if (object.id !== MAP_ID) {
      return undefined;
    }
    if (object.at !== undefined && !(Array.isArray(object.at) && object.at.length === 2 && object.at.every(isNumber))) {
      return undefined;
    }
    if (object.zoom !== undefined && !isNumber(object.zoom)) {
      return undefined;
    }
    if (object.shows !== undefined && object.shows !== 'map' && object.shows !== 'table') {
      return undefined;
    }
    if (object.base !== undefined && !isText(object.base)) {
      return undefined;
    }
    return object as MapObject;
  }
  if (typeof object.id !== 'string' || !object.id.startsWith(LAYER) || !LAYER_ID.test(object.id.slice(LAYER.length))) {
    return undefined;
  }
  if (!isNumber(object.order) || !isText(object.name) || !isText(object.color)) {
    return undefined;
  }
  for (const key of ['data', 'filter'] as const) {
    if (object[key] !== undefined && !isText(object[key])) {
      return undefined;
    }
  }
  for (const key of ['hidden', 'labels', 'filled'] as const) {
    if (object[key] !== undefined && object[key] !== true) {
      return undefined;
    }
  }
  return object as MapObject;
}

export const MAP_LINES: Lines<MapObject> = { lineOf: lineOfMap, objectOf: mapOfLine };

/* the map view, made of its objects: the layers by their numbers */
export function mapDocOf(shared: MapShared): MapDocument {
  const map = shared.objects.find(object => object.t === 'm');
  const layers = shared.objects
    .filter((object): object is LayerObject => object.t === 'l')
    .sort((a, b) => a.order - b.order)
    .map((layer): MapLayer => ({
      id: layer.id.slice(LAYER.length),
      name: layer.name,
      ...(layer.data !== undefined ? { data: layer.data } : {}),
      color: layer.color,
      ...(layer.hidden ? { hidden: true } : {}),
      ...(layer.labels ? { labels: true } : {}),
      ...(layer.filled ? { filled: true } : {}),
      ...(layer.filter !== undefined ? { filter: layer.filter } : {}),
    }));
  return {
    layers,
    ...(map?.t === 'm' && map.at ? { at: [map.at[0], map.at[1]] as Position } : {}),
    ...(map?.t === 'm' && map.zoom !== undefined ? { zoom: map.zoom } : {}),
    ...(map?.t === 'm' && map.shows ? { shows: map.shows } : {}),
    ...(map?.t === 'm' && map.base !== undefined ? { base: map.base } : {}),
  };
}

/* The objects of a map view a person changed, keeping the numbers of the layers that kept their place. A layer
   without an id, or with one another layer has, gets a new one. The numbers are collaborate's (ordersOf, what it hands
   the tool's form). */
export function mapSharedOf(ordersOf: SharingKit['ordersOf'], doc: MapDocument, before?: MapShared): MapShared {
  const taken = new Set<string>();
  const ids = doc.layers.map(layer => {
    let id = layer.id && LAYER_ID.test(layer.id) && !taken.has(layer.id) ? layer.id : newLayerId();
    while (taken.has(id)) {
      id = newLayerId();
    }
    taken.add(id);
    return LAYER + id;
  });
  const was = new Map(
    (before?.objects ?? []).flatMap(object => (object.t === 'l' ? [[object.id, object.order] as const] : [])),
  );
  const orders = ordersOf(ids, was);
  const map: MapObject = {
    id: MAP_ID,
    t: 'm',
    ...(doc.at ? { at: [doc.at[0], doc.at[1]] as Position } : {}),
    ...(doc.zoom !== undefined ? { zoom: doc.zoom } : {}),
    ...(doc.shows ? { shows: doc.shows } : {}),
    ...(doc.base !== undefined ? { base: doc.base } : {}),
  };
  return {
    objects: [
      map,
      ...doc.layers.map((layer, at): MapObject => ({
        id: nth(ids, at),
        t: 'l',
        order: nth(orders, at),
        name: layer.name,
        color: layer.color,
        ...(layer.data !== undefined ? { data: layer.data } : {}),
        ...(layer.hidden ? { hidden: true as const } : {}),
        ...(layer.labels ? { labels: true as const } : {}),
        ...(layer.filled ? { filled: true as const } : {}),
        ...(layer.filter !== undefined ? { filter: layer.filter } : {}),
      })),
    ],
  };
}

/* whether a layer has no id, or one another layer has too, which a collaboration gives one before it shares it */
export function mapNeedsIds(doc: MapDocument): boolean {
  const seen = new Set<string>();
  return doc.layers.some(layer => {
    if (!layer.id || !LAYER_ID.test(layer.id) || seen.has(layer.id)) {
      return true;
    }
    seen.add(layer.id);
    return false;
  });
}

/* the GeoJSON data the layers show, by the ids of their items */
export const mapData = (doc: MapDocument): string[] => [
  ...new Set(doc.layers.flatMap(layer => (layer.data ? [layer.data] : []))),
];

export const isMapDocument = (value: unknown): value is MapDocument =>
  typeof value === 'object' && value !== null && Array.isArray((value as MapDocument).layers);
