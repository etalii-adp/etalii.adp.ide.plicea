/* What a map looks like: the tiles of OpenStreetMap, in the colours of the application, and over them the features of
   its layers, an area as its outline, a line as a line and a point as a dot, each in the colour of its layer. The map
   is dragged to another place (with the left button, and with the one that moves every canvas) and zoomed with the
   wheel around the pointer, by a double click and with its buttons, as the Canvas page of the Settings dialog says
   (gestures.ts).
   The map view draws its layers with it, and GeoJSON data its features. Where features can be changed, the ways of the
   Toolbox draw new ones on it, and move and reshape the one that is selected (tools-draw.ts). */
import {
  CREDIT,
  type DrawnLayer,
  type Feature,
  type MapAt,
  type MapEdit,
  type MapTogether,
  REFERRER,
  WHEEL_PACE,
  WHEEL_STEP,
  byKey,
  nameStyle,
} from './map';
import type { BaseLayer } from '../bases';
import type { ComponentChildren, VNode } from 'preact';
import { useMapPlane } from './use-map-plane';
import { type Tile, ZOOM, nameOf, namedAt, toPlace } from '../geo';
import type { Geometry, Position } from '../geojson';
import { AREA, type Corner, ERASE, POINT, betweenOf, ringsOf, withCorner, withNewCorner, withoutCorner } from '../draw';
import {
  PointerMark,
  PresenceRow,
  SURFACE,
  SelectionFrame,
  ZoomBar,
  besideEverything,
  drag,
  wheelTurn,
} from '../../../../../core/client/common/tool/kit';
import { figureOf } from './figure-of.tsx';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { nth } from '../../../../../core/platform/present';

/* The map. layers are drawn the first over the others. where is where the map is, null for a map that shows
   everything it has; move is told where a person took it, and null when it should show everything again. picked is
   the feature that is marked, as its layer's key and its id, and pick is told the one that is clicked. What is handed
   in as children is drawn over the map, as the box of the layers is; clear is how wide that is at the right of the
   map, which a map that shows everything keeps free. edit is what changes the features, where they can be; several
   says that Shift-click selects more than one. base is the base layer it is drawn over, and chooseBase, where another
   can be chosen, shows the choice at a point of the page. together is what the map draws and tells of the others while
   it is shared, and menu opens its context menu at a point of the page, with the element of the feature right-clicked
   ('' where none was). */
export const MapPlane = (props: {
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
}): VNode => {
  const {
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
  } = useMapPlane(props);

  const image = (tile: Tile): VNode => (
    <img
      key={tile.key}
      class={came.current.has(tile.key) ? 'loaded' : undefined}
      src={base.tile?.(tile.level, tile.x, tile.y)}
      referrerpolicy={REFERRER}
      style={`left:${tile.left}px;top:${tile.top}px;width:${tile.size}px;height:${tile.size}px;z-index:${ZOOM.tiles - Math.abs(tile.level - level)}`}
      alt=""
      draggable={false}
      onLoad={event => {
        come(tile.key, event.currentTarget);
      }}
      onError={() => {
        come(tile.key, null);
      }}
    />
  );
  /* The corners of the line or area that is selected, each dragged to put it somewhere else and double-clicked to take
     it away, and between two corners a dot that is dragged to put a corner in there. */
  const handles = (element: string, feature: Feature): VNode => {
    const geometry = feature.geometry as Geometry;
    const shownAs = live && isLive(element, feature) ? live.geometry : geometry;
    const corner = (place: Readonly<Position>, at: Corner): VNode => {
      const { x, y } = point(place);
      return (
        <span
          key={`c${at.ring}.${at.at}`}
          class="gm-handle"
          data-corner={`${at.ring}.${at.at}`}
          title="Drag to move this place; double-click to take it away"
          style={`left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`}
          onPointerDown={event => {
            dragging(event, element, feature, (_dx, _dy, to) => withCorner(geometry, at, to));
          }}
          onDblClick={event => {
            event.stopPropagation();
            const fewer = withoutCorner(geometry, at);
            if (fewer && edit) {
              stay();
              edit.reshape(element, fewer);
            }
          }}
        />
      );
    };
    return (
      <>
        {betweenOf(shownAs).map(({ after, at }) => {
          const { x, y } = point(at);
          return (
            <span
              key={`m${after.ring}.${after.at}`}
              class="gm-handle gm-between"
              data-between={`${after.ring}.${after.at}`}
              title="Drag to add a place here"
              style={`left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`}
              onPointerDown={event => {
                dragging(event, element, feature, (_dx, _dy, to) => withNewCorner(geometry, after, to));
              }}
            />
          );
        })}
        {ringsOf(shownAs).flatMap((ring, index) => ring.map((place, at) => corner(place, { ring: index, at })))}
      </>
    );
  };
  return (
    <div
      class={'gm-map' + (drawing ? ' drawing' : '') + (way === ERASE && edit ? ' erasing' : '')}
      ref={room}
      role={edit ? SURFACE : undefined}
      aria-label={edit ? 'Map' : undefined}
      tabIndex={edit ? 0 : undefined}
      onPointerMove={event => {
        if (sketch.length) {
          hover(placeOf(event));
        }
        if (shared && shown) {
          const [x, y] = placeOf(event);
          together?.report({ pointer: { x, y } });
        }
      }}
      onPointerLeave={() => {
        if (shared) {
          together?.report({ pointer: null });
        }
      }}
      onContextMenu={event => {
        /* a right click ends what is being drawn place by place, rather than opening the menu */
        if (sketch.length) {
          event.preventDefault();
          finish();
          return;
        }
        if (!menu || (event.target as Element).closest('.gm-over')) {
          return;
        }
        event.preventDefault();
        const on = (event.target as Element).closest('[data-el]');
        menu(
          event.clientX,
          event.clientY,
          on && event.currentTarget.contains(on) ? (on.getAttribute('data-el') ?? '') : '',
        );
      }}
      onWheel={event => {
        event.preventDefault();
        /* the map moves with the wheel where the Canvas settings say so, and zooms a step at a time otherwise */
        const turn = wheelTurn(event);
        if (turn.does === 'move') {
          if (shown) {
            move({ at: toPlace(middle.x - turn.dx, middle.y - turn.dy, shown.zoom), zoom: shown.zoom });
          }
          return;
        }
        if (event.timeStamp - wheeled.current < WHEEL_PACE || !event.deltaY) {
          return;
        }
        wheeled.current = event.timeStamp;
        zoom(event.deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP, ...within(event));
      }}
      onDblClick={event => {
        if ((event.target as Element).closest('.gm-over, .gm-handle')) {
          return;
        }
        if (drawing) {
          if (way !== POINT) {
            finish();
          }
          return;
        }
        zoom(1, ...within(event));
      }}
    >
      {shown && size ? (
        <div
          class="gm-move"
          role="presentation"
          onPointerDown={event => {
            /* a page that moves its map itself follows no one */
            if (shared?.following && !event.button) {
              together?.follow(null);
            }
            /* a click beside every feature selects nothing, where it draws nothing (besideEverything) */
            if (!drawing) {
              besideEverything(event, () => {
                if (ids.length) {
                  pick('');
                }
              });
            }
            drag(
              event,
              (dx, dy) => {
                move({ at: toPlace(middle.x - dx, middle.y - dy, shown.zoom), zoom: shown.zoom });
              },
              undefined,
              true,
            );
          }}
          onClick={event => {
            if (drawing) {
              drawAt(event);
            }
          }}
        >
          <div class={'gm-tiles' + (base.tinted ? '' : ' gm-own')} data-base={base.id}>
            {drawnTiles.sort(byKey).map(image)}
          </div>
          <svg class="gm-shapes" width={size.width} height={size.height}>
            {drawn.flatMap(layer =>
              layer.features.map(one => {
                const feature = drawnFeature(layer, one);
                const { geometry } = feature;
                if (geometry.type === 'Point') {
                  return '';
                }
                const { state, is } = mark(layer, feature);
                const d =
                  geometry.type === 'Polygon'
                    ? geometry.coordinates.map(ring => path(ring) + 'Z').join('')
                    : path(geometry.coordinates);
                const figure = feature.figure?.length ? figureOf(feature.figure, point, path) : null;
                return (
                  <g
                    key={is['data-el']}
                    class={`${geometry.type === 'Polygon' ? 'gm-area' : 'gm-line'}${figure ? ' gm-figured' : ''} c-${layer.colour}${state}`}
                  >
                    <path d={d} />
                    {figure}
                    <path class="gm-hit" d={d} {...is} />
                  </g>
                );
              }),
            )}
            {sketch.length ? (
              <g class="gm-sketch">
                {previewed.length ? figureOf(previewed, point, path) : ''}
                <path
                  d={
                    path(pointer ? [...sketch, pointer] : sketch) +
                    (way === AREA && sketch.length > 1
                      ? `L${point(nth(sketch, 0)).x.toFixed(1)} ${point(nth(sketch, 0)).y.toFixed(1)}`
                      : '')
                  }
                />
                {sketch.map((place, at) => {
                  const { x, y } = point(place);
                  return <circle key={at} cx={x.toFixed(1)} cy={y.toFixed(1)} r={at ? 3.5 : 5} />;
                })}
              </g>
            ) : (
              ''
            )}
          </svg>
          {drawn.flatMap(layer =>
            layer.features.map(one => {
              const feature = drawnFeature(layer, one);
              const { geometry } = feature;
              const { state, is } = mark(layer, feature);
              const named = layer.labels || ids.includes(is['data-el']);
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
                  class={`gm-point c-${layer.colour}${state}${feature.mark ? ' gm-marked' : ''}`}
                  style={`left:${at.x.toFixed(1)}px;top:${at.y.toFixed(1)}px`}
                  title={feature.mark?.said ? `${nameOf(feature)}: ${feature.mark.said}` : nameOf(feature)}
                  {...is}
                >
                  {feature.mark ? (
                    <img
                      class="gm-mark"
                      alt=""
                      draggable={false}
                      width={feature.mark.width}
                      height={feature.mark.height}
                      style={`left:${(-feature.mark.anchor.x).toFixed(1)}px;top:${(-feature.mark.anchor.y).toFixed(1)}px`}
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(feature.mark.svg)}`}
                    />
                  ) : (
                    <span class="gm-dot"></span>
                  )}
                  {named ? (
                    <span class="gm-name" style={nameStyle(feature.mark)}>
                      {nameOf(feature)}
                    </span>
                  ) : (
                    ''
                  )}
                </button>
              );
            }),
          )}
          {shaped ? handles(shaped.element, shaped.feature) : ''}
          {shared?.others.length ? (
            <svg class="gm-others" width={size.width} height={size.height}>
              {shared.others.flatMap(who =>
                who.selection.flatMap(element => {
                  const box = boxOfElement(element);
                  return box ? [<SelectionFrame key={`${who.id}:${element}`} who={who} box={box} k={1} />] : [];
                }),
              )}
              {shared.others.map(who =>
                who.pointer ? (
                  <PointerMark key={who.id} who={{ ...who, pointer: point([who.pointer.x, who.pointer.y]) }} k={1} />
                ) : null,
              )}
            </svg>
          ) : (
            ''
          )}
        </div>
      ) : (
        ''
      )}
      <div class="gm-over">
        {drawing && edit?.guide ? (
          <div class="gm-guide" role="status">
            <b>{`Place ${sketch.length + 1}`}</b>
            <span>{edit.guide}</span>
          </div>
        ) : (
          ''
        )}
        {children}
        <ZoomBar
          id="gm"
          out={
            shown?.zoom === ZOOM.least
              ? undefined
              : () => {
                  zoom(-1);
                }
          }
          into={
            shown && shown.zoom >= most
              ? undefined
              : () => {
                  zoom(1);
                }
          }
          fit={() => {
            move(null);
          }}
          fits="Show everything on the map"
        >
          {chooseBase ? (
            <button
              class="ib"
              id="gm-base"
              title="Base layer"
              onClick={event => {
                const box = event.currentTarget.getBoundingClientRect();
                chooseBase(box.left, box.top);
              }}
            >
              {ico('map')}
            </button>
          ) : (
            ''
          )}
        </ZoomBar>
        {base.credit ? (
          base.credit.href ? (
            <a class="gm-credit" href={base.credit.href} target="_blank" rel="noreferrer">
              {base.credit.text}
            </a>
          ) : (
            <span class="gm-credit">{base.credit.text}</span>
          )
        ) : (
          ''
        )}
      </div>
      {/* the row of who takes part stands over whose the tiles are */}
      {shared ? (
        <PresenceRow presence={shared} follow={id => together?.follow(id)} lift={base.credit ? CREDIT : 0} />
      ) : (
        ''
      )}
    </div>
  );
};
