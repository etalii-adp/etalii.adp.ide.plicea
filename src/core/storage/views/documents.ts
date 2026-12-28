/* What the storage says of links, conversations and how the documents of a window are shown. */
import type { Item } from './items';

/* one thing said in a conversation with the agent: by the user or by the agent, about which items, and for the agent
   what it did to get there */
export interface AgentMessage {
  readonly id: string;
  readonly mine: boolean;
  readonly text: string;
  readonly time: string;
  readonly items: readonly Item[];
  readonly steps: readonly string[];
}
/* a conversation as a list shows it: the day it was last spoken in, how much was said, and whether the agent is still
   answering */
export interface ConversationInfo {
  readonly id: string;
  readonly title: string;
  readonly day: string;
  readonly time: string;
  readonly messages: number;
  readonly last: string;
  readonly answering: boolean;
}

/* what a command answers: a few words for the user, when it has any */
export interface Done {
  readonly message: string;
}

/* An item of a document that can be linked with items of other documents: its key there (its id, or where it has none
   yet a key that starts with @), its id where it has one, its name, the names of the items above it in its document,
   what it is where a document holds more than one sort, and how many documents hold its id (2 or more: it is linked). */
export interface LinkableItem {
  readonly key: string;
  readonly id?: string;
  readonly name: string;
  readonly path: readonly string[];
  readonly what?: string;
  readonly uses: number;
}
/* a document whose items can be linked: its item, name and kind, the names of the levels above it, and its items */
export interface LinkableDocument {
  readonly itemId: string;
  readonly name: string;
  readonly kind: string;
  readonly path: readonly string[];
  readonly items: readonly LinkableItem[];
}
/* an item of a document, by the item whose document it is and its key there */
export interface ItemInDocument {
  readonly itemId: string;
  readonly key: string;
}

/* The ways an item shows in the document area, as the row of buttons over it names them. editor is the way an item
   opens in where none was chosen and it is not to show as a canvas. */
export type DocMode =
  | 'editor'
  | 'canvas'
  | 'diagram'
  | 'table'
  | 'form'
  | 'map'
  | 'graph'
  | 'designer'
  | 'rich'
  | 'text'
  | 'visualize'
  | 'tests'
  | 'analysis'
  | 'structure'
  | 'history'
  | 'dependencies'
  | 'compare'
  | 'resolve';
export interface CanvasView {
  x: number;
  y: number;
  k: number;
}
/* the groups of tabs the document area is split into, as they are kept: a group has its tabs and what it shows, a split
   its two parts, side by side (right) or one above the other (down), and how much of it the first takes */
export interface EditorsKept {
  tabIds: string[];
  documentId: string;
  active: boolean;
  split: string;
  ratio: number;
  parts: EditorsKept[];
}
/* a window's own state, as it is kept between visits; every id is the id of an item */
export interface WindowState {
  selectedId: string;
  documentId: string;
  tabIds: string[];
  expandedIds: string[];
  documentModes: Record<string, string>;
  views: Record<string, CanvasView>;
  ownViews: string[];
  docks: Record<string, string>;
  active: Record<string, string>;
  hiddenSeverities: string[];
  git: { branch: string; user: string; days: number };
  runTargetId: string;
  commitMessage?: string | undefined;
  /* the conversation the Agent tool window shows; empty for one that was not started yet */
  agentConversationId: string;
  /* the groups the document area is split into; nothing while it is one group, which tabIds and documentId are */
  editors?: EditorsKept | undefined;
  /* the tool windows that show as a document of the document area, in place of their place among the docks */
  documentWindows: string[];
}

/* a document as a tool reads it: nothing in it can be written to; a tool that changes one makes a copy and hands it to
   the store */
export type DeepReadonly<T> =
  T extends Array<infer E>
    ? number extends T['length']
      ? ReadonlyArray<DeepReadonly<E>>
      : { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T extends object
      ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
      : T;
