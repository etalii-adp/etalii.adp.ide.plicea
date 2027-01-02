/* What a Kanban board looks like: its columns and swimlanes with the cards in them, the field that searches it beside
   the breadcrumbs, and the popup an item is opened in. What is dragged flies along with the pointer, over all of
   it. A collaboration shows whom the board is shared with, and what each has selected in their color. */
import type { VNode } from 'preact';
import { PresenceRow, Side, StatusNote, SURFACE, Waiting, keyScope } from '../../../../../core/client/portal/tool/kit';
import { laneOf } from '../format/board';
import type { Drawing } from './drawing';
import { Card } from './board/card.tsx';
import { Find } from './board/find.tsx';
import { ColumnHead, Rows } from './board/rows.tsx';
import { gesturesOf } from './handling/gestures';
import { viewWith } from './opened';
import { NO_LANE } from './looks';
import { ItemPopup } from './popup/popup.tsx';
import { type BoardShown, useBoard } from './use-board';

/* what is dragged, at the pointer: the first of it, and how many go along */
const Flying = ({ of }: { of: Drawing }): VNode | null => {
  const { doc, drag } = of.state;
  if (!doc || !drag) {
    return null;
  }
  const [id] = drag.ids;
  const item = doc.items.find(one => one.id === id);
  const column = doc.columns.find(one => one.id === id);
  const lane = doc.lanes.find(one => one.id === id);
  return (
    <div class="kb-flying" style={`left:${drag.at.x}px;top:${drag.at.y}px;width:${drag.width}px`} aria-hidden="true">
      {item ? <Card of={of} item={item} flies /> : ''}
      {column ? <ColumnHead of={of} column={column} flies /> : ''}
      {lane ? <div class="kb-lane flies">{lane.name}</div> : ''}
      {drag.ids.length > 1 ? <b class="kb-many">{drag.ids.length}</b> : ''}
    </div>
  );
};

export const Kanban = (shown: BoardShown): VNode => {
  const state = useBoard(shown);
  const gestures = gesturesOf(shown, state);
  const of: Drawing = { shown, state, gestures };
  const { doc, words, items, folded, shared, target } = state;
  if (!doc) {
    return <Waiting />;
  }
  const opened = doc.items.find(one => one.id === state.opened);
  const all = `${doc.items.length} ${doc.items.length === 1 ? 'item' : 'items'}`;
  const drawn = new Set(
    items.filter(one => !doc.lanes.length || !folded.has(laneOf(doc, one)?.id ?? NO_LANE)).map(one => one.id),
  );
  return (
    <div class="tool" ref={keyScope(gestures.keys)}>
      <StatusNote>{words.trim() ? `${items.length} of ${all}` : all}</StatusNote>
      <Side>
        <Find words={words} search={state.search} marks={state.marks} />
      </Side>
      <div class="tbody kb-body">
        <div
          class={`kb-room${target ? ' dropping' : ''}${shown.locked ? ' locked' : ''}`}
          ref={state.plane}
          role={SURFACE}
          tabIndex={-1}
          onPointerDown={gestures.ground}
          onDblClick={gestures.twice}
          onContextMenu={gestures.menu}
        >
          {doc.columns.length ? (
            <Rows of={of} />
          ) : (
            <p class="hint">This board is empty. Drag a Column or an Item here from the Toolbox.</p>
          )}
          {/* what is not in view, for a link that leads to it (use-board.ts) */}
          <div hidden>{doc.items.map(one => (drawn.has(one.id) ? null : <i key={one.id} data-item={one.id} />))}</div>
        </div>
        {shared ? <PresenceRow presence={shared} /> : null}
      </div>
      <Flying of={of} />
      {opened ? <ItemPopup key={opened.id} of={of} item={opened} /> : ''}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Kanban });
