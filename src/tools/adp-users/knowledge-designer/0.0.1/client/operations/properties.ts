/* Changes of the properties of a table and of their options. */
import {
  type KnowledgeTableDocument,
  TYPES,
  type TableCondition,
  type TableFilter,
  type TableOption,
  type TableProperty,
  type TablePropertyKind,
  type TableView,
} from '../../document';
import { DONE, type GroupSlot, type Outcome, freshId, gone, isGroup, moved } from './views-and-filters';
import { drop } from '../../../../../../core/platform/drop';
import { forgetGroups } from './groups-and-columns';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../../core/platform/present';

/* ---- the properties ---- */

export const same = (one: string, other: string): boolean => one.trim().toLowerCase() === other.trim().toLowerCase();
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
export const propertyIn = (doc: KnowledgeTableDocument, id: string): TableProperty | undefined =>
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
  const { title: _title, parent: _parent, ...original } = nth(doc.properties, at);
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
export function keep<K extends 'columns' | 'sorts' | 'filter' | GroupSlot>(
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
export function option(property: TableProperty, name: string, colour?: string): TableOption {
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
export const optionIn = (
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
export const NO_TYPE = `A property is of one of these types: ${TYPES.join(', ')}.`;
