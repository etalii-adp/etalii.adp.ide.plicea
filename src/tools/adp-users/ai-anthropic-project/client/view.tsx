/* What the Claude Project Viewer draws (etalii.adp spec 119, FR-014 to FR-031): nothing but where a project is chosen
   while none is; once one is, its threads on the left, which a search narrows, and the chosen thread's conversation on
   the right, its text drawn as Markdown reads, a tool's call folded, and its links followed in the browser. Under the
   conversation the prompt: the model a message is answered with, Send, and the plan's usage and limits. */
import type { VNode } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { follow, Sash, type Item, type ToolHost } from '../../../../core/client/common/tool/kit';
import { Markdown, treeOf } from '../../../base/library-markdown/client/public';
import { ico } from '../../../ide/ide-symbols/client/public';
import { FindBox } from '../../library-filter-bar/client/public';
import type { ChosenProject } from '../document';
import type { Message, NoUsage, Part, Thread, Usage, Window } from '../format/read';
import { chooseThread, closeReading, forgetKept, readingOf, send, type Reading } from './live';

export interface ProjectProps {
  readonly host: ToolHost;
  readonly item: Item;
  readonly chosen: ChosenProject | null;
  readonly keySet: boolean;
  readonly source: string;
}

const SOURCES: Readonly<Record<string, string>> = {
  local: 'Local Claude Code projects',
  compliance: 'Claude Compliance API',
  managed: 'Managed Agents sessions',
};
const STATES: Readonly<Record<Thread['state'], string>> = {
  running: 'At work',
  idle: 'Waiting',
  ended: 'Ended',
  unknown: 'Unknown',
};
/* how wide the list of threads may be */
const LIST = { least: 160, most: 520, first: 260 };

/* a link of a message is followed in the browser, never in the page */
const followLink = (address: string): void => {
  if (/^https?:/i.test(address)) window.open(address, '_blank', 'noopener');
};

/** When something happened, as a person reads it: the time today, else the date. */
export function whenOf(at: string | undefined, now = new Date()): string {
  if (!at) return '';
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return '';
  return when.toDateString() === now.toDateString()
    ? when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : when.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** One window of the plan as the prompt says it: "5-hour limit 42%, resets 16:00". */
export function windowText(label: string, window: Window | undefined): string {
  if (!window) return '';
  const resets = window.resets ? `, resets ${whenOf(window.resets)}` : '';
  return `${label} ${Math.round(window.used * 100)}%${resets}`;
}
const usageText = (usage: Usage | NoUsage | undefined): string =>
  !usage
    ? ''
    : 'unread' in usage
      ? usage.unread
      : [windowText('5-hour limit', usage.fiveHour), windowText('Weekly limit', usage.week)]
          .filter(Boolean)
          .join(' · ');

const PartView = ({ part }: { part: Part }): VNode =>
  part.kind === 'text' ? (
    <div class="cp-text">
      <Markdown tree={treeOf(part.text)} follow={followLink} />
    </div>
  ) : (
    <details class={'cp-tool' + (part.failed ? ' failed' : '')}>
      <summary>
        {ico('braces')}
        <span>{part.name === 'result' ? (part.failed ? 'Tool failed' : 'Tool result') : part.name}</span>
      </summary>
      {part.input ? <pre class="cp-pre">{part.input}</pre> : null}
      {part.result ? <pre class="cp-pre">{part.result}</pre> : null}
    </details>
  );

const MessageView = ({ message }: { message: Message }): VNode => (
  <div class={'cp-msg ' + message.role} data-message={message.id}>
    <div class="cp-msg-head">
      <span class="cp-who">{message.role === 'user' ? 'You' : message.role === 'assistant' ? 'Claude' : 'Tool'}</span>
      {message.model ? <span class="cp-model">{message.model}</span> : null}
      <span class="cp-at">{whenOf(message.at)}</span>
    </div>
    {message.parts.map((part, at) => (
      <PartView key={at} part={part} />
    ))}
  </div>
);

const Prompt = ({ host, item, reading }: { host: ToolHost; item: Item; reading: Reading }): VNode => {
  const [text, setText] = useState('');
  const go = async (): Promise<void> => {
    if (await send(host, item, reading, text)) setText('');
  };
  const usage = usageText(reading.usage);
  if (!reading.sends)
    return (
      <div class="cp-prompt" data-read-only="">
        <p class="cp-hint">This source only reads: no message can be sent into its threads.</p>
        {usage ? <p class="cp-usage">{usage}</p> : null}
      </div>
    );
  return (
    <div class="cp-prompt">
      <textarea
        class="in cp-input"
        aria-label="Message"
        placeholder="Send a message into this thread"
        value={text}
        disabled={!reading.chosen || reading.sending}
        onInput={event => setText(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void go();
          }
        }}
      />
      <div class="cp-prompt-row">
        <select
          class="in"
          aria-label="Model"
          value={reading.model ?? ''}
          disabled={reading.models.length < 2}
          onChange={event => {
            reading.model = event.currentTarget.value;
            host.shell.redraw();
          }}
        >
          {reading.models.map(model => (
            <option key={model.id} value={model.id}>
              {model.label}
            </option>
          ))}
        </select>
        <span class="cp-usage" data-usage="">
          {usage}
        </span>
        <button
          class="btn primary"
          disabled={!reading.chosen || reading.sending || !text.trim()}
          onClick={() => void go()}
        >
          {reading.sending ? 'Sending' : 'Send'}
        </button>
      </div>
    </div>
  );
};

const Conversation = ({ host, item, reading }: { host: ToolHost; item: Item; reading: Reading }): VNode => {
  const thread = reading.threads.find(one => one.id === reading.chosen);
  const said = reading.chosen ? reading.messages.get(reading.chosen) : undefined;
  const end = useRef<HTMLDivElement>(null);
  const count = said?.items.length ?? 0;
  /* a conversation that grows shows its newest message, as a chat does */
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [reading.chosen, count]);
  return (
    <div class="cp-talk">
      {thread ? (
        <div class="cp-talk-head">
          <span class="cp-title">{thread.title}</span>
          <span class={'cp-state ' + thread.state}>{STATES[thread.state]}</span>
          {thread.href ? (
            <a class="cp-open" href={thread.href} target="_blank" rel="noopener">
              Open in Claude
            </a>
          ) : null}
        </div>
      ) : null}
      <div class="cp-msgs">
        {!thread ? (
          <p class="cp-hint">
            {reading.fresh
              ? 'This project has no threads yet.'
              : (reading.problems.get('threads')?.message ?? 'Reading the threads')}
          </p>
        ) : null}
        {thread && !said ? <p class="cp-hint">Reading the conversation</p> : null}
        {said?.items.map(message => (
          <MessageView key={message.id} message={message} />
        ))}
        <div ref={end} />
      </div>
      <Prompt host={host} item={item} reading={reading} />
    </div>
  );
};

const Threads = ({ host, item, reading }: { host: ToolHost; item: Item; reading: Reading }): VNode => {
  const [search, setSearch] = useState('');
  const [finding, setFinding] = useState(false);
  const shown = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return reading.threads.filter(one => words.every(word => one.title.toLowerCase().includes(word)));
  }, [reading.threads, search]);
  return (
    <div class="cp-list">
      <div class="cp-list-bar">
        <span class="cp-count">
          {reading.threads.length} {reading.threads.length === 1 ? 'thread' : 'threads'}
        </span>
        <FindBox
          id="cp-find"
          title="Search threads"
          search={search}
          finding={finding}
          find={setSearch}
          seek={setFinding}
        />
      </div>
      <div class="cp-threads" role="listbox" aria-label="Threads">
        {shown.map(one => (
          <div
            key={one.id}
            role="option"
            aria-selected={one.id === reading.chosen}
            class={
              'cp-thread' + (one.id === reading.chosen ? ' on' : '') + (reading.changed.has(one.id) ? ' changed' : '')
            }
            data-thread={one.id}
            title={one.title}
            onClick={() => chooseThread(host, item, reading, one.id)}
          >
            <span class={'cp-dot ' + one.state} title={STATES[one.state]} />
            <span class="cp-thread-title">{one.title}</span>
            <span class="cp-at">{whenOf(one.updated)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const Shown = ({
  host,
  item,
  chosen,
  source,
}: {
  host: ToolHost;
  item: Item;
  chosen: ChosenProject;
  source: string;
}): VNode => {
  const reading = readingOf(host, item, chosen.id);
  useEffect(() => () => closeReading(host, item), [item.id]);
  const [width, setWidth] = useState(LIST.first);
  const grab = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    const from = width;
    follow(event, event.currentTarget as HTMLElement, {
      move: dx => setWidth(Math.round(Math.min(LIST.most, Math.max(LIST.least, from + dx)))),
    });
  };
  return (
    <div class="cp" style={{ '--cp-list': `${width}px` }}>
      <div class="cp-head">
        <span class="cp-name">{chosen.name}</span>
        <span class="cp-source">{SOURCES[reading.source ?? source] ?? reading.source ?? source}</span>
        <button
          class="btn"
          title="Forget what the program kept of this project, and read it again"
          onClick={() => void forgetKept(host, item, reading)}
        >
          Forget Kept Data
        </button>
      </div>
      <div class="cp-body">
        <Threads host={host} item={item} reading={reading} />
        <Sash id="cp-sash" grab={grab} />
        <Conversation host={host} item={item} reading={reading} />
      </div>
    </div>
  );
};

export const ProjectView = (props: ProjectProps) => {
  if (!props.chosen)
    return (
      <div class="cp cp-empty" data-empty="">
        <p class="cp-hint">Choose a project in the Properties.</p>
      </div>
    );
  if (!props.keySet)
    return (
      <div class="cp cp-empty" data-no-key="">
        <p class="cp-hint">
          Set the key of the {SOURCES[props.source] ?? 'chosen source'} in Settings, under Tools, Claude Project Viewer.
        </p>
      </div>
    );
  return <Shown host={props.host} item={props.item} chosen={props.chosen} source={props.source} />;
};
