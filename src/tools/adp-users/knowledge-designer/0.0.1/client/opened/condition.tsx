/* The tabs of the views, the bar of a view and one condition of its filter. */
import { momentField } from '../sheet/cells/moments';
import { type Of, type TableShown, dragAmong, menuUnder, signOf, typedIn, wasDragged } from '../parts';
import type { Doc } from './relations';
import type { VNode } from 'preact';
import { useCondition, useItems, useTabs } from '../opened';
import { Dropdown, type DeepReadonly, Tab, TabStrip } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import {
  type Outcome,
  addCondition,
  conditionAt,
  moveView,
  removeCondition,
  removeSort,
  setCondition,
} from '../../format/operations/views-and-filters';
import { COMPARES, type Editing, GONE_PROPERTY, TITLE_STAYS, comparedOf, saysOf } from './drawn-table';
import type { KnowledgeTableDocument, TableCondition, TableOperator } from '../../document';
import { ConditionLine, FilterItem } from '../../../../../libraries/library-filter-bar/0.0.1/client/public';
import { setColumn } from '../../format/operations/groups-and-columns';
import { nth } from '../../../../../../core/platform/present';
import { held } from '../../format/query/values';
import { comparesNothing, comparisonsOf } from '../../format/query/rows';

/* The tabs of the views, which end in the button that adds one. A press on the tab of another view shows that view,
   and a press on the tab of the view that shows opens its menu; a tab is dragged to another place among the tabs, and
   its menu moves it too. A view is named in its tab. */
export const Tabs = (props: { shown: TableShown; doc: Doc; naming: string; name: (view: string) => void }): VNode => {
  const { picked, pick, locked, act, show, add, tabOf, lines, named, shown, doc, naming } = useTabs(props);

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
                  if (event.key !== 'Enter' && event.key !== 'Escape') {
                    return;
                  }
                  event.stopPropagation();
                  named(one.id, event.currentTarget, event.key === 'Enter');
                }}
                onBlur={event => {
                  named(one.id, event.currentTarget, true);
                }}
              />
            </span>
          ) : (
            <Tab
              key={one.id}
              on={i === shown.view}
              class={'km-view' + (picked === `v.${i}` ? ' pk' : '')}
              data-el={`v.${i}`}
              data-key={one.id}
              onPointerDown={event => {
                if (!locked) {
                  dragAmong(event, event.currentTarget, true, after => {
                    act(table => moveView(table, one.id, after), tabOf(one.id));
                  });
                }
              }}
              choose={event => {
                if (wasDragged()) {
                  return;
                }
                if (i !== shown.view) {
                  show(one.id);
                  return;
                }
                const tab = event.currentTarget;
                if (picked !== `v.${i}`) {
                  pick(`v.${i}`);
                }
                if (!locked) {
                  menuUnder(shown.host, tab, lines(one, i));
                }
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
        <button
          class="ib"
          id="km-view"
          title="Add a view"
          onClick={() => {
            add('view');
          }}
        >
          {ico('plus')}
        </button>
      )}
    </>
  );
};

/* The items of the bar: each sort of the view and each condition of its filter, in words. A press on one opens its
   editor, and its × removes it; a table that cannot be changed only says them. */
export const Items = (props: Of & { edit: (editor: Editing, from: string) => void }): VNode => {
  const { doc, view, edit, locked, act, names } = useItems(props);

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
      open={() => {
        edit(says, `.chip[data-says="${says}"][data-at="${at}"]`);
      }}
      remove={() => {
        act(remove);
      }}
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
export const Columns = ({ shown, doc, view }: Of): VNode => (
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
            onChange={() => {
              shown.act(table => setColumn(table, view.id, property.id, { visible: hidden }));
            }}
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
export const Condition = (props: Of & { at: readonly number[]; condition: DeepReadonly<TableCondition> }): VNode => {
  const presented = useCondition(props);
  if (presented.stop === 0) {
    const { key, remove } = presented;
    return (
      <ConditionLine at={key} remove={remove}>
        <span class="km-none">{GONE_PROPERTY}</span>
      </ConditionLine>
    );
  }
  const { doc, view, at, condition, act, key, property, remove, first, set, offered, choices, label } = presented;

  return (
    <ConditionLine at={key} remove={remove}>
      <Dropdown
        aria-label="Property"
        data-by={key}
        value={property.id}
        onChange={event => {
          const next = doc.properties.find(one => one.id === event.currentTarget.value);
          if (!next) {
            return;
          }
          /* another property is another condition: it is added, and this one goes */
          act(table => {
            const added = addCondition(table, view.id, at.slice(0, -1), {
              property: next.id,
              operator: nth(comparisonsOf(next.type), 0),
            });
            return added.refused ? added : removeCondition(table, view.id, at);
          });
        }}
      >
        {doc.properties.map(one => (
          <option value={one.id}>{one.name}</option>
        ))}
      </Dropdown>
      <Dropdown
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
      </Dropdown>
      {comparesNothing(condition.operator) ? (
        ''
      ) : choices ? (
        <Dropdown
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
        </Dropdown>
      ) : property.type === 'number' ? (
        <input
          class="in num"
          aria-label={label}
          data-value={key}
          inputMode="decimal"
          value={first}
          onChange={event => {
            const typed = event.currentTarget.value.trim();
            if (!typed) {
              set('');
            } else if (Number.isFinite(Number(typed))) {
              set(Number(typed));
            } else {
              event.currentTarget.value = first;
            }
          }}
        />
      ) : property.type === 'date' || property.type === 'time' ? (
        <input
          class="in"
          type={property.type}
          aria-label={label}
          data-value={key}
          {...momentField(first, moment => {
            set(moment);
            return true;
          })}
        />
      ) : (
        <input
          class="in"
          aria-label={label}
          data-value={key}
          value={first}
          onChange={event => {
            set(event.currentTarget.value.trim());
          }}
        />
      )}
    </ConditionLine>
  );
};
