/* The keys of an SVG drawing, and the boxes and letters that are drawn over it. */
import {
  type Box,
  IDENTITY,
  type Matrix,
  type Point,
  boxOf,
  middleOf,
  moved,
  onto,
  times,
  writeTransform,
} from '../../format/matrix';
import { type KeyScope, type MenuEntry, SELECT, wayOfKey } from '../../../../../../core/client/portal/tool/kit';
import { ARROWS, GROUND, GROUNDS, MOST_BOXES, titled, toPageMatrix, topKeys } from '../opened';
import { boxesOf } from '../drawing/sheet-of';
import { fitted } from '../../format/edit';
import { WAYS } from '../toolbox';
import { each, matrixOf, transformed } from '../../format/transform';
import { boxNow } from '../shared';
import { type SvgDocument, type SvgNode, valueOf } from '../../format/read';
import { writeSegments } from '../../format/path';
import { pathThrough } from '../drawing/draw';
import { lengthOf } from '../../format/style';
import { textSizeOf } from '../drawing/primitives';
import type { SvgState } from './svg-state';
import type { SvgSurfaceParts } from './svg-surface';
import type { SvgActionsParts } from './svg-actions';
import type { SvgDrawingParts } from './svg-drawing';
import type { SvgShapingParts } from './svg-shaping';

/** What the other parts of the page take from here. */
export interface SvgKeysParts {
  readonly boxes: Array<{ key: string; box: Box; band: boolean }>;
  readonly path:
    | {
        d: string;
        transform: string;
        points: Array<{
          place: Point;
          from: Point | undefined;
          marked: boolean;
          segment: number;
          part: 'to' | 'c1' | 'c2' | 'c';
          at: Point;
          of?: Point;
        }>;
      }
    | undefined;
  readonly drawing: string | undefined;
  readonly letters: number;
  readonly inner: Matrix;
  readonly pageBox: (key: string) => Box | undefined;
  readonly keys: KeyScope;
  readonly menu: (event: MouseEvent) => void;
}

/* what it is handed */
interface SvgKeysPartsGiven {
  readonly document: SvgDocument;
}

/** The keys of an SVG drawing, and the boxes and letters that are drawn over it. */
export function makeSvgKeys(
  { document }: SvgKeysPartsGiven,
  {
    scope,
    pick,
    host,
    anchors,
    mark,
    latest,
    marked,
    typing,
    place,
    locked,
    groups,
    choose,
    selecting,
    pointer,
    sketch,
  }: SvgState,
  {
    leaves,
    no,
    addPicture,
    view,
    run,
    root,
    hit,
    placeOf,
    isInside,
    selectedBox,
    ids,
    mode,
    page,
    toPage,
    parent,
    isGround,
  }: SvgSurfaceParts,
  { ground, offered, pointActions, actions, parentKeys }: SvgActionsParts,
  { finish }: SvgDrawingParts,
  { pathNode, segments, pathMatrix, points }: SvgShapingParts,
): SvgKeysParts {
  /* what can be done on the page beside what is on it */
  const everything = (at?: Point): MenuEntry[] => [
    ...(scope
      ? [
          {
            label: 'Leave Group',
            icon: 'up',
            action: () => {
              pick(scope);
              leaves();
            },
          },
          '-' as const,
        ]
      : []),
    ...host.shell.edits.entries(['paste', 'selectAll']),
    {
      label: 'Add Picture',
      icon: 'plus',
      disabled: no,
      action: () => {
        addPicture(at ?? middleOf(view));
      },
    },
    '-',
    {
      label: 'Fit Page to Drawing',
      icon: 'target',
      disabled: no ?? (topKeys(document).length ? null : 'There is nothing drawn to fit the page to.'),
      action: () => {
        const around = boxOf([...boxesOf(document, topKeys(document)).values()]);
        void run(now => fitted(now, around, Math.max(view.width, view.height) / 50));
      },
    },
    {
      label: 'Page Size',
      icon: 'edit',
      action: () => {
        pick(root.key);
      },
    },
    {
      label: 'Background',
      icon: 'palette',
      submenu: GROUNDS.map(one => ({
        label: titled(one),
        ...(one === ground ? { icon: 'check' } : {}),
        action: () => {
          host.shell.look(GROUND, one);
          host.shell.redraw();
        },
      })),
    },
    ...offered(),
  ];
  const menu = (event: MouseEvent): void => {
    if (anchors.length) {
      finish(false);
      return;
    }
    const pointAt = (event.target as Element).closest('[data-point]')?.getAttribute('data-point');
    if (pointAt) {
      const segment = Number(pointAt);
      if (pathNode) {
        mark({ key: pathNode.key, segment });
      }
      host.shell.menu(pointActions(segment), event.clientX, event.clientY);
      return;
    }
    const found = hit(event);
    const at = placeOf(event);
    if (!found && !isInside(selectedBox, at)) {
      host.shell.menu(everything(at), event.clientX, event.clientY);
      return;
    }
    if (found && !ids.includes(found.key)) {
      if (!found.inside) {
        leaves();
      }
      pick(found.key);
      /* the menu is of what is selected once it is drawn */
      requestAnimationFrame(() => {
        host.shell.menu(latest.current(), event.clientX, event.clientY);
      });
      return;
    }
    host.shell.menu(actions(), event.clientX, event.clientY);
  };
  latest.current = actions;
  const keys: KeyScope = {
    commands: () => (marked && pathNode ? pointActions(marked.segment) : ids.length ? actions() : []),
    keys: event => {
      if (typing) {
        return false;
      }
      if (anchors.length && (event.key === 'Enter' || event.key === 'Escape')) {
        if (event.key === 'Enter') {
          finish(false);
        } else {
          place([]);
        }
        return true;
      }
      const to = locked ? undefined : wayOfKey(event, [...WAYS, ...groups]);
      if (to) {
        choose?.(to);
        return true;
      }
      if (event.key === 'Escape') {
        if (mode !== SELECT) {
          choose?.(SELECT);
          return true;
        }
        if (!ids.length && scope) {
          pick(scope);
          leaves();
          return true;
        }
        if (ids.length && scope) {
          pick('');
          return true;
        }
        return selecting.key(event);
      }
      const arrow = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
      if (arrow && ids.length && !locked) {
        event.preventDefault();
        /* a pixel of the page, or ten */
        const far = (event.shiftKey ? 10 : 1) / Math.max(1, page.k);
        void run((now, named) => transformed(now, each(named.all(ids), moved(arrow[0] * far, arrow[1] * far))));
        return true;
      }
      return false;
    },
  };
  /* the box of what lies on the drawing, on the page: what a frame selects by, and what a link and another see */
  const pageBox = (key: string): Box | undefined => {
    const node = document.byKey.get(key);
    const box = node && boxNow(document, node);
    return box && { ...toPage(box), width: box.width * page.k, height: box.height * page.k };
  };
  const isBanded = (node: SvgNode | undefined): boolean => node?.parent === parent && !isGround(node);
  const boxes = [...new Set([...parentKeys(), ...ids])].slice(0, MOST_BOXES).flatMap(key => {
    const box = pageBox(key);
    return box ? [{ key, box, band: isBanded(document.byKey.get(key)) }] : [];
  });
  const path = segments
    ? {
        d: writeSegments(segments, 6),
        transform: writeTransform(times(toPageMatrix(view, page.k), pathMatrix), 8),
        points: points.map(one => ({
          ...one,
          place: toPage(onto(pathMatrix, one.at)),
          from: one.of ? toPage(onto(pathMatrix, one.of)) : undefined,
          marked: marked?.key === pathNode?.key && marked?.segment === one.segment,
        })),
      }
    : undefined;
  const drawing = anchors.length
    ? writeSegments(pathThrough(pointer ? [...anchors, { at: pointer }] : anchors, false), 6)
    : sketch?.d;
  const typedNode = typing?.key === undefined ? undefined : document.byKey.get(typing.key);
  const letters = typedNode ? (lengthOf(valueOf(document, typedNode, 'font-size')) ?? 16) : textSizeOf(view);
  const inner = typedNode ? matrixOf(document, typedNode) : IDENTITY;
  return { boxes, path, drawing, letters, inner, pageBox, keys, menu };
}
