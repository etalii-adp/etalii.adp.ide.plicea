/* The panel of descriptions at the right of a target audience personas diagram: a grid of what is described of the topic,
   the persona or the opinion that is selected, whose rows a person adds, names, orders and takes away for everything of
   that sort. It is made wider and narrower by the bar beside it, and folded into a narrow strip. */
import type { VNode } from 'preact';
import { Sash } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import type { PersonaAspect } from '../../document';
import { MANY } from '../../disk/values';
import { textOf, write } from '../../format/entries';
import type { Drawing } from '../drawing';
import { type EntryActions, type Subject, entryActions, subjectOf, useNewEntry, useWritten } from './panel';

/* what an entry is called, which is so for everything of its sort */
const EntryName = ({
  entry,
  sorts,
  actions,
  locked,
}: {
  entry: Readonly<PersonaAspect>;
  sorts: string;
  actions: EntryActions;
  locked: boolean;
}): VNode => {
  const named = useWritten(entry.name, text => (text.trim() ? actions.rename(entry.id, text) : undefined));
  return locked ? (
    <span class="v">{entry.name}</span>
  ) : (
    <textarea
      class="in"
      rows={1}
      value={named.text}
      aria-label={`Entry ${entry.name}`}
      title={`${entry.name}. Another name is for all ${sorts}`}
      onInput={event => {
        named.typing(event.currentTarget.value);
      }}
      onBlur={named.done}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          named.leave();
        }
      }}
    />
  );
};
/* what is written under it of the one that is selected */
const EntryText = ({
  of,
  subject,
  entry,
}: {
  of: Drawing;
  subject: Subject;
  entry: Readonly<PersonaAspect>;
}): VNode => {
  const { shown, drawn } = of;
  const kept = textOf(drawn.doc, subject.id, entry.id);
  const written = useWritten(kept, text =>
    shown.change(d => {
      write(d, subject.id, entry.id, text);
    }),
  );
  return shown.locked ? (
    <span class="tap-said">{kept}</span>
  ) : (
    <textarea
      class="in"
      rows={1}
      value={written.text}
      aria-label={`${entry.name} of ${subject.name}`}
      onInput={event => {
        written.typing(event.currentTarget.value);
      }}
      onBlur={written.done}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          written.leave();
        }
      }}
    />
  );
};
const Row = ({
  of,
  subject,
  entry,
  actions,
}: {
  of: Drawing;
  subject: Subject;
  entry: Readonly<PersonaAspect>;
  actions: EntryActions;
}): VNode => (
  <div
    class="pr tap-row"
    data-entry={entry.id}
    onContextMenu={event => {
      actions.menu(event, entry);
    }}
  >
    <span>
      <EntryName entry={entry} sorts={MANY[subject.sort]} actions={actions} locked={of.shown.locked} />
    </span>
    <span>
      <EntryText of={of} subject={subject} entry={entry} />
      {of.shown.locked ? (
        ''
      ) : (
        <button
          type="button"
          class="ib"
          aria-label={`Remove the entry ${entry.name}`}
          title={`Remove this entry from all ${MANY[subject.sort]}`}
          onClick={() => {
            actions.remove(entry);
          }}
        >
          {ico('x')}
        </button>
      )}
    </span>
  </div>
);
/* the last row, which adds one */
const NewEntry = ({ sorts, actions }: { sorts: string; actions: EntryActions }): VNode => {
  const { name, typing, added } = useNewEntry(actions);
  return (
    <form class="tap-new" onSubmit={added}>
      <input
        class="in"
        value={name}
        placeholder={`New entry for all ${sorts}`}
        aria-label={`New entry for all ${sorts}`}
        onInput={event => {
          typing(event.currentTarget.value);
        }}
      />
      <button type="submit" class="ib" aria-label="Add the entry" title="Add the entry" disabled={!name.trim()}>
        {ico('plus')}
      </button>
    </form>
  );
};

const Described = ({ of, subject }: { of: Drawing; subject: Subject }): VNode => {
  const actions = entryActions(of, subject.sort);
  const sorts = MANY[subject.sort];
  return (
    <>
      <div class="pg-head">
        <span class={`c-${subject.color}`}>{ico(subject.icon)}</span>
        <b title={subject.name}>{subject.name}</b>
        <small title={subject.says}>{subject.says}</small>
      </div>
      <div class="pgrid">
        {subject.entries.map(entry => (
          <Row key={`${subject.id} ${entry.id}`} of={of} subject={subject} entry={entry} actions={actions} />
        ))}
        {subject.entries.length ? (
          ''
        ) : (
          <p class="hint">
            {`Nothing describes the ${sorts} yet. Add an entry for what you need to know of each, as ${
              { topic: '"What it is for"', persona: '"Goals"', opinion: '"Why"' }[subject.sort]
            }.`}
          </p>
        )}
        {of.shown.locked ? '' : <NewEntry key={subject.sort} sorts={sorts} actions={actions} />}
      </div>
    </>
  );
};

export const Descriptions = ({ of }: { of: Drawing }): VNode => {
  const { panel, selecting } = of.state;
  if (!panel.open) {
    return (
      <aside class="tap-panel closed" aria-label="Descriptions">
        <button
          type="button"
          aria-expanded={false}
          title="Show the descriptions"
          onClick={() => {
            panel.show(true);
          }}
        >
          {ico('sidebar')}
          <span>Descriptions</span>
        </button>
      </aside>
    );
  }
  const subject = subjectOf(of);
  return (
    <>
      <Sash id="tap-sash" grab={panel.resize} />
      <aside class="tap-panel" aria-label="Descriptions" style={`width:${panel.width}px`}>
        <header>
          <b>Descriptions</b>
          <button
            type="button"
            class="ib"
            aria-label="Hide the descriptions"
            aria-expanded={true}
            title="Hide the descriptions"
            onClick={() => {
              panel.show(false);
            }}
          >
            {ico('minus')}
          </button>
        </header>
        {subject ? (
          <Described of={of} subject={subject} />
        ) : (
          <p class="hint">
            {selecting.ids.length > 1
              ? 'Several are selected. Select one to see and write what describes it.'
              : 'Select a topic, a persona or an opinion to see and write what describes it.'}
          </p>
        )}
      </aside>
    </>
  );
};
