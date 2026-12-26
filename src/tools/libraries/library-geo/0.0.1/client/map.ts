/* What the template map.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import {
  type DeepReadonly,
  type Presence,
  type Doing,
  SELECT,
  follow,
  still,
  addsToSelection,
  pickedOf,
  toggled,
  idsOf,
  REVEAL,
} from '../../../../../core/client/common/tool/kit';
import type { GeoFeature, Position, FigurePart, Geometry } from '../geojson';
import { ZOOM, type Tile, boxOf, fit, toPlane, toPlace, tilesFor, standInsFor } from '../geo';
import { namePlace } from './label';
import { BASES, type BaseLayer } from '../bases';
import type { ComponentChildren } from 'preact';
import { useRef, useState, useLayoutEffect, useEffect } from 'preact/hooks';
import { rounded, isDrawing, LINE, AREA, LEAST, drawn as drawnOf, POINT, ERASE, moved } from '../draw';

export type Feature = DeepReadonly<GeoFeature>;

/* Where the tiles come from, and whose they are, is the base layer's (bases.ts). They are asked for as the tile
   usage policy of OpenStreetMap asks (https://operations.osmfoundation.org/policies/tiles/), and so of every base
   layer: only the tiles a map shows and the ones right beside them, at the address of the tile itself so that the
   browser keeps each for as long as its answer says, with whose they are named on the map, and with the site that
   asks for them (REFERRER). */
/* A tile says which site asks for it, and no more than the site: the policy refuses a tile to a page that does not.
   It is said on the tile itself, since a page may tell other sites nothing, as the pages of the local program do. */
export const REFERRER = 'strict-origin-when-cross-origin';

/* a map with nothing on it shows most of the earth */
export const EARTH: MapAt = { at: [0, 25], zoom: ZOOM.least };

/* the wheel zooms by so much, once at most in so many milliseconds */
export const WHEEL_STEP = 0.5;

export const WHEEL_PACE = 120;

/* The tiles in an order that does not change while they stay on the map, so that none is moved in the page, which
   would draw it anew; which is over which is said by its z-index. */
/* how long a tile takes to fade in, as view.css has it, and a little more */
export const FADE = 250;

export const byKey = (a: Tile, b: Tile): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/* where a map is: the place in its middle, and how close it is */
export interface MapAt {
  at: Position;
  zoom: number;
}

/* A layer as a map draws it: what its features are called as elements (key, before the id of a feature), its colour,
   whether the features show their names, the features, and which of them are not what is looked for, by their ids. */
export interface DrawnLayer {
  key: string;
  colour: string;
  labels: boolean;
  features: readonly Feature[];
  faded?: ReadonlySet<string>;
  /* the id another document names a feature by, as a linked item (data-item), where it has one */
  item?: (feature: Feature) => string | undefined;
}

/* What a map that changes its features is told: the way of the Toolbox that is chosen, whether the features of a layer
   can be changed (by its key), and what is done with a drawing that is finished, with a feature that was moved or
   reshaped (by what it is called as an element) and with one that is clicked to be taken away. */
export interface MapEdit {
  way: string;
  /* the fewest places what is drawn takes, where it is more than a line or an area takes (a tactical graphic) */
  least?: number;
  /* the most places it takes, where it takes a fixed number: it is drawn once it has them */
  most?: number;
  /* what the places drawn so far and the pointer's are drawn as, at a zoom of the map: a tactical graphic as it will be,
     so that it is seen taking shape while it is drawn */
  preview?: (places: readonly Position[], zoom: number) => Promise<readonly FigurePart[]>;
  /* what the places of what is drawn are, in the order they are clicked, said over the map while it is drawn */
  guide?: string;
  can: (layer: string) => boolean;
  draw: (geometry: Geometry) => void;
  reshape: (element: string, geometry: Geometry) => void;
  erase: (element: string) => void;
}

/* What a map that is shared with others (spec 102) draws of them and tells them: what they do, which it draws as
   their pointers, the frames of what they selected and the row of who takes part, what this page does, with a place as
   its longitude (x) and latitude (y), and whom it follows. */
export interface MapTogether {
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/** A point of the page on a map: the place there, and how many degrees of longitude a pixel of the map is there. */
export interface MapPoint {
  readonly place: Position;
  readonly perPixel: number;
}

/* the maps on the page, each with how it finds the place at a point of the page */
export const maps = new Map<HTMLElement, (x: number, y: number) => MapPoint | undefined>();

/** The map at a point of the page (clientX, clientY), as where something was dropped from the Toolbox: the place under
    it and the size of a pixel there; none where no map is. */
export function mapUnder(x: number, y: number): MapPoint | undefined {
  for (const [element, at] of maps) {
    const box = element.getBoundingClientRect();
    if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
      return at(x, y);
    }
  }
  return undefined;
}

/** The middle of the first map on the page that shows, as where what is added without a place goes; none where no map
    shows. */
export function mapShown(): MapPoint | undefined {
  for (const [element, at] of maps) {
    const box = element.getBoundingClientRect();
    if (box.width && box.height) {
      return at(box.left + box.width / 2, box.top + box.height / 2);
    }
  }
  return undefined;
}

/* how high the line is that says whose the tiles are */
export const CREDIT = 20;

/* the most an id of what is selected may be, as the protocol carries it */
export const MOST_ID = 64;

/* how near, in pixels, a click is to a place of a drawing to be that place again */
export const NEAR = 8;

/* the click that follows letting go is not one on what is under the pointer */
/* where a point's name stands in its button: centred under what it is drawn as (label.ts) */
export const nameStyle = (mark: GeoFeature['mark']): string => {
  const { x, y } = namePlace(mark);
  return `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`;
};

export const swallowClick = (): void => {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
};

/* what MapPlane is drawn with (useMapPlane) */
export interface DrawnMapPlane {
  move: (where: MapAt | null) => void;
  pick: (element: string) => void;
  edit: MapEdit | undefined;
  base: BaseLayer;
  chooseBase: ((x: number, y: number) => void) | undefined;
  together: MapTogether | undefined;
  menu: ((x: number, y: number, element: string) => void) | undefined;
  children: ComponentChildren;
  most: number;
  room: RefObject<HTMLDivElement | null>;
  wheeled: RefObject<number>;
  came: RefObject<Set<string>>;
  sketch: Position[];
  pointer: Position | null;
  hover: Dispatch<StateUpdater<Position | null>>;
  live: { element: string; geometry: Geometry; of: Feature } | null;
  way: string;
  size: { width: number; height: number } | null;
  shown: MapAt | null;
  drawnTiles: Tile[];
  come: (key: string, image: HTMLImageElement | null) => void;
  level: number;
  middle: { x: number; y: number };
  point: (place: Readonly<Position>) => { x: number; y: number };
  path: (places: ReadonlyArray<Readonly<Position>>) => string;
  zoom: (by: number, x?: number, y?: number) => void;
  within: (event: MouseEvent) => [number, number];
  placeOf: (event: MouseEvent) => Position;
  stay: () => void;
  drawing: boolean;
  previewed: readonly FigurePart[];
  finish: (places?: readonly Position[]) => void;
  drawAt: (event: MouseEvent) => void;
  dragging: (
    event: PointerEvent,
    element: string,
    of: Feature,
    to: (dx: number, dy: number, at: Position) => Geometry | null,
  ) => void;
  mark: (
    layer: DrawnLayer,
    feature: Feature,
  ) => {
    state: string;
    is: {
      'data-el': string;
      'data-item'?: string;
      onClick: (event: MouseEvent) => void;
      onPointerDown?: (event: PointerEvent) => void;
    };
  };
  ids: string[];
  isLive: (element: string, feature: Feature) => boolean;
  drawnFeature: (layer: DrawnLayer, feature: Feature) => Feature;
  shaped: { element: string; feature: Feature } | null;
  shared: Presence | null;
  boxOfElement: (element: string) => { x: number; y: number; width: number; height: number } | null;
  drawn: DrawnLayer[];
}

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
  base = BASES[0],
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
  edit?: MapEdit;
  several?: boolean;
  base?: BaseLayer;
  chooseBase?: (x: number, y: number) => void;
  together?: MapTogether;
  menu?: (x: number, y: number, element: string) => void;
  /* told the zoom the map shows, whenever it changes: what is drawn as large as the map's scale says (a tactical
     graphic) is drawn anew for it */
  zoomed?: (zoom: number) => void;
  children?: ComponentChildren;
}): DrawnMapPlane {
  /* the closest a map comes: as close as its base layer has tiles */
  const most = Math.min(ZOOM.most, base.most);
  const room = useRef<HTMLDivElement>(null);
  const wheeled = useRef(0);
  /* Which of the tiles on the map have come, as Leaflet keeps them: a tile of the level the map shows that has not
     come yet is stood in for by one of another level that is still on the map and has (standInsFor), so that a zoom
     never shows an empty map, and a tile shows only once it has come, fading in over what stands in for it. Every
     tile is drawn in one layer, keyed by itself, so that a tile stays the same image while it goes from being the
     level the map shows to standing in for it: an image that is made anew is empty until it is decoded again, which
     was the flicker. Only the tiles on the map are remembered. */
  const came = useRef(new Set<string>());
  const faded = useRef(new Set<string>());
  const pending = useRef(0);
  const standing = useRef({ any: false, live: true });
  const [, settled] = useState(0);
  useLayoutEffect(
    () => () => {
      standing.current.live = false;
      cancelAnimationFrame(pending.current);
    },
    [],
  );
  /* the places of a line or an area that is being drawn, and where the pointer is meanwhile */
  const [sketch, sketched] = useState<Position[]>([]);
  const [pointer, hover] = useState<Position | null>(null);
  /* a feature as it is dragged, by what it is called as an element, drawn in the place of what it is */
  const [live, show] = useState<{ element: string; geometry: Geometry; of: Feature } | null>(null);
  const way = edit?.way ?? SELECT;
  /* another way stops what was being drawn */
  useLayoutEffect(() => {
    sketched([]);
    hover(null);
  }, [way]);
  const [size, measure] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) {
      return;
    }
    const read = (): void => {
      measure(was =>
        was && was.width === element.clientWidth && was.height === element.clientHeight
          ? was
          : { width: element.clientWidth, height: element.clientHeight },
      );
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(element);
    return () => {
      watch.disconnect();
    };
  }, []);
  /* where the map shows everything it has, beside what lies over its right side where there is room for both */
  const everything = (): MapAt => {
    const box = boxOf(layers.flatMap(layer => layer.features));
    if (!box || !size) {
      return EARTH;
    }
    const beside = size.width > 3 * clear ? clear : 0;
    const fitted = fit(box, size.width - beside, size.height);
    const middle = toPlane(fitted.at, fitted.zoom);
    return { at: toPlace(middle.x + beside / 2, middle.y, fitted.zoom), zoom: fitted.zoom };
  };
  const asked = size && size.width > 0 && size.height > 0 ? (where ?? everything()) : null;
  const shown = asked && asked.zoom > most ? { at: asked.at, zoom: most } : asked;
  const tiles: Tile[] = shown && size && base.tile ? tilesFor(shown.at, shown.zoom, size.width, size.height) : [];
  const standIns =
    shown && size
      ? standInsFor(
          tiles,
          key => faded.current.has(key),
          key => came.current.has(key),
          shown.at,
          shown.zoom,
          size.width,
          size.height,
        )
      : [];
  const drawnTiles = [...standIns, ...tiles];
  standing.current.any = standIns.length > 0;
  const onMap = new Set(drawnTiles.map(tile => tile.key));
  for (const known of [came.current, faded.current]) {
    for (const key of known) {
      if (!onMap.has(key)) {
        known.delete(key);
      }
    }
  }
  /* A tile has come, or failed to: it fades in, and once it has, what stood in for it goes. A tile that fails is not
     waited for, as Leaflet does not, so that what stands in for it does not stay for ever. */
  const come = (key: string, image: HTMLImageElement | null): void => {
    if (image) {
      image.classList.add('loaded');
      came.current.add(key);
    }
    setTimeout(
      () => {
        faded.current.add(key);
        if (!standing.current.any || !standing.current.live || pending.current) {
          return;
        }
        pending.current = requestAnimationFrame(() => {
          pending.current = 0;
          settled(count => count + 1);
        });
      },
      image ? FADE : 0,
    );
  };
  /* the nearest level is drawn over the further ones, and the level the map shows over all of them */
  const level = tiles[0]?.level ?? 0;
  const middle = shown ? toPlane(shown.at, shown.zoom) : { x: 0, y: 0 };
  const left = middle.x - (size?.width ?? 0) / 2;
  const top = middle.y - (size?.height ?? 0) / 2;
  /* what is dropped on the map from the Toolbox finds its place by the point of the page it was let go at (mapUnder) */
  const under = useRef<(x: number, y: number) => MapPoint | undefined>(() => undefined);
  under.current = (x, y) => {
    const box = room.current?.getBoundingClientRect();
    if (!box || !shown) {
      return undefined;
    }
    return {
      place: rounded(toPlace(left + x - box.left, top + y - box.top, shown.zoom)),
      perPixel: 360 / (256 * 2 ** shown.zoom),
    };
  };
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) {
      return;
    }
    const at = (x: number, y: number): MapPoint | undefined => under.current(x, y);
    maps.set(element, at);
    return () => void maps.delete(element);
  }, []);
  /* where a place is in the room of the map */
  const point = (place: Readonly<Position>): { x: number; y: number } => {
    const on = toPlane(place, shown?.zoom ?? 0);
    return { x: on.x - left, y: on.y - top };
  };
  const path = (places: ReadonlyArray<Readonly<Position>>): string =>
    places
      .map(point)
      .map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
      .join('');
  /* zooms in or out by a step, keeping the place at a point of the room where it is; the middle without one */
  const zoom = (by: number, x = (size?.width ?? 0) / 2, y = (size?.height ?? 0) / 2): void => {
    if (!shown || !size) {
      return;
    }
    const to = Math.max(ZOOM.least, Math.min(most, shown.zoom + by));
    if (to === shown.zoom) {
      return;
    }
    const under = toPlane(toPlace(left + x, top + y, shown.zoom), to);
    move({ at: toPlace(under.x - x + size.width / 2, under.y - y + size.height / 2, to), zoom: to });
  };
  const within = (event: MouseEvent): [x: number, y: number] => {
    const box = room.current?.getBoundingClientRect();
    return [event.clientX - (box?.left ?? 0), event.clientY - (box?.top ?? 0)];
  };
  /* the place under the pointer */
  const placeOf = (event: MouseEvent): Position => {
    const [x, y] = within(event);
    return rounded(toPlace(left + x, top + y, shown?.zoom ?? 0));
  };
  /* where the map is stays where it is while its features change, rather than fitting them again */
  const stay = (): void => {
    if (!where && shown) {
      move(shown);
    }
  };
  /* drawing: a click puts a point, or a place of a line or an area, which is finished on its last place, an area also
     on its first */
  const drawing = isDrawing(way) && !!edit;
  const least = Math.max(edit?.least ?? 0, way === LINE || way === AREA ? LEAST[way] : 1);
  /* what is being drawn as it will be, the pointer's place its next: none until it has two places */
  const [previewed, preview] = useState<readonly FigurePart[]>([]);
  const ahead = pointer ? [...sketch, pointer] : sketch;
  const previewKey = drawing && edit?.preview && ahead.length > 1 ? `${shown?.zoom}|${JSON.stringify(ahead)}` : '';
  useEffect(() => {
    if (!previewKey || !edit?.preview || !shown) {
      return void preview([]);
    }
    let current = true;
    void edit.preview(ahead, shown.zoom).then(parts => current && preview(parts));
    return () => void (current = false);
  }, [previewKey]);
  const finish = (places: readonly Position[] = sketch): void => {
    if (!edit || (way !== LINE && way !== AREA)) {
      return;
    }
    const geometry = places.length >= least ? drawnOf(way, places) : null;
    sketched([]);
    hover(null);
    if (!geometry) {
      return;
    }
    stay();
    edit.draw(geometry);
  };
  const near = (a: Readonly<Position>, b: Readonly<Position>): boolean => {
    const [p, q] = [point(a), point(b)];
    return Math.hypot(p.x - q.x, p.y - q.y) <= NEAR;
  };
  const drawAt = (event: MouseEvent): void => {
    if (!edit || !shown) {
      return;
    }
    const place = placeOf(event);
    if (way === POINT) {
      stay();
      edit.draw({ type: 'Point', coordinates: place });
      return;
    }
    if (way !== LINE && way !== AREA) {
      return;
    }
    if (way === AREA && sketch.length >= least && near(place, sketch[0])) {
      finish();
      return;
    }
    if (sketch.length >= least && near(place, sketch[sketch.length - 1])) {
      finish();
      return;
    }
    const next = [...sketch, place];
    if (edit.most && next.length >= edit.most) {
      finish(next);
      return;
    }
    sketched(next);
  };
  /* the keys while a line or an area is being drawn: Enter finishes it, Backspace takes its last place back and Escape
     stops it */
  useLayoutEffect(() => {
    if (!sketch.length) {
      return;
    }
    const key = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) {
        return;
      }
      if (event.key === 'Enter') {
        finish();
      } else if (event.key === 'Escape') {
        sketched([]);
        hover(null);
      } else if (event.key === 'Backspace') {
        sketched(sketch.slice(0, -1));
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
    };
  });
  /* Dragging a feature that can be changed, or a corner of it: the feature is drawn where the pointer has it, and what
     it is once let go is what it becomes. A press that does not move is a click. */
  const dragging = (
    event: PointerEvent,
    element: string,
    of: Feature,
    to: (dx: number, dy: number, at: Position) => Geometry | null,
  ): void => {
    if (event.button || !edit) {
      return;
    }
    event.stopPropagation();
    let made: Geometry | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, at) => {
        if (!made && still(dx, dy)) {
          return;
        }
        made = to(dx, dy, placeOf(at));
        if (made) {
          show({ element, geometry: made, of });
        }
      },
      up: () => {
        const geometry = made;
        if (!geometry) {
          return;
        }
        swallowClick();
        stay();
        /* the feature is drawn as it was dragged until the document has it anew */
        edit.reshape(element, geometry);
      },
      cancel: () => {
        show(null);
      },
    });
  };
  /* how a feature is told apart: what it is called as an element, whether it is marked or not what is looked for,
     and what a click on it asks for */
  const mark = (
    layer: DrawnLayer,
    feature: Feature,
  ): {
    state: string;
    is: {
      'data-el': string;
      'data-item'?: string;
      onClick: (event: MouseEvent) => void;
      onPointerDown?: (event: PointerEvent) => void;
    };
  } => {
    const element = `${layer.key}.${feature.id}`;
    const changes = !!edit && edit.can(layer.key);
    return {
      state: (ids.includes(element) ? ' on' : '') + (layer.faded?.has(feature.id) ? ' faded' : ''),
      is: {
        'data-el': element,
        'data-item': layer.item?.(feature),
        onClick: event => {
          if (way === ERASE && changes) {
            edit.erase(element);
          } else if (several && addsToSelection(event)) {
            pick(pickedOf(toggled(ids, element)));
          } else {
            pick(element);
          }
        },
        ...(changes && way === SELECT
          ? {
              onPointerDown: (event: PointerEvent) => {
                dragging(event, element, feature, (dx, dy) =>
                  moved(feature.geometry as Geometry, dx, dy, shown?.zoom ?? 0),
                );
              },
            }
          : {}),
      },
    };
  };
  /* what is selected, and a feature as it is drawn: where it is dragged, there */
  const ids = idsOf(picked);
  const isLive = (element: string, feature: Feature): boolean => live?.element === element && live.of === feature;
  const drawnFeature = (layer: DrawnLayer, feature: Feature): Feature =>
    live && isLive(`${layer.key}.${feature.id}`, feature)
      ? { ...feature, geometry: live.geometry as Feature['geometry'] }
      : feature;
  /* the one feature that is selected, where it can be reshaped: a line or an area of a layer that can be changed */
  const shaped = (() => {
    if (!edit || way !== SELECT || ids.length !== 1) {
      return null;
    }
    for (const layer of layers) {
      if (!ids[0].startsWith(`${layer.key}.`) || !edit.can(layer.key)) {
        continue;
      }
      const feature = layer.features.find(one => `${layer.key}.${one.id}` === ids[0]);
      if (feature && feature.geometry.type !== 'Point') {
        return { element: ids[0], feature };
      }
    }
    return null;
  })();
  /* While it is shared: where this page looks and what it selected are told the others, and a page that follows another
     goes where that one looks. */
  const [, again] = useState(0);
  const watched = !!together;
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [watched],
  );
  const shared = together?.presence() ?? null;
  const looks = shown ? `${shown.at[0]},${shown.at[1]},${shown.zoom}` : '';
  useEffect(() => {
    if (shared && shown) {
      together?.report({ view: { x: shown.at[0], y: shown.at[1], zoom: shown.zoom } });
    }
  }, [looks, !!shared]);
  const zoomShown = shown?.zoom;
  useEffect(() => {
    if (zoomShown !== undefined) {
      zoomed?.(zoomShown);
    }
  }, [zoomShown]);
  const selected = ids.filter(id => id.length <= MOST_ID).join('\n');
  useEffect(() => {
    if (shared) {
      together?.report({ selection: selected ? selected.split('\n') : [] });
    }
  }, [selected, !!shared]);
  const followed = shared?.following?.view;
  useEffect(() => {
    if (followed) {
      move({ at: [followed.x, followed.y], zoom: followed.zoom });
    }
  }, [followed?.x, followed?.y, followed?.zoom]);
  /* the box, in the room of the map, of what another selected */
  const boxOfElement = (element: string): { x: number; y: number; width: number; height: number } | null => {
    for (const layer of layers) {
      for (const feature of layer.features) {
        if (`${layer.key}.${feature.id}` !== element) {
          continue;
        }
        const { geometry } = feature;
        const places =
          geometry.type === 'Point'
            ? [geometry.coordinates]
            : geometry.type === 'LineString'
              ? geometry.coordinates
              : geometry.coordinates.flat();
        const points = places.map(point);
        if (!points.length) {
          return null;
        }
        const xs = points.map(one => one.x);
        const ys = points.map(one => one.y);
        const [x, y] = [Math.min(...xs), Math.min(...ys)];
        return { x: x - 4, y: y - 4, width: Math.max(...xs) - x + 8, height: Math.max(...ys) - y + 8 };
      }
    }
    return null;
  };
  /* a feature that is to be brought into view (REVEAL, as Link opens the map for one): the map is moved so that it is in
     the middle, where it is not in the middle half of the map already */
  const panBy = useRef<(dx: number, dy: number) => void>(() => undefined);
  panBy.current = (dx, dy) => {
    if (shown) {
      move({ at: toPlace(middle.x - dx, middle.y - dy, shown.zoom), zoom: shown.zoom });
    }
  };
  useEffect(() => {
    const at = room.current;
    if (!at) {
      return;
    }
    const reveal = (event: Event): void => {
      event.preventDefault();
      const box = at.getBoundingClientRect();
      const on = (event.target as Element).getBoundingClientRect();
      const inMiddle =
        on.left >= box.left + box.width / 4 &&
        on.right <= box.right - box.width / 4 &&
        on.top >= box.top + box.height / 4 &&
        on.bottom <= box.bottom - box.height / 4;
      if (!inMiddle) {
        panBy.current(
          box.left + box.width / 2 - (on.left + on.width / 2),
          box.top + box.height / 2 - (on.top + on.height / 2),
        );
      }
    };
    at.addEventListener(REVEAL, reveal);
    return () => {
      at.removeEventListener(REVEAL, reveal);
    };
  }, []);
  /* the first layer is drawn last, over the others */
  const drawn = [...layers].reverse();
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
