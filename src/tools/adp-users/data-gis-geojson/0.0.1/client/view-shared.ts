/* What opened.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Item } from '../../../../../core/client/portal/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Shown, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { GeoDocument } from '../document';
import { type BaseLayer, isDrawing, propertiesOf, says } from '../../../../libraries/library-geo/0.0.1/public';
import type { MapTogether, MapAt } from '../../../../libraries/library-geo/0.0.1/client/public';
import { useState, useRef, useEffect } from 'preact/hooks';

/* the document as it is drawn, which nothing of the drawing changes */
type ShownDoc = NonNullable<Shown<GeoDocument>['doc']>;
/* what GeoData is drawn with (useGeoData) */
export type DrawnGeoData =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      doc: ShownDoc;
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
      found: Array<ShownDoc['features'][number]>;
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
