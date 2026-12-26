/* The answer of a network client: its text, its table, its log and what the checks say of it. */
import type { ComponentChildren, VNode } from 'preact';
import { laidOut, pieces, useMessage } from './use-typed';
import type { Answer, Body, Said } from '../model/answer';
import { dumped, fromBase64, sizeSaid, timeSaid } from '../model/bytes';
import { Tab, TabCount, TabStrip, useFollowEnd } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { ClientPage } from './page';
import { Act, Choose, FORMS } from './pairs.tsx';
import type { MessageForm } from '../document';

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
export const AnswerPane = ({ p }: { p: ClientPage }): VNode => {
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
