/* The rows of the panel of the properties of a table: its rollups, its filters and its order. */
import {
  type Choice,
  type DeepReadonly,
  type Item,
  type PropRow,
  type ToolHost,
  choice,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import { type Doc, reachOf } from './relations';
import {
  HIERARCHICAL_NAME,
  type KnowledgeTableDocument,
  type TableCalculation,
  type TableCell,
  type TableCondition,
  type TableProperty,
  type TableRow,
  type TableView,
} from '../../document';
import type { Outcome } from '../../format/operations/views-and-filters';
import { lastLinked } from '../linked';
import { rollupCalculations, rollupNames, rollupShows, rollupSources } from '../rollup';
import { Ahead, setRollup } from '../../format/operations';
import { calculationName } from '../calculations';
import { addRow as newRow } from '../../format/operations/property-types';
import type { View } from '../parts';
import { KEYS, type TableValue, held, listOf } from '../../format/query/values';

/* What a rollup fetches from, what it shows of each and the calculation of them, in the Properties: a property of
   the table it fetches rows of is chosen, and of linked rows one is named. */
export function rollupRows(
  host: ToolHost,
  item: Item,
  doc: Doc,
  property: DeepReadonly<TableProperty>,
  act: (by: (table: KnowledgeTableDocument) => Outcome) => void,
  locked: boolean,
): PropRow[] {
  const reach = reachOf(host, item, doc, lastLinked());
  const id = property.id;
  const shows = rollupShows(doc, property, reach);
  return [
    [
      'Fetches from',
      choice(
        property.via ?? '',
        [['', 'Nothing'], ...rollupSources(doc)],
        via => {
          act(table => setRollup(table, id, { via }));
        },
        locked,
      ),
    ],
    [
      'Shows',
      shows
        ? choice(
            property.shows ?? '',
            shows,
            chosen => {
              act(table => setRollup(table, id, { shows: chosen }));
            },
            locked,
          )
        : typed(
            property.shows ?? '',
            name => {
              act(table => setRollup(table, id, { shows: name }));
            },
            locked,
          ),
    ],
    ...(property.shows === HIERARCHICAL_NAME
      ? [
          [
            'Named by',
            choice(
              property.nameFrom ?? '',
              rollupNames(doc, property, reach),
              nameFrom => {
                act(table => setRollup(table, id, { nameFrom }));
              },
              locked,
            ),
          ] as PropRow,
        ]
      : []),
    [
      'Calculate',
      choice(
        property.calculate ?? '',
        [
          ['', 'Show each'],
          ...rollupCalculations(doc, property, reach).map((one): Choice => [one, calculationName(one)]),
        ],
        calculate => {
          act(table => setRollup(table, id, { calculate: calculate as TableCalculation | '' }));
        },
        locked,
      ),
    ],
  ];
}

/* A row that is added: it has what the view that shows filters by, so it shows there. */
export function addRow(doc: KnowledgeTableDocument, view: number): string {
  const id = newRow(doc).made ?? '';
  const row = doc.rows.find(one => one.id === id);
  if (!row) {
    return '';
  }
  const filter = filterIn(doc, doc.views[view]);
  if (filter) {
    const { property: by, is } = filter;
    setValue(
      row,
      by,
      by.type === 'checkbox'
        ? is === 'true'
        : by.type === 'multipleSelection' || by.type === 'relation'
          ? [is].filter(Boolean)
          : by.type === 'number' && is
            ? Number(is)
            : is,
    );
  }
  return `r.${id}`;
}

/* An operation of the table is tried on a copy first: one that is refused says why and nothing is written, and
   neither is one that leaves the table as it is. It answers the table as the operation leaves it, where it is
   written. */
export function tried(
  host: ToolHost,
  doc: Doc,
  by: (table: KnowledgeTableDocument) => Outcome,
): KnowledgeTableDocument | undefined {
  return attempted(host, doc, by).after;
}

/* the table of an item as the operations that are on their way to the storage leave it, while there are any */
const aheads = new Map<string, Ahead<KnowledgeTableDocument>>();

export const aheadOf = (id: string): Ahead<KnowledgeTableDocument> => {
  const ahead = aheads.get(id) ?? new Ahead<KnowledgeTableDocument>();
  aheads.set(id, ahead);
  return ahead;
};

/* The same, with whether the operation was refused. */
export function attempted(
  host: ToolHost,
  doc: Doc,
  by: (table: KnowledgeTableDocument) => Outcome,
): { after?: KnowledgeTableDocument | undefined; refused: boolean } {
  const after = structuredClone(doc) as KnowledgeTableDocument;
  const outcome = by(after);
  if (outcome.refused) {
    host.problems.failed(host.shell.document(), outcome.refused);
    return { refused: true };
  }
  return { after: JSON.stringify(after) === JSON.stringify(doc) ? undefined : after, refused: false };
}

/* the first sort of a view is set or taken away; the sorts after it stay */
export function sortBy(view: TableView, sort: { property: string; descending?: boolean } | undefined): void {
  const rest = (view.sorts ?? []).slice(1);
  const sorts = sort
    ? [
        sort.descending ? { property: sort.property, direction: 'descending' as const } : { property: sort.property },
        ...rest,
      ]
    : rest;
  view.sorts = sorts.length ? sorts : undefined;
}

/* the first condition of a view's filter is set or taken away; what is after it stays */
export function filterBy(doc: KnowledgeTableDocument, view: TableView, property: string, is: string): void {
  const first = view.filter?.[0];
  const rest = (view.filter ?? []).slice(first && !('conditions' in first) ? 1 : 0);
  const by = doc.properties.find(one => one.id === property);
  const filter = by ? [conditionOf(by, is), ...rest] : rest;
  view.filter = filter.length ? filter : undefined;
}

/* gives a row a value for a property, under the key of the property's type; an empty one is no value, and the row
   has no cell for it then */
export function setValue(
  row: TableRow,
  property: Pick<TableProperty, 'id' | 'type' | 'limit'>,
  value: TableValue,
): void {
  const cells = row.cells ?? [];
  const at = cells.findIndex(cell => cell.property === property.id);
  const list = typeof value === 'object' ? value : [];
  const empty = value === '' || value === false || (typeof value === 'object' && !list.length);
  const cell: TableCell = { property: property.id };
  if (property.type === 'multipleSelection') {
    cell.options = list.map(option => ({ option }));
  } else if (property.type === 'relation') {
    cell.rows = list.map(one => ({ row: one }));
  } else if (property.type === 'checkbox') {
    cell.checked = true;
  } else if (property.type === 'number') {
    cell.number = Number(value);
  } else {
    cell[KEYS[property.type] as 'text'] = String(value);
  }
  if (empty) {
    if (at >= 0) {
      cells.splice(at, 1);
    }
  } else if (at >= 0) {
    cells[at] = cell;
  } else {
    cells.push(cell);
  }
  if (cells.length) {
    row.cells = cells;
  } else {
    delete row.cells;
  }
}

export type Property = DeepReadonly<TableProperty>;

/* the condition that asks a property to have a value */
export function conditionOf(property: Property, is: string): TableCondition {
  const by = property.id;
  if (property.type === 'checkbox') {
    return { property: by, operator: is === 'true' ? 'is-checked' : 'is-not-checked' };
  }
  if (!is) {
    return { property: by, operator: 'is-empty' };
  }
  if (property.type === 'multipleSelection') {
    return { property: by, operator: 'contains', options: [{ option: is }] };
  }
  if (property.type === 'relation') {
    return { property: by, operator: 'contains', rows: [{ row: is }] };
  }
  if (property.type === 'number') {
    return Number.isFinite(Number(is))
      ? { property: by, operator: 'equals', number: Number(is) }
      : { property: by, operator: 'is-empty' };
  }
  return { property: by, operator: 'is', [KEYS[property.type]]: is };
}

/* what a view filters by: the first condition of its filter, as the property and the value a row has to have for it.
   A tick is "true" or nothing, and nothing is a row without a value. */
export function filterIn(doc: Doc, view: View | undefined): { property: Property; is: string } | undefined {
  const first = view?.filter?.[0];
  if (!first || 'conditions' in first) {
    return undefined;
  }
  const property = doc.properties.find(one => one.id === first.property);
  if (!property) {
    return undefined;
  }
  switch (first.operator) {
    case 'is-checked':
      return { property, is: 'true' };
    case 'is-not-checked':
    case 'is-empty':
      return { property, is: '' };
    case 'is':
    case 'equals':
    case 'contains':
      return { property, is: listOf(held(first, property.type))[0] ?? '' };
    default:
      return undefined;
  }
}
