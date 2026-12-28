/* The fields of a request that are lists: headers, parameters and messages. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { laidOut, useTyped } from './use-typed';
import { type ClientPage, VARIABLES } from './page';
import { InfinitySpark, Search } from '../../../../../core/client/common/tool/kit';
import { MESSAGE_FORMS, type Message, type Pair } from '../document';

/* a button that shows its icon alone, and says what it does */
export const Act = ({
  icon,
  says,
  off,
  act,
}: {
  icon: string;
  says: string;
  off?: boolean;
  act: () => void;
}): VNode => (
  <button type="button" class="ib" title={says} aria-label={says} disabled={off} onClick={act}>
    {ico(icon)}
  </button>
);
export const Line = ({
  value,
  commit,
  label,
  hint,
  locked,
  secret,
  number,
  among,
  entered,
}: {
  value: string;
  commit: (value: string) => void;
  label: string;
  hint?: string | undefined;
  locked: boolean;
  secret?: boolean;
  number?: { least?: number; most?: number };
  /* the list of what it may hold, by its id, and what is done when a person goes to it */
  among?: string;
  entered?: () => void;
}): VNode => {
  const typed = useTyped(value, commit);
  const same = {
    class: 'in nc-line',
    'aria-label': label,
    placeholder: hint,
    autocomplete: 'off',
    spellcheck: false,
    disabled: locked,
    ...typed,
  } as const;
  return secret ? (
    <input type="password" {...same} />
  ) : number ? (
    <input type="number" step="any" min={number.least} max={number.most} {...same} />
  ) : (
    <input type="text" list={among} onFocus={entered} {...same} />
  );
};
export const Long = ({
  value,
  commit,
  label,
  hint,
  locked,
}: {
  value: string;
  commit: (value: string) => void;
  label: string;
  hint?: string | undefined;
  locked: boolean;
}): VNode => (
  <textarea
    class="in nc-long"
    aria-label={label}
    placeholder={hint}
    spellcheck={false}
    disabled={locked}
    {...useTyped(value, commit)}
  />
);
export const Choose = <T extends string>({
  value,
  among,
  choose,
  label,
  locked,
}: {
  value: T;
  among: ReadonlyArray<{ readonly value: T; readonly label: string }>;
  choose: (value: T) => void;
  label: string;
  locked: boolean;
}): VNode => (
  <select
    class="in"
    aria-label={label}
    title={label}
    value={value}
    disabled={locked}
    onChange={event => {
      choose(event.currentTarget.value as T);
    }}
  >
    {among.map(one => (
      <option key={one.value} value={one.value}>
        {one.label}
      </option>
    ))}
  </select>
);

/* the requests, each with how its last answer came out, and the variables under them */
export const List = ({ p }: { p: ClientPage }): VNode => (
  <div class="nc-list">
    <div class="nc-tools" role="toolbar" aria-label="Requests">
      <Act icon="plus" says="Add a request" off={p.locked} act={p.add} />
      <Act icon="play" says="Send all requests, one after the other" off={!p.doc.requests.length} act={p.sendAll} />
      <Search value={p.find} find={p.setFind} label="Search requests" />
    </div>
    <div class="nc-rows" role="list" aria-label="Requests">
      {p.requests.map(one => {
        const brief = p.briefOf(one.id);
        return (
          <div key={one.id} role="listitem">
            <button
              type="button"
              class={'nc-row' + (one.id === p.picked ? ' on' : '')}
              aria-current={one.id === p.picked}
              title={p.protocol.address(one)}
              onClick={() => {
                p.pick(one.id);
              }}
              onContextMenu={event => {
                p.menu(event, one.id);
              }}
            >
              <span class="nc-badge">{p.protocol.badge(one)}</span>
              <span class="nc-name">{one.name}</span>
              {p.isSending(one.id) ? (
                <InfinitySpark size={16} />
              ) : brief ? (
                <span class="nc-mark" title={brief.valid ? `Valid: ${brief.status}` : brief.wrong.join('\n')}>
                  {ico(brief.valid ? 'check' : 'x', brief.valid ? 'c-green' : 'c-red')}
                </span>
              ) : null}
            </button>
          </div>
        );
      })}
      {p.requests.length ? null : (
        <p class="nc-none">{p.doc.requests.length ? 'No request matches.' : 'No requests yet: press the plus.'}</p>
      )}
    </div>
    <button
      type="button"
      class={'nc-row nc-variables' + (p.picked === VARIABLES ? ' on' : '')}
      aria-current={p.picked === VARIABLES}
      onClick={() => {
        p.pick(VARIABLES);
      }}
    >
      {ico('braces')}
      <span class="nc-name">Variables</span>
      <span class="nc-count">{p.doc.variables?.length ?? 0}</span>
    </button>
  </div>
);

/* names with their values, the last row of which adds one */
export const Pairs = ({
  value,
  commit,
  label,
  locked,
}: {
  value: readonly Pair[];
  commit: (by: (now: readonly Pair[]) => Pair[]) => void;
  label: string;
  locked: boolean;
}): VNode => {
  const set = (at: number, change: Partial<Pair>): void => {
    commit(now =>
      at < now.length
        ? now.map((one, other) => (other === at ? { ...one, ...change } : one))
        : [...now, { name: '', value: '', ...change }],
    );
  };
  return (
    <div class="nc-grid nc-pairs" role="group" aria-label={label}>
      {[...value, ...(locked ? [] : [{ name: '', value: '' }])].map((one, at) => (
        <div key={at} class="nc-grid-row">
          <input
            type="checkbox"
            title="Whether it is sent"
            aria-label={`Send ${one.name || 'it'}`}
            checked={!one.off && at < value.length}
            disabled={locked || at === value.length}
            onChange={event => {
              set(at, { off: event.currentTarget.checked ? undefined : true });
            }}
          />
          <Line
            value={one.name}
            label="Name"
            hint={at === value.length ? 'Name' : ''}
            locked={locked}
            commit={name => {
              set(at, { name });
            }}
          />
          <Line
            value={one.value}
            label="Value"
            hint={at === value.length ? 'Value' : ''}
            locked={locked}
            commit={text => {
              set(at, { value: text });
            }}
          />
          {at < value.length ? (
            <Act
              icon="trash"
              says={`Remove ${one.name || 'it'}`}
              off={locked}
              act={() => {
                commit(now => now.filter((_, other) => other !== at));
              }}
            />
          ) : (
            <span />
          )}
        </div>
      ))}
    </div>
  );
};
export const FORMS = MESSAGE_FORMS.map(form => ({
  value: form,
  label: { text: 'Text', hex: 'Hex', base64: 'Base64' }[form],
}));
/* the messages that are sent, in their order */
export const Messages = ({
  value,
  commit,
  locked,
  plain,
}: {
  value: readonly Message[];
  commit: (by: (now: readonly Message[]) => Message[]) => void;
  locked: boolean;
  plain?: boolean | undefined;
}): VNode => (
  <div class="nc-messages">
    {value.map((one, at) => (
      <div key={at} class="nc-message">
        <Long
          value={one.value}
          label={`Message ${at + 1}`}
          hint="What is sent"
          locked={locked}
          commit={text => {
            commit(now => now.map((each, other) => (other === at ? { ...each, value: text } : each)));
          }}
        />
        {plain ? (
          <Act
            icon="braces"
            says="Format JSON"
            off={locked}
            act={() => {
              commit(now => now.map((each, other) => (other === at ? { ...each, value: laidOut(each.value) } : each)));
            }}
          />
        ) : (
          <Choose
            value={one.as ?? 'text'}
            among={FORMS}
            label="How it is written"
            locked={locked}
            choose={as => {
              commit(now => now.map((each, other) => (other === at ? { ...each, as } : each)));
            }}
          />
        )}
        <Act
          icon="trash"
          says={`Remove message ${at + 1}`}
          off={locked}
          act={() => {
            commit(now => now.filter((_, other) => other !== at));
          }}
        />
      </div>
    ))}
    <button
      type="button"
      class="btn"
      disabled={locked}
      onClick={() => {
        commit(now => [...now, { value: '' }]);
      }}
    >
      {ico('plus')}
      Add Message
    </button>
  </div>
);
