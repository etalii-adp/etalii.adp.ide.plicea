import {
  CALCULATIONS,
  HIERARCHICAL_NAME,
  ITSELF,
  type KnowledgeTableDocument,
  LINKED_ROWS,
  type TableCalculation,
  type TableProperty,
} from '../document';
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import { DONE, type Outcome, gone, viewIn } from './operations/views-and-filters';
import { addRow, isProperty, typed, write } from './operations/property-types';
import { addProperty, propertyIn } from './operations/properties';
import { PARENT_ONLY, UNDER_ITSELF, parentOf, under } from './operations/rows';
import { calculationsOf } from './query';
import { listed } from './operations/groups-and-columns';
export {
  type Outcome,
  type GroupSlot,
  type Compared,
  GONE,
  freshId,
  fresh,
  activeView,
  addView,
  renameView,
  duplicateView,
  deleteView,
  moveView,
  switchView,
  addSort,
  setSortDirection,
  moveSort,
  removeSort,
  conditionAt,
  addCondition,
  setCondition,
  removeCondition,
  addFilterGroup,
} from './operations/views-and-filters';
export {
  setMatch,
  groupBy,
  ungroup,
  hideEmptyGroups,
  setGroup,
  unsetGroup,
  moveGroup,
  NARROWEST,
  columnsOf,
  setColumn,
  moveColumn,
  resetColumn,
  freeze,
  unfreeze,
} from './operations/groups-and-columns';
export {
  uniqueName,
  addProperty,
  renameProperty,
  duplicateProperty,
  deleteProperty,
  moveProperty,
  optionId,
  PLAIN,
  addOption,
  renameOption,
  recolourOption,
  moveOption,
  usesOf,
  NO_TYPE,
} from './operations/properties';
export { deleteOption, changePropertyType, OTHER_TYPE, SORTED, addRow } from './operations/property-types';
export {
  deleteRows,
  moveRow,
  setText,
  setNumber,
  setChecked,
  setDate,
  setDateTime,
  setTime,
  setOption,
  addItem,
  removeItem,
  setNewOption,
  clearCell,
  PARENT_ONLY,
  UNDER_ITSELF,
  PARENT_HOLDS_ONE,
  createRelation,
  setRelationLimit,
  setRelationTarget,
  setRelationShows,
} from './operations/rows';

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
  to: {
    via?: string | undefined;
    shows?: string | undefined;
    nameFrom?: string | undefined;
    calculate?: TableCalculation | '' | undefined;
  },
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
