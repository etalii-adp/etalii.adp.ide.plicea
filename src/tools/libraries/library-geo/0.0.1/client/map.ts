/* What the template map.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { DeepReadonly, Doing, Presence } from '../../../../../core/client/portal/tool/kit';
import type { FigurePart, GeoFeature, Geometry, Position } from '../geojson';
import { type Tile, ZOOM } from '../geo';
import { namePlace } from './label';
import type { BaseLayer } from '../bases';
import type { ComponentChildren, RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';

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

/* A layer as a map draws it: what its features are called as elements (key, before the id of a feature), its color,
   whether the features show their names, the features, and which of them are not what is looked for, by their ids. */
export interface DrawnLayer {
  key: string;
  colour: string;
  labels: boolean;
  /* whether its areas are filled strongly and without an outline, as those of a heat map are */
  filled?: boolean | undefined;
  features: readonly Feature[];
  faded?: ReadonlySet<string> | undefined;
  /* the id another document names a feature by, as a linked item (data-item), where it has one */
  item?: ((feature: Feature) => string | undefined) | undefined;
}

/* What a map that changes its features is told: the way of the Toolbox that is chosen, whether the features of a layer
   can be changed (by its key), and what is done with a drawing that is finished, with a feature that was moved or
   reshaped (by what it is called as an element) and with one that is clicked to be taken away. */
export interface MapEdit {
  way: string;
  /* the fewest places what is drawn takes, where it is more than a line or an area takes (a tactical graphic) */
  least?: number | undefined;
  /* the most places it takes, where it takes a fixed number: it is drawn once it has them */
  most?: number | undefined;
  /* what the places drawn so far and the pointer's are drawn as, at a zoom of the map: a tactical graphic as it will be,
     so that it is seen taking shape while it is drawn */
  preview?: ((places: readonly Position[], zoom: number) => Promise<readonly FigurePart[]>) | undefined;
  /* what the places of what is drawn are, in the order they are clicked, said over the map while it is drawn */
  guide?: string | undefined;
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
const maps = new Map<HTMLElement, (x: number, y: number) => MapPoint | undefined>();
/* says which point of the map is at a place of an element */
export const mapIsAt = (element: HTMLElement, value: (x: number, y: number) => MapPoint | undefined): void =>
  void maps.set(element, value);
/* an element shows no map any more */
export const mapIsGone = (element: HTMLElement): boolean => maps.delete(element);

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
/* where a point's name stands in its button: centered under what it is drawn as (label.ts) */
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
      'data-item'?: string | undefined;
      onClick: (event: MouseEvent) => void;
      onPointerDown?: ((event: PointerEvent) => void) | undefined;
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
