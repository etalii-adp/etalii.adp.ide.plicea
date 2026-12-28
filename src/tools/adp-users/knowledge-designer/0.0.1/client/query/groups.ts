/* The rows of a view in their groups, and nested under each other. */
import {
  type Row,
  type Property,
  type Doc,
  type View,
  type Named,
  UNNAMED,
  listOf,
  valueOf,
  relatedName,
} from './values';

/* ---- the groups ---- */

/* the key of the group of the rows without a value */
export const NO_VALUE = 'none';

/* A group of a grouped view: its key (the option's id, the related row's id, true or false, or none), what it is
   called, whether it is an option, which is drawn as a tag in its colour, its rows in the order of the view, and
   whether the view hides it, folds it, and shows it: a hidden one does not show, and neither does one without rows
   where the view hides those. */
export interface TableGroup {
  key: string;
  label: string;
  tag: boolean;
  colour: string | undefined;
  rows: Row[];
  hidden: boolean;
  folded: boolean;
  shows: boolean;
}

/* the properties a view is grouped by */
export const groupable = (property: Pick<Property, 'type'>): boolean =>
  property.type === 'selection' ||
  property.type === 'multipleSelection' ||
  property.type === 'checkbox' ||
  property.type === 'relation';

/* The groups of a view, of rows that are in its order already: every group of the grouping, in the order shown, which
   is the keys the view lists and the others after them in their natural order. That is the options in theirs, the
   related rows as the rows first name them, checked before unchecked, and the rows without a value last. A row with
   several values is under each. Nothing where the view is not grouped. */
export function groupsIn(
  doc: Doc,
  view: View | undefined,
  rows: readonly Row[],
  named: Named = UNNAMED,
): TableGroup[] | undefined {
  const by = doc.properties.find(property => property.id === view?.groupBy);
  /* a view grouped by the parent relation has no groups: it nests its rows (nestedIn) */
  if (!view || !by || !groupable(by) || nests(by)) {
    return undefined;
  }
  const groups = new Map<string, Pick<TableGroup, 'label' | 'tag' | 'colour'>>();
  const plain = (label: string): Pick<TableGroup, 'label' | 'tag' | 'colour'> => ({
    label,
    tag: false,
    colour: undefined,
  });
  if (by.type === 'checkbox') {
    groups.set('true', plain('Checked')).set('false', plain('Unchecked'));
  } else if (by.type === 'relation') {
    for (const row of rows) {
      for (const id of listOf(valueOf(row, by))) {
        const title = groups.has(id) ? undefined : relatedName(doc, by, id, named);
        if (title !== undefined) {
          groups.set(id, plain(title));
        }
      }
    }
  } else {
    for (const option of by.options ?? []) {
      groups.set(option.id, { label: option.name, tag: true, colour: option.colour });
    }
  }
  if (by.type !== 'checkbox') {
    groups.set(NO_VALUE, plain(''));
  }
  /* a value that names an option or a row that is gone is no value */
  const keysOf = (row: Row): readonly string[] => {
    if (by.type === 'checkbox') {
      return [String(!!valueOf(row, by))];
    }
    const keys = listOf(valueOf(row, by)).filter(key => groups.has(key));
    return keys.length ? keys : [NO_VALUE];
  };
  const under = new Map<string, Row[]>();
  for (const row of rows) {
    for (const key of new Set(keysOf(row))) {
      under.set(key, [...(under.get(key) ?? []), row]);
    }
  }
  const listed = [...new Set(view.groupOrder ?? [])].filter(key => groups.has(key));
  return [...listed, ...[...groups.keys()].filter(key => !listed.includes(key))].map(key => {
    const of = under.get(key) ?? [];
    const hidden = !!view.hiddenGroups?.includes(key);
    return {
      key,
      ...plain(''),
      ...groups.get(key),
      rows: of,
      hidden,
      folded: !!view.collapsed?.includes(key),
      shows: !hidden && !(view.hideEmptyGroups && !of.length),
    };
  });
}

/* ---- the rows under their parents (FR-024) ---- */

/* the relation that says which row a row is under */
const nests = (property: Pick<Property, 'type' | 'parent'>): boolean =>
  property.type === 'relation' && !!property.parent;

/* A row of a view that nests: how deep it is under the rows at the top, the row it shows under, whether rows are
   under it, and whether it is folded, so that they do not show. */
export interface NestedRow {
  row: Row;
  depth: number;
  under?: string | undefined;
  parent: boolean;
  folded: boolean;
}

/* The rows of a view grouped by the parent relation, of rows that are in its order already: each under its parent,
   to any depth, in that order. The parent of a row is the first row its cell names. A row whose parent is not among
   the rows that show, as one the filter leaves out or one that is gone, is at the top, and so is a row of a circle
   that a file holds, so that every row shows once. folded is the rows whose rows do not show: what the view keeps
   (`collapsed`), or what a window keeps for a table that cannot be changed. Nothing where the view does not nest. */
export function nestedIn(
  doc: Doc,
  view: View | undefined,
  rows: readonly Row[],
  folded: readonly string[] = view?.collapsed ?? [],
): NestedRow[] | undefined {
  const by = doc.properties.find(property => property.id === view?.groupBy);
  if (!view || !by || !nests(by)) {
    return undefined;
  }
  const shown = new Map(rows.map(row => [row.id, row]));
  const parentOf = (row: Row): string | undefined => {
    const parent = listOf(valueOf(row, by))[0];
    return parent !== undefined && parent !== row.id && shown.has(parent) ? parent : undefined;
  };
  const under = new Map<string, Row[]>();
  for (const row of rows) {
    const parent = parentOf(row);
    if (parent !== undefined) {
      under.set(parent, [...(under.get(parent) ?? []), row]);
    }
  }
  const nested: NestedRow[] = [];
  const placed = new Set<string>();
  const place = (row: Row, depth: number, above?: string): void => {
    if (placed.has(row.id)) {
      return;
    }
    placed.add(row.id);
    const below = under.get(row.id) ?? [];
    const closed = below.length > 0 && folded.includes(row.id);
    nested.push({ row, depth, under: above, parent: below.length > 0, folded: closed });
    /* the rows under a folded one do not show, and are not shown anywhere else */
    for (const one of below) {
      if (closed) {
        hide(one);
      } else {
        place(one, depth + 1, row.id);
      }
    }
  };
  const hide = (row: Row): void => {
    if (placed.has(row.id)) {
      return;
    }
    placed.add(row.id);
    for (const one of under.get(row.id) ?? []) {
      hide(one);
    }
  };
  for (const row of rows) {
    if (parentOf(row) === undefined) {
      place(row, 0);
    }
  }
  /* what is left is under each other in a circle: each of them is at the top, with the others under it as far as
     they are not placed yet */
  for (const row of rows) {
    place(row, 0);
  }
  return nested;
}
