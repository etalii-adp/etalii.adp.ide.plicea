/* What the agent can do with a knowledge table. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, PROPERTY, ROWS, cellText, change, done, optionOf, propertyAt, rowAt, setCell } from './parts';
import {
  MOST_IMPORTED,
  agentFunction as fn,
  importEach,
  namedIn,
  refusedSaid,
  textArg,
  textsArg,
} from '../../../../../../core/platform/service/agent-kit';
import { addRow } from '../../format/operations/property-types';
import { deleteRows, removeItem, setText } from '../../format/operations/rows';
import { present } from '../../../../../../core/platform/present';
import { addProperty } from '../../format/operations/properties';
import { VALUE, VALUES } from './describe';
import { addView, renameView } from '../../format/operations/views-and-filters';
import { viewFunctions } from './views';
import { properties } from './property-functions';
import { titleIn, titleOf } from '../../format/query/values';

const rowsAndViews: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_row',
    'Adds a row, with its title, after the others. Fill its other cells with set_cell.',
    { title: { type: 'string', description: 'Its title: what the property that names a row holds.' } },
    ['title'],
    change((table, args) => {
      const title = textArg(args, 'title');
      const names = titleIn(table);
      if (!names) {
        throw new Error('The table has no property that names its rows: add a text property first.');
      }
      const { made } = done(addRow(table));
      done(setText(table, [present(made, 'made')], names.id, title));
      return { said: `Added the row "${title}" (id ${made}).`, label: `Add row ${title}` };
    }),
  ),
  fn(
    'import_rows',
    `Imports many rows at once, as a table of texts, as one change: the properties its columns are, and each row a list of cells in that order, as set_cell reads a value. A cell left empty is left empty; several options or rows in one cell are separated by ";". A row that does not fit what this function takes refuses the call, with where and why; one that fits and cannot be added is refused alone, with its place in the list and why, and the others are imported. ${MOST_IMPORTED} rows at most in one call.`,
    {
      columns: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        description:
          'The properties of the columns, in their order: their names or ids. The property that names each row is one of them where the rows have titles.',
      },
      rows: {
        type: 'array',
        items: { type: 'array', items: { type: 'string' } },
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The rows, each a list of its cells in the order of columns, every cell a text (a number as "3").',
      },
      add_properties: {
        type: 'boolean',
        description:
          'Whether a column no property has is added as a text property; where false (or none is given) it is refused.',
      },
    },
    ['columns', 'rows'],
    change((table, args) => {
      const names = textsArg(args, 'columns');
      if (!names.length || names.some(name => !name)) {
        throw new Error('columns is a list of property names, one at least.');
      }
      if (
        args.add_properties !== undefined &&
        args.add_properties !== null &&
        typeof args.add_properties !== 'boolean'
      ) {
        throw new Error('add_properties is true or false.');
      }
      const added: string[] = [];
      const columns = names.map(name => {
        try {
          return propertyAt(table, name);
        } catch (error) {
          if (args.add_properties !== true) {
            throw error;
          }
          const { made } = done(addProperty(table, name, 'text'));
          added.push(name);
          return propertyAt(table, present(made, 'made'));
        }
      });
      if (new Set(columns.map(one => one.id)).size < columns.length) {
        throw new Error('Two columns are one property.');
      }
      const { taken, refused } = importEach<unknown[]>(
        args,
        'rows',
        cells => {
          if (cells.length > columns.length) {
            throw new Error(`it has ${cells.length} cells, and there are ${columns.length} columns.`);
          }
          const texts = cells.map((cell, at) => {
            if (cell === null || cell === undefined) {
              return '';
            }
            if (typeof cell === 'string') {
              return cell.trim();
            }
            if (typeof cell === 'number' || typeof cell === 'boolean') {
              return String(cell);
            }
            throw new Error(`its cell ${at + 1} is not a text.`);
          });
          /* a row that is refused leaves the table as it was: the options its cells made go with it */
          const properties = structuredClone(table.properties);
          const { made } = done(addRow(table));
          try {
            texts.forEach((value, at) => {
              const property = present(columns[at], 'columns[at]');
              if (!value) {
                return;
              }
              if (property.title) {
                done(setText(table, [present(made, 'made')], property.id, value));
              } else {
                try {
                  const several = property.type === 'multipleSelection' || property.type === 'relation';
                  const values = several
                    ? value
                        .split(';')
                        .map(one => one.trim())
                        .filter(Boolean)
                    : [];
                  setCell(table, [present(made, 'made')], property, value, values);
                } catch (error) {
                  throw new Error(`${property.name}: ${error instanceof Error ? error.message : String(error)}`, {
                    cause: error,
                  });
                }
              }
            });
          } catch (error) {
            table.rows = table.rows.filter(row => row.id !== made);
            table.properties = properties;
            throw error;
          }
        },
        MOST_IMPORTED,
        (entry): entry is unknown[] => Array.isArray(entry),
      );
      return {
        said: [
          `Imported ${taken} row${taken === 1 ? '' : 's'}${added.length ? `, and added the text propert${added.length === 1 ? 'y' : 'ies'} ${added.map(name => `"${name}"`).join(', ')}` : ''}.`,
          refusedSaid(refused),
        ]
          .filter(Boolean)
          .join(' '),
        label: `Import ${taken} row${taken === 1 ? '' : 's'}`,
      };
    }),
  ),
  fn(
    'set_cell',
    'Puts a value in the cell of one or more rows for a property.',
    {
      rows: ROWS,
      property: PROPERTY,
      value: VALUE,
      values: VALUES,
    },
    ['rows', 'property'],
    change((table, args) => {
      const rows = textsArg(args, 'rows').map(named => rowAt(table, named));
      if (!rows.length) {
        throw new Error('rows names at least one row.');
      }
      const property = propertyAt(table, textArg(args, 'property'));
      if (property.title) {
        const title = textArg(args, 'value');
        done(
          setText(
            table,
            rows.map(row => row.id),
            property.id,
            title,
          ),
        );
      } else {
        setCell(
          table,
          rows.map(row => row.id),
          property,
          typeof args.value === 'string' ? args.value.trim() : '',
          textsArg(args, 'values'),
        );
      }
      const one = rows.length === 1 ? `"${titleOf(table, present(rows[0], 'rows[0]'))}"` : `${rows.length} rows`;
      const now = cellText(table, present(rows[0], 'rows[0]'), property);
      return {
        said: `${property.name} of ${one} ${now === undefined ? 'is empty' : `is ${now}`}.`,
        label: `Set ${property.name}`,
      };
    }),
  ),
  fn(
    'remove_rows',
    'Takes rows away.',
    { rows: ROWS },
    ['rows'],
    change((table, args) => {
      const rows = textsArg(args, 'rows').map(named => rowAt(table, named));
      done(
        deleteRows(
          table,
          rows.map(row => row.id),
        ),
      );
      return {
        said: `Took ${rows.map(row => `"${titleOf(table, row)}"`).join(', ')} away.`,
        label: `Remove ${rows.length === 1 ? titleOf(table, present(rows[0], 'rows[0]')) : `${rows.length} rows`}`,
      };
    }),
  ),
  fn(
    'add_view',
    'Adds a view of the table, or renames one where view is given.',
    {
      name: { type: 'string', description: 'What the view is called.' },
      view: { type: 'string', description: 'The view to rename: its name, or its id.' },
    },
    ['name'],
    change((table, args) => {
      const name = textArg(args, 'name');
      const named = textArg(args, 'view', true);
      if (named) {
        const view = present(
          table.views[
            namedIn(
              table.views,
              named,
              'view',
              one => one.id,
              one => one.name,
            )
          ],
          "table.views[ namedIn( table.views, named, 'view', one => ...",
        );
        done(renameView(table, view.id, name));
        return { said: `Renamed the view "${named}" to "${name}".`, label: `Rename view ${named}` };
      }
      const { made } = done(addView(table, name));
      return { said: `Added the view "${name}" (id ${made}).`, label: `Add view ${name}` };
    }),
  ),
  fn(
    'remove_item_from_cell',
    'Takes one option or one related row or item out of the cells of rows that hold several.',
    {
      rows: ROWS,
      property: PROPERTY,
      value: {
        type: 'string',
        description: 'The option (its name), the row (its title) or the item (its key or id) to take out.',
      },
    },
    ['rows', 'property', 'value'],
    change((table, args) => {
      const rows = textsArg(args, 'rows').map(named => rowAt(table, named).id);
      const property = propertyAt(table, textArg(args, 'property'));
      const value = textArg(args, 'value');
      const id =
        property.type === 'multipleSelection'
          ? optionOf(property, value)
          : property.target
            ? value
            : rowAt(table, value).id;
      done(removeItem(table, rows, property.id, id));
      return { said: `Took "${value}" out of ${property.name}.`, label: `Change ${property.name}` };
    }),
  ),
  ...viewFunctions,
];

export const functions: ReadonlyArray<AgentFunction<Doc>> = [...properties, ...rowsAndViews];
