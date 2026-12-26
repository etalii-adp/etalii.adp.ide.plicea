import type { RefObject } from 'preact';
import type { Tick } from './layout';
import type { ToolHost, Item, HeldSelect, Collaborator, KeyScope } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import {
  type Shown,
  removes,
  typed,
  toolBy,
  type DeepReadonly,
  type PropRow,
  type PropSheet,
  type Sheets,
  type Tool,
  type MenuEntry,
  type Presence,
  type Doing,
  relationWays,
  type Point,
  useZoom,
  placeOver,
  useLive,
  RELATION,
  useHeldSelect,
  selectingOf,
  showMiddle,
  middleOf,
  onPlane,
  take,
  follow,
  still,
  thingAt,
  addsToSelection,
} from '../../../../../core/client/common/tool/kit';
import { h, type VNode } from 'preact';
import type { TimelineDocument, TimelineElement } from '../document';
import {
  addElement,
  connectionAt,
  connectionKey,
  connectionsOf,
  elementAt,
  elementKey,
  LASTS,
  placeOfId,
  removeAll,
  shownLabel,
  whyNotBegin,
  whyNotEnd,
  type Finding,
  moveBy,
  idOfKey,
  keyOfId,
  findingsOf,
  NOTHING_TO_ARRANGE,
  arrange,
  SELF,
  relate,
  addRelated,
  resize,
} from './operations';
import { placeAt, type Placed, type Laid, ticks, laidOut, GRID, placed } from './layout';
import { DAY, lasting, readTime, today, timeName, textLike, hasClock } from './times';
import { useRef, useLayoutEffect, useState, useEffect } from 'preact/hooks';
import { $ } from '../../../../../core/client/common/tool/kit';
import { addAfter } from './operations';
import { addBelow } from './operations';
import { KEYS, canvasKeys } from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';

/* every element and connection, as Select All selects them */
const everything = (doc: DeepReadonly<TimelineDocument>): string[] => [
  ...doc.elements.map((_, at) => elementKey(at)),
  ...(doc.connections ?? []).map((_, at) => connectionKey(at)),
];

/* the sheet of a connection: its label, and the elements it joins, which are changed on the canvas */
function connectionSheet(
  doc: DeepReadonly<TimelineDocument>,
  at: number,
  { change, locked }: Sheets<TimelineDocument>,
): PropSheet {
  const one = present(doc.connections, 'doc.connections')[at];
  const named = (id: string): string => {
    const place = placeOfId(doc, id);
    return place < 0 ? `${id} (no element)` : shownLabel(doc.elements[place]);
  };
  return {
    icon: 'relation',
    title: one.label || `${named(one.from)} to ${named(one.to)}`,
    subtitle: 'Relation',
    groups: [
      [
        'Relation',
        [
          [
            'Label',
            typed(
              one.label ?? '',
              label =>
                void change(doc => {
                  const found = doc.connections?.[at];
                  if (!found) {
                    return;
                  }
                  if (label.trim()) {
                    found.label = label.trim();
                  } else {
                    delete found.label;
                  }
                }),
              locked,
            ),
          ],
          ['From', named(one.from)],
          ['To', named(one.to)],
        ],
      ],
      removes('relation', () => void change(doc => removeAll(doc, [connectionKey(at)]), ''), locked),
    ],
  };
}

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  Timeline,
}: {
  Timeline: (props: Shown<TimelineDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<TimelineDocument>({
      View: shown =>
        Timeline({
          ...shown,
          together: {
            offer: () => host.collaboration.offer(shown.item),
            presence: () => host.collaboration.presence(shown.item),
            watch: changed => host.collaboration.watch(shown.item, changed),
            report: what => {
              host.collaboration.report(shown.item, what);
            },
            follow: id => {
              host.collaboration.follow(shown.item, id);
            },
          },
        }),
      empty: () => ({ timeline: 1, elements: [], connections: [] }),
      offers: [
        {
          title: 'Timeline',
          entries: [
            { id: 'element', label: 'Element', icon: 'timeline', colour: 'blue' },
            { id: 'moment', label: 'Moment', icon: 'flag', colour: 'orange' },
          ],
        },
      ],
      ways: WAYS,
      selection: {
        all: everything,
        remove: (doc, elements) => void removeAll(doc, elements),
      },
      /* What is dropped begins at the start of the day under the pointer, on the row there; an element lasts 14 days.
       What is added otherwise follows the selected element on its row, or begins today on the row under the others. */
      add: (doc, { entry, at, picked, item }) => {
        const moment = entry === 'moment';
        const after = doc.elements[elementAt(doc, picked)];
        const finish = after ? (after.end ?? after.begin) : undefined;
        const place = at
          ? placeAt(item.id, doc, at)
          : {
              time: finish !== undefined ? (readTime(finish) ?? today()) + DAY : today(),
              row: after ? after.row : doc.elements.length ? Math.max(...doc.elements.map(one => one.row)) + 1 : 0,
            };
        const begin = Math.floor(place.time / DAY) * DAY;
        return addElement(doc, { begin, end: moment ? undefined : begin + LASTS * DAY, row: place.row });
      },
      sheet: (doc, element, sheets) => {
        const link = connectionAt(doc, element);
        if (link >= 0) {
          return connectionSheet(doc, link, sheets);
        }
        const at = elementAt(doc, element);
        if (at < 0) {
          return null;
        }
        const shown = doc.elements[at];
        const { change, locked } = sheets;
        const what = shown.end === undefined ? 'Moment' : 'Element';
        /* a time typed in: taken where it can be, and otherwise why not is told */
        const time = (edge: 'begin' | 'end', value: string): void => {
          const text = value.trim();
          const why = edge === 'begin' ? whyNotBegin(shown, text) : whyNotEnd(shown, text);
          if (why) {
            host.shell.toast(why);
          } else {
            void change(doc => void (doc.elements[at][edge] = text));
          }
        };
        const count = connectionsOf(doc, at).length;
        return {
          icon: shown.end === undefined ? 'flag' : 'timeline',
          title: shownLabel(shown),
          subtitle: what,
          groups: [
            [
              'Identity',
              [
                [
                  'Label',
                  typed(
                    shown.label,
                    label => void change(doc => void (doc.elements[at].label = label.trim() || what)),
                    locked,
                  ),
                ],
                ['In', sheets.item.name],
              ],
            ],
            [
              'Timing',
              [
                [
                  'Begin',
                  typed(
                    shown.begin,
                    value => {
                      time('begin', value);
                    },
                    locked,
                  ),
                ],
                ...(shown.end !== undefined
                  ? [
                      [
                        'End',
                        typed(
                          shown.end,
                          value => {
                            time('end', value);
                          },
                          locked,
                        ),
                      ] as PropRow,
                    ]
                  : []),
                ['Lasts', lasting(shown.begin, shown.end)],
              ],
            ],
            [
              'Placement',
              [
                [
                  'Row',
                  typed(
                    String(shown.row),
                    value => {
                      const row = Number(value.trim());
                      if (value.trim() && Number.isInteger(row)) {
                        void change(doc => void (doc.elements[at].row = row));
                      } else {
                        host.shell.toast(`'${value}' is not a whole number.`);
                      }
                    },
                    locked,
                  ),
                ],
                ['Relations', count ? String(count) : 'None'],
              ],
            ],
            host.properties.leads(shown.link, sheets, (doc, link) => void (doc.elements[at].link = link)),
            removes(what.toLowerCase(), () => void change(doc => removeAll(doc, [element]), ''), locked),
          ],
        };
      },
    }),
  );

/* what a timeline asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the ways to work on a timeline: select and move, or relate its elements */
export const WAYS = relationWays(
  'Click an element or a connection to select it, Shift-click to add to the selection, drag over the empty timeline to select with a frame, and drag what is selected to another time or row',
  'Drag from one element to another to connect them; let go on the empty timeline to add an element there, connected',
);

/* how far a connection goes level out of an element and into one, and how round its corners are */
const STUB = 12;
const ROUND = 6;
/* A line through points that are level with or straight above each other, with its corners rounded as far as the
   stretches on both sides of each leave room for. */
function cornered(points: readonly Point[]): string {
  let d = `M${points[0].x} ${points[0].y}`;
  for (let at = 1; at < points.length - 1; at++) {
    const [before, corner, after] = [points[at - 1], points[at], points[at + 1]];
    const [back, on] = [
      Math.abs(corner.x - before.x) + Math.abs(corner.y - before.y),
      Math.abs(after.x - corner.x) + Math.abs(after.y - corner.y),
    ];
    const round = Math.min(ROUND, back / 2, on / 2);
    if (round < 0.5) {
      d += `L${corner.x} ${corner.y}`;
      continue;
    }
    const [from, to] = [
      { x: corner.x + ((before.x - corner.x) / back) * round, y: corner.y + ((before.y - corner.y) / back) * round },
      { x: corner.x + ((after.x - corner.x) / on) * round, y: corner.y + ((after.y - corner.y) / on) * round },
    ];
    d += `L${from.x} ${from.y}Q${corner.x} ${corner.y} ${to.x} ${to.y}`;
  }
  const last = present(points.at(-1), 'points.at(-1)');
  return `${d}L${last.x} ${last.y}`;
}
/* The points a connection goes through from the end of one element into the begin of another: level out of the one,
   up or down just before the other, and level into it. Where the other begins before the one ends, or right at it,
   it goes around: out of the one, between the rows back to before the other, and into it from there. */
function route(from: Point, to: Point): Point[] {
  const ahead = to.x - from.x;
  if (ahead >= STUB) {
    if (Math.abs(to.y - from.y) < 1) {
      return [from, to];
    }
    const turn = to.x - Math.min(STUB, ahead / 2);
    return [from, { x: turn, y: from.y }, { x: turn, y: to.y }, to];
  }
  const between = from.y + (to.y < from.y ? -GRID.row / 2 : GRID.row / 2);
  return [
    from,
    { x: from.x + STUB, y: from.y },
    { x: from.x + STUB, y: between },
    { x: to.x - STUB, y: between },
    { x: to.x - STUB, y: to.y },
    to,
  ];
}
/* a connection from the end of one element into the begin of another, as a line with round corners */
export const connectionPath = (from: Point, to: Point): string => cornered(route(from, to));
/* Where a connection says its label: over the middle of its longest stretch where that is level, and beside it where
   it goes up or down. */
export function connectionMiddle(from: Point, to: Point): Point & { 'text-anchor': 'middle' | 'start' } {
  const points = route(from, to);
  let [best, length] = [0, -1];
  for (let at = 0; at < points.length - 1; at++) {
    const here = Math.abs(points[at + 1].x - points[at].x) + Math.abs(points[at + 1].y - points[at].y);
    if (here > length) {
      [best, length] = [at, here];
    }
  }
  const [a, b] = [points[best], points[best + 1]];
  return a.y === b.y
    ? { x: (a.x + b.x) / 2, y: a.y - 6, 'text-anchor': 'middle' }
    : { x: a.x + 6, y: (a.y + b.y) / 2 + 4, 'text-anchor': 'start' };
}

/* where a connection leaves an element and where it arrives at one: the middle of its right and of its left */
export const outOf = (box: Placed): Point => ({ x: box.right + (box.moment ? 2 : 0), y: box.middle });

export const into = (box: Placed): Point => ({ x: box.left - (box.moment ? 2 : 0), y: box.middle });

/* what an element says of itself where the pointer rests on it */
export const titleOf = (element: DeepReadonly<TimelineElement>, finding?: Finding): string =>
  finding?.message ??
  `${shownLabel(element)}: ${timeName(element.begin)}${element.end !== undefined ? ` to ${timeName(element.end)}` : ''}`;

/* What is drawn behind a timeline, worked out before it is drawn: how large its sheet is, and where every other row
   is, which is a band. */
export function useTimeGrid({ laid }: { laid: Laid }): { bands: number[]; width: number; height: number } {
  const bands: number[] = [];
  for (let row = laid.top; row <= laid.bottom; row++) {
    if ((row - laid.top) % 2) {
      bands.push(laid.y(row));
    }
  }
  return { bands, width: laid.width, height: laid.height };
}

/* what TimeRuler shows and what its events do, worked out before it is drawn */
export function useTimeRuler({ laid }: { laid: Laid }): {
  zoom: number;
  place: RefObject<HTMLDivElement | null>;
  clip: RefObject<HTMLDivElement | null>;
  strip: RefObject<HTMLDivElement | null>;
  shown: Tick[];
  width: number;
  laid: Laid;
} {
  const zoom = useZoom();
  const place = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const shown = ticks(laid.timeAt(0), laid.timeAt(laid.width), laid.per * zoom);
  const width = laid.width * zoom;
  useLayoutEffect(() => {
    const kept = place.current;
    const surface = kept?.closest<HTMLElement>('.surf');
    if (!kept || !surface) {
      return undefined;
    }
    const lay = (): void => {
      const [room, ruler] = [clip.current, strip.current];
      const held = room?.parentElement;
      const at = placeOver(surface);
      if (!room || !ruler) {
        return;
      }
      /* without a layer over the document area the ruler is drawn in its place, which it takes */
      if (!held?.classList.contains('steady') || !at) {
        kept.style.display = 'none';
        return;
      }
      const [box, on] = [surface.getBoundingClientRect(), kept.getBoundingClientRect()];
      const scale = box.width / (surface.offsetWidth || 1) || 1;
      Object.assign(room.style, {
        left: `${at.left - Number.parseFloat(held.style.left || '0')}px`,
        top: `${at.top - Number.parseFloat(held.style.top || '0')}px`,
        width: `${surface.clientWidth}px`,
        height: `${surface.clientHeight}px`,
      });
      Object.assign(ruler.style, {
        left: `${(on.left - box.left) / scale}px`,
        top: `${(on.top - box.top) / scale}px`,
      });
    };
    lay();
    /* the plane is moved by its style or by scrolling the surface, and the room and the place change size */
    surface.addEventListener('scroll', lay);
    const moved = new MutationObserver(lay);
    const plane = surface.querySelector(':scope > .pl');
    if (plane) {
      moved.observe(plane, { attributes: true, attributeFilter: ['style'] });
    }
    const sized = new ResizeObserver(lay);
    sized.observe(surface);
    sized.observe(kept);
    return () => {
      surface.removeEventListener('scroll', lay);
      moved.disconnect();
      sized.disconnect();
    };
  });
  return { zoom, place, clip, strip, shown, width, laid };
}

/* what Timeline is drawn with (useTimeline) */
export type DrawnTimeline =
  | {
      stop: 0;
      host: ToolHost;
      up: (() => void) | undefined;
      offered: () => MenuEntry[];
      arranging: () => MenuEntry;
      adds: (time: number, row: number) => MenuEntry[];
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      picked: string;
      pick: (element: string) => void;
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      choose: ((way: string) => void) | undefined;
      together: Together | undefined;
      doc: DeepReadonly<TimelineDocument>;
      again: Dispatch<StateUpdater<number>>;
      shared: Presence | null;
      renaming: string | null;
      rename: Dispatch<StateUpdater<string | null>>;
      renamingNow: RefObject<string | null>;
      plane: RefObject<HTMLDivElement | null>;
      band: string | null;
      relating: boolean;
      held: HeldSelect;
      laid: Laid;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      looked: () => void;
      no: string | null;
      run: (operation: (doc: TimelineDocument) => string, typing?: boolean) => void;
      offered: () => MenuEntry[];
      arranging: () => MenuEntry;
      adds: (time: number, row: number) => MenuEntry[];
      boxes: Placed[];
      connections: ReadonlyArray<{
        readonly id?: string;
        readonly from: string;
        readonly to: string;
        readonly label?: string;
      }>;
      findingOf: Map<string, Finding>;
      placeOf: (x: number, y: number) => { time: number; row: number };
      typed: (key: string, text: string) => void;
      relateFrom: (event: PointerEvent, at: number, backwards: boolean) => void;
      pressElement: (at: number) => (event: PointerEvent) => void;
      grip: (at: number, edge: 'end' | 'begin') => (event: PointerEvent) => void;
      dragging: boolean;
      hint: (element: DeepReadonly<TimelineElement>) => string;
      lone: number;
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      others: readonly Collaborator[];
      actions: (key: string) => MenuEntry[];
      keys: KeyScope;
    };

/* what Timeline shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useTimeline(
  {
    host,
    item,
    doc: kept,
    picked,
    pick,
    named,
    open,
    locked,
    change,
    up,
    way,
    choose,
    together,
  }: Shown<TimelineDocument> & { together?: Together },
  /* what the dialog that asks for a text shows */
  Asked: (props: { label: string; value: string }) => VNode,
): DrawnTimeline {
  /* the document as it is drawn: while something is dragged or resized, with it where the pointer has it */
  const [doc, live] = useLive<TimelineDocument>(kept);
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the element whose label is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  const marked = useRef<{ id?: string; doc?: object }>({});
  /* the connection that is being drawn, from an element to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  const laid = doc ? laidOut(item.id, doc) : null;
  /* what is selected, and how it moves: an element by time and rows, a connection not at all */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('e.') && laid
        ? {
            by: (doc, dx, dy) => {
              doc.elements[Number(element.slice(2))] &&
                moveBy(doc.elements[Number(element.slice(2))], dx / laid.per, Math.round(dy / GRID.row));
            },
          }
        : undefined,
    { held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page selected, told to the others while the timeline is shared, and kept selected where another's
     change gave it another place */
  const markedNow = doc && selecting.ids.length === 1 ? idOfKey(doc, selecting.ids[0]) : undefined;
  const markedAll = doc ? selecting.ids.flatMap(key => idOfKey(doc, key) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  useLayoutEffect(() => {
    if (!shared || !doc) {
      return;
    }
    const was = marked.current;
    marked.current = { id: markedNow, doc };
    if (!was.id || was.doc === doc || markedNow === was.id) {
      return;
    }
    const key = keyOfId(doc, was.id);
    if (key && key !== picked) {
      marked.current = { id: was.id, doc };
      pick(key);
    }
  });
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);
  /* what is wrong, listed in the Problems while the timeline shows; picking one there selects what it is about */
  const findings = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: finding.message,
        select: () => {
          pick(finding.element);
        },
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  const no = locked ? 'The timeline cannot be changed.' : null;
  /* changes the document and selects what the change answers; typing starts in what it added */
  const run = (operation: (doc: TimelineDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) {
        rename(next);
      }
    });
  };
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const arranging = (): MenuEntry => ({
    label: 'Arrange diagram',
    icon: 'layout',
    disabled: no ?? (doc?.elements.length ? null : NOTHING_TO_ARRANGE),
    action: () => {
      run(d => {
        arrange(d);
        return picked;
      });
    },
  });
  /* what can be added where the menu was opened */
  const adds = (time: number, row: number): MenuEntry[] => [
    {
      label: 'Add element here',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addElement(d, { begin: time, end: time + 14 * DAY, row }), true);
      },
    },
    {
      label: 'Add moment here',
      disabled: no,
      action: () => {
        run(d => addElement(d, { begin: time, row }), true);
      },
    },
  ];
  if (!doc || !laid || !doc.elements.length) {
    return { stop: 0 as const, host, up, offered, arranging, adds };
  }
  const boxes = doc.elements.map(element => placed(laid, element));
  const connections = doc.connections ?? [];
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }
  /* where a point of the page is on the plane, and the time and the row there */
  const onIt = (x: number, y: number): Point => (plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 });
  const placeOf = (x: number, y: number): { time: number; row: number } => {
    const at = onIt(x, y);
    return { time: laid.timeAt(at.x), row: laid.rowAt(at.y) };
  };
  /* the label typed in place is the element's label */
  const typed = (key: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const at = elementAt(doc, key);
    const was = doc.elements[at]?.label;
    const label = text.trim() || (doc.elements[at]?.end === undefined ? 'Moment' : 'Element');
    if (locked || was === undefined || label === was) {
      return;
    }
    void change(d => void (d.elements[at].label = label));
  };
  /* Draws a connection from an element to the pointer (from its begin: from the pointer to it), and once it is let go
     over another element connects the two; let go on the empty timeline, it adds an element there, connected. */
  const relateFrom = (event: PointerEvent, at: number, backwards: boolean): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    take(event);
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const pointer = onIt(now.clientX, now.clientY);
        drawBand(backwards ? connectionPath(pointer, into(boxes[at])) : connectionPath(outOf(boxes[at]), pointer));
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(elementKey(at));
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-elm');
        if (target !== null) {
          const other = Number(target);
          if (other === at) {
            host.shell.toast(SELF);
          } else {
            run(d => (backwards ? relate(d, other, at) : relate(d, at, other)));
          }
          return;
        }
        if (thingAt(surface, now.clientX, now.clientY, 'data-link') !== null) {
          return;
        }
        const place = placeOf(now.clientX, now.clientY);
        run(d => addRelated(d, at, place.time, place.row, backwards), true);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A press on an element: with Relation it starts a connection from its end, and otherwise selects it and moves
     what is selected. */
  const pressElement = (at: number) => {
    const press = selecting.press(elementKey(at));
    return (event: PointerEvent): void => {
      if (renaming === elementKey(at)) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        relateFrom(event, at, false);
      } else {
        press(event);
      }
    };
  };
  /* A grip of a selected period is dragged: that edge follows the pointer, and stops at the other edge. */
  const grip = (at: number, edge: 'begin' | 'end') => (event: PointerEvent) => {
    if (locked || event.button || !plane.current) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    take(event);
    const to = (x: number, y: number): number => placeOf(x, y).time;
    let time: number | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (time === null && still(dx, dy)) {
          return;
        }
        time = to(now.clientX, now.clientY);
        const draft = structuredClone(live.doc) as TimelineDocument | null;
        if (!draft?.elements[at]) {
          return;
        }
        resize(draft.elements[at], edge, time);
        live.show(draft);
      },
      up: () => {
        if (time === null) {
          return;
        }
        const at2 = time;
        void change(d => void (d.elements[at] && resize(d.elements[at], edge, at2)), elementKey(at));
      },
      cancel: () => {
        live.show(null);
      },
    });
  };
  /* while something is dragged: the time its left edge would land on and its row, above it */
  const dragging = doc !== kept;
  const hint = (element: DeepReadonly<TimelineElement>): string => {
    const begin = readTime(element.begin);
    return `${begin === undefined ? element.begin : textLike(begin, hasClock(element.begin) ? element.begin : undefined)} · row ${element.row}`;
  };
  const lone = selecting.ids.length === 1 ? elementAt(doc, selecting.ids[0]) : -1;
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const at = placeOfId(doc, id);
    if (at < 0) {
      return undefined;
    }
    const box = boxes[at];
    return { x: box.left - 4, y: box.middle - GRID.box / 2 - 4, width: box.right - box.left + 8, height: GRID.box + 8 };
  };
  const others = shared?.others ?? [];
  /* asks for a text in a dialog, and gives it to done */
  const ask = (title: string, label: string, value: string, ok: string, done: (text: string) => void): void => {
    host.shell.dialog(title, h(Asked, { label, value }), ok, form => {
      done($<HTMLInputElement>('#tl-ask', form).value.trim());
    });
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.dlg #tl-ask')?.select());
  };
  const giveEnd = (at: number): void => {
    ask('Give it an end', 'End', doc.elements[at].begin, 'Set', end => {
      const why = whyNotEnd(doc.elements[at], end);
      if (why) {
        host.shell.toast(why);
      } else {
        run(d => {
          d.elements[at].end = end;
          return elementKey(at);
        });
      }
    });
  };
  const relabel = (at: number): void => {
    ask('Relabel', 'Label', connections[at]?.label ?? '', 'Set', label => {
      run(d => {
        const one = d.connections?.[at];
        if (one) {
          if (label) {
            one.label = label;
          } else {
            delete one.label;
          }
        }
        return connectionKey(at);
      });
    });
  };
  /* what can be done to an element, a connection, or several that are selected */
  const actions = (key: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(key)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeAll(d, all));
          },
        },
        arranging(),
        ...offered(),
      ];
    }
    const connection = connectionAt(doc, key);
    if (connection >= 0) {
      return [
        {
          label: 'Relabel',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            relabel(connection);
          },
        },
        '-',
        {
          label: 'Remove relation',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeAll(d, [key]));
          },
        },
        arranging(),
        ...offered(),
      ];
    }
    const at = elementAt(doc, key);
    if (at < 0) {
      return [];
    }
    const element = doc.elements[at];
    const count = connectionsOf(doc, at).length;
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(key);
        },
      },
      element.end === undefined
        ? {
            label: 'Give it an end',
            disabled: no,
            action: () => {
              giveEnd(at);
            },
          }
        : {
            label: 'Remove its end',
            disabled: no,
            action: () => {
              run(d => {
                delete d.elements[at].end;
                return key;
              });
            },
          },
      /* linked with an item of another document (ide-links): by its id, or by its place where it has none yet */
      host.links.entry(item, element.id ?? `@e.${at}`, no),
      '-',
      {
        label: 'Add element after',
        shortcut: KEYS.addChild,
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addAfter(d, at), true);
        },
      },
      {
        label: 'Add element below',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addBelow(d, at), true);
        },
      },
      '-',
      arranging(),
      {
        label: count ? `Remove, with ${count === 1 ? 'its relation' : `its ${count} relations`}` : 'Remove',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeAll(d, [key]));
        },
      },
      ...offered(),
    ];
  };
  /* the keys of the timeline, as every canvas has them (keys.ts) */
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });
  return {
    stop: 1 as const,
    host,
    item,
    picked,
    pick,
    named,
    open,
    locked,
    up,
    choose,
    together,
    doc,
    again,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    relating,
    held,
    laid,
    selecting,
    looked,
    no,
    run,
    offered,
    arranging,
    adds,
    boxes,
    connections,
    findingOf,
    placeOf,
    typed,
    relateFrom,
    pressElement,
    grip,
    dragging,
    hint,
    lone,
    boxOf,
    others,
    actions,
    keys,
  };
}
