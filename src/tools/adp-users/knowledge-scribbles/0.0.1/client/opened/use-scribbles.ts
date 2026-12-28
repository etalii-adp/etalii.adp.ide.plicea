/* What the canvas of Scribbles does: drawing, choosing, moving, sizing, typing and erasing. */
import {
  GESTURES,
  type KeyScope,
  type PlaneView,
  REVEAL,
  type Shown,
  type ToolHost,
  addsToSelection,
  joined as besides,
  menuAfterPress,
  moveButton,
  toggled,
  useHeldSelect,
  wheelTurn,
  zoomedAround,
} from '../../../../../../core/client/portal/tool/kit';
import type { ScribblesDocument, ScribblesObject, ScribblesText } from '../../document';
import type { Left, Pens, Selects, Texts, Together } from './view-with';
import {
  ARROWS,
  type Acting,
  CLICK,
  type DrawnScribbles,
  LIMITS,
  MEMO_BOX,
  MEMO_LEAST,
  NOTHING,
  NUDGE,
  NUDGE_FAR,
  type Pointers,
  type Rubbing,
  SNAP,
  type Tied,
  type Tying,
  type Writing,
  begins,
  changeOf,
  erasedBy,
  moved,
  ties,
} from '../opened';
import { useLinkedKeys } from '../../../../../ide/ide-links/0.0.1/client/public';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { rubbed, sizedBy } from '../geometry/erased';
import { type Typed, measure } from '../objects';
import { type Added, type Drawn, type TextLook, addStroke } from '../operations/shapes';
import { MEMO, SELECT, WAY_KEYS, type Way } from '../ways';
import { amongOf, boundsOf, endAt, endOn, fitted, shapeAt, under } from '../geometry';
import { PEN_LOOKS, said, smoothPath, tenth, toleranceAt, traced, widthsOf } from '../geometry/traced';
import { liveLine } from '../live';
import { type Handle, drawnAnew, frameOf, inFrame, touched } from '../geometry/touched';
import { addLabel, addMemo, eraseArea, move as moveBy, setText } from '../operations/move-and-erase';
import { addLine, setBend, setEnd } from '../operations/looks-and-lines';
import { coalescedOf } from './words-of-scribbles';
import { nth, present } from '../../../../../../core/platform/present';
import { ignored } from '../../../../../../core/log';

/* what Scribbles shows and what its events do, worked out before it is drawn */
export function useScribbles({
  host,
  item,
  doc,
  up: higher,
  left,
  leave: left_,
  locked,
  way,
  look,
  line,
  eraser,
  drew,
  joined,
  erased,
  choose,
  size: sized,
  selected,
  select: selectIn,
  did,
  asks,
  writes,
  wrote,
  reworded,
  presence,
  watch,
  report,
  followOne,
}: Shown<ScribblesDocument> & Left & Pens & Selects & Texts & Together & { host: ToolHost }): DrawnScribbles {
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
  const whole = (): PlaneView => fitted(boundsOf(objects), size(), LIMITS);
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
  /* the wheel is listened to by hand: a page may only keep the wheel from scrolling in a listener that says so */
  useEffect(() => {
    const surface = room.current;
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
  /* a stroke and an erasing end where they are when the window loses the focus, and when the document is left */
  useEffect(() => {
    const lost = (): void => {
      if (pen.current) {
        ending.current();
      }
      if (rub.current) {
        wiping.current();
      }
      hold(false);
    };
    addEventListener('blur', lost);
    return () => {
      removeEventListener('blur', lost);
      if (pen.current) {
        ending.current();
      }
      if (rub.current) {
        wiping.current();
      }
    };
  }, []);
  /* a stroke or a line the document holds by now is shown from the document */
  useEffect(() => {
    if (!waiting.length) {
      return;
    }
    const held = new Set(objects.map(object => object.id));
    if (waiting.some(one => held.has(one.id))) {
      wait(list => list.filter(one => !held.has(one.id)));
    }
  }, [objects]);
  /* what an object says since it was typed anew, until the document says it */
  const saying = retold?.until === objects ? retold : null;
  useEffect(() => {
    if (retold && retold.until !== objects) {
      retell(null);
    }
  }, [objects, retold]);
  /* the objects as they are now: the one that was typed anew as it says since */
  const current = useMemo(() => {
    if (!saying) {
      return objects;
    }
    const { id, object } = saying;
    return object ? objects.map(one => (one.id === id ? object : one)) : objects.filter(one => one.id !== id);
  }, [objects, saying]);
  /* what is selected, as the objects of it the document holds, in the document's order, and their frame */
  const chosen = selected.join(' ');
  const marked = useMemo(() => {
    if (!selected.length) {
      return NOTHING;
    }
    const has = new Set(selected);
    return current.filter(object => has.has(object.id));
  }, [current, chosen]);
  const ids = useMemo(() => marked.map(object => object.id), [marked]);
  /* a line that is selected alone: it has handles of its own */
  const [only, ...others] = marked;
  const lone = only?.type === 'line' && !others.length ? only : null;
  /* the layer there is now: none once the document is another than the one its change was made of */
  const up = lift && (!lift.until || lift.until === objects) ? lift : null;
  useEffect(() => {
    if (lift?.until && lift.until !== objects) {
      lifting(null);
    }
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
    if (!drawn) {
      return;
    }
    const [x, y, width, height] = to ?? [0, 0, 0, 0];
    for (const [name, value] of Object.entries({ x, y, width, height })) {
      drawn.setAttribute(name, said(value));
    }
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
    if (!waiting.length) {
      return current;
    }
    const has = new Set(current.map(object => object.id));
    const still = waiting.filter(one => !has.has(one.id));
    return still.length ? [...current, ...sizedBy(still, measure)] : current;
  }, [current, waiting]);
  /* what an end of a line may be on: everything that is drawn, by its id */
  const all = useMemo(() => amongOf(shown), [shown]);
  /* the frame of what is selected: a line where its route is now */
  const frame = useMemo(() => frameOf(marked, all), [marked, all]);
  /* the line that shows as it would be now: none once the document is another than the one its change was made of */
  const tying = tied && (!tied.until || tied.until === objects) ? tied : null;
  useEffect(() => {
    if (tied?.until && tied.until !== objects) {
      tie(null);
    }
  }, [objects, tied]);
  /* what shows of an erasing now: nothing once the document is another than the one its change was made of */
  const wiped = erasing && (!erasing.until || erasing.until === objects) ? erasing : null;
  useEffect(() => {
    if (erasing?.until && erasing.until !== objects) {
      erase(null);
    }
  }, [objects, erasing]);
  /* a place of the page's surface as a place of the drawing */
  const onPlane = (x: number, y: number): [number, number] => [
    (x - at.current.x) / at.current.k,
    (y - at.current.y) / at.current.k,
  ];
  /* puts the circle of the eraser where the pointer is, or out of sight where it is over the surface no more, without
     drawing anything again */
  const ringAt = (where: { x: number; y: number } | null): void => {
    spot.current = where;
    const circle = ring.current;
    if (!circle) {
      return;
    }
    if (!where) {
      circle.setAttribute('display', 'none');
      return;
    }
    const [x, y] = onPlane(where.x, where.y);
    circle.setAttribute('cx', said(x));
    circle.setAttribute('cy', said(y));
    circle.removeAttribute('display');
  };
  /* The eraser goes on to a place of the page's surface (FR-025, FR-026): its circle is dragged there from where it
     was, as large as it is now, and takes what it comes over on the way of what was left. A press takes what is under
     the circle where it stands. Only what changes is drawn again. */
  const rubTo = (doing: Rubbing, where: { x: number; y: number }, first = false): boolean => {
    if (!eraser) {
      return false;
    }
    const radius = eraser.size / 2 / at.current.k;
    const to = onPlane(where.x, where.y);
    const run = nth(doing.runs, doing.runs.length - 1);
    const from = first ? to : (run.path.slice(-2) as [number, number]);
    doing.at = where;
    if (first) {
      run.path.push(...to);
    } else if (run.radius === radius) {
      run.path.push(...to);
    } else {
      doing.runs.push({ path: [...from, ...to], radius });
    }
    const stretch = first ? to : [...from, ...to];
    if (eraser.whole) {
      const before = doing.marks.size;
      for (const object of doing.left) {
        if (object.type === 'stroke' && !doing.marks.has(object.id) && rubbed(object, stretch, radius)) {
          doing.marks.add(object.id);
        }
      }
      if (doing.marks.size === before) {
        return false;
      }
    } else {
      const left = eraseArea({ objects: doing.left }, stretch, radius).objects;
      if (left === doing.left) {
        return false;
      }
      doing.left = left;
    }
    doing.took = true;
    return true;
  };
  /* shows what the eraser that is dragged took so far */
  const showRubbed = (doing: Rubbing): void => {
    erase({ objects: doing.left, marks: doing.marks.size ? new Set(doing.marks) : undefined });
  };
  /* the erasing that was being done is none: the drawing is as it was */
  const giveUpRub = (): void => {
    rub.current = null;
    erase(null);
  };
  /* The erasing ends where it is: what one drag took is one command, during which the drawing shows without it until
     the document holds the change. A drag that took nothing writes nothing. */
  const endRub = (): void => {
    const doing = rub.current;
    rub.current = null;
    if (!doing || !eraser) {
      erase(null);
      return;
    }
    if (!doing.took) {
      erase(null);
      return;
    }
    const left = eraser.whole ? doing.left.filter(object => !doing.marks.has(object.id)) : doing.left;
    erase({ objects: left, until: objects });
    const back = (): void => {
      erase(null);
    };
    erased(erasedBy(eraser.whole, doing.runs)).then(written => {
      if (!written) {
        back();
      }
    }, back);
  };
  wiping.current = endRub;
  /* An object is typed into where it is drawn, with the caret at a place of the page or at the end of what it says;
     with the look a label or a memo that is new is written with, it is one the document does not hold yet. An object
     of the document is selected alone meanwhile, so the Properties show how what it says is written. */
  const leaving = useRef<(text: string, nowhere: boolean) => void>(() => undefined);
  const typeInto = (object: ScribblesObject, at?: { x: number; y: number }, fresh?: TextLook): void => {
    if (!fresh && (selected.length !== 1 || selected[0] !== object.id)) {
      select([object.id]);
    }
    type({
      object,
      fresh,
      typed: {
        id: object.id,
        at,
        done: (text, nowhere) => {
          leaving.current(text, nowhere);
        },
      },
    });
  };
  /* A label that is new, where the surface was clicked: the middle of its first line is there. A memo that is new, in
     the box that was drawn, or as large as one is on the screen where the surface was only clicked. Both say nothing
     yet, are written as the way writes, and have an id no object that shows has. */
  const begin = (doing: Writing, x: number, y: number): void => {
    if (!writes) {
      return;
    }
    const among = { objects: shown };
    let added: Added;
    if (doing.kind === 'label') {
      added = addLabel(among, [x, y], '-', writes);
    } else {
      const k = at.current.k;
      const drawn = Math.abs(x - doing.x) >= MEMO_LEAST / k && Math.abs(y - doing.y) >= MEMO_LEAST / k;
      const box = drawn
        ? {
            x: Math.min(x, doing.x),
            y: Math.min(y, doing.y),
            width: Math.abs(x - doing.x),
            height: Math.abs(y - doing.y),
          }
        : { x: doing.x, y: doing.y, width: MEMO_BOX[0] / k, height: MEMO_BOX[1] / k };
      added = addMemo(among, box, '-', writes);
    }
    const made = added.doc.objects[added.doc.objects.length - 1];
    if (!added.ids.length || made?.type !== 'text') {
      return;
    }
    const empty: ScribblesText = { ...made, text: '' };
    if (doing.kind === 'label') {
      empty.y = tenth(empty.y - measure(empty)[1] / 2);
    }
    typeInto(empty, undefined, writes);
  };
  /* The text that was typed is left (FR-034): what it says then is one command, and nothing where it says what it
     said. A label or a memo that is new is added, and shows as it will be until the document holds it; one that says
     nothing is none. An object that was typed into says what was typed from here on, and a label or a memo that says
     nothing is gone. The surface has the focus again where it went nowhere, so the keys are its own. */
  leaving.current = (text, nowhere) => {
    const was = typing;
    if (!was) {
      return;
    }
    type(null);
    if (nowhere) {
      room.current?.focus({ preventScroll: true });
    }
    const { object, fresh } = was;
    if (fresh) {
      if (object.type !== 'text') {
        return;
      }
      const memo = object.form === 'memo';
      const by = (drawing: ScribblesDocument, make: () => string): Added =>
        memo
          ? addMemo(
              drawing,
              { x: object.x, y: object.y, width: object.width ?? 0, height: object.height ?? 0 },
              text,
              fresh,
              make,
              measure,
            )
          : addLabel(drawing, [object.x, object.y], text, fresh, make);
      const added = by({ objects: shown }, () => object.id);
      const made = added.doc.objects[added.doc.objects.length - 1];
      if (!added.ids.length || !made) {
        return;
      }
      const gone = (): void => {
        wait(list => list.filter(one => one !== made));
      };
      wait(list => [...list, made]);
      wrote(memo, made.id, by).then(written => {
        if (!written) {
          gone();
        }
      }, gone);
      return;
    }
    const { id } = object;
    const before = { objects: held };
    const after = setText(before, id, text, measure);
    if (after === before) {
      return;
    }
    const now = after.objects.find(one => one.id === id);
    retell({ id, object: now ? nth(sizedBy([now], measure), 0) : null, until: objects });
    const back = (): void => {
      retell(null);
    };
    /* it says nothing now where it is gone, or is a shape or a line that carries no text any more */
    const emptied = !now || (now.type !== 'stroke' && !now.text);
    reworded(id, emptied, drawing => setText(drawing, id, text, measure)).then(written => {
      if (!written) {
        back();
      }
    }, back);
  };
  /* A press with Select chosen takes what is selected, where it is on it (FR-028, FR-029): a handle of the frame
     scales or turns; with Shift held a frame is drawn, or the object is added or taken out by a click; an object is
     selected alone, unless it is selected already, and is moved with the selection; a place within the frame moves
     the selection; and the empty surface draws a frame that selects what it touches, or a click there selects
     nothing. A document that cannot be changed is selected in and nothing more. Answers whether the press is taken:
     one that is not, with Ctrl held or on a document that cannot be changed, is a click or moves the surface. Space,
     the middle button and two fingers move the surface with Select chosen as well. */
  const take = (event: PointerEvent, where: { x: number; y: number }): boolean => {
    const [x, y] = onPlane(where.x, where.y);
    const began = { pointer: event.pointerId, x, y, at: where, far: false };
    const handle = (event.target instanceof Element ? event.target : null)
      ?.closest('[data-handle]')
      ?.getAttribute('data-handle');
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
      acting.current = { ...began, kind: 'band', adds: addsToSelection(event) };
      return true;
    }
    if (locked || ((event.ctrlKey || event.metaKey) && addsToSelection(event))) {
      return false;
    }
    const slack = CLICK / at.current.k;
    const on = under(current, x, y, slack);
    const within = !!frame && inFrame(frame, x, y, slack);
    if (!on && !within) {
      /* where a left drag moves the canvas, a drag from the empty surface moves it and a click there selects nothing */
      if (GESTURES.leftDrag === 'move') {
        return false;
      }
      acting.current = { ...began, kind: 'band', adds: false };
      return true;
    }
    if (on) {
      const among = selected.includes(on.id);
      if (!among) {
        select([on.id]);
      }
      acting.current = { ...began, kind: 'move', ids: among ? ids : [on.id], on: on.id };
      return true;
    }
    if (within) {
      acting.current = { ...began, kind: 'move', ids, on: '' };
      return true;
    }
    return false;
  };
  /* the object under a place is added to what is selected, or taken out of it */
  const toggle = (x: number, y: number): void => {
    const on = under(current, x, y, CLICK / at.current.k);
    if (on) {
      select(toggled(selected, on.id));
    }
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
    if (doing.kind === 'end') {
      return { line: { ...doing.line, [doing.which]: end }, ...on };
    }
    return line ? { line: { id: '', type: 'line', order: 0, ...line, from: doing.from, to: end }, ...on } : null;
  };
  /* the gesture on what is selected goes on to where the pointer is: the layer of the selection is placed there, the
     frame that is drawn reaches there, or the line shows as it would be */
  const goOn = (doing: Acting, event: PointerEvent, where: { x: number; y: number }): void => {
    if (!doing.far && Math.hypot(where.x - doing.at.x, where.y - doing.at.y) < CLICK) {
      return;
    }
    const [x, y] = onPlane(where.x, where.y);
    if (doing.kind === 'band' || doing.kind === 'memo') {
      doing.far = true;
      stretch([Math.min(x, doing.x), Math.min(y, doing.y), Math.abs(x - doing.x), Math.abs(y - doing.y)]);
      return;
    }
    if (doing.kind === 'label') {
      doing.far = true;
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
    if (along) {
      trailed(change.by({ objects: [...along.with, ...along.lines] }).objects);
    }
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
    if (begins(doing)) {
      /* a click on a label or a memo types into that; anywhere else a label starts where it was clicked, and a memo
         in the box that was drawn. A label that was dragged from is none. */
      stretch();
      const on = doing.far ? undefined : under(current, x, y, CLICK / at.current.k);
      if (on?.type === 'text') {
        typeInto(on, { x: event.clientX, y: event.clientY });
      } else if (doing.kind === 'memo' || !doing.far) {
        begin(doing, x, y);
      }
      return;
    }
    if (doing.kind === 'band') {
      stretch();
      if (!doing.far) {
        if (doing.adds) {
          toggle(x, y);
        } else if (selected.length) {
          select([]);
        }
      } else {
        const within = touched(current, {
          x: Math.min(x, doing.x),
          y: Math.min(y, doing.y),
          width: Math.abs(x - doing.x),
          height: Math.abs(y - doing.y),
        }).map(object => object.id);
        if (!doing.adds) {
          select(within);
        } else if (within.length) {
          select(besides(selected, within));
        }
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
        if (!added.ids.length || made?.type !== 'line') {
          return;
        }
        const gone = (): void => {
          wait(list => list.filter(one => one !== made));
        };
        wait(list => [...list, made]);
        joined(doing.from, to.line.to, line ?? {}, made.id).then(written => {
          if (!written) {
            gone();
          }
        }, gone);
        return;
      }
      const { id } = doing.line;
      const { which } = doing.kind === 'end' ? doing : { which: 'to' as const };
      const [end, bend] = [to.line[which], to.line.bend];
      tie({ line: to.line, until: objects });
      const undone = (): void => {
        tie(null);
      };
      did(doing.kind === 'end' ? 'reconnect' : 'bend', [id], drawing =>
        doing.kind === 'end' ? setEnd(drawing, id, which, end) : setBend(drawing, id, bend),
      ).then(written => {
        if (!written) {
          undone();
        }
      }, undone);
      return;
    }
    if (!doing.far) {
      if (doing.kind === 'move') {
        select(doing.on ? [doing.on] : []);
      }
      return;
    }
    const { what, by } = changeOf(doing, x, y, event.shiftKey);
    lifting(now => now && { ...now, until: objects });
    const back = (): void => {
      placing.current = '';
      lifting(null);
    };
    did(what, doing.ids, by).then(written => {
      if (!written) {
        back();
      }
    }, back);
  };
  /* the pointers that are down start anew from where the surface is whenever one comes or goes */
  const restart = (pointers: Pointers): void => {
    gesture.current = pointers.size ? { from: at.current, began: new Map(pointers), now: pointers } : null;
    pan(pointers.size > 0);
  };
  const press = (event: PointerEvent): void => {
    /* the left button of a mouse and the one that moves the canvas, a finger and the tip of a pen */
    const moves = event.button !== 0 && event.button === moveButton();
    if (event.button !== 0 && !moves) {
      return;
    }
    event.preventDefault();
    if (moves) {
      const done = menuAfterPress(event);
      const from = { x: event.clientX, y: event.clientY };
      let far = false;
      const went = (moved: PointerEvent): void => {
        if (
          moved.pointerId === event.pointerId &&
          Math.hypot(moved.clientX - from.x, moved.clientY - from.y) >= CLICK
        ) {
          far = true;
        }
      };
      const ended = (gone: PointerEvent): void => {
        if (gone.pointerId !== event.pointerId) {
          return;
        }
        removeEventListener('pointermove', went, true);
        removeEventListener('pointerup', ended, true);
        removeEventListener('pointercancel', ended, true);
        done(far);
      };
      addEventListener('pointermove', went, true);
      addEventListener('pointerup', ended, true);
      addEventListener('pointercancel', ended, true);
    }
    const surface = event.currentTarget as SVGSVGElement;
    surface.focus();
    try {
      surface.setPointerCapture(event.pointerId);
    } catch (error) {
      /* a pointer the browser does not know is followed for as long as it is over the surface */ ignored(
        'knowledge-scribbles/use-scribbles',
      )(error);
    }
    const box = surface.getBoundingClientRect();
    const where = { x: event.clientX - box.left, y: event.clientY - box.top };
    /* a press beside the text that is typed leaves it, as the surface has the focus now, and is nothing more */
    if (typing) {
      return;
    }
    /* a second pointer while a stroke is drawn, or while what is selected is moved: that is given up, and the two
       zoom and move the surface */
    const drawing = pen.current;
    const doing = acting.current;
    const rubbing = rub.current;
    const busy = drawing ?? doing ?? rubbing;
    if (busy) {
      if (drawing) {
        giveUp();
      } else if (doing) {
        letGo();
      } else {
        giveUpRub();
      }
      restart(
        new Map([
          [busy.pointer, busy.at],
          [event.pointerId, where],
        ]),
      );
      return;
    }
    const alone = !gesture.current?.now.size && event.button === 0;
    if (alone && erases) {
      const began: Rubbing = {
        pointer: event.pointerId,
        at: where,
        runs: [{ path: [], radius: eraser.size / 2 / at.current.k }],
        left: shown,
        marks: new Set(),
        took: false,
      };
      rub.current = began;
      ringAt(where);
      if (rubTo(began, where, true)) {
        showRubbed(began);
      }
      return;
    }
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
    if (alone && types) {
      const [x, y] = onPlane(where.x, where.y);
      acting.current = { pointer: event.pointerId, x, y, at: where, far: false, kind: way === MEMO ? 'memo' : 'label' };
      return;
    }
    const selects = alone && way === SELECT && !space;
    if (selects && take(event, where)) {
      return;
    }
    clicked.current = selects ? { pointer: event.pointerId, ...where, adds: !locked && addsToSelection(event) } : null;
    const pointers: Pointers = new Map(gesture.current?.now);
    pointers.set(event.pointerId, where);
    restart(pointers);
  };
  const move = (event: PointerEvent): void => {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    if (erases) {
      ringAt({ x: event.clientX - box.left, y: event.clientY - box.top });
    } else {
      spot.current = { x: event.clientX - box.left, y: event.clientY - box.top };
    }
    const rubbing = rub.current;
    if (rubbing?.pointer === event.pointerId) {
      /* every place the browser has for the pointer since the last one it told, as a pen has them */
      const between = coalescedOf(event);
      let took = false;
      for (const one of between.length ? between : [event]) {
        took = rubTo(rubbing, { x: one.clientX - box.left, y: one.clientY - box.top }) || took;
      }
      if (took) {
        showRubbed(rubbing);
      }
      return;
    }
    const drawing = pen.current;
    if (drawing?.pointer === event.pointerId) {
      /* every place the browser has for the pointer since the last one it told, so a fast line is no polygon */
      const between = coalescedOf(event);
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
        if (on?.id !== over) {
          hover(on?.id);
        }
      }
      return;
    }
    going.now.set(event.pointerId, { x: event.clientX - box.left, y: event.clientY - box.top });
    leave(moved(going.from, going.began, going.now));
  };
  const release = (event: PointerEvent): void => {
    shift.ended();
    if (pen.current?.pointer === event.pointerId) {
      end();
      return;
    }
    if (rub.current?.pointer === event.pointerId) {
      endRub();
      return;
    }
    const doing = acting.current;
    if (doing?.pointer === event.pointerId) {
      const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
      finish(doing, event, { x: event.clientX - box.left, y: event.clientY - box.top });
      return;
    }
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) {
      return;
    }
    /* a press and a release at one place with Select chosen select the object under it alone, or nothing; with Ctrl
       held the object is added or taken out */
    const click = clicked.current;
    clicked.current = null;
    const is = present(going.now.get(event.pointerId), 'going.now.get(event.pointerId)');
    if (
      click?.pointer === event.pointerId &&
      event.type === 'pointerup' &&
      Math.hypot(is.x - click.x, is.y - click.y) < CLICK
    ) {
      const [x, y] = onPlane(is.x, is.y);
      if (click.adds) {
        toggle(x, y);
      } else {
        const on = under(current, x, y, CLICK / at.current.k)?.id;
        if (on || selected.length) {
          select(on ? [on] : []);
        }
      }
    }
    const pointers: Pointers = new Map(going.now);
    pointers.delete(event.pointerId);
    restart(pointers);
  };
  /* the keys of the surface, while it has the focus: a way, a size, Space to move the surface, and Escape, which gives
     up the stroke that is being drawn or the gesture on what is selected, or selects nothing. With something
     selected an arrow moves it by one unit, by ten with Shift held. The keys of the Edit menu's commands, Delete
     among them, are answered where the menu's are (portal/ide/edits.ts); all of them where the focus is (keys.ts) */
  const keys: KeyScope = {
    keys: event => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return false;
      }
      const to = WAY_KEYS[event.key.toLowerCase()];
      const arrow = ARROWS[event.key];
      if (event.key === ' ') {
        if (!event.repeat && !pen.current) {
          hold(true);
        }
      } else if (event.key === 'Escape') {
        if (pen.current) {
          giveUp();
        } else if (rub.current) {
          giveUpRub();
        } else if (acting.current) {
          letGo();
        } else if (selected.length) {
          select([]);
        } else {
          return false;
        }
      } else if (locked) {
        return false;
      } else if (event.key === 'Enter' && way === SELECT && marked.length === 1 && nth(marked, 0).type !== 'stroke')
      /* what is selected alone and can say something is typed into, with the caret at the end of what it says */
      {
        typeInto(nth(marked, 0));
      } else if (arrow && ids.length && way === SELECT) {
        const far = event.shiftKey ? NUDGE_FAR : NUDGE;
        void did('move', ids, doc => moveBy(doc, ids, arrow[0] * far, arrow[1] * far));
      } else if (to) {
        choose(to);
      } else if (event.key === '[' || event.key === ']') {
        sized(event.key === ']' ? 1 : -1);
      } else {
        return false;
      }
      return true;
    },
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
    if (wiped) {
      return [wiped.objects, NOTHING];
    }
    return [changing ? shown.filter(object => object.id !== changing) : shown, NOTHING];
  }, [shown, up, changing, wiped]);
  /* the object that is typed into is drawn as the element the browser edits; one that is new is drawn over all */
  const into = typing && !typing.fresh ? typing.typed : undefined;
  const anchored = tying ? tying.on : joins ? over : undefined;
  const offers = anchored === undefined ? undefined : all.get(anchored);
  /* the strokes the stroke eraser came over show faint until it is let go; they keep their place among the others */
  const faint = wiped?.marks?.size
    ? [...wiped.marks].map(id => `#sc-plane [data-el="${CSS.escape(id)}"]`).join(',') + '{opacity:0.25}'
    : '';
  /* the circle of the eraser, where the pointer is: as large on the screen at every zoom */
  const [ringX, ringY] = spot.current ? onPlane(spot.current.x, spot.current.y) : [0, 0];
  /* the stroke that is being drawn shows as its pen draws; a brush as a line of its size until it is one */
  const pens = look ? PEN_LOOKS[look.pen] : null;
  const wide = look && pens ? look.size * pens.times : 0;
  return {
    host,
    item,
    higher,
    locked,
    way,
    look,
    eraser,
    selected,
    asks,
    report,
    followOne,
    linked,
    together,
    room,
    live,
    lifted,
    band,
    ring,
    objects,
    panning,
    space,
    hold,
    waiting,
    at,
    trail,
    hover,
    typing,
    shift,
    select,
    spot,
    draws,
    joins,
    erases,
    types,
    whole,
    leave,
    zoom,
    now,
    current,
    marked,
    ids,
    lone,
    up,
    all,
    frame,
    tying,
    wiped,
    onPlane,
    ringAt,
    typeInto,
    press,
    move,
    release,
    keys,
    below,
    above,
    into,
    offers,
    faint,
    ringX,
    ringY,
    pens,
    wide,
  };
}
