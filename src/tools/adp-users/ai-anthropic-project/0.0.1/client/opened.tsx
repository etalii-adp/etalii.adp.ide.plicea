/* What the Claude Project Viewer draws (etalii.adp spec 119, FR-014 to FR-031): nothing but where a project is chosen
   while none is; once one is, its threads on the left, which a search narrows, and the chosen thread's conversation on
   the right, its text drawn as Markdown reads, a tool's call folded, and its links followed (links.ts). Under the
   conversation the prompt: the model a message is answered with, Send, and the plan's usage and limits. The list is as
   wide as the person last left it, and in a narrow document area it folds above the conversation (view.css). */
import type { VNode } from 'preact';
import { Sash, type Item, type ToolHost } from '../../../../../core/client/common/tool/kit';
import { Markdown, treeOf } from '../../../../base/library-markdown/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { ChosenProject } from '../document';
import type { Message, Part } from '../format/read';
import { pageOf } from './links';
import { forgetKept, type Reading } from './live';
import { STATES, whenOf } from './rows';
import { ThreadRows } from './rows.tsx';
import { viewWith, type ProjectProps, SOURCES, useConversation, useShown, usePrompt } from './opened';
import { nonEmpty } from '../../../../../core/platform/present';
import { stated } from '../../../../../core/platform/fields';

const PartView = ({ part, follow: followLink }: { part: Part; follow: (address: string) => void }): VNode =>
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

const MessageView = ({ message, follow }: { message: Message; follow: (address: string) => void }): VNode => (
  <div class={'cp-msg ' + message.role} data-message={message.id}>
    <div class="cp-msg-head">
      <span class="cp-who">
        {message.from ?? (message.role === 'user' ? 'You' : message.role === 'assistant' ? 'Claude' : 'Tool')}
      </span>
      {message.model ? <span class="cp-model">{message.model}</span> : null}
      <span class="cp-at">{whenOf(message.at)}</span>
    </div>
    {message.parts.map((part, at) => (
      <PartView key={at} part={part} follow={follow} />
    ))}
  </div>
);

const Prompt = (props: { host: ToolHost; item: Item; reading: Reading }): VNode => {
  const { host, reading, text, setText, go, usage } = usePrompt(props);

  if (!reading.sends) {
    return (
      <div class="cp-prompt" data-read-only="">
        <p class="cp-hint">This source only reads: no message can be sent into its threads.</p>
        {usage ? <p class="cp-usage">{usage}</p> : null}
      </div>
    );
  }
  return (
    <div class="cp-prompt">
      <textarea
        class="in cp-input"
        aria-label="Message"
        placeholder="Send a message into this thread"
        value={text}
        disabled={!reading.chosen || reading.sending}
        onInput={event => {
          setText(event.currentTarget.value);
        }}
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

const Conversation = (props: { host: ToolHost; item: Item; reading: Reading }): VNode => {
  const { thread, said, end, followLink, host, item, reading } = useConversation(props);

  return (
    <div class="cp-talk">
      {thread ? (
        <div class="cp-talk-head">
          <span class="cp-title">{thread.title}</span>
          <span class={'cp-state ' + thread.state}>{STATES[thread.state]}</span>
          {pageOf(thread) ? (
            <a class="cp-open" {...stated({ href: pageOf(thread) })} target="_blank" rel="noopener">
              Open in Claude
            </a>
          ) : null}
        </div>
      ) : null}
      <div class="cp-msgs">
        {!thread ? (
          <p class="cp-hint">
            {nonEmpty(reading.missing) ??
              (reading.fresh
                ? 'This project has no threads yet.'
                : (reading.problems.get('threads')?.message ?? 'Reading the threads'))}
          </p>
        ) : null}
        {thread && !said ? <p class="cp-hint">Reading the conversation</p> : null}
        {said?.items.map(message => (
          <MessageView key={message.id} message={message} follow={followLink} />
        ))}
        <div ref={end} />
      </div>
      <Prompt host={host} item={item} reading={reading} />
    </div>
  );
};

const Shown = (props: { host: ToolHost; item: Item; chosen: ChosenProject; source: string }): VNode => {
  const { reading, width, grab, host, item, chosen, source } = useShown(props);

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
        <ThreadRows host={host} item={item} reading={reading} />
        <Sash id="cp-sash" grab={grab} />
        <Conversation host={host} item={item} reading={reading} />
      </div>
    </div>
  );
};

export const ProjectView = (props: ProjectProps): VNode => {
  if (!props.chosen) {
    return (
      <div class="cp cp-empty" data-empty="">
        <p class="cp-hint">Choose a project in the Properties.</p>
      </div>
    );
  }
  if (!props.keySet) {
    return (
      <div class="cp cp-empty" data-no-key="">
        <p class="cp-hint">
          Set the key of the {SOURCES[props.source] ?? 'chosen source'} in Settings, under Tools, Claude Project Viewer.
        </p>
      </div>
    );
  }
  return <Shown host={props.host} item={props.item} chosen={props.chosen} source={props.source} />;
};

/* the tool, drawn with this template */
export const view = viewWith({ ProjectView });
