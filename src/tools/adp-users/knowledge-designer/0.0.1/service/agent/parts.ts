/* What the functions the knowledge table offers the agent share (agent.ts, views.ts): the document they change, a
   property, an option and a row found by their id or their name, a cell as it reads and as it is set, and a change that
   leaves the document it was given as it was. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { copyOf, namedIn } from '../../../../../../core/platform/service/agent-kit';
import { present } from '../../../../../../core/platform/present';
import type { TableIdentity } from '../../disk/table-parts';
import { PROJECT, type KnowledgeTableDocument, type TableProperty, type TableRow } from '../../document';
import {
  addItem,
  clearCell,
  setChecked,
  setDate,
  setDateTime,
  setNewOption,
  setNumber,
  setText,
  setTime,
} from '../../format/operations/rows';
import type { Outcome } from '../../format/operations/views-and-filters';
import { listOf, saidOf, titleOf, UNNAMED, valueOf } from '../../format/query/values';

export interface Doc {
  identity: TableIdentity;
  table: KnowledgeTableDocument;
}
export type Table = KnowledgeTableDocument;
export type Args = Readonly<Record<string, unknown>>;

export const propertyAt = (table: Table, named: string): TableProperty =>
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
export const rowAt = (table: Table, named: string): TableRow =>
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
export const optionOf = (property: TableProperty, named: string): string =>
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
export function done(outcome: Outcome): Outcome {
  if (outcome.refused) {
    throw new Error(outcome.refused);
  }
  return outcome;
}

/* a cell as it reads */
export function cellText(table: Table, row: TableRow, property: TableProperty): string | undefined {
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

const ROLLUP_FETCHED = 'A rollup shows what it fetches; its cells are never set.';
/* Puts a value in a cell of some rows, as the type of the property reads it: a text, a number, yes or no, a date, an
   option by its name (made where the property has none of that name), several of them, rows by their titles or ids,
   or an item by its id. An empty value empties the cell. */
export function setCell(table: Table, rows: string[], property: TableProperty, value: string, values: string[]): void {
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

export const PROPERTY = { type: 'string', description: 'A property: its name, or its id.' } as const;
export const ROWS = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  description: 'The rows: their titles, or their ids.',
} as const;
export const change =
  (run: (table: Table, args: Args, doc: Doc) => { said: string; label: string }): AgentFunction<Doc>['run'] =>
  (before, args) => {
    const doc = copyOf(before);
    const { said, label } = run(doc.table, args, doc);
    return { document: doc, said, label };
  };
