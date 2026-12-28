/* What the tiles of a map look like, and the corners of what is selected on it. */
import { figureOf } from '../figure-of.tsx';
import { AREA, type Corner, betweenOf, ringsOf, withCorner, withNewCorner, withoutCorner } from '../../draw';
import { nth } from '../../../../../../core/platform/present';
import { type Feature, REFERRER } from '../map';
import type { VNode } from 'preact';
import { type Tile, ZOOM } from '../../geo';
import type { Geometry, Position } from '../../geojson';
import type { MapShown } from '../use-map-plane';

/** One tile of the map. */
export function TileImage({ view, tile }: { view: MapShown; tile: Tile }): VNode {
  const { base, came, come, level } = view;
  return (
    <img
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
}

/** The corners of the line or area that is selected, each dragged to put it somewhere else and double-clicked to take
    it away, and between two corners a dot that is dragged to put a corner in there. */
export function Handles({ view, element, feature }: { view: MapShown; element: string; feature: Feature }): VNode {
  const { edit, live, point, stay, dragging, isLive } = view;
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
}

/** What is being drawn place by place, with the line to where the pointer is. */
export function Sketch({ view }: { view: MapShown }): VNode {
  const { sketch, previewed, pointer, way, point, path } = view;
  return (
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
  );
}
