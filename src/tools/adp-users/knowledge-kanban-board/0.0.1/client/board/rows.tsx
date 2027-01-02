/* The columns and the swimlanes of a board: the heads of the columns, which stay in view, and under them a row for each
   swimlane with a place in every column. A line, and the place it is in, show where what is dragged goes. */
import type { VNode } from 'preact';
import { NameField } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { ItemLabel } from '../../../../../ide/ide-links/0.0.1/client/public';
import { type Column, type Lane, type Row, countIn, isOver } from '../../format/board';
import { addItem } from '../../format/operations';
import { type Drawing, cssOf } from '../drawing';
import { NO_LANE } from '../looks';
import { Card } from './card.tsx';

/* the name of a column or a swimlane, or the field it is typed in */
const Name = ({ of: { shown, state, gestures }, one }: { of: Drawing; one: Column | Lane }): VNode =>
  state.renaming === one.id ? (
    <NameField naming={state} element={one.id} name={one.name} typed={gestures.typed} look="kb-edit in" />
  ) : (
    <span class="kb-name" title={one.name}>
      <ItemLabel host={shown.host} item={shown.item} linkKey={one.id} name={one.name} />
    </span>
  );
/* what a head is drawn with: selected, dragged, or before which what is dragged goes */
const looksOf = ({ state }: Drawing, id: string, look: string): string =>
  [
    look,
    state.selecting.on(id) ? 'on' : '',
    state.drag?.ids.includes(id) ? 'dragged' : '',
    state.theirs.has(id) ? 'theirs' : '',
    state.findingOf.has(id) ? 'wrong' : '',
  ]
    .filter(Boolean)
    .join(' ');
const styleOf = ({ state }: Drawing, { id, color }: Column | Lane): string => {
  const who = state.theirs.get(id);
  return `--c:${cssOf(color)}${who ? `;--av:${who}` : ''}`;
};

export const ColumnHead = ({ of, column, flies }: { of: Drawing; column: Column; flies?: boolean }): VNode => {
  const { shown, state, gestures } = of;
  const { doc, words, items, run } = state;
  const all = doc ? countIn(doc, column.id) : 0;
  const found = words.trim() && doc ? countIn({ ...doc, items }, column.id) : undefined;
  const over = doc ? isOver(doc, column) : false;
  return (
    <div
      class={flies ? 'kb-head flies' : looksOf(of, column.id, 'kb-head')}
      style={styleOf(of, column)}
      {...(flies ? {} : { 'data-el': column.id, 'data-item': column.id, 'data-head': column.id })}
      onPointerDown={event => {
        gestures.press(event, column.id);
      }}
    >
      <i class="kb-dot" />
      <Name of={of} one={column} />
      <span
        class={`kb-count${over ? ' over' : ''}`}
        title={column.limit ? `${all} items, and ${column.limit} at most` : `${all} items`}
      >
        {found === undefined ? '' : `${found} of `}
        {column.limit ? `${all}/${column.limit}` : all}
      </span>
      <span class="sp" />
      {shown.locked ? (
        ''
      ) : (
        <button
          type="button"
          class="ib"
          title={`Add an item to ${column.name}`}
          aria-label={`Add an item to ${column.name}`}
          onClick={() => {
            run(d => addItem(d, {}, { column: column.id }), true);
          }}
        >
          {ico('plus')}
        </button>
      )}
    </div>
  );
};

const LaneHead = ({ of, row, shut }: { of: Drawing; row: Row; shut: boolean }): VNode => {
  const { state, gestures } = of;
  const { lane, items } = row;
  return (
    <div
      class={lane ? looksOf(of, lane.id, 'kb-lane') : 'kb-lane none'}
      style={lane ? styleOf(of, lane) : ''}
      {...(lane ? { 'data-el': lane.id, 'data-item': lane.id } : {})}
      onPointerDown={event => {
        if (lane) {
          gestures.press(event, lane.id);
        }
      }}
    >
      <button
        type="button"
        class="ib"
        aria-expanded={!shut}
        aria-label={`${shut ? 'Unfold' : 'Fold'} ${lane?.name ?? 'what is in no swimlane'}`}
        title={shut ? 'Unfold' : 'Fold'}
        onClick={() => {
          state.folded.fold(lane?.id ?? NO_LANE, !shut);
        }}
      >
        {ico('chev', shut ? '' : 'kb-open')}
      </button>
      {lane ? <Name of={of} one={lane} /> : <span class="kb-name">No swimlane</span>}
      <span class="kb-count">{items.length}</span>
    </div>
  );
};

/* a line that says what is dragged comes here */
const Line = (): VNode => <div class="kb-drop" aria-hidden="true" />;

const Cell = ({ of, column, lane }: { of: Drawing; column: Column; lane: string | undefined }): VNode => {
  const { target, at } = of.state;
  const held = at(column.id, lane);
  const place = target?.sort === 'item' ? target.place : undefined;
  const here = place?.column === column.id && place.lane === lane;
  const before = here && held.some(one => one.id === place.before) ? place.before : undefined;
  return (
    <div class={`kb-cell${here ? ' here' : ''}`} data-column={column.id} data-lane={lane ?? ''}>
      {held.map(item => (
        <div class="kb-slot" key={item.id}>
          {here && before === item.id ? <Line /> : ''}
          <Card of={of} item={item} />
        </div>
      ))}
      {here && before === undefined ? (
        <div class="kb-slot last">
          <Line />
        </div>
      ) : (
        ''
      )}
    </div>
  );
};

export const Rows = ({ of }: { of: Drawing }): VNode => {
  const { doc, rows, folded, target } = of.state;
  const columns = doc?.columns ?? [];
  const lanes = !!doc?.lanes.length;
  const [column, lane] = (['column', 'lane'] as const).map(sort => (target?.sort === sort ? target : undefined));
  const isBefore = (to: typeof column, id: string | undefined): boolean => !!to && 'before' in to && to.before === id;
  return (
    <div class="kb-board" style={`--n:${columns.length}`}>
      <div class="kb-heads kb-grid">
        {columns.map((one, at) => (
          <div
            key={one.id}
            class={`kb-at${isBefore(column, one.id) ? ' before' : ''}${at === columns.length - 1 && isBefore(column, undefined) ? ' after' : ''}`}
          >
            <ColumnHead of={of} column={one} />
          </div>
        ))}
      </div>
      {rows.map((row, at) => {
        const shut = lanes && folded.has(row.lane?.id ?? NO_LANE);
        const last = at === rows.length - 1 || (row.lane !== undefined && rows[at + 1]?.lane === undefined);
        const where = !row.lane
          ? !lanes && isBefore(lane, undefined)
            ? ' before'
            : ''
          : isBefore(lane, row.lane.id)
            ? ' before'
            : last && isBefore(lane, undefined)
              ? ' after'
              : '';
        return (
          <section
            key={row.lane?.id ?? NO_LANE}
            class={`kb-row${shut ? ' shut' : ''}${where}`}
            data-row={row.lane?.id ?? ''}
          >
            {lanes ? <LaneHead of={of} row={row} shut={shut} /> : ''}
            {shut ? (
              ''
            ) : (
              <div class="kb-cells kb-grid">
                {columns.map(one => (
                  <Cell key={one.id} of={of} column={one} lane={row.lane?.id} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
