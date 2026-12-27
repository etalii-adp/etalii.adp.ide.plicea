/* What the designer of a knowledge table looks like: the bar of its views, with the views as tabs, what the view that
   shows is kept to and sorted by as items, the search and the settings of the view, whose editors open under the bar;
   and the sheet: a column for each property with the sign of its type, a row for each thing that is known, under the
   heading of its group where the view has groups, with every cell shown as its type asks and changed in its place, a
   row that adds one, and under each column what it comes to. */
import { viewWith } from './opened/view-with';
import { Table } from './opened/table.tsx';
export { Table } from './opened/table.tsx';

/* the tool, drawn with this template */
export const view = viewWith({ Table });
