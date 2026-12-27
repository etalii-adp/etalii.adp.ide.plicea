import {
  type DeepReadonly,
  type Doing,
  type MenuEntry,
  type Point,
  type Presence,
  type PropRow,
  type PropSheet,
  type Sheets,
  type Shown,
  type Tool,
  relationWays,
  removes,
  toolBy,
  typed,
} from '../../../../../core/client/common/tool/kit';
import type { TimelineDocument, TimelineElement } from '../document';
import {
  LASTS,
  addElement,
  connectionAt,
  connectionKey,
  connectionsOf,
  elementAt,
  elementKey,
  placeOfId,
  removeAll,
  shownLabel,
  whyNotBegin,
  whyNotEnd,
} from './operations';
import { nonEmpty, nth, present } from '../../../../../core/platform/present';
import { followElements } from './follow';
import type { VNode } from 'preact';
import { GRID, type Laid, type Placed, placeAt } from './layout';
import { DAY, lasting, readTime, timeName, today } from './times';
import type { Finding } from './arrange-and-check';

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
  const one = nth(present(doc.connections, 'doc.connections'), at);
  const named = (id: string): string => {
    const place = placeOfId(doc, id);
    return place < 0 ? `${id} (no element)` : shownLabel(nth(doc.elements, place));
  };
  return {
    icon: 'relation',
    title: nonEmpty(one.label) ?? `${named(one.from)} to ${named(one.to)}`,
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
      follow: followElements,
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
        const shown = nth(doc.elements, at);
        const { change, locked } = sheets;
        const what = shown.end === undefined ? 'Moment' : 'Element';
        /* a time typed in: taken where it can be, and otherwise why not is told */
        const time = (edge: 'begin' | 'end', value: string): void => {
          const text = value.trim();
          const why = edge === 'begin' ? whyNotBegin(shown, text) : whyNotEnd(shown, text);
          if (why) {
            host.shell.toast(why);
          } else {
            void change(doc => void (nth(doc.elements, at)[edge] = text));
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
                    label => void change(doc => void (nth(doc.elements, at).label = label.trim() || what)),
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
                        void change(doc => void (nth(doc.elements, at).row = row));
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
            host.properties.leads(shown.link, sheets, (doc, link) => void (nth(doc.elements, at).link = link)),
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
  let d = `M${nth(points, 0).x} ${nth(points, 0).y}`;
  for (let at = 1; at < points.length - 1; at++) {
    const [before, corner, after] = [nth(points, at - 1), nth(points, at), nth(points, at + 1)];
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
    const here =
      Math.abs(nth(points, at + 1).x - nth(points, at).x) + Math.abs(nth(points, at + 1).y - nth(points, at).y);
    if (here > length) {
      [best, length] = [at, here];
    }
  }
  const [a, b] = [nth(points, best), nth(points, best + 1)];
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
