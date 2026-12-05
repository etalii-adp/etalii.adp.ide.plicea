/* What a Scribbles document looks like: one surface without an edge, zoomed and moved as the canvas of a level is. The
   wheel zooms around the pointer, the buttons zoom and bring everything back in sight, and two fingers zoom and move
   it at once. Where the surface was left is of the window, by the id of the document: it is not in the document's
   file.

   What a drag with the left button does is the way to work that is chosen (tools-ways.ts). With a pen it draws a
   stroke: one path that follows the pointer and is written to directly, from every place the browser has for the
   pointer, and one write of the document when the pointer is let go. With Select a click selects the object under
   it alone, with Shift or Ctrl held it adds the object or takes it out, and a drag with Shift held draws a frame
   that selects what it touches. What is selected shows one frame with eight handles and one over it: a drag of the
   selection moves it, a handle scales it and the one over it turns it, on a layer of its own that is placed anew
   while nothing else is drawn again, and each is one write of the document when the pointer is let go. A drag from
   the empty surface moves the surface. The middle button moves the surface in every way, and so does a drag while
   Space is held.

   With a connection line as the way a drag draws a line from where it starts to where it is let go: an end on a shape
   is on the anchor point of it that is nearest, and an end beside every shape is loose. The anchor points of the
   shape under the pointer show meanwhile. A line that is selected alone has a handle at each end, which puts that end
   elsewhere, and a curve one on its line, which bends it. The line shows as it would be while it is drawn or changed,
   and nothing else is drawn again. A line with an end on a shape that is moved, scaled or turned follows it while it
   is. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Shown } from '../../../ide/tools/shared';
import { ZoomBar } from '../../../ide/tools/shared.tsx';
import { wheelFactor, zoomedAround, ZOOM_STEP, type PlaneView } from '../../../ide/zoom';
import { DEFAULTS, type ScribblesDocument, type ScribblesEnd, type ScribblesLine } from './tools-document';
import type { ScribblesObject, ScribblesShape } from './tools-document';
import {
  amongOf,
  anchorsOf,
  boundsOf,
  dashesOf,
  drawnAnew,
  endAt,
  endOn,
  fitted,
  frameOf,
  handleAt,
  HANDLES,
  inFrame,
  overlaid,
  PEN_LOOKS,
  routeOf,
  said,
  scaling,
  shapeAt,
  smoothPath,
  tenth,
  toleranceAt,
  touched,
  traced,
  under,
  widthsOf,
  type Among,
  type Frame,
  type Handle,
} from './tools-geometry';
import { colourOf, Objects } from './tools-objects.tsx';
import { addLine, addStroke, move as moveBy, scale, setBend, setEnd, turn } from './tools-operations';
import type { Drawn, LineLook } from './tools-operations';
import { SELECT, WAY_KEYS, type PenLook, type Way } from './tools-ways';

/* how far a drawing zooms out and in: further both ways than a level, as what is drawn can be small and can be much */
const LIMITS = { least: 0.1, most: 8 } as const;
const NOTHING: ScribblesDocument['objects'] = [];

/* where the surface of a document was left, if it was, and what keeps where it is left now */
export interface Left {
  left: PlaneView | undefined;
  leave: (view: PlaneView) => void;
}

/* The way to work that is chosen, how its pen draws where it is one and how its line is drawn where it is a
   connection line, and what is told: that a stroke was drawn, or a line between two ends, with the id it is shown
   under until the document holds it, which answers whether it was written; that a key chose another way; and that a
   key asked for a size wider or narrower. */
export interface Pens {
  way: Way;
  look: PenLook | null;
  line: Required<LineLook> | null;
  drew: (drawn: Drawn, id: string) => Promise<boolean>;
  joined: (from: ScribblesEnd, to: ScribblesEnd, look: LineLook, id: string) => Promise<boolean>;
  choose: (way: Way) => void;
  size: (by: 1 | -1) => void;
}
/* what is done to what is selected on the surface, as the history names it */
export type Deed = 'move' | 'scale' | 'turn' | 'reconnect' | 'bend';
/* What is selected, by the ids of its objects, and what is told: that other objects are selected, that something
   was done to the selection, as what it makes of the document, which answers whether it was written, and that the
   menu of the selection is asked for at a place of the page. What is selected is of the window. */
export interface Selects {
  selected: readonly string[];
  select: (ids: readonly string[]) => void;
  did: (what: Deed, ids: readonly string[], by: (doc: ScribblesDocument) => ScribblesDocument) => Promise<boolean>;
  asks: (x: number, y: number) => void;
}
/* how far the pointer may move, in pixels of the screen, for a press and a release to be a click */
const CLICK = 4;
/* how large a handle of the frame is, and how far over the frame the one that turns is, in pixels of the screen */
const HANDLE = 9;
const TURNS_OVER = 22;
/* how large an anchor point shows, and how far beside a shape an end of a line still comes onto it, in pixels of the
   screen */
const ANCHOR = 4;
const SNAP = 8;
/* in what steps a turn goes while Shift is held, in degrees */
const TURN_STEP = 15;
/* how far an arrow key moves what is selected, and how far with Shift held */
const NUDGE = 1;
const NUDGE_FAR = 10;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/* a pointer that is down on the surface, by its id: where it is */
type Pointers = Map<number, { x: number; y: number }>;
/* what the pointers that are down do to the view they started on: one moves it, two zoom and move it */
function moved(from: PlaneView, began: Pointers, now: Pointers): PlaneView {
  const [first, second] = [...began.keys()];
  const [a, b] = [began.get(first)!, now.get(first)!];
  if (second === undefined || !now.has(second)) return { k: from.k, x: from.x + b.x - a.x, y: from.y + b.y - a.y };
  const [c, d] = [began.get(second)!, now.get(second)!];
  const [wasX, wasY, isX, isY] = [(a.x + c.x) / 2, (a.y + c.y) / 2, (b.x + d.x) / 2, (b.y + d.y) / 2];
  const apart = Math.hypot(a.x - c.x, a.y - c.y) || 1;
  const zoomed = zoomedAround(from, Math.hypot(b.x - d.x, b.y - d.y) / apart, wasX, wasY, LIMITS);
  return { k: zoomed.k, x: zoomed.x + isX - wasX, y: zoomed.y + isY - wasY };
}

/* A gesture on what is selected: the pointer that makes it, where on the surface and on the page it went down, and
   whether it went further than a click does. A move is of the selection, from an object of it or from within its
   frame; a scaling is by a handle of the frame as it was, and a turn about its middle; a frame is drawn to select
   what it touches. A line is drawn from the end it started at; an end of a line that is selected is put elsewhere,
   and the bend of a curve is. */
type Acting = { pointer: number; x: number; y: number; at: { x: number; y: number }; far: boolean } & (
  | { kind: 'move'; ids: readonly string[]; on: string }
  | { kind: 'scale'; ids: readonly string[]; frame: Frame; handle: Handle }
  | { kind: 'turn'; ids: readonly string[]; frame: Frame }
  | { kind: 'band' }
  | { kind: 'join'; from: ScribblesEnd }
  | { kind: 'end'; line: ScribblesLine; which: 'from' | 'to' }
  | { kind: 'bend'; line: ScribblesLine }
);
/* the gestures that place the layer of the selection, and the ones that show a line as it would be */
type Placing = Extract<Acting, { kind: 'move' | 'scale' | 'turn' }>;
type Tying = Extract<Acting, { kind: 'join' | 'end' | 'bend' }>;
const ties = (doing: Acting): doing is Tying => doing.kind === 'join' || doing.kind === 'end' || doing.kind === 'bend';
/* a line as it would be, and the shape and the anchor point of it that its dragged end is on */
interface Tied {
  line: ScribblesLine;
  on?: string;
  anchor?: string;
}
/* What a move, a scaling or a turn comes to with the pointer at a place of the surface: how the layer of the
   selection is placed meanwhile, and what it is and makes of the document once the pointer is let go. A corner keeps
   the proportions unless Shift lets them go, and a turn goes in steps of fifteen degrees while Shift is held. A
   handle is dragged from where it was taken, wherever on it that was. */
function changeOf(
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
      by: doc => turn(doc, ids, by, [midX, midY], shift),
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
    by: doc => scale(doc, ids, to),
  };
}

/* how far the line of an object reaches beyond its box: half of what a stroke or a connection line is drawn as wide */
const reachOf = (object: ScribblesObject): number =>
  object.type === 'stroke'
    ? ((object.size ?? 2) * PEN_LOOKS[object.pen ?? 'pen'].times * Math.max(1, ...(object.widths ?? []))) / 2
    : object.type === 'line'
      ? (object.size ?? DEFAULTS.size) / 2
      : 0;
/* The frame of what is selected (research R13): around its box, as far from it as the line of a single stroke reaches
   and a little more, turned as the frame is, and as thin at every zoom. With handles it has eight that scale it, at
   its corners and the middles of its sides, and one over it that turns it, each as large at every zoom. */
const Framed = ({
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
}): VNode => {
  const by = reach + 4 / zoom;
  const box = { x: frame.x - by, y: frame.y - by, width: frame.width + 2 * by, height: frame.height + 2 * by };
  const [midX, midY] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
  const side = HANDLE / zoom;
  const over = box.y - TURNS_OVER / zoom;
  return (
    <g
      id="sc-frame"
      data-handles={handles ? '' : undefined}
      transform={frame.rotation ? `rotate(${said(frame.rotation)} ${said(midX)} ${said(midY)})` : undefined}
    >
      <rect
        class="sc-marked"
        data-marks={ids}
        x={said(box.x)}
        y={said(box.y)}
        width={said(box.width)}
        height={said(box.height)}
        rx={said(3 / zoom)}
      />
      {handles ? (
        <>
          <line class="sc-stem" x1={said(midX)} y1={said(box.y)} x2={said(midX)} y2={said(over)} />
          <circle class="sc-handle" data-handle="turn" cx={said(midX)} cy={said(over)} r={said(side * 0.6)} />
          {HANDLES.map(handle => {
            const [x, y] = handleAt({ ...box, rotation: 0 }, handle);
            return (
              <rect
                key={handle}
                class="sc-handle"
                data-handle={handle}
                x={said(x - side / 2)}
                y={said(y - side / 2)}
                width={said(side)}
                height={said(side)}
              />
            );
          })}
        </>
      ) : null}
    </g>
  );
};

/* The handles of a line that is selected alone (FR-021, FR-022): one at each end, where the end is now, and for a
   curve one on the middle of its line; each as large at every zoom. */
const Ends = ({ line, among, zoom }: { line: ScribblesLine; among: Among; zoom: number }): VNode => {
  const route = routeOf(line, among);
  const r = said((HANDLE * 0.6) / zoom);
  return (
    <g id="sc-ends" data-of={line.id}>
      {(line.route ?? DEFAULTS.route) === 'curve' ? (
        <circle class="sc-handle" data-handle="bend" cx={said(route.middle[0])} cy={said(route.middle[1])} r={r} />
      ) : null}
      <circle class="sc-handle" data-handle="from" cx={said(route.begin.x)} cy={said(route.begin.y)} r={r} />
      <circle class="sc-handle" data-handle="to" cx={said(route.end.x)} cy={said(route.end.y)} r={r} />
    </g>
  );
};
/* the anchor points of a shape, where they are now, each as large at every zoom: the one an end is on is marked */
const Anchors = ({ shape, on, zoom }: { shape: ScribblesShape; on?: string; zoom: number }): VNode => (
  <g id="sc-anchors" data-of={shape.id}>
    {anchorsOf(shape).map(anchor => (
      <circle
        key={anchor.id}
        class={`sc-anchor${anchor.id === on ? ' on' : ''}`}
        data-anchor={anchor.id}
        cx={said(anchor.x)}
        cy={said(anchor.y)}
        r={said(ANCHOR / zoom)}
      />
    ))}
  </g>
);

export const Scribbles = ({
  item,
  doc,
  left,
  leave: left_,
  locked,
  way,
  look,
  line,
  drew,
  joined,
  choose,
  size: sized,
  selected,
  select,
  did,
  asks,
}: Shown<ScribblesDocument> & Left & Pens & Selects): VNode => {
  const room = useRef<SVGSVGElement>(null);
  const live = useRef<SVGPathElement>(null);
  const lifted = useRef<SVGGElement>(null);
  const band = useRef<SVGRectElement>(null);
  const objects = (doc?.objects ?? NOTHING) as ScribblesDocument['objects'];
  /* where the surface was left; a document that shows for the first time has everything in sight */
  const [view, show] = useState<PlaneView | null>(() => left ?? null);
  const [panning, pan] = useState(false);
  /* Space is held: a drag moves the surface and draws nothing */
  const [space, hold] = useState(false);
  /* the strokes and the lines that were drawn and that the document does not hold yet: they show as they will be */
  const [waiting, wait] = useState<readonly ScribblesObject[]>([]);
  const at = useRef<PlaneView>({ x: 0, y: 0, k: 1 });
  const gesture = useRef<{ from: PlaneView; began: Pointers; now: Pointers } | null>(null);
  /* the stroke that is being drawn: its pointer, the places of the surface it was at and when, and where it is */
  const pen = useRef<{ pointer: number; points: number[]; times: number[]; at: { x: number; y: number } } | null>(null);
  /* a press with Select chosen that may become a click: its pointer, where it went down, and whether it adds what is
     under it to the selection or takes it out, as with Ctrl held */
  const clicked = useRef<{ pointer: number; x: number; y: number; adds: boolean } | null>(null);
  /* the gesture that is made on what is selected */
  const acting = useRef<Acting | null>(null);
  /* The objects that are drawn on a layer of their own while they are moved, scaled or turned, and how the layer is
     placed. Once the pointer is let go the layer stays as it is for as long as the document is the one the change was
     made of (until): the document that holds the change draws them where they are. */
  const [lift, lifting] = useState<{
    ids: ReadonlySet<string>;
    anew?: ReadonlySet<string>;
    until?: ScribblesDocument['objects'];
  } | null>(null);
  const placing = useRef('');
  /* The lines that are neither as the layer is nor as they were while the layer is placed (anew of the layer): one
     that goes along and has an end on a shape that stays, and one that stays and has an end on a shape that goes.
     They are drawn again wherever the layer is placed, from what the change makes of them and of what is on the layer
     (with), and nothing else is. */
  const trailing = useRef<{ lines: ScribblesObject[]; with: ScribblesObject[] } | null>(null);
  const [trail, trailed] = useState<readonly ScribblesObject[] | null>(null);
  /* The line that shows as it would be: while it is drawn, and while an end or the bend of one is dragged. Once the
     pointer is let go it stays for as long as the document is the one the change was made of (until). */
  const [tied, tie] = useState<(Tied & { until?: ScribblesDocument['objects'] }) | null>(null);
  /* the shape under the pointer while a line is the way: its anchor points show */
  const [over, hover] = useState<string | undefined>(undefined);
  /* a pen draws, and a line is drawn, where the document can be changed and Space is not held */
  const draws = !!look && !locked && !space;
  const joins = !!line && !locked && !space;

  const size = (): { width: number; height: number } => {
    const box = room.current?.getBoundingClientRect();
    return { width: box?.width ?? 0, height: box?.height ?? 0 };
  };
  const whole = (): PlaneView => fitted(boundsOf(objects), size(), LIMITS);
  /* shows the surface as a person zoomed or moved it, and keeps that for the document */
  const leave = (to: PlaneView): void => {
    left_(to);
    show(to);
  };
  const zoom = (factor: number, x?: number, y?: number): void => {
    const { width, height } = size();
    leave(zoomedAround(at.current, factor, x ?? width / 2, y ?? height / 2, LIMITS));
  };

  useLayoutEffect(() => {
    if (!view) show(whole());
  }, []);
  /* the wheel is listened to by hand: a page may only keep the wheel from scrolling in a listener that says so */
  useEffect(() => {
    const surface = room.current;
    if (!surface) return;
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      const box = surface.getBoundingClientRect();
      zoom(wheelFactor(event), event.clientX - box.left, event.clientY - box.top);
    };
    surface.addEventListener('wheel', wheel, { passive: false });
    return () => surface.removeEventListener('wheel', wheel);
  }, []);

  const now = view ?? { x: 0, y: 0, k: 1 };
  at.current = now;

  /* shows the stroke that is being drawn as far as it is, without drawing anything else again */
  const follow = (): void => live.current?.setAttribute('d', pen.current ? smoothPath(pen.current.points) : '');
  /* the stroke that was being drawn is not one */
  const giveUp = (): void => {
    pen.current = null;
    follow();
  };
  /* The stroke that was being drawn ends where it is: the places that its line needs are kept, at the zoom it was
     drawn at, and it shows as it will be until the document holds it. A stroke that was not written is gone. */
  const end = (): void => {
    const drawing = pen.current;
    giveUp();
    if (!drawing || !look) return;
    const { points, times } = drawing;
    const wide = look.pen === 'brush' ? widthsOf(points, times, at.current.k) : undefined;
    const drawn: Drawn = { ...look, ...traced(points, toleranceAt(at.current.k), wide) };
    const made = addStroke({ objects: [...objects, ...waiting] }, drawn).objects[objects.length + waiting.length];
    if (made?.type !== 'stroke') return;
    const gone = (): void => wait(list => list.filter(one => one !== made));
    wait(list => [...list, made]);
    drew(drawn, made.id).then(written => {
      if (!written) gone();
    }, gone);
  };
  /* what ends a stroke is the stroke as it is drawn now, whenever it is asked for */
  const ending = useRef(end);
  ending.current = end;
  /* a stroke ends where it is when the window loses the focus, and when the document is left */
  useEffect(() => {
    const lost = (): void => {
      if (pen.current) ending.current();
      hold(false);
    };
    addEventListener('blur', lost);
    return () => {
      removeEventListener('blur', lost);
      if (pen.current) ending.current();
    };
  }, []);
  /* a stroke or a line the document holds by now is shown from the document */
  useEffect(() => {
    if (!waiting.length) return;
    const held = new Set(objects.map(object => object.id));
    if (waiting.some(one => held.has(one.id))) wait(list => list.filter(one => !held.has(one.id)));
  }, [objects]);
  /* what is selected, as the objects of it the document holds, in the document's order, and their frame */
  const chosen = selected.join(' ');
  const marked = useMemo(() => {
    if (!selected.length) return NOTHING;
    const has = new Set(selected);
    return objects.filter(object => has.has(object.id));
  }, [objects, chosen]);
  const ids = useMemo(() => marked.map(object => object.id), [marked]);
  /* a line that is selected alone: it has handles of its own */
  const lone = marked.length === 1 && marked[0].type === 'line' ? marked[0] : null;
  /* the layer there is now: none once the document is another than the one its change was made of */
  const up = lift && (!lift.until || lift.until === objects) ? lift : null;
  useEffect(() => {
    if (lift?.until && lift.until !== objects) lifting(null);
  }, [objects, lift]);
  /* a layer that is drawn for the first time is placed as far as the gesture is */
  useLayoutEffect(() => {
    lifted.current?.setAttribute('transform', placing.current);
  }, [up]);
  /* places the layer of the selection, without drawing anything again */
  const place = (placed: string): void => {
    placing.current = placed;
    lifted.current?.setAttribute('transform', placed);
  };
  /* shows the frame that is drawn to select with, between two places of the surface, or none */
  const stretch = (to?: readonly [number, number, number, number]): void => {
    const drawn = band.current;
    if (!drawn) return;
    const [x, y, width, height] = to ?? [0, 0, 0, 0];
    for (const [name, value] of Object.entries({ x, y, width, height })) drawn.setAttribute(name, said(value));
  };
  /* the gesture on what is selected is given up: the selection is where it was, and a line that was drawn is none */
  const letGo = (): void => {
    acting.current = null;
    placing.current = '';
    stretch();
    lifting(null);
    tie(null);
  };
  /* what is drawn: the objects of the document, and over them the strokes and the lines it does not hold yet. One
     that it holds by now is drawn from the document alone from that moment, and not once more until the list of
     those that wait is brought up to date */
  const shown = useMemo(() => {
    if (!waiting.length) return objects;
    const held = new Set(objects.map(object => object.id));
    const still = waiting.filter(one => !held.has(one.id));
    return still.length ? [...objects, ...still] : objects;
  }, [objects, waiting]);
  /* what an end of a line may be on: everything that is drawn, by its id */
  const all = useMemo(() => amongOf(shown), [shown]);
  /* the frame of what is selected: a line where its route is now */
  const frame = useMemo(() => frameOf(marked, all), [marked, all]);
  /* the line that shows as it would be now: none once the document is another than the one its change was made of */
  const tying = tied && (!tied.until || tied.until === objects) ? tied : null;
  useEffect(() => {
    if (tied?.until && tied.until !== objects) tie(null);
  }, [objects, tied]);
  /* a place of the page's surface as a place of the drawing */
  const onPlane = (x: number, y: number): [number, number] => [
    (x - at.current.x) / at.current.k,
    (y - at.current.y) / at.current.k,
  ];

  /* A press with Select chosen takes what is selected, where it is on it (FR-028, FR-029): a handle of the frame
     scales or turns; with Shift held a frame is drawn, or the object is added or taken out by a click; an object is
     selected alone, unless it is selected already, and is moved with the selection; and a place within the frame
     moves the selection. A document that cannot be changed is selected in and nothing more. Answers whether the press
     is taken: one that is not moves the surface. */
  const take = (event: PointerEvent, where: { x: number; y: number }): boolean => {
    const [x, y] = onPlane(where.x, where.y);
    const began = { pointer: event.pointerId, x, y, at: where, far: false };
    const handle = (event.target as Element | null)?.closest?.('[data-handle]')?.getAttribute('data-handle');
    if (lone && !locked && (handle === 'from' || handle === 'to' || handle === 'bend')) {
      acting.current =
        handle === 'bend'
          ? { ...began, kind: 'bend', line: lone }
          : { ...began, kind: 'end', line: lone, which: handle };
      return true;
    }
    if (handle && frame && !locked) {
      acting.current =
        handle === 'turn'
          ? { ...began, kind: 'turn', ids, frame }
          : { ...began, kind: 'scale', ids, frame, handle: handle as Handle };
      return true;
    }
    if (event.shiftKey) {
      acting.current = { ...began, kind: 'band' };
      return true;
    }
    if (locked || event.ctrlKey || event.metaKey) return false;
    const slack = CLICK / at.current.k;
    const on = under(objects, x, y, slack);
    if (on) {
      const among = selected.includes(on.id);
      if (!among) select([on.id]);
      acting.current = { ...began, kind: 'move', ids: among ? ids : [on.id], on: on.id };
      return true;
    }
    if (frame && inFrame(frame, x, y, slack)) {
      acting.current = { ...began, kind: 'move', ids, on: '' };
      return true;
    }
    return false;
  };
  /* the object under a place is added to what is selected, or taken out of it */
  const toggle = (x: number, y: number): void => {
    const on = under(objects, x, y, CLICK / at.current.k);
    if (on) select(selected.includes(on.id) ? selected.filter(id => id !== on.id) : [...selected, on.id]);
  };
  /* The line a gesture makes with the pointer at a place of the surface (FR-021, FR-022): the end that is dragged is
     on the nearest anchor point of the shape that is there, or a little beside it, and loose where no shape is; the
     bend of a curve is where the pointer is, counted from the middle between its ends. */
  const lineAt = (doing: Tying, x: number, y: number): Tied | null => {
    if (doing.kind === 'bend') {
      const [from, to] = [endAt(doing.line.from, all), endAt(doing.line.to, all)];
      return { line: { ...doing.line, bend: [tenth(x - (from.x + to.x) / 2), tenth(y - (from.y + to.y) / 2)] } };
    }
    const end = endOn(shown, x, y, SNAP / at.current.k);
    const on = { on: end.object, anchor: end.anchor };
    if (doing.kind === 'end') return { line: { ...doing.line, [doing.which]: end }, ...on };
    return line ? { line: { id: '', type: 'line', order: 0, ...line, from: doing.from, to: end }, ...on } : null;
  };
  /* the gesture on what is selected goes on to where the pointer is: the layer of the selection is placed there, the
     frame that is drawn reaches there, or the line shows as it would be */
  const goOn = (doing: Acting, event: PointerEvent, where: { x: number; y: number }): void => {
    if (!doing.far && Math.hypot(where.x - doing.at.x, where.y - doing.at.y) < CLICK) return;
    const [x, y] = onPlane(where.x, where.y);
    if (doing.kind === 'band') {
      doing.far = true;
      stretch([Math.min(x, doing.x), Math.min(y, doing.y), Math.abs(x - doing.x), Math.abs(y - doing.y)]);
      return;
    }
    if (ties(doing)) {
      doing.far = true;
      tie(lineAt(doing, x, y));
      return;
    }
    if (!doing.far) {
      doing.far = true;
      const goes = new Set(doing.ids);
      const anew = drawnAnew(shown, goes);
      trailing.current = anew.length ? { lines: anew, with: shown.filter(object => goes.has(object.id)) } : null;
      lifting({ ids: goes, anew: anew.length ? new Set(anew.map(one => one.id)) : undefined });
    }
    const change = changeOf(doing, x, y, event.shiftKey);
    place(change.placed);
    const along = trailing.current;
    if (along) trailed(change.by({ objects: [...along.with, ...along.lines] }).objects);
  };
  /* The gesture on what is selected ends where the pointer is let go: a click selects, a frame selects what it
     touches beside what is selected, and a move, a scaling or a turn is one command, during which the layer stays as
     it is until the document holds the change. A gesture the browser ends otherwise is given up. */
  const finish = (doing: Acting, event: PointerEvent, where: { x: number; y: number }): void => {
    if (event.type !== 'pointerup') {
      letGo();
      return;
    }
    acting.current = null;
    const [x, y] = onPlane(where.x, where.y);
    if (doing.kind === 'band') {
      stretch();
      if (!doing.far) toggle(x, y);
      else {
        const within = touched(objects, {
          x: Math.min(x, doing.x),
          y: Math.min(y, doing.y),
          width: Math.abs(x - doing.x),
          height: Math.abs(y - doing.y),
        }).map(object => object.id);
        if (within.length) select([...selected, ...within.filter(id => !selected.includes(id))]);
      }
      return;
    }
    if (ties(doing)) {
      const to = doing.far ? lineAt(doing, x, y) : null;
      if (!to) {
        tie(null);
        return;
      }
      if (doing.kind === 'join') {
        /* the line shows as it will be until the document holds it; one that was not written is gone. The pointer
           is over the shape the line ends on */
        tie(null);
        hover(to.on);
        const added = addLine({ objects: shown }, doing.from, to.line.to, line ?? {});
        const made = added.doc.objects[added.doc.objects.length - 1];
        if (!added.ids.length || made?.type !== 'line') return;
        const gone = (): void => wait(list => list.filter(one => one !== made));
        wait(list => [...list, made]);
        joined(doing.from, to.line.to, line ?? {}, made.id).then(written => {
          if (!written) gone();
        }, gone);
        return;
      }
      const { id } = doing.line;
      const { which } = doing.kind === 'end' ? doing : { which: 'to' as const };
      const [end, bend] = [to.line[which], to.line.bend];
      tie({ line: to.line, until: objects });
      const undone = (): void => tie(null);
      did(doing.kind === 'end' ? 'reconnect' : 'bend', [id], drawing =>
        doing.kind === 'end' ? setEnd(drawing, id, which, end) : setBend(drawing, id, bend),
      ).then(written => {
        if (!written) undone();
      }, undone);
      return;
    }
    if (!doing.far) {
      if (doing.kind === 'move') select(doing.on ? [doing.on] : []);
      return;
    }
    const { what, by } = changeOf(doing, x, y, event.shiftKey);
    lifting(now => now && { ...now, until: objects });
    const back = (): void => {
      placing.current = '';
      lifting(null);
    };
    did(what, doing.ids, by).then(written => {
      if (!written) back();
    }, back);
  };

  /* the pointers that are down start anew from where the surface is whenever one comes or goes */
  const restart = (pointers: Pointers): void => {
    gesture.current = pointers.size ? { from: at.current, began: new Map(pointers), now: pointers } : null;
    pan(pointers.size > 0);
  };
  const press = (event: PointerEvent): void => {
    /* the left and the middle button of a mouse, a finger and the tip of a pen */
    if (event.button > 1) return;
    event.preventDefault();
    const surface = event.currentTarget as SVGSVGElement;
    surface.focus();
    try {
      surface.setPointerCapture(event.pointerId);
    } catch {
      /* a pointer the browser does not know is followed for as long as it is over the surface */
    }
    const box = surface.getBoundingClientRect();
    const where = { x: event.clientX - box.left, y: event.clientY - box.top };
    /* a second pointer while a stroke is drawn, or while what is selected is moved: that is given up, and the two
       zoom and move the surface */
    const drawing = pen.current;
    const doing = acting.current;
    if (drawing || doing) {
      if (drawing) giveUp();
      else letGo();
      restart(
        new Map([
          [(drawing ?? doing!).pointer, (drawing ?? doing!).at],
          [event.pointerId, where],
        ]),
      );
      return;
    }
    const alone = !gesture.current?.now.size && event.button === 0;
    if (alone && draws) {
      pen.current = {
        pointer: event.pointerId,
        points: onPlane(where.x, where.y),
        times: [event.timeStamp],
        at: where,
      };
      follow();
      return;
    }
    if (alone && joins) {
      const [x, y] = onPlane(where.x, where.y);
      const from = endOn(shown, x, y, SNAP / at.current.k);
      acting.current = { pointer: event.pointerId, x, y, at: where, far: false, kind: 'join', from };
      return;
    }
    const selects = alone && way === SELECT && !space;
    if (selects && take(event, where)) return;
    clicked.current = selects
      ? { pointer: event.pointerId, ...where, adds: !locked && (event.ctrlKey || event.metaKey) }
      : null;
    const pointers: Pointers = new Map(gesture.current?.now);
    pointers.set(event.pointerId, where);
    restart(pointers);
  };
  const move = (event: PointerEvent): void => {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    const drawing = pen.current;
    if (drawing?.pointer === event.pointerId) {
      /* every place the browser has for the pointer since the last one it told, so a fast line is no polygon */
      const between = event.getCoalescedEvents?.() ?? [];
      for (const one of between.length ? between : [event]) {
        drawing.at = { x: one.clientX - box.left, y: one.clientY - box.top };
        drawing.points.push(...onPlane(drawing.at.x, drawing.at.y));
        drawing.times.push(one.timeStamp);
      }
      follow();
      return;
    }
    const doing = acting.current;
    if (doing?.pointer === event.pointerId) {
      goOn(doing, event, { x: event.clientX - box.left, y: event.clientY - box.top });
      return;
    }
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) {
      /* with a line as the way, the shape under a pointer that is not down shows where a line would start */
      if (joins && !going && !event.buttons) {
        const on = shapeAt(shown, ...onPlane(event.clientX - box.left, event.clientY - box.top), SNAP / at.current.k);
        if (on?.id !== over) hover(on?.id);
      }
      return;
    }
    going.now.set(event.pointerId, { x: event.clientX - box.left, y: event.clientY - box.top });
    leave(moved(going.from, going.began, going.now));
  };
  const release = (event: PointerEvent): void => {
    if (pen.current?.pointer === event.pointerId) {
      end();
      return;
    }
    const doing = acting.current;
    if (doing?.pointer === event.pointerId) {
      const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
      finish(doing, event, { x: event.clientX - box.left, y: event.clientY - box.top });
      return;
    }
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) return;
    /* a press and a release at one place with Select chosen select the object under it alone, or nothing; with Ctrl
       held the object is added or taken out */
    const click = clicked.current;
    clicked.current = null;
    const is = going.now.get(event.pointerId)!;
    if (
      click?.pointer === event.pointerId &&
      event.type === 'pointerup' &&
      Math.hypot(is.x - click.x, is.y - click.y) < CLICK
    ) {
      const [x, y] = onPlane(is.x, is.y);
      if (click.adds) toggle(x, y);
      else {
        const on = under(objects, x, y, CLICK / at.current.k)?.id;
        if (on || selected.length) select(on ? [on] : []);
      }
    }
    const pointers: Pointers = new Map(going.now);
    pointers.delete(event.pointerId);
    restart(pointers);
  };
  /* the keys of the surface, while it has the focus: a way, a size, Space to move the surface, and Escape, which gives
     up the stroke that is being drawn or the gesture on what is selected, or selects nothing. With something
     selected an arrow moves it by one unit, by ten with Shift held. The keys of the Edit menu's commands, Delete
     among them, are answered where the menu's are (ide/edits.ts) */
  const key = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const to = WAY_KEYS[event.key.toLowerCase()];
    const arrow = ARROWS[event.key];
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat && !pen.current) hold(true);
    } else if (event.key === 'Escape') {
      if (pen.current) giveUp();
      else if (acting.current) letGo();
      else if (selected.length) select([]);
    } else if (locked) return;
    else if (arrow && ids.length && way === SELECT) {
      event.preventDefault();
      const far = event.shiftKey ? NUDGE_FAR : NUDGE;
      void did('move', ids, doc => moveBy(doc, ids, arrow[0] * far, arrow[1] * far));
    } else if (to) {
      event.preventDefault();
      choose(to);
    } else if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      sized(event.key === ']' ? 1 : -1);
    }
  };

  /* What is drawn in its place, and what is drawn on the layer of the selection while it is moved. A line that is
     drawn again meanwhile is in neither: one that follows the layer, and one that shows as it would be. */
  const changing = tying?.line.id ?? '';
  const [below, above] = useMemo(() => {
    if (up) {
      const apart = (object: ScribblesObject): boolean => !!up.anew?.has(object.id);
      return [
        shown.filter(object => !up.ids.has(object.id) && !apart(object)),
        shown.filter(object => up.ids.has(object.id) && !apart(object)),
      ];
    }
    return [changing ? shown.filter(object => object.id !== changing) : shown, NOTHING];
  }, [shown, up, changing]);
  const drawing = useMemo(() => <Objects objects={below} among={all} />, [below, all]);
  const moving = useMemo(() => <Objects objects={above} among={all} />, [above, all]);
  /* the lines that follow the layer, as the change makes them now, between what is on the layer as it makes that */
  const follows = useMemo(() => {
    if (!up?.anew || !trail) return null;
    const lines = trail.filter(object => up.anew?.has(object.id));
    return <Objects objects={lines} among={overlaid(amongOf(trail), all)} />;
  }, [up, trail, all]);
  const framed =
    frame && !tying ? (
      <Framed
        frame={frame}
        ids={ids.join(' ')}
        reach={marked.length === 1 ? reachOf(marked[0] as ScribblesObject) : 0}
        zoom={now.k}
        handles={!up && !locked && way === SELECT && !lone}
      />
    ) : null;
  /* the handles of a line that is selected alone, and the anchor points of the shape an end of a line would be on */
  const ends =
    lone && !up && !tying && !locked && way === SELECT ? <Ends line={lone} among={all} zoom={now.k} /> : null;
  const anchored = tying ? tying.on : joins ? over : undefined;
  const offers = anchored === undefined ? undefined : all.get(anchored);
  /* the stroke that is being drawn shows as its pen draws; a brush as a line of its size until it is one */
  const pens = look ? PEN_LOOKS[look.pen] : null;
  const wide = look && pens ? look.size * pens.times : 0;
  return (
    <div class="tool">
      <div
        class={`sc${draws || joins ? ' draw' : way === SELECT && !space ? ' select' : ''}${panning ? ' pan' : ''}`}
        id="sc"
        data-objects={objects.length}
        data-way={way}
        data-waiting={waiting.length}
        data-selected={ids.length}
        data-lifted={up ? '' : undefined}
        data-tied={tying ? '' : undefined}
      >
        <svg
          ref={room}
          class="sc-surface"
          id="sc-surface"
          tabIndex={0}
          aria-label={`${item.name}, a drawing`}
          onPointerDown={press}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onKeyDown={key}
          onKeyUp={event => {
            if (event.key === ' ') hold(false);
          }}
          onBlur={() => hold(false)}
          onPointerLeave={() => hover(undefined)}
          onContextMenu={event => {
            /* the menu of the selection: with Select chosen an object under the pointer that is not selected is
               selected alone first, so the menu is of what the pointer is on */
            event.preventDefault();
            const box = event.currentTarget.getBoundingClientRect();
            const on =
              way === SELECT
                ? under(objects, ...onPlane(event.clientX - box.left, event.clientY - box.top), CLICK / at.current.k)
                : undefined;
            if (on && !selected.includes(on.id)) select([on.id]);
            asks(event.clientX, event.clientY);
          }}
        >
          <g id="sc-plane" transform={`translate(${said(now.x)} ${said(now.y)}) scale(${now.k})`}>
            {drawing}
            {follows ? <g id="sc-trailing">{follows}</g> : null}
            {up ? (
              <g id="sc-lifted" ref={lifted}>
                {moving}
                {framed}
              </g>
            ) : (
              framed
            )}
            {tying ? (
              <g id="sc-tied">
                <Objects objects={[tying.line]} among={all} />
              </g>
            ) : null}
            {offers?.type === 'shape' ? (
              <Anchors shape={offers as ScribblesShape} on={tying?.anchor} zoom={now.k} />
            ) : null}
            {ends}
            <path
              ref={live}
              id="sc-live"
              fill="none"
              stroke={look ? colourOf(look.colour) : 'none'}
              stroke-width={wide}
              stroke-linecap={pens?.ends ?? 'round'}
              stroke-linejoin="round"
              stroke-dasharray={look && pens ? dashesOf(look.dash, wide, pens.ends ?? 'round') : undefined}
              opacity={pens?.opacity === undefined || pens.opacity === 1 ? undefined : pens.opacity}
            />
            <rect ref={band} id="sc-band" class="sc-band" />
          </g>
        </svg>
        <ZoomBar
          id="sc"
          out={now.k > LIMITS.least ? () => zoom(1 / ZOOM_STEP) : undefined}
          into={now.k < LIMITS.most ? () => zoom(ZOOM_STEP) : undefined}
          fit={() => leave(whole())}
          says={`${Math.round(now.k * 100)}%`}
          fits="Show the whole drawing"
        />
      </div>
    </div>
  );
};
