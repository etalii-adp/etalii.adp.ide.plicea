/* What the designer of a knowledge table looks like: the views of the table as tabs, a column for each property with
   the sign of its type, a row for each thing that is known, with every cell shown as its type asks and changed in its
   place, a row that adds one, and under each column what it comes to. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../../common/icons.tsx';
import type { DeepReadonly, Item } from '../../../ide/types';
import type { Shown } from '../../../ide/tools/shared';
import { Leads, Search, Side } from '../../../ide/tools/shared.tsx';
import type {
  KnowledgeTableDocument,
  TableCell,
  TableCellKey,
  TableCondition,
  TableProperty,
  TablePropertyType,
  TableRow,
  TableView,
} from './tools-document';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;
type View = DeepReadonly<TableView>;

/* what a row has for a property, as the table shows and changes it: a text, a number, a tick, or several: the ids of
   options, or the ids of rows */
export type TableValue = string | number | boolean | string[];

/* what each type of property is called, and its sign */
export const TYPES: Record<TablePropertyType, { label: string; icon: string }> = {
  text: { label: 'Text', icon: 'text' },
  number: { label: 'Number', icon: 'hash' },
  selection: { label: 'Selection', icon: 'bookmark' },
  multipleSelection: { label: 'Multiple selection', icon: 'checklist' },
  checkbox: { label: 'Checkbox', icon: 'checkbox' },
  date: { label: 'Date', icon: 'calendar' },
  dateTime: { label: 'Date and time', icon: 'calendar' },
  time: { label: 'Time', icon: 'clock' },
  relation: { label: 'Relation', icon: 'join' },
  link: { label: 'Link', icon: 'link' },
};
/* the property that names the rows is a text, and is called and signed as what it is */
const TITLE = { label: 'Title', icon: 'tagi' };
export const signOf = (property: Property): { label: string; icon: string } =>
  property.title ? TITLE : TYPES[property.type];
/* the types a property is added as and changed to */
export const OFFERED: readonly TablePropertyType[] = [
  'text',
  'number',
  'selection',
  'multipleSelection',
  'checkbox',
  'date',
  'relation',
  'link',
];
/* the colours the options of a selection get by turns when they are made */
export const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red'];

/* the key a cell holds the value of a property under, by the type of the property */
const KEYS: Record<TablePropertyType, TableCellKey> = {
  text: 'text',
  number: 'number',
  checkbox: 'checked',
  date: 'date',
  dateTime: 'dateTime',
  time: 'time',
  selection: 'option',
  multipleSelection: 'options',
  relation: 'rows',
  link: 'item',
};
/* what a cell, or the condition of a filter, holds for a property of a type; a value under the key of another type
   is not one of this type, and shows as none */
const held = (cell: DeepReadonly<TableCell> | undefined, type: TablePropertyType): TableValue | undefined => {
  if (!cell) return undefined;
  if (type === 'multipleSelection') return cell.options?.map(one => one.option);
  if (type === 'relation') return cell.rows?.map(one => one.row);
  return cell[KEYS[type]] as string | number | boolean | undefined;
};
/* what a row has for a property */
export const valueOf = (row: Row, property: Property): TableValue | undefined =>
  held(
    row.cells?.find(cell => cell.property === property.id),
    property.type,
  );
/* a value as the several it holds, and as a text */
export const listOf = (value: DeepReadonly<TableValue> | undefined): readonly string[] =>
  typeof value === 'object' ? value : value === undefined || value === false || value === '' ? [] : [String(value)];
export const textOf = (value: DeepReadonly<TableValue> | undefined): string =>
  typeof value === 'object' ? value.join(', ') : value === undefined || value === false ? '' : String(value);
/* the property that names the rows of a table, and what a row is called by it */
export const titleIn = (doc: Doc): Property | undefined => doc.properties.find(property => property.title);
export const titleOf = (doc: Doc, row: Row): string => {
  const title = titleIn(doc);
  return (title && textOf(valueOf(row, title))) || 'Untitled';
};
/* what an option of a property is called, and its colour as the table draws it: the colour it names, where the
   table has that colour, and the plain one where it names none */
export const optionName = (property: Property, id: string): string =>
  property.options?.find(option => option.id === id)?.name ?? id;
export const colourOf = (property: Property, id: string): string => {
  const option = property.options?.find(one => one.id === id);
  if (!option) return COLOURS[id.length % COLOURS.length];
  return option.colour && COLOURS.includes(option.colour) ? option.colour : 'muted';
};
/* a value as it reads: an option by its name */
const saidOf = (property: Property, value: TableValue | undefined): string =>
  property.type === 'selection' || property.type === 'multipleSelection'
    ? listOf(value)
        .map(id => optionName(property, id))
        .join(', ')
    : textOf(value);

/* the properties a view shows, in its order: the columns it lists first, the others after them as the table has
   them, without the ones it hides */
export function columnsIn(doc: Doc, view: View | undefined): Property[] {
  const listed = (view?.columns ?? []).map(column => column.property);
  const hidden = new Set(
    (view?.columns ?? []).filter(column => column.visible === false).map(column => column.property),
  );
  return [
    ...listed.flatMap(id => doc.properties.find(property => property.id === id) ?? []),
    ...doc.properties.filter(property => !listed.includes(property.id)),
  ].filter(property => !hidden.has(property.id));
}
/* what a view filters by: the first condition of its filter, as the property and the value a row has to have for it.
   A tick is "true" or nothing, and nothing is a row without a value. */
export function filterIn(doc: Doc, view: View | undefined): { property: Property; is: string } | undefined {
  const first = view?.filter?.[0];
  if (!first || 'conditions' in first) return undefined;
  const property = doc.properties.find(one => one.id === first.property);
  if (!property) return undefined;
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
/* the condition that asks a property to have a value */
export function conditionOf(property: Property, is: string): TableCondition {
  const by = property.id;
  if (property.type === 'checkbox') return { property: by, operator: is === 'true' ? 'is-checked' : 'is-not-checked' };
  if (!is) return { property: by, operator: 'is-empty' };
  if (property.type === 'multipleSelection') return { property: by, operator: 'contains', options: [{ option: is }] };
  if (property.type === 'relation') return { property: by, operator: 'contains', rows: [{ row: is }] };
  if (property.type === 'number')
    return Number.isFinite(Number(is))
      ? { property: by, operator: 'equals', number: Number(is) }
      : { property: by, operator: 'is-empty' };
  return { property: by, operator: 'is', [KEYS[property.type]]: is };
}
/* whether a row has the value a view filters by */
const passes = (row: Row, property: Property, is: string): boolean => {
  const value = valueOf(row, property);
  if (property.type === 'checkbox') return (is === 'true') === !!value;
  if (typeof value === 'object') return is ? value.includes(is) : !value.length;
  return textOf(value) === is;
};
/* the rows a view shows, in its order: those that pass its filter and hold what is searched for, by its first sort */
export function rowsIn(doc: Doc, view: View | undefined, search = ''): Row[] {
  const filter = filterIn(doc, view);
  const first = view?.sorts?.[0];
  const sort = first && doc.properties.find(property => property.id === first.property);
  const find = search.trim().toLowerCase();
  const rows = doc.rows.filter(
    row =>
      (!filter || passes(row, filter.property, filter.is)) &&
      (!find || doc.properties.some(property => saidOf(property, valueOf(row, property)).toLowerCase().includes(find))),
  );
  if (!sort) return rows;
  const order = (a: Row, b: Row): number =>
    sort.type === 'number'
      ? (Number(valueOf(a, sort)) || 0) - (Number(valueOf(b, sort)) || 0)
      : saidOf(sort, valueOf(a, sort)).localeCompare(saidOf(sort, valueOf(b, sort)));
  return [...rows].sort((a, b) => (first.direction === 'descending' ? order(b, a) : order(a, b)));
}
/* what a column comes to, under it */
const total = (property: Property, rows: readonly Row[]): string => {
  const values = rows.map(row => valueOf(row, property));
  if (property.title) return `Count ${rows.length}`;
  if (property.type === 'number') {
    const numbers = values.filter(value => typeof value === 'number');
    return numbers.length ? `Range ${Math.min(...numbers)} to ${Math.max(...numbers)}` : '';
  }
  if (property.type === 'checkbox') return `Checked ${values.filter(Boolean).length}`;
  if (property.type === 'selection' || property.type === 'multipleSelection')
    return `Unique ${new Set(values.flatMap(listOf)).size}`;
  return '';
};

/* gives a row a value for a property, under the key of the property's type; an empty one is no value, and the row
   has no cell for it then */
export function setValue(row: TableRow, property: Pick<TableProperty, 'id' | 'type'>, value: TableValue): void {
  const cells = row.cells ?? [];
  const at = cells.findIndex(cell => cell.property === property.id);
  const list = typeof value === 'object' ? value : [];
  const empty = value === '' || value === false || (typeof value === 'object' && !list.length);
  const cell: TableCell = { property: property.id };
  if (property.type === 'multipleSelection') cell.options = list.map(option => ({ option }));
  else if (property.type === 'relation') cell.rows = list.map(one => ({ row: one }));
  else if (property.type === 'checkbox') cell.checked = true;
  else if (property.type === 'number') cell.number = Number(value);
  else cell[KEYS[property.type] as 'text'] = String(value);
  if (empty) {
    if (at >= 0) cells.splice(at, 1);
  } else if (at >= 0) cells[at] = cell;
  else cells.push(cell);
  if (cells.length) row.cells = cells;
  else delete row.cells;
}

/* What the table is drawn with, beside what every tool is: which of its views shows, the table a relation names rows
   of, with the item that holds it (the document is undefined while it is on its way), and what adds a row or a
   view. */
export interface TableShown extends Shown<KnowledgeTableDocument> {
  view: number;
  related: (property: Property) => { item: Item | undefined; doc: Doc | null | undefined };
  add: (entry: 'row' | 'view') => void;
}

/* one cell, as the type of its property shows it */
const Cell = ({
  shown,
  property,
  row,
}: {
  shown: TableShown;
  property: Property;
  row: Row;
}): VNode | string | readonly (VNode | string)[] => {
  const { locked, change, named, open, pick } = shown;
  const value = valueOf(row, property);
  const set = (to: TableValue): void =>
    void change(doc => {
      const found = doc.rows.find(other => other.id === row.id);
      if (found) setValue(found, property, to);
    });
  const mark = { 'data-c': property.id, 'aria-label': property.name, disabled: locked };
  switch (property.type) {
    case 'text':
    case 'dateTime':
    case 'time':
      return (
        <input
          class={'in cell' + (property.title ? ' ttl' : '')}
          {...mark}
          value={textOf(value)}
          onChange={event => set(event.currentTarget.value.trim())}
        />
      );
    case 'number':
      return (
        <input
          class="in cell num"
          {...mark}
          inputMode="decimal"
          value={textOf(value)}
          onChange={event => {
            const typed = event.currentTarget.value.trim();
            if (!typed) set('');
            else if (Number.isFinite(Number(typed))) set(Number(typed));
            else event.currentTarget.value = textOf(value);
          }}
        />
      );
    case 'date':
      return (
        <input
          class="in cell"
          type="date"
          {...mark}
          value={textOf(value)}
          onChange={event => set(event.currentTarget.value)}
        />
      );
    case 'checkbox':
      /* The click that ticks a box also marks its row, and the row is drawn again before the box says that it
         changed: by then the box shows what the row holds again, so the tick is the other of what the row holds. */
      return <input type="checkbox" {...mark} checked={!!value} onChange={() => set(!value)} />;
    case 'selection': {
      const chosen = textOf(value);
      const options = (property.options ?? []).map(option => option.id);
      return (
        <select
          class={'km-pick' + (chosen ? ' c-' + colourOf(property, chosen) : ' none')}
          {...mark}
          value={chosen}
          onChange={event => set(event.currentTarget.value)}
        >
          <option value=""></option>
          {(options.includes(chosen) || !chosen ? options : [...options, chosen]).map(option => (
            <option value={option}>{optionName(property, option)}</option>
          ))}
        </select>
      );
    }
    case 'multipleSelection':
      return listOf(value).map(option => (
        <span class={'pill c-' + colourOf(property, option)}>{optionName(property, option)}</span>
      ));
    case 'relation': {
      const { item, doc } = shown.related(property);
      return listOf(value).map(id => {
        const other = doc?.rows.find(one => one.id === id);
        return other && doc && item ? (
          <button
            class="lnk km-rel"
            data-rel={id}
            title={item === shown.item ? undefined : `Open ${item.name}`}
            onClick={event => {
              event.stopPropagation();
              if (item === shown.item) pick(`r.${id}`);
              else open(item);
            }}
          >
            {titleOf(doc, other)}
          </button>
        ) : (
          ''
        );
      });
    }
    case 'link':
      return <Leads to={named(textOf(value) || undefined)} open={open} />;
  }
};

export const Table = (shown: TableShown): VNode => {
  const { picked, pick, locked, add } = shown;
  const [search, find] = useState('');
  const doc = shown.doc;
  if (!doc) return <div class="tool"></div>;
  const view = doc.views[shown.view] as View | undefined;
  const properties = columnsIn(doc, view);
  const rows = rowsIn(doc, view, search);
  const filter = filterIn(doc, view);
  const sort = view?.sorts?.[0];
  const by = (id: string): string => doc.properties.find(property => property.id === id)?.name ?? '';
  /* what a view filters by, in words: a tick as checked, an option by its name, and no value as empty */
  const filtered = (): string => {
    if (!filter) return '';
    const { property, is } = filter;
    const says = is === 'true' ? 'checked' : is ? (property.options ? optionName(property, is) : is) : 'empty';
    return `${property.name} is ${says}`;
  };
  return (
    <div class="tool">
      <Side>
        <Search value={search} find={find} label="Search this table" />
      </Side>
      <div class="tb km-views">
        {doc.views.map((one, i) => (
          <button
            key={i}
            class={'km-view' + (i === shown.view ? ' on' : '') + (picked === `v.${i}` ? ' pk' : '')}
            data-el={`v.${i}`}
            onClick={() => pick(`v.${i}`)}
          >
            {ico('sheet')}
            {one.name}
          </button>
        ))}
        {locked ? (
          ''
        ) : (
          <button class="ib" id="km-view" title="Add a view" onClick={() => add('view')}>
            {ico('plus')}
          </button>
        )}
        <span class="sp"></span>
        {filter ? (
          <span class="chip" data-says="filter">
            {ico('filter')}
            {filtered()}
          </span>
        ) : (
          ''
        )}
        {sort ? (
          <span class="chip" data-says="sort">
            {ico(sort.direction === 'descending' ? 'down' : 'up')}
            {by(sort.property)}
          </span>
        ) : (
          ''
        )}
      </div>
      <div class="scroll">
        <table class="grid km-sheet">
          <thead>
            <tr>
              {properties.map(property => (
                <th
                  key={property.id}
                  class={'clk' + (picked === `p.${property.id}` ? ' on' : '')}
                  data-el={`p.${property.id}`}
                  title={`${property.name}: ${signOf(property).label}`}
                  onClick={() => pick(`p.${property.id}`)}
                >
                  {ico(signOf(property).icon)}
                  {property.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr
                key={row.id}
                class={'clk' + (picked === `r.${row.id}` ? ' on' : '')}
                data-el={`r.${row.id}`}
                onClick={() => picked === `r.${row.id}` || pick(`r.${row.id}`)}
              >
                {properties.map(property => (
                  <td key={property.id} class={'t-' + (property.title ? 'title' : property.type)}>
                    <Cell shown={shown} property={property} row={row} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            {locked ? (
              ''
            ) : (
              <tr class="km-new">
                <td colSpan={properties.length}>
                  <button id="km-row" onClick={() => add('row')}>
                    {ico('plus')}
                    New
                  </button>
                </td>
              </tr>
            )}
            <tr class="km-sums">
              {properties.map(property => (
                <td key={property.id} data-sum={property.id}>
                  {total(property, rows)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
