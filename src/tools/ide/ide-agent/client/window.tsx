/* What the Agent tool window looks like: a conversation with the field to ask in, or the list of the conversations
   there are, and what it adds to the header of its tool window. */
import type { VNode } from 'preact';
import { Markdown, treeOf } from '../../../base/library-markdown/client/public';
import {
  hit,
  InfinitySpark,
  type AgentMessage,
  type ConversationInfo,
  type Item,
} from '../../../../core/client/common/tool/kit';
import { ico } from '../../ide-symbols/client/public';
import { page } from './reach';
import type { Picked } from '../../ide-links/client/public';

/* What the log shows: the questions a new conversation offers to start with, or what was said; pending is a question
   that is on its way, and waiting says that the agent is answering. With it go the field's hint and whether a question
   can be sent. */
export interface Talk {
  hello: { project: string; starters: readonly string[] } | null;
  said: readonly AgentMessage[];
  alive: (item: Item) => boolean;
  pending: string | null;
  waiting: boolean;
  /* the agent's answer is still coming in, in the last message */
  streaming: boolean;
  /* the agent works on a question of the conversation, or one is on its way: the send button is a Stop button then */
  working: boolean;
  hint: string;
  unsendable: boolean;
}
/* the conversations that were found, with the one that is open, or why there is none to show */
export interface Listing {
  found: readonly ConversationInfo[];
  open: string;
  none: string;
}
/* what a question is asked of: the whole project, or the selected item unless that is switched off */
export interface About {
  item: Item;
  whole: boolean;
  selected: boolean;
  /* the names from the project down to what the question is asked of, and the icon of a part of a tool, where it is
     one */
  path: readonly string[];
  icon?: string;
}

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

/* what the Agent tool window asks for; a conversation is named by its id */
export interface AgentActions {
  search: () => void;
  say: (text: string) => void;
  /* stops the agent answering */
  stop: () => void;
  typed: (text: string) => void;
  about: () => void;
  open: (itemId: string) => void;
  show: (conversation: string) => void;
  /* a link in what the agent said */
  link: (address: string) => void;
  more: (conversation: string, button: HTMLElement) => void;
  menu: (conversation: string, x: number, y: number) => void;
  /* @ was typed in the question: the list of the documents and items of the project opens under it */
  mention: (field: HTMLTextAreaElement) => void;
  /* a document or an item added with @ is taken out of the question again */
  unmention: (at: number) => void;
}

const Chip = ({ item, open }: { item: Item; open: (itemId: string) => void }): VNode => (
  <button type="button" class="ag-item" data-i={item.id} title={`Open ${item.name}`} onClick={() => open(item.id)}>
    {ico(item.icon || page()!.kinds.of[item.kind].icon, 'c-' + page()!.kinds.colour(item))}
    <span>{item.name}</span>
  </button>
);

const Log = ({ talk, on }: { talk: Talk; on: AgentActions }): VNode =>
  talk.hello ? (
    <div class="ag-hello">
      {ico('bot')}
      <b>{`Ask the agent about ${talk.hello.project}`}</b>
      <p>It reads the hierarchy, what validation found and what git says, and answers from that.</p>
      {talk.hello.starters.map(starter => (
        <button type="button" class="ag-start" data-say="" onClick={() => on.say(starter)}>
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

const Conversations = ({ listing: { found, open, none }, on }: { listing: Listing; on: AgentActions }): VNode =>
  found.length ? (
    <>
      {found.map((conversation, i) => (
        <>
          {(i ? found[i - 1].day : '') !== conversation.day ? <div class="ag-day">{conversation.day}</div> : ''}
          {/* the right button on a conversation gives the same menu as its button */}
          <div
            class={'ag-row' + (conversation.id === open ? ' on' : '')}
            data-c={conversation.id}
            onClick={event => {
              if (!hit(event, '[data-cm]')) on.show(conversation.id);
            }}
            onContextMenu={event => on.menu(conversation.id, event.clientX, event.clientY)}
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
              onClick={event => on.more(conversation.id, event.currentTarget)}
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
    <div class="ag-log" role="log" aria-live="polite" tabindex={-1} hidden={lists}>
      <Log talk={talk} on={on} />
    </div>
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
        on.say(event.currentTarget.querySelector('textarea')!.value);
      }}
    >
      <div class="ag-about">
        {!about ? (
          ''
        ) : about.whole ? (
          <span class="ag-on">
            {ico(about.item.icon || page()!.kinds.of[about.item.kind].icon)}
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
            {ico(about.selected && about.icon ? about.icon : about.item.icon || page()!.kinds.of[about.item.kind].icon)}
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
              onClick={() => on.unmention(at)}
            >
              {ico('x')}
            </button>
          </span>
        ))}
      </div>
      <div class="ag-box">
        {/* Enter sends, and Shift with Enter starts a new line */}
        <textarea
          class="in"
          rows={2}
          placeholder={talk.hint}
          aria-label="Ask the agent"
          onInput={event => {
            on.typed(event.currentTarget.value);
            if ((event as InputEvent).data === '@') on.mention(event.currentTarget);
          }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
              event.preventDefault();
              on.say(event.currentTarget.value);
            }
          }}
        />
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
          <button class="ib" id="ag-send" title="Send (Enter)" disabled={talk.unsendable}>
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
