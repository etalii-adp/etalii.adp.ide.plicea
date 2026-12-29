/* Changes of the views of a table: adding one, its order and its filters. */
import type {
  KnowledgeTableDocument,
  TableCell,
  TableCondition,
  TableConditionGroup,
  TableFilter,
  TableOperator,
  TableView,
} from '../../document';
import { newShortGuidBeside } from '../../../../../../core/platform/ids';
import { drop } from '../../../../../../core/platform/drop';
import { nonEmpty, nth } from '../../../../../../core/platform/present';

/* what an operation answers: why it is refused, or the id of what it made, where it made something */
export interface Outcome {
  refused?: string;
  made?: string;
}
/* the settings of the groups of a view: the order they show in, the ones not shown, the ones folded */
export type GroupSlot = 'groupOrder' | 'hiddenGroups' | 'collapsed';
/* the value a condition compares with, under the key a cell of its property would use */
export type Compared = Omit<TableCell, 'property'>;

export const DONE: Outcome = {};
/* what an operation says of a view, a property, a sort or a condition that the table no longer has */
export const GONE = 'That is no longer in the table.';
export const gone = (): Outcome => ({ refused: GONE });

/* an id nothing of a list has yet: a ShortGuid, as every id (src/core/platform/ids.ts) */
export const freshId = (taken: readonly string[]): string => newShortGuidBeside(taken);
/* a name nothing of a list has yet: a word and a number */
export const fresh = (taken: readonly string[], word: string): string => {
  let number = taken.length + 1;
  while (taken.includes(word + number)) {
    number++;
  }
  return word + number;
};
export const viewIn = (doc: KnowledgeTableDocument, id: string): TableView | undefined =>
  doc.views.find(one => one.id === id);
export const has = (doc: KnowledgeTableDocument, property: string): boolean =>
  doc.properties.some(one => one.id === property);
/* takes one of a list out and puts it after another of the list, or first; the places are those before the move */
export function moved(list: unknown[], from: number, after: number | undefined): void {
  const [one] = list.splice(from, 1);
  const to = after === undefined ? 0 : after < from ? after + 1 : after;
  list.splice(to, 0, one);
}

/* ---- the views ---- */

/* The view a table is left in: the one it names, and its first where it names none or one that is gone. */
export const activeView = (doc: {
  readonly activeView?: string;
  readonly views: ReadonlyArray<{ readonly id: string }>;
}): string | undefined => (doc.views.find(one => one.id === doc.activeView) ?? doc.views[0])?.id;
/* writes the view the table is left in: the first view is the one a table without the key is in */
function leaveIn(doc: KnowledgeTableDocument, id: string | undefined): void {
  if (id === undefined || doc.views[0]?.id === id) {
    delete doc.activeView;
  } else {
    doc.activeView = id;
  }
}

/* A new view with no settings, after the others, made the one the table is left in. Without a name it is named by
   its number. */
export function addView(doc: KnowledgeTableDocument, name?: string): Outcome {
  const id = freshId(doc.views.map(one => one.id));
  doc.views.push({
    id,
    name:
      nonEmpty(name?.trim()) ??
      fresh(
        doc.views.map(one => one.name),
        'View ',
      ),
  });
  leaveIn(doc, id);
  return { made: id };
}
/* Renames a view, refusing an empty name. */
export function renameView(doc: KnowledgeTableDocument, id: string, name: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  if (!name.trim()) {
    return { refused: 'A view has a name.' };
  }
  view.name = name.trim();
  return DONE;
}
/* The copy holds every setting of the original, after it. */
export function duplicateView(doc: KnowledgeTableDocument, id: string): Outcome {
  const at = doc.views.findIndex(one => one.id === id);
  if (at < 0) {
    return gone();
  }
  const made = freshId(doc.views.map(one => one.id));
  const original = nth(doc.views, at);
  doc.views.splice(at + 1, 0, { ...structuredClone(original), id: made, name: `${original.name} copy` });
  return { made };
}
/* A table keeps at least one view. Where the table was left in the view that goes, it is in the first other one. */
export function deleteView(doc: KnowledgeTableDocument, id: string): Outcome {
  if (!viewIn(doc, id)) {
    return gone();
  }
  if (doc.views.length === 1) {
    return { refused: 'A table keeps at least one view.' };
  }
  const active = activeView(doc);
  doc.views = doc.views.filter(one => one.id !== id);
  leaveIn(doc, active === id ? nth(doc.views, 0).id : active);
  return DONE;
}
/* The tab of a view is put after that of another, or first. The table stays in the view it was in. */
export function moveView(doc: KnowledgeTableDocument, id: string, after?: string): Outcome {
  const from = doc.views.findIndex(one => one.id === id);
  const to = after === undefined ? undefined : doc.views.findIndex(one => one.id === after);
  if (from < 0 || to === -1) {
    return gone();
  }
  if (to === from) {
    return DONE;
  }
  const active = activeView(doc);
  moved(doc.views, from, to);
  leaveIn(doc, active);
  return DONE;
}
/* The view the table is left in, kept with the table so that it opens in it again. */
export function switchView(doc: KnowledgeTableDocument, id: string): Outcome {
  if (!viewIn(doc, id)) {
    return gone();
  }
  leaveIn(doc, id);
  return DONE;
}

/* ---- the sorts ---- */

/* Sorts a view by one property more, after those it is sorted by. */
export function addSort(
  doc: KnowledgeTableDocument,
  id: string,
  property: string,
  direction: 'ascending' | 'descending' = 'ascending',
): Outcome {
  const view = viewIn(doc, id);
  if (!view || !has(doc, property)) {
    return gone();
  }
  (view.sorts ??= []).push(direction === 'descending' ? { property, direction } : { property });
  return DONE;
}
/* Sets whether a sort of a view goes up or down. */
export function setSortDirection(
  doc: KnowledgeTableDocument,
  id: string,
  at: number,
  direction: 'ascending' | 'descending',
): Outcome {
  const sort = viewIn(doc, id)?.sorts?.[at];
  if (!sort) {
    return gone();
  }
  if (direction === 'descending') {
    sort.direction = direction;
  } else {
    delete sort.direction;
  }
  return DONE;
}
/* A sort is put after another sort of its view, or first. */
export function moveSort(doc: KnowledgeTableDocument, id: string, at: number, after?: number): Outcome {
  const sorts = viewIn(doc, id)?.sorts;
  if (!sorts?.[at] || (after !== undefined && !sorts[after])) {
    return gone();
  }
  if (after !== at) {
    moved(sorts, at, after);
  }
  return DONE;
}
/* Takes a sort away from a view. */
export function removeSort(doc: KnowledgeTableDocument, id: string, at: number): Outcome {
  const view = viewIn(doc, id);
  if (!view?.sorts?.[at]) {
    return gone();
  }
  view.sorts.splice(at, 1);
  if (!view.sorts.length) {
    delete view.sorts;
  }
  return DONE;
}

/* ---- the filter ---- */

export const isGroup = (one: TableFilter | undefined): one is TableConditionGroup => !!one && 'conditions' in one;
/* what is at a path of a view's filter, which is nothing for the list of the view itself */
export function filterAt(view: TableView, path: readonly number[]): TableFilter | undefined {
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
  if (!path.length) {
    return (view.filter ??= []);
  }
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
  if (!view.filter?.length) {
    delete view.filter;
  }
}

/* A condition with its comparison and the value under its property's key, last in the list of a view or of a group. */
export function addCondition(
  doc: KnowledgeTableDocument,
  id: string,
  into: readonly number[],
  condition: TableCondition,
): Outcome {
  const view = viewIn(doc, id);
  if (!view || !has(doc, condition.property)) {
    return gone();
  }
  /* looked for before the list is asked for, so that a refusal leaves a view without a filter without one */
  if (into.length && !isGroup(filterAt(view, into))) {
    return gone();
  }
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
  if (!found || isGroup(found)) {
    return gone();
  }
  const { property } = found;
  for (const key of Object.keys(found)) {
    drop(found, key as keyof TableCondition);
  }
  Object.assign(found, { property, operator, ...structuredClone(value) });
  return DONE;
}
/* A condition goes, or a group with its conditions. */
export function removeCondition(doc: KnowledgeTableDocument, id: string, at: readonly number[]): Outcome {
  const view = viewIn(doc, id);
  if (!view || !at.length || !filterAt(view, at)) {
    return gone();
  }
  listAt(view, at.slice(0, -1))?.splice(nth(at, at.length - 1), 1);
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
  if (!view || (into.length && !isGroup(filterAt(view, into)))) {
    return gone();
  }
  /* the list of the view is the first level, a group in it the second, and a group in that the third and last */
  if (into.length >= 2) {
    return { refused: 'Filter groups nest to three levels.' };
  }
  listAt(view, into)?.push({ match, conditions: [] });
  return DONE;
}
