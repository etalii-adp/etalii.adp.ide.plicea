/* What a map looks like: the tiles of OpenStreetMap, in the colours of the application, and over them the features of
   its layers, an area as its outline, a line as a line and a point as a dot, each in the colour of its layer. The map
   is dragged to another place and zoomed with the wheel around the pointer, by a double click and with its buttons.
   The map view draws its layers with it, and GeoJSON data its features. */
import type { ComponentChildren, VNode } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GeoFeature, Position } from '../tools-document';
import { boxOf, fit, namedAt, nameOf, standInsFor, tilesFor, toPlace, toPlane, ZOOM, type Tile } from './tools-geo';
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

/* The tiles in an order that does not change while they stay on the map, so that none is moved in the page, which
   would draw it anew; which is over which is said by its z-index. */
/* how long a tile takes to fade in, as tools-view.css has it, and a little more */
const FADE = 250;
const byKey = (a: Tile, b: Tile): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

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
  for (const known of [came.current, faded.current]) for (const key of known) if (!onMap.has(key)) known.delete(key);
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
        if (!standing.current.any || !standing.current.live || pending.current) return;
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
  const image = (tile: Tile): VNode => (
    <img
      key={tile.key}
      class={came.current.has(tile.key) ? 'loaded' : undefined}
      src={`${TILES}/${tile.level}/${tile.x}/${tile.y}.png`}
      referrerpolicy={REFERRER}
      style={`left:${tile.left}px;top:${tile.top}px;width:${tile.size}px;height:${tile.size}px;z-index:${ZOOM.tiles - Math.abs(tile.level - level)}`}
      alt=""
      draggable={false}
      onLoad={event => come(tile.key, event.currentTarget)}
      onError={() => come(tile.key, null)}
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
          <div class="gm-tiles">{drawnTiles.sort(byKey).map(image)}</div>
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
