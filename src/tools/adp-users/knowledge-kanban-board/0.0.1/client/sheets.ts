/* What the Properties show of an item, a column and a swimlane of a board, and of several items at once. */
import {
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type PropSwatches,
  type Sheets,
  type ToolHost,
  choice,
  numbered,
  removes,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { KanbanDocument } from '../document';
import { COLORS, MOST_LIMIT, isColor } from '../disk/values';
import { type Board, type Column, type Item, type Lane, columnOf, countIn, laneOf } from '../format/board';
import { heirOf, moveItems, removeParts, rename, setColor, setLimit, setSaid, setTags } from '../format/operations';

type Given = Sheets<KanbanDocument>;

const capital = (name: string): string => `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`;
/** The colors a part can have: what is kept, what it is called, and the color itself. */
export const SWATCHES: PropSwatches['swatches'] = [
  ['', 'None', 'transparent'],
  ...COLORS.map(name => [name, name === 'muted' ? 'Gray' : capital(name), `var(--${name})`] as const),
];
/* the colors one can be picked of, for one part or for several */
const colored = (ids: readonly string[], swatch: string | undefined, { change, locked }: Given): PropSwatches => ({
  swatch: swatch ?? '',
  differs: swatch === undefined,
  swatches: SWATCHES,
  lock: locked,
  set: color =>
    void change(d => {
      for (const id of ids) {
        setColor(d, id, isColor(color) ? color : '');
      }
    }),
});
/* the one value several have, or nothing where they differ */
const common = (values: readonly string[]): string | undefined => (new Set(values).size === 1 ? values[0] : undefined);

/* the column and the swimlane of items, which moves them last there */
function places(doc: Board, items: readonly Item[], { change, locked }: Given): PropRow[] {
  const ids = items.map(item => item.id);
  const column = common(items.map(item => columnOf(doc, item)?.id ?? ''));
  const lane = common(items.map(item => laneOf(doc, item)?.id ?? ''));
  const differing = (value: string | undefined, options: ReadonlyArray<readonly [string, string]>) =>
    value === undefined ? [['', 'Several'] as const, ...options] : options;
  return [
    [
      'Column',
      choice(
        column ?? '',
        differing(
          column,
          doc.columns.map(one => [one.id, one.name]),
        ),
        to => {
          if (to) {
            void change(d => {
              for (const item of d.items.filter(one => ids.includes(one.id))) {
                moveItems(d, [item.id], { column: to, lane: item.lane });
              }
            });
          }
        },
        locked,
      ),
    ],
    ...(doc.lanes.length
      ? [
          [
            'Swimlane',
            choice(
              lane ?? '-',
              [
                ...(lane === undefined ? [['-', 'Several'] as const] : []),
                ['', 'None'],
                ...doc.lanes.map(one => [one.id, one.name] as const),
              ],
              to => {
                if (to !== '-') {
                  void change(d => {
                    for (const item of d.items.filter(one => ids.includes(one.id))) {
                      moveItems(d, [item.id], { column: item.column, lane: to || undefined });
                    }
                  });
                }
              },
              locked,
            ),
          ] satisfies PropRow,
        ]
      : []),
  ];
}

function itemSheet(host: ToolHost, doc: Board, item: Item, sheets: Given): PropSheet {
  const { change, locked } = sheets;
  const { id } = item;
  const said = (field: 'text' | 'assignee', long = false) =>
    typed(
      item[field] ?? '',
      text =>
        void change(d => {
          setSaid(d, id, field, text);
        }),
      locked,
      long,
    );
  return {
    icon: 'note',
    ...(item.color ? { color: item.color } : {}),
    title: item.title,
    subtitle: 'Item',
    groups: [
      [
        'Item',
        [
          [
            'Title',
            typed(
              item.title,
              text =>
                void change(d => {
                  rename(d, id, text);
                }),
              locked,
            ),
          ],
          ['Description', said('text', true)],
          ['Assigned to', { ...said('assignee'), hint: 'Nobody' }],
          [
            'Tags',
            {
              ...typed(
                (item.tags ?? []).join(', '),
                text =>
                  void change(d => {
                    setTags(d, id, text.split(','));
                  }),
                locked,
              ),
              hint: 'With a comma between two',
            },
          ],
          ...places(doc, [item], sheets),
          ['Color', colored([id], item.color ?? '', sheets)],
        ],
      ],
      host.properties.leads(item.link, sheets, (d, link) => {
        setSaid(d, id, 'link', link ?? '');
      }),
      removes(
        'item',
        () =>
          void change(d => {
            removeParts(d, [id]);
          }, ''),
        locked,
      ),
    ],
  };
}

function placeSheet(doc: Board, one: Column | Lane, isColumn: boolean, sheets: Given): PropSheet {
  const { change, locked } = sheets;
  const { id, name, color } = one;
  const limit = isColumn ? (one as Column).limit : undefined;
  const count = isColumn ? countIn(doc, id) : doc.items.filter(item => laneOf(doc, item)?.id === id).length;
  const keeps = isColumn && !!count && !doc.columns[heirOf(doc, id)];
  return {
    icon: isColumn ? 'columns' : 'queue',
    ...(color ? { color } : {}),
    title: name,
    subtitle: isColumn ? 'Column' : 'Swimlane',
    groups: [
      [
        isColumn ? 'Column' : 'Swimlane',
        [
          [
            'Name',
            typed(
              name,
              text =>
                void change(d => {
                  rename(d, id, text);
                }),
              locked,
            ),
          ],
          ...(isColumn
            ? [
                [
                  'Limit',
                  numbered(
                    limit === undefined ? '' : String(limit),
                    text =>
                      void change(d => {
                        setLimit(d, id, text ? Number(text) : undefined);
                      }),
                    locked,
                    { min: 1, max: MOST_LIMIT, step: 1, hint: 'Any number', unit: 'items' },
                  ),
                ] satisfies PropRow,
              ]
            : []),
          ['Items', String(count)],
          ['Color', colored([id], color ?? '', sheets)],
        ],
      ],
      !keeps &&
        removes(
          isColumn ? 'column' : 'swimlane',
          () =>
            void change(d => {
              removeParts(d, [id]);
            }, ''),
          locked,
        ),
    ],
  };
}

/** What the Properties show of one part of the board. */
export function sheetOf(
  host: ToolHost,
  doc: DeepReadonly<KanbanDocument>,
  id: string,
  sheets: Given,
): PropSheet | null {
  const item = doc.items.find(one => one.id === id);
  if (item) {
    return itemSheet(host, doc, item, sheets);
  }
  const column = doc.columns.find(one => one.id === id);
  const place = column ?? doc.lanes.find(one => one.id === id);
  return place ? placeSheet(doc, place, !!column, sheets) : null;
}
/** What several items that are selected at once are given together. */
export function severalOf(doc: DeepReadonly<KanbanDocument>, ids: readonly string[], sheets: Given): PropGroup[] {
  const items = doc.items.filter(item => ids.includes(item.id));
  if (!items.length) {
    return [];
  }
  const assignee = common(items.map(item => item.assignee ?? ''));
  const rows: PropRow[] = [
    [
      'Assigned to',
      {
        field: assignee ?? '',
        differs: assignee === undefined,
        lock: sheets.locked,
        hint: 'Nobody',
        set: name =>
          void sheets.change(d => {
            for (const id of ids) {
              setSaid(d, id, 'assignee', name);
            }
          }),
      },
    ],
    ...places(doc, items, sheets),
    [
      'Color',
      colored(
        items.map(item => item.id),
        common(items.map(item => item.color ?? '')),
        sheets,
      ),
    ],
  ];
  return [['Items', rows]];
}
