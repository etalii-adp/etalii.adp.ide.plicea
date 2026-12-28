/* Drawing a new shape or a path on an SVG drawing with the mouse. */
import { present } from '../../../../../../core/platform/present';
import { SELECT, follow, still, take } from '../../../../../../core/client/portal/tool/kit';
import { type Point, middleOf } from '../../format/matrix';
import { lookOf, shapeAt } from '../drawing/primitives';
import { type Anchor, dragged, outline, pathThrough } from '../drawing/draw';
import { asksPictureOf, fromPlane, swallowClick } from '../opened';
import type { SvgState } from './svg-state';
import type { SvgSurfaceParts } from './svg-surface';

/** What the other parts of the page take from here. */
export interface SvgDrawingParts {
  readonly pressPath: (event: PointerEvent) => void;
  readonly pressDraw: (event: PointerEvent, to: string) => void;
  readonly finish: (closes: boolean, all?: readonly Anchor[]) => void;
}

/** Drawing a new shape or a path on an SVG drawing with the mouse. */
export function makeSvgDrawing(
  { plane, type, choose, draw, anchors, place, point, item }: SvgState,
  { placeOf, addPicture, view, slack, add, page, zoom }: SvgSurfaceParts,
): SvgDrawingParts {
  const pressDraw = (event: PointerEvent, to: string): void => {
    const holder = present(plane.current, 'plane.current');
    const from = placeOf(event);
    take(event);
    if (to === 'text') {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          type({ at: from, text: '' });
          choose?.(SELECT);
        },
      });
      return;
    }
    if (to === 'image') {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          addPicture(from);
          choose?.(SELECT);
        },
      });
      return;
    }
    const places: Point[] = [from];
    let went = false;
    const look = lookOf(to, view);
    follow(event, holder, {
      move: (dx, dy, now) => {
        if (!went && still(dx, dy)) {
          return;
        }
        went = true;
        if (to === 'freehand') {
          places.push(placeOf(now));
        } else {
          places[1] = placeOf(now);
        }
        const drawn = dragged(to, places, now.shiftKey, 0);
        draw(drawn ? { d: outline(drawn.shape) } : null);
      },
      up: now => {
        draw(null);
        const drawn = went ? dragged(to, places, now.shiftKey, slack) : undefined;
        if (drawn) {
          swallowClick();
          add(drawn.shape, { ...look, ...drawn.look });
          if (to === 'freehand') {
            /* a pencil goes on drawing */
            choose?.('freehand');
          }
        } else if (!went) {
          const put = shapeAt(to, from, view);
          add(put.shape, put.look);
        }
      },
      cancel: () => {
        draw(null);
      },
    });
  };
  /* a path is drawn place by place; a drag from a place curves it */
  const finish = (closes: boolean, all = anchors): void => {
    place([]);
    point(null);
    /* a double click puts two places on each other */
    const kept = all.filter((one, i) => {
      const next = all[i + 1];
      return !next || Math.hypot(next.at.x - one.at.x, next.at.y - one.at.y) > slack;
    });
    if (kept.length < 2) {
      return;
    }
    const look = lookOf('path', view);
    add({ what: 'path', segments: pathThrough(kept, closes) }, closes ? { ...look, fill: '#93c5fd' } : look);
  };
  const pressPath = (event: PointerEvent): void => {
    const holder = present(plane.current, 'plane.current');
    const at = placeOf(event);
    take(event);
    const [first] = anchors;
    if (first && anchors.length > 1 && Math.hypot(first.at.x - at.x, first.at.y - at.y) * page.k * zoom() < 9) {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          finish(true);
        },
      });
      return;
    }
    const before = anchors;
    let now: readonly Anchor[] = [...before, { at }];
    place(now);
    follow(event, holder, {
      move: (dx, dy, moves) => {
        if (still(dx, dy)) {
          return;
        }
        now = [...before, { at, pull: placeOf(moves) }];
        place(now);
      },
      up: () => undefined,
      cancel: () => {
        place(before);
      },
    });
  };
  asksPictureOf(item.id, at => {
    addPicture(at ? fromPlane(view, at) : middleOf(view));
  });
  return { pressPath, pressDraw, finish };
}
