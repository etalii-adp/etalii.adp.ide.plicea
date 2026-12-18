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
} from '../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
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
} from './operations';
import { placeAt, type Placed, type Laid, ticks } from './layout';
import { DAY, lasting, readTime, today, timeName } from './times';
import { useRef, useLayoutEffect } from 'preact/hooks';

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
  const one = doc.connections![at];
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
                  if (!found) return;
                  if (label.trim()) found.label = label.trim();
                  else delete found.label;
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
            report: what => host.collaboration.report(shown.item, what),
            follow: id => host.collaboration.follow(shown.item, id),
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
        if (link >= 0) return connectionSheet(doc, link, sheets);
        const at = elementAt(doc, element);
        if (at < 0) return null;
        const shown = doc.elements[at];
        const { change, locked } = sheets;
        const what = shown.end === undefined ? 'Moment' : 'Element';
        /* a time typed in: taken where it can be, and otherwise why not is told */
        const time = (edge: 'begin' | 'end', value: string): void => {
          const text = value.trim();
          const why = edge === 'begin' ? whyNotBegin(shown, text) : whyNotEnd(shown, text);
          if (why) host.shell.toast(why);
          else void change(doc => void (doc.elements[at][edge] = text));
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
                ['Begin', typed(shown.begin, value => time('begin', value), locked)],
                ...(shown.end !== undefined
                  ? [['End', typed(shown.end, value => time('end', value), locked)] as PropRow]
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
                      if (value.trim() && Number.isInteger(row)) void change(doc => void (doc.elements[at].row = row));
                      else host.shell.toast(`'${value}' is not a whole number.`);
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
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
}

/* the ways to work on a timeline: select and move, or relate its elements */
export const WAYS = relationWays(
  'Click an element or a connection to select it, Shift-click to add to the selection, drag over the empty timeline to select with a frame, and drag what is selected to another time or row',
  'Drag from one element to another to connect them; let go on the empty timeline to add an element there, connected',
);

/* a connection from the end of one element into the begin of another: level where it leaves and arrives, and looping
   forward out of the one and back into the other where that begins before the first ends */
export function connectionPath(from: Point, to: Point): string {
  if (to.x - from.x >= 24) {
    const bend = (to.x - from.x) / 2;
    return `M${from.x} ${from.y}C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`;
  }
  const reach = Math.max(40, Math.abs(to.y - from.y) / 2);
  return `M${from.x} ${from.y}C${from.x + reach} ${from.y} ${to.x - reach} ${to.y} ${to.x} ${to.y}`;
}

/* where a connection leaves an element and where it arrives at one: the middle of its right and of its left */
export const outOf = (box: Placed): Point => ({ x: box.right + (box.moment ? 2 : 0), y: box.middle });

export const into = (box: Placed): Point => ({ x: box.left - (box.moment ? 2 : 0), y: box.middle });

/* what an element says of itself where the pointer rests on it */
export const titleOf = (element: DeepReadonly<TimelineElement>, finding?: Finding): string =>
  finding?.message ??
  `${shownLabel(element)}: ${timeName(element.begin)}${element.end !== undefined ? ` to ${timeName(element.end)}` : ''}`;

/* what TimeRuler shows and what its events do, worked out before it is drawn */
export function useTimeRuler({ laid }: { laid: Laid }) {
  const zoom = useZoom();
  const place = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const shown = ticks(laid.timeAt(0), laid.timeAt(laid.width), laid.per * zoom);
  const width = laid.width * zoom;
  useLayoutEffect(() => {
    const kept = place.current;
    const surface = kept?.closest<HTMLElement>('.surf');
    if (!kept || !surface) return undefined;
    const lay = (): void => {
      const [room, ruler] = [clip.current, strip.current];
      const held = room?.parentElement;
      const at = placeOver(surface);
      if (!room || !ruler) return;
      /* without a layer over the document area the ruler is drawn in its place, which it takes */
      if (!held?.classList.contains('steady') || !at) {
        kept.style.display = 'none';
        return;
      }
      const [box, on] = [surface.getBoundingClientRect(), kept.getBoundingClientRect()];
      const scale = box.width / (surface.offsetWidth || 1) || 1;
      Object.assign(room.style, {
        left: `${at.left - parseFloat(held.style.left || '0')}px`,
        top: `${at.top - parseFloat(held.style.top || '0')}px`,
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
    if (plane) moved.observe(plane, { attributes: true, attributeFilter: ['style'] });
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
