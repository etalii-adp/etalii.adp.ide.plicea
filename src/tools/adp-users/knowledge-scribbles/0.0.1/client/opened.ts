import {
  DEFAULTS,
  type ScribblesDocument,
  type ScribblesEnd,
  type ScribblesLine,
  type ScribblesObject,
} from '../document';
import { eraseArea, eraseStrokes, move as moveBy, scale, turn } from '../format/operations/move-and-erase';
import {
  type DeepReadonly,
  type HeldSelect,
  type Item,
  type KeyScope,
  type PlaneView,
  type Presence,
  type ToolHost,
  zoomedAround,
} from '../../../../../core/client/portal/tool/kit';
import { leading, present } from '../../../../../core/platform/present';
import type { Frame, Handle } from '../format/geometry/touched';
import type { Deed } from './opened/words-of-scribbles';
import { PEN_LOOKS, said, tenth } from '../format/geometry/traced';
import type { Typed } from './objects';
import { measure } from './objects/letters';
import { handleAt, scaling } from '../format/geometry/erased';
import { type Among, routeOf } from '../format/geometry';
import type { Route } from '../../../../libraries/library-shapes/0.0.1/public';
import type { Eraser, PenLook } from './ways';
import type { RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { TextLook } from '../format/operations/shapes';

/* how far a drawing zooms out and in: further both ways than a level, as what is drawn can be small and can be much */
export const LIMITS = { least: 0.1, most: 8 } as const;

export const NOTHING: ScribblesDocument['objects'] = [];

/* how far the pointer may move, in pixels of the screen, for a press and a release to be a click */
export const CLICK = 4;

/* how large a handle of the frame is, and how far over the frame the one that turns is, in pixels of the screen */
export const HANDLE = 9;

export const TURNS_OVER = 22;

/* how large an anchor point shows, and how far beside a shape an end of a line still comes onto it, in pixels of the
   screen */
export const ANCHOR = 4;

export const SNAP = 8;

/* how large the box of a memo is that was clicked and not dragged, and how small a drag still is a click for it, in
   pixels of the screen */
export const MEMO_BOX = [200, 120] as const;

export const MEMO_LEAST = 8;

/* in what steps a turn goes while Shift is held, in degrees */
const TURN_STEP = 15;

/* how far an arrow key moves what is selected, and how far with Shift held */
export const NUDGE = 1;

export const NUDGE_FAR = 10;

export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/* An eraser that is dragged: its pointer and where it is on the page's surface; its path on the drawing, in
   stretches that each have how far its circle reached there, which is another with another size and at another zoom;
   and what it took so far: the drawing as it is without what the area eraser rubbed out, and the strokes the stroke
   eraser came over. */
export interface Rubbing {
  pointer: number;
  at: { x: number; y: number };
  runs: Array<{ path: number[]; radius: number }>;
  left: ScribblesObject[];
  marks: Set<string>;
  took: boolean;
}

/* What a drag of an eraser makes of a drawing: each stretch of its path in turn (FR-025, FR-026). */
export const erasedBy =
  (whole: boolean, runs: Rubbing['runs']) =>
  (doc: ScribblesDocument): ScribblesDocument =>
    runs.reduce((left, run) => (whole ? eraseStrokes : eraseArea)(left, run.path, run.radius), doc);

/* a pointer that is down on the surface, by its id: where it is */
export type Pointers = Map<number, { x: number; y: number }>;

/* what the pointers that are down do to the view they started on: one moves it, two zoom and move it */
export function moved(from: PlaneView, began: Pointers, now: Pointers): PlaneView {
  const [first, second] = leading([...began.keys()], 1);
  const [a, b] = [present(began.get(first), 'began.get(first)'), present(now.get(first), 'now.get(first)')];
  if (second === undefined || !now.has(second)) {
    return { k: from.k, x: from.x + b.x - a.x, y: from.y + b.y - a.y };
  }
  const [c, d] = [present(began.get(second), 'began.get(second)'), present(now.get(second), 'now.get(second)')];
  const [wasX, wasY, isX, isY] = [(a.x + c.x) / 2, (a.y + c.y) / 2, (b.x + d.x) / 2, (b.y + d.y) / 2];
  const apart = Math.hypot(a.x - c.x, a.y - c.y) || 1;
  const zoomed = zoomedAround(from, Math.hypot(b.x - d.x, b.y - d.y) / apart, wasX, wasY, LIMITS);
  return { k: zoomed.k, x: zoomed.x + isX - wasX, y: zoomed.y + isY - wasY };
}

/* A gesture on what is selected: the pointer that makes it, where on the surface and on the page it went down, and
   whether it went further than a click does. A move is of the selection, from an object of it or from within its
   frame; a scaling is by a handle of the frame as it was, and a turn about its middle; a frame is drawn to select
   what it touches, instead of what is selected or, with Shift held, beside it. A line is drawn from the end it started at; an end of a line that is selected is put elsewhere,
   and the bend of a curve is. A label is clicked, and the box of a memo is drawn. */
export type Acting = { pointer: number; x: number; y: number; at: { x: number; y: number }; far: boolean } & (
  | { kind: 'label' }
  | { kind: 'memo' }
  | { kind: 'move'; ids: readonly string[]; on: string }
  | { kind: 'scale'; ids: readonly string[]; frame: Frame; handle: Handle }
  | { kind: 'turn'; ids: readonly string[]; frame: Frame }
  | { kind: 'band'; adds: boolean }
  | { kind: 'join'; from: ScribblesEnd }
  | { kind: 'end'; line: ScribblesLine; which: 'from' | 'to' }
  | { kind: 'bend'; line: ScribblesLine }
);

/* the gestures that place the layer of the selection, and the ones that show a line as it would be */
type Placing = Extract<Acting, { kind: 'move' | 'scale' | 'turn' }>;

export type Writing = Extract<Acting, { kind: 'label' | 'memo' }>;

export const begins = (doing: Acting): doing is Writing => doing.kind === 'label' || doing.kind === 'memo';

export type Tying = Extract<Acting, { kind: 'join' | 'end' | 'bend' }>;

export const ties = (doing: Acting): doing is Tying =>
  doing.kind === 'join' || doing.kind === 'end' || doing.kind === 'bend';

/* a line as it would be, and the shape and the anchor point of it that its dragged end is on */
export interface Tied {
  line: ScribblesLine;
  on?: string | undefined;
  anchor?: string | undefined;
}

/* What a move, a scaling or a turn comes to with the pointer at a place of the surface: how the layer of the
   selection is placed meanwhile, and what it is and makes of the document once the pointer is let go. A corner keeps
   the proportions unless Shift lets them go, and a turn goes in steps of fifteen degrees while Shift is held. A
   handle is dragged from where it was taken, wherever on it that was. */
export function changeOf(
  doing: Placing,
  x: number,
  y: number,
  shift: boolean,
): { placed: string; what: Deed; by: (doc: ScribblesDocument) => ScribblesDocument } {
  const { ids } = doing;
  if (doing.kind === 'move') {
    const [dx, dy] = [tenth(x - doing.x), tenth(y - doing.y)];
    return { placed: `translate(${dx} ${dy})`, what: 'move', by: doc => moveBy(doc, ids, dx, dy) };
  }
  const { frame } = doing;
  if (doing.kind === 'turn') {
    const [midX, midY] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
    const towards = (toX: number, toY: number): number => (Math.atan2(toY - midY, toX - midX) * 180) / Math.PI;
    const turned = towards(x, y) - towards(doing.x, doing.y);
    const by = shift ? Math.round(turned / TURN_STEP) * TURN_STEP : tenth(turned);
    return {
      placed: `rotate(${by} ${said(midX)} ${said(midY)})`,
      what: 'turn',
      by: doc => turn(doc, ids, by, [midX, midY], shift, measure),
    };
  }
  const [fromX, fromY] = handleAt(frame, doing.handle);
  const to = scaling(frame, doing.handle, [fromX + x - doing.x, fromY + y - doing.y], shift);
  const [aboutX, aboutY] = to.about;
  return {
    placed:
      `translate(${aboutX} ${aboutY}) rotate(${to.turn}) scale(${to.across} ${to.down}) ` +
      `rotate(${-to.turn}) translate(${-aboutX} ${-aboutY})`,
    what: 'scale',
    by: doc => scale(doc, ids, to, measure),
  };
}

/* how far the line of an object reaches beyond its box: half of what a stroke or a connection line is drawn as wide */
export const reachOf = (object: ScribblesObject): number =>
  object.type === 'stroke'
    ? ((object.size ?? 2) * PEN_LOOKS[object.pen ?? 'pen'].times * Math.max(1, ...(object.widths ?? []))) / 2
    : object.type === 'line'
      ? (object.size ?? DEFAULTS.size) / 2
      : 0;

/* what Framed shows and what its events do, worked out before it is drawn */
export function useFramed({
  frame,
  ids,
  reach,
  zoom,
  handles,
}: {
  frame: Frame;
  ids: string;
  reach: number;
  zoom: number;
  handles: boolean;
}): {
  box: { x: number; y: number; width: number; height: number };
  midX: number;
  midY: number;
  side: number;
  over: number;
  frame: Frame;
  ids: string;
  zoom: number;
  handles: boolean;
} {
  const by = reach + 4 / zoom;
  const box = { x: frame.x - by, y: frame.y - by, width: frame.width + 2 * by, height: frame.height + 2 * by };
  const [midX, midY] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
  const side = HANDLE / zoom;
  const over = box.y - TURNS_OVER / zoom;
  return { box, midX, midY, side, over, frame, ids, zoom, handles };
}

/* what Ends shows and what its events do, worked out before it is drawn */
export function useEnds({ line, among, zoom }: { line: ScribblesLine; among: Among; zoom: number }): {
  route: Route;
  r: string;
  line: ScribblesLine;
} {
  const route = routeOf(line, among);
  const r = said((HANDLE * 0.6) / zoom);
  return { route, r, line };
}

/* what Scribbles is drawn with (useScribbles) */
export interface DrawnScribbles {
  host: ToolHost;
  item: Item;
  higher: (() => void) | undefined;
  locked: boolean;
  way:
    | 'select'
    | 'pen'
    | 'label'
    | 'marker'
    | 'pencil'
    | 'brush'
    | 'highlighter'
    | 'memo'
    | 'line:straight'
    | 'line:curve'
    | 'line:angled'
    | 'line:rounded'
    | 'eraser'
    | 'area-eraser';
  look: PenLook | null;
  eraser: Eraser | null;
  selected: readonly string[];
  asks: (x: number, y: number, on?: string) => void;
  report: (what: {
    pointer?: { x: number; y: number } | null;
    selection?: readonly string[];
    view?: { x: number; y: number; zoom: number };
    live?: string | null;
  }) => void;
  followOne: (id: string | null) => void;
  linked: ReadonlySet<string>;
  together: Presence | null;
  room: RefObject<SVGSVGElement | null>;
  live: RefObject<SVGPathElement | null>;
  lifted: RefObject<SVGGElement | null>;
  band: RefObject<SVGRectElement | null>;
  ring: RefObject<SVGCircleElement | null>;
  objects: ScribblesObject[];
  panning: boolean;
  space: boolean;
  hold: Dispatch<StateUpdater<boolean>>;
  waiting: readonly ScribblesObject[];
  at: RefObject<PlaneView>;
  trail: readonly ScribblesObject[] | null;
  hover: Dispatch<StateUpdater<string | undefined>>;
  typing: { object: ScribblesObject; fresh?: TextLook | undefined; typed: Typed } | null;
  shift: HeldSelect;
  select: (ids: readonly string[]) => void;
  spot: RefObject<{ x: number; y: number } | null>;
  draws: boolean;
  joins: boolean;
  erases: boolean;
  types: boolean;
  whole: () => PlaneView;
  leave: (to: PlaneView) => void;
  zoom: (factor: number, x?: number, y?: number) => void;
  now: PlaneView;
  current: ScribblesObject[];
  marked: ScribblesObject[];
  ids: string[];
  lone: ScribblesLine | null;
  up: { ids: ReadonlySet<string>; anew?: ReadonlySet<string> | undefined; until?: ScribblesObject[] } | null;
  all: Among;
  frame: Frame | undefined;
  tying: (Tied & { until?: ScribblesObject[] }) | null;
  wiped: { objects: ScribblesObject[]; marks?: ReadonlySet<string> | undefined; until?: ScribblesObject[] } | null;
  onPlane: (x: number, y: number) => [number, number];
  ringAt: (where: { x: number; y: number } | null) => void;
  typeInto: (object: ScribblesObject, at?: { x: number; y: number }, fresh?: TextLook) => void;
  press: (event: PointerEvent) => void;
  move: (event: PointerEvent) => void;
  release: (event: PointerEvent) => void;
  keys: KeyScope;
  below: ScribblesObject[];
  above: ScribblesObject[];
  into: Typed | undefined;
  offers: DeepReadonly<ScribblesObject> | undefined;
  faint: string;
  ringX: number;
  ringY: number;
  pens: { times: number; opacity: number; ends: 'round' | 'butt'; outline?: true } | null;
  wide: number;
}
