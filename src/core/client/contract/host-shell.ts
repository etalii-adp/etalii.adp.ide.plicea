/* What the page gives a tool: its shell, its links, its program and its debugger. */
import type { DeepReadonly, DocMode, Falsy, HeldEntry, Item, PropGroup, PropSheet, ToolboxGroup, View } from './types';
import type {
  Adding,
  Change,
  Followed,
  HostAdministration,
  HostClipboard,
  HostCollaborate,
  HostEdits,
  HostHierarchy,
  HostLinks,
  HostProblems,
  HostSettings,
  HostSymbols,
  HostToolbox,
  Redraw,
} from './contract';
import type { ComponentChild, VNode } from 'preact';
import type { NotesIn } from '../../platform/notes/notes';
import type { Language } from '../../platform/client/language';
import type { DialogExtras, MenuEntry, MenuItem } from './popups';
import type { ItemInDocument, LinkableDocument } from '../../storage';

/* A tool draws an item into the document area, with the host of the page it is drawn in, which it is given each time
   and keeps nowhere of its module (etalii.adp spec 110, FR-032). It draws it under the item's id as its key: another
   item starts from nothing, and the same item drawn again keeps what is still there, with the focus and where it was
   scrolled to. */
export type Tool = (area: HTMLElement, item: Item, host: ToolHost) => void;

/* What a tool that shows a document is handed: the document, the way it shows in, of the row of views, the element of
   it that is marked, by what the tool calls it, what a click on an element asks for, the item an element names, what
   opens such an item, whether nothing can be changed, how the document is changed, and what leads a level higher,
   where there is one. */
export interface Shown<T> {
  /* the host of the page the tool is drawn in */
  host: ToolHost;
  item: Item;
  doc: DeepReadonly<T> | null;
  shows: DocMode | undefined;
  picked: string;
  pick: (element: string) => void;
  /* the element whose name is typed in place, as it is this moment, and starting or ending that (useRenaming) */
  renaming: () => string | null;
  rename: (element: string | null) => void;
  named: (link: string | undefined) => Item | undefined;
  open: (item: Item, element?: string) => void;
  locked: boolean;
  change: Change<T>;
  up: (() => void) | undefined;
  /* the way to work that is chosen, where the tool offers ways (Select, Relation), and how another is chosen */
  way?: string;
  choose?: (way: string) => void;
  /* the entry of the Toolbox that is held over the tool, where the tool shows where it would go (shadows) */
  over?: HeldEntry | null;
}
/* what the sheet of an element is made with: the item, the item a link names, how the document is changed, and
   whether nothing can be */
export interface Sheets<T> {
  host: ToolHost;
  item: Item;
  named: Shown<T>['named'];
  change: Change<T>;
  locked: boolean;
}

/* ide-shell, the frame of the IDE: what the window shows and remembers as far as a tool reads or changes it, opening
   items, the document area a tool shows a document in and changes it through, the menus, messages and dialogs, the
   commands of the Edit menu and what was copied */
export interface HostShell {
  /* Says that what a tool shows changed: its own view is drawn again, and the Properties too where sheet is true. A
     tool names what it shows, never the parts of the page (the second architecture review, recommendation 4). */
  redraw: (what?: Redraw) => void;
  /* the item the document area shows */
  document: () => Item;
  /* the name of the person signed in, as what they add says who added it (a note of a mind map) */
  me: () => string;
  /* how a plane of an item was left (pan and zoom), and keeping how it is left now */
  viewOf: (id: string) => View | undefined;
  setView: (id: string, view: View) => void;
  /* the way an item shows in, of the row of views of the document area */
  shownAs: (item: Item) => DocMode | undefined;
  /* how a person looks at an item in this browser alone, as the filter of a list: what a tool kept under a name it
     makes of the item's id, and keeping it (null forgets it); it is never written into a file */
  looked: (name: string) => unknown;
  look: (name: string, look: unknown) => void;
  /* whether moving between items and levels is animated (a short zoom or slide), as the button at the bottom right of
     the canvas and the View menu say, and turning it on or off, for every place that offers that button */
  animated: () => boolean;
  animate: () => void;
  /* opens an item, in a way of it where one is named */
  openDoc: (item: Item, mode?: DocMode) => void;
  /* opens a file of the project as text, by its path from the project's root folder, at a line of it where one is given,
     as the finding of an analysis names the file it is in */
  openText: (path: string, at?: { readonly line: number; readonly column?: number }) => Promise<void>;
  /* opens an item as it is now, with an element of it marked; one that is gone meanwhile is not opened */
  openNow: (item: Item, element?: string) => void;
  /* what leads a level higher from the tool of an item; nothing for the root */
  higher: (item: Item) => (() => void) | undefined;
  /* a tool that shows a document and changes it, with what the Properties, the Toolbox and the pointer change of it */
  editor: <T>(tool: {
    View: (shown: Shown<T>) => VNode;
    sheet: (doc: DeepReadonly<T>, element: string, sheets: Sheets<T>) => PropSheet | null;
    empty: () => T;
    /* where the elements went when the document changed, for a tool that names them by their place in it (followIds) */
    follow?: Followed<T>;
    /* its changes ask what their elements are called by now (Named), so each is made of the document as it is, and none
       of the one the tool was drawn with */
    asks?: boolean;
    /* the document is the text of the file, which the tool reads and changes as { text } */
    text?: boolean;
    /* its documents keep free notes (src/core/platform/notes/notes.ts), as their member notes or in the text a document
       is: the document area offers, shows, selects and removes them, and the tool draws the layer they are on (Notes) */
    notes?: true | NotesIn<string>;
    /* the way a document shows in that has its notes, where the tool shows it in several */
    notesIn?: string;
    onto?: string;
    /* the same groups for every item, or an item's as they are now; search is what the Toolbox's field searches */
    offers?: readonly ToolboxGroup[] | ((item: Item) => readonly ToolboxGroup[]);
    search?: string;
    add?: (doc: T, adding: Adding) => string;
    /* it shows where an entry of the Toolbox that is dragged over it would go: it is drawn again with Shown.over for
       every move of it */
    shadows?: boolean;
    /* the ways to work it offers (Select, Relation), and that several of its elements can be selected at once: what
       Select All selects, and how Delete takes what is selected away */
    ways?: readonly ToolboxGroup[];
    selection?: {
      all: (doc: DeepReadonly<T>) => string[];
      remove: (doc: T, elements: readonly string[]) => void;
      /* the groups the Properties show for several selected at once beside their removal, as what they have in common */
      several?: (
        doc: DeepReadonly<T>,
        elements: readonly string[],
        sheets: Sheets<T>,
      ) => ReadonlyArray<PropGroup | Falsy>;
    };
  }) => Tool;
  /* changes the document of an item, one command */
  edit: <T>(item: Item, empty: T, change: (doc: T) => void) => Promise<unknown>;
  /* changes the documents of several items as one command; answers whether it was written. A document's `from` is
     the document the tool made it from: what reached the document since, as another's change where it is shared, is
     kept beside it, by the kind where it is shared and by merged where it is a text */
  editSeveral: (
    made: () => ReadonlyArray<{ item: Item; doc: unknown; from?: unknown }> | undefined,
    label: string,
  ) => Promise<boolean>;
  /* whether the tool of an item cannot read its file */
  unread: (item: Item, doc: unknown) => boolean;
  /* draws the text of an item as the page's text editor shows it, typed in and saved there, in a language where one
     is named; with laid, the document of an item whose tool shows it in another way as well */
  text: (area: HTMLElement, item: Item, language?: Language, laid?: boolean) => void;
  /* draws that the document is on its way, or that the file cannot be read, in the place of the tool */
  waiting: (area: HTMLElement, item: Item) => void;
  unreadable: (area: HTMLElement, item: Item) => void;
  /* takes the last change back, or makes it again, as Undo and Redo of the page do */
  undo: (redo: boolean) => void;
  /* a picture a document of an item shows that is a file of the project, as an address an img can show, and none
     where it is refused or not there */
  picture: (item: Item, address: string) => Promise<string | undefined>;
  /* a text two people changed from the same text, `was`: both changes kept, and where they overlap what the first
     put there followed by what the second put, so that nothing either typed is lost */
  merged: (was: string, first: string, second: string) => string;
  /* the menus, messages and dialogs of the page */
  menu: (items: MenuEntry[], x: number, y: number) => void;
  toast: (message: string, actionLabel?: string, action?: () => void) => void;
  dialog: (
    title: string,
    body: ComponentChild,
    okLabel: string,
    accept: (dialogElement: HTMLElement) => void,
    leaveLabel?: string,
    other?: { label: string; action: (dialogElement: HTMLElement) => void },
    extras?: DialogExtras,
  ) => void;
  popup: (what: (choose: (item: MenuItem) => void) => ComponentChild, x: number, y: number) => HTMLElement;
  closePopup: () => void;
  /* the commands of the Edit menu, and what was copied; a page that offers none says so where it is asked */
  readonly edits: HostEdits;
  readonly clipboard: HostClipboard;
}

/* ide-properties, the Properties: the part of a tool they show in place of the selection, and the rows a tool shows
   there */
export interface HostProperties {
  /* the part of a tool the Properties show */
  inspected: () => PropSheet | null;
  /* shows a part of the tool in the Properties in place of the selection; again reads it anew when they are drawn */
  inspect: (sheet: PropSheet, again?: () => PropSheet | null, asked?: boolean) => void;
  /* stops showing a sheet, where it is the one the Properties show */
  uninspect: (sheet: PropSheet | null) => void;
  /* the rows that say where an element leads, and change it */
  leads: <T>(link: string | undefined, sheets: Sheets<T>, set: (doc: T, link: string | undefined) => void) => PropGroup;
}
/* what the part of ide-links does for the page: the two dialogs */
export interface PageLinks {
  /* the entry of an element's context menu that opens the dialog linking it with an item of another document */
  entry: (item: Item, key: string, disabled?: string | null) => MenuEntry;
  /* what linking adds to the Edit menu of the title bar */
  editEntries: () => MenuEntry[];
  /* the documents whose items can be linked, with their items (HostLinks.documents) */
  documents: () => Promise<readonly LinkableDocument[]>;
  /* links items as one command (HostLinks.link) */
  link: (items: readonly ItemInDocument[], name: string, target: number) => Promise<boolean>;
  /* goes to where an element is linked (HostLinks.go) */
  go: (item: Item, key: string, from: HTMLElement) => void;
}

/* What every tool may ask of the page: a face of each of the IDE's system tools (src/core/loader/system.ts, IDE_TOOLS), by
   the tool's name without ide-. A face a page does not offer (as a shared view offers no Toolbox, or a project's page
   no administration) says so where it is asked. */
export interface ToolHost {
  readonly shell: HostShell;
  readonly hierarchy: HostHierarchy;
  readonly properties: HostProperties;
  readonly problems: HostProblems;
  readonly toolbox: HostToolbox;
  readonly collaboration: HostCollaborate;
  readonly symbols: HostSymbols;
  readonly settings: HostSettings;
  readonly administration: HostAdministration;
  readonly links: HostLinks;
  readonly service: HostService;
  readonly debug: HostDebug;
}

/* What a tool's page asks its own service (ide-io, etalii.adp spec 119, part A, contracts/tool-calls.md): a call its
   service declares, for an item of its kind, and what its service tells the pages that show such an item. A refusal is
   an Error with the sentence it was refused with, which the tool reports in the Problems (host.problems.failed). */
export interface HostService {
  /* a call of the service of the item's kind; tool names, by its type, the one without a kind that was added to the item
     and asks its own service, as adp/code-dotnet-analysis-sonar */
  call: <R>(item: Item, name: string, args?: Readonly<Record<string, unknown>>, tool?: string) => Promise<R>;
  /* true in the page of a guest of a collaboration, who only looks: the host answers the calls the tool lets guests
     look at (ToolCall.looked) and no other, and pushes nothing */
  readonly forGuest: boolean;
  /* told what the service of a kind (its type, as adp/ai-anthropic-project) pushes under a topic, until let go */
  on: (type: string, topic: string, run: (body: unknown) => void) => () => void;
}

/* ide-debug, debugging a program a tool starts (Peter, 2026-12-21: "all specifics should come from the tool"). The IDE
   keeps the breakpoints, shows where a program stopped, its threads, call stack and variables, and steps it; which
   debugger runs, how a program is started under it and what it is asked is the tool's, which hands the IDE a
   connection to it. Files are named by their address from the project's root, with forward slashes. */
export interface DebugFrame {
  readonly id: number;
  readonly name: string;
  /* the file the frame is in, where it is a file of the project, and its line and column there from 1 */
  readonly address?: string;
  readonly line: number;
  readonly column?: number;
}
export interface DebugScope {
  readonly name: string;
  /* the reference its variables are asked by */
  readonly reference: number;
}
export interface DebugVariable {
  readonly name: string;
  readonly value: string;
  readonly type?: string;
  /* the reference its own variables are asked by; 0 where it has none */
  readonly reference: number;
}
export interface DebugThread {
  readonly id: number;
  readonly name: string;
}
/* a breakpoint as the debugger took it: verified where the program can stop there */
export interface DebugBreakpoint {
  readonly line: number;
  readonly verified: boolean;
}
/* what a debugger tells: the program stopped (at a breakpoint, after a step, paused or on an exception), runs again,
   wrote something, took a breakpoint, or ended */
export type DebugEvent =
  | { readonly type: 'stopped'; readonly thread: number; readonly reason: string; readonly text?: string }
  | { readonly type: 'resumed'; readonly thread?: number }
  | { readonly type: 'output'; readonly text: string; readonly err?: boolean }
  | { readonly type: 'breakpoint'; readonly address: string; readonly line: number; readonly verified: boolean }
  | { readonly type: 'ended'; readonly code?: number };
/* What a tool hands the IDE of a program it started under its debugger: everything the IDE asks, in the IDE's words.
   The program waits until ready() was asked, after the breakpoints were set. */
export interface DebugConnection {
  /* what is debugged, as the Debug tool window names it */
  readonly name: string;
  /* the item whose program it is, by its id */
  readonly item: string;
  /* whether a file, by its address, is of the program, so that its breakpoints are set */
  takes: (address: string) => boolean;
  /* sets all the breakpoints of a file, by its lines from 1; answers what the debugger made of each */
  breakpoints: (address: string, lines: readonly number[]) => Promise<readonly DebugBreakpoint[]>;
  ready: () => Promise<void>;
  threads: () => Promise<readonly DebugThread[]>;
  frames: (thread: number) => Promise<readonly DebugFrame[]>;
  scopes: (frame: number) => Promise<readonly DebugScope[]>;
  variables: (reference: number) => Promise<readonly DebugVariable[]>;
  resume: (thread: number) => Promise<void>;
  pause: (thread: number) => Promise<void>;
  stepOver: (thread: number) => Promise<void>;
  stepInto: (thread: number) => Promise<void>;
  stepOut: (thread: number) => Promise<void>;
  /* ends the program and its debugger */
  stop: () => Promise<void>;
  /* calls back with what the debugger tells; answers how to stop */
  on: (listener: (event: DebugEvent) => void) => () => void;
}
export interface HostDebug {
  /* debugs a program through the connection a tool made to its debugger: the breakpoints of the files it takes are
     set, it is told it is ready, and the Debug tool window shows it; false where the page offers no debugging, or a
     program is debugged already (said in the Problems by the tool) */
  start: (connection: DebugConnection) => Promise<boolean>;
  /* whether a program is debugged now */
  debugging: () => boolean;
}
/* What the page asks of the part that debugs (ide-debug): the breakpoints a file's lines show in the code editor,
   the line a program stopped at, and setting or taking away a breakpoint by a click beside a line */
export interface PageDebug {
  /* whether a file, by its address from the project's root, takes breakpoints: its ending is one a tool debugs */
  takes: (address: string) => boolean;
  marks: (address: string) => {
    readonly breakpoints: readonly DebugBreakpoint[];
    readonly stopped?: number | undefined;
  };
  toggle: (address: string, line: number) => void;
}
