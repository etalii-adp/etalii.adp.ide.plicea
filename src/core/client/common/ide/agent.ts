/* The Agent tool window: a conversation with the agent about the project, and the conversations that are over. The
   question is asked of the selected item unless that is switched off; the agent's answer arrives a moment later, and
   names the items it is about. */
import { h } from 'preact';
import { $, draw } from '../dom';
import { dialog, menu } from '../popups';
import {
  Agent,
  AgentButtons,
  RenameConversation,
  type About,
  type AgentActions,
  type Listing,
  type Talk,
} from './agent.tsx';
import { body, panelElements } from './docks';
import { alive, crumbsOf, ownerOf, ROOT } from './model';
import { openDoc, pickedPart } from './open';
import { itemAt, own, state } from './state';
import { act, project, refused } from './storage';
import type { Item, PropSheet } from './types';

/* what a new conversation offers to start with */
const STARTERS = [
  'What is wrong in this project?',
  'What changed since the last commit?',
  'Tell me about the selected item.',
  'Who changed what lately?',
];

/* What the tool window shows, part by part. Each part is as it was last worked out: the conversation while the list
   shows, the list while a conversation shows, and what a question is asked of while the tool window is out of sight. */
let title = '';
let talk: Talk = {
  hello: null,
  said: [],
  alive,
  pending: null,
  waiting: false,
  streaming: false,
  hint: 'Ask about this project',
  unsendable: false,
};
let listing: Listing | null = null;
let about: About | null = null;
/* true once the tool window was drawn */
let drawn = false;
/* whether the question is asked of the selected item, and what the log showed last: a conversation and how much of
   it */
let aboutSelected = true;
let shown = '';
/* a question that is on its way to the storage: that it is, its text, and how much the conversation held when it
   left */
let sending = false;
/* what the tool window keeps for itself: a question on its way, the search; the part that draws it reads it */
const mine = own();
let pending = '';
let heldAtSend = 0;

/* the item a question is asked of: the selected one, or the item a file of the File System view belongs to */
const selected = (): Item => ownerOf(state.selected);
/* What a question is asked of, with where it is: the names from the project down to the selected item, and the part of
   its tool that was picked in it, where one was. The project itself is not named: a question about it is about the
   whole project. */
function aboutNow(): About {
  const item = selected();
  const part = item === ownerOf(state.document) ? pickedPart() : null;
  return {
    item,
    whole: item === ROOT && !part,
    selected: aboutSelected,
    path: [
      ...crumbsOf(item)
        .filter(one => one !== ROOT)
        .map(one => one.name),
      ...(part ? [part.title] : []),
    ],
    ...(part ? { icon: part.icon } : {}),
  };
}
const field = (): HTMLTextAreaElement => $<HTMLTextAreaElement>('.ag-ask textarea', panelElements.agent);
const search = (): HTMLInputElement => $<HTMLInputElement>('#ag-q', panelElements.agent);
const showConversation = (id: string): void => {
  state.conversationId = id;
  state.showsConversations = false;
};

const on: AgentActions = {
  search: () => mine.changed(),
  say: text => say(text),
  /* a question can be sent once there is one */
  typed: text => {
    talk = { ...talk, unsendable: sending || !text.trim() };
    paint();
  },
  about: () => {
    aboutSelected = !aboutSelected;
    renderAbout();
  },
  open: itemId => {
    const item = itemAt(itemId);
    if (item && alive(item)) openDoc(item);
  },
  show: showConversation,
  /* a link the agent gives to the web opens beside Plicea; any other address leads nowhere from here */
  link: address => {
    if (/^https?:\/\//i.test(address)) window.open(address, '_blank', 'noopener');
  },
  more: (conversation, button) => {
    const rect = button.getBoundingClientRect();
    conversationMenu(conversation, rect.left - 110, rect.bottom + 3);
  },
  menu: conversationMenu,
};

/* draws the tool window from its parts as they are */
function paint(): void {
  draw(
    $('[data-pa]', panelElements.agent),
    h(AgentButtons, {
      lists: state.showsConversations,
      fresh: () => {
        state.conversationId = '';
        state.showsConversations = false;
        field().focus();
      },
      all: () => {
        state.showsConversations = !state.showsConversations;
        if (state.showsConversations) search().focus();
      },
    }),
  );
  draw(body('agent'), h(Agent, { title, lists: state.showsConversations, talk, listing, about, on }));
  drawn = true;
}

export function mountAgent(): void {
  paint();
  /* an answer, and what was said in a conversation that was asked for, are shown when they are there */
  project.agent.onChange(mine.changed);
}

function conversationMenu(id: string, x: number, y: number): void {
  const conversation = project.agent.conversation(id);
  if (!conversation) return;
  menu(
    [
      { label: 'Open', action: () => showConversation(id) },
      {
        label: 'Rename',
        action: () =>
          dialog('Rename Conversation', h(RenameConversation, { title: conversation.title }), 'Rename', dlg => {
            void act(project.agent.rename(id, $<HTMLInputElement>('input', dlg).value));
          }),
      },
      '-',
      {
        label: 'Delete',
        action: () => {
          void act(project.agent.remove(id));
        },
      },
    ],
    x,
    y,
  );
}

/* a picked part as the agent is told of it: what the Properties call it and its name */
const partNamed = (part: PropSheet): string => (part.subtitle ? `${part.subtitle} "${part.title}"` : `"${part.title}"`);

/* asks the agent, in the conversation that is open or in a new one */
function say(text: string): void {
  const question = text.trim();
  if (!question || sending) return;
  const about = aboutSelected && selected() !== ROOT ? selected() : undefined;
  const part = about && about === ownerOf(state.document) ? pickedPart() : null;
  const typed = field().value;
  sending = true;
  pending = question;
  heldAtSend = state.conversationId ? (project.agent.messages(state.conversationId)?.length ?? 0) : 0;
  field().value = '';
  state.showsConversations = false;
  mine.changed();
  project.agent
    .ask(question, state.conversationId, about, part ? partNamed(part) : '')
    .then(
      id => {
        state.conversationId = id;
      },
      (error: unknown) => {
        refused(error);
        if (!field().value) field().value = typed;
      },
    )
    .finally(() => {
      sending = false;
      mine.changed();
    });
}

function renderAbout(): void {
  about = aboutNow();
  paint();
}
/* the item a question is asked of follows the selection */
export function agentFollowsSelection(): void {
  if (drawn && !panelElements.agent.hidden) renderAbout();
}

export function renderAgent(): void {
  mine.read();
  const agent = project.agent;
  /* a conversation that is gone is no longer the one that shows: the state says so once this is drawn */
  const gone = state.conversationId && !agent.conversation(state.conversationId) && !sending;
  if (gone) {
    const was = state.conversationId;
    queueMicrotask(() => {
      if (state.conversationId === was && !project.agent.conversation(was)) state.conversationId = '';
    });
  }
  const open = agent.conversation(state.conversationId);
  title = state.showsConversations ? 'Conversations' : (open?.title ?? 'New conversation');

  if (state.showsConversations) {
    const query = drawn ? search().value.trim().toLowerCase() : '';
    const found = agent.conversations.filter(
      conversation =>
        !query || conversation.title.toLowerCase().includes(query) || conversation.last.toLowerCase().includes(query),
    );
    listing = {
      found,
      open: state.conversationId,
      none: agent.conversations.length ? 'No conversation matches that search.' : 'There are no conversations yet.',
    };
    paint();
    return;
  }

  const said = open ? agent.messages(open.id) : [];
  const last = said?.at(-1);
  /* the agent's answer is coming in where the conversation answers and its last message is the agent's */
  const streaming = !!open?.answering && !!last && !last.mine;
  const now = `${state.conversationId}/${said?.length ?? -1}/${open?.answering ?? sending}/${last?.text.length ?? 0}`;
  talk = {
    hello: !open && !sending ? { project: ROOT.name, starters: STARTERS } : null,
    said: said ?? [],
    alive,
    pending: sending && (said?.length ?? 0) <= heldAtSend ? pending : null,
    waiting: (!!open?.answering && !streaming) || sending,
    streaming,
    hint: open ? 'Ask a follow-up' : 'Ask about this project',
    unsendable: sending || !(drawn && field().value.trim()) || !!open?.answering,
  };
  about = aboutNow();
  /* what is new is at the end, so the log shows its end when it changed: while an answer comes in, only where the
     person had not scrolled up to read what was said before */
  const log = drawn ? $('.ag-log', panelElements.agent) : null;
  const atEnd = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const grew = now.slice(0, now.lastIndexOf('/')) === shown.slice(0, shown.lastIndexOf('/'));
  paint();
  if (now !== shown) {
    shown = now;
    if (!grew || atEnd) {
      const drawnLog = $('.ag-log', panelElements.agent);
      drawnLog.scrollTop = drawnLog.scrollHeight;
    }
  }
}
