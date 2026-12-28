/* The functions with which the agent shows a knowledge table as a person does from its page: the sorts, the filter, the
   groups and the columns of a view, the views themselves, and the order of rows, properties and options. They are the
   operations the page carries out (client/operations.ts). What a view shows is told to the agent in words (viewText). */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, PROPERTY, ROWS, change, done, optionOf, propertyAt, rowAt } from './parts';
import { agentFunction as fn, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import {
  AFTER,
  type Args,
  GROUPS,
  MATCH,
  THE_VIEW,
  VIEW,
  addConditions,
  afterOf,
  conditionsTo,
  nameOf,
  placed,
  setGroups,
  shown,
  viewAt,
} from './view-parts';
import {
  NARROWEST,
  freeze,
  groupBy,
  hideEmptyGroups,
  moveColumn,
  resetColumn,
  setColumn,
  setMatch,
  unfreeze,
  ungroup,
} from '../../client/operations/groups-and-columns';
import { addSort, deleteView, duplicateView, moveView, switchView } from '../../client/operations/views-and-filters';
import { calculationsOf } from '../../client/query';
import { calculate, removeCalculation, setParentRelation } from '../../client/operations';
import { CALCULATIONS, COLOURS, type TableCalculation } from '../../document';
import { SORTED } from '../../client/operations/property-types';
import { moveRow } from '../../client/operations/rows';
import { present } from '../../../../../../core/platform/present';
import {
  duplicateProperty,
  moveOption,
  moveProperty,
  recolourOption,
  renameOption,
} from '../../client/operations/properties';
import { optionName, titleOf } from '../../client/query/values';
import { groupable } from '../../client/query/groups';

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
