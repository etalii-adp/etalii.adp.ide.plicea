/* The editors of a view: its filters, its order and its groups. */
import { type DeepReadonly, Dropdown } from '../../../../../../core/client/portal/tool/kit';
import { COLOURS, type Of, menuUnder, signOf } from '../parts';
import type { TableFilter } from '../../document';
import type { VNode } from 'preact';
import { useConditions, useGroups, useSorts } from '../opened';
import { Conditions as SharedConditions } from '../../../../../libraries/library-filter-bar/0.0.1/client/public';
import {
  groupBy,
  hideEmptyGroups,
  moveGroup,
  setGroup,
  setMatch,
  ungroup,
  unsetGroup,
} from '../../format/operations/groups-and-columns';
import {
  type Outcome,
  addCondition,
  addFilterGroup,
  addSort,
  moveSort,
  removeCondition,
  removeSort,
  setSortDirection,
} from '../../format/operations/views-and-filters';
import { GONE_PROPERTY, propertiesAs } from './drawn-table';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { Condition } from './condition.tsx';
import { Handle } from '../parts.tsx';
import type { Property } from './property-rows';
import { moveAmong, useEditorPopup } from './use-editor-popup';
import { nth } from '../../../../../../core/platform/present';
import { comparisonsOf } from '../../format/query/rows';
import { NO_VALUE, type TableGroup, groupable } from '../../format/query/groups';

/* The conditions of a view, or of a group of them: whether all have to match or any one is enough, each condition
   and each group in it, and what adds one. A group is in a group as deep as the table allows, and no deeper. */
export const Conditions = (
  props: Of & { path: readonly number[]; list: ReadonlyArray<DeepReadonly<TableFilter>>; match: 'all' | 'any' },
): VNode => {
  const { act, key, shown, doc, view, path, list, match } = useConditions(props);

  return (
    <SharedConditions
      at={key}
      match={match}
      setMatch={to => {
        act(table => setMatch(table, view.id, path, to));
      }}
      remove={
        path.length
          ? () => {
              act(table => removeCondition(table, view.id, path));
            }
          : undefined
      }
      adds={
        <>
          <button
            class="lnk"
            data-add="condition"
            data-into={key}
            onClick={event => {
              menuUnder(
                shown.host,
                event.currentTarget,
                propertiesAs(doc.properties, property => {
                  act(table =>
                    addCondition(table, view.id, path, {
                      property: property.id,
                      operator: nth(comparisonsOf(property.type), 0),
                    }),
                  );
                }),
              );
            }}
          >
            {ico('plus')}
            Condition
          </button>
          {path.length < 2 ? (
            <button
              class="lnk"
              data-add="group"
              data-into={key}
              onClick={() => {
                act(table => addFilterGroup(table, view.id, path));
              }}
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
export const Sorts = (props: Of): VNode => {
  const { act, sorts, unsorted, shown, doc, view } = useSorts(props);

  return (
    <div class="km-list">
      {sorts.map((sort, i) => {
        const property = doc.properties.find(one => one.id === sort.property);
        return (
          <div key={i} class="fb-line km-sort" data-key={i} data-sort={i}>
            <Handle
              host={shown.host}
              done={after => {
                act(table => moveSort(table, view.id, i, after === undefined ? undefined : Number(after)));
              }}
              lines={() => [
                {
                  label: 'Move up',
                  disabled: i === 0,
                  action: () => {
                    act(table => moveSort(table, view.id, i, i < 2 ? undefined : i - 2));
                  },
                },
                {
                  label: 'Move down',
                  disabled: i === sorts.length - 1,
                  action: () => {
                    act(table => moveSort(table, view.id, i, i + 1));
                  },
                },
                '-',
                {
                  label: 'Remove',
                  action: () => {
                    act(table => removeSort(table, view.id, i));
                  },
                },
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
            <Dropdown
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
            </Dropdown>
            <span class="sp"></span>
            <button
              class="ib"
              title="Remove this sort"
              data-drop={i}
              onClick={() => {
                act(table => removeSort(table, view.id, i));
              }}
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
          onClick={event => {
            menuUnder(
              shown.host,
              event.currentTarget,
              propertiesAs(unsorted, property => {
                act(table => addSort(table, view.id, property.id));
              }),
            );
          }}
        >
          {ico('plus')}
          Sort
        </button>
      </div>
    </div>
  );
};

/* what a group is called: an option as its tag, the rows without a value by what they have none of */
export const GroupLabel = ({ group, by }: { group: TableGroup; by: Property | undefined }): VNode =>
  group.tag ? (
    <span class={'pill c-' + (group.colour && COLOURS.includes(group.colour) ? group.colour : 'muted')}>
      {group.label}
    </span>
  ) : group.key === NO_VALUE && !group.label ? (
    <span class="km-none">No {by?.name ?? 'value'}</span>
  ) : (
    <span class="km-label">{group.label}</span>
  );

/* The editor of the grouping of a view: the property it is grouped by, whether the groups without rows are hidden,
   the groups in their order, each with a tick that shows it, dragged to another place or moved by its menu, and what
   shows every hidden group again. */
export const Groups = (props: Of & { groups: readonly TableGroup[] | undefined }): VNode => {
  const { act, of, by, keys, shown, doc, view, groups } = useGroups(props);

  return (
    <div class="km-list">
      <label class="fb-line">
        <span>Group by</span>
        <Dropdown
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
        </Dropdown>
      </label>
      {groups ? (
        <>
          <label class="fb-line">
            <input
              type="checkbox"
              id="km-hide-empty"
              checked={!!view.hideEmptyGroups}
              onChange={() => {
                act(table => hideEmptyGroups(table, view.id, !view.hideEmptyGroups));
              }}
            />
            <span>Hide empty groups</span>
          </label>
          {groups.map(group => {
            const [up, down] = [moveAmong(of, groups, group, false), moveAmong(of, groups, group, true)];
            return (
              <div key={group.key} class="fb-line km-grp" data-key={group.key}>
                <Handle
                  host={shown.host}
                  done={after => {
                    act(table => moveGroup(table, view.id, group.key, keys, after));
                  }}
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
                  onChange={() => {
                    act(table => (group.hidden ? unsetGroup : setGroup)(table, view.id, 'hiddenGroups', group.key));
                  }}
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
              onClick={() => {
                act(table => {
                  let outcome: Outcome = {};
                  for (const key of view.hiddenGroups ?? []) {
                    outcome = unsetGroup(table, view.id, 'hiddenGroups', key);
                  }
                  return outcome;
                });
              }}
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

/* The popup an editor of the view opens in, as Notion opens them: under what opened it (from, a selector in the
   table; the settings button where that is gone), kept inside the window and placed again as the window or the table
   scrolls. Escape closes it, and so does a click outside it that is not on a menu or a dialog it raised, once that click
   has done what it does there. */
export const EditorPopup = (props: { from: string; close: () => void; children: VNode }): VNode => {
  const { box, children } = useEditorPopup(props);

  return (
    <div class="km-popup" ref={box}>
      {children}
    </div>
  );
};
