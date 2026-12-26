import type {
  KnowledgeTableDocument,
  TableCalculation,
  TableCell,
  TableColumn,
  TableCondition,
  TableConditionGroup,
  TableFilter,
  TableOperator,
  TableOption,
  TableProperty,
  TablePropertyKind,
  TableRow,
  TableView,
} from '../document';
import { CALCULATIONS, HIERARCHICAL_NAME, ITSELF, LINKED_ROWS, TYPES } from '../document';
import { calculationsOf, held, holdsMany, KEYS, relatedName, type Named } from './query';
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import { newShortGuidBeside } from '../../../../../core/platform/ids';
import { drop } from '../../../../../core/platform/drop';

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
const viewIn = (doc: KnowledgeTableDocument, id: string): TableView | undefined => doc.views.find(one => one.id === id);
const has = (doc: KnowledgeTableDocument, property: string): boolean => doc.properties.some(one => one.id === property);
/* takes one of a list out and puts it after another of the list, or first; the places are those before the move */
function moved(list: unknown[], from: number, after: number | undefined): void {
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
      name?.trim() ||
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
  const original = doc.views[at];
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
  leaveIn(doc, active === id ? doc.views[0].id : active);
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

const SLOTS: readonly GroupSlot[] = ['groupOrder', 'hiddenGroups', 'collapsed'];
/* the settings of the groups belong to the grouping, and go with it */
function forgetGroups(view: TableView): void {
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
function listed(doc: KnowledgeTableDocument, view: TableView, property: string): TableColumn {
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

/* ---- the properties ---- */

const same = (one: string, other: string): boolean => one.trim().toLowerCase() === other.trim().toLowerCase();
/* A name none of a list has, ignoring case: the name itself, or the name with the smallest number from 2 that is
   free (DESL, uniqueName). */
export function uniqueName(name: string, taken: readonly string[]): string {
  if (!taken.some(one => same(one, name))) {
    return name;
  }
  let number = 2;
  while (taken.some(one => same(one, `${name} ${number}`))) {
    number++;
  }
  return `${name} ${number}`;
}
const NAMELESS = 'A property has a name.';
const propertyIn = (doc: KnowledgeTableDocument, id: string): TableProperty | undefined =>
  doc.properties.find(one => one.id === id);
const propertyId = (doc: KnowledgeTableDocument): string => freshId(doc.properties.map(one => one.id));
/* A property of a type, after another property, or last. Its name is the one that is given, with a number where
   another property has it. */
export function addProperty(
  doc: KnowledgeTableDocument,
  name: string,
  type: TablePropertyKind,
  after?: string,
): Outcome {
  const at = after === undefined ? doc.properties.length - 1 : doc.properties.findIndex(one => one.id === after);
  if (after !== undefined && at < 0) {
    return gone();
  }
  if (!name.trim()) {
    return { refused: NAMELESS };
  }
  if (!TYPES.includes(type)) {
    return { refused: NO_TYPE };
  }
  const id = propertyId(doc);
  doc.properties.splice(at + 1, 0, {
    id,
    name: uniqueName(
      name.trim(),
      doc.properties.map(one => one.name),
    ),
    type,
  });
  return { made: id };
}
/* Two properties of a table do not have one name, ignoring case. */
export function renameProperty(doc: KnowledgeTableDocument, id: string, name: string): Outcome {
  const property = propertyIn(doc, id);
  if (!property) {
    return gone();
  }
  if (!name.trim()) {
    return { refused: NAMELESS };
  }
  const other = doc.properties.find(one => one !== property && same(one.name, name));
  if (other) {
    return { refused: `Another property is called ${other.name}.` };
  }
  property.name = name.trim();
  return DONE;
}
/* The copy is right after the property, with its type, its options and what a relation names. The values are not
   copied, and the copy neither names the rows nor says which row a row is under. */
export function duplicateProperty(doc: KnowledgeTableDocument, id: string): Outcome {
  const at = doc.properties.findIndex(one => one.id === id);
  if (at < 0) {
    return gone();
  }
  const { title: _title, parent: _parent, ...original } = doc.properties[at];
  const made = propertyId(doc);
  doc.properties.splice(at + 1, 0, {
    ...structuredClone(original),
    id: made,
    name: uniqueName(
      original.name,
      doc.properties.map(one => one.name),
    ),
  });
  return { made };
}
/* a filter without the conditions that a test finds, to any depth; a group that is left with none stays */
const without = (filter: readonly TableFilter[], goes: (one: TableCondition) => boolean): TableFilter[] =>
  filter.flatMap((one): TableFilter[] =>
    isGroup(one) ? [{ ...one, conditions: without(one.conditions, goes) }] : goes(one) ? [] : [one],
  );
/* sets a list of a view, or takes its key away where the list holds nothing */
function keep<K extends 'columns' | 'sorts' | 'filter' | GroupSlot>(
  view: TableView,
  key: K,
  list: TableView[K] | undefined,
): void {
  if (list?.length) {
    view[key] = list;
  } else {
    drop(view, key);
  }
}
/* A property goes, and with it what names it: the cells of the rows, and in every view its column, the sorts and
   conditions by it, the grouping by it with the settings of its groups, and the freeze at it. The property that names
   a row stays. */
export function deleteProperty(doc: KnowledgeTableDocument, id: string): Outcome {
  const property = propertyIn(doc, id);
  if (!property) {
    return gone();
  }
  if (property.title) {
    return { refused: 'The property that names a row cannot be deleted.' };
  }
  doc.properties = doc.properties.filter(one => one !== property);
  /* a rollup that fetched through it fetches nothing until it is told where from */
  for (const rollup of doc.properties) {
    if (rollup.via === id) {
      delete rollup.via;
      delete rollup.shows;
    }
  }
  for (const row of doc.rows) {
    const cells = row.cells?.filter(cell => cell.property !== id);
    if (cells?.length) {
      row.cells = cells;
    } else {
      delete row.cells;
    }
  }
  for (const view of doc.views) {
    if (view.columns) {
      keep(
        view,
        'columns',
        view.columns.filter(one => one.property !== id),
      );
    }
    if (view.sorts) {
      keep(
        view,
        'sorts',
        view.sorts.filter(one => one.property !== id),
      );
    }
    if (view.filter) {
      keep(
        view,
        'filter',
        without(view.filter, one => one.property === id),
      );
    }
    if (view.freeze === id) {
      delete view.freeze;
    }
    if (view.groupBy === id) {
      forgetGroups(view);
      delete view.groupBy;
    }
  }
  return DONE;
}
/* A property is put after another, or first, among the properties of the table. A view that lists its columns shows
   them as it lists them. */
export function moveProperty(doc: KnowledgeTableDocument, id: string, after?: string): Outcome {
  const from = doc.properties.findIndex(one => one.id === id);
  const to = after === undefined ? undefined : doc.properties.findIndex(one => one.id === after);
  if (from < 0 || to === -1) {
    return gone();
  }
  if (to !== from) {
    moved(doc.properties, from, to);
  }
  return DONE;
}

/* ---- the options ---- */

const selects = (property: TableProperty | undefined): property is TableProperty =>
  property?.type === 'selection' || property?.type === 'multipleSelection';
/* An id for an option: a ShortGuid no other option of its property has (src/core/platform/ids.ts). none is the key of the
   group of the rows without a value, and is no ShortGuid. */
export const optionId = (taken: readonly string[]): string => freshId(taken);
/* the colour an option has where it is given none, which is not written */
export const PLAIN = 'default';
/* a new option after the others of a property */
function option(property: TableProperty, name: string, colour?: string): TableOption {
  const options = (property.options ??= []);
  const made: TableOption = {
    id: optionId(options.map(one => one.id)),
    name,
  };
  if (colour && colour !== PLAIN) {
    made.colour = colour;
  }
  options.push(made);
  return made;
}
const optionIn = (
  doc: KnowledgeTableDocument,
  property: string,
  id: string,
): { of: TableProperty; found: TableOption } | undefined => {
  const of = propertyIn(doc, property);
  const found = of?.options?.find(one => one.id === id);
  return of && found ? { of, found } : undefined;
};
/* An option of a selection or a multiple selection, after the others. */
export function addOption(doc: KnowledgeTableDocument, property: string, name: string, colour?: string): Outcome {
  const of = propertyIn(doc, property);
  if (!of) {
    return gone();
  }
  if (!selects(of)) {
    return { refused: 'Only a selection has options.' };
  }
  if (!name.trim()) {
    return { refused: 'An option has a name.' };
  }
  const other = of.options?.find(one => same(one.name, name));
  if (other) {
    return { refused: `Another option is called ${other.name}.` };
  }
  return { made: option(of, name.trim(), colour).id };
}
/* Cells and conditions name an option by its id, so nothing else changes. */
export function renameOption(doc: KnowledgeTableDocument, property: string, id: string, name: string): Outcome {
  const at = optionIn(doc, property, id);
  if (!at) {
    return gone();
  }
  if (!name.trim()) {
    return { refused: 'An option has a name.' };
  }
  const other = at.of.options?.find(one => one !== at.found && same(one.name, name));
  if (other) {
    return { refused: `Another option is called ${other.name}.` };
  }
  at.found.name = name.trim();
  return DONE;
}
/* Gives an option of a property another colour, or none. */
export function recolourOption(doc: KnowledgeTableDocument, property: string, id: string, colour: string): Outcome {
  const at = optionIn(doc, property, id);
  if (!at) {
    return gone();
  }
  if (colour === PLAIN) {
    delete at.found.colour;
  } else {
    at.found.colour = colour;
  }
  return DONE;
}
/* An option is put after another option of its property, or first. */
export function moveOption(doc: KnowledgeTableDocument, property: string, id: string, after?: string): Outcome {
  const options = propertyIn(doc, property)?.options ?? [];
  const from = options.findIndex(one => one.id === id);
  const to = after === undefined ? undefined : options.findIndex(one => one.id === after);
  if (from < 0 || to === -1) {
    return gone();
  }
  if (to !== from) {
    moved(options, from, to);
  }
  return DONE;
}
/* how many rows have an option of a property as their value, or as one of several */
export const usesOf = (doc: DeepReadonly<KnowledgeTableDocument>, property: string, id: string): number =>
  doc.rows.filter(row =>
    row.cells?.some(
      cell => cell.property === property && (cell.option === id || cell.options?.some(one => one.option === id)),
    ),
  ).length;
/* what names an option without it: nothing where it was the one value or the last of several */
function lacking<T extends TableCell>(cell: T, property: string, id: string): T | undefined {
  if (cell.property !== property) {
    return cell;
  }
  if (cell.option === id) {
    return undefined;
  }
  if (!cell.options?.some(one => one.option === id)) {
    return cell;
  }
  const options = cell.options.filter(one => one.option !== id);
  return options.length ? { ...cell, options } : undefined;
}
/* An option goes, and with it what names it: the values of the rows, the conditions of the views, and the settings
   of its group in the views that group by its property. */
export function deleteOption(doc: KnowledgeTableDocument, property: string, id: string): Outcome {
  const at = optionIn(doc, property, id);
  if (!at) {
    return gone();
  }
  const options = at.of.options?.filter(one => one !== at.found);
  if (options?.length) {
    at.of.options = options;
  } else {
    delete at.of.options;
  }
  for (const row of doc.rows) {
    const cells = row.cells?.flatMap(cell => lacking(cell, property, id) ?? []);
    if (cells?.length) {
      row.cells = cells;
    } else {
      delete row.cells;
    }
  }
  const less = (filter: readonly TableFilter[]): TableFilter[] =>
    filter.flatMap((one): TableFilter[] => {
      if (isGroup(one)) {
        return [{ ...one, conditions: less(one.conditions) }];
      }
      const kept = lacking(one, property, id);
      return kept ? [kept] : [];
    });
  for (const view of doc.views) {
    if (view.filter) {
      keep(view, 'filter', less(view.filter));
    }
    if (view.groupBy === property) {
      for (const slot of SLOTS) {
        if (view[slot]) {
          keep(
            view,
            slot,
            view[slot].filter(key => key !== id),
          );
        }
      }
    }
  }
  return DONE;
}

/* ---- a change of type ---- */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MOMENT = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
/* a day the calendar has, written as ISO 8601 writes it */
const isDay = (text: string): boolean => {
  const day = new Date(`${text}T00:00:00Z`);
  return DAY.test(text) && !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === text;
};
/* what a value is under the key of another type, nothing where the cell goes, and undefined where it has no meaning
   there and stays as it is */
type Converted = Omit<TableCell, 'property'> | null | undefined;
/* A text as a value of another type: parsed. An option is the one of that name, which is made where there is none. */
function fromText(text: string, to: TablePropertyKind, option: (name: string) => string): Converted {
  const typed = text.trim();
  if (!typed) {
    return undefined;
  }
  switch (to) {
    case 'number':
      return Number.isFinite(Number(typed)) ? { number: Number(typed) } : undefined;
    case 'checkbox':
      /* a box that is not ticked has no cell */
      return same(typed, 'true') ? { checked: true } : same(typed, 'false') ? null : undefined;
    case 'date':
      return isDay(typed) ? { date: typed } : undefined;
    case 'dateTime': {
      const moment = MOMENT.exec(typed);
      return moment && isDay(moment[1]) ? { dateTime: typed } : undefined;
    }
    case 'time':
      return TIME.test(typed) ? { time: typed } : undefined;
    case 'selection':
      return { option: option(typed) };
    case 'multipleSelection':
      return { options: [{ option: option(typed) }] };
    default:
      return undefined;
  }
}
/* A value as a text: its written form, an option by its name, a related row by its title and an item by its name.
   Nothing where one of them is gone, so that the value stays. */
function asText(doc: KnowledgeTableDocument, property: TableProperty, cell: TableCell, named: Named): Converted {
  const said = (names: ReadonlyArray<string | undefined>): Converted =>
    names.length && names.every(name => name !== undefined) ? { text: names.join(', ') } : undefined;
  const optionName = (id: string): string | undefined => property.options?.find(one => one.id === id)?.name;
  switch (property.type) {
    case 'number':
    case 'date':
    case 'dateTime':
    case 'time':
      return { text: String(cell[KEYS[property.type] as 'date']) };
    case 'checkbox':
      return { text: 'true' };
    case 'selection':
      return said([optionName(cell.option ?? '')]);
    case 'multipleSelection':
      return said((cell.options ?? []).map(one => optionName(one.option)));
    case 'relation':
      return said((cell.rows ?? []).map(one => relatedName(doc, property, one.row, named)));
    default:
      return undefined;
  }
}
/* A property gets another type, and every value that has a meaning in it is converted in the same step, as the
   definition's table "Changing a property's type" says: a text is parsed, a value becomes its written form, an option
   its name, a selection the only item of a multiple selection and back. A value that has no meaning in the new type
   keeps its old key, and none is thrown away. The options a text becomes are made in the same step, and what a
   property had for its old type, as its options or the table a relation names rows of, stays with it. The property
   that names a row stays a text. */
export function changePropertyType(
  doc: KnowledgeTableDocument,
  id: string,
  type: TablePropertyKind,
  named: Named,
): Outcome {
  const property = propertyIn(doc, id);
  if (!property) {
    return gone();
  }
  if (property.title) {
    return { refused: 'The property that names a row stays a text.' };
  }
  const from = property.type;
  if (from === type) {
    return DONE;
  }
  const optionOf = (name: string): string =>
    (property.options?.find(one => same(one.name, name)) ?? option(property, name)).id;
  for (const row of doc.rows) {
    const at = row.cells?.findIndex(one => one.property === id) ?? -1;
    const cell = row.cells?.[at];
    /* a value under the key of yet another type was left by an earlier change, and stays */
    if (!row.cells || !cell || held(cell, from) === undefined) {
      continue;
    }
    const to: Converted =
      from === 'text'
        ? fromText(cell.text ?? '', type, optionOf)
        : type === 'text'
          ? asText(doc, property, cell, named)
          : from === 'selection' && type === 'multipleSelection'
            ? { options: [{ option: cell.option ?? '' }] }
            : from === 'multipleSelection' && type === 'selection' && cell.options?.length === 1
              ? { option: cell.options[0].option }
              : undefined;
    if (to === undefined) {
      continue;
    }
    if (to) {
      row.cells[at] = { property: id, ...to };
    } else {
      row.cells.splice(at, 1);
    }
    if (!row.cells.length) {
      delete row.cells;
    }
  }
  property.type = type;
  return DONE;
}

/* ---- the rows and the cells ---- */

/* what an operation of a cell says of a property of another type than the one it sets */
export const OTHER_TYPE = 'The property holds another type of value.';
export const NO_TYPE = `A property is of one of these types: ${TYPES.join(', ')}.`;
export const SORTED = 'The sort of the view gives the order of its rows.';
/* what a cell holds beside the property it is of; nothing where the row has no cell for the property */
type Content = Compared | null;
/* the cell of a row for a property is what it is given, in the place it had or after the others of the row; a row
   that is left without a cell has no list of them */
function write(row: TableRow, property: string, content: Content): void {
  const cells = row.cells ?? [];
  const at = cells.findIndex(one => one.property === property);
  if (content) {
    if (at >= 0) {
      cells[at] = { property, ...content };
    } else {
      cells.push({ property, ...content });
    }
  } else if (at >= 0) {
    cells.splice(at, 1);
  }
  if (cells.length) {
    row.cells = cells;
  } else {
    delete row.cells;
  }
}
/* The rows of a table by their ids, where it has all of them. */
function rowsOf(doc: KnowledgeTableDocument, ids: readonly string[]): TableRow[] | undefined {
  const rows = ids.flatMap(id => doc.rows.find(one => one.id === id) ?? []);
  return rows.length === ids.length ? rows : undefined;
}
/* A cell of each of some rows is given what it holds, for a property of one of the types the operation is of: all
   of them or, where a row or the property is gone or the property is of another type, none. What it holds is worked
   out from what it held. */
function put(
  doc: KnowledgeTableDocument,
  ids: readonly string[],
  id: string,
  types: readonly TablePropertyKind[] | undefined,
  content: (cell: TableCell | undefined, property: TableProperty) => Content,
): Outcome {
  const rows = rowsOf(doc, ids);
  const property = propertyIn(doc, id);
  if (!rows || !property) {
    return gone();
  }
  if (types && !types.includes(property.type)) {
    return { refused: OTHER_TYPE };
  }
  for (const row of rows) {
    write(
      row,
      id,
      content(
        row.cells?.find(one => one.property === id),
        property,
      ),
    );
  }
  return DONE;
}
/* the property of an operation, where it is of one of the types the operation sets; why not, otherwise */
function typed(doc: KnowledgeTableDocument, id: string, types: readonly TablePropertyKind[]): TableProperty | Outcome {
  const property = propertyIn(doc, id);
  return !property ? gone() : types.includes(property.type) ? property : { refused: OTHER_TYPE };
}
const isProperty = (found: TableProperty | Outcome): found is TableProperty => 'type' in found;

/* The value that puts a row in a group of a view: by the key of the group, which is an option's id, a related row's
   id, true or false, or none for the rows without a value. Nothing where the group is the one without a value, and
   undefined where the table has no such group. */
function groupCell(doc: KnowledgeTableDocument, property: TableProperty, key: string): Content | undefined {
  const option = (): boolean => !!property.options?.some(one => one.id === key);
  if (key === 'none') {
    return null;
  }
  switch (property.type) {
    case 'checkbox':
      return key === 'true' ? { checked: true } : key === 'false' ? null : undefined;
    case 'selection':
      return option() ? { option: key } : undefined;
    case 'multipleSelection':
      return option() ? { options: [{ option: key }] } : undefined;
    case 'relation':
      return property.target || doc.rows.some(one => one.id === key) ? { rows: [{ row: key }] } : undefined;
    default:
      return undefined;
  }
}
/* A new row: after the others, or after a given one, and with the value that puts it in a group where it is added
   under one. It answers the id of the row. */
export function addRow(
  doc: KnowledgeTableDocument,
  to: { after?: string; group?: { property: string; key: string } } = {},
): Outcome {
  const after = to.after === undefined ? doc.rows.length - 1 : doc.rows.findIndex(one => one.id === to.after);
  if (to.after !== undefined && after < 0) {
    return gone();
  }
  const by = to.group && propertyIn(doc, to.group.property);
  const content = by && to.group ? groupCell(doc, by, to.group.key) : null;
  if ((to.group && !by) || content === undefined) {
    return gone();
  }
  const row: TableRow = {
    id: freshId(doc.rows.map(one => one.id)),
  };
  if (content && by) {
    write(row, by.id, content);
  }
  doc.rows.splice(after + 1, 0, row);
  return { made: row.id };
}
/* Rows are deleted together, as one step; a relation of the table to itself no longer names them, and neither does
   a view that is grouped by such a relation, among its groups. */
export function deleteRows(doc: KnowledgeTableDocument, ids: readonly string[]): Outcome {
  if (!rowsOf(doc, ids)) {
    return gone();
  }
  if (!ids.length) {
    return DONE;
  }
  doc.rows = doc.rows.filter(one => !ids.includes(one.id));
  for (const property of doc.properties) {
    if (property.type === 'relation' && !property.target) {
      for (const row of doc.rows) {
        const cell = row.cells?.find(one => one.property === property.id);
        if (!cell?.rows?.some(one => ids.includes(one.row))) {
          continue;
        }
        const rows = cell.rows.filter(one => !ids.includes(one.row));
        write(row, property.id, rows.length ? { rows } : null);
      }
      for (const view of doc.views) {
        if (view.groupBy === property.id) {
          for (const slot of SLOTS) {
            const keys = view[slot]?.filter(key => !ids.includes(key));
            if (keys?.length) {
              view[slot] = keys;
            } else {
              drop(view, slot);
            }
          }
        }
      }
    }
  }
  return DONE;
}
/* A row after another one, or first: in the table, which is the order every view without a sort shows. A view with
   a sort does not let rows be moved. */
export function moveRow(doc: KnowledgeTableDocument, view: string, id: string, after?: string): Outcome {
  const shown = viewIn(doc, view);
  const from = doc.rows.findIndex(one => one.id === id);
  const to = after === undefined ? undefined : doc.rows.findIndex(one => one.id === after);
  if (!shown || from < 0 || to === -1) {
    return gone();
  }
  if (shown.sorts?.length) {
    return { refused: SORTED };
  }
  if (to !== from) {
    moved(doc.rows, from, to);
  }
  return DONE;
}

/* A text; no text is no value. */
export function setText(doc: KnowledgeTableDocument, rows: readonly string[], property: string, text: string): Outcome {
  return put(doc, rows, property, ['text'], () => (text ? { text } : null));
}
/* Sets a number property of rows, refusing what is not a number. */
export function setNumber(
  doc: KnowledgeTableDocument,
  rows: readonly string[],
  property: string,
  number: number,
): Outcome {
  if (!Number.isFinite(number)) {
    return { refused: 'That is not a number.' };
  }
  return put(doc, rows, property, ['number'], () => ({ number }));
}
/* A box that is not ticked has no cell. */
export function setChecked(
  doc: KnowledgeTableDocument,
  rows: readonly string[],
  property: string,
  checked: boolean,
): Outcome {
  return put(doc, rows, property, ['checkbox'], () => (checked ? { checked: true } : null));
}
/* A day, a moment with its offset and a time of the day, each as ISO 8601 writes it; nothing typed is no value. */
export function setDate(doc: KnowledgeTableDocument, rows: readonly string[], property: string, date: string): Outcome {
  if (date && !isDay(date)) {
    return { refused: 'That is not a date.' };
  }
  return put(doc, rows, property, ['date'], () => (date ? { date } : null));
}
/* Sets a date and time property of rows, refusing what is not a moment. */
export function setDateTime(
  doc: KnowledgeTableDocument,
  rows: readonly string[],
  property: string,
  dateTime: string,
): Outcome {
  const moment = MOMENT.exec(dateTime);
  if (dateTime && !(moment && isDay(moment[1]))) {
    return { refused: 'That is not a date and a time.' };
  }
  return put(doc, rows, property, ['dateTime'], () => (dateTime ? { dateTime } : null));
}
/* Sets a time property of rows, refusing what is not a time. */
export function setTime(doc: KnowledgeTableDocument, rows: readonly string[], property: string, time: string): Outcome {
  if (time && !TIME.test(time)) {
    return { refused: 'That is not a time.' };
  }
  return put(doc, rows, property, ['time'], () => (time ? { time } : null));
}
/* The one option of a selection; none is no value. */
export function setOption(
  doc: KnowledgeTableDocument,
  rows: readonly string[],
  property: string,
  option: string,
): Outcome {
  const of = typed(doc, property, ['selection']);
  if (!isProperty(of)) {
    return of;
  }
  if (option && !of.options?.some(one => one.id === option)) {
    return gone();
  }
  return put(doc, rows, property, ['selection'], () => (option ? { option } : null));
}
/* One option or one row more in a cell that holds several. What the cell has already is not there twice, and a
   relation to one row holds the row that was added. A relation of the table to itself names a row it has, and the
   parent relation puts no row under itself. */
export function addItem(doc: KnowledgeTableDocument, rows: readonly string[], property: string, id: string): Outcome {
  const of = typed(doc, property, ['multipleSelection', 'relation']);
  if (!isProperty(of)) {
    return of;
  }
  if (of.type === 'relation' && !id) {
    return { refused: 'A row or an item is named.' };
  }
  if (of.type === 'multipleSelection') {
    if (!of.options?.some(one => one.id === id)) {
      return gone();
    }
    return put(doc, rows, property, undefined, cell => {
      const options = cell?.options ?? [];
      return { options: options.some(one => one.option === id) ? options : [...options, { option: id }] };
    });
  }
  if (!of.target && !doc.rows.some(one => one.id === id)) {
    return gone();
  }
  if (of.parent && rows.some(row => under(doc, of, id, row))) {
    return { refused: UNDER_ITSELF };
  }
  return put(doc, rows, property, undefined, cell => {
    const held = holdsMany(of) ? (cell?.rows ?? []) : [];
    return { rows: held.some(one => one.row === id) ? held : [...held, { row: id }] };
  });
}
/* One option, one row or one item fewer; a cell that is left with none is no cell. */
export function removeItem(
  doc: KnowledgeTableDocument,
  rows: readonly string[],
  property: string,
  id: string,
): Outcome {
  return put(doc, rows, property, ['multipleSelection', 'relation'], (cell, of) => {
    if (of.type === 'multipleSelection') {
      const options = (cell?.options ?? []).filter(one => one.option !== id);
      return options.length ? { options } : null;
    }
    const left = (cell?.rows ?? []).filter(one => one.row !== id);
    return left.length ? { rows: left } : null;
  });
}
/* A name that is typed in a cell where it is no option: the option is made, after the others of its property, and
   chosen, in one step; of a multiple selection it is one more of the cell. A name an option has, ignoring case, is
   that option. It answers the id of the option it made. */
export function setNewOption(
  doc: KnowledgeTableDocument,
  rows: readonly string[],
  property: string,
  name: string,
  colour?: string,
): Outcome {
  const of = typed(doc, property, ['selection', 'multipleSelection']);
  if (!isProperty(of)) {
    return of;
  }
  if (!rowsOf(doc, rows)) {
    return gone();
  }
  if (!name.trim()) {
    return { refused: 'An option has a name.' };
  }
  const known = of.options?.find(one => same(one.name, name));
  const chosen = known ?? option(of, name.trim(), colour);
  const set =
    of.type === 'selection' ? setOption(doc, rows, property, chosen.id) : addItem(doc, rows, property, chosen.id);
  return set.refused || known ? set : { made: chosen.id };
}
/* A cell that holds nothing any more, whatever it held and under whatever key. */
export function clearCell(doc: KnowledgeTableDocument, rows: readonly string[], property: string): Outcome {
  return put(doc, rows, property, undefined, () => null);
}

/* ---- the relations (FR-027; knowledge.md, "Relations and the steps that write two files") ---- */

export const PARENT_ONLY = 'Only a relation to this table can be the parent.';
export const UNDER_ITSELF = 'That would put a row under itself.';
export const PARENT_HOLDS_ONE = 'The parent relation holds one row.';

/* A relation: what it names (RelationTarget, setRelationTarget), whether a cell holds one or any number, and what a
   row it names is shown and searched by (setRelationShows). It is after another property, or last, with a name no
   other has. Nothing is asked of the other table or document, and nothing is written to it. */
export function createRelation(
  doc: KnowledgeTableDocument,
  name: string,
  to: { target?: string; limit?: 'one'; shows?: string; after?: string } = {},
): Outcome {
  const added = addProperty(doc, name, 'relation', to.after);
  const property = added.made === undefined ? undefined : propertyIn(doc, added.made);
  if (!property) {
    return added;
  }
  if (to.target) {
    property.target = to.target;
  }
  if (to.limit) {
    property.limit = to.limit;
  }
  if (to.shows) {
    property.shows = to.shows;
  }
  return added;
}
/* Whether a cell of a relation holds one row or any number. A cell that holds more than a limit of one keeps them,
   until a row is picked in it. The parent relation holds one. */
export function setRelationLimit(doc: KnowledgeTableDocument, id: string, limit: 'one' | undefined): Outcome {
  const property = typed(doc, id, ['relation']);
  if (!isProperty(property)) {
    return property;
  }
  if (limit) {
    property.limit = limit;
  } else if (property.parent) {
    return { refused: PARENT_HOLDS_ONE };
  } else {
    delete property.limit;
  }
  return DONE;
}
/* What a relation names: the rows of another table of the project, or the items of another document, by the id of
   the item that holds it; the items of the project (PROJECT); or the rows of this table, which is not named. own is
   the id of the item that holds this table. What the cells hold stays: what is not there now shows as not found.
   What a row was shown by goes with another table. The parent relation is one to this table. */
export function setRelationTarget(
  doc: KnowledgeTableDocument,
  id: string,
  target: string | undefined,
  own?: string,
): Outcome {
  const property = typed(doc, id, ['relation']);
  if (!isProperty(property)) {
    return property;
  }
  const other = target && target !== own ? target : undefined;
  if (other && property.parent) {
    return { refused: PARENT_ONLY };
  }
  if (other !== property.target) {
    delete property.shows;
  }
  if (other) {
    property.target = other;
  } else {
    delete property.target;
  }
  return DONE;
}
/* What a row a relation names is shown and searched by: a property of the table it names rows of, by its id, or
   its title where none is given. */
export function setRelationShows(doc: KnowledgeTableDocument, id: string, shows: string | undefined): Outcome {
  const property = typed(doc, id, ['relation']);
  if (!isProperty(property)) {
    return property;
  }
  if (shows) {
    property.shows = shows;
  } else {
    delete property.shows;
  }
  return DONE;
}
/* What a file of before held as keys is held by ids (disk.ts, convertLinks): every row or item a relation names by a
   key that idOf knows the id of is named by that id, and the table is no longer marked converted. A key idOf does not
   know stays, and shows as it did. Nothing else changes. */
export function relateByIds(
  doc: KnowledgeTableDocument,
  idOf: (property: DeepReadonly<TableProperty>, key: string) => string | undefined,
): Outcome {
  delete doc.converted;
  const relations = doc.properties.filter(one => one.type === 'relation');
  for (const row of doc.rows) {
    for (const cell of row.cells ?? []) {
      const property = relations.find(one => one.id === cell.property);
      if (!property || !cell.rows) {
        continue;
      }
      for (const held of cell.rows) {
        held.row = idOf(property, held.row) ?? held.row;
      }
    }
  }
  return DONE;
}
export const ROLLUP_FROM =
  'A rollup fetches from a relation of this table, from the linked rows, or from the row itself.';
/* what a rollup can fetch from besides a relation or a link of its table */
const FROM_ROWS: readonly string[] = [LINKED_ROWS, ITSELF];
/* What a rollup fetches and shows (rollup.ts): from a relation or a link of the table, by its id, or LINKED_ROWS;
   what it shows of each, a property (by its id in the table it fetches from, by its name in linked rows) or, without
   one, the name of each; and a calculation of them, or each value. What is not given is not changed; an empty text
   takes it away. From the row itself it shows its hierarchical name unless it is told otherwise. */
export function setRollup(
  doc: KnowledgeTableDocument,
  id: string,
  to: { via?: string; shows?: string; nameFrom?: string; calculate?: TableCalculation | '' },
): Outcome {
  const property = typed(doc, id, ['rollup']);
  if (!isProperty(property)) {
    return property;
  }
  if (to.via) {
    const via = doc.properties.find(one => one.id === to.via);
    if (!FROM_ROWS.includes(to.via) && via?.type !== 'relation') {
      return { refused: ROLLUP_FROM };
    }
    if (to.via !== property.via) {
      delete property.shows;
      delete property.nameFrom;
    }
    if (to.via === ITSELF && to.via !== property.via && to.shows === undefined) {
      property.shows = HIERARCHICAL_NAME;
    }
    property.via = to.via;
  } else if (to.via === '') {
    delete property.via;
  }
  if (to.shows) {
    property.shows = to.shows;
  } else if (to.shows === '') {
    delete property.shows;
  }
  if (to.nameFrom) {
    property.nameFrom = to.nameFrom;
  } else if (to.nameFrom === '') {
    delete property.nameFrom;
  }
  /* only a hierarchical name is named by a property */
  if (property.shows !== HIERARCHICAL_NAME) {
    delete property.nameFrom;
  }
  if (to.calculate && !CALCULATIONS.includes(to.calculate)) {
    return { refused: 'That is no calculation.' };
  }
  if (to.calculate) {
    property.calculate = to.calculate;
  } else if (to.calculate === '') {
    delete property.calculate;
  }
  return DONE;
}
/* A rollup, after another property or last, with a name no other has, and what it fetches and shows (setRollup). */
export function createRollup(
  doc: KnowledgeTableDocument,
  name: string,
  to: { via?: string; shows?: string; nameFrom?: string; calculate?: TableCalculation; after?: string } = {},
): Outcome {
  if (to.via && !FROM_ROWS.includes(to.via)) {
    const via = doc.properties.find(one => one.id === to.via);
    if (via?.type !== 'relation') {
      return { refused: ROLLUP_FROM };
    }
  }
  const added = addProperty(doc, name, 'rollup', to.after);
  if (added.made === undefined) {
    return added;
  }
  const set = setRollup(doc, added.made, {
    via: to.via,
    shows: to.shows,
    nameFrom: to.nameFrom,
    calculate: to.calculate,
  });
  return set.refused ? set : added;
}
/* the row a row is under by a relation: the first one its cell names */
const parentOf = (doc: DeepReadonly<KnowledgeTableDocument>, relation: string, row: string): string | undefined =>
  doc.rows.find(one => one.id === row)?.cells?.find(one => one.property === relation)?.rows?.[0]?.row;
/* whether a row would be under itself, were it put under another one: it is that row, or that row is under it */
function under(
  doc: DeepReadonly<KnowledgeTableDocument>,
  relation: TableProperty,
  parent: string,
  row: string,
): boolean {
  const seen = new Set<string>();
  for (let at: string | undefined = parent; at !== undefined && !seen.has(at); at = parentOf(doc, relation.id, at)) {
    if (at === row) {
      return true;
    }
    seen.add(at);
  }
  return false;
}
/* A relation to the table itself becomes the one that says which row a row is under, with the limit one; the one
   that was is a relation as any other. own is the id of the item that holds the table, which such a relation may
   name. Rows that are under each other in a circle by it are not nested. */
export function setParentRelation(doc: KnowledgeTableDocument, id: string, own?: string): Outcome {
  const property = propertyIn(doc, id);
  if (!property) {
    return gone();
  }
  if (property.type !== 'relation' || (property.target && property.target !== own)) {
    return { refused: PARENT_ONLY };
  }
  for (const row of doc.rows) {
    const parent = parentOf(doc, id, row.id);
    if (parent !== undefined && under(doc, property, parent, row.id)) {
      return { refused: UNDER_ITSELF };
    }
  }
  for (const other of doc.properties) {
    if (other !== property) {
      delete other.parent;
    }
  }
  property.limit = 'one';
  property.parent = true;
  return DONE;
}
/* A row with a title, after the others: the row a relation cell makes of a title that is typed in it and is no row
   of the table it names rows of. It answers the id of the row. */
export function addRowNamed(doc: KnowledgeTableDocument, title: string): Outcome {
  const names = doc.properties.find(one => one.title);
  if (!names) {
    return { refused: 'The table has no property that names its rows.' };
  }
  if (!title.trim()) {
    return { refused: 'A row that is made from a cell has a title.' };
  }
  const added = addRow(doc);
  const row = doc.rows.find(one => one.id === added.made);
  if (row) {
    write(row, names.id, { text: title.trim() });
  }
  return added;
}

/* ---- the calculations ---- */

/* What the line under a column of a view shows of the rows in sight. The view lists the column for it, which stays
   where it shows. A calculation that does not suit the type of the property is refused. */
export function calculate(
  doc: KnowledgeTableDocument,
  id: string,
  property: string,
  calculation: TableCalculation,
): Outcome {
  const view = viewIn(doc, id);
  const of = propertyIn(doc, property);
  if (!view || !of) {
    return gone();
  }
  if (!calculationsOf(of).includes(calculation)) {
    return { refused: 'That calculation does not suit the type of the property.' };
  }
  listed(doc, view, property).calculate = calculation;
  return DONE;
}
/* The line under a column shows nothing: "Choosing None under a column". */
export function removeCalculation(doc: KnowledgeTableDocument, id: string, property: string): Outcome {
  const view = viewIn(doc, id);
  if (!view) {
    return gone();
  }
  const column = view.columns?.find(one => one.property === property);
  if (column) {
    delete column.calculate;
  }
  return DONE;
}

/* The table as the operations that are on their way to the storage leave it. What is done next, before they are
   answered, is tried on it, so that an operation that builds on them, as taking away what was just added, is not taken
   for one that changes nothing.

   An operation is tried when it is asked for and done when its turn comes, and something else may have its turn in
   between: an Undo that was asked for just before it. The table it is done on is another one then than the table it
   was tried on. So once an operation is done, the table ahead is the table it was done on, with the operations that
   still wait done on it, and no longer what was tried: without that, a box that was ticked, taken back by Undo and
   ticked again while another tick was on its way was tried on a table in which it was still ticked, was taken for a
   tick that changes nothing, and was lost. */
export class Ahead<T> {
  private table: T | undefined;
  private readonly waiting: Array<(table: T) => unknown> = [];
  /* the table ahead, while operations are on their way */
  now(): T | undefined {
    return this.table;
  }
  /* A table is ahead as somebody worked it out, and no longer once that is over, unless it is another by then. */
  put(table: T): () => void {
    this.table = table;
    return () => {
      if (this.table === table && !this.waiting.length) {
        this.table = undefined;
      }
    };
  }
  /* An operation that was tried is on its way: tried is the table as trying left it. done is told when its turn
     came, with the table the operation was done on; over when it was answered, or was not done at all. */
  asked(by: (table: T) => unknown, tried: T): { done: (table: T) => void; over: () => void } {
    this.table = tried;
    this.waiting.push(by);
    let mine = tried;
    const left = (): void => {
      const at = this.waiting.indexOf(by);
      if (at >= 0) {
        this.waiting.splice(at, 1);
      }
    };
    return {
      done: table => {
        left();
        mine = structuredClone(table);
        for (const next of this.waiting) {
          next(mine);
        }
        this.table = mine;
      },
      over: () => {
        left();
        if (this.table === mine && !this.waiting.length) {
          this.table = undefined;
        }
      },
    };
  }
}
