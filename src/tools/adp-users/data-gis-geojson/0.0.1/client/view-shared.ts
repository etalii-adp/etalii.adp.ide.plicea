/* What view.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Position, GeoValue } from '../document';
import type { Item } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Shown, ToolHost } from '../../../../../core/client/common/tool/kit';
import type { GeoDocument } from '../document';
import { type BaseLayer, isDrawing, propertiesOf, says } from '../../../../libraries/library-geo/0.0.1/public';
import type { MapTogether, MapAt } from '../../../../libraries/library-geo/0.0.1/client/public';
import { useState, useRef, useEffect } from 'preact/hooks';

/* what GeoData is drawn with (useGeoData) */
export type DrawnGeoData =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      doc: {
        readonly type: 'FeatureCollection';
        readonly features: ReadonlyArray<{
          readonly type: 'Feature';
          readonly id: string;
          readonly geometry:
            | { readonly type: 'Point'; readonly coordinates: Readonly<Position> }
            | { readonly type: 'LineString'; readonly coordinates: ReadonlyArray<Readonly<Position>> }
            | { readonly type: 'Polygon'; readonly coordinates: ReadonlyArray<ReadonlyArray<Readonly<Position>>> };
          readonly properties: Readonly<Record<string, GeoValue>>;
          readonly mark?: {
            readonly svg: string;
            readonly width: number;
            readonly height: number;
            readonly anchor: { readonly x: number; readonly y: number };
            readonly body?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
            readonly said?: string;
          };
          readonly figure?: ReadonlyArray<
            | {
                readonly kind: 'shape';
                readonly geometry:
                  | { readonly type: 'LineString'; readonly coordinates: ReadonlyArray<Readonly<Position>> }
                  | {
                      readonly type: 'Polygon';
                      readonly coordinates: ReadonlyArray<ReadonlyArray<Readonly<Position>>>;
                    };
                readonly stroke?: string;
                readonly fill?: string;
                readonly width?: number;
                readonly dash?: string;
                readonly opacity?: number;
              }
            | {
                readonly kind: 'text';
                readonly at: Readonly<Position>;
                readonly text: string;
                readonly colour?: string;
                readonly size?: number;
                readonly align?: 'middle' | 'start' | 'end';
                readonly outline?: string;
                readonly dx?: number;
                readonly dy?: number;
                readonly angle?: number;
              }
            | {
                readonly kind: 'image';
                readonly at: Readonly<Position>;
                readonly href: string;
                readonly width: number;
                readonly height: number;
                readonly dx?: number;
                readonly dy?: number;
                readonly angle?: number;
              }
          >;
        }>;
      };
      picked: string;
      pick: (element: string) => void;
      locked: boolean;
      change: (by: (doc: GeoDocument) => void, pick?: string | (() => string)) => Promise<void>;
      way: string | undefined;
      choose: ((way: string) => void) | undefined;
      colour: string;
      add: () => void;
      base: BaseLayer;
      chooseBase: (x: number, y: number) => void;
      together: MapTogether | undefined;
      menu: (x: number, y: number, element: string) => boolean;
      up: (() => void) | undefined;
      host: ToolHost;
      item: Item;
      mode: string;
      search: string;
      find: Dispatch<StateUpdater<string>>;
      where: MapAt | null;
      move: Dispatch<StateUpdater<MapAt | null>>;
      looked: string;
      properties: string[];
      found: Array<{
        readonly type: 'Feature';
        readonly id: string;
        readonly geometry:
          | { readonly type: 'Point'; readonly coordinates: Readonly<Position> }
          | { readonly type: 'LineString'; readonly coordinates: ReadonlyArray<Readonly<Position>> }
          | { readonly type: 'Polygon'; readonly coordinates: ReadonlyArray<ReadonlyArray<Readonly<Position>>> };
        readonly properties: Readonly<Record<string, GeoValue>>;
        readonly mark?: {
          readonly svg: string;
          readonly width: number;
          readonly height: number;
          readonly anchor: { readonly x: number; readonly y: number };
          readonly body?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
          readonly said?: string;
        };
        readonly figure?: ReadonlyArray<
          | {
              readonly kind: 'shape';
              readonly geometry:
                | { readonly type: 'LineString'; readonly coordinates: ReadonlyArray<Readonly<Position>> }
                | { readonly type: 'Polygon'; readonly coordinates: ReadonlyArray<ReadonlyArray<Readonly<Position>>> };
              readonly stroke?: string;
              readonly fill?: string;
              readonly width?: number;
              readonly dash?: string;
              readonly opacity?: number;
            }
          | {
              readonly kind: 'text';
              readonly at: Readonly<Position>;
              readonly text: string;
              readonly colour?: string;
              readonly size?: number;
              readonly align?: 'middle' | 'start' | 'end';
              readonly outline?: string;
              readonly dx?: number;
              readonly dy?: number;
              readonly angle?: number;
            }
          | {
              readonly kind: 'image';
              readonly at: Readonly<Position>;
              readonly href: string;
              readonly width: number;
              readonly height: number;
              readonly dx?: number;
              readonly dy?: number;
              readonly angle?: number;
            }
        >;
      }>;
    };

/* what GeoData shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useGeoData({
  doc,
  shows,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  colour,
  add,
  showMap,
  base,
  chooseBase,
  together,
  menu,
  up,
  host,
  item,
}: Shown<GeoDocument> & {
  host: ToolHost;
  colour: string;
  add: () => void;
  showMap: () => void;
  base: BaseLayer;
  chooseBase: (x: number, y: number) => void;
  together?: MapTogether;
  /* opens the context menu of a feature ('f.' and its id) or of the map ('') at a point of the page; false where it has
     nothing to offer */
  menu: (x: number, y: number, element: string) => boolean;
}): DrawnGeoData {
  const mode = shows === 'map' ? 'map' : 'table';
  const [search, find] = useState('');
  const [where, move] = useState<MapAt | null>(null);
  /* a way to draw that is chosen while the table shows shows the map, where it draws */
  const chosen = useRef(way);
  useEffect(() => {
    if (chosen.current !== way && isDrawing(way) && mode === 'table' && !locked) {
      setTimeout(showMap, 0);
    }
    chosen.current = way;
  }, [way]);
  if (!doc) {
    return { stop: 0 as const };
  }
  const looked = search.trim().toLowerCase();
  const properties = propertiesOf(doc.features).filter(property => property !== 'name');
  const found = doc.features.filter(feature => says(feature, looked));
  return {
    stop: 1 as const,
    doc,
    picked,
    pick,
    locked,
    change,
    way,
    choose,
    colour,
    add,
    base,
    chooseBase,
    together,
    menu,
    up,
    host,
    item,
    mode,
    search,
    find,
    where,
    move,
    looked,
    properties,
    found,
  };
}
