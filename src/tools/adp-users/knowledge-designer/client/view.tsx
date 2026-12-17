/* What the designer of a knowledge table looks like: the bar of its views, with the views as tabs, what the view that
   shows is kept to and sorted by as items, the search and the settings of the view, whose editors open under the bar;
   and the sheet: a column for each property with the sign of its type, a row for each thing that is known, under the
   heading of its group where the view has groups, with every cell shown as its type asks and changed in its place, a
   row that adds one, and under each column what it comes to. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type {
  KnowledgeTableDocument,
  TableCell,
  TableCondition,
  TableFilter,
  TableOperator,
  TableProperty,
  TableRow,
  TableView,
} from '../document';
import {
  addCondition,
  addFilterGroup,
  addRow,
  addSort,
  conditionAt,
  deleteView,
  duplicateView,
  groupBy,
  hideEmptyGroups,
  moveGroup,
  moveSort,
  moveView,
  removeCondition,
  removeSort,
  renameView,
  setColumn,
  setCondition,
  setGroup,
  setMatch,
  setSortDirection,
  ungroup,
  unsetGroup,
  type Compared,
  type Outcome,
} from './operations';
import {
  Conditions as SharedConditions,
  ConditionLine,
  FilterItem,
  FindBox,
} from '../../library-filter-bar/client/public';
import { Cell, sheetKeys, start } from './cells.tsx';
import { Headers, looksOf, Options, placeFrozen } from './columns.tsx';
import { RowLead, rowLines, Selected, Sums } from './rows.tsx';
import {
  COLOURS,
  dragAmong,
  Handle,
  menuUnder,
  signOf,
  typedIn,
  wasDragged,
  type Of,
  type TableShown,
} from './parts.tsx';
import {
  columnsIn,
  comparesNothing,
  comparisonsOf,
  drawnOf,
  groupable,
  groupsIn,
  nestedIn,
  type NestedRow,
  held,
  KEYS,
  listOf,
  NO_VALUE,
  rowsIn,
  saidOf,
  titleOf,
  type Named,
  type TableGroup,
  type TableValue,
  linkedId,
  keyOfRow,
} from './query';
import {
  Tab,
  TabStrip,
  PresenceRow,
  type Collaborator,
  type DeepReadonly,
  type MenuEntry,
} from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';
import { ico } from '../../../ide/ide-symbols/client/public';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;
type View = DeepReadonly<TableView>;

/* what a view filters by: the first condition of its filter, as the property and the value a row has to have for it.
   A tick is "true" or nothing, and nothing is a row without a value. */
export function filterIn(doc: Doc, view: View | undefined): { property: Property; is: string } | undefined {
  const first = view?.filter?.[0];
  if (!first || 'conditions' in first) return undefined;
  const property = doc.properties.find(one => one.id === first.property);
  if (!property) return undefined;
  switch (first.operator) {
    case 'is-checked':
      return { property, is: 'true' };
    case 'is-not-checked':
    case 'is-empty':
      return { property, is: '' };
    case 'is':
    case 'equals':
    case 'contains':
      return { property, is: listOf(held(first, property.type))[0] ?? '' };
    default:
      return undefined;
  }
}
/* the condition that asks a property to have a value */
export function conditionOf(property: Property, is: string): TableCondition {
  const by = property.id;
  if (property.type === 'checkbox') return { property: by, operator: is === 'true' ? 'is-checked' : 'is-not-checked' };
  if (!is) return { property: by, operator: 'is-empty' };
  if (property.type === 'multipleSelection') return { property: by, operator: 'contains', options: [{ option: is }] };
  if (property.type === 'relation') return { property: by, operator: 'contains', rows: [{ row: is }] };
  if (property.type === 'number')
    return Number.isFinite(Number(is))
      ? { property: by, operator: 'equals', number: Number(is) }
      : { property: by, operator: 'is-empty' };
  return { property: by, operator: 'is', [KEYS[property.type]]: is };
}
/* gives a row a value for a property, under the key of the property's type; an empty one is no value, and the row
   has no cell for it then */
export function setValue(
  row: TableRow,
  property: Pick<TableProperty, 'id' | 'type' | 'limit'>,
  value: TableValue,
): void {
  const cells = row.cells ?? [];
  const at = cells.findIndex(cell => cell.property === property.id);
  const list = typeof value === 'object' ? value : [];
  const empty = value === '' || value === false || (typeof value === 'object' && !list.length);
  const cell: TableCell = { property: property.id };
  if (property.type === 'multipleSelection') cell.options = list.map(option => ({ option }));
  else if (property.type === 'relation') cell.rows = list.map(one => ({ row: one }));
  else if (property.type === 'checkbox') cell.checked = true;
  else if (property.type === 'number') cell.number = Number(value);
  else cell[KEYS[property.type] as 'text'] = String(value);
  if (empty) {
    if (at >= 0) cells.splice(at, 1);
  } else if (at >= 0) cells[at] = cell;
  else cells.push(cell);
  if (cells.length) row.cells = cells;
  else delete row.cells;
}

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
  if (!property) return '';
  const value = comparesNothing(one.operator) ? [] : saidOf(doc, property, held(one, property.type), names);
  return [property.name, COMPARES[one.operator], value.join(', ')].filter(Boolean).join(' ');
}
/* the value a condition compares with, under the key a cell of its property would use; no value is no key */
function comparedOf(property: Property, value: DeepReadonly<TableValue> | undefined): Compared {
  const list = listOf(value);
  if (!list.length) return {};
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
type Editing = 'columns' | 'filter' | 'sort' | 'group';
const EDITORS: readonly (readonly [Editing, string, string])[] = [
  ['columns', 'Property visibility', 'eye'],
  ['filter', 'Filter', 'filter'],
  ['sort', 'Sort', 'up'],
  ['group', 'Group', 'list'],
];
const TITLE_STAYS = 'The column that names a row is always there.';
const GONE_PROPERTY = 'A property that is no longer in the table';
/* the properties of a table as the lines of a menu, each choosing itself */
const propertiesAs = (properties: readonly Property[], choose: (property: Property) => void): MenuEntry[] =>
  properties.map(property => ({
    label: property.name,
    icon: signOf(property).icon,
    action: () => choose(property),
  }));

/* The tabs of the views, which end in the button that adds one. A press on the tab of another view shows that view,
   and a press on the tab of the view that shows opens its menu; a tab is dragged to another place among the tabs, and
   its menu moves it too. A view is named in its tab. */
const Tabs = ({
  shown,
  doc,
  naming,
  name,
}: {
  shown: TableShown;
  doc: Doc;
  naming: string;
  name: (view: string) => void;
}): VNode => {
  const { picked, pick, locked, act, show, add } = shown;
  /* the element a view is, wherever its tab is afterwards */
  const tabOf =
    (id: string) =>
    (after: Doc): string =>
      `v.${after.views.findIndex(one => one.id === id)}`;
  const lines = (one: View, i: number): MenuEntry[] => {
    const [before, next] = [doc.views[i - 2]?.id, doc.views[i + 1]?.id];
    return [
      { label: 'Rename', icon: 'edit', action: () => name(one.id) },
      { label: 'Duplicate', action: () => act(table => duplicateView(table, one.id)) },
      '-',
      {
        label: 'Move left',
        disabled: i === 0,
        action: () => act(table => moveView(table, one.id, before), tabOf(one.id)),
      },
      {
        label: 'Move right',
        disabled: i === doc.views.length - 1,
        action: () => act(table => moveView(table, one.id, next), tabOf(one.id)),
      },
      /* a table keeps one view at least */
      doc.views.length > 1 && '-',
      doc.views.length > 1 && {
        label: 'Delete',
        action: () =>
          act(
            table => deleteView(table, one.id),
            () => '',
          ),
      },
    ];
  };
  /* the name that was typed is the view's, unless it is left with Escape; it is asked once */
  const named = (id: string, field: HTMLInputElement, keep: boolean): void => {
    if (field.dataset.done) return;
    field.dataset.done = '1';
    name('');
    if (keep) act(table => renameView(table, id, field.value));
  };
  return (
    <>
      <TabStrip label="Views" inline>
        {doc.views.map((one, i) =>
          naming === one.id && !locked ? (
            /* the tab of a view that is being named holds the field its name is typed in, which a button cannot hold: it
             is drawn as the shared tab is (tabs.css) */
            <span key={one.id} class="tab on km-view" data-el={`v.${i}`} data-key={one.id}>
              {ico('sheet')}
              <input
                class="in km-name"
                aria-label="Name of the view"
                ref={typedIn(one.name)}
                onKeyDown={event => {
                  if (event.key !== 'Enter' && event.key !== 'Escape') return;
                  event.stopPropagation();
                  named(one.id, event.currentTarget, event.key === 'Enter');
                }}
                onBlur={event => named(one.id, event.currentTarget, true)}
              />
            </span>
          ) : (
            <Tab
              key={one.id}
              on={i === shown.view}
              class={'km-view' + (picked === `v.${i}` ? ' pk' : '')}
              data-el={`v.${i}`}
              data-key={one.id}
              onPointerDown={event =>
                locked ||
                dragAmong(event, event.currentTarget, true, after =>
                  act(table => moveView(table, one.id, after), tabOf(one.id)),
                )
              }
              choose={event => {
                if (wasDragged()) return;
                if (i !== shown.view) {
                  show(one.id);
                  return;
                }
                const tab = event.currentTarget;
                if (picked !== `v.${i}`) pick(`v.${i}`);
                if (!locked) menuUnder(shown.host, tab, lines(one, i));
              }}
            >
              {ico('sheet')}
              {one.name}
            </Tab>
          ),
        )}
      </TabStrip>
      {locked ? (
        ''
      ) : (
        <button class="ib" id="km-view" title="Add a view" onClick={() => add('view')}>
          {ico('plus')}
        </button>
      )}
    </>
  );
};

/* The items of the bar: each sort of the view and each condition of its filter, in words. A press on one opens its
   editor, and its × removes it; a table that cannot be changed only says them. */
const Items = ({ shown, doc, view, edit }: Of & { edit: (editor: Editing, from: string) => void }): VNode => {
  const { locked, act, names } = shown;
  const item = (
    says: 'filter' | 'sort',
    at: number,
    icon: string,
    words: string,
    remove: (table: KnowledgeTableDocument) => Outcome,
  ): VNode => (
    <FilterItem
      says={says}
      at={at}
      icon={icon}
      words={words}
      locked={!!locked}
      open={() => edit(says, `.chip[data-says="${says}"][data-at="${at}"]`)}
      remove={() => act(remove)}
      openTitle={says === 'sort' ? 'Change the sorts' : 'Change the filter'}
      removeTitle={says === 'sort' ? 'Remove this sort' : 'Remove this condition'}
    />
  );
  return (
    <>
      {(view.filter ?? []).map((one, i) => {
        const words = saysOf(doc, one, names);
        return words ? item('filter', i, 'filter', words, table => removeCondition(table, view.id, [i])) : '';
      })}
      {(view.sorts ?? []).map((sort, i) => {
        const property = doc.properties.find(one => one.id === sort.property);
        return property
          ? item('sort', i, sort.direction === 'descending' ? 'down' : 'up', property.name, table =>
              removeSort(table, view.id, i),
            )
          : '';
      })}
    </>
  );
};

/* The editor of the properties a view shows: each with a tick. The property that names a row is always shown. */
const Columns = ({ shown, doc, view }: Of): VNode => (
  <div class="km-list">
    {doc.properties.map(property => {
      const hidden =
        !property.title && !!view.columns?.some(one => one.property === property.id && one.visible === false);
      return (
        <label key={property.id} class="fb-line" title={property.title ? TITLE_STAYS : undefined}>
          <input
            type="checkbox"
            data-shows={property.id}
            checked={!hidden}
            disabled={!!property.title}
            onChange={() => shown.act(table => setColumn(table, view.id, property.id, { visible: hidden }))}
          />
          {ico(signOf(property).icon)}
          <span>{property.name}</span>
        </label>
      );
    })}
  </div>
);

/* One condition of a filter: its property, its comparison, of the ones the type of the property has, and what it
   compares with, as that type is given. A condition by a property that is gone says so, and is only removed. */
const Condition = ({
  shown,
  doc,
  view,
  at,
  condition,
}: Of & { at: readonly number[]; condition: DeepReadonly<TableCondition> }): VNode => {
  const { act } = shown;
  const key = at.join('.');
  const property = doc.properties.find(one => one.id === condition.property);
  const remove = (): void => void act(table => removeCondition(table, view.id, at));
  if (!property)
    return (
      <ConditionLine at={key} remove={remove}>
        <span class="km-none">{GONE_PROPERTY}</span>
      </ConditionLine>
    );
  const value = held(condition, property.type);
  const first = listOf(value)[0] ?? '';
  /* what a condition compares with is set with the comparison the table has for it, and its comparison with the value
     the table has: what was drawn is a moment old when one follows the other fast */
  const set = (to: TableValue): void =>
    act(table =>
      setCondition(
        table,
        view.id,
        at,
        conditionAt(table, view.id, at)?.operator ?? condition.operator,
        comparedOf(property, to),
      ),
    );
  const offered = comparisonsOf(property.type);
  /* the rows a relation chooses from */
  const related = property.type === 'relation' ? shown.related(property).doc : undefined;
  const choices: readonly (readonly [string, string])[] | undefined =
    property.type === 'selection' || property.type === 'multipleSelection'
      ? (property.options ?? []).map(option => [option.id, option.name] as const)
      : related
        ? related.rows.map(row => [row.id, titleOf(related, row)] as const)
        : undefined;
  const label = `What ${property.name} is compared with`;
  return (
    <ConditionLine at={key} remove={remove}>
      <select
        class="in"
        aria-label="Property"
        data-by={key}
        value={property.id}
        onChange={event => {
          const next = doc.properties.find(one => one.id === event.currentTarget.value);
          if (!next) return;
          /* another property is another condition: it is added, and this one goes */
          act(table => {
            const added = addCondition(table, view.id, at.slice(0, -1), {
              property: next.id,
              operator: comparisonsOf(next.type)[0],
            });
            return added.refused ? added : removeCondition(table, view.id, at);
          });
        }}
      >
        {doc.properties.map(one => (
          <option value={one.id}>{one.name}</option>
        ))}
      </select>
      <select
        class="in"
        aria-label="Comparison"
        data-compares={key}
        value={condition.operator}
        onChange={event => {
          const operator = event.currentTarget.value as TableOperator;
          act(table =>
            setCondition(
              table,
              view.id,
              at,
              operator,
              comparesNothing(operator)
                ? {}
                : comparedOf(property, held(conditionAt(table, view.id, at) ?? condition, property.type)),
            ),
          );
        }}
      >
        {(offered.includes(condition.operator) ? offered : [...offered, condition.operator]).map(operator => (
          <option value={operator}>{COMPARES[operator]}</option>
        ))}
      </select>
      {comparesNothing(condition.operator) ? (
        ''
      ) : choices ? (
        <select
          class="in"
          aria-label={label}
          data-value={key}
          value={first}
          onChange={event => {
            const chosen = event.currentTarget.value;
            set(property.type === 'selection' ? chosen : chosen ? [chosen] : []);
          }}
        >
          <option value=""></option>
          {(first && !choices.some(([id]) => id === first) ? [...choices, [first, first] as const] : choices).map(
            ([id, name]) => (
              <option value={id}>{name}</option>
            ),
          )}
        </select>
      ) : property.type === 'number' ? (
        <input
          class="in num"
          aria-label={label}
          data-value={key}
          inputMode="decimal"
          value={first}
          onChange={event => {
            const typed = event.currentTarget.value.trim();
            if (!typed) set('');
            else if (Number.isFinite(Number(typed))) set(Number(typed));
            else event.currentTarget.value = first;
          }}
        />
      ) : (
        <input
          class="in"
          {...(property.type === 'date' ? { type: 'date' } : property.type === 'time' ? { type: 'time' } : {})}
          aria-label={label}
          data-value={key}
          value={first}
          onChange={event => set(event.currentTarget.value.trim())}
        />
      )}
    </ConditionLine>
  );
};
/* The conditions of a view, or of a group of them: whether all have to match or any one is enough, each condition
   and each group in it, and what adds one. A group is in a group as deep as the table allows, and no deeper. */
const Conditions = ({
  shown,
  doc,
  view,
  path,
  list,
  match,
}: Of & { path: readonly number[]; list: readonly DeepReadonly<TableFilter>[]; match: 'all' | 'any' }): VNode => {
  const { act } = shown;
  const key = path.join('.');
  return (
    <SharedConditions
      at={key}
      match={match}
      setMatch={to => act(table => setMatch(table, view.id, path, to))}
      remove={path.length ? () => act(table => removeCondition(table, view.id, path)) : undefined}
      adds={
        <>
          <button
            class="lnk"
            data-add="condition"
            data-into={key}
            onClick={event =>
              menuUnder(
                shown.host,
                event.currentTarget,
                propertiesAs(doc.properties, property =>
                  act(table =>
                    addCondition(table, view.id, path, {
                      property: property.id,
                      operator: comparisonsOf(property.type)[0],
                    }),
                  ),
                ),
              )
            }
          >
            {ico('plus')}
            Condition
          </button>
          {path.length < 2 ? (
            <button
              class="lnk"
              data-add="group"
              data-into={key}
              onClick={() => act(table => addFilterGroup(table, view.id, path))}
            >
              {ico('plus')}
              Group
            </button>
          ) : (
            ''
          )}
        </>
      }
    >
      {list.map((one, i) =>
        'conditions' in one ? (
          <Conditions
            key={i}
            shown={shown}
            doc={doc}
            view={view}
            path={[...path, i]}
            list={one.conditions}
            match={one.match}
          />
        ) : (
          <Condition key={i} shown={shown} doc={doc} view={view} at={[...path, i]} condition={one} />
        ),
      )}
    </SharedConditions>
  );
};

/* The editor of the sorts of a view, the first first: each with its direction, dragged to another place or moved by
   its menu, and what adds one. */
const Sorts = ({ shown, doc, view }: Of): VNode => {
  const { act } = shown;
  const sorts = view.sorts ?? [];
  const unsorted = doc.properties.filter(property => !sorts.some(sort => sort.property === property.id));
  return (
    <div class="km-list">
      {sorts.map((sort, i) => {
        const property = doc.properties.find(one => one.id === sort.property);
        return (
          <div key={i} class="fb-line km-sort" data-key={i} data-sort={i}>
            <Handle
              host={shown.host}
              done={after => act(table => moveSort(table, view.id, i, after === undefined ? undefined : Number(after)))}
              lines={() => [
                {
                  label: 'Move up',
                  disabled: i === 0,
                  action: () => act(table => moveSort(table, view.id, i, i < 2 ? undefined : i - 2)),
                },
                {
                  label: 'Move down',
                  disabled: i === sorts.length - 1,
                  action: () => act(table => moveSort(table, view.id, i, i + 1)),
                },
                '-',
                { label: 'Remove', action: () => act(table => removeSort(table, view.id, i)) },
              ]}
            />
            {property ? (
              <span class="km-what">
                {ico(signOf(property).icon)}
                {property.name}
              </span>
            ) : (
              <span class="km-what km-none">{GONE_PROPERTY}</span>
            )}
            <select
              class="in"
              aria-label="Direction"
              data-direction={i}
              value={sort.direction ?? 'ascending'}
              onChange={event => {
                const to = event.currentTarget.value === 'descending' ? 'descending' : 'ascending';
                act(table => setSortDirection(table, view.id, i, to));
              }}
            >
              <option value="ascending">Ascending</option>
              <option value="descending">Descending</option>
            </select>
            <span class="sp"></span>
            <button
              class="ib"
              title="Remove this sort"
              data-drop={i}
              onClick={() => act(table => removeSort(table, view.id, i))}
            >
              {ico('x')}
            </button>
          </div>
        );
      })}
      <div class="fb-line">
        <button
          class="lnk"
          data-add="sort"
          disabled={!unsorted.length}
          onClick={event =>
            menuUnder(
              shown.host,
              event.currentTarget,
              propertiesAs(unsorted, property => act(table => addSort(table, view.id, property.id))),
            )
          }
        >
          {ico('plus')}
          Sort
        </button>
      </div>
    </div>
  );
};

/* what a group is called: an option as its tag, the rows without a value by what they have none of */
const GroupLabel = ({ group, by }: { group: TableGroup; by: Property | undefined }): VNode =>
  group.tag ? (
    <span class={'pill c-' + (group.colour && COLOURS.includes(group.colour) ? group.colour : 'muted')}>
      {group.label}
    </span>
  ) : group.key === NO_VALUE && !group.label ? (
    <span class="km-none">No {by?.name ?? 'value'}</span>
  ) : (
    <span class="km-label">{group.label}</span>
  );
/* a group goes a place up or down among the groups that show: after the one two before it, or after the next */
const moveAmong = (
  { shown, view }: Of,
  groups: readonly TableGroup[],
  group: TableGroup,
  down: boolean,
): (() => void) | undefined => {
  const showing = groups.filter(one => one.shows || one === group);
  const at = showing.indexOf(group);
  if (down ? at === showing.length - 1 : at === 0) return undefined;
  const after = down ? showing[at + 1].key : showing[at - 2]?.key;
  const keys = groups.map(one => one.key);
  return () => shown.act(table => moveGroup(table, view.id, group.key, keys, after));
};

/* The editor of the grouping of a view: the property it is grouped by, whether the groups without rows are hidden,
   the groups in their order, each with a tick that shows it, dragged to another place or moved by its menu, and what
   shows every hidden group again. */
const Groups = ({ shown, doc, view, groups }: Of & { groups: readonly TableGroup[] | undefined }): VNode => {
  const { act } = shown;
  const of: Of = { shown, doc, view };
  const by = doc.properties.find(property => property.id === view.groupBy);
  const keys = (groups ?? []).map(group => group.key);
  return (
    <div class="km-list">
      <label class="fb-line">
        <span>Group by</span>
        <select
          class="in"
          id="km-group-by"
          value={by && groupable(by) ? by.id : ''}
          onChange={event => {
            const property = event.currentTarget.value;
            act(table => (property ? groupBy(table, view.id, property) : ungroup(table, view.id)));
          }}
        >
          <option value="">Nothing</option>
          {doc.properties.filter(groupable).map(property => (
            <option value={property.id}>{property.name}</option>
          ))}
        </select>
      </label>
      {groups ? (
        <>
          <label class="fb-line">
            <input
              type="checkbox"
              id="km-hide-empty"
              checked={!!view.hideEmptyGroups}
              onChange={() => act(table => hideEmptyGroups(table, view.id, !view.hideEmptyGroups))}
            />
            <span>Hide empty groups</span>
          </label>
          {groups.map(group => {
            const [up, down] = [moveAmong(of, groups, group, false), moveAmong(of, groups, group, true)];
            return (
              <div key={group.key} class="fb-line km-grp" data-key={group.key}>
                <Handle
                  host={shown.host}
                  done={after => act(table => moveGroup(table, view.id, group.key, keys, after))}
                  lines={() => [
                    { label: 'Move up', disabled: !up, action: up },
                    { label: 'Move down', disabled: !down, action: down },
                  ]}
                />
                <input
                  type="checkbox"
                  aria-label="Show this group"
                  data-group-shows={group.key}
                  checked={!group.hidden}
                  onChange={() =>
                    act(table => (group.hidden ? unsetGroup : setGroup)(table, view.id, 'hiddenGroups', group.key))
                  }
                />
                <GroupLabel group={group} by={by} />
                <span class="km-count">{group.rows.length}</span>
              </div>
            );
          })}
          <div class="fb-line">
            <button
              class="lnk"
              id="km-show-all"
              disabled={!view.hiddenGroups?.length}
              title={view.hiddenGroups?.length ? undefined : 'No group is hidden.'}
              onClick={() =>
                act(table => {
                  let outcome: Outcome = {};
                  for (const key of view.hiddenGroups ?? []) outcome = unsetGroup(table, view.id, 'hiddenGroups', key);
                  return outcome;
                })
              }
            >
              {ico('eye')}
              Show all groups
            </button>
          </div>
        </>
      ) : by?.type === 'relation' && by.parent ? (
        <div class="fb-line c-muted" id="km-nests">
          The rows show under the row they name in {by.name}.
        </div>
      ) : (
        ''
      )}
    </div>
  );
};

/* a line of the sheet: how tall it is taken to be while it is not drawn, the row it is of, and what draws it */
interface SheetLine {
  tall: number;
  row?: string;
  draw: () => VNode;
}
/* how tall a row is until one was drawn, and the line of the calculations of a group */
const ROW_TALL = 33;
const SUMS_TALL = 27;
const sumOf = (some: readonly number[]): number => some.reduce((all, one) => all + one, 0);

/* the button the editors are chosen with, which a popup that nothing else opened stands under */
const SETTINGS = '#km-settings';
/* what the popup of an editor is called */
const title = (open: string, options: string | undefined): string =>
  open === 'options' ? `Options of ${options ?? ''}` : (EDITORS.find(([editor]) => editor === open)?.[1] ?? '');

/* The popup an editor of the view opens in, as Notion opens them: under what opened it (from, a selector in the
   table; the settings button where that is gone), kept inside the window and placed again as the window or the table
   scrolls. Escape closes it, and so does a click outside it that is not on a menu or a dialog it raised, once that click
   has done what it does there. */
const EditorPopup = ({ from, close, children }: { from: string; close: () => void; children: VNode }): VNode => {
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(close);
  closing.current = close;
  const placeIt = (): void => {
    const popup = box.current?.firstElementChild as HTMLElement | null;
    const table = box.current?.closest('.km-table');
    if (!popup || !table) return;
    const under = (table.querySelector(from) ?? table.querySelector(SETTINGS) ?? table.querySelector('.km-views'))!;
    const at = under.getBoundingClientRect();
    const size = popup.getBoundingClientRect();
    /* it starts where what opened it starts, or, where it would run past the table, ends where that ends */
    const left = at.left + size.width > table.getBoundingClientRect().right ? at.right - size.width : at.left;
    popup.style.left = `${Math.max(6, Math.min(left, innerWidth - size.width - 6))}px`;
    const below = at.bottom + 4;
    popup.style.top = `${below + size.height > innerHeight - 6 ? Math.max(6, at.top - size.height - 4) : below}px`;
  };
  useLayoutEffect(placeIt);
  useEffect(() => {
    const again = (): void => placeIt();
    const pressed = (event: MouseEvent): void => {
      const target = event.target as Element | null;
      if (!target?.isConnected || box.current?.contains(target)) return;
      if (target.closest('body > .menu, .dlg, .toast, .notice')) return;
      const table = box.current?.closest('.km-table');
      if (table?.querySelector(from)?.contains(target)) return;
      closing.current();
    };
    const key = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || document.querySelector('body > .menu, .dlg')) return;
      if (!box.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      event.preventDefault();
      closing.current();
    };
    addEventListener('resize', again);
    addEventListener('scroll', again, true);
    document.addEventListener('click', pressed);
    document.addEventListener('keydown', key);
    return () => {
      removeEventListener('resize', again);
      removeEventListener('scroll', again, true);
      document.removeEventListener('click', pressed);
      document.removeEventListener('keydown', key);
    };
  }, [from]);
  return (
    <div class="km-popup" ref={box}>
      {children}
    </div>
  );
};

/* Whether the last press, before a context menu the press of the right button, was in a field that was being typed
   in: the press itself puts the focus in a field, so what had it is read before. There the browser's own menu opens, and anywhere else on a row its menu. */
let typing = false;
const pressedIn = (event: MouseEvent): void => {
  const field = (event.target as Element | null)?.closest('input,textarea,[contenteditable="true"]');
  typing =
    !!field && field === document.activeElement && !(field instanceof HTMLInputElement && field.type === 'checkbox');
};

export const Table = (shown: TableShown): VNode => {
  const { picked, pick, locked, add, act } = shown;
  /* what is of the window alone, and gone with it: what is searched for and whether its field shows, the editor that
     is open, the view that is being named, and the groups folded in a table that cannot be changed */
  const [search, find] = useState('');
  const [finding, seek] = useState(false);
  const [editing, edit] = useState<Editing | ''>('');
  const [naming, name] = useState('');
  const [folds, fold] = useState<readonly string[]>([]);
  /* and the property that is being named in its header, the one whose options are open under the bar, and the rows
     that are selected */
  const [renaming, rename] = useState('');
  const [opted, opt] = useState('');
  /* what the open editor's popup stands under: a selector in the table */
  const [from, fromAt] = useState(SETTINGS);
  const [ticked, tick] = useState<readonly string[]>([]);
  /* a frozen column stays as far from the left as the frozen ones before it are wide, which is known once it is drawn;
     the cell of a row that was added from the keys has the focus once the row is drawn; and a row that was added by
     the line under the rows is named next, so its name is typed in once it is drawn */
  const sheet = useRef<HTMLTableElement>(null);
  const wanted = useRef<{ row: string; column: string; edit?: boolean } | null>(null);
  const adding = useRef(false);
  /* a sheet of many lines draws those in sight: how far it is scrolled and how high its place is, as of when the
     lines that are drawn were last other ones; how tall its lines are, and how tall a row was found to be; and the
     row that was last brought in sight because it was picked */
  const [seen, see] = useState({ top: 0, height: innerHeight });
  const talls = useRef<readonly number[]>([]);
  const rowTall = useRef(ROW_TALL);
  const part = useRef<{ first: number; last: number } | undefined>(undefined);
  const shows = useRef('');
  useLayoutEffect(() => {
    placeFrozen(sheet.current);
    const scroller = sheet.current?.parentElement;
    const line = sheet.current?.querySelector<HTMLElement>('tbody > tr[data-el]');
    if (line?.offsetHeight) rowTall.current = line.offsetHeight;
    /* the row that is picked is brought in sight once, where it is not drawn: one that was added, or led to */
    if (scroller && part.current && shown.picked !== shows.current) {
      const at = lineOf.current(shown.picked ?? '');
      if (at >= 0) {
        const [from, to] = [sumOf(talls.current.slice(0, at)), sumOf(talls.current.slice(0, at + 1))];
        const under = sheet.current?.tFoot?.offsetHeight ?? 0;
        const over = sheet.current?.tHead?.offsetHeight ?? 0;
        if (from < scroller.scrollTop) scroller.scrollTop = from;
        else if (to + over + under > scroller.scrollTop + scroller.clientHeight)
          scroller.scrollTop = to + over + under - scroller.clientHeight;
      }
    }
    if (adding.current && shown.picked?.startsWith('r.') && shown.picked !== shows.current) {
      adding.current = false;
      if (foldIn) wanted.current = { row: shown.picked.slice(2), column: foldIn.id, edit: true };
    }
    shows.current = shown.picked ?? '';
    const { row, column, edit } = wanted.current ?? {};
    const cell =
      row &&
      column &&
      sheet.current?.querySelector<HTMLElement>(
        `tr[data-el="r.${CSS.escape(row)}"] > td[data-col="${CSS.escape(column)}"]`,
      );
    if (!cell) return;
    wanted.current = null;
    cell.focus();
    if (edit) start(cell);
  });
  const lineOf = useRef<(element: string) => number>(() => -1);
  /* A table shared with others (spec 102): this page draws again whenever what the others do changes, tells them what
     it has picked and how far it is scrolled, and scrolls as far as the one it follows. A page that is scrolled by
     its person follows no one. */
  const { together } = shown;
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [shown.item.id]);
  const shared = together?.presence() ?? null;
  useEffect(() => {
    if (shared) together?.report({ selection: picked ? [picked] : [] });
  }, [picked, !!shared]);
  const followed = shared?.following?.view;
  useEffect(() => {
    const scroller = sheet.current?.parentElement;
    if (!followed || !scroller) return;
    scroller.scrollLeft = followed.x;
    scroller.scrollTop = followed.y;
  }, [followed?.x, followed?.y]);
  const doc = shown.doc;
  const view = doc?.views[shown.view] as View | undefined;
  if (!doc || !view) return <div class="tool"></div>;
  const of: Of = { shown, doc, view };
  const properties = columnsIn(doc, view);
  const found = rowsIn(doc, view, search, shown.names);
  const groups = groupsIn(doc, view, found, shown.names);
  const by = doc.properties.find(property => property.id === view.groupBy);
  /* a view grouped by the parent relation nests its rows: what is folded is kept with the view, and in a table that
     cannot be changed with the window */
  const nested = nestedIn(
    doc,
    view,
    found,
    locked ? folds.filter(one => one.startsWith(`${view.id}/`)).map(one => one.slice(view.id.length + 1)) : undefined,
  );
  /* the rows that show: all that were found, those that are not under a folded row, or those of the groups that
     show, each once */
  const rows = nested
    ? nested.map(one => one.row)
    : groups
      ? [...new Set(groups.filter(group => group.shows).flatMap(group => group.rows))]
      : found;
  /* the cell a row has its fold in: the one of its title, or the first where the view does not show the title */
  const foldIn = properties.find(property => property.title) ?? properties[0];
  /* the rows a nested row stands among: those under the same row, in the order they show */
  const beside = (at: number): readonly Row[] => {
    if (!nested) return [];
    const depth = nested[at].depth;
    let [from, to] = [at, at];
    while (from > 0 && nested[from - 1].depth >= depth) from--;
    while (to < nested.length - 1 && nested[to + 1].depth >= depth) to++;
    return nested
      .slice(from, to + 1)
      .filter(one => one.depth === depth)
      .map(one => one.row);
  };
  /* the fold of a row that has rows under it, before its value, as far in as the row is deep */
  const nest = (one: NestedRow, cell: VNode): VNode => {
    const mine = `${view.id}/${one.row.id}`;
    return (
      <div class="km-nest" data-depth={one.depth} style={{ '--depth': String(one.depth) }}>
        {one.parent ? (
          <button
            class={'tw' + (one.folded ? '' : ' open')}
            title={one.folded ? 'Unfold the rows under this row' : 'Fold the rows under this row'}
            aria-expanded={!one.folded}
            data-fold={one.row.id}
            onClick={event => {
              event.stopPropagation();
              if (locked) fold(one.folded ? folds.filter(other => other !== mine) : [...folds, mine]);
              else act(table => (one.folded ? unsetGroup : setGroup)(table, view.id, 'collapsed', one.row.id));
            }}
          >
            {ico('chev')}
          </button>
        ) : (
          <span class="km-leaf"></span>
        )}
        {cell}
      </div>
    );
  };
  const look = looksOf(view, properties);
  /* the rows the others have picked, each with the first who has */
  const pickedBy = new Map<string, Collaborator>();
  for (const other of shared?.others ?? [])
    for (const one of other.selection) if (!pickedBy.has(one)) pickedBy.set(one, other);
  /* one thing is open under the bar at a time: an editor of the view, or the options of a selection */
  const options = locked ? undefined : doc.properties.find(property => property.id === opted && property.options);
  const open = locked ? '' : options ? 'options' : editing;
  const editWith = (editor: Editing | '', at = SETTINGS): void => {
    opt('');
    fromAt(at);
    edit(editor);
  };
  const header = (property: string): string => `thead [data-col="${CSS.escape(property)}"]`;
  /* the rows that are selected, of those that show; one that is gone or out of sight is not selected any more */
  const ticks = new Set(ticked);
  const selected = locked ? [] : rows.filter(row => ticks.has(row.id)).map(row => row.id);
  const chosen = new Set(selected);
  const select = (ids: readonly string[], on: boolean): void =>
    tick(on ? [...new Set([...selected, ...ids])] : selected.filter(id => !ids.includes(id)));
  /* a row that is added: the one the table did not have */
  const madeIn = (after: Doc): string => after.rows.find(row => !doc.rows.some(was => was.id === row.id))?.id ?? '';
  /* the context menu of a row, anywhere on it: the menu of its handle (rowLines), on the row picked; in a field that is
     being typed in the browser's own */
  const rowMenu = (event: MouseEvent, row: Row, among: readonly Row[]): void => {
    if (typing) return;
    event.preventDefault();
    event.stopPropagation();
    if (picked !== `r.${row.id}`) pick(`r.${row.id}`);
    shown.host.shell.menu(rowLines(of, row, among), event.clientX, event.clientY);
  };
  const line = (row: Row, key: string, among: readonly Row[], group?: string, under?: NestedRow): VNode => {
    const other = pickedBy.get(`r.${row.id}`);
    return (
      <tr
        key={key}
        role="row"
        class={
          'clk' +
          (picked === `r.${row.id}` ? ' on' : '') +
          (chosen.has(row.id) ? ' sel' : '') +
          (other ? ' co-picked' : '')
        }
        style={other ? `--av:var(--${other.colour})` : undefined}
        data-picked-by={other?.id}
        data-el={`r.${row.id}`}
        data-key={row.id}
        data-item={linkedId(row.id) ? row.id : undefined}
        data-in={group}
        aria-level={under ? under.depth + 1 : undefined}
        aria-selected={chosen.has(row.id)}
        onClick={() => picked === `r.${row.id}` || pick(`r.${row.id}`)}
        onMouseDown={pressedIn}
        onContextMenu={event => rowMenu(event, row, among)}
      >
        {properties.map((property, at) => {
          const drawn = look(property);
          const given = <Cell shown={shown} property={property} row={row} wraps={drawn.class.includes(' wraps')} />;
          /* the title of a row that is linked with an item of another document is followed by the link icon
             (ide-links) */
          const value = property.title ? (
            <span class="km-titled">
              <ItemLabel host={shown.host} item={shown.item} linkKey={keyOfRow(row)} name={given} />
            </span>
          ) : (
            given
          );
          const cell = under && property === foldIn ? nest(under, value) : value;
          return (
            <td
              key={property.id}
              role="gridcell"
              tabIndex={-1}
              class={'t-' + (property.title ? 'title' : property.type) + drawn.class}
              data-col={property.id}
              data-sized={drawn.class.includes(' sized') ? '1' : undefined}
              style={drawn.style}
            >
              {/* the first cell of a row has its handle and the box that selects it before its value, and the name
               of another who has picked the row */}
              {!at && other ? (
                <span class="co-tag" data-id={other.id}>
                  {other.name}
                </span>
              ) : null}
              {at || locked ? (
                cell
              ) : (
                <div class="km-first">
                  <RowLead
                    of={of}
                    row={row}
                    among={among}
                    selected={chosen.has(row.id)}
                    select={on => select([row.id], on)}
                  />
                  {cell}
                </div>
              )}
            </td>
          );
        })}
      </tr>
    );
  };
  /* the line that adds a row: at the end of the table, and at the end of every group, where the row gets the value
     that puts it in that group */
  const adds = (group?: TableGroup): VNode => (
    <tr key={group ? `n.${group.key}` : 'n'} class="km-new" data-new={group?.key}>
      <td colSpan={properties.length}>
        <button
          id={group ? undefined : 'km-row'}
          class={group ? 'km-row-in' : undefined}
          onClick={() =>
            group && by
              ? act(
                  table => addRow(table, { group: { property: by.id, key: group.key } }),
                  after => {
                    if (foldIn) wanted.current = { row: madeIn(after), column: foldIn.id, edit: true };
                    return `r.${madeIn(after)}`;
                  },
                )
              : ((adding.current = true), add('row'))
          }
        >
          {ico('plus')}
          New
        </button>
      </td>
    </tr>
  );
  /* what the keys of the sheet do beside moving through it: a row under the one of a cell, where no sort places it,
     and the rows that are selected deleted */
  const keys = (event: KeyboardEvent): void =>
    locked
      ? undefined
      : sheetKeys(event, {
          addUnder: (row, column, group) =>
            act(
              /* in a group the row gets the value that puts it there, and where a sort gives the order no place */
              table =>
                addRow(table, {
                  after: view.sorts?.length ? undefined : row,
                  group: by && group !== undefined ? { property: by.id, key: group } : undefined,
                }),
              after => {
                wanted.current = { row: madeIn(after), column };
                return `r.${madeIn(after)}`;
              },
            ),
          deleteSelected: () => {
            if (!selected.length) return false;
            shown.remove(selected);
            return true;
          },
        });
  /* the heading of a group: its fold, what it is called, how many rows it has, and what moves and hides it. What is
     folded is kept with the view, and in a table that cannot be changed with the window. */
  const heading = (all: readonly TableGroup[], group: TableGroup, folded: boolean): VNode => {
    const [up, down] = [moveAmong(of, all, group, false), moveAmong(of, all, group, true)];
    const mine = `${view.id}/${group.key}`;
    return (
      <tr key={`g.${group.key}`} class="km-group" data-group={group.key}>
        <td colSpan={properties.length}>
          <div class="km-group-h">
            <button
              class={'tw' + (folded ? '' : ' open')}
              title={folded ? 'Unfold this group' : 'Fold this group'}
              aria-expanded={!folded}
              onClick={() =>
                locked
                  ? fold(folded ? folds.filter(one => one !== mine) : [...folds, mine])
                  : act(table => (folded ? unsetGroup : setGroup)(table, view.id, 'collapsed', group.key))
              }
            >
              {ico('chev')}
            </button>
            <GroupLabel group={group} by={by} />
            <span class="km-count">{group.rows.length}</span>
            {locked ? (
              ''
            ) : (
              <>
                <button class="ib" title="Move this group up" data-move="up" disabled={!up} onClick={up}>
                  {ico('up')}
                </button>
                <button class="ib" title="Move this group down" data-move="down" disabled={!down} onClick={down}>
                  {ico('down')}
                </button>
                <button
                  class="ib"
                  title="Hide this group"
                  data-move="hide"
                  onClick={() => act(table => setGroup(table, view.id, 'hiddenGroups', group.key))}
                >
                  {ico('eye')}
                </button>
              </>
            )}
          </div>
        </td>
      </tr>
    );
  };
  /* The lines of the sheet between its headers and what is under it: the rows, and in a view with groups the heading
     of each group, its rows, its line for a new row and its line of calculations. Each is drawn when it is in
     sight, or near it. */
  const tall = rowTall.current;
  const lines: readonly SheetLine[] = nested
    ? nested.map((one, at) => ({
        tall,
        row: one.row.id,
        /* a row that is added under one of the keys gets the parent of the row it is added under */
        draw: () => line(one.row, one.row.id, beside(at), one.under, one),
      }))
    : groups
      ? groups
          .filter(group => group.shows)
          .flatMap(group => {
            const folded = locked ? folds.includes(`${view.id}/${group.key}`) : group.folded;
            return [
              { tall, draw: () => heading(groups, group, folded) },
              ...(folded
                ? []
                : [
                    ...group.rows.map(row => ({
                      tall,
                      row: row.id,
                      draw: () => line(row, `${group.key}/${row.id}`, group.rows, group.key),
                    })),
                    ...(locked ? [] : [{ tall, draw: () => adds(group) }]),
                    {
                      tall: SUMS_TALL,
                      draw: () => (
                        <Sums
                          key={`s.${group.key}`}
                          of={of}
                          properties={properties}
                          rows={group.rows}
                          look={look}
                          group={group.key}
                        />
                      ),
                    },
                  ]),
            ];
          })
      : rows.map(row => ({ tall, row: row.id, draw: () => line(row, row.id, rows) }));
  talls.current = lines.map(one => one.tall);
  lineOf.current = element => lines.findIndex(one => one.row !== undefined && `r.${one.row}` === element);
  const drawn = drawnOf(talls.current, seen.top, seen.height);
  part.current = drawn;
  /* what stands in the place of the lines that are not drawn, as tall as they are together */
  const gap = (where: string, height: number): VNode => (
    <tr key={`gap.${where}`} class="km-gap" aria-hidden="true">
      <td colSpan={properties.length} style={{ height: `${height}px` }}></td>
    </tr>
  );
  /* the context menu of the table: Collaborate, where the page offers it; in a field the browser's own */
  const onContextMenu = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (target?.closest('input,textarea,select,[contenteditable="true"]')) return;
    const entry = together?.offer();
    if (!entry) return;
    event.preventDefault();
    shown.host.shell.menu([entry], event.clientX, event.clientY);
  };
  return (
    <div class="tool km-table" onContextMenu={onContextMenu}>
      <div class="tb km-views km-wraps fb-bar">
        <Tabs shown={shown} doc={doc} naming={naming} name={name} />
        <span class="sp"></span>
        <Items {...of} edit={editWith} />
        <FindBox id="km-find" title="Search this table" search={search} finding={finding} find={find} seek={seek} />
        {locked ? (
          ''
        ) : (
          <button
            class={'ib' + (open ? ' on' : '')}
            id="km-settings"
            title="Settings of this view"
            onClick={event =>
              menuUnder(
                shown.host,
                event.currentTarget,
                EDITORS.map(([editor, label, icon]) => ({
                  label,
                  icon,
                  checked: open === editor,
                  action: () => editWith(open === editor ? '' : editor),
                })),
              )
            }
          >
            {ico('gear')}
          </button>
        )}
      </div>
      {open ? (
        <EditorPopup from={from} close={() => editWith('')}>
          <div
            class="km-editor fb-editor km-pop"
            data-editor={open}
            role="dialog"
            aria-label={title(open, options?.name)}
          >
            <div class="fb-line km-editor-h">
              <b>{title(open, options?.name)}</b>
              <span class="sp"></span>
              <button class="ib" id="km-editor-x" title="Close" onClick={() => editWith('')}>
                {ico('x')}
              </button>
            </div>
            {options ? (
              <Options shown={shown} doc={doc} property={options} />
            ) : open === 'columns' ? (
              <Columns {...of} />
            ) : open === 'filter' ? (
              <Conditions {...of} path={[]} list={view.filter ?? []} match={view.filterMatch ?? 'all'} />
            ) : open === 'sort' ? (
              <Sorts {...of} />
            ) : (
              <Groups {...of} groups={groups} />
            )}
          </div>
        </EditorPopup>
      ) : (
        ''
      )}
      {selected.length ? <Selected of={of} rows={selected} clear={() => tick([])} /> : ''}
      <div
        class="scroll"
        onWheel={() => shared?.following && together?.follow(null)}
        onPointerDown={event => {
          if (shared?.following && !(event.target as Element).closest('.co-row')) together?.follow(null);
        }}
        onScroll={event => {
          const { scrollTop: top, clientHeight: height, scrollLeft: left } = event.currentTarget;
          if (shared) together?.report({ view: { x: left, y: top, zoom: 1 } });
          const next = drawnOf(talls.current, top, height);
          if (next?.first !== part.current?.first || next?.last !== part.current?.last) see({ top, height });
        }}
      >
        <table
          class={'grid km-sheet' + (selected.length ? ' km-picking' : '')}
          role="grid"
          aria-rowcount={rows.length}
          ref={sheet}
        >
          <thead>
            <Headers
              {...of}
              properties={properties}
              naming={renaming}
              open={{
                rename,
                options: property => {
                  edit('');
                  fromAt(header(property));
                  opt(property);
                },
                filter: property => editWith('filter', header(property)),
              }}
              all={
                locked
                  ? undefined
                  : {
                      on: rows.length > 0 && selected.length === rows.length,
                      select: on =>
                        select(
                          rows.map(row => row.id),
                          on,
                        ),
                    }
              }
            />
          </thead>
          <tbody onKeyDown={keys}>
            {drawn?.before ? gap('before', drawn.before) : ''}
            {(drawn ? lines.slice(drawn.first, drawn.last) : lines).map(one => one.draw())}
            {drawn?.after ? gap('after', drawn.after) : ''}
          </tbody>
          <tfoot>
            {locked ? '' : adds()}
            <Sums of={of} properties={properties} rows={rows} look={look} />
          </tfoot>
        </table>
      </div>
      {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
    </div>
  );
};
