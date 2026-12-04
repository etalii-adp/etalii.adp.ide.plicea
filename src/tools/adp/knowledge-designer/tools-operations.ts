/* The operations of a knowledge table: one function a gesture, as the Knowledge designer of ADP has them
   (definitions/designers/knowledge.md, "Gestures and operations", and the operations of knowledge.des). Each changes
   the table it is handed, which is a copy the tool writes afterwards, and answers what it made. An operation that is
   refused changes nothing and says why.

   A view is named by its id, a property by its id, a sort by its place among the sorts of its view, and a condition
   or a group of conditions by its path: the places that lead to it from the view's own list, so [1, 0] is the first
   of the second, and [] the list of the view itself. A key is written only where it differs from its default, and a
   list only where it holds something, as the file of a table has it. */
import type {
  KnowledgeTableDocument,
  TableCell,
  TableCondition,
  TableConditionGroup,
  TableFilter,
  TableOperator,
  TableView,
} from './tools-document';

/* what an operation answers: why it is refused, or the id of what it made, where it made something */
export interface Outcome {
  refused?: string;
  made?: string;
}
/* the settings of the groups of a view: the order they show in, the ones not shown, the ones folded */
export type GroupSlot = 'groupOrder' | 'hiddenGroups' | 'collapsed';
/* the value a condition compares with, under the key a cell of its property would use */
export type Compared = Omit<TableCell, 'property'>;

const DONE: Outcome = {};
/* what an operation says of a view, a property, a sort or a condition that the table no longer has */
export const GONE = 'That is no longer in the table.';
const gone = (): Outcome => ({ refused: GONE });

/* a name nothing of a list has yet: a word and a number */
export const fresh = (taken: readonly string[], word: string): string => {
  let number = taken.length + 1;
  while (taken.includes(word + number)) number++;
  return word + number;
};
const viewIn = (doc: KnowledgeTableDocument, id: string): TableView | undefined => doc.views.find(one => one.id === id);
const has = (doc: KnowledgeTableDocument, property: string): boolean => doc.properties.some(one => one.id === property);
/* takes one of a list out and puts it after another of the list, or first; the places are those before the move */
function moved<T>(list: T[], from: number, after: number | undefined): void {
  const [one] = list.splice(from, 1);
  const to = after === undefined ? 0 : after < from ? after + 1 : after;
  list.splice(to, 0, one);
}

/* ---- the views ---- */

/* The view a table is left in: the one it names, and its first where it names none or one that is gone. */
export const activeView = (doc: {
  readonly activeView?: string;
  readonly views: readonly { readonly id: string }[];
}): string | undefined => (doc.views.find(one => one.id === doc.activeView) ?? doc.views[0])?.id;
/* writes the view the table is left in: the first view is the one a table without the key is in */
function leaveIn(doc: KnowledgeTableDocument, id: string | undefined): void {
  if (id === undefined || doc.views[0]?.id === id) delete doc.activeView;
  else doc.activeView = id;
}

/* A new view with no settings, after the others, made the one the table is left in. Without a name it is named by
   its number. */
export function addView(doc: KnowledgeTableDocument, name?: string): Outcome {
  const id = fresh(
    doc.views.map(one => one.id),
    'view',
  );
  doc.views.push({
    id,
    name:
      name?.trim() ||
      fresh(
        doc.views.map(one => one.name),
        'View ',
      ),
  });
  leaveIn(doc, id);
  return { made: id };
}
export function renameView(doc: KnowledgeTableDocument, id: string, name: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) return gone();
  if (!name.trim()) return { refused: 'A view has a name.' };
  view.name = name.trim();
  return DONE;
}
/* The copy holds every setting of the original, after it. */
export function duplicateView(doc: KnowledgeTableDocument, id: string): Outcome {
  const at = doc.views.findIndex(one => one.id === id);
  if (at < 0) return gone();
  const made = fresh(
    doc.views.map(one => one.id),
    'view',
  );
  const original = doc.views[at];
  doc.views.splice(at + 1, 0, { ...structuredClone(original), id: made, name: `${original.name} copy` });
  return { made };
}
/* A table keeps at least one view. Where the table was left in the view that goes, it is in the first other one. */
export function deleteView(doc: KnowledgeTableDocument, id: string): Outcome {
  if (!viewIn(doc, id)) return gone();
  if (doc.views.length === 1) return { refused: 'A table keeps at least one view.' };
  const active = activeView(doc);
  doc.views = doc.views.filter(one => one.id !== id);
  leaveIn(doc, active === id ? doc.views[0].id : active);
  return DONE;
}
/* The tab of a view is put after that of another, or first. The table stays in the view it was in. */
export function moveView(doc: KnowledgeTableDocument, id: string, after?: string): Outcome {
  const from = doc.views.findIndex(one => one.id === id);
  const to = after === undefined ? undefined : doc.views.findIndex(one => one.id === after);
  if (from < 0 || to === -1) return gone();
  if (to === from) return DONE;
  const active = activeView(doc);
  moved(doc.views, from, to);
  leaveIn(doc, active);
  return DONE;
}
/* The view the table is left in, kept with the table so that it opens in it again. */
export function switchView(doc: KnowledgeTableDocument, id: string): Outcome {
  if (!viewIn(doc, id)) return gone();
  leaveIn(doc, id);
  return DONE;
}

/* ---- the sorts ---- */

export function addSort(
  doc: KnowledgeTableDocument,
  id: string,
  property: string,
  direction: 'ascending' | 'descending' = 'ascending',
): Outcome {
  const view = viewIn(doc, id);
  if (!view || !has(doc, property)) return gone();
  (view.sorts ??= []).push(direction === 'descending' ? { property, direction } : { property });
  return DONE;
}
export function setSortDirection(
  doc: KnowledgeTableDocument,
  id: string,
  at: number,
  direction: 'ascending' | 'descending',
): Outcome {
  const sort = viewIn(doc, id)?.sorts?.[at];
  if (!sort) return gone();
  if (direction === 'descending') sort.direction = direction;
  else delete sort.direction;
  return DONE;
}
/* A sort is put after another sort of its view, or first. */
export function moveSort(doc: KnowledgeTableDocument, id: string, at: number, after?: number): Outcome {
  const sorts = viewIn(doc, id)?.sorts;
  if (!sorts?.[at] || (after !== undefined && !sorts[after])) return gone();
  if (after !== at) moved(sorts, at, after);
  return DONE;
}
export function removeSort(doc: KnowledgeTableDocument, id: string, at: number): Outcome {
  const view = viewIn(doc, id);
  if (!view?.sorts?.[at]) return gone();
  view.sorts.splice(at, 1);
  if (!view.sorts.length) delete view.sorts;
  return DONE;
}

/* ---- the filter ---- */

const isGroup = (one: TableFilter | undefined): one is TableConditionGroup => !!one && 'conditions' in one;
/* what is at a path of a view's filter, which is nothing for the list of the view itself */
function filterAt(view: TableView, path: readonly number[]): TableFilter | undefined {
  let list: TableFilter[] | undefined = view.filter;
  let found: TableFilter | undefined;
  for (const at of path) {
    found = list?.[at];
    list = isGroup(found) ? found.conditions : undefined;
  }
  return found;
}
/* the list a path names: that of the view for [], which it gets where it has none yet, or that of a group */
function listAt(view: TableView, path: readonly number[]): TableFilter[] | undefined {
  if (!path.length) return (view.filter ??= []);
  const group = filterAt(view, path);
  return isGroup(group) ? group.conditions : undefined;
}
/* The condition at a path of a view's filter, as the table has it now. A gesture changes one part of a condition, its
   comparison or what it compares with, and keeps the other as the table has it at that moment: a part that is taken
   from what was drawn is the one of a moment ago where two gestures follow each other faster than the table is
   written. */
export function conditionAt(
  doc: KnowledgeTableDocument,
  id: string,
  at: readonly number[],
): TableCondition | undefined {
  const view = viewIn(doc, id);
  const found = view && filterAt(view, at);
  return found && !isGroup(found) ? found : undefined;
}
/* a view that has no condition has no filter */
function tidy(view: TableView): void {
  if (!view.filter?.length) delete view.filter;
}

/* A condition with its comparison and the value under its property's key, last in the list of a view or of a group. */
export function addCondition(
  doc: KnowledgeTableDocument,
  id: string,
  into: readonly number[],
  condition: TableCondition,
): Outcome {
  const view = viewIn(doc, id);
  if (!view || !has(doc, condition.property)) return gone();
  /* looked for before the list is asked for, so that a refusal leaves a view without a filter without one */
  if (into.length && !isGroup(filterAt(view, into))) return gone();
  listAt(view, into)?.push(structuredClone(condition));
  return DONE;
}
/* The comparison of a condition with the value it compares, in one step: the value of another key goes. */
export function setCondition(
  doc: KnowledgeTableDocument,
  id: string,
  at: readonly number[],
  operator: TableOperator,
  value: Compared = {},
): Outcome {
  const view = viewIn(doc, id);
  const found = view && filterAt(view, at);
  if (!found || isGroup(found)) return gone();
  const { property } = found;
  for (const key of Object.keys(found)) delete found[key as keyof TableCondition];
  Object.assign(found, { property, operator, ...structuredClone(value) });
  return DONE;
}
/* A condition goes, or a group with its conditions. */
export function removeCondition(doc: KnowledgeTableDocument, id: string, at: readonly number[]): Outcome {
  const view = viewIn(doc, id);
  if (!view || !at.length || !filterAt(view, at)) return gone();
  listAt(view, at.slice(0, -1))?.splice(at[at.length - 1], 1);
  tidy(view);
  return DONE;
}
/* A group of conditions that match all or any, last in the list of a view or of a group. */
export function addFilterGroup(
  doc: KnowledgeTableDocument,
  id: string,
  into: readonly number[],
  match: 'all' | 'any' = 'all',
): Outcome {
  const view = viewIn(doc, id);
  if (!view || (into.length && !isGroup(filterAt(view, into)))) return gone();
  /* the list of the view is the first level, a group in it the second, and a group in that the third and last */
  if (into.length >= 2) return { refused: 'Filter groups nest to three levels.' };
  listAt(view, into)?.push({ match, conditions: [] });
  return DONE;
}
/* Whether all conditions have to match or any one is enough, of the list of a view ([]) or of a group. */
export function setMatch(
  doc: KnowledgeTableDocument,
  id: string,
  at: readonly number[],
  match: 'all' | 'any',
): Outcome {
  const view = viewIn(doc, id);
  if (!view) return gone();
  if (!at.length) {
    if (match === 'any') view.filterMatch = match;
    else delete view.filterMatch;
    return DONE;
  }
  const group = filterAt(view, at);
  if (!isGroup(group)) return gone();
  group.match = match;
  return DONE;
}

/* ---- the groups ---- */

const SLOTS: readonly GroupSlot[] = ['groupOrder', 'hiddenGroups', 'collapsed'];
/* the settings of the groups belong to the grouping, and go with it */
function forgetGroups(view: TableView): void {
  for (const slot of SLOTS) delete view[slot];
}
export function groupBy(doc: KnowledgeTableDocument, id: string, property: string): Outcome {
  const view = viewIn(doc, id);
  if (!view || !has(doc, property)) return gone();
  forgetGroups(view);
  view.groupBy = property;
  return DONE;
}
export function ungroup(doc: KnowledgeTableDocument, id: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) return gone();
  forgetGroups(view);
  delete view.groupBy;
  delete view.hideEmptyGroups;
  return DONE;
}
export function hideEmptyGroups(doc: KnowledgeTableDocument, id: string, hide: boolean): Outcome {
  const view = viewIn(doc, id);
  if (!view) return gone();
  if (hide) view.hideEmptyGroups = true;
  else delete view.hideEmptyGroups;
  return DONE;
}
/* A group is hidden (hiddenGroups), folded (collapsed) or given a place after the ones that have one (groupOrder),
   by its key. A key is in a list once. */
export function setGroup(doc: KnowledgeTableDocument, id: string, slot: GroupSlot, key: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) return gone();
  const keys = (view[slot] ??= []);
  if (!keys.includes(key)) keys.push(key);
  return DONE;
}
/* A hidden group shows again, a folded one unfolds, or a group no longer has a place of its own. */
export function unsetGroup(doc: KnowledgeTableDocument, id: string, slot: GroupSlot, key: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) return gone();
  const keys = view[slot]?.filter(one => one !== key);
  if (keys?.length) view[slot] = keys;
  else delete view[slot];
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
  if (!view || from < 0 || to === -1) return gone();
  if (to !== from) moved(order, from, to);
  view.groupOrder = order;
  return DONE;
}

/* ---- the columns ---- */

/* A column is shown or hidden in a view. The view lists a column for what differs from a column as it starts, and
   keeps one it lists for its place among the columns. The column that names a row is always there. */
export function setColumn(
  doc: KnowledgeTableDocument,
  id: string,
  property: string,
  to: { visible?: boolean },
): Outcome {
  const view = viewIn(doc, id);
  const of = doc.properties.find(one => one.id === property);
  if (!view || !of) return gone();
  if (to.visible === false && of.title) return { refused: 'The column that names a row is always there.' };
  const listed = view.columns?.find(one => one.property === property);
  if (to.visible === false) {
    if (listed) listed.visible = false;
    else (view.columns ??= []).push({ property, visible: false });
  } else if (to.visible && listed) delete listed.visible;
  return DONE;
}
