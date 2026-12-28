/* How a map is looked at: its tiles, its zoom, and the shape that is drawn on it. */
import { type Tile, ZOOM, boxOf, fit, standInsFor, tilesFor, toPlace, toPlane } from '../../geo';
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { FigurePart, Geometry, Position } from '../../geojson';
import {
  type DrawnLayer,
  EARTH,
  FADE,
  type Feature,
  type MapAt,
  type MapEdit,
  type MapPoint,
  NEAR,
  mapIsAt,
  mapIsGone,
} from '../map';
import { SELECT } from '../../../../../../core/client/portal/tool/kit';
import { AREA, LEAST, LINE, POINT, drawn as drawnOf, isDrawing, rounded } from '../../draw';
import { nth } from '../../../../../../core/platform/present';
import type { BaseLayer } from '../../bases';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface PlaneView {
  readonly sketch: Position[];
  readonly finish: (places?: readonly Position[]) => void;
  readonly sketched: Dispatch<StateUpdater<Position[]>>;
  readonly hover: Dispatch<StateUpdater<Position | null>>;
  readonly placeOf: (event: MouseEvent) => Position;
  readonly show: Dispatch<StateUpdater<{ element: string; geometry: Geometry; of: Feature } | null>>;
  readonly stay: () => void;
  readonly way: string;
  readonly shown: MapAt | null;
  readonly live: { element: string; geometry: Geometry; of: Feature } | null;
  readonly point: (place: Readonly<Position>) => { x: number; y: number };
  readonly middle: { x: number; y: number };
  readonly room: RefObject<HTMLDivElement | null>;
  readonly most: number;
  readonly wheeled: RefObject<number>;
  readonly came: RefObject<Set<string>>;
  readonly pointer: Position | null;
  readonly size: { width: number; height: number } | null;
  readonly drawnTiles: Tile[];
  readonly come: (key: string, image: HTMLImageElement | null) => void;
  readonly level: number;
  readonly path: (places: ReadonlyArray<Readonly<Position>>) => string;
  readonly zoom: (by: number, x?: number, y?: number) => void;
  readonly within: (event: MouseEvent) => [x: number, y: number];
  readonly drawing: boolean;
  readonly previewed: readonly FigurePart[];
  readonly drawAt: (event: MouseEvent) => void;
}

/* what it is handed */
interface PlaneViewGiven {
  readonly base: BaseLayer;
  readonly edit: MapEdit | undefined;
  readonly layers: readonly DrawnLayer[];
  readonly clear: number;
  readonly where: MapAt | null;
  readonly move: (where: MapAt | null) => void;
}

/** How a map is looked at: its tiles, its zoom, and the shape that is drawn on it. */
export function usePlaneView({ base, edit, layers, clear, where, move }: PlaneViewGiven): PlaneView {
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
    mapIsAt(element, at);
    return () => void mapIsGone(element);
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
  const previewKey = drawing && edit.preview && ahead.length > 1 ? `${shown?.zoom}|${JSON.stringify(ahead)}` : '';
  useEffect(() => {
    if (!previewKey || !edit?.preview || !shown) {
      preview([]);
      return;
    }
    let current = true;
    void edit.preview(ahead, shown.zoom).then(parts => {
      if (current) {
        preview(parts);
      }
    });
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
    if (way === AREA && sketch.length >= least && near(place, nth(sketch, 0))) {
      finish();
      return;
    }
    if (sketch.length >= least && near(place, nth(sketch, sketch.length - 1))) {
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
  return {
    sketch,
    finish,
    sketched,
    hover,
    placeOf,
    show,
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
  };
}
