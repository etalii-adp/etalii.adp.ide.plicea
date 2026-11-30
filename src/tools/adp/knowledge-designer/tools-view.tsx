/* What the designer of a knowledge table looks like: the views of the table as tabs, a column for each property with
   the sign of its type, a row for each thing that is known, with every cell shown as its type asks and changed in its
   place, a row that adds one, and under each column what it comes to. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../../common/icons.tsx';
import type { DeepReadonly, Item } from '../../../ide/types';
import type { Shown } from '../../../ide/tools/shared';
import { Leads, ToolBar } from '../../../ide/tools/shared.tsx';
import type {
  KnowledgeTableDocument,
  TableProperty,
  TablePropertyType,
  TableRow,
  TableValue,
  TableView,
} from './tools-document';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;

/* what each type of property is called, and its sign */
export const TYPES: Record<TablePropertyType, { label: string; icon: string }> = {
  title: { label: 'Title', icon: 'tagi' },
  text: { label: 'Text', icon: 'text' },
  number: { label: 'Number', icon: 'hash' },
  selection: { label: 'Selection', icon: 'bookmark' },
  multipleSelection: { label: 'Multiple selection', icon: 'checklist' },
  checkbox: { label: 'Checkbox', icon: 'checkbox' },
  date: { label: 'Date', icon: 'calendar' },
  relation: { label: 'Relation', icon: 'join' },
  link: { label: 'Link', icon: 'link' },
};
/* the colours the options of a selection get by turns, where they name none */
export const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red'];

/* a value as the several it holds, and as a text */
export const listOf = (value: DeepReadonly<TableValue> | undefined): readonly string[] =>
  typeof value === 'object' ? value : value === undefined || value === false || value === '' ? [] : [String(value)];
export const textOf = (value: DeepReadonly<TableValue> | undefined): string =>
  typeof value === 'object' ? value.join(', ') : value === undefined || value === false ? '' : String(value);
/* the property that names the rows of a table, and what a row is called by it */
export const titleIn = (doc: Doc): Property | undefined => doc.properties.find(property => property.type === 'title');
export const titleOf = (doc: Doc, row: Row): string => textOf(row.values[titleIn(doc)?.id ?? '']) || 'Untitled';
/* the colour of an option of a property */
export const colourOf = (property: Property, option: string): string => {
  const at = (property.options ?? []).findIndex(one => one.name === option);
  return property.options?.[at]?.colour ?? COLOURS[(at < 0 ? option.length : at) % COLOURS.length];
};

/* whether a row has the value a view filters by */
const passes = (row: Row, property: Property | undefined, is: string): boolean => {
  if (!property) return true;
  const value = row.values[property.id];
  if (property.type === 'checkbox') return (is === 'true') === !!value;
  if (typeof value === 'object') return is ? value.includes(is) : !value.length;
  return textOf(value) === is;
};
/* the rows a view shows, in its order: those that pass its filter and hold what is searched for */
export function rowsIn(doc: Doc, view: DeepReadonly<TableView> | undefined, search = ''): Row[] {
  const by = (id: string | undefined): Property | undefined => doc.properties.find(property => property.id === id);
  const filter = view?.filter;
  const sort = view?.sort && by(view.sort.property);
  const find = search.trim().toLowerCase();
  const rows = doc.rows.filter(
    row =>
      (!filter || passes(row, by(filter.property), filter.is)) &&
      (!find || Object.values(row.values).some(value => textOf(value).toLowerCase().includes(find))),
  );
  if (!sort) return rows;
  const order = (a: Row, b: Row): number =>
    sort.type === 'number'
      ? (Number(a.values[sort.id]) || 0) - (Number(b.values[sort.id]) || 0)
      : textOf(a.values[sort.id]).localeCompare(textOf(b.values[sort.id]));
  return [...rows].sort((a, b) => (view.sort?.descending ? order(b, a) : order(a, b)));
}
/* what a column comes to, under it */
const total = (property: Property, rows: readonly Row[]): string => {
  const values = rows.map(row => row.values[property.id]);
  if (property.type === 'title') return `Count ${rows.length}`;
  if (property.type === 'number') {
    const numbers = values.filter(value => typeof value === 'number');
    return numbers.length ? `Range ${Math.min(...numbers)} to ${Math.max(...numbers)}` : '';
  }
  if (property.type === 'checkbox') return `Checked ${values.filter(Boolean).length}`;
  if (property.type === 'selection' || property.type === 'multipleSelection')
    return `Unique ${new Set(values.flatMap(listOf)).size}`;
  return '';
};

/* gives a row a value for a property; an empty one is no value */
export function setValue(row: TableRow, property: string, value: TableValue): void {
  if (value === '' || value === false || (typeof value === 'object' && !value.length)) delete row.values[property];
  else row.values[property] = value;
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
  const value = row.values[property.id];
  const set = (to: TableValue): void =>
    void change(doc => {
      const found = doc.rows.find(other => other.id === row.id);
      if (found) setValue(found, property.id, to);
    });
  const mark = { 'data-c': property.id, 'aria-label': property.name, disabled: locked };
  switch (property.type) {
    case 'title':
    case 'text':
      return (
        <input
          class={'in cell' + (property.type === 'title' ? ' ttl' : '')}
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
      const options = (property.options ?? []).map(option => option.name);
      return (
        <select
          class={'km-pick' + (chosen ? ' c-' + colourOf(property, chosen) : ' none')}
          {...mark}
          value={chosen}
          onChange={event => set(event.currentTarget.value)}
        >
          <option value=""></option>
          {(options.includes(chosen) || !chosen ? options : [...options, chosen]).map(option => (
            <option value={option}>{option}</option>
          ))}
        </select>
      );
    }
    case 'multipleSelection':
      return listOf(value).map(option => <span class={'pill c-' + colourOf(property, option)}>{option}</span>);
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
  const { item, picked, pick, locked, add } = shown;
  const [search, find] = useState('');
  const doc = shown.doc;
  if (!doc) return <ToolBar item={item} />;
  const view = doc.views[shown.view] as DeepReadonly<TableView> | undefined;
  const properties = doc.properties.filter(property => !view?.hidden?.includes(property.id));
  const rows = rowsIn(doc, view, search);
  const by = (id: string): string => doc.properties.find(property => property.id === id)?.name ?? '';
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${doc.rows.length} rows, ${doc.properties.length} properties, ${doc.views.length} views`}</span>
      </ToolBar>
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
        {view?.filter ? (
          <span class="chip" data-says="filter">
            {ico('filter')}
            {`${by(view.filter.property)} is ${view.filter.is === 'true' ? 'checked' : view.filter.is || 'empty'}`}
          </span>
        ) : (
          ''
        )}
        {view?.sort ? (
          <span class="chip" data-says="sort">
            {ico(view.sort.descending ? 'down' : 'up')}
            {by(view.sort.property)}
          </span>
        ) : (
          ''
        )}
        <label class="km-find">
          {ico('search')}
          <input
            class="in"
            placeholder="Search"
            aria-label="Search this table"
            value={search}
            onInput={event => find(event.currentTarget.value)}
          />
        </label>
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
                  title={`${property.name}: ${TYPES[property.type].label}`}
                  onClick={() => pick(`p.${property.id}`)}
                >
                  {ico(TYPES[property.type].icon)}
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
                  <td key={property.id} class={'t-' + property.type}>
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
