/* Designer: knowledge tables. A table has properties, each of a type, rows with a value for each property, and views
   that each show it in their own way. A relation names rows of a table, this one or another of the project, and a
   link names an item. */
import type { KnowledgeTableDocument, TableCondition, TableFilter, TableOperator } from '../document';
import {
  type Outcome,
  conditionAt,
  deleteView,
  duplicateView,
  moveView,
  removeCondition,
  renameView,
  setCondition,
} from '../format/operations/views-and-filters';
import type { Doc } from './opened/relations';
import type { Of, TableShown, View } from './parts';
import type { DeepReadonly, MenuEntry } from '../../../../../core/client/portal/tool/kit';
import { type Editing, comparedOf } from './opened/drawn-table';
import type { Property } from './opened/property-rows';
import { type Named, type TableValue, held, listOf, titleOf } from '../format/query/values';
import { comparisonsOf } from '../format/query/rows';
import type { TableGroup } from '../format/query/groups';

/* what Tabs is drawn with (useTabs) */
export interface DrawnTabs {
  picked: string;
  pick: (element: string) => void;
  locked: boolean;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  show: (view: string) => void;
  add: (entry: 'view' | 'row') => void;
  tabOf: (id: string) => (after: Doc) => string;
  lines: (one: View, i: number) => MenuEntry[];
  named: (id: string, field: HTMLInputElement, keep: boolean) => void;
  shown: TableShown;
  doc: Doc;
  naming: string;
}

/* what Tabs shows and what its events do, worked out before it is drawn */
export function useTabs({
  shown,
  doc,
  naming,
  name,
}: {
  shown: TableShown;
  doc: Doc;
  naming: string;
  name: (view: string) => void;
}): DrawnTabs {
  const { picked, pick, locked, act, show, add } = shown;
  /* the element a view is, wherever its tab is afterwards */
  const tabOf =
    (id: string) =>
    (after: Doc): string =>
      `v.${after.views.findIndex(one => one.id === id)}`;
  const lines = (one: View, i: number): MenuEntry[] => {
    const [before, next] = [doc.views[i - 2]?.id, doc.views[i + 1]?.id];
    return [
      {
        label: 'Rename',
        icon: 'edit',
        action: () => {
          name(one.id);
        },
      },
      {
        label: 'Duplicate',
        action: () => {
          act(table => duplicateView(table, one.id));
        },
      },
      '-',
      {
        label: 'Move left',
        disabled: i === 0,
        action: () => {
          act(table => moveView(table, one.id, before), tabOf(one.id));
        },
      },
      {
        label: 'Move right',
        disabled: i === doc.views.length - 1,
        action: () => {
          act(table => moveView(table, one.id, next), tabOf(one.id));
        },
      },
      /* a table keeps one view at least */
      doc.views.length > 1 && '-',
      doc.views.length > 1 && {
        label: 'Delete',
        action: () => {
          act(
            table => deleteView(table, one.id),
            () => '',
          );
        },
      },
    ];
  };
  /* the name that was typed is the view's, unless it is left with Escape; it is asked once */
  const named = (id: string, field: HTMLInputElement, keep: boolean): void => {
    if (field.dataset.done) {
      return;
    }
    field.dataset.done = '1';
    name('');
    if (keep) {
      act(table => renameView(table, id, field.value));
    }
  };
  return { picked, pick, locked, act, show, add, tabOf, lines, named, shown, doc, naming };
}

/* what Items shows and what its events do, worked out before it is drawn */
export function useItems({ shown, doc, view, edit }: Of & { edit: (editor: Editing, from: string) => void }): {
  doc: Doc;
  view: View;
  edit: (editor: Editing, from: string) => void;
  locked: boolean;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  names: Named;
} {
  const { locked, act, names } = shown;
  return { doc, view, edit, locked, act, names };
}

/* what Condition is drawn with (useCondition) */
export type DrawnCondition =
  | {
      stop: 0;
      key: string;
      remove: () => void;
    }
  | {
      stop: 1;
      doc: Doc;
      view: View;
      at: readonly number[];
      condition: DeepReadonly<TableCondition>;
      act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
      key: string;
      property: Property;
      remove: () => void;
      first: string;
      set: (to: TableValue) => void;
      offered: readonly TableOperator[];
      choices: ReadonlyArray<readonly [string, string]> | undefined;
      label: string;
    };

/* what Condition shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useCondition({
  shown,
  doc,
  view,
  at,
  condition,
}: Of & { at: readonly number[]; condition: DeepReadonly<TableCondition> }): DrawnCondition {
  const { act } = shown;
  const key = at.join('.');
  const property = doc.properties.find(one => one.id === condition.property);
  const remove = (): void => {
    act(table => removeCondition(table, view.id, at));
  };
  if (!property) {
    return { stop: 0 as const, key, remove };
  }
  const value = held(condition, property.type);
  const first = listOf(value)[0] ?? '';
  /* what a condition compares with is set with the comparison the table has for it, and its comparison with the value
     the table has: what was drawn is a moment old when one follows the other fast */
  const set = (to: TableValue): void => {
    act(table =>
      setCondition(
        table,
        view.id,
        at,
        conditionAt(table, view.id, at)?.operator ?? condition.operator,
        comparedOf(property, to),
      ),
    );
  };
  const offered = comparisonsOf(property.type);
  /* the rows a relation chooses from */
  const related = property.type === 'relation' ? shown.related(property).doc : undefined;
  const choices: ReadonlyArray<readonly [string, string]> | undefined =
    property.type === 'selection' || property.type === 'multipleSelection'
      ? (property.options ?? []).map(option => [option.id, option.name] as const)
      : related
        ? related.rows.map(row => [row.id, titleOf(related, row)] as const)
        : undefined;
  const label = `What ${property.name} is compared with`;
  return {
    stop: 1 as const,
    doc,
    view,
    at,
    condition,
    act,
    key,
    property,
    remove,
    first,
    set,
    offered,
    choices,
    label,
  };
}

/* what Conditions is drawn with (useConditions) */
export interface DrawnConditions {
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  key: string;
  shown: TableShown;
  doc: Doc;
  view: View;
  path: readonly number[];
  list: ReadonlyArray<DeepReadonly<TableFilter>>;
  match: 'any' | 'all';
}

/* what Conditions shows and what its events do, worked out before it is drawn */
export function useConditions({
  shown,
  doc,
  view,
  path,
  list,
  match,
}: Of & {
  path: readonly number[];
  list: ReadonlyArray<DeepReadonly<TableFilter>>;
  match: 'all' | 'any';
}): DrawnConditions {
  const { act } = shown;
  const key = path.join('.');
  return { act, key, shown, doc, view, path, list, match };
}

/* what Sorts is drawn with (useSorts) */
export interface DrawnSorts {
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  sorts: ReadonlyArray<{ readonly property: string; readonly direction?: 'descending' }>;
  unsorted: Property[];
  shown: TableShown;
  doc: Doc;
  view: View;
}

/* what Sorts shows and what its events do, worked out before it is drawn */
export function useSorts({ shown, doc, view }: Of): DrawnSorts {
  const { act } = shown;
  const sorts = view.sorts ?? [];
  const unsorted = doc.properties.filter(property => !sorts.some(sort => sort.property === property.id));
  return { act, sorts, unsorted, shown, doc, view };
}

/* what Groups is drawn with (useGroups) */
export interface DrawnGroups {
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  of: Of;
  by: Property | undefined;
  keys: string[];
  shown: TableShown;
  doc: Doc;
  view: View;
  groups: readonly TableGroup[] | undefined;
}

/* what Groups shows and what its events do, worked out before it is drawn */
export function useGroups({
  shown,
  doc,
  view,
  groups,
}: Of & { groups: readonly TableGroup[] | undefined }): DrawnGroups {
  const { act } = shown;
  const of: Of = { shown, doc, view };
  const by = doc.properties.find(property => property.id === view.groupBy);
  const keys = (groups ?? []).map(group => group.key);
  return { act, of, by, keys, shown, doc, view, groups };
}
