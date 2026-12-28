/* The rows of a knowledge table as Link lists them (src/core/platform/service/items.ts), named by their title (keyOfRow).
   A row that was linked and updated elsewhere takes its id and its title here too, with every relation of this table
   that names it and the groups of a view grouped by such a relation. Relations of other tables that name the row keep
   its old id: nothing here reads another file. */
import {
  placeOfKey,
  type ItemsForm,
  type ItemUpdate,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import type { KnowledgeTableDocument, TableRow } from '../../document';
import { isShortGuid } from '../../../../../../core/platform/ids';
import { agent } from '../agent/agent';
import { drop } from '../../../../../../core/platform/drop';
import { fieldsOf } from '../../../../../../core/platform/fields';
import { keyOfRow, linkedId, titleIn, titleOf } from '../../format/query/values';

type Doc = Parameters<typeof agent.write>[0];
type Table = KnowledgeTableDocument;

/* the relations of the table that name rows of the table itself */
const ownRelations = (table: Table): Set<string> =>
  new Set(table.properties.filter(one => one.type === 'relation' && !one.target).map(one => one.id));

/* every place of the table that names a row by its id, given the other id */
function renameRow(table: Table, from: string, to: string): void {
  const own = ownRelations(table);
  for (const row of table.rows) {
    for (const cell of row.cells ?? []) {
      if (own.has(cell.property)) {
        for (const one of cell.rows ?? []) {
          if (one.row === from) {
            one.row = to;
          }
        }
      }
    }
  }
  const swap = (keys: string[] | undefined): void => {
    if (keys) {
      keys.forEach((key, at) => key === from && (keys[at] = to));
    }
  };
  for (const view of table.views) {
    if (view.groupBy && own.has(view.groupBy)) {
      swap(view.groupOrder);
      swap(view.hiddenGroups);
      swap(view.collapsed);
    }
  }
}

/* the title of a row, set as the text of its title cell; nothing where the table has no title property */
function retitle(table: Table, row: TableRow, name: string): void {
  const title = titleIn(table);
  if (!title) {
    return;
  }
  const cells = (row.cells ??= []);
  const cell = cells.find(one => one.property === title.id);
  if (cell) {
    for (const key of Object.keys(cell)) {
      if (key !== 'property') {
        drop(fieldsOf(cell), key);
      }
    }
    cell.text = name;
  } else {
    cells.push({ property: title.id, text: name });
  }
}

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc =>
    doc.table.rows.map((row): LinkableItem => ({
      key: keyOfRow(row),
      ...(linkedId(row.id) ? { id: row.id } : {}),
      name: titleOf(doc.table, row),
      path: [],
    })),
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const id = placeOfKey(update.key) ?? update.key;
    const row = copy.table.rows.find(one => one.id === id && keyOfRow(one) === update.key);
    if (!row) {
      return undefined;
    }
    if (update.newId && update.newId !== row.id) {
      renameRow(copy.table, row.id, update.newId);
      row.id = update.newId;
    }
    if (update.name !== undefined) {
      retitle(copy.table, row, update.name);
    }
    return copy;
  },
  /* what Link gives a row: a ShortGuid, never an id a table was given by hand (linkedId) */
  accepts: id => isShortGuid(id),
};
