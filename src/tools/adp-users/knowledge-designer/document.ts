/* Designer of knowledge, as the Knowledge designer of ADP has it (definitions/designers/knowledge.md): a table of rows
   with a cell for each property they have a value for, where a property is of a type, and views that each show the
   table in their own way. Everything that names a property, an option, a view or a row names it by its id. A relation
   names rows of a table, which is this one or another item of the project (target, by its id); a link names an item,
   by its id. It is what the file of a table holds beside what identifies it (project-format.md): a key that is not
   there has its default. */
export type TablePropertyType =
  | 'text'
  | 'number'
  | 'checkbox'
  | 'date'
  | 'dateTime'
  | 'time'
  | 'selection'
  | 'multipleSelection'
  | 'relation'
  | 'link'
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
  type: TablePropertyType;
  /* the one text property whose value names a row */
  title?: true;
  /* what a selection chooses from */
  options?: TableOption[];
  /* the item that holds the table a relation names rows of; without one, this table. Of a link, the item whose
     document holds the items it names (by their key there, src/core/platform/service/items.ts); without one, a link names
     items of the project. */
  target?: string;
  /* how many rows or items a cell holds: a relation holds any number unless one, a link holds one unless any (as a
     link did before it could hold more) */
  limit?: 'one' | 'any';
  /* a relation to this table that says which row a row is under */
  parent?: true;
  /* the name a relation has on the other table: kept as written, and not used */
  backlinkName?: string;
  /* Of a rollup, which a row is given and never holds: what it fetches from, a relation or a link of this table by its
     id, LINKED_ROWS, the rows and items of other documents the row is linked with (ide-links), or ITSELF, the row
     itself; without one it shows nothing. */
  via?: string;
  /* of a rollup, what it shows of each: a property, by its id in the table the relation or the link names, and by its
     name in each table rows are linked with, or HIERARCHICAL_NAME; without one, the name of each */
  shows?: string;
  /* of a rollup, a calculation of what it shows, as under a column; without one, each value as it is */
  calculate?: TableCalculation;
}
/* what a rollup fetches from where it shows what the rows linked with a row hold (TableProperty.via) */
export const LINKED_ROWS = 'linked';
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
  options?: { option: string }[];
  /* ids of rows of the table the property names */
  rows?: { row: string }[];
  /* the id of an item of the project, or the key of an item of the document a link names items of: of a link that
     holds one */
  item?: string;
  /* the same, of a link that holds any number */
  items?: { item: string }[];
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
  sorts?: TableSort[];
  /* any where one condition of the view's own list is enough */
  filterMatch?: 'any';
  filter?: TableFilter[];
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
}

/* The words of a knowledge table: the types of a property, the colours of an option, the operators of a condition, the
   calculations of a column and the keys a cell holds its value under, as the file of a table (disk/disk.ts) and a
   collaboration on one (service/collaborate/) both read them. */
export const TYPES: readonly TablePropertyType[] = [
  'text',
  'number',
  'checkbox',
  'date',
  'dateTime',
  'time',
  'selection',
  'multipleSelection',
  'relation',
  'link',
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
