/* What becomes of the values of a property whose type changes, and the rows of a table. */
import type {
  KnowledgeTableDocument,
  TableCell,
  TableFilter,
  TableProperty,
  TablePropertyKind,
  TableRow,
} from '../../document';
import { type Compared, DONE, type Outcome, freshId, gone, isGroup } from './views-and-filters';
import { keep, option, optionIn, propertyIn, same } from './properties';
import { SLOTS } from './groups-and-columns';
import { nth } from '../../../../../../core/platform/present';
import { KEYS, type Named, held, relatedName } from '../query/values';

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
export const MOMENT = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
export const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
/* a day the calendar has, written as ISO 8601 writes it */
export const isDay = (text: string): boolean => {
  const day = new Date(`${text}T00:00:00Z`);
  return DAY.test(text) && !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === text;
};
/* what a value is under the key of another type, nothing where the cell goes, and undefined where it has no meaning
   there and stays as it is */
type Converted = Omit<TableCell, 'property'>;
/* A text as a value of another type: parsed. An option is the one of that name, which is made where there is none. */
function fromText(text: string, to: TablePropertyKind, option: (name: string) => string): Converted | null | undefined {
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
      return moment && isDay(nth(moment, 1)) ? { dateTime: typed } : undefined;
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
function asText(
  doc: KnowledgeTableDocument,
  property: TableProperty,
  cell: TableCell,
  named: Named,
): Converted | null | undefined {
  const said = (names: ReadonlyArray<string | undefined>): Converted | null | undefined =>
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
    const to: Converted | null | undefined =
      from === 'text'
        ? fromText(cell.text ?? '', type, optionOf)
        : type === 'text'
          ? asText(doc, property, cell, named)
          : from === 'selection' && type === 'multipleSelection'
            ? { options: [{ option: cell.option ?? '' }] }
            : from === 'multipleSelection' && type === 'selection' && cell.options?.length === 1
              ? { option: nth(cell.options, 0).option }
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
export const SORTED = 'The sort of the view gives the order of its rows.';
/* what a cell holds beside the property it is of; nothing where the row has no cell for the property */
/* the cell of a row for a property is what it is given, in the place it had or after the others of the row; a row
   that is left without a cell has no list of them */
export function write(row: TableRow, property: string, content: Compared | null): void {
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
export function rowsOf(doc: KnowledgeTableDocument, ids: readonly string[]): TableRow[] | undefined {
  const rows = ids.flatMap(id => doc.rows.find(one => one.id === id) ?? []);
  return rows.length === ids.length ? rows : undefined;
}
/* A cell of each of some rows is given what it holds, for a property of one of the types the operation is of: all
   of them or, where a row or the property is gone or the property is of another type, none. What it holds is worked
   out from what it held. */
export function put(
  doc: KnowledgeTableDocument,
  ids: readonly string[],
  id: string,
  types: readonly TablePropertyKind[] | undefined,
  content: (cell: TableCell | undefined, property: TableProperty) => Compared | null,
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
export function typed(
  doc: KnowledgeTableDocument,
  id: string,
  types: readonly TablePropertyKind[],
): TableProperty | Outcome {
  const property = propertyIn(doc, id);
  return !property ? gone() : types.includes(property.type) ? property : { refused: OTHER_TYPE };
}
export const isProperty = (found: TableProperty | Outcome): found is TableProperty => 'type' in found;

/* The value that puts a row in a group of a view: by the key of the group, which is an option's id, a related row's
   id, true or false, or none for the rows without a value. Nothing where the group is the one without a value, and
   undefined where the table has no such group. */
function groupCell(doc: KnowledgeTableDocument, property: TableProperty, key: string): Compared | null | undefined {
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
  to: { after?: string | undefined; group?: { property: string; key: string } | undefined } = {},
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
