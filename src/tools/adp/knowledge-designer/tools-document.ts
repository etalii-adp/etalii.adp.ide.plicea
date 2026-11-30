/* Designer of knowledge, as the knowledge designer of ADP has it: a table of rows with a value for each property, where
   a property is of a type, and views that each show the table in their own way. A relation names rows of a table,
   which is this one or another item of the project (target, by its id); a link names an item, by its id. */
export type TablePropertyType =
  'title' | 'text' | 'number' | 'selection' | 'multipleSelection' | 'checkbox' | 'date' | 'relation' | 'link';
export interface TableOption {
  name: string;
  colour?: string;
}
export interface TableProperty {
  id: string;
  name: string;
  type: TablePropertyType;
  /* what a selection chooses from */
  options?: TableOption[];
  /* the item that holds the table a relation names rows of; without one, this table */
  target?: string;
}
/* a text, a number, a tick, or several: the names of options, or the ids of rows */
export type TableValue = string | number | boolean | string[];
export interface TableRow {
  id: string;
  values: Record<string, TableValue>;
}
export interface TableView {
  name: string;
  sort?: { property: string; descending?: boolean };
  /* only the rows that have this value for the property */
  filter?: { property: string; is: string };
  /* the properties this view leaves out */
  hidden?: string[];
}
export interface KnowledgeTableDocument {
  properties: TableProperty[];
  rows: TableRow[];
  views: TableView[];
}
