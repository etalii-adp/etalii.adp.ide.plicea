/* The Agent tool window: a conversation with the agent about the project, and the conversations that are over. The
   question is asked of the selected item unless that is switched off; the agent's answer arrives a moment later, and
   names the items it is about. */
import { h } from 'preact';
import {
  $,
  draw,
  type Item,
  type PartOwn,
  type PropSheet,
  type WindowDocument,
} from '../../../../../core/client/common/tool/kit';
import { Agent, AgentButtons, RenameConversation } from './window.tsx';
import type { About, AgentActions, Listing, Talk } from './window-shared';
import { page } from './reach';
import { ProjectPicker, type Picked } from '../../../ide-links/0.0.1/client/public';
import { present } from '../../../../../core/platform/present';

/* the page, once it started the part; nothing here is asked before that */
const reach = () => present(page(), 'page()');
const project = () => reach().project();
const act: ReturnType<typeof reach>['act'] = command => reach().act(command);
const refused = (error: unknown): void => {
  reach().refused(error);
};
const alive = (item: Item): boolean => reach().model.alive(item);
const ownerOf = (item: Item): Item => reach().model.ownerOf(item);
const crumbsOf = (item: Item): Item[] => reach().model.crumbsOf(item);
const root = (): Item => reach().model.root();
const itemAt = (id: string): Item | undefined => reach().model.byId(id);
const openDoc = (item: Item): void => {
  reach().open(item);
};
const pickedPart = (): PropSheet | null => reach().properties.picked();
const element = (): HTMLElement => reach().windows.element('agent');
const body = (): HTMLElement => reach().windows.body('agent');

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
  working: false,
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
/* Stop was pressed while the question was still on its way: the answer is stopped as soon as it is asked */
let stopAsked = false;
/* what the tool window keeps for itself: a question on its way, the search; the part that draws it reads it */
let kept: PartOwn | undefined;
const mine = (): PartOwn => (kept ??= reach().own());
let pending = '';
let heldAtSend = 0;
/* the documents and items the question adds with @, in the order they were added */
let mentions: readonly Picked[] = [];

/* the item a question is asked of: the selected one, or the item a file of the File System view belongs to */
const selected = (): Item => ownerOf(reach().state.selected);
/* What a question is asked of, with where it is: the names from the project down to the selected item, and the part of
   its tool that was picked in it, where one was. The project itself is not named: a question about it is about the
   whole project. */
function aboutNow(): About {
  const item = selected();
  const part = item === ownerOf(reach().state.document) ? pickedPart() : null;
  return {
    item,
    whole: item === root() && !part,
    selected: aboutSelected,
    path: [
      ...crumbsOf(item)
        .filter(one => one !== root())
        .map(one => one.name),
      ...(part ? [part.title] : []),
    ],
    ...(part ? { icon: part.icon } : {}),
  };
}
const field = (): HTMLTextAreaElement => $<HTMLTextAreaElement>('.ag-ask textarea', element());
const search = (): HTMLInputElement => $<HTMLInputElement>('#ag-q', element());
const showConversation = (id: string): void => {
  reach().state.conversationId = id;
  reach().state.showsConversations = false;
};

const on: AgentActions = {
  search: () => {
    mine().changed();
  },
  say: text => {
    say(text);
  },
  /* stops the agent answering in the conversation that is open, or as soon as the question on its way is asked */
  stop: () => {
    const id = reach().state.conversationId;
    if (id && project().agent.conversation(id)?.answering) {
      void act(project().agent.stop(id));
    } else if (sending) {
      stopAsked = true;
    }
  },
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
    if (item && alive(item)) {
      openDoc(item);
    }
  },
  show: showConversation,
  /* a link the agent gives to the web opens beside Plicea; any other address leads nowhere from here */
  link: address => {
    if (/^https?:\/\//i.test(address)) {
      window.open(address, '_blank', 'noopener');
    }
  },
  more: (conversation, button) => {
    const rect = button.getBoundingClientRect();
    conversationMenu(conversation, rect.left - 110, rect.bottom + 3);
  },
  menu: conversationMenu,
  mention: field => void mention(field),
  unmention: at => {
    mentions = mentions.filter((_, one) => one !== at);
    paint();
  },
};

/* The list of @, under the question, where @ was just typed at the start of it or after a space: what is typed then
   searches the documents and items of the project, and the one chosen is added to the question, its name in place of
   the @, and to what the agent is given of the conversation. Escape leaves the @ as it was typed. */
async function mention(field: HTMLTextAreaElement): Promise<void> {
  const at = field.selectionStart - 1;
  if (field.value[at] !== '@' || (at > 0 && !/\s/.test(field.value[at - 1] ?? ''))) {
    return;
  }
  const documents = await project()
    .content.linkables()
    .catch((error: unknown) => {
      refused(error);
      return [];
    });
  reach().popups.popupAt(field, () =>
    h(ProjectPicker, {
      documents,
      offered: (document, item) => !mentions.some(one => one.itemId === document.itemId && one.key === item.key),
      choose: picked => {
        mentions = [...mentions, picked];
        const named = `@${picked.name} `;
        field.value = field.value.slice(0, at) + named + field.value.slice(at + 1);
        field.selectionStart = field.selectionEnd = at + named.length;
        on.typed(field.value);
        field.focus();
      },
      done: () => {
        reach().popups.closePopup();
        field.focus();
      },
    }),
  );
  /* the field opened the list as a button would: it is no button that stays pressed */
  field.classList.remove('open');
}

/* a new conversation, which the field is ready to start */
function fresh(): void {
  reach().state.conversationId = '';
  reach().state.showsConversations = false;
  field().focus();
}
/* the list of the conversations, in place of the one that shows, or that one again */
function all(): void {
  reach().state.showsConversations = !reach().state.showsConversations;
  if (reach().state.showsConversations) {
    search().focus();
  }
}
/* What it has while the tool window shows as a document of the document area (Peter, 2026-12-19): where a document has
   its ways, the conversation (Chat) or the list of the conversations (History); beside the breadcrumbs, a new
   conversation, as its icon. */
export const agentAsDocument = (): WindowDocument => {
  const lists = !!page()?.state.showsConversations;
  return {
    ways: [
      { label: 'Chat', icon: 'chat', on: !lists, run: () => void (lists && all()) },
      { label: 'History', icon: 'clock', on: lists, run: () => void (lists || all()) },
    ],
    side: [{ label: 'New conversation', icon: 'plus', run: fresh }],
  };
};

/* draws the tool window from its parts as they are */
function paint(): void {
  draw($('[data-pa]', element()), h(AgentButtons, { lists: reach().state.showsConversations, fresh, all }));
  draw(body(), h(Agent, { title, lists: reach().state.showsConversations, talk, listing, about, mentions, on }));
  drawn = true;
}

/* Puts the agent's window on the page, drawn again when the agent says more. */
export function mountAgent(): void {
  paint();
  /* an answer, and what was said in a conversation that was asked for, are shown when they are there */
  project().agent.onChange(mine().changed);
}

function conversationMenu(id: string, x: number, y: number): void {
  const conversation = project().agent.conversation(id);
  if (!conversation) {
    return;
  }
  reach().popups.menu(
    [
      {
        label: 'Open',
        action: () => {
          showConversation(id);
        },
      },
      {
        label: 'Rename',
        action: () => {
          reach().popups.dialog(
            'Rename Conversation',
            h(RenameConversation, { title: conversation.title }),
            'Rename',
            dlg => {
              void act(project().agent.rename(id, $<HTMLInputElement>('input', dlg).value));
            },
          );
        },
      },
      '-',
      {
        label: 'Delete',
        action: () => {
          void act(project().agent.remove(id));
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
  if (!question || sending) {
    return;
  }
  const about = aboutSelected && selected() !== root() ? selected() : undefined;
  const part = about && about === ownerOf(reach().state.document) ? pickedPart() : null;
  const typed = field().value;
  sending = true;
  pending = question;
  heldAtSend = reach().state.conversationId ? (project().agent.messages(reach().state.conversationId)?.length ?? 0) : 0;
  field().value = '';
  const added = mentions;
  mentions = [];
  reach().state.showsConversations = false;
  mine().changed();
  project()
    .agent.ask(question, reach().state.conversationId, about, part ? partNamed(part) : '', mentions)
    .then(
      id => {
        reach().state.conversationId = id;
        if (stopAsked) {
          void act(project().agent.stop(id));
        }
      },
      (error: unknown) => {
        refused(error);
        if (!field().value) {
          field().value = typed;
        }
        if (!mentions.length) {
          mentions = added;
        }
      },
    )
    .finally(() => {
      sending = false;
      stopAsked = false;
      mine().changed();
    });
}

function renderAbout(): void {
  about = aboutNow();
  paint();
}
/* the item a question is asked of follows the selection */
export function agentFollowsSelection(): void {
  if (drawn && !element().hidden) {
    renderAbout();
  }
}

/* Draws the agent's window: the conversation that shows and what can be said next. */
export function renderAgent(): void {
  mine().read();
  const agent = project().agent;
  /* a conversation that is gone is no longer the one that shows: the state says so once this is drawn */
  const gone = reach().state.conversationId && !agent.conversation(reach().state.conversationId) && !sending;
  if (gone) {
    const was = reach().state.conversationId;
    queueMicrotask(() => {
      if (reach().state.conversationId === was && !project().agent.conversation(was)) {
        reach().state.conversationId = '';
      }
    });
  }
  const open = agent.conversation(reach().state.conversationId);
  title = reach().state.showsConversations ? 'Conversations' : (open?.title ?? 'New conversation');

  if (reach().state.showsConversations) {
    const query = drawn ? search().value.trim().toLowerCase() : '';
    const found = agent.conversations.filter(
      conversation =>
        !query || conversation.title.toLowerCase().includes(query) || conversation.last.toLowerCase().includes(query),
    );
    listing = {
      found,
      open: reach().state.conversationId,
      none: agent.conversations.length ? 'No conversation matches that search.' : 'There are no conversations yet.',
    };
    paint();
    return;
  }

  const said = open ? agent.messages(open.id) : [];
  const last = said?.at(-1);
  /* the agent's answer is coming in where the conversation answers and its last message is the agent's */
  const streaming = !!open?.answering && !!last && !last.mine;
  const now = `${reach().state.conversationId}/${said?.length ?? -1}/${open?.answering ?? sending}/${last?.text.length ?? 0}`;
  const wasWaiting = talk.waiting;
  talk = {
    hello: !open && !sending ? { project: root().name, starters: STARTERS } : null,
    said: said ?? [],
    alive,
    pending: sending && (said?.length ?? 0) <= heldAtSend ? pending : null,
    waiting: (!!open?.answering && !streaming) || sending,
    working: !!open?.answering || sending,
    streaming,
    hint: open ? 'Ask a follow-up' : 'Ask about this project',
    unsendable: sending || !(drawn && field().value.trim()) || !!open?.answering,
  };
  about = aboutNow();
  /* what is new is at the end, so the log shows its end when it changed: while an answer comes in, only where the
     person had not scrolled up to read what was said before */
  const log = drawn ? $('.ag-log', element()) : null;
  const atEnd = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const grew = now.slice(0, now.lastIndexOf('/')) === shown.slice(0, shown.lastIndexOf('/'));
  /* the agent starts to work in the conversation that was shown, by itself and not on a question just sent here: its
     spark is brought into view only where the person was at the end of the log, never while they read what was said
     before (Peter, 2026-12-17) */
  const startsWorking = talk.waiting && !wasWaiting && !sending && now.split('/')[0] === shown.split('/')[0];
  paint();
  if (now !== shown) {
    shown = now;
    if (startsWorking ? atEnd : !grew || atEnd) {
      const drawnLog = $('.ag-log', element());
      drawnLog.scrollTop = drawnLog.scrollHeight;
    }
  }
}
