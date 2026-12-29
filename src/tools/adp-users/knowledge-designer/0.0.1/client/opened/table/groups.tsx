/* What stands between the rows of a knowledge table: the headings of its groups and the lines that add a row. */
import type { SheetShown } from '../drawn-table';
import type { VNode } from 'preact';
import type { TableGroup } from '../../../format/query/groups';
import { setGroup, unsetGroup } from '../../../format/operations/groups-and-columns';
import { ico } from '../../../../../../ide/ide-symbols/0.0.1/client/public';
import { addRow } from '../../../format/operations/property-types';
import { moveAmong } from '../use-editor-popup';
import { GroupLabel } from '../editors.tsx';

/** The line that adds a row: at the end of the table, and at the end of every group, where the row gets the value
    that puts it in that group. */
export function Adds({ page, group }: { page: SheetShown; group?: TableGroup }): VNode {
  const { add, act, wanted, adding, properties, by, foldIn, madeIn } = page;
  return (
    <tr class="km-new" data-new={group?.key}>
      <td colSpan={properties.length}>
        <button
          id={group ? undefined : 'km-row'}
          class={group ? 'km-row-in' : undefined}
          onClick={() => {
            if (group && by) {
              act(
                table => addRow(table, { group: { property: by.id, key: group.key } }),
                after => {
                  if (foldIn) {
                    wanted.current = { row: madeIn(after), column: foldIn.id, edit: true };
                  }
                  return `r.${madeIn(after)}`;
                },
              );
            } else {
              adding.current = true;
              add('row');
            }
          }}
        >
          {ico('plus')}
          New
        </button>
      </td>
    </tr>
  );
}

/** The heading of a group: its fold, what it is called, how many rows it has, and what moves and hides it. What is
    folded is kept with the view, and in a table that cannot be changed with the window. */
export function Heading({
  page,
  all,
  group,
  folded,
}: {
  page: SheetShown;
  all: readonly TableGroup[];
  group: TableGroup;
  folded: boolean;
}): VNode {
  const { locked, act, folds, fold, view, of, properties, by } = page;
  const [up, down] = [moveAmong(of, all, group, false), moveAmong(of, all, group, true)];
  const mine = `${view.id}/${group.key}`;
  return (
    <tr class="km-group" data-group={group.key}>
      <td colSpan={properties.length}>
        <div class="km-group-h">
          <button
            class={'tw' + (folded ? '' : ' open')}
            title={folded ? 'Unfold this group' : 'Fold this group'}
            aria-expanded={!folded}
            onClick={() => {
              locked
                ? fold(folded ? folds.filter(one => one !== mine) : [...folds, mine])
                : act(table => (folded ? unsetGroup : setGroup)(table, view.id, 'collapsed', group.key));
            }}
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
                onClick={() => {
                  act(table => setGroup(table, view.id, 'hiddenGroups', group.key));
                }}
              >
                {ico('eye')}
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

/** What stands in the place of the lines that are not drawn, as tall as they are together. */
export function Gap({ page, height }: { page: SheetShown; height: number }): VNode {
  const { properties } = page;
  return (
    <tr class="km-gap" role="presentation">
      <td colSpan={properties.length} style={{ height: `${height}px` }}></td>
    </tr>
  );
}
