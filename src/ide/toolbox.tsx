/* What the Toolbox tool window looks like: what the document area shows, and under it what can be added there, group by group. */
import type { VNode } from 'preact';
import { ico } from '../common/icons.tsx';

/* something that can be added: an icon in a colour, or with square a small square of that colour, as the steps of a diagram have */
export interface ToolboxEntry {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly colour?: string;
  readonly square?: boolean;
}
export interface ToolboxGroup {
  readonly title: string;
  readonly entries: readonly ToolboxEntry[];
}
/* what the Toolbox shows: what it adds to, by its icon, its name and the word for how it shows; locked says why nothing can be added, and how says how adding goes */
export interface ToolboxView {
  readonly icon: string;
  readonly colour: string;
  readonly name: string;
  readonly what: string;
  readonly groups: readonly ToolboxGroup[];
  readonly locked: string;
  readonly how: string;
}

const Sign = ({ entry: e }: { entry: ToolboxEntry }): VNode =>
  e.square || !e.icon ? (
    <span class={'sq c-' + (e.colour ?? 'muted')}></span>
  ) : (
    ico(e.icon, 'c-' + (e.colour ?? 'muted'))
  );

/* press gets the pointer that went down on an entry, to drag it by; add gets the entry that was double-clicked, or chosen with Enter; dragged is the entry that is being dragged */
export const Toolbox = ({
  view: v,
  dragged,
  press,
  add,
}: {
  view: ToolboxView | null;
  dragged: string | null;
  press: (e: PointerEvent, entry: string) => void;
  add: (entry: string) => void;
}): VNode =>
  v ? (
    <>
      <div class="tx-for">
        {ico(v.icon, 'c-' + v.colour)}
        <b>{v.name}</b>
        <small>{v.what}</small>
      </div>
      <div class="tx" id="toolbox">
        {v.locked ? (
          <div class="tx-lock">
            {ico('lock')}
            {v.locked}
          </div>
        ) : (
          ''
        )}
        {v.groups
          .filter(g => g.entries.length)
          .map(g => (
            <>
              <div class="tx-g">{g.title}</div>
              {g.entries.map(e => (
                <button
                  key={e.id}
                  class={'tx-e' + (dragged === e.id ? ' drag' : '')}
                  data-entry={e.id}
                  disabled={!!v.locked}
                  title={v.locked || v.how}
                  onPointerDown={ev => press(ev, e.id)}
                  onDblClick={() => add(e.id)}
                  onKeyDown={ev => {
                    if (ev.key === 'Enter') {
                      ev.preventDefault();
                      add(e.id);
                    }
                  }}
                >
                  <Sign entry={e} />
                  <span>{e.label}</span>
                </button>
              ))}
            </>
          ))}
        {v.groups.some(g => g.entries.length) ? (
          v.locked ? (
            ''
          ) : (
            <div class="tx-note">{v.how}</div>
          )
        ) : (
          <div class="tx-note">{`Nothing can be added to ${v.name} here.`}</div>
        )}
      </div>
    </>
  ) : (
    <div class="tx" id="toolbox">
      <div class="tx-note">Nothing is open.</div>
    </div>
  );

/* what is dragged from the Toolbox, as it follows the pointer; taken says that it is over a place that takes it */
export const Ghost = ({ entry, taken, x, y }: { entry: ToolboxEntry; taken: boolean; x: number; y: number }): VNode => (
  <div class={'tx-ghost' + (taken ? '' : ' no')} style={`left:${x}px;top:${y}px`} aria-hidden="true">
    <Sign entry={entry} />
    <span>{entry.label}</span>
  </div>
);
