/* The menu of a column of a knowledge table. */
import { type Of, TYPES } from '../../parts';
import { type Property, viewIn, CHANGED_TO, selects } from '../columns';
import type { MenuEntry } from '../../../../../../../core/client/portal/tool/kit';
import { addSort, setSortDirection, addCondition } from '../../../format/operations/views-and-filters';
import { deleteProperty, duplicateProperty } from '../../../format/operations/properties';
import { changePropertyType } from '../../../format/operations/property-types';
import { nth } from '../../../../../../../core/platform/present';
import {
  ungroup,
  groupBy,
  setColumn,
  unfreeze,
  freeze,
  moveColumn,
} from '../../../format/operations/groups-and-columns';
import { setParentRelation } from '../../../format/operations';
import { h } from 'preact';
import { askRelation, askRollup, askProperty } from './asking';
import { comparisonsOf } from '../../../format/query/rows';
import { groupable } from '../../../format/query/groups';

/* The menu of a column: what changes the property, what the view does with it, how its column shows, and what is
   beside it. An entry that does not apply to the column is not offered. */
export function linesOf(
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
      label: 'Change Type',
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
      label: 'Edit Options',
      icon: 'list',
      action: () => {
        open.options(id);
      },
    },
    property.type === 'relation' && {
      label: 'Edit Relation',
      icon: 'join',
      action: () => {
        askRelation(of, property);
      },
    },
    property.type === 'rollup' && {
      label: 'Edit Rollup',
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
    property.type !== 'rollup' && { label: 'Sort Ascending', icon: 'up', action: sort('ascending') },
    property.type !== 'rollup' && { label: 'Sort Descending', icon: 'down', action: sort('descending') },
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
        label: 'Nest Rows by This',
        checked: !!property.parent,
        action: () => {
          act(table => setParentRelation(table, id, shown.item.id), mine);
        },
      },
    '-',
    !property.title && {
      label: 'Hide in View',
      icon: 'eye',
      action: () => {
        act(
          table => setColumn(table, view.id, id, { visible: false }),
          () => '',
        );
      },
    },
    {
      label: 'Wrap Text',
      checked: !!column?.wrap,
      action: () => {
        act(table => setColumn(table, view.id, id, { wrap: !column?.wrap }));
      },
    },
    view.freeze === id
      ? {
          label: 'Unfreeze Columns',
          action: () => {
            act(table => unfreeze(table, view.id));
          },
        }
      : {
          label: 'Freeze Up to Column',
          action: () => {
            act(table => freeze(table, view.id, id));
          },
        },
    '-',
    {
      label: 'Move Left',
      disabled: at === 0,
      action: () => {
        act(table => moveColumn(table, view.id, id, properties[at - 2]?.id), mine);
      },
    },
    {
      label: 'Move Right',
      disabled: at === properties.length - 1,
      action: () => {
        act(table => moveColumn(table, view.id, id, properties[at + 1]?.id), mine);
      },
    },
    {
      label: 'Insert Left',
      action: () => {
        askProperty(of, at === 0 ? null : nth(properties, at - 1).id);
      },
    },
    {
      label: 'Insert Right',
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
              h('p', null, `Delete ${property.name} and its values in ${values} ${values === 1 ? 'row' : 'rows'}?`),
              'Delete',
              remove,
            )
          : remove();
      },
    },
  ];
}
