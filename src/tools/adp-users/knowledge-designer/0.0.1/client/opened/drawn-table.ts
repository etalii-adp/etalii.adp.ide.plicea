/* What is handed to the drawing of the sheet: its lines, its columns and its sums. */
import type {
  Collaborator,
  DeepReadonly,
  KeyScope,
  MenuEntry,
  Presence,
  Together,
} from '../../../../../../core/client/portal/tool/kit';
import type { KnowledgeTableDocument, TableFilter, TableOperator, TableRow } from '../../document';
import type { Doc } from './relations';
import type { Property } from './property-rows';
import type { Compared, Outcome } from '../../format/operations/views-and-filters';
import { type Of, type TableShown, type View, signOf } from '../parts';
import type { RefObject, VNode } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { ColumnLook } from '../sheet/columns';
import { KEYS, type Named, type TableValue, held, listOf, saidOf } from '../../format/query/values';
import { comparesNothing } from '../../format/query/rows';
import type { NestedRow, TableGroup } from '../../format/query/groups';

export type Row = DeepReadonly<TableRow>;

/* what a comparison is called, between a property and what it is compared with */
export const COMPARES: Record<TableOperator, string> = {
  is: 'is',
  'is-not': 'is not',
  contains: 'contains',
  'does-not-contain': 'does not contain',
  'starts-with': 'starts with',
  'ends-with': 'ends with',
  equals: '=',
  'does-not-equal': '≠',
  'greater-than': '>',
  'less-than': '<',
  'at-least': '≥',
  'at-most': '≤',
  'is-checked': 'is checked',
  'is-not-checked': 'is not checked',
  'is-before': 'is before',
  'is-after': 'is after',
  'is-on-or-before': 'is on or before',
  'is-on-or-after': 'is on or after',
  'is-empty': 'is empty',
  'is-not-empty': 'is not empty',
};

/* What a condition of a filter says, in words: an option by its name, a related row by its title; a group of
   conditions by how many it holds. Nothing for a condition by a property that is gone. */
export function saysOf(doc: Doc, one: DeepReadonly<TableFilter>, names: Named): string {
  if ('conditions' in one) {
    const count = one.conditions.length;
    return `${one.match === 'any' ? 'Any' : 'All'} of ${count} ${count === 1 ? 'condition' : 'conditions'}`;
  }
  const property = doc.properties.find(other => other.id === one.property);
  if (!property) {
    return '';
  }
  const value = comparesNothing(one.operator) ? [] : saidOf(doc, property, held(one, property.type), names);
  return [property.name, COMPARES[one.operator], value.join(', ')].filter(Boolean).join(' ');
}

/* the value a condition compares with, under the key a cell of its property would use; no value is no key */
export function comparedOf(property: Property, value: DeepReadonly<TableValue> | undefined): Compared {
  const list = listOf(value);
  if (!list.length) {
    return {};
  }
  switch (property.type) {
    case 'multipleSelection':
      return { options: list.map(option => ({ option })) };
    case 'relation':
      return { rows: list.map(row => ({ row })) };
    case 'number':
      return { number: Number(list[0]) };
    case 'checkbox':
      return {};
    default:
      return { [KEYS[property.type]]: list[0] };
  }
}

/* the editors of a view, which open one at a time in a popup under what opened them: what each is called, and its
   sign */
export type Editing = 'columns' | 'filter' | 'sort' | 'group';

export const EDITORS: ReadonlyArray<readonly [Editing, string, string]> = [
  ['columns', 'Property visibility', 'eye'],
  ['filter', 'Filter', 'filter'],
  ['sort', 'Sort', 'up'],
  ['group', 'Group', 'list'],
];

export const TITLE_STAYS = 'The column that names a row is always there.';

export const GONE_PROPERTY = 'A property that is no longer in the table';

/* the properties of a table as the lines of a menu, each choosing itself */
export const propertiesAs = (properties: readonly Property[], choose: (property: Property) => void): MenuEntry[] =>
  properties.map(property => ({
    label: property.name,
    icon: signOf(property).icon,
    action: () => {
      choose(property);
    },
  }));

/* a line of the sheet: how tall it is taken to be while it is not drawn, the row it is of, and what draws it */
export interface SheetLine {
  tall: number;
  row?: string;
  draw: () => VNode;
}

/* how tall a row is until one was drawn, and the line of the calculations of a group */
export const ROW_TALL = 33;

export const SUMS_TALL = 27;

export const sumOf = (some: readonly number[]): number => some.reduce((all, one) => all + one, 0);

/* the button the editors are chosen with, which a popup that nothing else opened stands under */
export const SETTINGS = '#km-settings';

/* what the popup of an editor is called */
export const title = (open: string, options: string | undefined): string =>
  open === 'options' ? `Options of ${options ?? ''}` : (EDITORS.find(([editor]) => editor === open)?.[1] ?? '');

/* what Table is drawn with (useTable) */
export type DrawnTable =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      shown: TableShown;
      picked: string;
      pick: (element: string) => void;
      locked: boolean;
      add: (entry: 'view' | 'row') => void;
      act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
      search: string;
      find: Dispatch<StateUpdater<string>>;
      finding: boolean;
      seek: Dispatch<StateUpdater<boolean>>;
      edit: Dispatch<StateUpdater<'' | 'sort' | 'filter' | 'group' | 'columns'>>;
      naming: string;
      name: Dispatch<StateUpdater<string>>;
      folds: readonly string[];
      fold: Dispatch<StateUpdater<readonly string[]>>;
      renaming: string;
      rename: Dispatch<StateUpdater<string>>;
      opt: Dispatch<StateUpdater<string>>;
      from: string;
      fromAt: Dispatch<StateUpdater<string>>;
      tick: Dispatch<StateUpdater<readonly string[]>>;
      sheet: RefObject<HTMLTableElement | null>;
      wanted: RefObject<{ row: string; column: string; edit?: boolean } | null>;
      adding: RefObject<boolean>;
      seen: { top: number; height: number };
      see: Dispatch<StateUpdater<{ top: number; height: number }>>;
      talls: RefObject<readonly number[]>;
      part: RefObject<{ first: number; last: number } | undefined>;
      lineOf: RefObject<(element: string) => number>;
      together: Together | undefined;
      shared: Presence | null;
      doc: Doc;
      view: View;
      of: Of;
      properties: Property[];
      groups: TableGroup[] | undefined;
      by: Property | undefined;
      nested: NestedRow[] | undefined;
      rows: Row[];
      foldIn: Property | undefined;
      beside: (at: number) => readonly Row[];
      look: (property: Property) => ColumnLook;
      pickedBy: Map<string, Collaborator>;
      options: Property | undefined;
      open: string;
      editWith: (editor: '' | 'sort' | 'filter' | 'group' | 'columns', at?: string) => void;
      header: (property: string) => string;
      selected: string[];
      chosen: Set<string>;
      select: (ids: readonly string[], on: boolean) => void;
      madeIn: (after: Doc) => string;
      rowMenu: (event: MouseEvent, row: Row, among: readonly Row[]) => void;
      keys: KeyScope;
      tall: number;
      onContextMenu: (event: MouseEvent) => void;
    };

/** What the sheet of a table is drawn with, once there is a table. */
export type SheetShown = Extract<DrawnTable, { stop: 1 }>;
