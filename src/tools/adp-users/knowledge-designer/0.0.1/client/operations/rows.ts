/* Changes of the rows of a table: removing, moving and writing one, and its relations. */
import type { KnowledgeTableDocument, TableProperty } from '../../document';
import { DONE, type Outcome, gone, moved, viewIn } from './views-and-filters';
import { MOMENT, SORTED, TIME, isDay, isProperty, put, rowsOf, typed, write } from './property-types';
import { SLOTS } from './groups-and-columns';
import { drop } from '../../../../../../core/platform/drop';
import { addProperty, option, propertyIn, same } from './properties';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../../core/platform/present';
import { holdsMany } from '../query/values';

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
  if (dateTime && !(moment && isDay(nth(moment, 1)))) {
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
  to: {
    target?: string | undefined;
    limit?: 'one' | undefined;
    shows?: string | undefined;
    after?: string | undefined;
  } = {},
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
/* the row a row is under by a relation: the first one its cell names */
export const parentOf = (
  doc: DeepReadonly<KnowledgeTableDocument>,
  relation: string,
  row: string,
): string | undefined =>
  doc.rows.find(one => one.id === row)?.cells?.find(one => one.property === relation)?.rows?.[0]?.row;
/* whether a row would be under itself, were it put under another one: it is that row, or that row is under it */
export function under(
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
