/* The rows of a knowledge table as a person works with them: what the first cell of a row has before its value, a
   handle that takes the row to another place and a box that selects it; the line that shows while rows are selected,
   which says how many, sets one property for all of them, deletes them and clears the selection; and the line of the
   calculations under the rows, and under those of every group. */
import type { VNode } from 'preact';
import type { KnowledgeTableDocument, TableCalculation, TableProperty, TablePropertyType, TableRow } from '../document';
import {
  addItem,
  calculate,
  moveRow,
  removeCalculation,
  setChecked,
  setDate,
  setDateTime,
  setNumber,
  setOption,
  setText,
  setTime,
  SORTED,
  type Outcome,
} from './operations';
import type { ColumnLook } from './columns.tsx';
import { dragAmong, menuUnder, signOf, wasDragged, type Of } from './parts.tsx';
import { calculated, calculationsOf, keyOfRow } from './query';
import { $, type DeepReadonly, type MenuEntry } from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;

/* ---- a row among the others ---- */

/* the row a row comes after when it is put before another one: the one that stands before that one in the table,
   or none where that one is the first */
const beforeOf = (doc: Doc, id: string): string | undefined =>
  doc.rows[doc.rows.findIndex(one => one.id === id) - 1]?.id;

/* The menu of a row, the same on its handle and on the row itself (its context menu): what moves it among the rows
   that show, Link, which links it with an item of another document (ide-links), Delete, and Collaborate, where the page
   offers it. In a view with a sort the sort gives the order, and the menu says why the row does not move. */
export function rowLines({ shown, doc, view }: Of, row: Row, among: readonly Row[]): MenuEntry[] {
  const { act, locked } = shown;
  const no = locked ? 'The table cannot be changed.' : null;
  const sorted = !!view.sorts?.length;
  const at = among.indexOf(row);
  const [above, under] = [among[at - 1], among[at + 1]];
  const mine = (): string => `r.${row.id}`;
  const together = shown.together?.offer();
  return [
    {
      label: 'Move up',
      icon: 'up',
      disabled: no ?? (sorted ? SORTED : !above),
      action: () => above && act(table => moveRow(table, view.id, row.id, beforeOf(doc, above.id)), mine),
    },
    {
      label: 'Move down',
      icon: 'down',
      disabled: no ?? (sorted ? SORTED : !under),
      action: () => under && act(table => moveRow(table, view.id, row.id, under.id), mine),
    },
    '-',
    shown.host.links.entry(shown.item, keyOfRow(row), no),
    {
      label: 'Delete',
      icon: 'x',
      disabled: no,
      action: () => shown.remove([row.id]),
    },
    !!together && '-',
    together,
  ];
}

/* What the first cell of a row has before its value: the handle of the row and the box that selects it. The handle
   is dragged to take the row to another place among the rows, and pressed for the menu of the row (rowLines). In a
   view with a sort the sort gives the order: the handle moves nothing. */
export const RowLead = ({
  of,
  row,
  among,
  selected,
  select,
}: {
  of: Of;
  row: Row;
  /* the rows the row stands among, in the order they show: those of the sheet, or those of its group */
  among: readonly Row[];
  selected: boolean;
  select: (on: boolean) => void;
}): VNode => {
  const { shown, doc, view } = of;
  const { act } = shown;
  const sorted = !!view.sorts?.length;
  const mine = (): string => `r.${row.id}`;
  return (
    <span class="km-lead">
      <button
        class="ib km-grip km-handle"
        title={sorted ? SORTED : 'Drag to another place, or press for the menu'}
        aria-label="The menu of this row"
        onPointerDown={event =>
          sorted ||
          dragAmong(event, event.currentTarget.closest('tr'), false, after =>
            act(
              /* dropped before the first row, it comes before that one in the table */
              table => moveRow(table, view.id, row.id, after ?? (among[0] && beforeOf(doc, among[0].id))),
              mine,
            ),
          )
        }
        onClick={event => {
          event.stopPropagation();
          if (!wasDragged()) menuUnder(shown.host, event.currentTarget, rowLines(of, row, among));
        }}
      >
        {ico('more')}
      </button>
      <input
        type="checkbox"
        class="km-tick"
        aria-label="Select this row"
        checked={selected}
        onClick={event => event.stopPropagation()}
        onChange={event => select(event.currentTarget.checked)}
      />
    </span>
  );
};

/* ---- the rows that are selected ---- */

/* the field a value for several rows is typed in, by the type of its property */
const field = (type: TablePropertyType): VNode | undefined =>
  type === 'date' ? (
    <input class="in" id="km-value" type="date" />
  ) : type === 'time' ? (
    <input class="in" id="km-value" type="time" />
  ) : type === 'text' || type === 'number' || type === 'dateTime' ? (
    <input class="in" id="km-value" type="text" autocomplete="off" />
  ) : undefined;
/* What sets one property for the rows that are selected, as the lines of a menu: an option, a tick, or a value that
   is asked. Each is one step, which one Undo takes back. A relation and a link are set in their cells. */
function settersOf({ shown, doc }: Of, rows: readonly string[]): MenuEntry[] {
  const { act } = shown;
  const set = (by: (table: KnowledgeTableDocument) => Outcome) => (): void => act(by);
  return doc.properties.flatMap((property): MenuEntry[] => {
    const { id, name } = property;
    const sign = { label: name, icon: signOf(property).icon };
    switch (property.type) {
      case 'checkbox':
        return [
          {
            ...sign,
            submenu: [
              { label: 'Checked', action: set(table => setChecked(table, rows, id, true)) },
              { label: 'Unchecked', action: set(table => setChecked(table, rows, id, false)) },
            ],
          },
        ];
      case 'selection':
        return [
          {
            ...sign,
            submenu: [
              ...(property.options ?? []).map(option => ({
                label: option.name,
                action: set(table => setOption(table, rows, id, option.id)),
              })),
              '-',
              { label: 'None', action: set(table => setOption(table, rows, id, '')) },
            ],
          },
        ];
      case 'multipleSelection':
        return property.options?.length
          ? [
              {
                ...sign,
                submenu: property.options.map(option => ({
                  label: option.name,
                  action: set(table => addItem(table, rows, id, option.id)),
                })),
              },
            ]
          : [];
      case 'relation':
      case 'link':
        return [];
      default: {
        const asked = field(property.type);
        if (!asked || property.title) return [];
        return [
          {
            ...sign,
            label: `${name}`,
            action: () =>
              shown.host.shell.dialog(
                `Set ${name}`,
                <>
                  <label for="km-value">
                    {name} of {rows.length} {rows.length === 1 ? 'row' : 'rows'}
                  </label>
                  {asked}
                </>,
                'Set',
                form => {
                  const typed = $<HTMLInputElement>('#km-value', form).value.trim();
                  act(table => {
                    switch (property.type) {
                      case 'number':
                        return setNumber(table, rows, id, typed ? Number(typed) : Number.NaN);
                      case 'date':
                        return setDate(table, rows, id, typed);
                      case 'dateTime':
                        return setDateTime(table, rows, id, typed);
                      case 'time':
                        return setTime(table, rows, id, typed);
                      default:
                        return setText(table, rows, id, typed);
                    }
                  });
                },
              ),
          },
        ];
      }
    }
  });
}

/* The line that shows while rows are selected: how many they are, what sets one property for all of them, what
   deletes them, and what clears the selection. */
export const Selected = ({
  of,
  rows,
  clear,
}: {
  of: Of;
  /* the ids of the rows that are selected */
  rows: readonly string[];
  clear: () => void;
}): VNode => (
  <div class="fb-line km-selected" role="toolbar" aria-label="The rows that are selected">
    <b id="km-count">
      {rows.length} {rows.length === 1 ? 'row' : 'rows'} selected
    </b>
    <button
      class="lnk"
      id="km-set"
      onClick={event => menuUnder(of.shown.host, event.currentTarget, settersOf(of, rows))}
    >
      {ico('edit')}
      Set a property
    </button>
    <button class="lnk" id="km-delete" onClick={() => of.shown.remove(rows, clear)}>
      {ico('x')}
      Delete
    </button>
    <span class="sp"></span>
    <button class="ib" id="km-clear" title="Clear the selection" onClick={clear}>
      {ico('x')}
    </button>
  </div>
);

/* ---- the calculations ---- */

/* what a calculation is called in the menu that chooses one, and before its value in the line */
const CALCULATIONS: Record<TableCalculation, readonly [string, string]> = {
  'count-all': ['Count all', 'Count'],
  'count-values': ['Count values', 'Values'],
  'count-unique': ['Count unique values', 'Unique'],
  'count-empty': ['Count empty', 'Empty'],
  'count-not-empty': ['Count not empty', 'Not empty'],
  'percent-empty': ['Percent empty', 'Empty'],
  'percent-not-empty': ['Percent not empty', 'Not empty'],
  earliest: ['Earliest date', 'Earliest'],
  latest: ['Latest date', 'Latest'],
  'date-range': ['Date range', 'Range'],
  sum: ['Sum', 'Sum'],
  average: ['Average', 'Average'],
  median: ['Median', 'Median'],
  min: ['Min', 'Min'],
  max: ['Max', 'Max'],
  range: ['Range', 'Range'],
};
/* a box that is ticked is not empty, and is called what it is */
const OF_BOXES: Partial<Record<TableCalculation, readonly [string, string]>> = {
  'count-empty': ['Count unchecked', 'Unchecked'],
  'count-not-empty': ['Count checked', 'Checked'],
  'percent-empty': ['Percent unchecked', 'Unchecked'],
  'percent-not-empty': ['Percent checked', 'Checked'],
};
const calledOf = (property: Property, calculation: TableCalculation): readonly [string, string] =>
  (property.type === 'checkbox' && OF_BOXES[calculation]) || CALCULATIONS[calculation];

/* The line of the calculations under some rows, which are the rows in sight or those of one group: under each column
   what its calculation is called and comes to, where the view keeps one for it that suits its type. A press on it
   opens the menu that chooses one of the calculations of its type, or none. A table that cannot be changed has the
   line without the menu. */
export const Sums = ({
  of: { shown, view },
  properties,
  rows,
  look,
  group,
}: {
  of: Of;
  properties: readonly Property[];
  rows: readonly Row[];
  look: (property: Property) => ColumnLook;
  /* the key of the group the rows are of, where they are those of a group */
  group?: string;
}): VNode => {
  const { act, locked } = shown;
  return (
    <tr class="km-sums" data-sums={group}>
      {properties.map(property => {
        const drawn = look(property);
        const kept = view.columns?.find(one => one.property === property.id)?.calculate;
        const value = kept && calculated(property, rows, kept);
        const lines = (): MenuEntry[] => [
          { label: 'None', checked: !kept, action: () => act(table => removeCalculation(table, view.id, property.id)) },
          '-',
          ...calculationsOf(property).map(calculation => ({
            label: calledOf(property, calculation)[0],
            checked: kept === calculation,
            action: () => act(table => calculate(table, view.id, property.id, calculation)),
          })),
        ];
        return (
          <td
            key={property.id}
            class={(drawn.class + (locked ? '' : ' clk')).trim()}
            data-sum={property.id}
            data-sized={drawn.class.includes(' sized') ? '1' : undefined}
            style={drawn.style}
            title={locked ? undefined : 'Choose what this line shows of the column'}
            tabIndex={locked ? undefined : 0}
            role={locked ? undefined : 'button'}
            onClick={event => locked || menuUnder(shown.host, event.currentTarget, lines())}
            onKeyDown={event => {
              if (locked || (event.key !== 'Enter' && event.key !== ' ')) return;
              event.preventDefault();
              menuUnder(shown.host, event.currentTarget, lines());
            }}
          >
            {kept && value !== undefined ? (
              `${calledOf(property, kept)[1]} ${value}`
            ) : locked ? (
              ''
            ) : (
              <span class="km-ask">Calculate</span>
            )}
          </td>
        );
      })}
    </tr>
  );
};
