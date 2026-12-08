/* What a map looks like: the tiles of OpenStreetMap, in the colours of the application, and over them the features of
   its layers, an area as its outline, a line as a line and a point as a dot, each in the colour of its layer. The map
   is dragged to another place and zoomed with the wheel around the pointer, by a double click and with its buttons.
   The map view draws its layers with it, and GeoJSON data its features. */
import type { ComponentChildren, VNode } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GeoFeature, Position } from '../tools-document';
import { boxOf, fit, levelOf, namedAt, nameOf, tilesFor, toPlace, toPlane, ZOOM, type Tile } from './tools-geo';
import { drag, ZoomBar, type DeepReadonly } from '../../../../client/common/tool/kit';

type Feature = DeepReadonly<GeoFeature>;

/* Where the tiles come from, and whose they are. They are asked for as the tile usage policy of OpenStreetMap asks
   (https://operations.osmfoundation.org/policies/tiles/): only the tiles a map shows and the ones right beside
   them, at the address of the tile itself so that the browser keeps each for as long as its answer says, with whose
   they are named on the map, and with the site that asks for them (REFERRER). */
const TILES = 'https://tile.openstreetmap.org';
/* A tile says which site asks for it, and no more than the site: the policy refuses a tile to a page that does not.
   It is said on the tile itself, since a page may tell other sites nothing, as the pages of the local program do. */
const REFERRER = 'strict-origin-when-cross-origin';
const CREDIT = 'https://www.openstreetmap.org/copyright';
/* a map with nothing on it shows most of the earth */
const EARTH: MapAt = { at: [0, 25], zoom: ZOOM.least };
/* the wheel zooms by so much, once at most in so many milliseconds */
const WHEEL_STEP = 0.5;
const WHEEL_PACE = 120;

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
}

/* The map. layers are drawn the first over the others. where is where the map is, null for a map that shows
   everything it has; move is told where a person took it, and null when it should show everything again. picked is
   the feature that is marked, as its layer's key and its id, and pick is told the one that is clicked. What is handed
   in as children is drawn over the map, as the box of the layers is; clear is how wide that is at the right of the
   map, which a map that shows everything keeps free. */
export const MapPlane = ({
  layers,
  where,
  move,
  picked,
  pick,
  clear = 0,
  children,
}: {
  layers: readonly DrawnLayer[];
  where: MapAt | null;
  move: (where: MapAt | null) => void;
  picked: string;
  pick: (element: string) => void;
  clear?: number;
  children?: ComponentChildren;
}): VNode => {
  const room = useRef<HTMLDivElement>(null);
  const wheeled = useRef(0);
  /* The tiles that were there before a zoom to another level of tiles stay under the new ones until every one of
     those has come: without them the map was empty for a moment at each such zoom, and flickered. Only a tile that
     has come is drawn under, so that nothing more is asked for than the map shows. */
  const came = useRef(new Set<string>());
  const levels = useRef<{ now: number | null; under: number | null }>({ now: null, under: null });
  const [, settled] = useState(0);
  const [size, measure] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) return;
    const read = (): void =>
      measure(was =>
        was && was.width === element.clientWidth && was.height === element.clientHeight
          ? was
          : { width: element.clientWidth, height: element.clientHeight },
      );
    read();
    const watch = new ResizeObserver(read);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  /* where the map shows everything it has, beside what lies over its right side where there is room for both */
  const everything = (): MapAt => {
    const box = boxOf(layers.flatMap(layer => layer.features));
    if (!box || !size) return EARTH;
    const beside = size.width > 3 * clear ? clear : 0;
    const fitted = fit(box, size.width - beside, size.height);
    const middle = toPlane(fitted.at, fitted.zoom);
    return { at: toPlace(middle.x + beside / 2, middle.y, fitted.zoom), zoom: fitted.zoom };
  };
  const shown = size && size.width > 0 && size.height > 0 ? (where ?? everything()) : null;
  const tiles: Tile[] = shown && size ? tilesFor(shown.at, shown.zoom, size.width, size.height) : [];
  if (shown) {
    const level = levelOf(shown.zoom);
    const was = levels.current;
    if (was.now !== null && was.now !== level) was.under = was.now;
    was.now = level;
    if (tiles.every(tile => came.current.has(tile.key))) was.under = null;
  }
  const under =
    shown && size && levels.current.under !== null
      ? tilesFor(shown.at, shown.zoom, size.width, size.height, undefined, levels.current.under).filter(tile =>
          came.current.has(tile.key),
        )
      : [];
  /* a tile has come: once all of them have, what was under them goes */
  const come = (key: string): void => {
    came.current.add(key);
    if (levels.current.under !== null && tiles.every(tile => came.current.has(tile.key))) {
      levels.current.under = null;
      settled(count => count + 1);
    }
  };
  const image = (tile: Tile, own: boolean): VNode => (
    <img
      key={tile.key}
      src={`${TILES}/${tile.level}/${tile.x}/${tile.y}.png`}
      referrerpolicy={REFERRER}
      style={`left:${tile.left}px;top:${tile.top}px;width:${tile.size}px;height:${tile.size}px`}
      alt=""
      draggable={false}
      onLoad={own ? () => come(tile.key) : undefined}
    />
  );
  const middle = shown ? toPlane(shown.at, shown.zoom) : { x: 0, y: 0 };
  const left = middle.x - (size?.width ?? 0) / 2;
  const top = middle.y - (size?.height ?? 0) / 2;
  /* where a place is in the room of the map */
  const point = (place: Readonly<Position>): { x: number; y: number } => {
    const on = toPlane(place, shown?.zoom ?? 0);
    return { x: on.x - left, y: on.y - top };
  };
  const path = (places: readonly Readonly<Position>[]): string =>
    places
      .map(point)
      .map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
      .join('');
  /* zooms in or out by a step, keeping the place at a point of the room where it is; the middle without one */
  const zoom = (by: number, x = (size?.width ?? 0) / 2, y = (size?.height ?? 0) / 2): void => {
    if (!shown || !size) return;
    const to = Math.max(ZOOM.least, Math.min(ZOOM.most, shown.zoom + by));
    if (to === shown.zoom) return;
    const under = toPlane(toPlace(left + x, top + y, shown.zoom), to);
    move({ at: toPlace(under.x - x + size.width / 2, under.y - y + size.height / 2, to), zoom: to });
  };
  const within = (event: MouseEvent): [x: number, y: number] => {
    const box = room.current?.getBoundingClientRect();
    return [event.clientX - (box?.left ?? 0), event.clientY - (box?.top ?? 0)];
  };
  /* how a feature is told apart: what it is called as an element, whether it is marked or not what is looked for,
     and what a click on it asks for */
  const mark = (
    layer: DrawnLayer,
    feature: Feature,
  ): { state: string; is: { 'data-el': string; onClick: () => void } } => {
    const element = `${layer.key}.${feature.id}`;
    return {
      state: (picked === element ? ' on' : '') + (layer.faded?.has(feature.id) ? ' faded' : ''),
      is: { 'data-el': element, onClick: () => pick(element) },
    };
  };
  /* the first layer is drawn last, over the others */
  const drawn = [...layers].reverse();
  return (
    <div
      class="gm-map"
      ref={room}
      onWheel={event => {
        event.preventDefault();
        if (event.timeStamp - wheeled.current < WHEEL_PACE || !event.deltaY) return;
        wheeled.current = event.timeStamp;
        zoom(event.deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP, ...within(event));
      }}
      onDblClick={event => {
        if (!(event.target as Element).closest('.gm-over')) zoom(1, ...within(event));
      }}
    >
      {shown && size ? (
        <div
          class="gm-move"
          onPointerDown={event =>
            drag(event, (dx, dy) => move({ at: toPlace(middle.x - dx, middle.y - dy, shown.zoom), zoom: shown.zoom }))
          }
        >
          {under.length ? <div class="gm-tiles">{under.map(tile => image(tile, false))}</div> : ''}
          <div class="gm-tiles">{tiles.map(tile => image(tile, true))}</div>
          <svg class="gm-shapes" width={size.width} height={size.height}>
            {drawn.flatMap(layer =>
              layer.features.map(feature => {
                const { geometry } = feature;
                if (geometry.type === 'Point') return '';
                const { state, is } = mark(layer, feature);
                const d =
                  geometry.type === 'Polygon'
                    ? geometry.coordinates.map(ring => path(ring) + 'Z').join('')
                    : path(geometry.coordinates);
                return (
                  <g
                    key={is['data-el']}
                    class={`${geometry.type === 'Polygon' ? 'gm-area' : 'gm-line'} c-${layer.colour}${state}`}
                  >
                    <path d={d} />
                    <path class="gm-hit" d={d} {...is} />
                  </g>
                );
              }),
            )}
          </svg>
          {drawn.flatMap(layer =>
            layer.features.map(feature => {
              const { geometry } = feature;
              const { state, is } = mark(layer, feature);
              const named = layer.labels || picked === is['data-el'];
              if (geometry.type !== 'Point') {
                const at = point(namedAt(feature));
                return named ? (
                  <span
                    key={is['data-el']}
                    class={`gm-label ${geometry.type === 'Polygon' ? `gm-of-area c-${layer.colour}` : 'gm-of-line'}${state}`}
                    style={`left:${at.x.toFixed(1)}px;top:${at.y.toFixed(1)}px`}
                  >
                    {nameOf(feature)}
                  </span>
                ) : (
                  ''
                );
              }
              const at = point(geometry.coordinates);
              return (
                <button
                  key={is['data-el']}
                  class={`gm-point c-${layer.colour}${state}`}
                  style={`left:${at.x.toFixed(1)}px;top:${at.y.toFixed(1)}px`}
                  title={nameOf(feature)}
                  {...is}
                >
                  <span class="gm-dot"></span>
                  {named ? <span class="gm-name">{nameOf(feature)}</span> : ''}
                </button>
              );
            }),
          )}
        </div>
      ) : (
        ''
      )}
      <div class="gm-over">
        {children}
        <ZoomBar
          id="gm"
          out={shown?.zoom === ZOOM.least ? undefined : () => zoom(-1)}
          into={shown?.zoom === ZOOM.most ? undefined : () => zoom(1)}
          fit={() => move(null)}
          fits="Show everything on the map"
        />
        <a class="gm-credit" href={CREDIT} target="_blank" rel="noreferrer">
          © OpenStreetMap contributors
        </a>
      </div>
    </div>
  );
};
