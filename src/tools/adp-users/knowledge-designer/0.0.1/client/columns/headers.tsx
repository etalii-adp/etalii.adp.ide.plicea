/* The headers of the columns of a table, with their menus. */
import { type Of, TYPES, dragAmong, menuUnder, signOf, typedIn, wasDragged } from '../parts';
import { CHANGED_TO, type Property, resize, selects, useHeaders, viewIn } from '../columns';
import type { MenuEntry } from '../../../../../../core/client/common/tool/kit';
import { addCondition, addSort, setSortDirection } from '../operations/views-and-filters';
import { deleteProperty, duplicateProperty } from '../operations/properties';
import { changePropertyType } from '../operations/property-types';
import { askProperty, askRelation, askRollup } from '../columns.tsx';
import { comparisonsOf, groupable } from '../query';
import { freeze, groupBy, moveColumn, setColumn, unfreeze, ungroup } from '../operations/groups-and-columns';
import { setParentRelation } from '../operations';
import type { VNode } from 'preact';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { nth } from '../../../../../../core/platform/present';

/* The menu of a column: what changes the property, what the view does with it, how its column shows, and what is
   beside it. An entry that does not apply to the column is not offered. */
function linesOf(
  of: Of,
  properties: readonly Property[],
  property: Property,
  open: { rename: (property: string) => void; options: (property: string) => void; filter: (property: string) => void },
): MenuEntry[] {
  const { shown, doc, view } = of;
  const { act } = shown;
  const id = property.id;
  const at = properties.indexOf(property);
  const column = view.columns?.find(one => one.property === id);
  /* the element the column is, whatever was done to it */
  const mine = (): string => `p.${id}`;
  const sort = (direction: 'ascending' | 'descending') => (): void => {
    act(table => {
      const sorts = viewIn(table, view.id)?.sorts ?? [];
      const has = sorts.findIndex(one => one.property === id);
      return has < 0 ? addSort(table, view.id, id, direction) : setSortDirection(table, view.id, has, direction);
    });
  };
  const values = doc.rows.filter(row => row.cells?.some(cell => cell.property === id)).length;
  const remove = (): void => {
    act(
      table => deleteProperty(table, id),
      () => '',
    );
  };
  return [
    {
      label: 'Rename',
      icon: 'edit',
      action: () => {
        open.rename(id);
      },
    },
    !property.title && {
      label: 'Change type',
      submenu: CHANGED_TO.map(type => ({
        label: TYPES[type].label,
        icon: TYPES[type].icon,
        checked: property.type === type,
        action: () => {
          act(table => changePropertyType(table, id, type, shown.names), mine);
        },
      })),
    },
    selects(property) && {
      label: 'Edit options',
      icon: 'list',
      action: () => {
        open.options(id);
      },
    },
    property.type === 'relation' && {
      label: 'Edit relation',
      icon: 'join',
      action: () => {
        askRelation(of, property);
      },
    },
    property.type === 'rollup' && {
      label: 'Edit rollup',
      icon: 'fetch',
      action: () => {
        askRollup(of, property);
      },
    },
    '-',
    property.type !== 'rollup' && {
      label: 'Filter',
      icon: 'filter',
      action: () => {
        act(table =>
          addCondition(table, view.id, [], { property: id, operator: nth(comparisonsOf(property.type), 0) }),
        );
        open.filter(id);
      },
    },
    property.type !== 'rollup' && { label: 'Sort ascending', icon: 'up', action: sort('ascending') },
    property.type !== 'rollup' && { label: 'Sort descending', icon: 'down', action: sort('descending') },
    groupable(property) && {
      label: 'Group',
      checked: view.groupBy === id,
      action: () => {
        act(table => (view.groupBy === id ? ungroup(table, view.id) : groupBy(table, view.id, id)));
      },
    },
    /* a relation to the table itself can say which row a row is under: a view grouped by it nests the rows */
    property.type === 'relation' &&
      (!property.target || property.target === shown.item.id) && {
        label: 'Nest rows by this',
        checked: !!property.parent,
        action: () => {
          act(table => setParentRelation(table, id, shown.item.id), mine);
        },
      },
    '-',
    !property.title && {
      label: 'Hide in view',
      icon: 'eye',
      action: () => {
        act(
          table => setColumn(table, view.id, id, { visible: false }),
          () => '',
        );
      },
    },
    {
      label: 'Wrap text',
      checked: !!column?.wrap,
      action: () => {
        act(table => setColumn(table, view.id, id, { wrap: !column?.wrap }));
      },
    },
    view.freeze === id
      ? {
          label: 'Unfreeze columns',
          action: () => {
            act(table => unfreeze(table, view.id));
          },
        }
      : {
          label: 'Freeze up to column',
          action: () => {
            act(table => freeze(table, view.id, id));
          },
        },
    '-',
    {
      label: 'Move left',
      disabled: at === 0,
      action: () => {
        act(table => moveColumn(table, view.id, id, properties[at - 2]?.id), mine);
      },
    },
    {
      label: 'Move right',
      disabled: at === properties.length - 1,
      action: () => {
        act(table => moveColumn(table, view.id, id, properties[at + 1]?.id), mine);
      },
    },
    {
      label: 'Insert left',
      action: () => {
        askProperty(of, at === 0 ? null : nth(properties, at - 1).id);
      },
    },
    {
      label: 'Insert right',
      action: () => {
        askProperty(of, id);
      },
    },
    {
      label: 'Duplicate',
      action: () => {
        act(table => {
          const copied = duplicateProperty(table, id);
          if (copied.made) {
            moveColumn(table, view.id, copied.made, id);
          }
          return copied;
        });
      },
    },
    !property.title && {
      label: 'Delete',
      action: () => {
        values
          ? shown.host.shell.dialog(
              'Delete Property',
              <p>{`Delete ${property.name} and its values in ${values} ${values === 1 ? 'row' : 'rows'}?`}</p>,
              'Delete',
              remove,
            )
          : remove();
      },
    },
  ];
}

/* The headers of the columns a view shows, which end in the button that adds a property. A press on a header opens
   the menu of its column, a header is dragged to another place among the headers, and its right border is dragged to
   make the column wider or narrower. A property is named in its header. A table that cannot be changed has the
   headers alone. */
export const Headers = (
  props: Of & {
    properties: readonly Property[];
    /* the property that is being named, if one is */
    naming: string;
    open: {
      rename: (property: string) => void;
      options: (property: string) => void;
      filter: (property: string) => void;
    };
    /* whether every row that shows is selected, and what selects them all or none; nothing in a table that cannot be
     changed */
    all?: { on: boolean; select: (on: boolean) => void } | undefined;
  },
): VNode => {
  const { picked, pick, locked, act, of, look, named, shown, view, properties, naming, open, all } = useHeaders(props);

  return (
    <tr>
      {properties.map((property, at) => {
        const { class: drawn, style } = look(property);
        /* the first header has the box that selects every row, over the boxes of the rows */
        const lead =
          all && !at ? (
            <span class="km-lead">
              <input
                type="checkbox"
                class="km-tick"
                id="km-all"
                aria-label="Select every row"
                checked={all.on}
                onClick={event => {
                  event.stopPropagation();
                }}
                onPointerDown={event => {
                  event.stopPropagation();
                }}
                onChange={event => {
                  all.select(event.currentTarget.checked);
                }}
              />
            </span>
          ) : (
            ''
          );
        const marks = {
          key: property.id,
          'data-el': `p.${property.id}`,
          'data-col': property.id,
          'data-key': property.id,
          'data-sized': drawn.includes(' sized') ? '1' : undefined,
          style,
        };
        if (naming === property.id && !locked) {
          return (
            <th {...marks} class={'on' + drawn}>
              {lead}
              {ico(signOf(property).icon)}
              <input
                class="in km-name"
                aria-label="Name of the property"
                ref={typedIn(property.name)}
                onKeyDown={event => {
                  if (event.key !== 'Enter' && event.key !== 'Escape') {
                    return;
                  }
                  event.stopPropagation();
                  named(property.id, event.currentTarget, event.key === 'Enter');
                }}
                onBlur={event => {
                  named(property.id, event.currentTarget, true);
                }}
              />
            </th>
          );
        }
        return (
          <th
            {...marks}
            class={'clk' + (picked === `p.${property.id}` ? ' on' : '') + drawn}
            title={`${property.name}: ${signOf(property).label}`}
            onPointerDown={event => {
              if (!locked) {
                dragAmong(event, event.currentTarget, true, after => {
                  act(
                    table => moveColumn(table, view.id, property.id, after),
                    () => `p.${property.id}`,
                  );
                });
              }
            }}
            onClick={event => {
              if (wasDragged()) {
                return;
              }
              const head = event.currentTarget;
              if (picked !== `p.${property.id}`) {
                pick(`p.${property.id}`);
              }
              if (!locked) {
                menuUnder(shown.host, head, linesOf(of, properties, property, open));
              }
            }}
          >
            {lead}
            {ico(signOf(property).icon)}
            {property.name}
            {locked ? (
              ''
            ) : (
              <span
                class="km-size"
                aria-hidden="true"
                title="Drag to make the column wider or narrower"
                onPointerDown={event => {
                  resize(event, of, property.id);
                }}
                onClick={event => {
                  event.stopPropagation();
                }}
              ></span>
            )}
          </th>
        );
      })}
      {locked ? (
        ''
      ) : (
        <th class="km-add">
          <button
            class="ib"
            id="km-property"
            title="Add a property"
            onClick={() => {
              askProperty(of, undefined);
            }}
          >
            {ico('plus')}
          </button>
        </th>
      )}
    </tr>
  );
};
