/* The timeline's tool as the document area runs it: its view, what the Toolbox adds and where, what Select All and
   Delete do, and the sheet of the Properties of an element and of a connection. A time typed in the Properties is
   taken where it reads and keeps the element's times in one form; otherwise the reason is told and nothing changes. */
import { Timeline, WAYS } from './opened.tsx';
import type { TimelineDocument } from '../document';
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
} from './operations';
import { placeAt } from './layout';
import { DAY, lasting, readTime, today } from './times';
import {
  removes,
  typed,
  toolBy,
  type DeepReadonly,
  type PropRow,
  type PropSheet,
  type Sheets,
  type Tool,
} from '../../../../core/client/common/tool/kit';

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

export const view: Tool = toolBy(host =>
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
