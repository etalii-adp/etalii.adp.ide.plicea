/* The functions with which the agent shows a knowledge table as a person does from its page: the sorts, the filter, the
   groups and the columns of a view, the views themselves, and the order of rows, properties and options. They are the
   operations the page carries out (client/operations.ts). What a view shows is told to the agent in words (viewText). */
import type { AgentFunction, AgentSchema } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  copyOf,
  namedIn,
  textArg,
  textsArg,
} from '../../../../../../core/platform/service/agent-kit';
import { present } from '../../../../../../core/platform/present';
import {
  CALCULATIONS,
  COLOURS,
  OPERATORS,
  type TableCalculation,
  type TableCondition,
  type TableFilter,
  type TableOperator,
  type TableProperty,
  type TableView,
} from '../../document';
import {
  addCondition,
  addFilterGroup,
  addRow,
  addSort,
  calculate,
  deleteView,
  duplicateProperty,
  duplicateView,
  freeze,
  groupBy,
  hideEmptyGroups,
  moveColumn,
  moveOption,
  moveProperty,
  moveRow,
  moveView,
  NARROWEST,
  recolourOption,
  removeCalculation,
  renameOption,
  resetColumn,
  setColumn,
  setGroup,
  setMatch,
  setParentRelation,
  SORTED,
  switchView,
  unfreeze,
  ungroup,
  unsetGroup,
  activeView,
  type Compared,
  type GroupSlot,
} from '../../client/operations';
import {
  calculationsOf,
  columnsIn,
  comparesNothing,
  comparisonsOf,
  groupable,
  groupsIn,
  KEYS,
  listOf,
  NO_VALUE,
  optionName,
  saidOf,
  held,
  titleOf,
  UNNAMED,
  valueOf,
} from '../../client/query';
import { change, done, optionOf, PROPERTY, propertyAt, rowAt, ROWS, setCell, type Doc, type Table } from './parts';

type Args = Readonly<Record<string, unknown>>;

const VIEW = {
  type: 'string',
  description: 'The view: its name, or its id. Without it, the one the table was left in.',
} as const;
const THE_VIEW = { type: 'string', description: 'The view: its name, or its id.' } as const;
const AFTER = (what: string) =>
  ({
    type: 'string',
    description: `The ${what} it goes after: its name, or its id. Left out, it goes first.`,
  }) as const;
const MATCH = {
  type: 'string',
  enum: ['all', 'any'],
  description: 'Whether a row passes where all of the conditions hold (all, unless this says otherwise) or any one.',
} as const;

const viewAt = (table: Table, args: Args): TableView => {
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
const afterOf = <T extends { id: string }>(args: Args, find: (named: string) => T): string | undefined => {
  const named = textArg(args, 'after', true);
  return named ? find(named).id : undefined;
};
const nameOf = (table: Table, id: string): string => table.properties.find(one => one.id === id)?.name ?? id;
const placed = (after: string | undefined, name: (id: string) => string): string =>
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
const conditionsTo = (deep: number): AgentSchema => ({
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
function addConditions(table: Table, view: TableView, into: readonly number[], given: readonly Args[]): void {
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
function setGroups(table: Table, view: TableView, slot: GroupSlot, args: Args, name: string): void {
  if (args[name] === undefined) {
    return;
  }
  const keys = textsArg(args, name).map(named => groupKey(table, view, named));
  for (const key of view[slot] ?? []) {
    done(unsetGroup(table, view.id, slot, key));
  }
  keys.forEach(key => done(setGroup(table, view.id, slot, key)));
}
const GROUPS = (what: string) =>
  ({
    type: 'array',
    items: { type: 'string' },
    description: `${what} Each by the name of its option, the title or id of its row, "checked" or "unchecked", or "none" for the rows without a value.`,
  }) as const;

/* what a function says of a view it changed */
const shown = (table: Table, view: TableView, label: string): { said: string; label: string } => ({
  said: `The view ${viewText(table, view)}.`,
  label,
});

/** The functions of how a knowledge table is shown and ordered. */
export const viewFunctions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'set_view_filter',
    'Sets which rows a view shows: the conditions they have to meet, in place of those it has. Without conditions it shows every row.',
    {
      view: VIEW,
      match: MATCH,
      conditions: {
        type: 'array',
        items: conditionsTo(2),
        description: 'The conditions: each a comparison of a property, or a group with conditions of its own.',
      },
    },
    ['conditions'],
    change((table, args) => {
      const view = viewAt(table, args);
      delete view.filter;
      addConditions(table, view, [], args.conditions as Args[]);
      done(setMatch(table, view.id, [], args.match === 'any' ? 'any' : 'all'));
      return shown(table, view, `Filter ${view.name}`);
    }),
  ),
  fn(
    'set_view_sorts',
    'Sets what a view sorts its rows by, the first first, in place of the sorts it has. Without sorts the rows stand in the order of the table.',
    {
      view: VIEW,
      sorts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            property: PROPERTY,
            direction: {
              type: 'string',
              enum: ['ascending', 'descending'],
              description: 'Ascending unless it says so.',
            },
          },
          required: ['property'],
        },
        description: 'The properties it sorts by.',
      },
    },
    ['sorts'],
    change((table, args) => {
      const view = viewAt(table, args);
      delete view.sorts;
      for (const sort of args.sorts as Args[]) {
        const property = propertyAt(table, textArg(sort, 'property'));
        done(addSort(table, view.id, property.id, sort.direction === 'descending' ? 'descending' : 'ascending'));
      }
      return shown(table, view, `Sort ${view.name}`);
    }),
  ),
  fn(
    'set_view_grouping',
    'Groups the rows of a view by a property, or changes how its groups show. Grouped by the relation that says which row a row is under (set_parent_relation), the rows nest under each other. What is left out stays.',
    {
      view: VIEW,
      property: {
        type: 'string',
        description:
          'The selection, multiple selection, checkbox or relation to group by; empty takes the groups away.',
      },
      hide_empty: { type: 'boolean', description: 'Whether groups without rows are hidden.' },
      order: GROUPS('The groups in the order they show in; those not named come after them.'),
      hidden: GROUPS('The groups that do not show, in place of those hidden now.'),
      folded: GROUPS('The groups, or the rows of a view that nests, that are folded, in place of those folded now.'),
    },
    [],
    change((table, args) => {
      const view = viewAt(table, args);
      const named = textArg(args, 'property', true);
      if (named) {
        const property = propertyAt(table, named);
        if (!groupable(property)) {
          throw new Error(`"${property.name}" is a ${property.type}, which no view is grouped by.`);
        }
        if (view.groupBy !== property.id) {
          done(groupBy(table, view.id, property.id));
        }
      } else if (args.property !== undefined) {
        done(ungroup(table, view.id));
      }
      const says = ['hide_empty', 'order', 'hidden', 'folded'].some(name => args[name] !== undefined);
      if (says && !view.groupBy) {
        throw new Error(`"${view.name}" is not grouped: name the property to group it by.`);
      }
      if (typeof args.hide_empty === 'boolean') {
        done(hideEmptyGroups(table, view.id, args.hide_empty));
      }
      setGroups(table, view, 'groupOrder', args, 'order');
      setGroups(table, view, 'hiddenGroups', args, 'hidden');
      setGroups(table, view, 'collapsed', args, 'folded');
      return shown(table, view, `Group ${view.name}`);
    }),
  ),
  fn(
    'set_parent_relation',
    'Makes a relation to rows of this table the one that says which row a row is under, so that a view grouped by it nests its rows. It then holds one row.',
    { property: PROPERTY },
    ['property'],
    change((table, args, doc) => {
      const property = propertyAt(table, textArg(args, 'property'));
      done(setParentRelation(table, property.id, doc.identity.id));
      return { said: `"${property.name}" says which row a row is under.`, label: `Nest rows by ${property.name}` };
    }),
  ),
  fn(
    'set_view_columns',
    'Sets how columns show in a view: whether they show, how wide they are, whether their text wraps, and what the line under them calculates. What is left out stays.',
    {
      view: VIEW,
      properties: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        description: 'The properties, by name or id.',
      },
      visible: { type: 'boolean', description: 'Whether they show.' },
      width: { type: 'integer', minimum: NARROWEST, maximum: 2000, description: 'How wide they are, in pixels.' },
      wrap: { type: 'boolean', description: 'Whether long text goes on on the next line.' },
      calculate: {
        type: 'string',
        enum: [...CALCULATIONS, ''],
        description: 'What the line under them shows of the rows; empty shows nothing.',
      },
      reset: { type: 'boolean', description: 'Whether they first go back to how a column starts, its place included.' },
    },
    ['properties'],
    change((table, args) => {
      const view = viewAt(table, args);
      const columns = textsArg(args, 'properties').map(named => propertyAt(table, named));
      for (const property of columns) {
        if (args.reset === true) {
          done(resetColumn(table, view.id, property.id));
        }
        done(
          setColumn(table, view.id, property.id, {
            ...(typeof args.visible === 'boolean' ? { visible: args.visible } : {}),
            ...(typeof args.width === 'number' ? { width: args.width } : {}),
            ...(typeof args.wrap === 'boolean' ? { wrap: args.wrap } : {}),
          }),
        );
        if (args.calculate === '') {
          done(removeCalculation(table, view.id, property.id));
        } else if (typeof args.calculate === 'string') {
          const suits = calculationsOf(property);
          if (!suits.includes(args.calculate as TableCalculation)) {
            throw new Error(
              `"${property.name}" is a ${property.type}: it calculates ${suits.join(', ') || 'nothing'}.`,
            );
          }
          done(calculate(table, view.id, property.id, args.calculate as TableCalculation));
        }
      }
      return shown(table, view, `Change columns of ${view.name}`);
    }),
  ),
  fn(
    'move_column',
    'Puts a column of a view after another one, or first. The other views and the order of the properties stay as they are.',
    { view: VIEW, property: PROPERTY, after: AFTER('column') },
    ['property'],
    change((table, args) => {
      const view = viewAt(table, args);
      const property = propertyAt(table, textArg(args, 'property'));
      const after = afterOf(args, named => propertyAt(table, named));
      done(moveColumn(table, view.id, property.id, after));
      return shown(table, view, `Move column ${property.name}`);
    }),
  ),
  fn(
    'freeze_columns',
    'Keeps the columns of a view up to and including one in sight when the table scrolls sideways, or no column.',
    {
      view: VIEW,
      property: {
        type: 'string',
        description: 'The last column that stays in sight, by name or id. Left out, none does.',
      },
    },
    [],
    change((table, args) => {
      const view = viewAt(table, args);
      const named = textArg(args, 'property', true);
      done(named ? freeze(table, view.id, propertyAt(table, named).id) : unfreeze(table, view.id));
      return shown(table, view, `Freeze columns of ${view.name}`);
    }),
  ),
  fn(
    'duplicate_view',
    'Copies a view with all its settings, after it.',
    { view: THE_VIEW },
    ['view'],
    change((table, args) => {
      const view = viewAt(table, args);
      const { made } = done(duplicateView(table, view.id));
      return { said: `Copied the view "${view.name}" (id ${made}).`, label: `Duplicate view ${view.name}` };
    }),
  ),
  fn(
    'move_view',
    'Puts a view after another one, or first.',
    { view: THE_VIEW, after: AFTER('view') },
    ['view'],
    change((table, args) => {
      const view = viewAt(table, args);
      const after = afterOf(args, named => viewAt(table, { view: named }));
      done(moveView(table, view.id, after));
      const said = placed(after, id => table.views.find(one => one.id === id)?.name ?? id);
      return { said: `The view "${view.name}" is ${said}.`, label: `Move view ${view.name}` };
    }),
  ),
  fn(
    'open_view',
    'Has the table show a view: the one it opens in from then on, for everyone.',
    { view: THE_VIEW },
    ['view'],
    change((table, args) => {
      const view = viewAt(table, args);
      done(switchView(table, view.id));
      return { said: `The table shows the view "${view.name}".`, label: `Show view ${view.name}` };
    }),
  ),
  fn(
    'remove_view',
    'Takes a view away; the rows and properties of the table stay. A table keeps one view at least.',
    { view: THE_VIEW },
    ['view'],
    change((table, args) => {
      const view = viewAt(table, args);
      done(deleteView(table, view.id));
      return { said: `Took the view "${view.name}" away.`, label: `Remove view ${view.name}` };
    }),
  ),
  fn(
    'move_rows',
    'Puts rows after another row, or first, in the order of the table, which every view without a sort shows.',
    { rows: ROWS, after: AFTER('row') },
    ['rows'],
    change((table, args) => {
      const rows = textsArg(args, 'rows').map(named => rowAt(table, named));
      const view = table.views.find(one => !one.sorts?.length);
      if (!view) {
        throw new Error(SORTED);
      }
      const after = afterOf(args, named => rowAt(table, named));
      if (rows.some(row => row.id === after)) {
        throw new Error('A row does not go after itself.');
      }
      let last = after;
      for (const row of rows) {
        done(moveRow(table, view.id, row.id, last));
        last = row.id;
      }
      const name = (id: string): string => titleOf(table, rowAt(table, id));
      return {
        said: `${rows.map(row => `"${titleOf(table, row)}"`).join(', ')} ${rows.length === 1 ? 'is' : 'are'} ${placed(after, name)}.`,
        label: rows.length === 1 ? `Move ${name(present(rows[0], 'rows[0]').id)}` : `Move ${rows.length} rows`,
      };
    }),
  ),
  fn(
    'move_property',
    'Puts a property after another one, or first, in the order of the table. A view that lists its columns keeps its own order (move_column).',
    { property: PROPERTY, after: AFTER('property') },
    ['property'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const after = afterOf(args, named => propertyAt(table, named));
      done(moveProperty(table, property.id, after));
      return {
        said: `"${property.name}" is ${placed(after, id => nameOf(table, id))}.`,
        label: `Move ${property.name}`,
      };
    }),
  ),
  fn(
    'duplicate_property',
    'Copies a property with its type and options, after it. Its values are not copied.',
    { property: PROPERTY },
    ['property'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const { made } = done(duplicateProperty(table, property.id));
      const copy = propertyAt(table, present(made, 'made'));
      return { said: `Added the property "${copy.name}" (id ${copy.id}).`, label: `Duplicate ${property.name}` };
    }),
  ),
  fn(
    'change_option',
    'Renames an option of a selection, gives it another colour, or puts it after another option or first. What is left out stays.',
    {
      property: PROPERTY,
      option: { type: 'string', description: 'The option: its name, or its id.' },
      name: { type: 'string', description: 'Its new name.' },
      colour: { type: 'string', enum: COLOURS, description: 'Its new colour.' },
      after: {
        type: 'string',
        description: 'The option it goes after: its name, or its id. Empty: it goes first. Left out, it stays.',
      },
    },
    ['property', 'option'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const id = optionOf(property, textArg(args, 'option'));
      const was = optionName(property, id);
      const name = textArg(args, 'name', true);
      if (name) {
        done(renameOption(table, property.id, id, name));
      }
      if (typeof args.colour === 'string') {
        done(recolourOption(table, property.id, id, args.colour));
      }
      if (typeof args.after === 'string') {
        const after = afterOf(args, named => ({ id: optionOf(property, named) }));
        done(moveOption(table, property.id, id, after));
      }
      const options = (property.options ?? []).map(one => `"${one.name}" (${one.colour ?? 'default'})`);
      return { said: `The options of ${property.name} are: ${options.join(', ')}.`, label: `Change option ${was}` };
    }),
  ),
];
