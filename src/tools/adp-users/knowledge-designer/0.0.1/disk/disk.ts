/* The file of a knowledge table (project-format.md, section 11): one `<name>.adp` that holds what identifies the table
   (identity.ts) and everything in it, read from its text and written back. Every property, view and row is one line, so that git,
   which merges an `.adp` by keeping the lines of both sides, leaves lines that are each whole. A table is written in
   one form: a file in that form that is read and written again is the same text, and a change differs in the lines of
   what changed and in no other. Nothing here reads a disk. */
import { IDENTITY, identityLines, identityOf } from '../../../../ide/ide-hierarchy/0.0.1/disk/public';
import { type TableIdentity, type TableRead, convertLinks, list, propertyOf, rowOf, viewOf } from './table-parts';
import { LineCounter, type Node, parseDocument } from 'yaml';
import { Unreadable, fail, once, pairsOf, quoted, text, word } from '../../../../ide/ide-settings/0.0.1/disk/public';
import {
  type KnowledgeTableDocument,
  PROJECT,
  type TableCell,
  type TableColumn,
  type TableFilter,
  type TableOption,
  type TableProperty,
  type TableRow,
  type TableSort,
  type TableView,
  VALUES,
} from '../document';
import { asText } from '../../../../../core/platform/texts/as-text';
import type { DiskForm } from '../../../../../core/platform/disk';
import { nth } from '../../../../../core/platform/present';

/* the keys that hold a list of lines, which a merge can leave twice; every other key is there once */
const LISTS = ['properties', 'views', 'rows'];
/* the keys that are there once: what identifies the table, and the view it was last left in */
const ONCE = [...IDENTITY, 'activeView'];
type Listed = 'property' | 'view' | 'row';

/* What a table's file holds, from its text. A merge that keeps both sides can leave a list twice, a line under
   another list and a line twice, so a line is read by what it holds and not by where it stands: with a type it is a
   property, with cells or with an id alone a row, and otherwise a view. The same entry twice is one; two different
   entries with one id are an error, because nothing here can tell which one is meant. */
export function readTable(source: string): TableRead {
  try {
    const lines = new LineCounter();
    const document = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2', lineCounter: lines });
    if (document.errors.length) {
      fail(`It is not YAML: ${nth(document.errors, 0).message.split('\n')[0]}`);
    }
    const root = document.contents as Node | null;
    if (root == null) {
      fail('It is empty.');
    }
    const pairs = pairsOf(root, 'The file');
    const keys = once(
      pairs.filter(([key]) => !LISTS.includes(key)),
      'The file',
      ONCE,
    );
    const identity = identityOf(keys, source);
    const table: KnowledgeTableDocument = { properties: [], views: [], rows: [] };
    const seen: Record<Listed, Map<string, { line: number; holds: string }>> = {
      property: new Map(),
      view: new Map(),
      row: new Map(),
    };
    for (const [key, value] of pairs.filter(([key]) => LISTS.includes(key))) {
      for (const item of list(value, key)) {
        const line = lines.linePos(item.range?.[0] ?? 0).line;
        const what = `Line ${line}`;
        const held = pairsOf(item, what);
        const has = (name: string): boolean => held.some(([found]) => found === name);
        const is: Listed = has('type')
          ? 'property'
          : has('cells') || held.every(([found]) => found === 'id')
            ? 'row'
            : 'view';
        const entry =
          is === 'property' ? propertyOf(held, what) : is === 'row' ? rowOf(held, what) : viewOf(held, what);
        const holds = JSON.stringify(entry);
        const earlier = seen[is].get(entry.id);
        if (earlier) {
          if (earlier.holds !== holds) {
            fail(`The ${is} "${entry.id}" is there twice, on lines ${earlier.line} and ${line}; take one of them out.`);
          }
          continue;
        }
        seen[is].set(entry.id, { line, holds });
        if (is === 'property') {
          table.properties.push(entry as TableProperty);
        } else if (is === 'row') {
          table.rows.push(entry);
        } else {
          table.views.push(entry as TableView);
        }
      }
    }
    convertLinks(table);
    if (keys.has('activeView')) {
      const active = text(keys.get('activeView'), 'activeView');
      if (active !== table.views[0]?.id) {
        table.activeView = active;
      }
    }
    return { identity, table };
  } catch (error) {
    if (error instanceof Unreadable) {
      return { error: error.message };
    }
    throw error;
  }
}

/* ---- writing --------------------------------------------------------------------------------------------------- */

/* the keys of an entry that are written, between braces on one line */
const braces = (parts: Array<string | false | undefined>): string => `{ ${parts.filter(Boolean).join(', ')} }`;
const listOf = <T>(key: string, items: readonly T[] | undefined, one: (item: T) => string): string | false =>
  !!items?.length && `${key}: [${items.map(one).join(', ')}]`;

/* the value of a cell or a condition: the first key it holds a value under */
function valueText(cell: Partial<TableCell>): string | false {
  for (const key of VALUES) {
    const value = cell[key];
    if (value === undefined) {
      continue;
    }
    if (key === 'number') {
      return Number.isFinite(value) && `number: ${asText(value)}`;
    }
    if (key === 'checked') {
      return !!value && 'checked: true';
    }
    if (key === 'options') {
      return listOf('options', cell.options, one => `{ option: ${word(one.option)} }`);
    }
    if (key === 'rows') {
      return listOf('rows', cell.rows, one => `{ row: ${word(one.row)} }`);
    }
    if (key === 'items') {
      return listOf('items', cell.items, one => `{ item: ${word(one.item)} }`);
    }
    return `${key}: ${key === 'option' || key === 'item' ? word(value as string) : quoted(value as string)}`;
  }
  return false;
}
const optionText = (option: TableOption): string =>
  braces([
    `id: ${word(option.id)}`,
    `name: ${quoted(option.name)}`,
    !!option.colour && option.colour !== 'default' && `colour: ${word(option.colour)}`,
  ]);
const propertyLine = (property: TableProperty): string =>
  braces([
    `id: ${word(property.id)}`,
    `name: ${quoted(property.name)}`,
    `type: ${property.type}`,
    property.title && 'title: true',
    listOf('options', property.options, optionText),
    !!property.target && `target: ${word(property.target)}`,
    !!property.limit && `limit: ${property.limit}`,
    property.parent && 'parent: true',
    property.backlinkName !== undefined && `backlinkName: ${quoted(property.backlinkName)}`,
    property.via !== undefined && `via: ${word(property.via)}`,
    property.shows !== undefined && `shows: ${word(property.shows)}`,
    property.nameFrom !== undefined && `nameFrom: ${word(property.nameFrom)}`,
    property.calculate !== undefined && `calculate: ${property.calculate}`,
  ]);
const columnText = (column: TableColumn): string =>
  braces([
    `property: ${word(column.property)}`,
    column.visible === false && 'visible: false',
    column.width !== undefined && `width: ${column.width}`,
    column.wrap && 'wrap: true',
    !!column.calculate && `calculate: ${column.calculate}`,
  ]);
const sortText = (sort: TableSort): string =>
  braces([`property: ${word(sort.property)}`, sort.direction === 'descending' && 'direction: descending']);
const filterText = (filter: TableFilter): string =>
  'conditions' in filter
    ? braces([`match: ${filter.match}`, `conditions: [${filter.conditions.map(filterText).join(', ')}]`])
    : braces([`property: ${word(filter.property)}`, `operator: ${filter.operator}`, valueText(filter)]);
const viewLine = (view: TableView): string =>
  braces([
    `id: ${word(view.id)}`,
    `name: ${quoted(view.name)}`,
    listOf('columns', view.columns, columnText),
    listOf('sorts', view.sorts, sortText),
    view.filterMatch === 'any' && 'filterMatch: any',
    listOf('filter', view.filter, filterText),
    !!view.groupBy && `groupBy: ${word(view.groupBy)}`,
    view.hideEmptyGroups && 'hideEmptyGroups: true',
    !!view.freeze && `freeze: ${word(view.freeze)}`,
    listOf('groupOrder', view.groupOrder, word),
    listOf('hiddenGroups', view.hiddenGroups, word),
    listOf('collapsed', view.collapsed, word),
  ]);
const rowLine = (row: TableRow): string =>
  braces([
    `id: ${word(row.id)}`,
    listOf(
      'cells',
      (row.cells ?? []).filter(cell => valueText(cell)),
      cell => braces([`property: ${word(cell.property)}`, valueText(cell)]),
    ),
  ]);

/* the text of a table's file: what identifies it, and every property, view and row on a line of its own */
export function writeTable(identity: TableIdentity, table: KnowledgeTableDocument): string {
  const lines = identityLines(identity);
  if (table.activeView && table.activeView !== table.views[0]?.id) {
    lines.push(`activeView: ${word(table.activeView)}`);
  }
  lines.push('properties:', ...table.properties.map(property => '  - ' + propertyLine(property)));
  lines.push('views:', ...table.views.map(view => '  - ' + viewLine(view)));
  if (table.rows.length) {
    lines.push('rows:', ...table.rows.map(row => '  - ' + rowLine(row)));
  }
  return lines.join('\n') + '\n';
}

/* a knowledge table as the form of a project on disk reads and writes it (src/core/platform/disk.ts) */
export const form: DiskForm<KnowledgeTableDocument> = {
  read: source => {
    const read = readTable(source);
    return 'error' in read ? read : { identity: read.identity, document: read.table };
  },
  write: writeTable,
  empty: () => ({ properties: [], views: [], rows: [] }),
  /* the document a relation names items of, and the items of the project a relation names, left out where they are
     gone */
  without(table, held) {
    const kept = structuredClone(table);
    const ofProject = new Set(kept.properties.filter(one => one.target === PROJECT).map(one => one.id));
    for (const property of kept.properties) {
      if (property.target !== undefined && property.target !== PROJECT && !held(property.target)) {
        delete property.target;
      }
    }
    for (const row of kept.rows) {
      const cells = row.cells?.flatMap(cell => {
        if (!ofProject.has(cell.property) || !cell.rows) {
          return [cell];
        }
        const rows = cell.rows.filter(one => held(one.row));
        return rows.length ? [{ ...cell, rows }] : [];
      });
      if (cells?.length) {
        row.cells = cells;
      } else {
        delete row.cells;
      }
    }
    return kept;
  },
};

/* a file of this form that names no kind is read as a knowledge table, which is what every such file was before a second
   kind was kept this way */
export const unnamed = true;
