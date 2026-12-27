/* The rows of a knowledge table as a person works with them: what the first cell of a row has before its value, a
   handle that takes the row to another place and a box that selects it; the line that shows while rows are selected,
   which says how many, sets one property for all of them, deletes them and clears the selection; and the line of the
   calculations under the rows, and under those of every group. */
import type { VNode } from 'preact';
import type { KnowledgeTableDocument, TablePropertyKind } from '../document';
import {
  addItem,
  moveRow,
  setChecked,
  setDate,
  setDateTime,
  setNumber,
  setOption,
  setText,
  setTime,
} from './operations/rows';
import { calculate, removeCalculation } from './operations';
import { SORTED } from './operations/property-types';
import type { Outcome } from './operations/views-and-filters';
import type { ColumnLook } from './columns';
import { dragAmong, menuUnder, signOf, wasDragged, type Of } from './parts';
import { calculated, calculationsOf } from './query';
import { $, type MenuEntry } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { type Property, type Row, beforeOf, rowLines, calledOf, useRowLead, useSums } from './rows';

/* What the first cell of a row has before its value: the handle of the row and the box that selects it. The handle
   is dragged to take the row to another place among the rows, and pressed for the menu of the row (rowLines). In a
   view with a sort the sort gives the order: the handle moves nothing. */
export const RowLead = (props: {
  of: Of;
  row: Row;
  /* the rows the row stands among, in the order they show: those of the sheet, or those of its group */
  among: readonly Row[];
  selected: boolean;
  select: (on: boolean) => void;
}): VNode => {
  const { shown, doc, view, act, sorted, mine, of, row, among, selected, select } = useRowLead(props);

  return (
    <span class="km-lead">
      <button
        class="ib km-grip km-handle"
        title={sorted ? SORTED : 'Drag to another place, or press for the menu'}
        aria-label="The menu of this row"
        onPointerDown={event => {
          if (!sorted) {
            dragAmong(event, event.currentTarget.closest('tr'), false, after => {
              act(
                /* dropped before the first row, it comes before that one in the table */
                table => moveRow(table, view.id, row.id, after ?? (among[0] && beforeOf(doc, among[0].id))),
                mine,
              );
            });
          }
        }}
        onClick={event => {
          event.stopPropagation();
          if (!wasDragged()) {
            menuUnder(shown.host, event.currentTarget, rowLines(of, row, among));
          }
        }}
      >
        {ico('more')}
      </button>
      <input
        type="checkbox"
        class="km-tick"
        aria-label="Select this row"
        checked={selected}
        onClick={event => {
          event.stopPropagation();
        }}
        onChange={event => {
          select(event.currentTarget.checked);
        }}
      />
    </span>
  );
};

/* ---- the rows that are selected ---- */

/* the field a value for several rows is typed in, by the type of its property */
const field = (type: TablePropertyKind): VNode | undefined =>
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
  const set = (by: (table: KnowledgeTableDocument) => Outcome) => (): void => {
    act(by);
  };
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
        return [];
      default: {
        const asked = field(property.type);
        if (!asked || property.title) {
          return [];
        }
        return [
          {
            ...sign,
            label: `${name}`,
            action: () => {
              shown.host.shell.dialog(
                `Set ${name}`,
                <>
                  <label htmlFor="km-value">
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
              );
            },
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
      onClick={event => {
        menuUnder(of.shown.host, event.currentTarget, settersOf(of, rows));
      }}
    >
      {ico('edit')}
      Set a property
    </button>
    <button
      class="lnk"
      id="km-delete"
      onClick={() => {
        of.shown.remove(rows, clear);
      }}
    >
      {ico('x')}
      Delete
    </button>
    <span class="sp"></span>
    <button class="ib" id="km-clear" title="Clear the selection" onClick={clear}>
      {ico('x')}
    </button>
  </div>
);

/* The line of the calculations under some rows, which are the rows in sight or those of one group: under each column
   what its calculation is called and comes to, where the view keeps one for it that suits its type. A press on it
   opens the menu that chooses one of the calculations of its type, or none. A table that cannot be changed has the
   line without the menu. */
export const Sums = (props: {
  of: Of;
  properties: readonly Property[];
  rows: readonly Row[];
  look: (property: Property) => ColumnLook;
  /* the key of the group the rows are of, where they are those of a group */
  group?: string;
}): VNode => {
  const { act, locked, shown, view, properties, rows, look, group } = useSums(props);

  return (
    <tr class="km-sums" data-sums={group}>
      {properties.map(property => {
        const drawn = look(property);
        const kept = view.columns?.find(one => one.property === property.id)?.calculate;
        const value = kept && calculated(property, rows, kept);
        const lines = (): MenuEntry[] => [
          {
            label: 'None',
            checked: !kept,
            action: () => {
              act(table => removeCalculation(table, view.id, property.id));
            },
          },
          '-',
          ...calculationsOf(property).map(calculation => ({
            label: calledOf(property, calculation)[0],
            checked: kept === calculation,
            action: () => {
              act(table => calculate(table, view.id, property.id, calculation));
            },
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
            onClick={event => {
              if (!locked) {
                menuUnder(shown.host, event.currentTarget, lines());
              }
            }}
            onKeyDown={event => {
              if (locked || (event.key !== 'Enter' && event.key !== ' ')) {
                return;
              }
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
