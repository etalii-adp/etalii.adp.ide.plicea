import { lasts, placeAt, Timeline } from './tools-view.tsx';
import type { TimelineDocument } from '../tools-document';
import { host } from '../../../../client/common/tool/host';
import {
  choice,
  isMonth,
  monthName,
  monthOf,
  monthText,
  placesOf,
  removes,
  typed,
  type Choice,
  type PropRow,
  toolBy,
  type Tool,
} from '../../../../client/common/tool/kit';

/* takes an element away: what named it no longer does, and what came after it is one place up */
function removeElement(doc: TimelineDocument, at: number): void {
  doc.elements.splice(at, 1);
  doc.relations = doc.relations
    .filter(relation => relation.from !== at && relation.to !== at)
    .map(relation => ({
      ...relation,
      from: relation.from - (relation.from > at ? 1 : 0),
      to: relation.to - (relation.to > at ? 1 : 0),
    }));
}

/* how many months an element that is added lasts */
const LASTS = 3;

export const view: Tool = toolBy(() =>
  host.documents.editor<TimelineDocument>({
    View: Timeline,
    empty: () => ({ elements: [], relations: [] }),
    /* several can be selected: every element by Select All, and Delete takes what is selected away */
    selection: {
      all: doc => doc.elements.map((_, at) => String(at)),
      remove: (doc, elements) => placesOf(elements).forEach(at => removeElement(doc, at)),
    },
    offers: [
      {
        title: 'Timeline',
        entries: [
          { id: 'element', label: 'Element', icon: 'timeline', colour: 'blue' },
          { id: 'moment', label: 'Moment', icon: 'flag', colour: 'orange' },
        ],
      },
    ],
    /* What is dropped goes to the month and the row it was dropped at. Otherwise it follows the marked element, in its
     row, and goes under everything where none is marked; the first one of a timeline begins this month. */
    add: (doc, { entry, at, picked }) => {
      const after = doc.elements[Number(picked || -1)];
      const now = new Date();
      const place = at
        ? placeAt(doc, at)
        : after
          ? { month: monthOf(after.end ?? after.begin) + 1, row: after.row }
          : doc.elements.length
            ? {
                month: Math.min(...doc.elements.map(element => monthOf(element.begin))),
                row: Math.max(...doc.elements.map(element => element.row)) + 1,
              }
            : { month: now.getFullYear() * 12 + now.getMonth(), row: 0 };
      const made =
        doc.elements.push({
          name: entry === 'moment' ? 'New moment' : 'New element',
          begin: monthText(place.month),
          end: entry === 'moment' ? undefined : monthText(place.month + LASTS - 1),
          row: place.row,
        }) - 1;
      if (!at && after) doc.relations.push({ from: Number(picked), to: made });
      return String(made);
    },
    sheet: (doc, element, sheets) => {
      const at = Number(element);
      const shown = doc.elements[at];
      if (!shown) return null;
      const { change, locked } = sheets;
      const named = (list: readonly number[]): Choice[] =>
        list.filter(other => doc.elements[other]).map(other => [String(other), doc.elements[other].name]);
      const leadsTo = doc.relations.filter(relation => relation.from === at).map(relation => relation.to);
      const follows = doc.relations.filter(relation => relation.to === at).map(relation => relation.from);
      const others = doc.elements.map((_, other) => other).filter(other => other !== at);
      /* a month that is typed is taken when it is one */
      const month = (value: string, set: (doc: TimelineDocument, month: string) => void): void =>
        void change(doc => {
          if (isMonth(value)) set(doc, value);
        });
      return {
        icon: shown.end ? 'timeline' : 'flag',
        title: shown.name,
        subtitle: shown.end ? 'Element' : 'Moment',
        groups: [
          [
            shown.end ? 'Element' : 'Moment',
            [
              [
                'Name',
                typed(shown.name, name => void change(doc => void (doc.elements[at].name = name || 'Element')), locked),
              ],
              [
                'Begins',
                typed(
                  shown.begin,
                  value =>
                    month(value, (doc, begin) => {
                      const moved = doc.elements[at];
                      moved.begin = begin;
                      /* an element does not end before it begins */
                      if (moved.end && monthOf(moved.end) < monthOf(begin)) moved.end = begin;
                    }),
                  locked,
                ),
              ],
              [
                'Ends',
                typed(
                  shown.end ?? '',
                  value =>
                    void change(doc => {
                      const moved = doc.elements[at];
                      /* without an end it is a moment */
                      if (!value) moved.end = undefined;
                      else if (isMonth(value)) moved.end = monthOf(value) < monthOf(moved.begin) ? moved.begin : value;
                    }),
                  locked,
                ),
              ],
              ['Lasts', `${lasts(shown)}, from ${monthName(shown.begin)}`],
              [
                'Row',
                choice(
                  String(shown.row),
                  Array.from({ length: Math.max(...doc.elements.map(other => other.row)) + 2 }, (_, row) => [
                    String(row),
                    String(row + 1),
                  ]),
                  row => void change(doc => void (doc.elements[at].row = Number(row))),
                  locked,
                ),
              ],
              ['In', sheets.item.name],
            ],
          ],
          [
            'Relations',
            [
              [
                'Followed by',
                {
                  many: named(leadsTo),
                  options: named(others.filter(other => !leadsTo.includes(other) && !follows.includes(other))),
                  add: other => void change(doc => void doc.relations.push({ from: at, to: Number(other) })),
                  remove: other =>
                    void change(doc => {
                      doc.relations = doc.relations.filter(
                        relation => !(relation.from === at && relation.to === Number(other)),
                      );
                    }),
                  lock: locked,
                },
              ],
              /* what a relation says on its line */
              ...leadsTo
                .filter(other => doc.elements[other])
                .map((other): PropRow => [
                  `Says, to ${doc.elements[other].name}`,
                  typed(
                    doc.relations.find(relation => relation.from === at && relation.to === other)?.label ?? '',
                    label =>
                      void change(doc => {
                        const found = doc.relations.find(relation => relation.from === at && relation.to === other);
                        if (found) found.label = label || undefined;
                      }),
                    locked,
                  ),
                ]),
              [
                'Follows',
                named(follows)
                  .map(([, name]) => name)
                  .join(', ') || 'Nothing',
              ],
            ],
          ],
          host.documents.leads(shown.link, sheets, (doc, link) => void (doc.elements[at].link = link)),
          removes(shown.end ? 'element' : 'moment', () => void change(doc => removeElement(doc, at), ''), locked),
        ],
      };
    },
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
