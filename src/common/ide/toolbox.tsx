/* What the Toolbox tool window looks like: what the document area shows, and under it the ways to work on it, where it
   has any, and what can be added there, group by group, with a field that searches it where the one that offers it
   asks for one. */
import type { VNode } from 'preact';
import { ico } from '../icons.tsx';

/* something that can be added, or a way to work: an icon in a colour, with square a small square of that colour, as
   the steps of a diagram have, or a drawing of its own, as a primitive of a drawing has; key is the key that chooses
   a way */
export interface ToolboxEntry {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly colour?: string;
  readonly square?: boolean;
  readonly drawing?: VNode;
  readonly key?: string;
  /* how a way is worked with, where its gestures are not to be seen: said with its name where the pointer rests */
  readonly hint?: string;
}
export interface ToolboxGroup {
  readonly title: string;
  readonly entries: readonly ToolboxEntry[];
  /* a group that shows folded until it is opened, as the less used ones of a large Toolbox do */
  readonly folded?: boolean;
  /* a group whose entries are two beside each other, as the ways to work are, and each on a row of its own in a
     Toolbox that is narrow */
  readonly two?: boolean;
}
/* what the Toolbox shows: what it adds to, by its icon, its name and the word for how it shows; the ways to work on
   it and the one that is chosen; locked says why nothing can be added or chosen, and how says how adding goes. search
   is what its search field says it searches, where it has one, sought what was typed there, and groups what that
   left of what can be added. */
export interface ToolboxView {
  readonly icon: string;
  readonly colour: string;
  readonly name: string;
  readonly what: string;
  readonly ways: readonly ToolboxGroup[];
  readonly chosen: string;
  readonly groups: readonly ToolboxGroup[];
  readonly locked: string;
  readonly how: string;
  readonly search: string;
  readonly sought: string;
}

const Sign = ({ entry }: { entry: ToolboxEntry }): VNode =>
  entry.drawing ? (
    <span class="tx-d">{entry.drawing}</span>
  ) : entry.square || !entry.icon ? (
    <span class={'sq c-' + (entry.colour ?? 'muted')}></span>
  ) : (
    ico(entry.icon, 'c-' + (entry.colour ?? 'muted'))
  );

/* press gets the pointer that went down on an entry, to drag it by; add gets the entry that was double-clicked, or
   chosen with Enter; dragged is the entry that is being dragged. choose gets the way that was clicked, or chosen with
   Enter or Space: a way is a button that stays pressed, is not dragged and adds nothing. seek gets what is typed in
   the search field. */
export const Toolbox = ({
  view,
  dragged,
  press,
  add,
  choose,
  seek,
  shut,
  fold,
}: {
  view: ToolboxView | null;
  dragged: string | null;
  press: (event: PointerEvent, entry: string) => void;
  add: (entry: string) => void;
  choose: (way: string) => void;
  seek: (text: string) => void;
  /* whether a group shows folded, and folding or opening it */
  shut: (group: ToolboxGroup) => boolean;
  fold: (group: ToolboxGroup) => void;
}): VNode =>
  view ? (
    <>
      <div class="tx-for">
        {ico(view.icon, 'c-' + view.colour)}
        <b>{view.name}</b>
        <small>{view.what}</small>
      </div>
      {view.search ? (
        <div class="tx-q">
          <input
            autocomplete="off"
            class="in"
            id="tx-q"
            type="search"
            value={view.sought}
            placeholder={view.search}
            aria-label={view.search}
            onInput={event => seek(event.currentTarget.value)}
          />
        </div>
      ) : null}
      <div class="tx" id="toolbox">
        {view.locked ? (
          <div class="tx-lock">
            {ico('lock')}
            {view.locked}
          </div>
        ) : (
          ''
        )}
        {view.ways
          .filter(group => group.entries.length)
          .map(group => (
            <>
              <GroupHead group={group} shut={shut(group)} fold={fold} />
              {(shut(group) ? [] : group.entries).map(entry => (
                <button
                  key={'way:' + entry.id}
                  class={'tx-e tx-w' + (view.chosen === entry.id ? ' on' : '')}
                  data-way={entry.id}
                  aria-pressed={view.chosen === entry.id}
                  disabled={!!view.locked}
                  title={
                    view.locked ||
                    (entry.key ? `${entry.label} (${entry.key})` : entry.label) + (entry.hint ? `. ${entry.hint}` : '')
                  }
                  onClick={() => choose(entry.id)}
                >
                  <Sign entry={entry} />
                  <span>{entry.label}</span>
                </button>
              ))}
            </>
          ))}
        {view.groups
          .filter(group => group.entries.length)
          .map(group => (
            <>
              <GroupHead group={group} shut={shut(group)} fold={fold} />
              {(shut(group) ? [] : group.entries).map(entry => (
                <button
                  key={entry.id}
                  class={'tx-e' + (group.two ? ' tx-2' : '') + (dragged === entry.id ? ' drag' : '')}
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
        ) : view.sought ? (
          <div class="tx-note">{`Nothing here is called "${view.sought}".`}</div>
        ) : view.ways.some(group => group.entries.length) ? (
          ''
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

/* the head of a group: its title, which folds and opens it */
const GroupHead = ({
  group,
  shut,
  fold,
}: {
  group: ToolboxGroup;
  shut: boolean;
  fold: (group: ToolboxGroup) => void;
}): VNode => (
  <button class={'tx-g' + (shut ? ' shut' : '')} aria-expanded={!shut} onClick={() => fold(group)}>
    {ico('chev')}
    {group.title}
  </button>
);

/* what is dragged from the Toolbox, as it follows the pointer; taken says that it is over a place that takes it */
export const Ghost = ({ entry, taken, x, y }: { entry: ToolboxEntry; taken: boolean; x: number; y: number }): VNode => (
  <div class={'tx-ghost' + (taken ? '' : ' no')} style={`left:${x}px;top:${y}px`} aria-hidden="true">
    <Sign entry={entry} />
    <span>{entry.label}</span>
  </div>
);
