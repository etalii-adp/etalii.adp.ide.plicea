/* What a board offers in the Toolbox, and where what is added from it goes. */
import type { Adding, ToolboxEntry } from '../../../../../core/client/portal/tool/kit';
import type { KanbanDocument } from '../document';
import type { Sort } from '../format/board';
import { type Place, addColumn, addItem, addLane, itemOf } from '../format/operations';
import { roomAt, targetAt } from './handling/targets';

export const OFFERS: readonly ToolboxEntry[] = [
  { id: 'item', label: 'Item', icon: 'note', color: 'yellow' },
  { id: 'column', label: 'Column', icon: 'columns', color: 'blue' },
  { id: 'lane', label: 'Swimlane', icon: 'queue', color: 'purple' },
] satisfies ReadonlyArray<ToolboxEntry & { id: Sort }>;
export const isSort = (entry: string): entry is Sort => OFFERS.some(one => one.id === entry);

/* where an item goes that is added without a place: beside what is selected */
function beside(doc: KanbanDocument, picked: string): Place | undefined {
  const item = itemOf(doc, picked);
  if (item) {
    return { column: item.column, lane: item.lane };
  }
  const column = doc.columns.find(one => one.id === picked) ?? doc.columns[0];
  return column && { column: column.id, lane: doc.lanes.find(one => one.id === picked)?.id };
}
/** Adds what the Toolbox says: where it was dropped, or last. */
export function addOffered(doc: KanbanDocument, { entry, dropped, picked }: Adding): string {
  const target = dropped && isSort(entry) ? targetAt(roomAt(dropped), entry, dropped) : undefined;
  const before = target && target.sort !== 'item' ? target.before : undefined;
  if (entry === 'column') {
    return addColumn(doc, {}, before);
  }
  if (entry === 'lane') {
    return addLane(doc, {}, before);
  }
  return addItem(doc, {}, target?.sort === 'item' ? target.place : beside(doc, picked));
}
