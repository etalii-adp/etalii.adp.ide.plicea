/* Designer of knowledge, as the Knowledge designer of ADP has it (definitions/designers/knowledge.md): a table of rows
   with a cell for each property they have a value for, where a property is of a type, and views that each show the
   table in their own way. Everything that names a property, an option, a view or a row names it by its id. A relation
   names items by their ids: rows of this table, rows of another table, items of another document (target, by its
   id), or items of the project (PROJECT). Link is not a type of property: linking is what makes items of different
   documents one (ide-links). A file of before reads its link properties as relations (disk.ts, converted). It is what the file of a table holds beside what identifies it (project-format.md): a key that is not
   there has its default. */
export type TablePropertyKind =
  | 'text'
  | 'number'
  | 'checkbox'
  | 'date'
  | 'dateTime'
  | 'time'
  | 'selection'
  | 'multipleSelection'
  | 'relation'
  | 'rollup';
export interface TableOption {
  id: string;
  name: string;
  /* default where it has none */
  colour?: string;
}
export interface TableProperty {
  id: string;
  name: string;
  type: TablePropertyKind;
  /* the one text property whose value names a row */
  title?: true;
  /* what a selection chooses from */
  options?: TableOption[] | undefined;
  /* the item whose document holds what a relation names: a knowledge table, whose rows it names, or another document,
     whose items it names (by their ids, src/core/platform/service/items.ts); PROJECT for items of the project; without
     one, the rows of this table */
  target?: string | undefined;
  /* how many rows or items a cell holds: any number unless one */
  limit?: 'one' | 'any';
  /* a relation to this table that says which row a row is under */
  parent?: true;
  /* the name a relation has on the other table: kept as written, and not used */
  backlinkName?: string;
  /* Of a rollup, which a row is given and never holds: what it fetches from, a relation or a link of this table by its
     id, LINKED_ROWS, the rows and items of other documents the row is linked with (ide-links), or ITSELF, the row
     itself; without one it shows nothing. */
  via?: string;
  /* Of a relation, what a row it names is shown and searched by: a property of the table it names rows of, by its id;
     without one, its title. Of a rollup, what it shows of each: a property, by its id in the table the relation
     names, and by its name in each table rows are linked with, or HIERARCHICAL_NAME; without one, the name of each. */
  shows?: string | undefined;
  /* of a rollup that shows the hierarchical name of each, the property each row in it is named by, by its id in the
     table it fetches from: any property, a relation and a rollup too; without one, its title */
  nameFrom?: string;
  /* of a rollup, a calculation of what it shows, as under a column; without one, each value as it is */
  calculate?: TableCalculation;
}
/* what a rollup fetches from where it shows what the rows linked with a row hold (TableProperty.via) */
export const LINKED_ROWS = 'linked';
/* what a relation names where it names items of the project, documents and levels (TableProperty.target) */
export const PROJECT = 'project';
/* what a rollup fetches from where it shows what the row itself holds (TableProperty.via), as its hierarchical name */
export const ITSELF = 'itself';
/* what a rollup shows of each row it fetches where it shows its hierarchical name: the names of the rows it is under,
   from the top, and its own, between " / " (TableProperty.shows); no property has it as its id */
export const HIERARCHICAL_NAME = '/';
/* the value of a row for one property, under the key of the type it was given as */
export interface TableCell {
  property: string;
  text?: string;
  number?: number;
  checked?: true;
  date?: string;
  dateTime?: string;
  time?: string;
  /* the id of an option */
  option?: string;
  options?: Array<{ option: string }>;
  /* of a relation, the ids of the rows or items it names; a key of Link (@ and a place) where an item of another
     document had no id when it was named */
  rows?: Array<{ row: string }>;
  /* of a link of before, which a file still holds until it is written again: one item, or any number (disk.ts reads
     them as rows) */
  item?: string;
  items?: Array<{ item: string }>;
}
/* the keys a cell holds its value under */
export type TableCellKey = Exclude<keyof TableCell, 'property'>;
export interface TableRow {
  id: string;
  cells?: TableCell[];
}
export type TableCalculation =
  | 'count-all'
  | 'count-values'
  | 'count-unique'
  | 'count-empty'
  | 'count-not-empty'
  | 'percent-empty'
  | 'percent-not-empty'
  | 'earliest'
  | 'latest'
  | 'date-range'
  | 'sum'
  | 'average'
  | 'median'
  | 'min'
  | 'max'
  | 'range';
/* a column that differs from the default: every property is visible, at the default width, not wrapped */
export interface TableColumn {
  property: string;
  visible?: false;
  /* in pixels, at least 32 */
  width?: number;
  wrap?: true;
  calculate?: TableCalculation;
}
export interface TableSort {
  property: string;
  direction?: 'descending';
}
export type TableOperator =
  | 'is'
  | 'is-not'
  | 'contains'
  | 'does-not-contain'
  | 'starts-with'
  | 'ends-with'
  | 'equals'
  | 'does-not-equal'
  | 'greater-than'
  | 'less-than'
  | 'at-least'
  | 'at-most'
  | 'is-checked'
  | 'is-not-checked'
  | 'is-before'
  | 'is-after'
  | 'is-on-or-before'
  | 'is-on-or-after'
  | 'is-empty'
  | 'is-not-empty';
/* one comparison: the value it compares with is under the key a cell of the property would use */
export interface TableCondition extends TableCell {
  operator: TableOperator;
}
/* conditions that match together: all of them, or any one */
export interface TableConditionGroup {
  match: 'all' | 'any';
  conditions: TableFilter[];
}
export type TableFilter = TableCondition | TableConditionGroup;
export interface TableView {
  id: string;
  name: string;
  columns?: TableColumn[];
  /* the first sorts first */
  sorts?: TableSort[] | undefined;
  /* any where one condition of the view's own list is enough */
  filterMatch?: 'any';
  filter?: TableFilter[] | undefined;
  /* the id of the property the rows are grouped by */
  groupBy?: string;
  hideEmptyGroups?: true;
  /* the id of the last property that stays in sight when the table scrolls sideways */
  freeze?: string;
  /* keys of groups: an option's id, a related row's id, true, false, or none */
  groupOrder?: string[];
  hiddenGroups?: string[];
  collapsed?: string[];
}
export interface KnowledgeTableDocument {
  /* the id of the view the table was last left in; without one, the first */
  activeView?: string;
  properties: TableProperty[];
  views: TableView[];
  rows: TableRow[];
  /* read from a file of before, which still holds links as properties of their own or as cells of them: read as
     relations, never written as such, and the table is written once as it reads now when it is first opened
     (client/opened.ts) */
  converted?: true;
}

/* The words of a knowledge table: the types of a property, the colours of an option, the operators of a condition, the
   calculations of a column and the keys a cell holds its value under, as the file of a table (disk/disk.ts) and a
   collaboration on one (service/collaborate/) both read them. */
export const TYPES: readonly TablePropertyKind[] = [
  'text',
  'number',
  'checkbox',
  'date',
  'dateTime',
  'time',
  'selection',
  'multipleSelection',
  'relation',
  'rollup',
];
/* the definition's ten, and teal, which the concept draws; gray, brown and pink are kept and drawn as default */
export const COLOURS: readonly string[] = [
  'default',
  'gray',
  'brown',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'red',
  'teal',
];
export const OPERATORS: readonly TableOperator[] = [
  'is',
  'is-not',
  'contains',
  'does-not-contain',
  'starts-with',
  'ends-with',
  'equals',
  'does-not-equal',
  'greater-than',
  'less-than',
  'at-least',
  'at-most',
  'is-checked',
  'is-not-checked',
  'is-before',
  'is-after',
  'is-on-or-before',
  'is-on-or-after',
  'is-empty',
  'is-not-empty',
];
export const CALCULATIONS: readonly TableCalculation[] = [
  'count-all',
  'count-values',
  'count-unique',
  'count-empty',
  'count-not-empty',
  'percent-empty',
  'percent-not-empty',
  'earliest',
  'latest',
  'date-range',
  'sum',
  'average',
  'median',
  'min',
  'max',
  'range',
];
/* the keys a cell holds its value under, in the order they are written */
export const VALUES: readonly TableCellKey[] = [
  'text',
  'number',
  'checked',
  'date',
  'dateTime',
  'time',
  'option',
  'options',
  'rows',
  'item',
  'items',
];
