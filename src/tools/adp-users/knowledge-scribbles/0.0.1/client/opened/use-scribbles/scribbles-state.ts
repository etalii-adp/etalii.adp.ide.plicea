/* What the page of a Scribbles canvas keeps while a person draws: the tool, the gesture and what waits to be sent. */
import {
  type DeepReadonly,
  type Item,
  type PlaneView,
  type Presence,
  REVEAL,
  type ToolHost,
  useHeldSelect,
  wheelTurn,
  zoomedAround,
} from '../../../../../../../core/client/portal/tool/kit';
import { useLinkedKeys } from '../../../../../../ide/ide-links/0.0.1/client/public';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Acting, LIMITS, NOTHING, type Pointers, type Rubbing, type Tied } from '../../opened';
import type { ScribblesDocument, ScribblesObject } from '../../../document';
import { sizedBy } from '../../../format/geometry/erased';
import type { Typed } from '../../objects';
import { measure } from '../../objects/letters';
import type { Drawn, LineLook, Look, TextLook, Whole } from '../../../format/operations/shapes';
import { addStroke } from '../../../format/operations/shapes';
import type { Eraser, Way } from '../../ways';
import { boundsWithNotes, fitted } from '../../../format/geometry';
import { smoothPath, toleranceAt, traced, widthsOf } from '../../../format/geometry/traced';
import { liveLine } from '../../live';
import type { ScribblesState } from './scribbles-kept';

/* what it is handed */
interface ScribblesStateGiven {
  readonly host: ToolHost;
  readonly item: Item;
  readonly watch: (changed: () => void) => () => void;
  readonly presence: () => Presence | null;
  readonly doc: DeepReadonly<ScribblesDocument> | null;
  readonly left: PlaneView | undefined;
  readonly way:
    | 'select'
    | 'pen'
    | 'pencil'
    | 'brush'
    | 'marker'
    | 'highlighter'
    | 'eraser'
    | 'area-eraser'
    | 'line:straight'
    | 'line:curve'
    | 'line:angled'
    | 'line:rounded'
    | 'label'
    | 'memo';
  readonly locked: boolean;
  readonly choose: ((way: string) => void) & ((way: Way) => void);
  readonly selectIn: (ids: readonly string[]) => void;
  readonly look: Whole<Pick<Look, 'pen' | 'dash' | 'size' | 'colour'>> | null;
  readonly line: Required<LineLook> | null;
  readonly eraser: Eraser | null;
  readonly writes: TextLook | null;
  readonly followOne: (id: string | null) => void;
  readonly left_: (view: PlaneView) => void;
  readonly report: (what: {
    pointer?: { x: number; y: number } | null;
    selection?: readonly string[];
    view?: { x: number; y: number; zoom: number };
    live?: string | null;
  }) => void;
  readonly selected: readonly string[];
  readonly drew: (drawn: Drawn, id: string) => Promise<boolean>;
}

/** What the page of a Scribbles canvas keeps while a person draws: the tool, the gesture and what waits to be sent. */
export function useScribblesState({
  host,
  item,
  watch,
  presence,
  doc,
  left,
  way,
  locked,
  choose,
  selectIn,
  look,
  line,
  eraser,
  writes,
  followOne,
  left_,
  report,
  selected,
  drew,
}: ScribblesStateGiven): ScribblesState {
  /* the shapes and texts that are linked with items of other documents, which show the link icon at the end of their
     top edge (ide-links) */
  const linked = useLinkedKeys(host, item);
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const together = presence();
  const sharing = useRef(false);
  sharing.current = !!together;
  const room = useRef<SVGSVGElement>(null);
  const live = useRef<SVGPathElement>(null);
  const lifted = useRef<SVGGElement>(null);
  const band = useRef<SVGRectElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  /* the objects of the document, a label as large as it measures here */
  const held = (doc?.objects ?? NOTHING) as ScribblesDocument['objects'];
  const objects = useMemo(() => sizedBy(held, measure), [held]);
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
    anew?: ReadonlySet<string> | undefined;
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
  /* the eraser that is being dragged */
  const rub = useRef<Rubbing | null>(null);
  /* What shows of an erasing: the drawing as it is without what was rubbed out, and the strokes the stroke eraser
     came over, which show faint. Once the pointer is let go it stays for as long as the document is the one the
     change was made of (until). */
  const [erasing, erase] = useState<{
    objects: ScribblesObject[];
    marks?: ReadonlySet<string> | undefined;
    until?: ScribblesDocument['objects'];
  } | null>(null);
  /* The text that is typed in place (FR-034): the object it is the text of, as it is drawn meanwhile, which for a
     label or a memo that is new is one the document does not hold and is written with the look it was started with;
     and what the element that is typed in is told. */
  const [typing, type] = useState<{ object: ScribblesObject; fresh?: TextLook | undefined; typed: Typed } | null>(null);
  /* Shift held while the pointer is over the drawing chooses Select for as long as it is held, as on every canvas
     (portal/tool/kit/controls/select.ts); a gesture that is going on when Shift is let go ends first */
  const shift = useHeldSelect(() => ({
    way,
    locked: !!locked || !!typing,
    busy: Boolean(pen.current ?? rub.current ?? acting.current),
    choose: to => {
      choose(to as Way);
    },
  }));
  /* what is selected from here on; while Shift chose Select, whether that is something is remembered */
  const select = (ids: readonly string[]): void => {
    shift.picked(ids.length > 0);
    selectIn(ids);
  };
  /* What an object says since it was typed anew, or that it is gone since it says nothing, for as long as the
     document is the one the change was made of (until): the document that holds the change draws it. */
  const [retold, retell] = useState<{
    id: string;
    object: ScribblesObject | null;
    until: ScribblesDocument['objects'];
  } | null>(null);
  /* where the pointer is on the page's surface, while it is over it: the circle of an eraser is there */
  const spot = useRef<{ x: number; y: number } | null>(null);
  /* a pen draws, a line is drawn and an eraser erases where the document can be changed and Space is not held */
  const draws = !!look && !locked && !space;
  const joins = !!line && !locked && !space;
  const erases = !!eraser && !locked && !space;
  /* a label or a memo is typed where one is the way */
  const types = !!writes && !locked && !space;
  const size = (): { width: number; height: number } => {
    const box = room.current?.getBoundingClientRect();
    return { width: box?.width ?? 0, height: box?.height ?? 0 };
  };
  const whole = (): PlaneView => fitted(boundsWithNotes(objects, doc?.notes), size(), LIMITS);
  /* shows the surface as a person zoomed or moved it, and keeps that for the document */
  const leave = (to: PlaneView): void => {
    if (together?.following) {
      followOne(null);
    }
    left_(to);
    show(to);
  };
  const zoom = (factor: number, x?: number, y?: number): void => {
    const { width, height } = size();
    leave(zoomedAround(at.current, factor, x ?? width / 2, y ?? height / 2, LIMITS));
  };
  useLayoutEffect(() => {
    if (!view) {
      show(whole());
    }
  }, []);
  /* the wheel is listened to by hand: a page may only keep the wheel from scrolling in a listener that says
     so, and what the notes lie on is over the surface, in the same room */
  useEffect(() => {
    const surface = room.current?.parentElement;
    if (!surface) {
      return;
    }
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      const turn = wheelTurn(event);
      if (turn.does === 'move') {
        const was = at.current;
        leave({ ...was, x: was.x + turn.dx, y: was.y + turn.dy });
        return;
      }
      const box = surface.getBoundingClientRect();
      zoom(turn.factor, event.clientX - box.left, event.clientY - box.top);
    };
    surface.addEventListener('wheel', wheel, { passive: false });
    return () => {
      surface.removeEventListener('wheel', wheel);
    };
  }, []);
  /* an object that is to be brought into view (REVEAL, as Link opens the drawing for one): the drawing is moved so that
     its middle is in the middle of the room, where it is not in the middle half of it already */
  useEffect(() => {
    const surface = room.current;
    if (!surface) {
      return;
    }
    const reveal = (event: Event): void => {
      event.preventDefault();
      const box = surface.getBoundingClientRect();
      const on = (event.target as Element).getBoundingClientRect();
      const inMiddle =
        on.left >= box.left + box.width / 4 &&
        on.right <= box.right - box.width / 4 &&
        on.top >= box.top + box.height / 4 &&
        on.bottom <= box.bottom - box.height / 4;
      if (inMiddle) {
        return;
      }
      const was = at.current;
      leave({
        ...was,
        x: was.x + box.left + box.width / 2 - (on.left + on.width / 2),
        y: was.y + box.top + box.height / 2 - (on.top + on.height / 2),
      });
    };
    surface.addEventListener(REVEAL, reveal);
    return () => {
      surface.removeEventListener(REVEAL, reveal);
    };
  }, []);
  const now = view ?? { x: 0, y: 0, k: 1 };
  at.current = now;
  /* following another: its view is taken, its middle in the middle and at its zoom (FR-027) */
  const followed = together?.following?.view;
  useLayoutEffect(() => {
    if (!followed) {
      return;
    }
    const { width, height } = size();
    show({ x: width / 2 - followed.x * followed.zoom, y: height / 2 - followed.y * followed.zoom, k: followed.zoom });
  }, [followed?.x, followed?.y, followed?.zoom]);
  /* where this page's view is, and what it has selected, while the drawing is shared */
  useEffect(() => {
    if (!together) {
      return;
    }
    const { width, height } = size();
    report({ view: { x: (width / 2 - now.x) / now.k, y: (height / 2 - now.y) / now.k, zoom: now.k } });
  }, [!!together, now.x, now.y, now.k]);
  useEffect(() => {
    if (together) {
      report({ selection: selected });
    }
  }, [!!together, selected.join(' ')]);
  /* shows the stroke that is being drawn as far as it is, without drawing anything else again */
  const follow = (): void => {
    live.current?.setAttribute('d', pen.current ? smoothPath(pen.current.points) : '');
    /* the others see the stroke grow while it is drawn (FR-015) */
    if (sharing.current) {
      report({
        live: liveLine(
          pen.current && look
            ? addStroke({ objects: [] }, { ...look, points: pen.current.points }).objects[0]
            : undefined,
        ),
      });
    }
  };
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
    if (!drawing || !look) {
      return;
    }
    const { points, times } = drawing;
    const wide = look.pen === 'brush' ? widthsOf(points, times, at.current.k) : undefined;
    const drawn: Drawn = { ...look, ...traced(points, toleranceAt(at.current.k), wide) };
    const made = addStroke({ objects: [...objects, ...waiting] }, drawn).objects[objects.length + waiting.length];
    if (made?.type !== 'stroke') {
      return;
    }
    const gone = (): void => {
      wait(list => list.filter(one => one !== made));
    };
    wait(list => [...list, made]);
    drew(drawn, made.id).then(written => {
      if (!written) {
        gone();
      }
    }, gone);
  };
  /* what ends a stroke is the stroke as it is drawn now, whenever it is asked for, and so is what ends an erasing */
  const ending = useRef(end);
  ending.current = end;
  const wiping = useRef<() => void>(() => undefined);
  return {
    pen,
    ending,
    rub,
    wiping,
    hold,
    waiting,
    objects,
    wait,
    retold,
    retell,
    lift,
    lifting,
    lifted,
    placing,
    band,
    acting,
    tie,
    tied,
    erasing,
    erase,
    at,
    spot,
    ring,
    select,
    type,
    typing,
    room,
    held,
    trailing,
    trailed,
    hover,
    gesture,
    pan,
    giveUp,
    erases,
    draws,
    follow,
    joins,
    types,
    space,
    clicked,
    over,
    leave,
    shift,
    end,
    linked,
    together,
    live,
    panning,
    trail,
    whole,
    zoom,
    now,
  };
}
