/* What the Toolbox tool window looks like: what the document area shows, and under it what can be added there, group by
   group. */
import type { VNode } from 'preact';
import { ico } from '../common/icons.tsx';

/* something that can be added: an icon in a colour, or with square a small square of that colour, as the steps of a
   diagram have */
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
/* what the Toolbox shows: what it adds to, by its icon, its name and the word for how it shows; locked says why nothing
   can be added, and how says how adding goes */
export interface ToolboxView {
  readonly icon: string;
  readonly colour: string;
  readonly name: string;
  readonly what: string;
  readonly groups: readonly ToolboxGroup[];
  readonly locked: string;
  readonly how: string;
}

const Sign = ({ entry }: { entry: ToolboxEntry }): VNode =>
  entry.square || !entry.icon ? (
    <span class={'sq c-' + (entry.colour ?? 'muted')}></span>
  ) : (
    ico(entry.icon, 'c-' + (entry.colour ?? 'muted'))
  );

/* press gets the pointer that went down on an entry, to drag it by; add gets the entry that was double-clicked, or
   chosen with Enter; dragged is the entry that is being dragged */
export const Toolbox = ({
  view,
  dragged,
  press,
  add,
}: {
  view: ToolboxView | null;
  dragged: string | null;
  press: (event: PointerEvent, entry: string) => void;
  add: (entry: string) => void;
}): VNode =>
  view ? (
    <>
      <div class="tx-for">
        {ico(view.icon, 'c-' + view.colour)}
        <b>{view.name}</b>
        <small>{view.what}</small>
      </div>
      <div class="tx" id="toolbox">
        {view.locked ? (
          <div class="tx-lock">
            {ico('lock')}
            {view.locked}
          </div>
        ) : (
          ''
        )}
        {view.groups
          .filter(group => group.entries.length)
          .map(group => (
            <>
              <div class="tx-g">{group.title}</div>
              {group.entries.map(entry => (
                <button
                  key={entry.id}
                  class={'tx-e' + (dragged === entry.id ? ' drag' : '')}
                  data-entry={entry.id}
                  disabled={!!view.locked}
                  title={view.locked || view.how}
                  onPointerDown={event => press(event, entry.id)}
                  onDblClick={() => add(entry.id)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      add(entry.id);
                    }
                  }}
                >
                  <Sign entry={entry} />
                  <span>{entry.label}</span>
                </button>
              ))}
            </>
          ))}
        {view.groups.some(group => group.entries.length) ? (
          view.locked ? (
            ''
          ) : (
            <div class="tx-note">{view.how}</div>
          )
        ) : (
          <div class="tx-note">{`Nothing can be added to ${view.name} here.`}</div>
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
