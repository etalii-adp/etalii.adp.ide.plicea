/* Changing the points, the size, the turn and the text of what is selected on an SVG drawing. */
import { POINTS, drawsNew } from '../toolbox';
import { pathOf, setPath } from '../../format/edit';
import { each, matrixOf, transformed } from '../../format/transform';
import {
  type Box,
  IDENTITY,
  type Matrix,
  type Point,
  angleOf,
  inverse,
  middleOf,
  onto,
  turned,
} from '../../format/matrix';
import { type PathPoint, nearest, pointsOf, withPoint, withPointAdded, withoutPoint } from '../../format/path-points';
import type { Segment } from '../../format/path';
import { boxNow, readOf } from '../shared';
import { follow, still, take } from '../../../../../../core/client/portal/tool/kit';
import { swallowClick } from '../opened';
import { type SvgDocument, type SvgNode, isGroup, ownMatrix } from '../../format/read';
import { type Handle, frameOf, resizing, turning } from '../operations';
import { linesOf } from '../../format/geometry';
import { lookOf, textSizeOf } from '../drawing/primitives';
import { setText, without } from '../../format/elements';
import type { SvgSurfaceParts } from './svg-surface';
import type { SvgState } from './svg-state';
import type { SvgDrawingParts } from './svg-drawing';
import type { Placed } from '../drawing/paper';

/** What the other parts of the page take from here. */
export interface SvgShapingParts {
  readonly pathNode: SvgNode | undefined;
  readonly takePoint: (segment: number) => void;
  readonly typeIn: (node: SvgNode) => void;
  readonly written: Segment[] | undefined;
  readonly changePath: (operation: (segments: readonly Segment[]) => Segment[]) => void;
  readonly segments: readonly Segment[] | undefined;
  readonly pathMatrix: Matrix;
  readonly points: PathPoint[];
  readonly corners: Point[] | undefined;
  readonly handles: boolean | undefined;
  readonly resized: Box | undefined;
  readonly single: Placed | undefined;
  readonly press: (event: PointerEvent) => void;
  readonly pressHandle: (handle: Handle) => (event: PointerEvent) => void;
  readonly pressTurn: (event: PointerEvent) => void;
  readonly pressPoint: (one: PathPoint) => (event: PointerEvent) => void;
  readonly doubled: (event: MouseEvent) => void;
  readonly typed: (value: string) => void;
  readonly pointed: (event: PointerEvent) => void;
}

/* what it is handed */
interface SvgShapingPartsGiven {
  readonly document: SvgDocument;
}

/** Changing the points, the size, the turn and the text of what is selected on an SVG drawing. */
export function makeSvgShaping(
  { document }: SvgShapingPartsGiven,
  {
    only,
    mode,
    run,
    focusHere,
    placeOf,
    placedOf,
    selectedBox,
    nodes,
    toPage,
    ids,
    pressSelect,
    hit,
    onPage,
    view,
    add,
  }: SvgSurfaceParts,
  { locked, live, mark, drag, typing, anchors, type, enter, paper, pick, choose, point, shared, together }: SvgState,
  { pressPath, pressDraw, finish }: SvgDrawingParts,
): SvgShapingParts {
  /* ---- the points of a path ---- */

  const pathNode = only && (mode === POINTS || only.local === 'line') && !locked ? only : undefined;
  const written = pathNode && pathOf(pathNode);
  const segments = live && 'key' in live && pathNode?.key === live.key ? live.segments : written;
  const pathMatrix = pathNode ? matrixOf(document, pathNode) : IDENTITY;
  const points = segments ? pointsOf(segments) : [];
  const changePath = (operation: (segments: readonly Segment[]) => Segment[]): void => {
    if (pathNode) {
      const key = pathNode.key;
      void run((now, named) => {
        const at = named.one(key);
        const node = readOf(now).document.byKey.get(at);
        const path = node && pathOf(node);
        if (!path) {
          throw new Error('The path is no longer there.');
        }
        return setPath(now, at, operation(path));
      });
    }
  };
  const pressPoint =
    (one: PathPoint) =>
    (event: PointerEvent): void => {
      const back = inverse(pathMatrix);
      if (event.button || !pathNode || !written || !back) {
        return;
      }
      take(event);
      event.stopPropagation();
      focusHere();
      mark({ key: pathNode.key, segment: one.segment });
      const { key } = pathNode;
      let now: Segment[] | null = null;
      follow(event, event.currentTarget as HTMLElement, {
        move: (dx, dy, moves) => {
          if (!now && still(dx, dy, 2)) {
            return;
          }
          now = withPoint(written, one.segment, one.part, onto(back, placeOf(moves)));
          drag({ key, segments: now });
        },
        up: () => {
          const to = now;
          if (!to) {
            return;
          }
          swallowClick();
          void run((before, named) => setPath(before, named.one(key), to)).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };
  const takePoint = (segment: number): void => {
    mark(null);
    changePath(path => withoutPoint(path, segment));
  };
  /* a point more on the outline, in the segment that passes nearest to a place */
  const addPoint = (at: Point): void => {
    const back = inverse(pathMatrix);
    if (written && back) {
      const { segment, t } = nearest(written, onto(back, at));
      changePath(path => withPointAdded(path, segment, t));
    }
  };
  /* ---- the frame of what is selected ---- */

  const placed = only ? placedOf(only) : undefined;
  const single = only && placed && ownMatrix(document, only) ? placed : undefined;
  const shownFrame = single
    ? frameOf(single.box, single.matrix)
    : selectedBox && nodes.length
      ? frameOf(selectedBox, IDENTITY)
      : undefined;
  const corners = shownFrame?.map(toPage);
  const handles = !locked && corners && !pathNode && (live === null || 'keys' in live);
  const resized = single ? single.box : selectedBox;
  const pressHandle =
    (handle: Handle) =>
    (event: PointerEvent): void => {
      const back = single ? inverse(single.matrix) : IDENTITY;
      if (event.button || !resized || !back) {
        return;
      }
      take(event);
      event.stopPropagation();
      const within = !!single;
      /* a text and a picture keep their proportions, unless Shift says otherwise */
      const keeps = nodes.every(node => ['text', 'image', 'use'].includes(node.local));
      let m: Matrix | null = null;
      follow(event, event.currentTarget as HTMLElement, {
        move: (dx, dy, now) => {
          if (!m && still(dx, dy, 2)) {
            return;
          }
          m = resizing(resized, handle, onto(back, placeOf(now)), now.shiftKey !== keeps, now.altKey);
          drag({ keys: ids, m, within });
        },
        up: () => {
          const by = m;
          if (!by) {
            return;
          }
          swallowClick();
          void run((now, named) => transformed(now, each(named.all(ids), by), { within })).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };
  const pressTurn = (event: PointerEvent): void => {
    if (event.button || !resized) {
      return;
    }
    take(event);
    event.stopPropagation();
    const about = single ? onto(single.matrix, middleOf(single.box)) : middleOf(resized);
    const from = placeOf(event);
    const already = single ? angleOf(single.matrix) : 0;
    let m: Matrix | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!m && still(dx, dy, 2)) {
          return;
        }
        m = turned(turning(about, from, placeOf(now), now.shiftKey, already), about);
        drag({ keys: ids, m, within: false });
      },
      up: () => {
        const by = m;
        if (!by) {
          return;
        }
        swallowClick();
        void run((now, named) => transformed(now, each(named.all(ids), by))).finally(() => {
          drag(null);
        });
      },
      cancel: () => {
        drag(null);
      },
    });
  };
  /* ---- the pointer on the page ---- */

  const press = (event: PointerEvent): void => {
    if (event.button || typing) {
      return;
    }
    if (mode === 'path') {
      pressPath(event);
    } else if (drawsNew(mode)) {
      pressDraw(event, mode);
    } else if (mode === POINTS && anchors.length === 0) {
      mark(null);
      pressSelect(event);
    } else {
      pressSelect(event);
    }
    if (locked) {
      return;
    }
    focusHere();
  };
  const typeIn = (node: SvgNode): void => {
    const box = boxNow(document, node);
    if (box && !locked) {
      type({ key: node.key, at: { x: box.x, y: box.y }, text: linesOf(node).join('\n') });
    }
  };
  const doubled = (event: MouseEvent): void => {
    if (mode === 'path') {
      finish(false);
      return;
    }
    if (drawsNew(mode)) {
      return;
    }
    const found = hit(event);
    const node = found && document.byKey.get(found.key);
    if (!node) {
      return;
    }
    if (mode === POINTS && pathNode?.key === node.key) {
      addPoint(placeOf(event));
    } else if (isGroup(node)) {
      /* into the group, with what was clicked in it selected */
      enter(node.key);
      const inside = paper.current
        ?.at(event.clientX, event.clientY)
        .find(key => document.byKey.get(key)?.parent === node);
      pick(inside ?? '');
    } else if (node.local === 'text') {
      typeIn(node);
    } else if (pathOf(node)) {
      choose?.(POINTS);
      pick(node.key);
    }
  };
  const pointed = (event: PointerEvent): void => {
    if (mode === 'path' && anchors.length) {
      point(placeOf(event));
    }
    if (shared) {
      together?.report({ pointer: onPage(event) });
    }
  };
  /* what was typed is written once its field is left; an empty text is taken away */
  const typed = (value: string): void => {
    const was = typing;
    type(null);
    if (!was || value === was.text) {
      return;
    }
    const { key, at } = was;
    if (key === undefined) {
      if (value.trim()) {
        const size = textSizeOf(view);
        /* its first line starts where was clicked */
        add({ what: 'text', at: { x: at.x, y: at.y + size * 0.35 }, text: value, size }, lookOf('text', view));
      }
      return;
    }
    void (value.trim()
      ? run((now, named) => setText(now, named.one(key), value))
      : run((now, named) => without(now, [named.one(key)]), ''));
  };
  return {
    pathNode,
    takePoint,
    typeIn,
    written,
    changePath,
    segments,
    pathMatrix,
    points,
    corners,
    handles,
    resized,
    single,
    press,
    pressHandle,
    pressTurn,
    pressPoint,
    doubled,
    typed,
    pointed,
  };
}
