/* What the template map.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { GeoFeature, BaseLayer } from '../../../../../libraries/library-geo/0.0.1/public';
import { type NvgDocument, allOf } from '../../format/read-nvg';
import type { MapEdit, MapTogether, MapAt } from '../../../../../libraries/library-geo/0.0.1/client/public';
import { useState, useEffect, useMemo } from 'preact/hooks';
import { drawSymbols, markedFeatures } from './layers';

/* the name under which this browser keeps whether the maps of NVG data say the labels of their elements (host.shell.look):
   they do unless it was turned off with the button beside the search (Peter, 2026-12-18) */
export const LABELS_LOOK = 'nvg-labels';

export const says = (feature: GeoFeature, looked: string): boolean =>
  !looked ||
  Object.values(feature.properties).some(value => String(value).toLowerCase().includes(looked)) ||
  feature.id.toLowerCase().includes(looked);

/* what NvgMap is drawn with (useNvgMap) */
export interface DrawnNvgMap {
  where: MapAt | null;
  move: Dispatch<StateUpdater<MapAt | null>>;
  search: string;
  find: Dispatch<StateUpdater<string>>;
  zoomTo: Dispatch<StateUpdater<number | undefined>>;
  features: GeoFeature[];
  looked: string;
  colour: string;
  base: BaseLayer;
  chooseBase: ((x: number, y: number) => void) | undefined;
  picked: string;
  pick: (element: string) => void;
  menu: (x: number, y: number) => void;
  up: (() => void) | undefined;
  edit: MapEdit | undefined;
  choose: ((way: string) => void) | undefined;
  together: MapTogether | undefined;
  labels: boolean;
  showLabels: (on: boolean) => void;
}

/* what NvgMap shows and what its events do, worked out before it is drawn */
export function useNvgMap({
  document,
  size,
  colour,
  base,
  chooseBase,
  picked,
  pick,
  menu,
  up,
  edit,
  choose,
  together,
  labels,
  showLabels,
}: {
  document: NvgDocument;
  /* how large its symbols are drawn, in pixels (layers.ts, sizeSymbols): drawn again when it changes */
  size: number;
  colour: string;
  base: BaseLayer;
  /* opens the menu of the base layers beside the zoom, at a point of the page */
  chooseBase?: (x: number, y: number) => void;
  picked: string;
  pick: (element: string) => void;
  /* opens the context menu of the element marked, at a point of the page */
  menu: (x: number, y: number) => void;
  up: (() => void) | undefined;
  /* what the Toolbox's ways draw, reshape and erase on the map; none where the data cannot be changed */
  edit?: MapEdit | undefined;
  /* chooses a way of the Toolbox by its key (V, P, L, A, E) */
  choose?: ((way: string) => void) | undefined;
  /* the others the data is shared with (spec 102) */
  together?: MapTogether | undefined;
  /* whether the labels of the elements show beside them, and turning them on or off (the button beside the search) */
  labels: boolean;
  showLabels: (on: boolean) => void;
}): DrawnNvgMap {
  const [where, move] = useState<MapAt | null>(null);
  const [search, find] = useState('');
  const [drawn, redraw] = useState(0);
  /* the whole zoom the map shows: its tactical graphics are drawn for it */
  const [zoom, zoomTo] = useState<number | undefined>(undefined);
  const step = zoom === undefined ? undefined : Math.round(zoom);
  useEffect(() => {
    let gone = false;
    void drawSymbols(allOf(document.elements), step).then(came => {
      if (came && !gone) {
        redraw(count => count + 1);
      }
    });
    return () => {
      gone = true;
    };
  }, [document, step, size, labels]);
  const features = useMemo(() => markedFeatures(document, step), [document, drawn, step, size, labels]);
  const looked = search.trim().toLowerCase();
  return {
    where,
    move,
    search,
    find,
    zoomTo,
    features,
    looked,
    colour,
    base,
    chooseBase,
    picked,
    pick,
    menu,
    up,
    edit,
    choose,
    together,
    labels,
    showLabels,
  };
}
