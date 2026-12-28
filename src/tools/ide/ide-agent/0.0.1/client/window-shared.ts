/* What window.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { AgentMessage, Item, ConversationInfo } from '../../../../../core/client/common/tool/kit';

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
  /* names the conversation and how many questions were asked: the log shows its end each time it is another */
  at: string;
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
