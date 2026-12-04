/* What the designer of a knowledge table looks like: the bar of its views, with the views as tabs, what the view that
   shows is kept to and sorted by as items, the search and the settings of the view, whose editors open under the bar;
   and the sheet: a column for each property with the sign of its type, a row for each thing that is known, under the
   heading of its group where the view has groups, with every cell shown as its type asks and changed in its place, a
   row that adds one, and under each column what it comes to. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { follow, still } from '../../../common/drag';
import { ico } from '../../../common/icons.tsx';
import { menu, type MenuEntry } from '../../../common/popups';
import type { DeepReadonly, Item } from '../../../ide/types';
import type { Shown } from '../../../ide/tools/shared';
import { Leads } from '../../../ide/tools/shared.tsx';
import type {
  KnowledgeTableDocument,
  TableCell,
  TableCondition,
  TableFilter,
  TableOperator,
  TableProperty,
  TablePropertyType,
  TableRow,
  TableView,
} from './tools-document';
import {
  addCondition,
  addFilterGroup,
  addSort,
  conditionAt,
  deleteView,
  duplicateView,
  groupBy,
  hideEmptyGroups,
  moveGroup,
  moveSort,
  moveView,
  removeCondition,
  removeSort,
  renameView,
  setColumn,
  setCondition,
  setGroup,
  setMatch,
  setSortDirection,
  ungroup,
  unsetGroup,
  type Compared,
  type Outcome,
} from './tools-operations';
import {
  columnsIn,
  comparesNothing,
  comparisonsOf,
  groupable,
  groupsIn,
  held,
  KEYS,
  listOf,
  NO_VALUE,
  optionName,
  rowsIn,
  saidOf,
  textOf,
  titleOf,
  valueOf,
  type Named,
  type TableGroup,
  type TableValue,
} from './tools-query';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;
type View = DeepReadonly<TableView>;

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

/* the colour of an option as the table draws it: the colour it names, where the table has that colour, and the plain
   one where it names none */
export const colourOf = (property: Property, id: string): string => {
  const option = property.options?.find(one => one.id === id);
  if (!option) return COLOURS[id.length % COLOURS.length];
  return option.colour && COLOURS.includes(option.colour) ? option.colour : 'muted';
};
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
   of, with the item that holds it (the document is undefined while it is on its way), what the table names outside
   itself is called, what adds a row or a view, what shows another view, and what does an operation of the table: one
   that is refused says why and changes nothing, one that leaves the table as it is writes nothing, and any other is
   one change, after which the element pick answers is marked. */
export interface TableShown extends Shown<KnowledgeTableDocument> {
  view: number;
  names: Named;
  related: (property: Property) => { item: Item | undefined; doc: Doc | null | undefined };
  add: (entry: 'row' | 'view') => void;
  show: (view: string) => void;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
}

/* what a comparison is called, between a property and what it is compared with */
export const COMPARES: Record<TableOperator, string> = {
  is: 'is',
  'is-not': 'is not',
  contains: 'contains',
  'does-not-contain': 'does not contain',
  'starts-with': 'starts with',
  'ends-with': 'ends with',
  equals: '=',
  'does-not-equal': '≠',
  'greater-than': '>',
  'less-than': '<',
  'at-least': '≥',
  'at-most': '≤',
  'is-checked': 'is checked',
  'is-not-checked': 'is not checked',
  'is-before': 'is before',
  'is-after': 'is after',
  'is-on-or-before': 'is on or before',
  'is-on-or-after': 'is on or after',
  'is-empty': 'is empty',
  'is-not-empty': 'is not empty',
};
/* What a condition of a filter says, in words: an option by its name, a related row by its title; a group of
   conditions by how many it holds. Nothing for a condition by a property that is gone. */
export function saysOf(doc: Doc, one: DeepReadonly<TableFilter>, names: Named): string {
  if ('conditions' in one) {
    const count = one.conditions.length;
    return `${one.match === 'any' ? 'Any' : 'All'} of ${count} ${count === 1 ? 'condition' : 'conditions'}`;
  }
  const property = doc.properties.find(other => other.id === one.property);
  if (!property) return '';
  const value = comparesNothing(one.operator) ? [] : saidOf(doc, property, held(one, property.type), names);
  return [property.name, COMPARES[one.operator], value.join(', ')].filter(Boolean).join(' ');
}
/* the value a condition compares with, under the key a cell of its property would use; no value is no key */
function comparedOf(property: Property, value: DeepReadonly<TableValue> | undefined): Compared {
  const list = listOf(value);
  if (!list.length) return {};
  switch (property.type) {
    case 'multipleSelection':
      return { options: list.map(option => ({ option })) };
    case 'relation':
      return { rows: list.map(row => ({ row })) };
    case 'number':
      return { number: Number(list[0]) };
    case 'checkbox':
    case 'link':
      return {};
    default:
      return { [KEYS[property.type]]: list[0] };
  }
}

/* True right after something was dragged to another place: the click that ends the drag is no press. */
let dragged = false;
/* A press on one of several things that stand beside each other (across) or under each other, which becomes a drag
   once the pointer moves: mine is the one that is pressed, and the others are what stands with it and has a key. While
   it is dragged the one it would come after is marked, or the first where it would be first, and letting go tells
   done the key of the one it comes after, or nothing for the first place. */
function dragAmong(
  event: PointerEvent,
  mine: HTMLElement | null,
  across: boolean,
  done: (after: string | undefined) => void,
): void {
  const all = [...(mine?.parentElement?.children ?? [])].filter(
    (one): one is HTMLElement => one instanceof HTMLElement && one.dataset.key !== undefined,
  );
  if (event.button !== 0 || !mine || all.length < 2) return;
  let after: string | undefined;
  let moving = false;
  const clear = (): void => all.forEach(one => one.classList.remove('to', 'tof', 'drag'));
  follow(event, event.currentTarget as HTMLElement, {
    move(dx, dy, at) {
      if (!moving && still(dx, dy)) return;
      moving = true;
      clear();
      mine.classList.add('drag');
      const point = across ? at.clientX : at.clientY;
      const others = all.filter(one => one !== mine);
      const last = others
        .filter(one => {
          const box = one.getBoundingClientRect();
          return (across ? box.left + box.width / 2 : box.top + box.height / 2) < point;
        })
        .pop();
      after = last?.dataset.key;
      (last ?? others[0]).classList.add(last ? 'to' : 'tof');
    },
    up() {
      clear();
      if (!moving) return;
      dragged = true;
      setTimeout(() => (dragged = false));
      done(after);
    },
    cancel: clear,
  });
}
/* the menu of a button, under it */
const menuUnder = (button: HTMLElement, items: MenuEntry[]): void => {
  const box = button.getBoundingClientRect();
  menu(items, box.left, box.bottom + 3);
};
/* a field that is typed in as soon as it shows: it starts with a text, where one is given, all of it selected */
const typedIn =
  (starts?: string) =>
  (field: HTMLInputElement | null): void => {
    if (!field || field.dataset.on) return;
    field.dataset.on = '1';
    if (starts !== undefined) field.value = starts;
    field.focus();
    field.select();
  };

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

/* what is drawn of a table is handed: what the tool is drawn with, the table, and the view that shows */
interface Of {
  shown: TableShown;
  doc: Doc;
  view: View;
}
/* the editors of a view, which open under the bar, one at a time: what each is called, and its sign */
type Editing = 'columns' | 'filter' | 'sort' | 'group';
const EDITORS: readonly (readonly [Editing, string, string])[] = [
  ['columns', 'Property visibility', 'eye'],
  ['filter', 'Filter', 'filter'],
  ['sort', 'Sort', 'up'],
  ['group', 'Group', 'list'],
];
const TITLE_STAYS = 'The column that names a row is always there.';
const GONE_PROPERTY = 'A property that is no longer in the table';
/* the properties of a table as the lines of a menu, each choosing itself */
const propertiesAs = (properties: readonly Property[], choose: (property: Property) => void): MenuEntry[] =>
  properties.map(property => ({
    label: property.name,
    icon: signOf(property).icon,
    action: () => choose(property),
  }));

/* The tabs of the views, which end in the button that adds one. A press on the tab of another view shows that view,
   and a press on the tab of the view that shows opens its menu; a tab is dragged to another place among the tabs, and
   its menu moves it too. A view is named in its tab. */
const Tabs = ({
  shown,
  doc,
  naming,
  name,
}: {
  shown: TableShown;
  doc: Doc;
  naming: string;
  name: (view: string) => void;
}): VNode => {
  const { picked, pick, locked, act, show, add } = shown;
  /* the element a view is, wherever its tab is afterwards */
  const tabOf =
    (id: string) =>
    (after: Doc): string =>
      `v.${after.views.findIndex(one => one.id === id)}`;
  const lines = (one: View, i: number): MenuEntry[] => {
    const [before, next] = [doc.views[i - 2]?.id, doc.views[i + 1]?.id];
    return [
      { label: 'Rename', icon: 'edit', action: () => name(one.id) },
      { label: 'Duplicate', action: () => act(table => duplicateView(table, one.id)) },
      '-',
      {
        label: 'Move left',
        disabled: i === 0,
        action: () => act(table => moveView(table, one.id, before), tabOf(one.id)),
      },
      {
        label: 'Move right',
        disabled: i === doc.views.length - 1,
        action: () => act(table => moveView(table, one.id, next), tabOf(one.id)),
      },
      /* a table keeps one view at least */
      doc.views.length > 1 && '-',
      doc.views.length > 1 && {
        label: 'Delete',
        action: () =>
          act(
            table => deleteView(table, one.id),
            () => '',
          ),
      },
    ];
  };
  /* the name that was typed is the view's, unless it is left with Escape; it is asked once */
  const named = (id: string, field: HTMLInputElement, keep: boolean): void => {
    if (field.dataset.done) return;
    field.dataset.done = '1';
    name('');
    if (keep) act(table => renameView(table, id, field.value));
  };
  return (
    <>
      {doc.views.map((one, i) =>
        naming === one.id && !locked ? (
          <span key={one.id} class="km-view on" data-el={`v.${i}`} data-key={one.id}>
            {ico('sheet')}
            <input
              class="in km-name"
              aria-label="Name of the view"
              ref={typedIn(one.name)}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== 'Escape') return;
                event.stopPropagation();
                named(one.id, event.currentTarget, event.key === 'Enter');
              }}
              onBlur={event => named(one.id, event.currentTarget, true)}
            />
          </span>
        ) : (
          <button
            key={one.id}
            class={'km-view' + (i === shown.view ? ' on' : '') + (picked === `v.${i}` ? ' pk' : '')}
            data-el={`v.${i}`}
            data-key={one.id}
            onPointerDown={event =>
              locked ||
              dragAmong(event, event.currentTarget, true, after =>
                act(table => moveView(table, one.id, after), tabOf(one.id)),
              )
            }
            onClick={event => {
              if (dragged) return;
              if (i !== shown.view) {
                show(one.id);
                return;
              }
              const tab = event.currentTarget;
              if (picked !== `v.${i}`) pick(`v.${i}`);
              if (!locked) menuUnder(tab, lines(one, i));
            }}
          >
            {ico('sheet')}
            {one.name}
          </button>
        ),
      )}
      {locked ? (
        ''
      ) : (
        <button class="ib" id="km-view" title="Add a view" onClick={() => add('view')}>
          {ico('plus')}
        </button>
      )}
    </>
  );
};

/* The items of the bar: each sort of the view and each condition of its filter, in words. A press on one opens its
   editor, and its × removes it; a table that cannot be changed only says them. */
const Items = ({ shown, doc, view, edit }: Of & { edit: (editor: Editing) => void }): VNode => {
  const { locked, act, names } = shown;
  const item = (
    says: 'filter' | 'sort',
    at: number,
    icon: string,
    words: string,
    remove: (table: KnowledgeTableDocument) => Outcome,
  ): VNode =>
    locked ? (
      <span class="chip" data-says={says} data-at={at}>
        {ico(icon)}
        {words}
      </span>
    ) : (
      <span class="chip" data-says={says} data-at={at}>
        <button
          class="km-item"
          title={says === 'sort' ? 'Change the sorts' : 'Change the filter'}
          onClick={() => edit(says)}
        >
          {ico(icon)}
          {words}
        </button>
        <button
          class="ib km-x"
          title={says === 'sort' ? 'Remove this sort' : 'Remove this condition'}
          onClick={() => act(remove)}
        >
          {ico('x')}
        </button>
      </span>
    );
  return (
    <>
      {(view.filter ?? []).map((one, i) => {
        const words = saysOf(doc, one, names);
        return words ? item('filter', i, 'filter', words, table => removeCondition(table, view.id, [i])) : '';
      })}
      {(view.sorts ?? []).map((sort, i) => {
        const property = doc.properties.find(one => one.id === sort.property);
        return property
          ? item('sort', i, sort.direction === 'descending' ? 'down' : 'up', property.name, table =>
              removeSort(table, view.id, i),
            )
          : '';
      })}
    </>
  );
};

/* The editor of the properties a view shows: each with a tick. The property that names a row is always shown. */
const Columns = ({ shown, doc, view }: Of): VNode => (
  <div class="km-list">
    {doc.properties.map(property => {
      const hidden =
        !property.title && !!view.columns?.some(one => one.property === property.id && one.visible === false);
      return (
        <label key={property.id} class="km-line" title={property.title ? TITLE_STAYS : undefined}>
          <input
            type="checkbox"
            data-shows={property.id}
            checked={!hidden}
            disabled={!!property.title}
            onChange={() => shown.act(table => setColumn(table, view.id, property.id, { visible: hidden }))}
          />
          {ico(signOf(property).icon)}
          <span>{property.name}</span>
        </label>
      );
    })}
  </div>
);

/* One condition of a filter: its property, its comparison, of the ones the type of the property has, and what it
   compares with, as that type is given. A condition by a property that is gone says so, and is only removed. */
const Condition = ({
  shown,
  doc,
  view,
  at,
  condition,
}: Of & { at: readonly number[]; condition: DeepReadonly<TableCondition> }): VNode => {
  const { act } = shown;
  const key = at.join('.');
  const property = doc.properties.find(one => one.id === condition.property);
  const remove = (
    <button
      class="ib"
      title="Remove this condition"
      data-drop={key}
      onClick={() => act(table => removeCondition(table, view.id, at))}
    >
      {ico('x')}
    </button>
  );
  if (!property)
    return (
      <div class="km-line km-cond" data-cond={key}>
        <span class="km-none">{GONE_PROPERTY}</span>
        <span class="sp"></span>
        {remove}
      </div>
    );
  const value = held(condition, property.type);
  const first = listOf(value)[0] ?? '';
  /* what a condition compares with is set with the comparison the table has for it, and its comparison with the value
     the table has: what was drawn is a moment old when one follows the other fast */
  const set = (to: TableValue): void =>
    act(table =>
      setCondition(
        table,
        view.id,
        at,
        conditionAt(table, view.id, at)?.operator ?? condition.operator,
        comparedOf(property, to),
      ),
    );
  const offered = comparisonsOf(property.type);
  /* the rows a relation chooses from */
  const related = property.type === 'relation' ? shown.related(property).doc : undefined;
  const choices: readonly (readonly [string, string])[] | undefined =
    property.type === 'selection' || property.type === 'multipleSelection'
      ? (property.options ?? []).map(option => [option.id, option.name] as const)
      : related
        ? related.rows.map(row => [row.id, titleOf(related, row)] as const)
        : undefined;
  const label = `What ${property.name} is compared with`;
  return (
    <div class="km-line km-cond" data-cond={key}>
      <select
        class="in"
        aria-label="Property"
        data-by={key}
        value={property.id}
        onChange={event => {
          const next = doc.properties.find(one => one.id === event.currentTarget.value);
          if (!next) return;
          /* another property is another condition: it is added, and this one goes */
          act(table => {
            const added = addCondition(table, view.id, at.slice(0, -1), {
              property: next.id,
              operator: comparisonsOf(next.type)[0],
            });
            return added.refused ? added : removeCondition(table, view.id, at);
          });
        }}
      >
        {doc.properties.map(one => (
          <option value={one.id}>{one.name}</option>
        ))}
      </select>
      <select
        class="in"
        aria-label="Comparison"
        data-compares={key}
        value={condition.operator}
        onChange={event => {
          const operator = event.currentTarget.value as TableOperator;
          act(table =>
            setCondition(
              table,
              view.id,
              at,
              operator,
              comparesNothing(operator)
                ? {}
                : comparedOf(property, held(conditionAt(table, view.id, at) ?? condition, property.type)),
            ),
          );
        }}
      >
        {(offered.includes(condition.operator) ? offered : [...offered, condition.operator]).map(operator => (
          <option value={operator}>{COMPARES[operator]}</option>
        ))}
      </select>
      {comparesNothing(condition.operator) ? (
        ''
      ) : choices ? (
        <select
          class="in"
          aria-label={label}
          data-value={key}
          value={first}
          onChange={event => {
            const chosen = event.currentTarget.value;
            set(property.type === 'selection' ? chosen : chosen ? [chosen] : []);
          }}
        >
          <option value=""></option>
          {(first && !choices.some(([id]) => id === first) ? [...choices, [first, first] as const] : choices).map(
            ([id, name]) => (
              <option value={id}>{name}</option>
            ),
          )}
        </select>
      ) : property.type === 'number' ? (
        <input
          class="in num"
          aria-label={label}
          data-value={key}
          inputMode="decimal"
          value={first}
          onChange={event => {
            const typed = event.currentTarget.value.trim();
            if (!typed) set('');
            else if (Number.isFinite(Number(typed))) set(Number(typed));
            else event.currentTarget.value = first;
          }}
        />
      ) : (
        <input
          class="in"
          {...(property.type === 'date' ? { type: 'date' } : property.type === 'time' ? { type: 'time' } : {})}
          aria-label={label}
          data-value={key}
          value={first}
          onChange={event => set(event.currentTarget.value.trim())}
        />
      )}
      <span class="sp"></span>
      {remove}
    </div>
  );
};
/* The conditions of a view, or of a group of them: whether all have to match or any one is enough, each condition
   and each group in it, and what adds one. A group is in a group as deep as the table allows, and no deeper. */
const Conditions = ({
  shown,
  doc,
  view,
  path,
  list,
  match,
}: Of & { path: readonly number[]; list: readonly DeepReadonly<TableFilter>[]; match: 'all' | 'any' }): VNode => {
  const { act } = shown;
  const key = path.join('.');
  return (
    <div class={'km-conds' + (path.length ? ' nested' : '')} data-conds={key}>
      <div class="km-line">
        <span>{path.length ? 'Rows that match' : 'Show the rows that match'}</span>
        <select
          class="in"
          aria-label="All or any"
          data-match={key}
          value={match}
          onChange={event => {
            const to = event.currentTarget.value === 'any' ? 'any' : 'all';
            act(table => setMatch(table, view.id, path, to));
          }}
        >
          <option value="all">all</option>
          <option value="any">any</option>
        </select>
        <span>of these</span>
        <span class="sp"></span>
        {path.length ? (
          <button
            class="ib"
            title="Remove this group"
            data-drop={key}
            onClick={() => act(table => removeCondition(table, view.id, path))}
          >
            {ico('x')}
          </button>
        ) : (
          ''
        )}
      </div>
      {list.map((one, i) =>
        'conditions' in one ? (
          <Conditions
            key={i}
            shown={shown}
            doc={doc}
            view={view}
            path={[...path, i]}
            list={one.conditions}
            match={one.match}
          />
        ) : (
          <Condition key={i} shown={shown} doc={doc} view={view} at={[...path, i]} condition={one} />
        ),
      )}
      <div class="km-line">
        <button
          class="lnk"
          data-add="condition"
          data-into={key}
          onClick={event =>
            menuUnder(
              event.currentTarget,
              propertiesAs(doc.properties, property =>
                act(table =>
                  addCondition(table, view.id, path, {
                    property: property.id,
                    operator: comparisonsOf(property.type)[0],
                  }),
                ),
              ),
            )
          }
        >
          {ico('plus')}
          Condition
        </button>
        {path.length < 2 ? (
          <button
            class="lnk"
            data-add="group"
            data-into={key}
            onClick={() => act(table => addFilterGroup(table, view.id, path))}
          >
            {ico('plus')}
            Group
          </button>
        ) : (
          ''
        )}
      </div>
    </div>
  );
};

/* The handle of a line that has a place among others: dragged, it takes the line to another place, and pressed, it
   opens the menu that moves the line too. */
const Handle = ({ lines, done }: { lines: () => MenuEntry[]; done: (after: string | undefined) => void }): VNode => (
  <button
    class="ib km-grip"
    title="Drag to another place, or press for the menu"
    onPointerDown={event => dragAmong(event, event.currentTarget.parentElement, false, done)}
    onClick={event => dragged || menuUnder(event.currentTarget, lines())}
  >
    {ico('more')}
  </button>
);

/* The editor of the sorts of a view, the first first: each with its direction, dragged to another place or moved by
   its menu, and what adds one. */
const Sorts = ({ shown, doc, view }: Of): VNode => {
  const { act } = shown;
  const sorts = view.sorts ?? [];
  const unsorted = doc.properties.filter(property => !sorts.some(sort => sort.property === property.id));
  return (
    <div class="km-list">
      {sorts.map((sort, i) => {
        const property = doc.properties.find(one => one.id === sort.property);
        return (
          <div key={i} class="km-line km-sort" data-key={i} data-sort={i}>
            <Handle
              done={after => act(table => moveSort(table, view.id, i, after === undefined ? undefined : Number(after)))}
              lines={() => [
                {
                  label: 'Move up',
                  disabled: i === 0,
                  action: () => act(table => moveSort(table, view.id, i, i < 2 ? undefined : i - 2)),
                },
                {
                  label: 'Move down',
                  disabled: i === sorts.length - 1,
                  action: () => act(table => moveSort(table, view.id, i, i + 1)),
                },
                '-',
                { label: 'Remove', action: () => act(table => removeSort(table, view.id, i)) },
              ]}
            />
            {property ? (
              <span class="km-what">
                {ico(signOf(property).icon)}
                {property.name}
              </span>
            ) : (
              <span class="km-what km-none">{GONE_PROPERTY}</span>
            )}
            <select
              class="in"
              aria-label="Direction"
              data-direction={i}
              value={sort.direction ?? 'ascending'}
              onChange={event => {
                const to = event.currentTarget.value === 'descending' ? 'descending' : 'ascending';
                act(table => setSortDirection(table, view.id, i, to));
              }}
            >
              <option value="ascending">Ascending</option>
              <option value="descending">Descending</option>
            </select>
            <span class="sp"></span>
            <button
              class="ib"
              title="Remove this sort"
              data-drop={i}
              onClick={() => act(table => removeSort(table, view.id, i))}
            >
              {ico('x')}
            </button>
          </div>
        );
      })}
      <div class="km-line">
        <button
          class="lnk"
          data-add="sort"
          disabled={!unsorted.length}
          onClick={event =>
            menuUnder(
              event.currentTarget,
              propertiesAs(unsorted, property => act(table => addSort(table, view.id, property.id))),
            )
          }
        >
          {ico('plus')}
          Sort
        </button>
      </div>
    </div>
  );
};

/* what a group is called: an option as its tag, the rows without a value by what they have none of */
const GroupLabel = ({ group, by }: { group: TableGroup; by: Property | undefined }): VNode =>
  group.tag ? (
    <span class={'pill c-' + (group.colour && COLOURS.includes(group.colour) ? group.colour : 'muted')}>
      {group.label}
    </span>
  ) : group.key === NO_VALUE && !group.label ? (
    <span class="km-none">No {by?.name ?? 'value'}</span>
  ) : (
    <span class="km-label">{group.label}</span>
  );
/* a group goes a place up or down among the groups that show: after the one two before it, or after the next */
const moveAmong = (
  { shown, view }: Of,
  groups: readonly TableGroup[],
  group: TableGroup,
  down: boolean,
): (() => void) | undefined => {
  const showing = groups.filter(one => one.shows || one === group);
  const at = showing.indexOf(group);
  if (down ? at === showing.length - 1 : at === 0) return undefined;
  const after = down ? showing[at + 1].key : showing[at - 2]?.key;
  const keys = groups.map(one => one.key);
  return () => shown.act(table => moveGroup(table, view.id, group.key, keys, after));
};

/* The editor of the grouping of a view: the property it is grouped by, whether the groups without rows are hidden,
   the groups in their order, each with a tick that shows it, dragged to another place or moved by its menu, and what
   shows every hidden group again. */
const Groups = ({ shown, doc, view, groups }: Of & { groups: readonly TableGroup[] | undefined }): VNode => {
  const { act } = shown;
  const of: Of = { shown, doc, view };
  const by = doc.properties.find(property => property.id === view.groupBy);
  const keys = (groups ?? []).map(group => group.key);
  return (
    <div class="km-list">
      <label class="km-line">
        <span>Group by</span>
        <select
          class="in"
          id="km-group-by"
          value={groups && by ? by.id : ''}
          onChange={event => {
            const property = event.currentTarget.value;
            act(table => (property ? groupBy(table, view.id, property) : ungroup(table, view.id)));
          }}
        >
          <option value="">Nothing</option>
          {doc.properties.filter(groupable).map(property => (
            <option value={property.id}>{property.name}</option>
          ))}
        </select>
      </label>
      {groups ? (
        <>
          <label class="km-line">
            <input
              type="checkbox"
              id="km-hide-empty"
              checked={!!view.hideEmptyGroups}
              onChange={() => act(table => hideEmptyGroups(table, view.id, !view.hideEmptyGroups))}
            />
            <span>Hide empty groups</span>
          </label>
          {groups.map(group => {
            const [up, down] = [moveAmong(of, groups, group, false), moveAmong(of, groups, group, true)];
            return (
              <div key={group.key} class="km-line km-grp" data-key={group.key}>
                <Handle
                  done={after => act(table => moveGroup(table, view.id, group.key, keys, after))}
                  lines={() => [
                    { label: 'Move up', disabled: !up, action: up },
                    { label: 'Move down', disabled: !down, action: down },
                  ]}
                />
                <input
                  type="checkbox"
                  aria-label="Show this group"
                  data-group-shows={group.key}
                  checked={!group.hidden}
                  onChange={() =>
                    act(table => (group.hidden ? unsetGroup : setGroup)(table, view.id, 'hiddenGroups', group.key))
                  }
                />
                <GroupLabel group={group} by={by} />
                <span class="km-count">{group.rows.length}</span>
              </div>
            );
          })}
          <div class="km-line">
            <button
              class="lnk"
              id="km-show-all"
              disabled={!view.hiddenGroups?.length}
              title={view.hiddenGroups?.length ? undefined : 'No group is hidden.'}
              onClick={() =>
                act(table => {
                  let outcome: Outcome = {};
                  for (const key of view.hiddenGroups ?? []) outcome = unsetGroup(table, view.id, 'hiddenGroups', key);
                  return outcome;
                })
              }
            >
              {ico('eye')}
              Show all groups
            </button>
          </div>
        </>
      ) : (
        ''
      )}
    </div>
  );
};

export const Table = (shown: TableShown): VNode => {
  const { picked, pick, locked, add, act } = shown;
  /* what is of the window alone, and gone with it: what is searched for and whether its field shows, the editor that
     is open, the view that is being named, and the groups folded in a table that cannot be changed */
  const [search, find] = useState('');
  const [finding, seek] = useState(false);
  const [editing, edit] = useState<Editing | ''>('');
  const [naming, name] = useState('');
  const [folds, fold] = useState<readonly string[]>([]);
  const doc = shown.doc;
  const view = doc?.views[shown.view] as View | undefined;
  if (!doc || !view) return <div class="tool"></div>;
  const of: Of = { shown, doc, view };
  const properties = columnsIn(doc, view);
  const found = rowsIn(doc, view, search, shown.names);
  const groups = groupsIn(doc, view, found, shown.names);
  const by = doc.properties.find(property => property.id === view.groupBy);
  /* the rows that show: all that were found, or those of the groups that show, each once */
  const rows = groups ? [...new Set(groups.filter(group => group.shows).flatMap(group => group.rows))] : found;
  const open = locked ? '' : editing;
  const line = (row: Row, key: string): VNode => (
    <tr
      key={key}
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
  );
  /* the heading of a group: its fold, what it is called, how many rows it has, and what moves and hides it. What is
     folded is kept with the view, and in a table that cannot be changed with the window. */
  const heading = (all: readonly TableGroup[], group: TableGroup, folded: boolean): VNode => {
    const [up, down] = [moveAmong(of, all, group, false), moveAmong(of, all, group, true)];
    const mine = `${view.id}/${group.key}`;
    return (
      <tr key={`g.${group.key}`} class="km-group" data-group={group.key}>
        <td colSpan={properties.length}>
          <div class="km-group-h">
            <button
              class={'tw' + (folded ? '' : ' open')}
              title={folded ? 'Unfold this group' : 'Fold this group'}
              aria-expanded={!folded}
              onClick={() =>
                locked
                  ? fold(folded ? folds.filter(one => one !== mine) : [...folds, mine])
                  : act(table => (folded ? unsetGroup : setGroup)(table, view.id, 'collapsed', group.key))
              }
            >
              {ico('chev')}
            </button>
            <GroupLabel group={group} by={by} />
            <span class="km-count">{group.rows.length}</span>
            {locked ? (
              ''
            ) : (
              <>
                <button class="ib" title="Move this group up" data-move="up" disabled={!up} onClick={up}>
                  {ico('up')}
                </button>
                <button class="ib" title="Move this group down" data-move="down" disabled={!down} onClick={down}>
                  {ico('down')}
                </button>
                <button
                  class="ib"
                  title="Hide this group"
                  data-move="hide"
                  onClick={() => act(table => setGroup(table, view.id, 'hiddenGroups', group.key))}
                >
                  {ico('eye')}
                </button>
              </>
            )}
          </div>
        </td>
      </tr>
    );
  };
  return (
    <div class="tool">
      <div class="tb km-views km-wraps">
        <Tabs shown={shown} doc={doc} naming={naming} name={name} />
        <span class="sp"></span>
        <Items {...of} edit={edit} />
        {finding || search ? (
          <label class="find">
            {ico('search')}
            <input
              class="in"
              placeholder="Search"
              aria-label="Search this table"
              ref={typedIn()}
              value={search}
              onInput={event => find(event.currentTarget.value)}
              onKeyDown={event => {
                if (event.key !== 'Escape') return;
                event.stopPropagation();
                find('');
                seek(false);
              }}
              onBlur={event => event.currentTarget.value || seek(false)}
            />
          </label>
        ) : (
          <button class="ib" id="km-find" title="Search this table" onClick={() => seek(true)}>
            {ico('search')}
          </button>
        )}
        {locked ? (
          ''
        ) : (
          <button
            class={'ib' + (open ? ' on' : '')}
            id="km-settings"
            title="Settings of this view"
            onClick={event =>
              menuUnder(
                event.currentTarget,
                EDITORS.map(([editor, label, icon]) => ({
                  label,
                  icon,
                  checked: open === editor,
                  action: () => edit(open === editor ? '' : editor),
                })),
              )
            }
          >
            {ico('gear')}
          </button>
        )}
      </div>
      {open ? (
        <div class="km-editor" data-editor={open}>
          <div class="km-line km-editor-h">
            <b>{EDITORS.find(([editor]) => editor === open)?.[1]}</b>
            <span class="sp"></span>
            <button class="ib" id="km-editor-x" title="Close" onClick={() => edit('')}>
              {ico('x')}
            </button>
          </div>
          {open === 'columns' ? (
            <Columns {...of} />
          ) : open === 'filter' ? (
            <Conditions {...of} path={[]} list={view.filter ?? []} match={view.filterMatch ?? 'all'} />
          ) : open === 'sort' ? (
            <Sorts {...of} />
          ) : (
            <Groups {...of} groups={groups} />
          )}
        </div>
      ) : (
        ''
      )}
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
            {groups
              ? groups
                  .filter(group => group.shows)
                  .flatMap(group => {
                    const folded = locked ? folds.includes(`${view.id}/${group.key}`) : group.folded;
                    return [
                      heading(groups, group, folded),
                      ...(folded ? [] : group.rows.map(row => line(row, `${group.key}/${row.id}`))),
                    ];
                  })
              : rows.map(row => line(row, row.id))}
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
