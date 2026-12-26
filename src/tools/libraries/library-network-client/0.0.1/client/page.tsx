/* What the page of a network client looks like (page.ts works out everything it draws): the list of requests at the left,
   the request that is chosen with its address and Send over its tabs, and its answer below or beside it. */
import { perhaps } from '../../../../../core/platform/present';
import type { ComponentChildren, VNode } from 'preact';
import {
  InfinitySpark,
  Sash,
  Search,
  Tab,
  TabCount,
  TabStrip,
  useFollowEnd,
} from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { Answer, Body, Said } from '../model/answer';
import { dumped, fromBase64, sizeSaid, timeSaid } from '../model/bytes';
import { MESSAGE_FORMS, type Message, type MessageForm, type NetRequest, type Pair, type Rule } from '../document';
import {
  ALONE,
  AT,
  COMPARISONS,
  counts,
  NAMES_OF_COMPARISONS,
  NAMES_OF_MEASURES,
  valueOf,
  type Field,
} from '../model/protocol';
import {
  CHECKS,
  countOn,
  laidOut,
  NOTES,
  pieces,
  useClient,
  useMessage,
  useTyped,
  VARIABLES,
  viewWith,
  type ClientPage,
  type ClientShown,
} from './page';
import { asText } from '../../../../../core/platform/as-text';

/* a button that shows its icon alone, and says what it does */
const Act = ({ icon, says, off, act }: { icon: string; says: string; off?: boolean; act: () => void }): VNode => (
  <button type="button" class="ib" title={says} aria-label={says} disabled={off} onClick={act}>
    {ico(icon)}
  </button>
);
const Line = ({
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
  hint?: string;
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
const Long = ({
  value,
  commit,
  label,
  hint,
  locked,
}: {
  value: string;
  commit: (value: string) => void;
  label: string;
  hint?: string;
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
const Choose = <T extends string>({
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
const List = ({ p }: { p: ClientPage }): VNode => (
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
const Pairs = ({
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
const FORMS = MESSAGE_FORMS.map(form => ({ value: form, label: { text: 'Text', hex: 'Hex', base64: 'Base64' }[form] }));
/* the messages that are sent, in their order */
const Messages = ({
  value,
  commit,
  locked,
  plain,
}: {
  value: readonly Message[];
  commit: (by: (now: readonly Message[]) => Message[]) => void;
  locked: boolean;
  plain?: boolean;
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

/* a field of the request, as what it holds asks for */
const Edit = ({ p, field, request }: { p: ClientPage; field: Field; request: NetRequest }): VNode => {
  const value = valueOf(field, request);
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const commit = (next: unknown): void => {
    p.set(field, next);
  };
  const commitList = <T,>(by: (now: readonly T[]) => T[]): void => {
    p.setList(field, by);
  };
  switch (field.form) {
    case 'choice':
      return <Choose value={text} among={field.choices ?? []} choose={commit} label={field.label} locked={p.locked} />;
    case 'flag':
      return (
        <input
          type="checkbox"
          aria-label={field.label}
          checked={value === true}
          disabled={p.locked}
          onChange={event => {
            /* what holds anyway is left out of the file, so only the other one is said */
            commit(event.currentTarget.checked);
          }}
        />
      );
    case 'number':
      return (
        <Line
          value={text}
          label={field.label}
          number={field}
          locked={p.locked}
          commit={typed => {
            commit(typed.trim() ? Number(typed) : undefined);
          }}
        />
      );
    case 'pairs':
      return (
        <Pairs value={(value as Pair[] | undefined) ?? []} commit={commitList} label={field.label} locked={p.locked} />
      );
    case 'messages':
      return (
        <Messages
          value={(value as Message[] | undefined) ?? []}
          commit={commitList}
          locked={p.locked}
          plain={field.plain}
        />
      );
    case 'text':
      return <Long value={text} commit={commit} label={field.label} hint={field.hint} locked={p.locked} />;
    default:
      return field.suggests ? (
        <>
          <Line
            value={text}
            commit={commit}
            label={field.label}
            hint={field.hint}
            locked={p.locked}
            among="nc-suggestions"
            entered={p.suggest}
          />
          <datalist id="nc-suggestions">
            {p.suggestions.map(one => (
              <option key={one.value} value={one.value}>
                {one.label}
              </option>
            ))}
          </datalist>
        </>
      ) : (
        <Line value={text} commit={commit} label={field.label} hint={field.hint} locked={p.locked} />
      );
  }
};
/* the fields of a tab: one that takes all the room stands alone under its name, the others beside theirs */
const Fields = ({ p, request }: { p: ClientPage; request: NetRequest }): VNode => (
  <div class="nc-fields">
    {p.protocol.fields
      .filter(field => field.tab === p.tab && counts(p.protocol, field, request))
      .map(field => {
        const isWide = field.form === 'pairs' || field.form === 'messages' || field.form === 'text';
        return isWide ? (
          <div key={field.key} class={'nc-wide' + (field.form === 'text' ? ' nc-fill' : '')}>
            {field.label === p.tab ? null : <div class="nc-label">{field.label}</div>}
            <Edit p={p} field={field} request={request} />
            {field.form === 'text' && /^\s*[[{]/.test(asText(valueOf(field, request))) ? (
              <button
                type="button"
                class="btn nc-lay"
                disabled={p.locked}
                onClick={() => {
                  p.set(field, laidOut(String(valueOf(field, request))));
                }}
              >
                Format JSON
              </button>
            ) : null}
          </div>
        ) : (
          <label key={field.key} class="nc-field" title={field.about}>
            <span class="nc-label">{field.label}</span>
            <Edit p={p} field={field} request={request} />
          </label>
        );
      })}
  </div>
);

/* what makes an answer valid, each check with how it came out for the last answer */
const Checks = ({ p, request }: { p: ClientPage; request: NetRequest }): VNode => {
  const rules = request.checks ?? [];
  const set = (at: number, change: Partial<Rule>): void => {
    p.setRules(now => now.map((one, other) => (other === at ? { ...one, ...change } : one)));
  };
  return (
    <div class="nc-checks">
      <p class="nc-none">
        {rules.length
          ? 'An answer is valid when all of these hold.'
          : `An answer is valid when ${p.protocol.usually}. Add checks to say it yourself.`}
      </p>
      <div class="nc-grid" role="group" aria-label="Checks">
        {rules.map((rule, at) => {
          const came = p.answer?.judged.find(one => one.rule?.id === rule.id);
          return (
            <div key={rule.id} class={`nc-grid-row nc-rule${AT[rule.of] ? '' : ' nc-rule-whole'}`}>
              <span
                class="nc-mark"
                title={came ? (came.ok ? 'It holds' : `It is ${came.found ?? ''}`) : 'Not sent yet'}
              >
                {came ? ico(came.ok ? 'check' : 'x', came.ok ? 'c-green' : 'c-red') : ico('minus', 'c-muted')}
              </span>
              <Choose
                value={rule.of}
                among={p.protocol.measures.map(of => ({
                  value: of,
                  label: of === 'status' ? (p.protocol.status ?? NAMES_OF_MEASURES[of]) : NAMES_OF_MEASURES[of],
                }))}
                label="What is checked"
                locked={p.locked}
                choose={of => {
                  set(at, { of, is: COMPARISONS[of].includes(rule.is) ? rule.is : COMPARISONS[of][0] });
                }}
              />
              {AT[rule.of] && (
                <Line
                  value={rule.at ?? ''}
                  label={AT[rule.of] ?? ''}
                  hint={AT[rule.of]}
                  locked={p.locked}
                  commit={which => {
                    set(at, { at: which });
                  }}
                />
              )}
              <Choose
                value={rule.is}
                among={(perhaps(COMPARISONS[rule.of]) ?? []).map(is => ({
                  value: is,
                  label: NAMES_OF_COMPARISONS[is],
                }))}
                label="What it is held to"
                locked={p.locked}
                choose={is => {
                  set(at, { is });
                }}
              />
              {ALONE.has(rule.is) ? (
                <span />
              ) : rule.of === 'schema' ? (
                <Long
                  value={rule.value ?? ''}
                  label="JSON schema"
                  hint='{ "type": "object", "required": ["id"] }'
                  locked={p.locked}
                  commit={value => {
                    set(at, { value });
                  }}
                />
              ) : (
                <Line
                  value={rule.value ?? ''}
                  label="Value"
                  hint={rule.is === 'matches' ? 'Regular expression' : 'Value'}
                  locked={p.locked}
                  commit={value => {
                    set(at, { value });
                  }}
                />
              )}
              <Act
                icon="trash"
                says="Remove the check"
                off={p.locked}
                act={() => {
                  p.setRules(now => now.filter((_, other) => other !== at));
                }}
              />
            </div>
          );
        })}
      </div>
      <div class="nc-buttons">
        <button type="button" class="btn" disabled={p.locked} onClick={p.addRule}>
          {ico('plus')}
          Add Check
        </button>
        {p.checkThis ? (
          <button
            type="button"
            class="btn"
            title="Adds checks that hold for the last answer, for you to change"
            onClick={p.checkThis}
          >
            Check for This Answer
          </button>
        ) : null}
      </div>
    </div>
  );
};

/* the request that is chosen: its name, its address with Send, and its tabs */
const Request = ({ p, request }: { p: ClientPage; request: NetRequest }): VNode => (
  <section class="nc-request" aria-label="Request">
    <div class="nc-title">
      <Line value={request.name} label="Name of the request" locked={p.locked} commit={p.rename} />
      <Act
        icon={p.below ? 'place-right-bottom' : 'place-bottom-right'}
        says={p.below ? 'Show the answer at the right' : 'Show the answer below'}
        act={p.togglePlace}
      />
    </div>
    <form
      class="nc-address"
      onSubmit={event => {
        event.preventDefault();
        p.send();
      }}
    >
      {p.protocol.fields
        .filter(field => !field.tab && counts(p.protocol, field, request))
        .map(field => (
          <div key={field.key} class={`nc-in nc-in-${field.form}`} title={field.about}>
            <Edit p={p} field={field} request={request} />
          </div>
        ))}
      <button type="submit" class="btn pri nc-send" disabled={p.sending}>
        {ico('play')}
        Send
      </button>
      {p.protocol.talks ? (
        p.talk?.open ? (
          <button type="button" class="btn" onClick={p.hangUp}>
            {ico('stop', 'c-red')}
            Disconnect
          </button>
        ) : (
          <button
            type="button"
            class="btn"
            title="Opens a connection and keeps it open, to talk over it"
            disabled={p.connecting}
            onClick={p.connect}
          >
            {ico('plug')}
            Connect
          </button>
        )
      ) : null}
    </form>
    <TabStrip label="What the request says">
      {p.tabs.map(tab => {
        const count = countOn(p.protocol, request, tab);
        return (
          <Tab
            key={tab}
            on={tab === p.tab}
            choose={() => {
              p.chooseTab(tab);
            }}
          >
            {tab}
            {count ? <TabCount count={count} /> : null}
          </Tab>
        );
      })}
    </TabStrip>
    <div class="nc-pane" key={request.id + p.tab}>
      {p.tab === CHECKS ? (
        <Checks p={p} request={request} />
      ) : p.tab === NOTES ? (
        <div class="nc-fields">
          <div class="nc-wide nc-fill">
            <Long
              value={request.description ?? ''}
              commit={p.describe}
              label="What the request is for"
              hint="What the request is for"
              locked={p.locked}
            />
          </div>
        </div>
      ) : (
        <Fields p={p} request={request} />
      )}
    </div>
  </section>
);

const Coloured = ({ text }: { text: string }): VNode => (
  <>
    {pieces(text).map((one, at) =>
      one.is ? (
        <span key={at} class={`nc-${one.is}`}>
          {one.text}
        </span>
      ) : (
        one.text
      ),
    )}
  </>
);
/* what was received: a picture as one, JSON laid out, bytes as an editor of them shows them */
const Shows = ({ body, raw }: { body: Body; raw: boolean }): VNode =>
  body.base64 !== undefined ? (
    body.type?.startsWith('image/') && !raw ? (
      <img class="nc-picture" alt="What was received" src={`data:${body.type.split(';')[0]};base64,${body.base64}`} />
    ) : (
      <pre class="nc-text">{dumped(fromBase64(body.base64))}</pre>
    )
  ) : (
    <pre class="nc-text">
      <Coloured text={raw ? (body.text ?? '') : laidOut(body.text ?? '')} />
    </pre>
  );

const Table = ({ rows, none }: { rows: ReadonlyArray<readonly string[]>; none: string }): VNode =>
  rows.length ? (
    <table class="nc-table">
      <tbody>
        {rows.map((row, at) => (
          <tr key={at}>
            {row.map((cell, column) =>
              column ? (
                <td key={column}>{cell}</td>
              ) : (
                <th key={column} scope="row">
                  {cell}
                </th>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <p class="nc-none">{none}</p>
  );

const WAYS = {
  sent: ['up', 'c-blue', 'Sent'],
  heard: ['down', 'c-green', 'Received'],
  note: ['info', 'c-muted', ''],
} as const;
/* what was sent and received, line by line, with when */
const Log = ({ lines, raw, none }: { lines: readonly Said[]; raw: boolean; none: string }): VNode => {
  const end = useFollowEnd<HTMLDivElement>(lines);
  return (
    <div class="nc-log" role="log" ref={end.ref} onScroll={end.onScroll}>
      {lines.length ? (
        lines.map((one, at) => (
          <div key={at} class={`nc-said nc-said-${one.way}`}>
            <span class="nc-mark" title={WAYS[one.way][2]}>
              {ico(WAYS[one.way][0], WAYS[one.way][1])}
            </span>
            <span class="nc-when">{timeSaid(one.at)}</span>
            {one.way === 'note' ? (
              <span class="nc-happened">{one.body.text}</span>
            ) : (
              <Shows body={one.body} raw={raw} />
            )}
          </div>
        ))
      ) : (
        <p class="nc-none">{none}</p>
      )}
    </div>
  );
};
/* what is said over a connection that is kept open, and the next message */
const Conversation = ({ p }: { p: ClientPage }): VNode => {
  const next = useMessage(p.say);
  return (
    <div class="nc-talk">
      <Log
        lines={p.talk?.lines ?? []}
        raw={p.raw}
        none="Press Connect to open a connection that stays open, and talk over it message by message."
      />
      <form
        class="nc-next"
        onSubmit={event => {
          event.preventDefault();
          next.send();
        }}
      >
        <input
          class="in nc-line"
          aria-label="Message"
          placeholder={p.talk?.open ? 'Message' : 'Connect first'}
          autocomplete="off"
          value={next.message}
          disabled={!p.talk?.open}
          onInput={event => {
            next.setMessage(event.currentTarget.value);
          }}
        />
        <Choose<MessageForm>
          value={next.as}
          among={FORMS}
          choose={next.setAs}
          label="How it is written"
          locked={!p.talk?.open}
        />
        <button type="submit" class="btn" disabled={!p.talk?.open || !next.message}>
          Say
        </button>
      </form>
    </div>
  );
};

/* whether the answer is valid, and what it is in a line */
const Verdict = ({ p, answer }: { p: ClientPage; answer: Answer }): VNode => {
  const size = answer.received.reduce((sum, body) => sum + body.size, 0);
  const wrong = answer.judged.filter(one => !one.ok).length;
  return (
    <div class="nc-verdict" aria-live="polite">
      <span class={'pill ' + (answer.valid ? 'c-green' : 'c-red')}>
        {ico(answer.valid ? 'check' : 'x')}
        {answer.valid ? 'Valid' : 'Invalid'}
      </span>
      {answer.error === undefined ? (
        <span class="nc-status">{[answer.status, answer.reason].filter(Boolean).join(' ')}</span>
      ) : null}
      <span
        class="nc-fact"
        title={Object.entries(answer.took)
          .map(([step, ms]) => `${step} ${timeSaid(ms)}`)
          .join('\n')}
      >
        {timeSaid(answer.took.all)}
      </span>
      {answer.error === undefined ? <span class="nc-fact">{sizeSaid(size)}</span> : null}
      {wrong && answer.error === undefined ? (
        <span class="nc-fact">
          {wrong} check{wrong === 1 ? ' does' : 's do'} not hold
        </span>
      ) : null}
      {answer.cut ? <span class="nc-fact">Only the start is shown</span> : null}
      <span class="sp" />
      <Act
        icon={p.raw ? 'braces' : 'code'}
        says={p.raw ? 'Show it laid out' : 'Show it as it came'}
        act={p.toggleRaw}
      />
      <Act
        icon="copy"
        says="Copy what was received"
        off={!answer.received.length}
        act={() => {
          p.copyText(answer.received.map(body => body.text ?? body.base64 ?? '').join('\n'));
        }}
      />
    </div>
  );
};
const Judged = ({ answer }: { answer: Answer }): VNode => (
  <div class="nc-judged" role="list" aria-label="Checks of the answer">
    {answer.judged.map((one, at) => (
      <div key={at} class="nc-judge" role="listitem">
        <span class="nc-mark">{ico(one.ok ? 'check' : 'x', one.ok ? 'c-green' : 'c-red')}</span>
        <span>{one.said}</span>
        {one.found === undefined ? null : <span class="nc-found">It is {one.found}</span>}
      </div>
    ))}
  </div>
);
const Received = ({ answer, raw }: { answer: Answer; raw: boolean }): VNode => (
  <div class="nc-received">
    {(answer.notes ?? []).map(note => (
      <p key={note} class="nc-note">
        {ico('info', 'c-blue')}
        {note}
      </p>
    ))}
    {answer.received.map((body, at) => (
      <div key={at}>
        {answer.received.length > 1 ? (
          <div class="nc-label">
            Message {at + 1}, {sizeSaid(body.size)}
          </div>
        ) : null}
        <Shows body={body} raw={raw} />
      </div>
    ))}
    {answer.received.some(body => body.size) ? null : <p class="nc-none">Nothing was received.</p>}
  </div>
);
const AnswerPane = ({ p }: { p: ClientPage }): VNode => {
  const { answer } = p;
  const show = (): ComponentChildren => {
    if (p.answerTab === 'Conversation') {
      return <Conversation p={p} />;
    }
    if (!answer) {
      return <p class="hint">{p.sending ? 'Sending' : 'Press Send to see what it is answered.'}</p>;
    }
    if (answer.error !== undefined && p.answerTab !== 'Log') {
      return <p class="nc-error">{answer.error}</p>;
    }
    switch (p.answerTab) {
      case 'Headers':
        return (
          <Table
            rows={[...(answer.headers ?? []), ...(answer.trailers ?? [])]}
            none="It came without headers a page may read."
          />
        );
      case 'Cookies':
        return (
          <Table
            rows={(answer.cookies ?? []).map(one => [one.name, one.value, one.holds])}
            none="It sets no cookies."
          />
        );
      case 'Checks':
        return <Judged answer={answer} />;
      case 'Log':
        return <Log lines={answer.log} raw={p.raw} none="Nothing was sent." />;
      default:
        return <Received answer={answer} raw={p.raw} />;
    }
  };
  return (
    <section class="nc-answer" aria-label="Answer">
      <TabStrip label="What it was answered">
        {p.answerTabs.map(tab => {
          const count = tab === 'Headers' ? answer?.headers?.length : tab === 'Cookies' ? answer?.cookies?.length : 0;
          return (
            <Tab
              key={tab}
              on={tab === p.answerTab}
              choose={() => {
                p.chooseAnswerTab(tab);
              }}
            >
              {tab}
              {count ? <TabCount count={count} /> : null}
            </Tab>
          );
        })}
      </TabStrip>
      {answer && p.answerTab !== 'Conversation' ? <Verdict p={p} answer={answer} /> : null}
      <div class="nc-shown">{show()}</div>
    </section>
  );
};

/* the variables, and the secrets each person sets for themselves */
const Variables = ({ p }: { p: ClientPage }): VNode => (
  <section class="nc-request" aria-label="Variables">
    <div class="nc-checks">
      <p class="nc-none">
        A request names a variable as {'{{name}}'}, in its address, its headers or anything else it sends. The value of
        a secret is yours: it stays with this Plicea, and is never in the file.
      </p>
      <div class="nc-grid" role="group" aria-label="Variables">
        {(p.doc.variables ?? []).map(one => (
          <div key={one.id} class="nc-grid-row nc-variable">
            <Line
              value={one.name}
              label="Name"
              locked={p.locked}
              commit={name => {
                p.setVariable(one.id, { name });
              }}
            />
            {one.secret ? (
              <Line
                key="secret"
                value=""
                label={`Value of ${one.name}`}
                hint={p.isSet(one.id) ? 'Set. Type to replace it' : 'Not set yet'}
                secret
                locked={false}
                commit={value => {
                  p.setSecret(one.id, value);
                }}
              />
            ) : (
              <Line
                key="value"
                value={one.value ?? ''}
                label={`Value of ${one.name}`}
                locked={p.locked}
                commit={value => {
                  p.setVariable(one.id, { value });
                }}
              />
            )}
            <label class="nc-secret">
              <input
                type="checkbox"
                checked={!!one.secret}
                disabled={p.locked}
                onChange={event => {
                  p.setVariable(one.id, { secret: event.currentTarget.checked });
                }}
              />
              Secret
            </label>
            <Act
              icon="trash"
              says={`Remove ${one.name}`}
              off={p.locked}
              act={() => {
                p.removeVariable(one.id);
              }}
            />
          </div>
        ))}
      </div>
      <div class="nc-buttons">
        <button type="button" class="btn" disabled={p.locked} onClick={p.addVariable}>
          {ico('plus')}
          Add Variable
        </button>
      </div>
    </div>
  </section>
);

/** The page of a network client. */
export const NetworkClientPage = (shown: ClientShown): VNode => {
  const p = useClient(shown);
  return (
    <div class="tool nc" style={p.sized}>
      <List p={p} />
      <Sash id="nc-sash-list" grab={p.resizeList} />
      {p.picked === VARIABLES ? (
        <Variables p={p} />
      ) : p.request ? (
        <div class={'nc-panes' + (p.below ? ' nc-below' : '')}>
          <Request p={p} request={p.request} />
          <Sash id="nc-sash-answer" row={p.below} grab={p.resizeAnswer} />
          <AnswerPane p={p} />
        </div>
      ) : (
        <div class="hint">
          <p>No requests yet.</p>
          <button type="button" class="btn pri" disabled={p.locked} onClick={p.add}>
            Add Request
          </button>
        </div>
      )}
    </div>
  );
};
/** The tool of a protocol, drawn with this page: the client/opened.ts of each network client. */
export const clientView = viewWith(NetworkClientPage);
