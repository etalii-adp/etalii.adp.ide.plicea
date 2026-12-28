/* What the template rows.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { type Of, type TableShown, type View, signOf } from '../parts';
import type { Outcome } from '../../format/operations/views-and-filters';
import { KEYS, type DeepReadonly, type MenuEntry, $ } from '../../../../../../core/client/portal/tool/kit';
import type {
  KnowledgeTableDocument,
  TableProperty,
  TableRow,
  TableCalculation,
  TablePropertyKind,
} from '../../document';
import { SORTED } from '../../format/operations/property-types';
import {
  moveRow,
  setChecked,
  setOption,
  addItem,
  setNumber,
  setDate,
  setDateTime,
  setTime,
  setText,
} from '../../format/operations/rows';
import { CALCULATIONS } from '../calculations';
import type { ColumnLook } from './columns';

import { h, Fragment, type ComponentChild } from 'preact';
import { keyOfRow } from '../../format/query/values';

type Doc = DeepReadonly<KnowledgeTableDocument>;

export type Property = DeepReadonly<TableProperty>;

export type Row = DeepReadonly<TableRow>;

/* ---- a row among the others ---- */

/* the row a row comes after when it is put before another one: the one that stands before that one in the table,
   or none where that one is the first */
export const beforeOf = (doc: Doc, id: string): string | undefined =>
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
      shortcut: KEYS.moveUp,
      icon: 'up',
      disabled: no ?? (sorted ? SORTED : !above),
      action: () => {
        above && act(table => moveRow(table, view.id, row.id, beforeOf(doc, above.id)), mine);
      },
    },
    {
      label: 'Move down',
      shortcut: KEYS.moveDown,
      icon: 'down',
      disabled: no ?? (sorted ? SORTED : !under),
      action: () => {
        under && act(table => moveRow(table, view.id, row.id, under.id), mine);
      },
    },
    '-',
    shown.host.links.entry(shown.item, keyOfRow(row), no),
    {
      label: 'Delete',
      shortcut: KEYS.remove,
      icon: 'x',
      disabled: no,
      action: () => {
        shown.remove([row.id]);
      },
    },
    !!together && '-',
    together,
  ];
}

/* ---- the calculations ---- */

/* a box that is ticked is not empty, and is called what it is */
const OF_BOXES: Partial<Record<TableCalculation, readonly [string, string]>> = {
  'count-empty': ['Count unchecked', 'Unchecked'],
  'count-not-empty': ['Count checked', 'Checked'],
  'percent-empty': ['Percent unchecked', 'Unchecked'],
  'percent-not-empty': ['Percent checked', 'Checked'],
};

export const calledOf = (property: Property, calculation: TableCalculation): readonly [string, string] =>
  (property.type === 'checkbox' && OF_BOXES[calculation]) || CALCULATIONS[calculation];

/* what RowLead is drawn with (useRowLead) */
export interface DrawnRowLead {
  shown: TableShown;
  doc: Doc;
  view: View;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  sorted: boolean;
  mine: () => string;
  of: Of;
  row: Row;
  among: readonly Row[];
  selected: boolean;
  select: (on: boolean) => void;
}

/* what RowLead shows and what its events do, worked out before it is drawn */
export function useRowLead({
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
}): DrawnRowLead {
  const { shown, doc, view } = of;
  const { act } = shown;
  const sorted = !!view.sorts?.length;
  const mine = (): string => `r.${row.id}`;
  return { shown, doc, view, act, sorted, mine, of, row, among, selected, select };
}

/* what Sums is drawn with (useSums) */
export interface DrawnSums {
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  locked: boolean;
  shown: TableShown;
  view: View;
  properties: readonly Property[];
  rows: readonly Row[];
  look: (property: Property) => ColumnLook;
  group: string | undefined;
}

/* what Sums shows and what its events do, worked out before it is drawn */
export function useSums({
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
}): DrawnSums {
  const { act, locked } = shown;
  return { act, locked, shown, view, properties, rows, look, group };
}

/* What sets one property for the rows that are selected, as the lines of a menu: an option, a tick, or a value that
   is asked. Each is one step, which one Undo takes back. A relation and a link are set in their cells. */
export function settersOf({ shown, doc }: Of, rows: readonly string[]): MenuEntry[] {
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
                h(
                  Fragment,
                  null,
                  h(
                    'label',
                    { htmlFor: 'km-value' },
                    name,
                    ' of ',
                    rows.length,
                    ' ',
                    rows.length === 1 ? 'row' : 'rows',
                  ),
                  asked,
                ),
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

/* ---- the rows that are selected ---- */

/* the field a value for several rows is typed in, by the type of its property */
export const field = (type: TablePropertyKind): ComponentChild =>
  type === 'date'
    ? h('input', { class: 'in', id: 'km-value', type: 'date' })
    : type === 'time'
      ? h('input', { class: 'in', id: 'km-value', type: 'time' })
      : type === 'text' || type === 'number' || type === 'dateTime'
        ? h('input', { class: 'in', id: 'km-value', type: 'text', autocomplete: 'off' })
        : undefined;
