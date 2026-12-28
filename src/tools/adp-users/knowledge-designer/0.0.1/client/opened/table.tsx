/* What the sheet of a knowledge table looks like. */
import { type TableShown, menuUnder } from '../parts';
import type { VNode } from 'preact';
import { pressedIn, useTable } from './use-table';
import { type NestedRow, type TableGroup, drawnOf, keyOfRow, linkedId } from '../query';
import { setGroup, unsetGroup } from '../operations/groups-and-columns';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { EDITORS, type Row, SUMS_TALL, type SheetLine, title } from './drawn-table';
import { Cell } from '../sheet/cells.tsx';
import { ItemLabel } from '../../../../../ide/ide-links/0.0.1/client/public';
import { RowLead, Selected, Sums } from '../sheet/rows.tsx';
import { addRow } from '../operations/property-types';
import { moveAmong } from './use-editor-popup';
import { Conditions, EditorPopup, GroupLabel, Groups, Sorts } from './editors.tsx';
import { Columns, Items, Tabs } from './condition.tsx';
import { FindBox } from '../../../../../libraries/library-filter-bar/0.0.1/client/public';
import { Options } from '../sheet/columns/options.tsx';
import { Headers } from '../sheet/columns/headers.tsx';
import { PresenceRow, keyScope } from '../../../../../../core/client/portal/tool/kit';

export const Table = (shown: TableShown): VNode => {
  const presented = useTable(shown);
  if (presented.stop === 0) {
    return <div class="tool"></div>;
  }
  const {
    picked,
    pick,
    locked,
    add,
    act,
    search,
    find,
    finding,
    seek,
    edit,
    naming,
    name,
    folds,
    fold,
    renaming,
    rename,
    opt,
    from,
    fromAt,
    tick,
    sheet,
    wanted,
    adding,
    seen,
    see,
    talls,
    part,
    lineOf,
    together,
    shared,
    doc,
    view,
    of,
    properties,
    groups,
    by,
    nested,
    rows,
    foldIn,
    beside,
    look,
    pickedBy,
    options,
    open,
    editWith,
    header,
    selected,
    chosen,
    select,
    madeIn,
    rowMenu,
    keys,
    tall,
    onContextMenu,
  } = presented;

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
        {cell}
      </div>
    );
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
  };
  /* the line that adds a row: at the end of the table, and at the end of every group, where the row gets the value
     that puts it in that group */
  const adds = (group?: TableGroup): VNode => (
    <tr key={group ? `n.${group.key}` : 'n'} class="km-new" data-new={group?.key}>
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
  };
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
    <tr key={`gap.${where}`} class="km-gap" role="presentation">
      <td colSpan={properties.length} style={{ height: `${height}px` }}></td>
    </tr>
  );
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
            onClick={event => {
              menuUnder(
                shown.host,
                event.currentTarget,
                EDITORS.map(([editor, label, icon]) => ({
                  label,
                  icon,
                  checked: open === editor,
                  action: () => {
                    editWith(open === editor ? '' : editor);
                  },
                })),
              );
            }}
          >
            {ico('gear')}
          </button>
        )}
      </div>
      {open ? (
        <EditorPopup
          from={from}
          close={() => {
            editWith('');
          }}
        >
          <div
            class="km-editor fb-editor km-pop"
            data-editor={open}
            role="dialog"
            aria-label={title(open, options?.name)}
          >
            <div class="fb-line km-editor-h">
              <b>{title(open, options?.name)}</b>
              <span class="sp"></span>
              <button
                class="ib"
                id="km-editor-x"
                title="Close"
                onClick={() => {
                  editWith('');
                }}
              >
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
      {selected.length ? (
        <Selected
          of={of}
          rows={selected}
          clear={() => {
            tick([]);
          }}
        />
      ) : (
        ''
      )}
      <div
        class="scroll"
        onWheel={() => shared?.following && together?.follow(null)}
        onPointerDown={event => {
          if (shared?.following && !(event.target as Element).closest('.co-row')) {
            together?.follow(null);
          }
        }}
        onScroll={event => {
          const { scrollTop: top, clientHeight: height, scrollLeft: left } = event.currentTarget;
          if (shared) {
            together?.report({ view: { x: left, y: top, zoom: 1 } });
          }
          const next = drawnOf(talls.current, top, height);
          if (next?.first !== part.current?.first || next?.last !== part.current?.last) {
            see({ top, height });
          }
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
                filter: property => {
                  editWith('filter', header(property));
                },
              }}
              all={
                locked
                  ? undefined
                  : {
                      on: rows.length > 0 && selected.length === rows.length,
                      select: on => {
                        select(
                          rows.map(row => row.id),
                          on,
                        );
                      },
                    }
              }
            />
          </thead>
          <tbody ref={keyScope(keys)}>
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
