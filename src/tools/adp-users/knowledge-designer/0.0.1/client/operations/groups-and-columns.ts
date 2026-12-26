/* Changes of the groups of a view and of its columns: their order, their width and what is frozen. */
import type { KnowledgeTableDocument, TableColumn, TableView } from '../../document';
import { DONE, type GroupSlot, type Outcome, filterAt, gone, has, isGroup, moved, viewIn } from './views-and-filters';
import { drop } from '../../../../../../core/platform/drop';

/* Whether all conditions have to match or any one is enough, of the list of a view ([]) or of a group. */
export function setMatch(
  doc: KnowledgeTableDocument,
  id: string,
  at: readonly number[],
  match: 'all' | 'any',
): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  if (!at.length) {
    if (match === 'any') {
      view.filterMatch = match;
    } else {
      delete view.filterMatch;
    }
    return DONE;
  }
  const group = filterAt(view, at);
  if (!isGroup(group)) {
    return gone();
  }
  group.match = match;
  return DONE;
}

/* ---- the groups ---- */

export const SLOTS: readonly GroupSlot[] = ['groupOrder', 'hiddenGroups', 'collapsed'];
/* the settings of the groups belong to the grouping, and go with it */
export function forgetGroups(view: TableView): void {
  for (const slot of SLOTS) {
    drop(view, slot);
  }
}
/* Groups the rows of a view by a property. */
export function groupBy(doc: KnowledgeTableDocument, id: string, property: string): Outcome {
  const view = viewIn(doc, id);
  if (!view || !has(doc, property)) {
    return gone();
  }
  forgetGroups(view);
  view.groupBy = property;
  return DONE;
}
/* Takes away the grouping of a view. */
export function ungroup(doc: KnowledgeTableDocument, id: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  forgetGroups(view);
  delete view.groupBy;
  delete view.hideEmptyGroups;
  return DONE;
}
/* Sets whether a view hides its groups that hold no rows. */
export function hideEmptyGroups(doc: KnowledgeTableDocument, id: string, hide: boolean): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  if (hide) {
    view.hideEmptyGroups = true;
  } else {
    delete view.hideEmptyGroups;
  }
  return DONE;
}
/* A group is hidden (hiddenGroups), folded (collapsed) or given a place after the ones that have one (groupOrder),
   by its key. A key is in a list once. */
export function setGroup(doc: KnowledgeTableDocument, id: string, slot: GroupSlot, key: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  const keys = (view[slot] ??= []);
  if (!keys.includes(key)) {
    keys.push(key);
  }
  return DONE;
}
/* A hidden group shows again, a folded one unfolds, or a group no longer has a place of its own. */
export function unsetGroup(doc: KnowledgeTableDocument, id: string, slot: GroupSlot, key: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  const keys = view[slot]?.filter(one => one !== key);
  if (keys?.length) {
    view[slot] = keys;
  } else {
    drop(view, slot);
  }
  return DONE;
}
/* A group is put after another, or first. shown is the keys of the groups in the order the view shows them, which
   holds the ones the view lists no place for: the view lists them all afterwards, in the order that is left. */
export function moveGroup(
  doc: KnowledgeTableDocument,
  id: string,
  key: string,
  shown: readonly string[],
  after?: string,
): Outcome {
  const view = viewIn(doc, id);
  const order = [...shown];
  const from = order.indexOf(key);
  const to = after === undefined ? undefined : order.indexOf(after);
  if (!view || from < 0 || to === -1) {
    return gone();
  }
  if (to !== from) {
    moved(order, from, to);
  }
  view.groupOrder = order;
  return DONE;
}

/* ---- the columns ---- */

/* the smallest width of a column, in pixels: "at least 32" */
export const NARROWEST = 32;
/* The columns of a view in the order it shows them, hidden ones among them: the ones it lists first, with what it
   says of each, and the other properties after them as the table has them. */
export function columnsOf(doc: KnowledgeTableDocument, id: string): TableColumn[] {
  const listed = (viewIn(doc, id)?.columns ?? []).filter(one => has(doc, one.property));
  return [
    ...listed,
    ...doc.properties
      .filter(one => !listed.some(column => column.property === one.id))
      .map(one => ({ property: one.id })),
  ];
}
/* What a view says of a column, which it lists from then on. A column that is listed comes before every one that is
   not, so each column that shows before it is listed first, with nothing said of it: it stays where it shows. */
export function listed(doc: KnowledgeTableDocument, view: TableView, property: string): TableColumn {
  const found = view.columns?.find(one => one.property === property);
  if (found) {
    return found;
  }
  const columns = (view.columns ??= []);
  for (const one of columnsOf(doc, view.id)) {
    if (!columns.includes(one)) {
      columns.push(one);
    }
    if (one.property === property) {
      return one;
    }
  }
  /* not reached for a property of the table */
  const made = { property };
  columns.push(made);
  return made;
}
/* A column is shown or hidden, made as wide as it is dragged, or wraps its text, in one view. The view lists a column
   for what differs from a column as it starts, and keeps one it lists for its place among the columns. The column
   that names a row is always there. */
export function setColumn(
  doc: KnowledgeTableDocument,
  id: string,
  property: string,
  to: { visible?: boolean; width?: number; wrap?: boolean },
): Outcome {
  const view = viewIn(doc, id);
  const of = doc.properties.find(one => one.id === property);
  if (!view || !of) {
    return gone();
  }
  if (to.visible === false && of.title) {
    return { refused: 'The column that names a row is always there.' };
  }
  /* a column that is not listed is as a column starts: what leaves it so lists nothing */
  const says = to.visible === false || to.width !== undefined || to.wrap === true;
  if (!says && !view.columns?.some(one => one.property === property)) {
    return DONE;
  }
  const column = listed(doc, view, property);
  if (to.visible === false) {
    column.visible = false;
  } else if (to.visible) {
    delete column.visible;
  }
  if (to.width !== undefined) {
    column.width = Math.max(NARROWEST, Math.round(to.width));
  }
  if (to.wrap) {
    column.wrap = true;
  } else if (to.wrap === false) {
    delete column.wrap;
  }
  return DONE;
}
/* A column is put after another, or first, in one view: the properties of the table stay in their order. The column
   and each one before its new place are listed where the view did not list them. */
export function moveColumn(doc: KnowledgeTableDocument, id: string, property: string, after?: string): Outcome {
  const view = viewIn(doc, id);
  if (!view || !has(doc, property) || (after !== undefined && !has(doc, after))) {
    return gone();
  }
  const order = columnsOf(doc, id).map(one => one.property);
  const others = order.filter(one => one !== property);
  const before = after === undefined ? [] : others.slice(0, others.indexOf(after) + 1);
  if (order.indexOf(property) === before.length) {
    return DONE;
  }
  for (const one of before) {
    listed(doc, view, one);
  }
  const columns = (view.columns ??= []);
  /* the column itself is listed for its new place, so nothing but what comes before that is listed for it */
  const mine = columns.find(one => one.property === property) ?? { property };
  if (!columns.includes(mine)) {
    columns.push(mine);
  }
  columns.splice(columns.indexOf(mine), 1);
  columns.splice(after === undefined ? 0 : columns.findIndex(one => one.property === after) + 1, 0, mine);
  return DONE;
}
/* Back to a column as it starts: shown, as wide as any, not wrapped, with no calculation, where the table has it. */
export function resetColumn(doc: KnowledgeTableDocument, id: string, property: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  const columns = view.columns?.filter(one => one.property !== property);
  if (columns?.length) {
    view.columns = columns;
  } else {
    delete view.columns;
  }
  return DONE;
}
/* The columns up to and including that of a property stay in sight when the table scrolls sideways. */
export function freeze(doc: KnowledgeTableDocument, id: string, property: string): Outcome {
  const view = viewIn(doc, id);
  if (!view || !has(doc, property)) {
    return gone();
  }
  view.freeze = property;
  return DONE;
}
/* Takes away the frozen columns of a view. */
export function unfreeze(doc: KnowledgeTableDocument, id: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  delete view.freeze;
  return DONE;
}
