/* Reads the parts of a knowledge table from the keys of their lines: its properties, its views and its rows. */
import type { DocumentIdentity } from '../../../../ide/ide-hierarchy/0.0.1/disk/public';
import {
  CALCULATIONS,
  COLOURS,
  type KnowledgeTableDocument,
  OPERATORS,
  PROJECT,
  TYPES,
  type TableCell,
  type TableColumn,
  type TableCondition,
  type TableFilter,
  type TableOption,
  type TableProperty,
  type TablePropertyKind,
  type TableRow,
  type TableSort,
  type TableView,
  VALUES,
} from '../document';
import { type Node, isScalar } from 'yaml';
import {
  fail,
  flag,
  list as listed,
  number,
  once,
  pairsOf,
  scalar,
  text,
} from '../../../../ide/ide-settings/0.0.1/disk/public';

/* what identifies a table: what identifies every document that is an .adp of its own */
export type TableIdentity = DocumentIdentity;
/* what a file read as: what identifies the table and the table; or why it cannot be read */
export type TableRead = { identity: TableIdentity; table: KnowledgeTableDocument } | { error: string };

/* the smallest width a column has, in pixels */
export const MIN_WIDTH = 32;
/* how deep the conditions of a filter nest, counting the view's own list */
export const FILTER_DEPTH = 3;

/* ---- reading ------------------------------------------------------------------------------------------------- */

type Keys = Array<[key: string, value: Node | null]>;
/* the entries of a list; a key with nothing after it, as `rows:` at the end of a file, holds none */
export const list = (node: Node | null | undefined, what: string): Node[] =>
  node != null && isScalar(node) && node.value === null ? [] : listed(node, what);
const oneOf = <T extends string>(node: Node | null | undefined, what: string, known: readonly T[]): T => {
  const value = text(node, what);
  return (known as readonly string[]).includes(value)
    ? (value as T)
    : fail(`${what} is "${value}", and is one of ${known.join(', ')}.`);
};
/* the key of a group: a text, or the true and false a checkbox groups by, which a person may write without quotes */
const groupKey = (node: Node | null | undefined, what: string): string => {
  const value = scalar(node, what);
  return typeof value === 'string' || typeof value === 'boolean' ? String(value) : fail(`${what} is not a text.`);
};

/* the value of a cell or of a condition, of the keys it has beside the ones its form names */
function valueOf(found: Map<string, Node | null>, what: string): Partial<TableCell> {
  const held = VALUES.filter(key => found.has(key));
  if (held.length > 1) {
    fail(`${what} holds more than one value: ${held.join(' and ')}.`);
  }
  const [key] = held;
  if (key === undefined) {
    return {};
  }
  const node = found.get(key);
  const of = `${what}, ${key}`;
  if (key === 'number') {
    return { number: number(node, of) };
  }
  if (key === 'checked') {
    return flag(node, of) ? { checked: true } : {};
  }
  if (key === 'options') {
    return {
      options: list(node, of).map(item => ({
        option: text(once(pairsOf(item, of), of, ['option']).get('option'), of),
      })),
    };
  }
  if (key === 'rows') {
    return {
      rows: list(node, of).map(item => ({ row: text(once(pairsOf(item, of), of, ['row']).get('row'), of) })),
    };
  }
  if (key === 'items') {
    return {
      items: list(node, of).map(item => ({ item: text(once(pairsOf(item, of), of, ['item']).get('item'), of) })),
    };
  }
  return { [key]: text(node, of) };
}
const hasValue = (cell: Partial<TableCell>): boolean =>
  VALUES.some(key => {
    const value = cell[key];
    return value !== undefined && !(Array.isArray(value) && !value.length);
  });

function optionOf(node: Node, what: string): TableOption {
  const found = once(pairsOf(node, what), what, ['id', 'name', 'colour']);
  const option: TableOption = {
    id: text(found.get('id'), `${what}, id`),
    name: text(found.get('name'), `${what}, name`),
  };
  const colour = found.has('colour') ? oneOf(found.get('colour'), `${what}, colour`, COLOURS) : 'default';
  if (colour !== 'default') {
    option.colour = colour;
  }
  return option;
}
/* A property as the file states it. */
export function propertyOf(keys: Keys, what: string): TableProperty {
  const found = once(keys, what, [
    'id',
    'name',
    'type',
    'title',
    'options',
    'target',
    'limit',
    'parent',
    'backlinkName',
    'via',
    'shows',
    'nameFrom',
    'calculate',
  ]);
  const property: TableProperty = {
    id: text(found.get('id'), `${what}, id`),
    name: text(found.get('name'), `${what}, name`),
    /* a link of before is read as a relation (convertLinks) */
    type:
      text(found.get('type'), `${what}, type`) === LINK_BEFORE
        ? (LINK_BEFORE as TablePropertyKind)
        : oneOf(found.get('type'), `${what}, type`, TYPES),
  };
  if (found.has('title') && flag(found.get('title'), `${what}, title`)) {
    property.title = true;
  }
  const options = list(found.get('options'), `${what}, options`).map(item => optionOf(item, `${what}, options`));
  if (options.length) {
    property.options = options;
  }
  if (found.has('target')) {
    property.target = text(found.get('target'), `${what}, target`);
  }
  const limit = found.has('limit') ? oneOf(found.get('limit'), `${what}, limit`, ['one', 'any', 'none']) : 'none';
  if (limit !== 'none') {
    property.limit = limit;
  }
  if (found.has('parent') && flag(found.get('parent'), `${what}, parent`)) {
    property.parent = true;
  }
  if (found.has('backlinkName')) {
    property.backlinkName = text(found.get('backlinkName'), `${what}, backlinkName`);
  }
  if (found.has('via')) {
    property.via = text(found.get('via'), `${what}, via`);
  }
  if (found.has('shows')) {
    property.shows = text(found.get('shows'), `${what}, shows`);
  }
  if (found.has('nameFrom')) {
    property.nameFrom = text(found.get('nameFrom'), `${what}, nameFrom`);
  }
  if (found.has('calculate')) {
    property.calculate = oneOf(found.get('calculate'), `${what}, calculate`, CALCULATIONS);
  }
  return property;
}

function columnOf(node: Node, what: string): TableColumn {
  const found = once(pairsOf(node, what), what, ['property', 'visible', 'width', 'wrap', 'calculate']);
  const column: TableColumn = { property: text(found.get('property'), `${what}, property`) };
  if (found.has('visible') && !flag(found.get('visible'), `${what}, visible`)) {
    column.visible = false;
  }
  if (found.has('width')) {
    const width = number(found.get('width'), `${what}, width`);
    if (!Number.isInteger(width) || width < MIN_WIDTH) {
      fail(`${what}, width is ${width}, and is a whole number of pixels, at least ${MIN_WIDTH}.`);
    }
    column.width = width;
  }
  if (found.has('wrap') && flag(found.get('wrap'), `${what}, wrap`)) {
    column.wrap = true;
  }
  if (found.has('calculate')) {
    column.calculate = oneOf(found.get('calculate'), `${what}, calculate`, CALCULATIONS);
  }
  return column;
}
function sortOf(node: Node, what: string): TableSort {
  const found = once(pairsOf(node, what), what, ['property', 'direction']);
  const sort: TableSort = { property: text(found.get('property'), `${what}, property`) };
  if (
    found.has('direction') &&
    oneOf(found.get('direction'), `${what}, direction`, ['ascending', 'descending']) === 'descending'
  ) {
    sort.direction = 'descending';
  }
  return sort;
}
/* a condition, or a group of them; level is how deep the list it stands in is, the view's own being the first */
function filterOf(node: Node, what: string, level: number): TableFilter {
  const keys = pairsOf(node, what);
  if (keys.some(([key]) => key === 'match' || key === 'conditions')) {
    if (level >= FILTER_DEPTH) {
      fail(`${what} nests its conditions deeper than ${FILTER_DEPTH} levels.`);
    }
    const found = once(keys, what, ['match', 'conditions']);
    return {
      match: oneOf(found.get('match'), `${what}, match`, ['all', 'any']),
      conditions: list(found.get('conditions'), `${what}, conditions`).map(item => filterOf(item, what, level + 1)),
    };
  }
  const found = once(keys, what, ['property', 'operator', ...VALUES]);
  const condition: TableCondition = {
    property: text(found.get('property'), `${what}, property`),
    operator: oneOf(found.get('operator'), `${what}, operator`, OPERATORS),
  };
  return Object.assign(condition, valueOf(found, what));
}
/* A view as the file states it. */
export function viewOf(keys: Keys, what: string): TableView {
  const found = once(keys, what, [
    'id',
    'name',
    'columns',
    'sorts',
    'filterMatch',
    'filter',
    'groupBy',
    'hideEmptyGroups',
    'freeze',
    'groupOrder',
    'hiddenGroups',
    'collapsed',
  ]);
  const view: TableView = { id: text(found.get('id'), `${what}, id`), name: text(found.get('name'), `${what}, name`) };
  const columns = list(found.get('columns'), `${what}, columns`).map(item => columnOf(item, `${what}, columns`));
  if (columns.length) {
    view.columns = columns;
  }
  const sorts = list(found.get('sorts'), `${what}, sorts`).map(item => sortOf(item, `${what}, sorts`));
  if (sorts.length) {
    view.sorts = sorts;
  }
  if (found.has('filterMatch') && oneOf(found.get('filterMatch'), `${what}, filterMatch`, ['all', 'any']) === 'any') {
    view.filterMatch = 'any';
  }
  const filter = list(found.get('filter'), `${what}, filter`).map(item => filterOf(item, `${what}, filter`, 1));
  if (filter.length) {
    view.filter = filter;
  }
  if (found.has('groupBy')) {
    view.groupBy = text(found.get('groupBy'), `${what}, groupBy`);
  }
  if (found.has('hideEmptyGroups') && flag(found.get('hideEmptyGroups'), `${what}, hideEmptyGroups`)) {
    view.hideEmptyGroups = true;
  }
  if (found.has('freeze')) {
    view.freeze = text(found.get('freeze'), `${what}, freeze`);
  }
  for (const key of ['groupOrder', 'hiddenGroups', 'collapsed'] as const) {
    const keysOf = list(found.get(key), `${what}, ${key}`).map(item => groupKey(item, `${what}, ${key}`));
    if (keysOf.length) {
      view[key] = keysOf;
    }
  }
  return view;
}

/* A row as the file states it. */
export function rowOf(keys: Keys, what: string): TableRow {
  const found = once(keys, what, ['id', 'cells']);
  const row: TableRow = { id: text(found.get('id'), `${what}, id`) };
  const cells: TableCell[] = [];
  for (const item of list(found.get('cells'), `${what}, cells`)) {
    const of = `${what}, cells`;
    const held = once(pairsOf(item, of), of, ['property', ...VALUES]);
    const cell: TableCell = { property: text(held.get('property'), `${of}, property`), ...valueOf(held, of) };
    /* a box that is not ticked, and a list of nothing, are no value: such a cell is not there */
    if (hasValue(cell)) {
      cells.push(cell);
    } else if (!VALUES.some(key => held.has(key))) {
      fail(`${of} has a cell without a value.`);
    }
  }
  if (cells.length) {
    row.cells = cells;
  }
  return row;
}

/* A link of before, a type of property of its own: a relation now, which names items by their ids */
const LINK_BEFORE = 'link';
/** What a file of before holds as links, read as relations: a link property is a relation to the same document, or to
    the items of the project where it named no document, of one item unless it held any number; a cell of one holds
    the items as rows. The table is marked converted, so that it is written as it reads now once it is used. */
export function convertLinks(table: KnowledgeTableDocument): void {
  for (const property of table.properties) {
    if ((property.type as string) !== LINK_BEFORE) {
      continue;
    }
    property.type = 'relation';
    property.target ??= PROJECT;
    if (property.limit === 'any') {
      delete property.limit;
    } else {
      property.limit = 'one';
    }
    table.converted = true;
  }
  for (const row of table.rows) {
    for (const cell of row.cells ?? []) {
      if (cell.item === undefined && cell.items === undefined) {
        continue;
      }
      const held = cell.items?.map(one => one.item) ?? (cell.item === undefined ? [] : [cell.item]);
      delete cell.item;
      delete cell.items;
      if (held.length) {
        cell.rows = held.map(row => ({ row }));
      }
      table.converted = true;
    }
  }
  /* a cell of a property that is no link holds nothing under the keys of a link */
  for (const row of table.rows) {
    if (row.cells) {
      row.cells = row.cells.filter(cell => hasValue(cell));
    }
  }
  for (const row of table.rows) {
    if (row.cells && !row.cells.length) {
      delete row.cells;
    }
  }
}
