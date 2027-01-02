/* What a Kanban board holds as it is read: where an item shows, what is in a place of the board, and its rows. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { KanbanColumn, KanbanDocument, KanbanItem, KanbanLane } from '../document';

export type Board = DeepReadonly<KanbanDocument>;
export type Item = DeepReadonly<KanbanItem>;
export type Column = DeepReadonly<KanbanColumn>;
export type Lane = DeepReadonly<KanbanLane>;
/** What a part of a board is. */
export type Sort = 'item' | 'column' | 'lane';

/** What a part with an id is; nothing where the board has none. */
export function sortOf(doc: Board, id: string): Sort | undefined {
  const has = (list: ReadonlyArray<{ readonly id: string }>): boolean => list.some(one => one.id === id);
  return has(doc.items) ? 'item' : has(doc.columns) ? 'column' : has(doc.lanes) ? 'lane' : undefined;
}
/** The column an item shows in: its own, and the first where the board has not got it, so that it is never lost. */
export const columnOf = (doc: Board, item: Item): Column | undefined =>
  doc.columns.find(one => one.id === item.column) ?? doc.columns[0];
/** The swimlane an item shows in; nothing for one that stands beside them all. */
export const laneOf = (doc: Board, item: Item): Lane | undefined =>
  item.lane === undefined ? undefined : doc.lanes.find(one => one.id === item.lane);

/** The items of a place of the board, in their order, of those that are given. */
export const itemsAt = (doc: Board, items: readonly Item[], column: string, lane?: string): readonly Item[] =>
  items.filter(item => columnOf(doc, item)?.id === column && laneOf(doc, item)?.id === lane);

/** A row of the board: a swimlane, or what stands in none. */
export interface Row {
  readonly lane?: Lane;
  readonly items: readonly Item[];
}
/** The rows of the board: its swimlanes, and below them what is in none where there is something; of a board without
    swimlanes the one row it is. */
export function rowsOf(doc: Board, items: readonly Item[]): readonly Row[] {
  const rows: Row[] = doc.lanes.map(lane => ({ lane, items: items.filter(item => laneOf(doc, item) === lane) }));
  const none = items.filter(item => !laneOf(doc, item));
  return none.length || !rows.length ? [...rows, { items: none }] : rows;
}
/** Every part of the board in the order a person reads it: its columns, its swimlanes, its items. */
export const partsIn = (doc: Board): ReadonlyArray<Column | Lane | Item> => [
  ...doc.columns,
  ...doc.lanes,
  ...doc.items,
];
/** How many items a column holds, whatever is searched for. */
export const countIn = (doc: Board, column: string): number =>
  doc.items.filter(item => columnOf(doc, item)?.id === column).length;
/** Whether a column holds more than it may. */
export const isOver = (doc: Board, { id, limit }: Column): boolean => limit !== undefined && countIn(doc, id) > limit;

/** Who the items of a board are assigned to, each once, by the alphabet. */
export const peopleOf = (doc: Board): readonly string[] =>
  [...new Set(doc.items.flatMap(item => item.assignee ?? []))].sort((a, b) => a.localeCompare(b));
