/* What the sheet of a knowledge table looks like. */
import { type TableShown, menuUnder } from '../parts';
import type { VNode } from 'preact';
import { useTable } from './use-table';
import { drawnOf } from '../../format/query/values';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { EDITORS, SUMS_TALL, type SheetLine, title } from './drawn-table';
import { Selected, Sums } from '../sheet/rows.tsx';
import { Conditions, EditorPopup, Groups, Sorts } from './editors.tsx';
import { Columns, Items, Tabs } from './condition.tsx';
import { FindBox } from '../../../../../libraries/library-filter-bar/0.0.1/client/public';
import { Options } from '../sheet/columns/options.tsx';
import { Headers } from '../sheet/columns/headers.tsx';
import { PresenceRow, keyScope } from '../../../../../../core/client/portal/tool/kit';
import { Line } from './table/lines.tsx';
import { Adds, Gap, Heading } from './table/groups.tsx';

export const Table = (shown: TableShown): VNode => {
  const presented = useTable(shown);
  if (presented.stop === 0) {
    return <div class="tool"></div>;
  }
  const {
    locked,

    search,
    find,
    finding,
    seek,
    edit,
    naming,
    name,
    folds,

    renaming,
    rename,
    opt,
    from,
    fromAt,
    tick,
    sheet,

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

    nested,
    rows,

    beside,
    look,

    options,
    open,
    editWith,
    header,
    selected,

    select,

    keys,
    tall,
    onContextMenu,
  } = presented;

  const lines: readonly SheetLine[] = nested
    ? nested.map((one, at) => ({
        tall,
        row: one.row.id,
        /* a row that is added under one of the keys gets the parent of the row it is added under */
        draw: () => (
          <Line
            key={one.row.id}
            shown={shown}
            page={presented}
            row={one.row}
            among={beside(at)}
            group={one.under}
            under={one}
          />
        ),
      }))
    : groups
      ? groups
          .filter(group => group.shows)
          .flatMap(group => {
            const folded = locked ? folds.includes(`${view.id}/${group.key}`) : group.folded;
            return [
              {
                tall,
                draw: () => (
                  <Heading key={`g.${group.key}`} page={presented} all={groups} group={group} folded={folded} />
                ),
              },
              ...(folded
                ? []
                : [
                    ...group.rows.map(row => ({
                      tall,
                      row: row.id,
                      draw: () => (
                        <Line
                          key={`${group.key}/${row.id}`}
                          shown={shown}
                          page={presented}
                          row={row}
                          among={group.rows}
                          group={group.key}
                        />
                      ),
                    })),
                    ...(locked
                      ? []
                      : [{ tall, draw: () => <Adds key={`n.${group.key}`} page={presented} group={group} /> }]),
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
      : rows.map(row => ({
          tall,
          row: row.id,
          draw: () => <Line key={row.id} shown={shown} page={presented} row={row} among={rows} />,
        }));
  talls.current = lines.map(one => one.tall);
  lineOf.current = element => lines.findIndex(one => one.row !== undefined && `r.${one.row}` === element);
  const drawn = drawnOf(talls.current, seen.top, seen.height);
  part.current = drawn;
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
            {drawn?.before ? <Gap key="gap.before" page={presented} height={drawn.before} /> : ''}
            {(drawn ? lines.slice(drawn.first, drawn.last) : lines).map(one => one.draw())}
            {drawn?.after ? <Gap key="gap.after" page={presented} height={drawn.after} /> : ''}
          </tbody>
          <tfoot>
            {locked ? '' : <Adds key="n" page={presented} />}
            <Sums of={of} properties={properties} rows={rows} look={look} />
          </tfoot>
        </table>
      </div>
      {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
    </div>
  );
};
