/* What a person and the agent do to a Kanban board. Each operation changes the document it is given, and one that adds
   answers the id of what it added. */
import { newShortGuidBeside } from '../../../../../core/platform/ids';
import { drop } from '../../../../../core/platform/drop';
import type { KanbanColor, KanbanColumn, KanbanDocument, KanbanItem, KanbanLane } from '../document';
import { MOST_LIMIT } from '../disk/values';
import { columnOf, partsIn } from './board';

/** Where an item goes: a column, a swimlane where it is in one, and the item it comes before; else it comes last. */
export interface Place {
  readonly column: string;
  readonly lane?: string | undefined;
  readonly before?: string | undefined;
}

const newId = (doc: KanbanDocument): string => newShortGuidBeside(partsIn(doc).map(one => one.id));
/* puts entries of a list before the one that is named, or last */
function putBefore<T extends { id: string }>(list: T[], moved: readonly T[], before?: string): void {
  const rest = list.filter(one => !moved.includes(one));
  const at = before === undefined ? -1 : rest.findIndex(one => one.id === before);
  rest.splice(at < 0 ? rest.length : at, 0, ...moved);
  list.splice(0, list.length, ...rest);
}

export const itemOf = (doc: KanbanDocument, id: string): KanbanItem | undefined => doc.items.find(one => one.id === id);

/** Adds a column before another, or last. */
export function addColumn(doc: KanbanDocument, given: Partial<Omit<KanbanColumn, 'id'>> = {}, before?: string): string {
  const column: KanbanColumn = { id: newId(doc), name: 'New column', ...given };
  putBefore(doc.columns, [column], before);
  return column.id;
}
/** Adds a swimlane before another, or last. */
export function addLane(doc: KanbanDocument, given: Partial<Omit<KanbanLane, 'id'>> = {}, before?: string): string {
  const lane: KanbanLane = { id: newId(doc), name: 'New swimlane', ...given };
  putBefore(doc.lanes, [lane], before);
  return lane.id;
}
/** Adds an item where it is said, or last in the first column; a board without a column gets one. */
export function addItem(
  doc: KanbanDocument,
  given: Partial<Omit<KanbanItem, 'id' | 'column' | 'lane'>> = {},
  place?: Place,
): string {
  const column = place?.column ?? doc.columns[0]?.id ?? addColumn(doc, { name: 'To do' });
  const item: KanbanItem = { id: newId(doc), title: 'New item', column, ...given };
  doc.items.push(item);
  moveItems(doc, [item.id], { ...place, column });
  return item.id;
}

/** Puts items at a place of the board, in the order they had. */
export function moveItems(doc: KanbanDocument, ids: readonly string[], { column, lane, before }: Place): void {
  const moved = doc.items.filter(one => ids.includes(one.id));
  for (const item of moved) {
    item.column = column;
    if (lane === undefined) {
      drop(item, 'lane');
    } else {
      item.lane = lane;
    }
  }
  putBefore(doc.items, moved, before);
}
/** Puts a column or a swimlane before another of its sort, or last. */
export function moveEntry(list: Array<KanbanColumn | KanbanLane>, id: string, before?: string): void {
  putBefore(
    list,
    list.filter(one => one.id === id),
    before === id ? undefined : before,
  );
}

/** Where the items of a column go once it is removed: to the one before it, or after it where it is the first. */
export function heirOf(doc: { readonly columns: ReadonlyArray<{ readonly id: string }> }, id: string): number {
  const at = doc.columns.findIndex(one => one.id === id);
  return at > 0 ? at - 1 : at + 1;
}
/** Takes parts of the board away. What was in a column goes to the one beside it, and what was in a swimlane stands in
    none, so that no work is lost; the last column stays for as long as something is in it. */
export function removeParts(doc: KanbanDocument, ids: readonly string[]): void {
  doc.items = doc.items.filter(one => !ids.includes(one.id));
  for (const id of ids) {
    if (doc.columns.some(one => one.id === id)) {
      const held = doc.items.filter(one => columnOf(doc, one)?.id === id);
      const heir = doc.columns[heirOf(doc, id)];
      if (held.length && !heir) {
        continue;
      }
      for (const item of held) {
        item.column = heir?.id ?? item.column;
      }
      doc.columns = doc.columns.filter(one => one.id !== id);
    }
  }
  const lanes = doc.lanes.filter(one => ids.includes(one.id)).map(one => one.id);
  doc.lanes = doc.lanes.filter(one => !lanes.includes(one.id));
  for (const item of doc.items) {
    if (item.lane !== undefined && lanes.includes(item.lane)) {
      drop(item, 'lane');
    }
  }
}

/** Calls a part of the board otherwise; an empty name changes nothing. */
export function rename(doc: KanbanDocument, id: string, name: string): void {
  const said = name.replace(/\s+/g, ' ').trim();
  const item = itemOf(doc, id);
  const other = [...doc.columns, ...doc.lanes].find(one => one.id === id);
  if (!said) {
    return;
  }
  if (item) {
    item.title = said;
  } else if (other) {
    other.name = said;
  }
}
/** Gives a part of the board a color, or none. */
export function setColor(doc: KanbanDocument, id: string, color: KanbanColor | ''): void {
  const part = [...doc.items, ...doc.columns, ...doc.lanes].find(one => one.id === id);
  if (part && color) {
    part.color = color;
  } else if (part) {
    drop(part, 'color');
  }
}
/** Sets one of the texts of an item, which is gone where it is empty. */
export function setSaid(doc: KanbanDocument, id: string, field: 'text' | 'assignee' | 'link', value: string): void {
  const item = itemOf(doc, id);
  const said = field === 'text' ? value.replace(/\r\n?/g, '\n').trimEnd() : value.replace(/\s+/g, ' ').trim();
  if (item && said.trim()) {
    item[field] = said;
  } else if (item) {
    drop(item, field);
  }
}
/** Gives an item its tags, each once, without the # a person may type before one. */
export function setTags(doc: KanbanDocument, id: string, tags: readonly string[]): void {
  const item = itemOf(doc, id);
  if (!item) {
    return;
  }
  const seen = new Map<string, string>();
  for (const tag of tags) {
    const said = tag.replace(/\s+/g, ' ').trim().replace(/^#+/, '');
    if (said && !seen.has(said.toLowerCase())) {
      seen.set(said.toLowerCase(), said);
    }
  }
  if (seen.size) {
    item.tags = [...seen.values()];
  } else {
    drop(item, 'tags');
  }
}
/** Says how many items a column holds at most; any number where none is given. */
export function setLimit(doc: KanbanDocument, id: string, limit: number | undefined): void {
  const column = doc.columns.find(one => one.id === id);
  if (column && limit !== undefined && limit >= 1) {
    column.limit = Math.min(MOST_LIMIT, Math.round(limit));
  } else if (column) {
    drop(column, 'limit');
  }
}
