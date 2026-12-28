/* What the agent is told of a view of a knowledge table, and how it writes its filters and its groups. */
import { PROPERTY, type Table, done, optionOf, propertyAt, rowAt, setCell } from './parts';
import {
  OPERATORS,
  type TableCondition,
  type TableFilter,
  type TableOperator,
  type TableProperty,
  type TableView,
} from '../../document';
import { copyOf, namedIn, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { present } from '../../../../../../core/platform/present';
import {
  type Compared,
  type GroupSlot,
  activeView,
  addCondition,
  addFilterGroup,
} from '../../format/operations/views-and-filters';
import { columnsIn } from '../../format/query';
import type { AgentSchema } from '../../../../../../core/platform/service/agent';
import { addRow } from '../../format/operations/property-types';
import { setGroup, unsetGroup } from '../../format/operations/groups-and-columns';
import { KEYS, UNNAMED, held, listOf, optionName, saidOf, titleOf, valueOf } from '../../format/query/values';
import { comparesNothing, comparisonsOf } from '../../format/query/rows';
import { NO_VALUE, groupsIn } from '../../format/query/groups';

export type Args = Readonly<Record<string, unknown>>;

export const VIEW = {
  type: 'string',
  description: 'The view: its name, or its id. Without it, the one the table was left in.',
} as const;
export const THE_VIEW = { type: 'string', description: 'The view: its name, or its id.' } as const;
export const AFTER = (what: string) =>
  ({
    type: 'string',
    description: `The ${what} it goes after: its name, or its id. Left out, it goes first.`,
  }) as const;
export const MATCH = {
  type: 'string',
  enum: ['all', 'any'],
  description: 'Whether a row passes where all of the conditions hold (all, unless this says otherwise) or any one.',
} as const;

export const viewAt = (table: Table, args: Args): TableView => {
  const named = textArg(args, 'view', true);
  if (!named) {
    return present(
      table.views.find(one => one.id === activeView(table)),
      'the view the table was left in',
    );
  }
  const at = namedIn(
    table.views,
    named,
    'view',
    one => one.id,
    one => one.name,
  );
  return present(table.views[at], 'the view that is named');
};
/* what something goes after: undefined where it goes first */
export const afterOf = (args: Args, find: (named: string) => { id: string }): string | undefined => {
  const named = textArg(args, 'after', true);
  return named ? find(named).id : undefined;
};
export const nameOf = (table: Table, id: string): string => table.properties.find(one => one.id === id)?.name ?? id;
export const placed = (after: string | undefined, name: (id: string) => string): string =>
  after === undefined ? 'first' : `after "${name(after)}"`;

/* ---- a view in words ---- */

function filterText(table: Table, filter: readonly TableFilter[], match: 'all' | 'any'): string {
  const said = filter.map(one => {
    if ('conditions' in one) {
      return `(${filterText(table, one.conditions, one.match)})`;
    }
    const property = table.properties.find(of => of.id === one.property);
    const value = property && !comparesNothing(one.operator) ? held(one, property.type) : undefined;
    const compared =
      property && value !== undefined
        ? ` ${saidOf(table, property, value, UNNAMED).join(', ') || listOf(value).join(', ')}`
        : '';
    return `"${nameOf(table, one.property)}" ${one.operator}${compared}`;
  });
  return said.join(match === 'any' ? ' or ' : ' and ') || 'nothing yet';
}
/* The groups of a view by their keys, with what each is called. */
const groupNames = (table: Table, view: TableView): Array<[key: string, name: string]> =>
  (groupsIn(table, view, table.rows) ?? []).map(({ key, label }) => [key, key === NO_VALUE ? NO_VALUE : label]);
function groupsText(table: Table, view: TableView, slot: GroupSlot, said: string): string[] {
  const names = new Map(groupNames(table, view));
  const keys = view[slot] ?? [];
  const nameOfKey = (key: string): string => {
    const row = table.rows.find(one => one.id === key);
    return names.get(key) ?? (row ? titleOf(table, row) : key);
  };
  return keys.length ? [`${said} ${keys.map(key => `"${nameOfKey(key)}"`).join(', ')}`] : [];
}
/** What a view of a table shows, in words. */
export function viewText(table: Table, view: TableView): string {
  const columns = view.columns ?? [];
  const parts = [
    ...(activeView(table) === view.id ? ['the one the table was left in'] : []),
    `columns ${columnsIn(table, view)
      .map(one => `"${one.name}"`)
      .join(', ')}`,
    ...(columns.some(one => one.visible === false)
      ? [
          `hides ${columns.flatMap(one => (one.visible === false ? [`"${nameOf(table, one.property)}"`] : [])).join(', ')}`,
        ]
      : []),
    ...columns.flatMap(one => {
      const said = [
        ...(one.width ? [`${one.width} wide`] : []),
        ...(one.wrap ? ['wrapped'] : []),
        ...(one.calculate ? [`calculates ${one.calculate}`] : []),
      ];
      return said.length ? [`"${nameOf(table, one.property)}" ${said.join(' and ')}`] : [];
    }),
    ...(view.freeze ? [`frozen up to "${nameOf(table, view.freeze)}"`] : []),
    ...(view.sorts?.length
      ? [
          `sorted by ${view.sorts.map(one => `"${nameOf(table, one.property)}" ${one.direction ?? 'ascending'}`).join(', then ')}`,
        ]
      : []),
    ...(view.filter?.length ? [`shows rows where ${filterText(table, view.filter, view.filterMatch ?? 'all')}`] : []),
    ...(view.groupBy ? [`grouped by "${nameOf(table, view.groupBy)}"`] : []),
    ...(view.hideEmptyGroups ? ['hides empty groups'] : []),
    ...groupsText(table, view, 'groupOrder', 'groups in the order'),
    ...groupsText(table, view, 'hiddenGroups', 'hides the groups'),
    ...groupsText(table, view, 'collapsed', 'folds'),
  ];
  return `"${view.name}" (id ${view.id}): ${parts.join('; ')}`;
}

/* ---- the filter ---- */

const CONDITION = {
  property: PROPERTY,
  operator: {
    type: 'string',
    enum: OPERATORS,
    description:
      'How it compares. A text: is, is-not, contains, does-not-contain, starts-with, ends-with. A number: equals, does-not-equal, greater-than, less-than, at-least, at-most. A date or time: is, is-before, is-after, is-on-or-before, is-on-or-after. A checkbox: is-checked, is-not-checked. A selection: is, is-not. A multiple selection or relation: contains, does-not-contain. All but a rollup: is-empty, is-not-empty.',
  },
  value: {
    type: 'string',
    description:
      'What it compares with, as set_cell takes it: a text, a number, a date as 2026-12-31, the name of an option, or a row by its title or id. Left out where the operator compares with nothing.',
  },
} as const;
/* The conditions of a list, each a comparison or a group of conditions, as deep as a filter nests. */
export const conditionsTo = (deep: number): AgentSchema => ({
  type: 'object',
  properties: deep
    ? {
        ...CONDITION,
        match: { ...MATCH, description: 'For a group in the place of a comparison: whether all or any have to hold.' },
        conditions: {
          type: 'array',
          items: conditionsTo(deep - 1),
          minItems: 1,
          description: 'For a group in the place of a comparison: its own conditions.',
        },
      }
    : CONDITION,
});

/* What a condition compares with, under the key of its property: read as a cell of a copy of the table would be. */
function comparedWith(table: Table, property: TableProperty, value: string): Compared {
  const probe = copyOf(table);
  const { made } = done(addRow(probe));
  const row = present(
    probe.rows.find(one => one.id === made),
    'the row that was made',
  );
  const selects = property.type === 'selection' || property.type === 'multipleSelection';
  /* an option is one there is: a filter makes none */
  const given = selects ? optionName(property, optionOf(property, value)) : value;
  setCell(probe, [row.id], property, given, []);
  const read = present(valueOf(row, property), 'the value that was set');
  const [first] = listOf(read);
  const key = KEYS[property.type];
  if (key === 'options') {
    return { options: [{ option: present(first, 'the option') }] };
  }
  return key === 'rows' ? { rows: [{ row: present(first, 'the row') }] } : { [key]: read };
}
function conditionOf(table: Table, given: Args): TableCondition {
  const property = propertyAt(table, textArg(given, 'property'));
  const operator = textArg(given, 'operator') as TableOperator;
  const suits = property.type === 'rollup' ? [] : comparisonsOf(property.type);
  if (!suits.includes(operator)) {
    throw new Error(
      suits.length
        ? `"${property.name}" is a ${property.type}, which compares with: ${suits.join(', ')}.`
        : `"${property.name}" is a rollup, which no view filters by.`,
    );
  }
  const value = textArg(given, 'value', true);
  if (comparesNothing(operator)) {
    if (value) {
      throw new Error(`${operator} compares with nothing: leave value out.`);
    }
    return { property: property.id, operator };
  }
  if (!value) {
    throw new Error(`${operator} on "${property.name}" needs a value to compare with.`);
  }
  return { property: property.id, operator, ...comparedWith(table, property, value) };
}
const isGroup = (given: Args): given is Args & { conditions: Args[] } => Array.isArray(given.conditions);
/* Adds the conditions the agent names to a filter of a view. */
export function addConditions(table: Table, view: TableView, into: readonly number[], given: readonly Args[]): void {
  given.forEach((one, at) => {
    if (!isGroup(one)) {
      done(addCondition(table, view.id, into, conditionOf(table, one)));
      return;
    }
    if (one.property !== undefined || one.operator !== undefined) {
      throw new Error('A condition is a comparison of a property or a group with conditions, not both.');
    }
    done(addFilterGroup(table, view.id, into, one.match === 'any' ? 'any' : 'all'));
    addConditions(table, view, [...into, at], one.conditions);
  });
}

/* ---- the groups ---- */

/* The key of a group of a view by what it is called: an option, a row, checked or unchecked, or none. */
function groupKey(table: Table, view: TableView, named: string): string {
  const by = present(
    table.properties.find(one => one.id === view.groupBy),
    'the property it is grouped by',
  );
  if (by.parent) {
    return rowAt(table, named).id;
  }
  const names = groupNames(table, view);
  const found = names.find(([key, name]) => key === named || name.toLowerCase() === named.toLowerCase());
  if (found) {
    return found[0];
  }
  /* a row or an item of elsewhere is known here by its id alone */
  if (by.target) {
    return named;
  }
  throw new Error(`No group is called "${named}". The groups are: ${names.map(([, name]) => name).join(', ')}.`);
}
/* Groups a view by the properties the agent names, in place of those it was grouped by. */
export function setGroups(table: Table, view: TableView, slot: GroupSlot, args: Args, name: string): void {
  if (args[name] === undefined) {
    return;
  }
  const keys = textsArg(args, name).map(named => groupKey(table, view, named));
  for (const key of view[slot] ?? []) {
    done(unsetGroup(table, view.id, slot, key));
  }
  keys.forEach(key => done(setGroup(table, view.id, slot, key)));
}
export const GROUPS = (what: string) =>
  ({
    type: 'array',
    items: { type: 'string' },
    description: `${what} Each by the name of its option, the title or id of its row, "checked" or "unchecked", or "none" for the rows without a value.`,
  }) as const;

/* what a function says of a view it changed */
export const shown = (table: Table, view: TableView, label: string): { said: string; label: string } => ({
  said: `The view ${viewText(table, view)}.`,
  label,
});
