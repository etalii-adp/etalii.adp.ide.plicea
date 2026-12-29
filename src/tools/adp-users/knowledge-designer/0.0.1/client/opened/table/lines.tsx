/* What a row of a knowledge table looks like. */
import type { TableShown } from '../../parts';
import type { ComponentChildren, VNode } from 'preact';
import { pressedIn } from '../use-table';
import { keyOfRow, linkedId } from '../../../format/query/values';
import type { NestedRow } from '../../../format/query/groups';
import { setGroup, unsetGroup } from '../../../format/operations/groups-and-columns';
import { ico } from '../../../../../../ide/ide-symbols/0.0.1/client/public';
import type { Row, SheetShown } from '../drawn-table';
import { Cell } from '../../sheet/cells.tsx';
import { ItemLabel } from '../../../../../../ide/ide-links/0.0.1/client/public';
import { RowLead } from '../../sheet/rows.tsx';

/** The fold of a row that has rows under it, before its value, as far in as the row is deep. */
export function Nest({
  page,
  one,
  children,
}: {
  page: SheetShown;
  one: NestedRow;
  children: ComponentChildren;
}): VNode {
  const { locked, act, folds, fold, view } = page;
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
            if (locked) {
              fold(one.folded ? folds.filter(other => other !== mine) : [...folds, mine]);
            } else {
              act(table => (one.folded ? unsetGroup : setGroup)(table, view.id, 'collapsed', one.row.id));
            }
          }}
        >
          {ico('chev')}
        </button>
      ) : (
        <span class="km-leaf"></span>
      )}
      {children}
    </div>
  );
}

/** One row of the table, with its handle, its box and its cells. */
export function Line({
  page,
  shown,
  row,
  among,
  group,
  under,
}: {
  page: SheetShown;
  shown: TableShown;
  row: Row;
  among: readonly Row[];
  group?: string | undefined;
  under?: NestedRow;
}): VNode {
  const {
    picked,
    pick,
    locked,

    of,
    properties,

    foldIn,
    look,
    pickedBy,

    chosen,
    select,
    rowMenu,
  } = page;
  const other = pickedBy.get(`r.${row.id}`);
  return (
    <tr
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
      onClick={() => {
        if (picked !== `r.${row.id}`) {
          pick(`r.${row.id}`);
        }
      }}
      onMouseDown={pressedIn}
      onContextMenu={event => {
        rowMenu(event, row, among);
      }}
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
        const cell =
          under && property === foldIn ? (
            <Nest page={page} one={under}>
              {value}
            </Nest>
          ) : (
            value
          );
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
                  select={on => {
                    select([row.id], on);
                  }}
                />
                {cell}
              </div>
            )}
          </td>
        );
      })}
    </tr>
  );
}
