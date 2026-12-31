/* What the Properties show of an entry of a calendar, and of several at once. */
import {
  type DeepReadonly,
  type PropField,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type PropSwatches,
  type Sheets,
  type ToolHost,
  removes,
  sought,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import { COLORS } from '../../format/colors';
import type { CalendarDocument } from '../../document';
import { daySaid, nowHere } from '../../disk/days';
import { ICONS } from '../../format/icons';
import { nextOf, ruleOf, spanOf } from '../../format/occurrences';
import { type Said, removeEntries, setEntire, setSaid, setTags } from '../../format/operations';
import { hoursSaid } from '../drawing';
import { repeating } from './repeating';
import { fieldOf, isMoment, setEdge } from './times';

type Given = Sheets<CalendarDocument>;

const capital = (name: string): string => `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`;
const SWATCHES: PropSwatches['swatches'] = [
  ['', 'Standard', 'var(--accent)'],
  ...COLORS.map(name => [name, capital(name), `var(--${name})`] as const),
];

/* the colors one can be picked of, for one entry or for several */
const colored = (ids: readonly string[], swatch: string | undefined, { change, locked }: Given): PropSwatches => ({
  swatch: swatch ?? '',
  differs: swatch === undefined,
  swatches: SWATCHES,
  lock: locked,
  set: color =>
    void change(d => {
      for (const id of ids) {
        setSaid(d, id, 'color', color);
      }
    }),
});

/** What the Properties show of one entry. */
export function sheetOf(
  host: ToolHost,
  doc: DeepReadonly<CalendarDocument>,
  id: string,
  sheets: Given,
): PropSheet | null {
  const entry = doc.entries.find(one => one.id === id);
  if (!entry) {
    return null;
  }
  const { change, locked, item } = sheets;
  const span = spanOf(entry);
  const entire = span?.entire ?? !/\d:/.test(entry.start);
  const next = nextOf(entry, nowHere().day);
  const set = (field: Said, long = false): PropField =>
    typed(entry[field] ?? '', text => void change(d => void setSaid(d, id, field, text)), locked, long);
  const edge = (which: 'start' | 'end'): PropField => ({
    field: fieldOf(entry, which),
    input: entire ? 'date' : 'datetime-local',
    lock: locked,
    set: text => {
      if (isMoment(text) && text !== fieldOf(entry, which)) {
        void change(d => void setEdge(d, id, which, text));
      }
    },
  });
  const icons =
    ICONS.some(([name]) => name === entry.icon) || !entry.icon
      ? ICONS
      : [...ICONS, [entry.icon, capital(entry.icon)] as const];
  return {
    icon: entry.icon ?? 'calendar',
    ...(entry.color ? { color: entry.color } : {}),
    title: entry.title || 'Untitled',
    subtitle: ruleOf(entry) ? 'Recurring entry' : 'Entry',
    groups: [
      [
        'Entry',
        [
          ['Title', set('title')],
          ['Description', set('text', true)],
          [
            'Tags',
            {
              ...typed(
                (entry.tags ?? []).join(', '),
                text => void change(d => void setTags(d, id, text.split(','))),
                locked,
              ),
              hint: 'With a comma between two',
            },
          ],
          ['In', item.name],
        ],
      ],
      [
        'When',
        [
          [
            'Entire day',
            {
              field: entire ? 'true' : '',
              tick: true,
              lock: locked,
              set: on => void change(d => void setEntire(d, id, !!on)),
            },
          ],
          ['Start', edge('start')],
          ['End', edge('end')],
          ['Next', next ? [daySaid(next.day), hoursSaid(next)].filter(Boolean).join(', ') : 'None'],
        ],
      ],
      repeating(entry, sheets),
      [
        'Look',
        [
          ['Color', colored([id], entry.color ?? '', sheets)],
          [
            'Icon',
            sought(
              entry.icon ?? '',
              [['', 'None'], ...icons],
              icon => void change(d => void setSaid(d, id, 'icon', icon)),
              locked,
              'Search icons',
            ),
          ],
        ],
      ],
      host.properties.leads(entry.link, sheets, (d, link) => {
        setSaid(d, id, 'link', link);
      }),
      removes(
        'entry',
        () =>
          void change(d => {
            removeEntries(d, [id]);
          }, ''),
        locked,
      ),
    ],
  };
}

/** What several entries that are selected at once are given together. */
export function severalOf(doc: DeepReadonly<CalendarDocument>, ids: readonly string[], sheets: Given): PropGroup[] {
  const all = doc.entries.filter(entry => ids.includes(entry.id));
  const colors = new Set(all.map(entry => entry.color ?? ''));
  const rows: PropRow[] = [['Color', colored(ids, colors.size === 1 ? [...colors][0] : undefined, sheets)]];
  return [['Look', rows]];
}
