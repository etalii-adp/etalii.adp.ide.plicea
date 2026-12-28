/* What a map does: panning, zooming, choosing and editing what lies on it. */
import { BASES, type BaseLayer } from '../bases';
import type { DrawnLayer, DrawnMapPlane, MapAt, MapEdit, MapTogether } from './map';
import type { ComponentChildren } from 'preact';
import { nth } from '../../../../../core/platform/present';
import { usePlaneView } from './use-map-plane/plane-view';
import { usePlaneFeatures } from './use-map-plane/plane-features';

/* what MapPlane shows and what its events do, worked out before it is drawn */
export function useMapPlane({
  layers,
  where,
  move,
  picked,
  pick,
  clear = 0,
  edit,
  several = false,
  base = nth(BASES, 0),
  chooseBase,
  together,
  menu,
  zoomed,
  children,
}: {
  layers: readonly DrawnLayer[];
  where: MapAt | null;
  move: (where: MapAt | null) => void;
  picked: string;
  pick: (element: string) => void;
  clear?: number;
  edit?: MapEdit | undefined;
  several?: boolean;
  base?: BaseLayer;
  chooseBase?: ((x: number, y: number) => void) | undefined;
  together?: MapTogether | undefined;
  menu?: ((x: number, y: number, element: string) => void) | undefined;
  /* told the zoom the map shows, whenever it changes: what is drawn as large as the map's scale says (a tactical
     graphic) is drawn anew for it */
  zoomed?: ((zoom: number) => void) | undefined;
  children?: ComponentChildren;
}): DrawnMapPlane {
  const planeView = usePlaneView({ base, edit, layers, clear, where, move });
  const {
    sketch,
    finish,
    hover,
    placeOf,
    stay,
    way,
    shown,
    live,
    point,
    middle,
    room,
    most,
    wheeled,
    came,
    pointer,
    size,
    drawnTiles,
    come,
    level,
    path,
    zoom,
    within,
    drawing,
    previewed,
    drawAt,
  } = planeView;
  const { dragging, mark, ids, isLive, drawnFeature, shaped, shared, boxOfElement, drawn } = usePlaneFeatures(
    { edit, several, pick, picked, layers, together, zoomed, move },
    planeView,
  );
  return {
    move,
    pick,
    edit,
    base,
    chooseBase,
    together,
    menu,
    children,
    most,
    room,
    wheeled,
    came,
    sketch,
    pointer,
    hover,
    live,
    way,
    size,
    shown,
    drawnTiles,
    come,
    level,
    middle,
    point,
    path,
    zoom,
    within,
    placeOf,
    stay,
    drawing,
    previewed,
    finish,
    drawAt,
    dragging,
    mark,
    ids,
    isLive,
    drawnFeature,
    shaped,
    shared,
    boxOfElement,
    drawn,
  };
}

/** What the map shows, and what can be done on it. */
export type MapShown = ReturnType<typeof useMapPlane>;
