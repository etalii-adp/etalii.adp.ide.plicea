/* What the knowledge table offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the table in
   words, its properties with their types and options, its views and its rows with what each holds, and the functions
   that add, change and take away properties, options, rows, cells and views. They are the operations the table's own
   page carries out (client/operations.ts), so what the agent does is what a person could do. A property, an option and
   a row are named by their id or their name (a row by its title). Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  refusedSaid,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import {
  CALCULATIONS,
  COLOURS,
  HIERARCHICAL_NAME,
  ITSELF,
  LINKED_ROWS,
  TYPES,
  type KnowledgeTableDocument,
  type TableCalculation,
  type TableProperty,
  type TableRow,
  PROJECT,
} from '../../document';
import { readTable, writeTable, type TableIdentity } from '../../disk/disk';
import {
  addOption,
  addProperty,
  addRow,
  addView,
  changePropertyType,
  clearCell,
  deleteOption,
  deleteProperty,
  deleteRows,
  renameProperty,
  renameView,
  setChecked,
  setDate,
  setDateTime,
  setNewOption,
  setNumber,
  setText,
  setTime,
  addItem,
  setRollup,
  createRelation,
  setRelationLimit,
  setRelationShows,
  setRelationTarget,
  removeItem,
  type Outcome,
} from '../../client/operations';
import { holdsMany, listOf, saidOf, titleIn, titleOf, UNNAMED, valueOf } from '../../client/query';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

interface Doc {
  identity: TableIdentity;
  table: KnowledgeTableDocument;
}
type Table = KnowledgeTableDocument;
type Args = Readonly<Record<string, unknown>>;

/* the most rows the table in words lists */
const MOST_ROWS = 500;

const propertyAt = (table: Table, named: string): TableProperty =>
  present(
    table.properties[
      namedIn(
        table.properties,
        named,
        'property',
        one => one.id,
        one => one.name,
        'properties',
      )
    ],
    "table.properties[ namedIn( table.properties, named, 'prop...",
  );
const rowAt = (table: Table, named: string): TableRow =>
  present(
    table.rows[
      namedIn(
        table.rows,
        named,
        'row',
        one => one.id,
        one => titleOf(table, one),
      )
    ],
    "table.rows[ namedIn( table.rows, named, 'row', one => one...",
  );
const optionOf = (property: TableProperty, named: string): string =>
  present(
    present(property.options, 'property.options')[
      namedIn(
        property.options ?? [],
        named,
        `option of ${property.name}`,
        one => one.id,
        one => one.name,
      )
    ],
    "present(property.options, 'property.options')[ namedIn( p...",
  ).id;
/* an operation's outcome: its refusal thrown, in its own words */
function done(outcome: Outcome): Outcome {
  if (outcome.refused) {
    throw new Error(outcome.refused);
  }
  return outcome;
}

/* a cell as it reads */
function cellText(table: Table, row: TableRow, property: TableProperty): string | undefined {
  const value = valueOf(row, property);
  if (value === undefined) {
    return undefined;
  }
  if (property.type === 'checkbox') {
    return value ? 'yes' : undefined;
  }
  if (property.type === 'relation' && property.target) {
    return listOf(value)
      .map(id => `${property.target === PROJECT ? 'item' : 'row or item'} ${id}`)
      .join(', ');
  }
  const said = saidOf(table, property, value, UNNAMED);
  return said.join(', ');
}

/* the table in words */
export function describe(doc: Doc): string {
  const { table } = doc;
  const lines = [`Properties (${table.properties.length}):`];
  for (const property of table.properties) {
    const options = property.options?.length
      ? `; options: ${property.options.map(option => `"${option.name}" (${option.colour ?? 'default'})`).join(', ')}`
      : '';
    const target =
      property.type === 'relation'
        ? relationText(table, property)
        : property.type === 'rollup'
          ? rollupText(table, property)
          : '';
    lines.push(
      `- "${property.name}" (id ${property.id}), ${property.type}${property.title ? ', names each row' : ''}${target}${options}`,
    );
  }
  lines.push(
    '',
    `Views (${table.views.length}): ${table.views.map(view => `"${view.name}" (id ${view.id})`).join(', ')}`,
  );
  lines.push('', `Rows (${table.rows.length}), each with what it holds:`);
  for (const row of table.rows.slice(0, MOST_ROWS)) {
    const cells = table.properties
      .filter(property => !property.title)
      .flatMap(property => {
        const said = cellText(table, row, property);
        return said === undefined ? [] : [`${property.name}: ${said}`];
      });
    lines.push(`- "${titleOf(table, row)}" (id ${row.id})${cells.length ? ': ' + cells.join('; ') : ''}`);
  }
  if (table.rows.length > MOST_ROWS) {
    lines.push(`… and ${table.rows.length - MOST_ROWS} rows more.`);
  }
  return lines.join('\n');
}

/* Puts a value in a cell of some rows, as the type of the property reads it: a text, a number, yes or no, a date, an
   option by its name (made where the property has none of that name), several of them, rows by their titles or ids,
   or an item by its id. An empty value empties the cell. */
function setCell(table: Table, rows: string[], property: TableProperty, value: string, values: string[]): void {
  const id = property.id;
  if (!value && !values.length) {
    done(clearCell(table, rows, id));
    return;
  }
  switch (property.type) {
    case 'rollup':
      throw new Error(ROLLUP_FETCHED);
    case 'text':
      done(setText(table, rows, id, value));
      return;
    case 'number': {
      const number = Number(value);
      if (!value.trim() || !Number.isFinite(number)) {
        throw new Error(`"${value}" is not a number.`);
      }
      done(setNumber(table, rows, id, number));
      return;
    }
    case 'checkbox':
      if (!/^(yes|no|true|false)$/i.test(value)) {
        throw new Error('A checkbox is "yes" or "no".');
      }
      done(setChecked(table, rows, id, /^(yes|true)$/i.test(value)));
      return;
    case 'date':
      done(setDate(table, rows, id, value));
      return;
    case 'dateTime':
      done(setDateTime(table, rows, id, value));
      return;
    case 'time':
      done(setTime(table, rows, id, value));
      return;
    case 'selection':
      done(setNewOption(table, rows, id, value));
      return;
    case 'multipleSelection':
      done(clearCell(table, rows, id));
      for (const name of values.length ? values : [value]) {
        done(setNewOption(table, rows, id, name));
      }
      return;
    case 'relation':
      done(clearCell(table, rows, id));
      for (const named of values.length ? values : [value]) {
        if (named) {
          done(addItem(table, rows, id, property.target ? named : rowAt(table, named).id));
        }
      }
      return;
  }
}

/* what a relation names, how many a cell holds and what a row is shown by, in words */
function relationText(table: Table, property: TableProperty): string {
  const holds = holdsMany(property) ? ', holds any number' : ', holds one';
  const names = !property.target
    ? 'rows of this table'
    : property.target === PROJECT
      ? 'items of the project (by their ids)'
      : `rows or items of the document of item ${property.target} (by their ids, as find_items lists them)`;
  const by = property.shows
    ? `, shown by ${property.target ? `property ${property.shows}` : `"${table.properties.find(one => one.id === property.shows)?.name ?? property.shows}"`}`
    : '';
  return `; ${names}${holds}${by}`;
}
/* What a relation is told: what it names, how many a cell holds and what a row is shown by. own is this table's item,
   was what the relation names now. A property of this table is found by its name too. */
function relationArgs(
  table: Table,
  args: Args,
  own: string,
  was?: string,
): { target?: string | undefined; limit?: 'one' | undefined; shows?: string | undefined } {
  const given = typeof args.target === 'string' ? args.target.trim() : undefined;
  const holds = typeof args.holds === 'string' ? args.holds : undefined;
  const shows = typeof args.shows === 'string' ? args.shows.trim() : undefined;
  const target = given === undefined ? was : given && given !== own ? given : undefined;
  return {
    ...(given !== undefined ? { target } : {}),
    ...(holds !== undefined ? { limit: holds === 'one' ? ('one' as const) : undefined } : {}),
    ...(shows !== undefined ? { shows: shows && !target ? propertyAt(table, shows).id : shows || undefined } : {}),
  };
}

const ROLLUP_FETCHED = 'A rollup shows what it fetches; its cells are never set.';
/* what a rollup fetches and shows, in words */
function rollupText(table: Table, property: TableProperty): string {
  const via =
    property.via === LINKED_ROWS
      ? 'the rows and items each row is linked with'
      : property.via === ITSELF
        ? 'the row itself'
        : property.via
          ? `"${table.properties.find(one => one.id === property.via)?.name ?? property.via}"`
          : 'nothing yet';
  const shows =
    property.shows === HIERARCHICAL_NAME
      ? `the hierarchical name of each (the names of the rows it is under, then its own, between " / ", each named by ${property.nameFrom ? `property ${property.nameFrom}` : 'its title'})`
      : property.shows
        ? `property ${property.shows}`
        : 'the name of each';
  const calculate = property.calculate ? `, calculated as ${property.calculate}` : ', each value';
  return `; fetched from ${via}, showing ${shows}${calculate} (never set)`;
}
/* what a rollup is told: the relation it fetches through, by its name or id, or "linked" */
function rollupArgs(
  table: Table,
  args: Args,
  was?: TableProperty,
): { via?: string; shows?: string; nameFrom?: string; calculate?: TableCalculation | '' } {
  const via = textArg(args, 'via', true);
  const shows = typeof args.shows === 'string' ? args.shows : undefined;
  const nameFrom = typeof args.nameFrom === 'string' ? args.nameFrom.trim() : undefined;
  /* what names a row is a property of this table, found by its name too, where the rows are of this table */
  const from = via || was?.via;
  const fetched =
    from && from !== ITSELF && from !== LINKED_ROWS
      ? table.properties.find(one => one.id === from || one.name.toLowerCase() === from.toLowerCase())
      : undefined;
  const here = from === ITSELF || (!!fetched && !fetched.target);
  const calculate = typeof args.calculate === 'string' ? (args.calculate as TableCalculation | '') : undefined;
  return {
    ...(via ? { via: via === LINKED_ROWS || via === ITSELF ? via : propertyAt(table, via).id } : {}),
    ...(shows !== undefined ? { shows } : {}),
    ...(nameFrom !== undefined ? { nameFrom: nameFrom && here ? propertyAt(table, nameFrom).id : nameFrom } : {}),
    ...(calculate !== undefined ? { calculate } : {}),
  };
}
const VIA = {
  type: 'string',
  description:
    'For a rollup: the relation of this table it fetches through (its name or id), "linked" for the rows and items of other documents each row is linked with, or "itself" for the row itself.',
} as const;
const SHOWS = {
  type: 'string',
  description:
    'For a relation: the property a row it names is shown and searched by, a rollup too (of this table: its name or id; of another knowledge table: its id there); empty: the title. For a rollup: what it shows of each row it fetches. Through a relation to a knowledge table: the id of a property of that table. From linked rows: the name of a property they have. "/": the hierarchical name of each, the names of all the rows it is under (up the relation it fetches through where that is one of its own table, else the relation of its table that nests the rows) and its own, each named as nameFrom says, between " / ", as "Europe / Germany / Berlin"; with via "itself", or via the relation of this table that says which row a row is under, this is that of the row itself, its own name last. Empty: the name of each.',
} as const;
const TARGET = {
  type: 'string',
  description:
    'For a relation: what it names. Empty: the rows of this table. The id of the item of another knowledge table: its rows. The id of the item of another document: its items, by their ids (as find_items lists them). "project": the items of the project, by their ids.',
} as const;
const HOLDS = {
  type: 'string',
  enum: ['one', 'any'],
  description: 'For a relation: whether a cell holds one row or item, or any number (any, unless this says otherwise).',
} as const;
const NAME_FROM = {
  type: 'string',
  description:
    'For a rollup that shows "/": the property each row in the hierarchical name is named by, any property (a relation and a rollup too) of the table it fetches rows of (of this table: its name or id; of another: its id there). Empty: the title.',
} as const;
const CALCULATE = {
  type: 'string',
  enum: [...CALCULATIONS, ''],
  description: 'For a rollup: a calculation of what it shows, as under a column; empty shows each value.',
} as const;
const PROPERTY = { type: 'string', description: 'A property: its name, or its id.' } as const;
const ROWS = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  description: 'The rows: their titles, or their ids.',
} as const;
const VALUE = {
  type: 'string',
  description:
    'What the cell holds, as the property reads it: a text; a number; "yes" or "no"; a date as 2026-12-31; a date and time as 2026-12-31T09:00:00Z; a time as 09:00; the name of an option (made where it has none); a row by its title; a row or item by its id (of a relation that names rows or items of another document or of the project, as find_items lists it). Empty empties it.',
} as const;
const VALUES = {
  type: 'array',
  items: { type: 'string' },
  description: 'For a multiple selection or a relation: every option name, row or item it holds, in place of value.',
} as const;

const change =
  (run: (table: Table, args: Args, doc: Doc) => { said: string; label: string }): AgentFunction<Doc>['run'] =>
  (before, args) => {
    const doc = copyOf(before);
    const { said, label } = run(doc.table, args, doc);
    return { document: doc, said, label };
  };

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_property',
    'Adds a property (a column) of a type; a selection can be given its options at once.',
    {
      name: { type: 'string', description: 'What it is called.' },
      type: { type: 'string', description: 'The type of its values.', enum: TYPES },
      options: { type: 'array', items: { type: 'string' }, description: 'The options of a selection.' },
      target: TARGET,
      holds: HOLDS,
      via: VIA,
      shows: SHOWS,
      nameFrom: NAME_FROM,
      calculate: CALCULATE,
    },
    ['name', 'type'],
    change((table, args, doc: Doc) => {
      const type = textArg(args, 'type') as TableProperty['type'];
      if ((args.target || args.holds !== undefined) && type !== 'relation') {
        throw new Error('Only a relation has a target and says how many a cell holds.');
      }
      const name = textArg(args, 'name');
      const relation = type === 'relation' ? relationArgs(table, args, doc.identity.id) : {};
      const { made } = done(
        type === 'relation'
          ? createRelation(table, name, {
              target: relation.target,
              limit: relation.limit,
              shows: relation.shows,
            })
          : addProperty(table, name, type),
      );
      for (const option of textsArg(args, 'options')) {
        done(addOption(table, present(made, 'made'), option));
      }
      const rollup = type === 'relation' ? {} : rollupArgs(table, args);
      if (Object.keys(rollup).length && type !== 'rollup') {
        throw new Error('Only a rollup fetches and shows.');
      }
      if (type === 'rollup') {
        done(setRollup(table, present(made, 'made'), rollup));
      }
      const property = propertyAt(table, present(made, 'made'));
      return { said: `Added the ${type} property "${property.name}" (id ${made}).`, label: `Add ${property.name}` };
    }),
  ),
  fn(
    'change_property',
    'Renames a property, or gives it another type; its values are converted where they have a meaning in it.',
    {
      property: PROPERTY,
      name: { type: 'string', description: 'Its new name.' },
      type: { type: 'string', description: 'Its new type.', enum: TYPES },
    },
    ['property'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const was = property.name;
      const name = textArg(args, 'name', true);
      if (name) {
        done(renameProperty(table, property.id, name));
      }
      const type = textArg(args, 'type', true) as TableProperty['type'] | '';
      if (type) {
        done(changePropertyType(table, property.id, type, UNNAMED));
      }
      return { said: `"${was}" is now the ${property.type} property "${property.name}".`, label: `Change ${was}` };
    }),
  ),
  fn(
    'set_relation',
    'Says what a relation names, how many a cell holds and what a row it names is shown and searched by; what is not given stays.',
    { property: PROPERTY, target: TARGET, holds: HOLDS, shows: SHOWS },
    ['property'],
    change((table, args, doc: Doc) => {
      const property = propertyAt(table, textArg(args, 'property'));
      if (property.type !== 'relation') {
        throw new Error(`"${property.name}" is no relation.`);
      }
      const asked = relationArgs(table, args, doc.identity.id, property.target);
      if ('target' in asked) {
        done(setRelationTarget(table, property.id, asked.target, doc.identity.id));
      }
      if ('limit' in asked) {
        done(setRelationLimit(table, property.id, asked.limit));
      }
      if ('shows' in asked) {
        done(setRelationShows(table, property.id, asked.shows));
      }
      return { said: `"${property.name}"${relationText(table, property)}.`, label: `Change ${property.name}` };
    }),
  ),
  fn(
    'set_rollup',
    'Says what a rollup fetches, what it shows of each and whether it calculates them; what is not given stays.',
    { property: PROPERTY, via: VIA, shows: SHOWS, nameFrom: NAME_FROM, calculate: CALCULATE },
    ['property'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      if (property.type !== 'rollup') {
        throw new Error(`"${property.name}" is no rollup.`);
      }
      done(setRollup(table, property.id, rollupArgs(table, args, property)));
      return { said: `"${property.name}"${rollupText(table, property)}.`, label: `Change ${property.name}` };
    }),
  ),
  fn(
    'remove_property',
    'Takes a property away, with every value of it.',
    { property: PROPERTY },
    ['property'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      done(deleteProperty(table, property.id));
      return { said: `Took "${property.name}" away.`, label: `Remove ${property.name}` };
    }),
  ),
  fn(
    'add_option',
    'Adds an option to a selection or a multiple selection.',
    {
      property: PROPERTY,
      name: { type: 'string', description: 'What the option is called.' },
      colour: { type: 'string', description: 'Its colour.', enum: COLOURS },
    },
    ['property', 'name'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const name = textArg(args, 'name');
      done(addOption(table, property.id, name, textArg(args, 'colour', true) || undefined));
      return { said: `Added the option "${name}" to "${property.name}".`, label: `Add option ${name}` };
    }),
  ),
  fn(
    'remove_option',
    'Takes an option of a selection away; the cells that chose it are left without it.',
    { property: PROPERTY, option: { type: 'string', description: 'The option: its name, or its id.' } },
    ['property', 'option'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const option = optionOf(property, textArg(args, 'option'));
      done(deleteOption(table, property.id, option));
      return { said: `Took the option "${textArg(args, 'option')}" away.`, label: `Remove option ${option}` };
    }),
  ),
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
];

export const agent: AgentForm<Doc> = {
  name: 'knowledge_table',
  about:
    'A knowledge table (the Knowledge designer) holds what is known as rows, with a cell for each property (column) they have a value for. A property has a type: text, number, checkbox, date, dateTime, time, selection, multipleSelection (options with colours), relation (rows of this or another table, items of another document, or items of the project, each by its id) or rollup (what the rows a relation names, or the rows a row is linked with, hold: fetched and never set). One text property names each row: its title. Views show the table in their own ways. Read a table before you change it; add the properties first, then the rows, then fill their cells.',
  read: source => {
    const read = readTable(source);
    if ('error' in read) {
      throw new Error(read.error);
    }
    return read;
  },
  write: doc => writeTable(doc.identity, doc.table),
  describe,
  functions: withMeta(functions, meta),
};
