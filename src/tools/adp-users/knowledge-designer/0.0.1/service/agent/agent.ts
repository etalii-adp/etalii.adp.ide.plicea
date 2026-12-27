/* What the knowledge table offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the table in
   words, its properties with their types and options, its views and its rows with what each holds, and the functions
   that add, change and take away properties, options, rows, cells and views. They are the operations the table's own
   page carries out (client/operations.ts), so what the agent does is what a person could do. A property, an option and
   a row are named by their id or their name (a row by its title). Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import type { Doc } from './parts';
import { readTable, writeTable } from '../../disk/disk';
import { describe } from './describe';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'knowledge_table',
  about:
    'A knowledge table (the Knowledge designer) holds what is known as rows, with a cell for each property (column) they have a value for. A property has a type: text, number, checkbox, date, dateTime, time, selection, multipleSelection (options with colours), relation (rows of this or another table, items of another document, or items of the project, each by its id) or rollup (what the rows a relation names, or the rows a row is linked with, hold: fetched and never set). One text property names each row: its title. Views show the table in their own ways: which rows (set_view_filter), in which order (set_view_sorts), in which groups (set_view_grouping) and with which columns (set_view_columns, move_column). Read a table before you change it; add the properties first, then the rows, then fill their cells.',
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
