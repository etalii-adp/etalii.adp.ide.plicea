/* What the Agent tool window looks like: a conversation with the field to ask in, or the list of the conversations
   there are, and what it adds to the header of its tool window. */
import type { VNode } from 'preact';
import { Markdown, treeOf } from '../../../../base/library-markdown/0.0.1/client/public';
import { hit, InfinitySpark, type Item } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import { useAskField } from './ask-field';
import { useChatLog } from './chat-log';
import { page } from './reach';
import type { Picked } from '../../../ide-links/0.0.1/client/public';
import type { Talk, Listing, About, AgentActions } from './window-shared';
import { nonEmpty, nth, present } from '../../../../../core/platform/present';

/* where a question is asked: the names above it, which give way first where there is no room, and its own name */
const Where = ({ path }: { path: readonly string[] }): VNode =>
  path.length > 1 ? (
    <>
      <span class="ag-up">{`About ${path.slice(0, -1).join(' › ')}`}</span>
      <span class="ag-last">{`› ${path[path.length - 1]}`}</span>
    </>
  ) : (
    <span>{`About ${path[0] ?? 'the whole project'}`}</span>
  );

const Chip = ({ item, open }: { item: Item; open: (itemId: string) => void }): VNode => (
  <button
    type="button"
    class="ag-item"
    data-i={item.id}
    title={`Open ${item.name}`}
    onClick={() => {
      open(item.id);
    }}
  >
    {ico(
      nonEmpty(item.icon) ??
        present(present(page(), 'page()').kinds.of[item.kind], "present(page(), 'page()').kinds.of[item.kind]").icon,
      'c-' + present(page(), 'page()').kinds.colour(item),
    )}
    <span>{item.name}</span>
  </button>
);

const Log = ({ talk, on }: { talk: Talk; on: AgentActions }): VNode =>
  talk.hello ? (
    <div class="ag-hello">
      {ico('bot')}
      <b>{`Ask the agent about ${talk.hello.project}`}</b>
      <p>It reads every part of the project, and helps you see how they fit together.</p>
      {talk.hello.starters.map(starter => (
        <button
          type="button"
          class="ag-start"
          data-say=""
          onClick={() => {
            on.say(starter);
          }}
        >
          {starter}
        </button>
      ))}
    </div>
  ) : (
    <>
      {talk.said.map((message, at) => (
        <div
          class={
            'ag-msg' + (message.mine ? ' mine' : '') + (talk.streaming && at === talk.said.length - 1 ? ' ag-live' : '')
          }
        >
          <small>{`${message.mine ? 'You' : 'Agent'} · ${message.time}`}</small>
          {message.steps.length ? (
            <ul class="ag-steps">
              {message.steps.map(step => (
                <li>
                  {ico('check')}
                  {step}
                </li>
              ))}
            </ul>
          ) : (
            ''
          )}
          {/* what the agent says is Markdown, drawn as it reads; what a person typed is shown as it was typed */}
          {message.mine ? (
            <div class="ag-text">{message.text}</div>
          ) : (
            <div class="ag-text ag-md mdv">
              <Markdown tree={treeOf(message.text)} follow={on.link} breaks />
            </div>
          )}
          {/* while the answer comes in, the spark works under it */}
          {talk.streaming && at === talk.said.length - 1 ? (
            <div class="ag-spark" aria-label="The agent is answering">
              <InfinitySpark size={40} />
            </div>
          ) : (
            ''
          )}
          {message.items.some(talk.alive) ? (
            <div class="ag-items">
              {message.items.filter(talk.alive).map(item => (
                <Chip item={item} open={on.open} />
              ))}
            </div>
          ) : (
            ''
          )}
        </div>
      ))}
      {talk.pending === null ? (
        ''
      ) : (
        <div class="ag-msg mine">
          <small>You</small>
          <div class="ag-text">{talk.pending}</div>
        </div>
      )}
      {talk.waiting ? (
        <div class="ag-msg ag-wait">
          <small>Agent</small>
          <div class="ag-spark" aria-label="The agent is answering">
            <InfinitySpark size={40} />
          </div>
        </div>
      ) : (
        ''
      )}
    </>
  );

/* the log, and over its end the arrow that leads there while the person reads further back */
const Chat = ({ talk, hidden, on }: { talk: Talk; hidden: boolean; on: AgentActions }): VNode => {
  const log = useChatLog(talk.at, !!talk.hello);
  return (
    <div class="ag-chat" hidden={hidden}>
      <div class="ag-log" role="log" aria-live="polite" tabindex={-1} ref={log.ref} onScroll={log.onScroll}>
        <Log talk={talk} on={on} />
      </div>
      {log.away ? (
        <button
          type="button"
          class="ib ag-end"
          title="Scroll to the End"
          aria-label="Scroll to the end of the conversation"
          onClick={log.toEnd}
        >
          {ico('down')}
        </button>
      ) : (
        ''
      )}
    </div>
  );
};

/* the field a question is typed in, as high as its lines */
const Question = ({ hint, on }: { hint: string; on: AgentActions }): VNode => (
  /* Enter sends, and Shift with Enter starts a new line */
  <textarea
    ref={useAskField()}
    class="in"
    rows={2}
    placeholder={hint}
    aria-label="Ask the agent"
    onInput={event => {
      on.typed(event.currentTarget.value);
      if ((event as InputEvent).data === '@') {
        on.mention(event.currentTarget);
      }
    }}
    onKeyDown={event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        on.say(event.currentTarget.value);
      }
    }}
  />
);

const Conversations = ({ listing: { found, open, none }, on }: { listing: Listing; on: AgentActions }): VNode =>
  found.length ? (
    <>
      {found.map((conversation, i) => (
        <>
          {(i ? nth(found, i - 1).day : '') !== conversation.day ? <div class="ag-day">{conversation.day}</div> : ''}
          {/* the right button on a conversation gives the same menu as its button */}
          <div
            class={'ag-row' + (conversation.id === open ? ' on' : '')}
            role="presentation"
            data-c={conversation.id}
            onClick={event => {
              if (!hit(event, '[data-cm]')) {
                on.show(conversation.id);
              }
            }}
            onContextMenu={event => {
              on.menu(conversation.id, event.clientX, event.clientY);
            }}
          >
            <button type="button" class="ag-open">
              <b>{conversation.title}</b>
              <small>{`${conversation.time} · ${conversation.messages} ${conversation.messages === 1 ? 'message' : 'messages'}`}</small>
              <span>{conversation.last}</span>
            </button>
            <button
              type="button"
              class="ib"
              data-cm=""
              title="Rename or delete"
              onClick={event => {
                on.more(conversation.id, event.currentTarget);
              }}
            >
              {ico('more')}
            </button>
          </div>
        </>
      ))}
    </>
  ) : (
    <div class="hint">{none}</div>
  );

/* lists says that the conversations show in place of one conversation; there is no listing before they were asked
   for */
export const Agent = ({
  title,
  lists,
  talk,
  listing,
  about,
  mentions = [],
  on,
}: {
  title: string;
  lists: boolean;
  talk: Talk;
  listing: Listing | null;
  about: About | null;
  /* the documents and items the question adds with @ */
  mentions?: readonly Picked[];
  on: AgentActions;
}): VNode => (
  <div class="ag">
    <div class="ag-head">
      <b id="ag-title">{title}</b>
    </div>
    <Chat talk={talk} hidden={lists} on={on} />
    <div class="ag-list" hidden={!lists}>
      <input
        autocomplete="off"
        class="in"
        id="ag-q"
        placeholder="Search conversations"
        aria-label="Search conversations"
        onInput={on.search}
      />
      <div class="ag-rows">{listing ? <Conversations listing={listing} on={on} /> : ''}</div>
    </div>
    <form
      class="ag-ask"
      hidden={lists}
      onSubmit={event => {
        event.preventDefault();
        on.say(
          present(event.currentTarget.querySelector('textarea'), "event.currentTarget.querySelector('textarea')").value,
        );
      }}
    >
      <div class="ag-about">
        {!about ? (
          ''
        ) : about.whole ? (
          <span class="ag-on">
            {ico(
              nonEmpty(about.item.icon) ??
                present(
                  present(page(), 'page()').kinds.of[about.item.kind],
                  "present(page(), 'page()').kinds.of[about.item.kind]",
                ).icon,
            )}
            <span>About the whole project</span>
          </span>
        ) : (
          <button
            type="button"
            class={'ag-on' + (about.selected ? '' : ' off')}
            data-about=""
            aria-pressed={about.selected}
            onClick={on.about}
            title={
              about.selected
                ? `The question is asked of ${about.path.join(' › ')}. Click to ask of the whole project.`
                : `Click to ask of ${about.path.join(' › ')}.`
            }
          >
            {ico(
              about.selected && about.icon
                ? about.icon
                : (nonEmpty(about.item.icon) ??
                    present(
                      present(page(), 'page()').kinds.of[about.item.kind],
                      "present(page(), 'page()').kinds.of[about.item.kind]",
                    ).icon),
            )}
            {about.selected ? <Where path={about.path} /> : <span>About the whole project</span>}
          </button>
        )}
        {mentions.map((one, at) => (
          <span
            class="ag-on ag-mention"
            data-mention={`${one.itemId} ${one.key}`}
            title={one.whole ? one.name : `${one.name} in ${one.document}`}
          >
            {ico(one.whole ? 'file' : 'target')}
            <span>{one.name || 'Untitled'}</span>
            <button
              type="button"
              class="ib"
              title={`Take ${one.name} out of the question`}
              onClick={() => {
                on.unmention(at);
              }}
            >
              {ico('x')}
            </button>
          </span>
        ))}
      </div>
      <div class="ag-box">
        <Question hint={talk.hint} on={on} />
        {/* while the agent works, the send button is the button that stops it */}
        {talk.working ? (
          <button
            type="button"
            class="ib ag-stop"
            id="ag-stop"
            title="Stop"
            aria-label="Stop the agent"
            onClick={on.stop}
          >
            {ico('stop')}
          </button>
        ) : (
          <button type="submit" class="ib" id="ag-send" title="Send (Enter)" disabled={talk.unsendable}>
            {ico('enter')}
          </button>
        )}
      </div>
    </form>
  </div>
);

/* what the Agent adds to the header of its tool window; lists says that the conversations show */
export const AgentButtons = ({ lists, fresh, all }: { lists: boolean; fresh: () => void; all: () => void }): VNode => (
  <>
    <button class="ib" id="ag-new" title="New conversation" onClick={fresh}>
      {ico('plus')}
    </button>
    <button class={'ib' + (lists ? ' on' : '')} id="ag-all" title="Conversations" onClick={all}>
      {ico('clock')}
    </button>
  </>
);

/* what the dialog that renames a conversation asks */
export const RenameConversation = ({ title }: { title: string }): VNode => (
  <input class="in" name="title" aria-label="Title" value={title} style="width:100%" />
);
