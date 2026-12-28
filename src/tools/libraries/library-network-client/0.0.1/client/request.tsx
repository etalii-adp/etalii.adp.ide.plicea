/* The request of a network client, and what is checked of its answer. */
import { CHECKS, type ClientPage, NOTES } from './page';
import {
  ALONE,
  AT,
  COMPARISONS,
  type Field,
  NAMES_OF_COMPARISONS,
  NAMES_OF_MEASURES,
  counts,
  valueOf,
} from '../format/protocol';
import type { Message, NetRequest, Pair, Rule } from '../document';
import type { VNode } from 'preact';
import { Act, Choose, Line, Long, Messages, Pairs } from './pairs.tsx';
import { asText } from '../../../../../core/platform/texts/as-text';
import { countOn, laidOut } from './use-typed';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { nth, perhaps } from '../../../../../core/platform/present';
import { Tab, TabCount, TabStrip } from '../../../../../core/client/portal/tool/kit';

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
                  set(at, { of, is: COMPARISONS[of].includes(rule.is) ? rule.is : nth(COMPARISONS[of], 0) });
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
export const Request = ({ p, request }: { p: ClientPage; request: NetRequest }): VNode => (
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
