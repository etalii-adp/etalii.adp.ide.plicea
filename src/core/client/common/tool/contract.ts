/* The contract between the page and its tools, in both directions, and nothing else: a tool reaches the page only
   through ToolHost, which the page provides (host.ts), and the page reaches a tool only through what a tool's folder
   gives its tool set as the page makes it of the tools' packages (src/core/loader/client/page-packages.ts, page-views.ts), whose
   shapes are the App side types below. checks.mjs holds both: a tool's folder imports nothing but src/core/client/common/tool/ (host, kit and
   this file), the platform and the loader (src/core/platform/, src/core/loader/), the folders of other tools and packages; nothing of src/core/client/common/tool/ imports a module
   that holds state of the window; and nothing outside the tool folders imports a file of one.

   This file declares and does nothing: it holds types alone. The shapes of the data a tool reads and hands back
   (an item, a sheet of the Properties, a document) are the model's (src/core/client/common/ide/types.ts, src/core/storage/), named
   here as types only. A tool that needs more of the page adds it here, to every tool, and the page provides it.

   No member of it is meaningful for one tool alone (etalii.adp spec 110, FR-026): what a single tool needs of the page
   is no member of the contract, and what several tools are built from that is no part of the page (the form, flow,
   check and code designers, src/tools/base/library-designers/0.0.1/) they import themselves. test/unit/tool-interface.test.ts counts
   which tools use each member and refuses one that a single tool uses, unless it lists it with its reason. */
import type { ComponentChild, VNode } from 'preact';
import type { Copied, personal, UpdateMethod } from '../../../storage/local';
import type {
  Added,
  Done,
  ItemInDocument,
  LinkableDocument,
  FileNamed,
  FileOf,
  FileState,
  FileText,
  ProjectStorage,
  RepositoryInfo,
  SizeInfo,
  Storage,
  UserFacts,
} from '../../../storage';
import type { Language, ToolLook } from '../../../platform/client/language';
import type { Connecting, Wire } from '../../../storage/collaborate/wire';
import type { CanvasDocument } from '../../../storage/collaborate/canvas';
import type { SharedFindings } from '../../../storage/collaborate/findings';
import type { GuestCollaboration } from '../../../storage/collaborate/guest';
import type { FormOf } from '../../../storage/collaborate/forms';
import type { Doing as Reported, Participant } from '../../../storage/collaborate/protocol';
import type {
  DeepReadonly,
  DocMode,
  EditCommand,
  GitLog,
  Edits,
  Item,
  KindInfo,
  KindName,
  Point,
  Falsy,
  PropGroup,
  PropActions,
  PropSheet,
  ToolboxEntry,
  ToolboxGroup,
  ItemChecked,
  ToolProblem,
  ShownProblem,
  FailedStep,
  Offer,
  Severity,
  ToolSetting,
  ToolName,
  View,
  ViewMode,
  Ways,
} from './types';
import type {
  closeNotice,
  copy,
  dialog,
  DialogExtras,
  menu,
  menuAt,
  MenuEntry,
  MenuItem,
  notice,
  popupAt,
  closePopup,
  toast,
} from '../popups';
import type { MenuLine } from '../popups.tsx';

/* The shapes a tool and the page hand each other, which the parts of the tool kit (parts.ts) are built on. */

/* Where a tool keeps which of its ways it shows in: in its document, for the ways it names here, so that the next
   person who opens the document sees it as it was left. of reads it from a document, and set puts it into one. */
export interface KeptView<T> {
  among: readonly DocMode[];
  of: (doc: DeepReadonly<T> | null | undefined) => DocMode;
  set: (doc: T, view: DocMode) => void;
  empty: () => T;
}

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
  named: (link: string | undefined) => Item | undefined;
  open: (item: Item, element?: string) => void;
  locked: boolean;
  change: Change<T>;
  up: (() => void) | undefined;
  /* the way to work that is chosen, where the tool offers ways (Select, Relation), and how another is chosen */
  way?: string;
  choose?: (way: string) => void;
}
/* Changes the document of the tool. Afterwards the tool shows it as it is now, and marks an element: the one that is
   named, or that pick answers once the change is made, none for '', and the one that was marked when nothing is
   said. */
export type Change<T> = (by: (doc: T) => void, pick?: string | (() => string)) => Promise<void>;
/* what the sheet of an element is made with: the item, the item a link names, how the document is changed, and
   whether nothing can be */
export interface Sheets<T> {
  host: ToolHost;
  item: Item;
  named: Shown<T>['named'];
  change: Change<T>;
  locked: boolean;
}
/* what the Toolbox adds to a tool: the entry, where on the plane of the diagram it was dropped, when it was, and the
   element that is marked */
export interface Adding {
  entry: string;
  /* where on the plane of a diagram it was dropped */
  at?: Point;
  /* where on the page it was dropped (clientX, clientY), as a tool that draws no plane (a map) finds its place by */
  dropped?: Point;
  picked: string;
  item: Item;
}

/* ------------------------------------------------------------------------------------------------------------------
   Tool side to page: what a tool may ask of the page it is drawn in. Every member belongs to one of the IDE's system
   tools (src/tools/ide/ide-<name>/, src/core/loader/system.ts), and a tool reaches it as host.<that tool>: the frame of the IDE
   (ide-shell), the hierarchy of the project (ide-hierarchy), the Properties (ide-properties), the Problems
   (ide-problems), the Toolbox (ide-toolbox), the collaboration of a document (ide-collaboration) and the icons
   (ide-symbols). A tool names in its
   needs the IDE tools it reaches so (test/unit/tool-interface.test.ts holds the two together). Each face says what it
   is for.
   ------------------------------------------------------------------------------------------------------------------ */

/* what changed of what a tool shows: its view (true unless it says otherwise), and the sheet of the Properties */
export interface Redraw {
  view?: boolean;
  sheet?: boolean;
}

/* the commands of the Edit menu the tool takes while it shows */
export interface HostEdits {
  takes: (edits: (() => Edits) | null) => void;
  entries: (which: readonly EditCommand[]) => MenuEntry[];
}

/* what was copied, kept across the tabs of the browser */
export interface HostClipboard {
  get: (of: string) => Copied | null;
  set: (what: Copied) => void;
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
    /* the document is the text of the file, which the tool reads and changes as { text } */
    text?: boolean;
    onto?: string;
    /* the same groups for every item, or an item's as they are now; search is what the Toolbox's field searches */
    offers?: readonly ToolboxGroup[] | ((item: Item) => readonly ToolboxGroup[]);
    search?: string;
    add?: (doc: T, adding: Adding) => string;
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
  /* changes the document of an item (held by holder where that is another), one command */
  edit: <T>(item: Item, empty: T, change: (doc: T) => void, holder?: Item) => Promise<unknown>;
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

/* ide-hierarchy, the hierarchy of the project as the window has it: its items and their documents, the kinds of the
   catalogue, which item is selected, and the one way a tool carries out a command on the stores. A tool reaches no
   store itself: it reads the documents of the open project and the lists of the catalogue through these, and asks for a
   change with act. Every member is spelled out here rather than borrowed from a store, so that a store that changes is
   refused where the page hands it to the tools (tool-host.ts), not changed for the tools without a word (modularity
   analysis F7). */
/* one text of saveFiles: an item's document, or a file beside the elements of a level by its path from the level */
export type SavedText =
  | { readonly item: Item; readonly text: string; readonly version: string }
  | { readonly owner: Item; readonly path: string; readonly text: string; readonly version: string };

export interface HostHierarchy {
  /* the document of an item as its tool reads it: null where it cannot be read, undefined until it arrives */
  doc: <T>(item: Item) => DeepReadonly<T> | null | undefined;
  /* what is known of the file of an item's document, and what of it is held here */
  state: (item: Item) => FileState | undefined;
  held: (item: Item) => FileState | undefined;
  /* calls back whenever a document arrives; answers how to stop */
  onArrive: (listener: () => void) => () => void;
  /* the text of a file beside the elements of a level, by the level and the file's path from its folder: undefined
     while it is on its way, and asked for again when the project changed (etalii.adp spec 112); outdated, the text it
     had is given while it is read again */
  file: (owner: Item, path: string, outdated?: boolean) => FileText | undefined;
  /* the bytes of a file of the project that the document of an item names by its path from the folder it is in, as the
     PDF file of a PDF document; refused where it is not there or lies outside the project */
  bytes: (item: Item, path: string) => Promise<Uint8Array>;
  /* the files of the project whose names have an ending, each by its path from the folder the document of an item is in */
  filesEnding: (item: Item, ending: string) => Promise<string[]>;
  /* adds a file to the folder the document of an item is in, one step of Undo, and answers its path from there: another
     name than was asked for where the folder has one of it, and nothing where it was refused, which the page said */
  addFile: (item: Item, name: string, bytes: Uint8Array) => Promise<string | undefined>;
  /* a change the tool has on its way that it did not hand to saveFiles yet, as one waiting for the change before it:
     Undo and Redo wait for it, so that they take back the last change rather than the one before it */
  onItsWay: (change: Promise<unknown>) => void;
  /* saves the text of such a file over the version it was read as, as a person's save of it, one step of Undo, and
     answers the version it is now; refused with conflict where the file changed meanwhile */
  saveFile: (owner: Item, path: string, text: string, version: string) => Promise<string>;
  /* saves several texts as one command and one step of Undo (etalii.adp spec 120): each the text of an item's document
     (item) or of such a file (owner and path), over the version it was read as; refused whole, with nothing written,
     where any of them changed meanwhile. Answers the versions in the order given. */
  saveFiles: (writes: readonly SavedText[], label?: string) => Promise<readonly string[]>;
  /* adds an item of a kind under another, as a command to carry out with act */
  add: (parent: Item, kind: string, folder?: string, file?: string) => Promise<Added>;
  /* sets a key the kind of a file item lets its entry in the .adp carry (an empty value takes it away), as a command to
     carry out with act: one step of Undo, as the Properties' rows of such keys set it (etalii.adp spec 117, FR-028) */
  setEntryKey: (item: Item, key: string, value: string) => Promise<Done>;
  /* a list the catalogue offers a choice from, by its name */
  options: (name: string) => readonly string[];
  /* carries out a command and says what came of it; null where it was refused, which was said */
  act: <T extends Done>(command: Promise<T>) => Promise<T | null>;
  /* says why something was not done */
  refused: (error: unknown) => void;
  /* runs an item whose kind runs (its tool.ts says run), as the Run menu does, and says what came of it */
  run: (item: Item) => Promise<unknown>;
  /* the items of the project */
  byId: (id: string) => Item | undefined;
  /* the item whose file a relative address in the document of another leads to, if any */
  byPath: (from: Item, address: string) => Item | undefined;
  /* the relative address of an item's file from the folder of another's, as byPath reads it back */
  addressOf: (from: Item, to: Item) => string;
  everyItem: () => readonly Item[];
  ofKind: (kind: string) => Item[];
  ofTool: (tool: ToolName) => readonly Item[];
  /* the repository a link reads, as it is named */
  repositoryOf: (link: NonNullable<Item['link']>) => string;
  /* why an item cannot be changed, or null */
  lockedWhy: (item: Item) => string | null;
  /* the link an item is read through, where it is read-only for that */
  readOnlyBy: (item: Item) => Item | null;
  /* why the file of an item cannot be written, or null */
  unwritable: (item: Item) => string | null;
  /* the kinds of the catalogue as the page has read them */
  kind: (name: KindName) => KindInfo;
  /* the selected item, selecting one, and showing one expanded */
  selected: () => Item;
  pick: (item: Item) => void;
  expand: (id: string) => void;
}

/* ide-symbols, the symbols of the IDE: what of the icons needs the page. The icon set itself, the icon picker and the
   icon of a command of a menu are ide-symbols' own (src/tools/ide/ide-symbols/0.0.1/client/public.ts), which a tool imports */
export interface HostSymbols {
  /* the icon of an item as it is drawn everywhere: its own or its kind's, in its colour */
  itemIcon: (item: Pick<Item, 'kind' | 'icon' | 'colour' | 'pseudo'>) => VNode;
}

/* ide-settings, the settings of the IDE (etalii.adp spec 116, FR-012, part D): what holds of a tool's settings on the
   levels of the project. A tool's backend and its form on disk read and write the settings files through
   ide-settings' service/public.ts and disk/public.ts */
export interface HostSettings {
  /* what holds of a setting of the tool of a kind (ToolSetting), at the most specific level that sets it, or its
     default; undefined for a setting the tool does not have */
  setting: (kind: string, key: string) => string | boolean | undefined;
  /* opens the Settings dialog at the tools, searched for these words, as the label of the tool that asks for a setting
     of its own, at the level of the person; `kept` is called once what they changed there is kept */
  open: (words: string, kept?: () => void) => void;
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

/* ide-problems, the Problems: what was found wrong with an item */
export interface HostProblems {
  /* says what the tool found wrong with the document of an item while it shows it, which the Problems tool window
     lists instead of a notice of the tool's own; each time it says all of it, and an empty list takes it away. A tool
     that was added to the item says who it is in from, so that what it finds stands beside what the item's own found */
  report: (item: Item, found: readonly ToolProblem[], from?: string) => void;
  /* says that something the person did to an item failed, in the Problems tool window instead of a notice: it stays
     an error of the item until the person dismisses it (etalii.adp's validation rules, Peter 2026-12-13) */
  failed: (item: Item, message: string) => void;
  /* how far the service's check of an item's files is, where the tool of its kind checks them as a whole (FolderChecks,
     src/core/platform/service/statement.ts), and what the last one came to; what it found is in the Problems */
  checked: (item: Item) => ItemChecked | undefined;
  /* told at once, and whenever what checked answers may be another, until let go */
  onChecked: (run: () => void) => () => void;
  /* shows the Problems; false where this page offers none */
  show: () => boolean;
}

/* ide-toolbox, the Toolbox: what it offers while the tool shows */
export interface HostToolbox {
  offers: (
    item: Item,
    onto: string,
    groups: readonly ToolboxGroup[],
    add: (entry: string, at?: Point) => void | Promise<void>,
    locked?: string,
    ways?: Ways,
    search?: string,
  ) => void;
  /* the kinds of item a level takes, as entries, and the kind an entry stands for */
  kindEntries: (kinds: readonly KindName[]) => ToolboxEntry[];
  kindOf: (entry: string) => KindName;
  /* why nothing can be added to an item */
  lockedBy: (item: Item) => string;
}
/* ide-links, linking items of several documents (Link, and Edit › Link › Find Potential Duplicates): the entry
   "Link" a diagram puts in the context menu of an item of its document, which opens the dialog where the item is
   linked with an item of another document. An element is named by its key in the document: its id, or, where it has
   none yet, the key that starts with @ that the tool's items form gives it (src/core/platform/service/items.ts). */
export interface HostLinks {
  /* the entry "Link" for an element of the document of an item; null where the page offers no linking */
  entry: (item: Item, key: string, disabled?: string | null) => MenuEntry | null;
  /* the documents of the project whose items can be linked, each with its items and how many documents hold each
     item's id, as they are now; none where the page offers no linking */
  documents: () => Promise<readonly LinkableDocument[]>;
  /* links items of several documents as one command, all called name, sharing the id of the one at target where none
     of them is linked yet; whether it was done (a refusal is said in the Problems) */
  link: (items: readonly ItemInDocument[], name: string, target: number) => Promise<boolean>;
  /* goes to where an element of the document of an item is linked: the one other document that holds it, opened with
     the element in view, or, where several do, the list of them under from, to pick one; nothing where none does */
  go: (item: Item, key: string, from: HTMLElement) => void;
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

/* The administration (ide-administration, etalii.adp spec 116, FR-001, part F): what the administration portal has
   and no project has (spec 101), its users, repositories and their sizes, each the portal's store's own, and what an
   administrator does to an account. Only the portal's own tools reach it; a page that is not the portal offers none of
   it, and refuses what an administrator does. */
export interface HostAdministration {
  readonly users: ReadonlyMap<string, UserFacts>;
  loadUsers: () => Promise<void>;
  readonly sizes: ReadonlyMap<string, SizeInfo>;
  loadSizes: () => Promise<void>;
  calculateSize: (id: string) => Promise<void>;
  stopSize: (id: string) => Promise<void>;
  repository: (repositoryId: string) => Promise<RepositoryInfo>;
  lockOut: (user: Item) => void;
  unlock: (user: Item) => void;
  setEmail: (user: Item, email: string) => void;
}

/* A participant of a collaboration as a tool draws it (spec 102, contracts/tool-contract.md): its short name, its
   avatar's figure (an icon name) and colour (a colour of the palette, by its name), where its pointer is and what it
   has selected, in the drawing's units and by object ids, the object it is drawing or moving meanwhile, in the tool's
   own form, its view (the middle and the zoom), and whom it follows. */
export interface Collaborator {
  readonly id: string;
  readonly name: string;
  readonly figure: string;
  readonly colour: string;
  readonly me: boolean;
  readonly away: boolean;
  readonly looks: boolean;
  readonly pointer?: Point;
  readonly selection: readonly string[];
  /* the object it is drawing or moving meanwhile, as the tool wrote it for others (Doing.live); the page carries it as
     it is */
  readonly live?: string;
  readonly view?: { x: number; y: number; zoom: number };
  readonly follows?: string;
}
/* what the others are doing in the document an item shows, while it is shared */
export interface Presence {
  readonly others: readonly Collaborator[];
  readonly me: Collaborator;
  /* whom this page follows, and the view it is to take */
  readonly following?: { id: string; view?: { x: number; y: number; zoom: number } };
  /* true where this page may only look */
  readonly looks: boolean;
}
/* what a tool reports of what this page is doing, where its document is shared; null takes a thing away */
export interface Doing {
  pointer?: Point | null;
  selection?: readonly string[];
  view?: { x: number; y: number; zoom: number };
  /* the object this page is drawing or moving meanwhile, written by the tool in a form of its own (a drawing writes it
     as the line its file would hold); null takes it away */
  live?: string | null;
}
/* a document shared with others while it shows (spec 102) */
export interface HostCollaborate {
  /* the entry "Collaborate" for the context menu of a document's canvas; null where the page offers none */
  offer: (item: Item) => MenuEntry | null;
  /* what the others are doing; null where the document is not shared */
  presence: (item: Item) => Presence | null;
  /* what this page is doing; sent where the document is shared, and nothing otherwise */
  report: (item: Item, what: Doing) => void;
  /* follows a participant, or stops following */
  follow: (item: Item, id: string | null) => void;
  /* calls back whenever the presence of an item changes, and when it starts or stops being shared; answers how to
     stop */
  watch: (item: Item, changed: () => void) => () => void;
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
     and asks its own service, as adp/code-net-analysis-sonar */
  call: <R>(item: Item, name: string, args?: Readonly<Record<string, unknown>>, tool?: string) => Promise<R>;
  /* true in the page of a guest of a collaboration, who only looks: the host answers the calls the tool lets guests
     look at (ToolCall.looked) and no other, and pushes nothing */
  readonly forGuest: boolean;
  /* told what the service of a kind (its type, as adp/ai-anthropic-project) pushes under a topic, until let go */
  on: (kind: string, topic: string, run: (body: unknown) => void) => () => void;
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
  marks: (address: string) => { readonly breakpoints: readonly DebugBreakpoint[]; readonly stopped?: number };
  toggle: (address: string, line: number) => void;
}

/* ------------------------------------------------------------------------------------------------------------------
   What a tool adds to the page itself, besides views of its items (etalii.adp spec 113, contracts/page-part.md): the
   Git tool window, the commit and the log are git storage's. The page hands such a part what it reaches of the page
   (PageReach), so that the part imports nothing of the shell; and it asks the part what only the part does (PageGit).
   ------------------------------------------------------------------------------------------------------------------ */

/* the window's state a part keeps, of the window's state as a whole */
export interface PartState {
  git: GitLog;
  commitMessage?: string;
  /* the severities the Problems show */
  shownSeverities: Record<Severity, boolean>;
  /* what is selected, and the item the document area shows */
  readonly selected: Item;
  readonly document: Item;
  /* the conversation the Agent tool window shows, and whether it lists the conversations instead */
  conversationId: string;
  showsConversations: boolean;
}
/* what a part keeps for itself beside the window's state: read() where it is drawn, changed() where it changed */
export interface PartOwn {
  read: () => void;
  changed: () => void;
}
/* the tool windows a part draws */
export type PartWindow = 'git' | 'commit' | 'problems' | 'toolbox' | 'properties' | 'agent' | 'debug' | 'console';
/* What the page hands a part when it starts it: the window's state, the storage of the page, the model of the open
   project, opening, the tool windows, the kinds, the keys, the page's editors of differences and conflicts, and its
   popups. Each is the page's own, read when it is used. */
export interface PageReach {
  readonly state: PartState;
  update: <K extends keyof PartState>(member: K, change: (copy: PartState[K]) => void) => void;
  own: () => PartOwn;
  storage: () => Storage;
  project: () => ProjectStorage;
  /* carries a command out, says why it was refused where it was, and reads git again where it changed */
  act: <T extends Done>(command: Promise<T>) => Promise<T | null>;
  /* what a refusal that offers another step asks, by the method of that step */
  onAction: (method: string, ask: () => void) => void;
  refused: (error: unknown) => void;
  /* says what failed of what was done in the Problems, or in a notice where the page shows none (failed.ts) */
  failed: (message: string, step?: FailedStep, item?: Item) => void;
  /* the person's own choices of this browser */
  readonly personal: typeof personal;
  /* what a part keeps in this browser alone under a name, as the breakpoints of a project (null forgets it) */
  readonly looks: { get: (name: string) => unknown; set: (name: string, look: unknown) => void };
  /* where the commits of a project stay where it has no remote, and whether the page visits a clone */
  commitsStay: () => string;
  visitsClone: () => boolean;
  readonly model: {
    asText: (item: Item) => boolean;
    byId: (id: string) => Item | undefined;
    crumbsOf: (item: Item) => Item[];
    fileUnder: (owner: Item, name: string) => Item;
    linkedRepos: () => Item[];
    storedAsFiles: (item: Item) => boolean;
    /* why nothing can be added to an item: it is a repository linked from elsewhere, or in one, or the storage shows
       its document and does not change it, and says why */
    lockedBy: (item: Item) => string;
    /* whether an item is still in the hierarchy, the item a file of the File System view belongs to, and the root */
    alive: (item: Item) => boolean;
    ownerOf: (item: Item) => Item;
    root: () => Item;
  };
  /* what the Properties tool window shows (ide-properties): the selected item and the sheet of a tool's part that was
     picked, read where the window is drawn, so that it is drawn again when either changes or a tool's sheet did; the
     sheet of an item, and what its controls do; the way an item shows in the Explorer, its branches and tags, and the
     words for the ref that is checked out */
  readonly properties: {
    /* kept is the sheet as it was picked, which stays the same while the picked part is drawn again: the elements of
       the sheet are made new only for another one */
    shown: () => { item: Item; picked: PropSheet | null; kept: PropSheet | null };
    sheetOf: (item: Item) => PropSheet;
    on: (item: Item) => PropActions;
    modeOf: (item: Item) => ViewMode;
    showAll: (item: Item) => boolean;
    refsOf: (item: Item) => readonly string[];
    readonly asCheckedOut: string;
    /* the sheet of the part of a tool that was picked in the document that shows, if one was */
    picked: () => PropSheet | null;
  };
  open: (item: Item, mode?: DocMode) => void;
  /* draws the document that shows again, as after what a part marks in it changed (the breakpoints of ide-debug) */
  redrawDocument: () => void;
  /* the tools that serve files by their endings, as the page was given them, and the Settings at the tools */
  serving: () => readonly ServingTool[];
  /* those of them that are off because they do not run where this Plicea does, as a language whose language service
     is a program in the online version: their files are served on a person's own computer */
  servingElsewhere: () => readonly ServingTool[];
  openToolSettings: () => void;
  /* tells of every change of the settings that hold for the open project, at any level; answers how to stop */
  onSettings: (run: () => void) => () => void;
  /* opens a file of the project, by its path from the project's root folder, as text, at a line and column of it where
     one is given (etalii.adp spec 117, FR-013) */
  openAsText: (path: string, at?: { readonly line: number; readonly column?: number }) => Promise<void>;
  /* a tool window's body, the whole of it, showing it, and whether this page offers it at all */
  readonly windows: {
    body: (id: PartWindow) => HTMLElement;
    element: (id: PartWindow) => HTMLElement;
    show: (id: PartWindow) => void;
    offered: (id: PartWindow) => boolean;
  };
  readonly kinds: {
    /* a kind by its name (no list of them: every name answers, an unknown one as a plain file) */
    readonly of: Readonly<Record<KindName, KindInfo>>;
    /* every kind of the catalogue, in its order */
    all: () => readonly KindInfo[];
    colour: (item: Pick<Item, 'kind' | 'colour' | 'pseudo'>) => string;
    /* the word for what a tool is: a diagram, a designer or an editor */
    word: (tool: ToolName) => string;
  };
  readonly editors: {
    /* the annotations of the code editor, of which commit wrote each line */
    annotate: (item: Item, on?: boolean) => void;
    diffLocal: (file: FileNamed, name: string, was?: string) => void;
    diffOfCommit: (
      file: FileNamed,
      name: string,
      commit: { readonly hash: string; readonly parents: readonly string[] },
      was?: string,
      root?: string,
    ) => void;
    diffWithLocal: (file: FileNamed, name: string, at: string, called?: string) => void;
    askConflicts: () => void;
  };
  readonly popups: {
    menu: typeof menu;
    menuAt: typeof menuAt;
    popupAt: typeof popupAt;
    closePopup: typeof closePopup;
    dialog: typeof dialog;
    notice: typeof notice;
    closeNotice: typeof closeNotice;
    toast: typeof toast;
    copy: typeof copy;
    MenuLine: typeof MenuLine;
  };
  /* what the page says where the computer of the program has no git it can run; without it, the part's own words */
  readonly gitMissing?: (why: string) => void;
  /* what a collaboration needs of the page that hosts it */
  readonly sharedPage: SharedPage;
}
/* What the page asks of the part that holds the Toolbox (ide-toolbox): what the document area offers from here on, an
   offer made of an item, the kinds of item a level takes as entries, and drawing it again */
export interface PageToolbox extends HostToolbox {
  show: (what: Offer | null) => void;
  offerFor: (
    item: Item,
    what: string,
    onto?: string,
    groups?: readonly ToolboxGroup[],
    add?: Offer['add'],
    locked?: string,
    ways?: Ways,
    search?: string,
  ) => Offer;
  render: () => void;
}
/* What the page asks of the part that holds the Problems (ide-problems): what the tools report they found wrong with the
   documents they show, and every problem there is now, which the Problems, the status bar, the Explorer and the
   Properties list alike */
export interface PageProblems {
  report: (item: Item, found: readonly ToolProblem[], from?: string) => void;
  now: () => readonly ShownProblem[];
  /* how far the service's check of an item's files is, where its tool checks them as a whole */
  checked: (item: Item) => ItemChecked | undefined;
  /* shows the window of the Problems; false where the page offers none */
  show: () => boolean;
  /* lists a failure of something that was done as an error of an item (the root where it is of no item), with a step
     that takes it again where there is one, and shows the Problems; false where this page shows no Problems, which
     says it in a notice then */
  failed: (message: string, item?: Item, step?: FailedStep) => boolean;
}
/* What the page asks of the part that holds git's window (ide-git): the commands of the title bar, its keys and the
   Explorer. */
export interface PageGit {
  update: () => void;
  askUpdate: () => void;
  push: () => void;
  manageRemotes: (root?: string) => void;
  noRemote: () => string;
  newBranch: () => void;
  branches: (button: HTMLElement, commands: readonly MenuItem[]) => void;
  history: (file: FileNamed, name: string) => void;
  commitShown: (hash: string) => void;
}
/* What the page asks of the part that holds the Commit tool window (ide-commit): committing and rolling back. */
export interface PageCommit {
  commit: (files?: readonly FileOf[]) => void;
  rollback: (files: readonly FileOf[]) => void;
  rollbackSelected: () => void;
}
/* What the page asks of a collaboration where several documents are shared together, as an area with what is under
   it: who looks where, which the Explorer shows, and where a page that follows another is led */
export interface PageFollowing {
  /* the others by the id of the document each looks at now, which the Explorer shows beside its item; the same map
     while nobody moved to another */
  places: () => ReadonlyMap<string, readonly Collaborator[]>;
  /* where this page, showing an item, follows another who looks at another of the documents now: the id of that
     document, which the page opens; undefined otherwise */
  leads: (item: Item) => string | undefined;
  /* calls back whenever anything of any collaboration of the page changed, as another moving to another document;
     answers how to stop */
  watchAll: (changed: () => void) => () => void;
}
/* What the page asks of the part that shares documents (etalii.adp spec 113, PageSharing): whether and with how many an
   item is shared, Undo in a shared document, a change the host made, and the end of every sharing. A page whose tools
   share nothing asks an empty one. */
export interface PageSharing {
  /* the capability a tool asks for to offer Collaborate and to draw the others' presence */
  readonly collaborate: HostCollaborate;
  /* who looks where, and where a page that follows another is led */
  readonly whereabouts?: PageFollowing;
  /* how many take part in an item that is shared, and 0 for one that is not */
  sharedBy: (item: Item) => number;
  /* whether an item is shared */
  shares: (item: Item) => boolean;
  /* a tab of a document was closed: a document shared on its own is shared no longer; a hierarchy stays shared */
  closed: (item: Item) => void;
  /* ends every sharing, as the page is left or signed out of */
  stopAll: () => void;
  /* calls back whenever a sharing starts, stops, or someone joins or leaves one */
  watch: (changed: () => void) => void;
  /* what is shared, in one text that changes when it does */
  summary: () => string;
  /* takes the host's last step in a shared document back, or does it again: why not, where it could not; undefined
     where the document is not shared on its own */
  undo: (item: Item, again: boolean) => Promise<string | undefined> | undefined;
  /* what Undo and Redo take back and make again there; undefined where the document is not shared on its own */
  labels: (item: Item) => { undo: string; redo: string } | undefined;
  /* the host changed a shared document: false where it is not shared, and it is written as any other */
  changed: (item: Item, doc: unknown, label: string, from?: unknown) => Promise<boolean>;
}
/* What the shared view of a guest asks of the part that shares documents: the presence it draws of the others */
export interface GuestPresenceOf {
  roster: (participants: readonly Participant[]) => void;
  presence: (by: string, doing: Reported) => void;
  changed: () => void;
  readonly collaborate: HostCollaborate;
  readonly whereabouts?: PageFollowing;
}
/* a tool window a part draws, with the stores of the page it reads: it is drawn again when they change */
export interface PartDrawn {
  readonly window: PartWindow;
  readonly stores: readonly string[];
  draw: () => void;
  /* Where a tool window can show as a document of the document area as well (the "Document panel" of the menu of its
     button and its header): what it has there. What they read is read where the document area is drawn, so it is drawn
     again when that changed. */
  document?: () => WindowDocument;
}
/* What a tool window that shows as a document has: the buttons that stand where a document has the ways it shows, in
   their order, and the buttons it has beside the breadcrumbs, at their right, each as its icon */
export interface WindowDocument {
  readonly ways: readonly WindowButton[];
  readonly side?: readonly WindowButton[];
}
/* a button of a tool window that shows as a document, where a document has the ways it shows: what it says, its icon,
   whether it is on, and what it does */
export interface WindowButton {
  readonly label: string;
  readonly icon: string;
  readonly on?: boolean;
  run: () => void;
}
/* a tool without a kind that serves the files of a project by their endings (ToolNamed.serves): its type, as its
   service is asked by, and what it is called */
export interface ServingTool {
  readonly tool: string;
  readonly name: string;
  readonly label: string;
  readonly serves: readonly string[];
}
/* What the page asks of the part for languages (ide-language, etalii.adp spec 126, contracts/page-language.md): the
   code editor tells it the text of a file as it shows, and the status bar says how the language of the shown file is.
   Files are named by their address from the project's root. A page given none shows the editor as before. */
export interface PageLanguage {
  /* the language a file is of, where a tool serves its ending, and how its language service is, as far as is known */
  serves: (
    address: string,
  ) => { readonly name: string; readonly state: string; readonly offers: readonly string[] } | undefined;
  /* the text of a file as it shows, at each change of it; it is told on a little later, and not on the key's own turn */
  shown: (item: Item, address: string, text: string) => void;
  /* what the language service found in a file, with where each finding ends: what the editor underlines */
  marks: (address: string) => ReadonlyArray<{
    readonly line: number;
    readonly column: number;
    readonly endLine: number;
    readonly endColumn: number;
    readonly severity: 'error' | 'warning' | 'remark';
    readonly message: string;
    /* the name of the rule that found it, as `CS0219`; a remark that is only a hint; and what it is about being not
       needed (drawn faded) or not to be used any more (struck through) */
    readonly code?: string;
    readonly hint?: boolean;
    readonly unneeded?: boolean;
    readonly deprecated?: boolean;
  }>;
  /* what the status bar says of the language of a file, where it is served: a few words, what they mean, and the menu
     its button opens (its state, version and memory, Restart, and the way to its settings) */
  status: (address: string) => { readonly text: string; readonly title: string; menu: () => MenuEntry[] } | undefined;
  /* What the language service says of a place in a file as it shows now, lines and columns from 1: each is asked only
     where `serves` lists it among the offers, is told the text that shows first, and answers nothing where the text is
     another by the time the answer is there, or the language service says nothing. */
  /* what stands at a place, as plain text */
  describe: (address: string, line: number, column: number) => Promise<{ readonly text: string } | undefined>;
  /* what can be written at a place: each with the text that takes the place of what is from `from` to `to` */
  complete: (address: string, line: number, column: number) => Promise<PageCompleted | undefined>;
  /* where the name at a place is defined, and where it is used, each with the text of its line where that was read */
  definition: (address: string, line: number, column: number) => Promise<readonly PagePlace[]>;
  uses: (address: string, line: number, column: number) => Promise<readonly PagePlace[]>;
  /* Another name for the name at a place, in every file that uses it: the files that change, with the places in each.
     Without `apply` nothing changes; with it they change as one step of the history, all or none. Refused with the
     reason where it cannot be done */
  rename: (address: string, line: number, column: number, to: string, apply: boolean) => Promise<PageRenamed>;
  /* The ways the language service offers at a place: the fixes of what it found there, and other changes of the code
     there, a group with the ways in it. `fix` makes the change of one, by its number and title as listed, as one step
     of the history; refused with the reason where it cannot be done, as where the ways are others by now. */
  fixes: (address: string, line: number, column: number) => Promise<readonly PageFix[]>;
  fix: (address: string, line: number, column: number, id: string, title: string) => Promise<PageRenamed>;
}
/* a way a language service offers at a place: a fix of what it found there, or another change of the code */
export interface PageFix {
  readonly id: string;
  readonly title: string;
  readonly kind: 'fix' | 'change';
  readonly nested?: readonly PageFix[];
}
/* what a rename changes, or would */
export interface PageRenamed {
  readonly files: ReadonlyArray<{ readonly file: string; readonly changes: number }>;
  readonly applied: boolean;
}
/* a place in a file of the project, as a language service names it */
export interface PagePlace {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly text?: string;
}
/* what a language service offers to write at a place */
export interface PageCompleted {
  readonly items: ReadonlyArray<{
    readonly label: string;
    readonly detail?: string;
    readonly insert: string;
    readonly from: { readonly line: number; readonly column: number };
    readonly to: { readonly line: number; readonly column: number };
  }>;
  readonly more: boolean;
}
/* What a tool adds to the page: started once the page shows its project, its windows drawn as the page draws them */
export interface PagePart {
  /* what the part serves the IDE (git storage serves 'git'), and what a part shows of what another serves: a part that
     uses what no part of the page serves is left out of the page, as the Git and Commit tool windows are without git
     storage */
  readonly serves?: string;
  readonly uses?: string;
  /* the kinds whose tools the part is for, as those whose tools debug a program (ide-debug): it is on the page while the
     tool of one of them is there and switched on, and left out while none is */
  readonly forKinds?: (kind: KindInfo) => boolean;
  /* the folder of the tool whose part it is, as the page's source of the tools says it (page-tools.ts) */
  readonly tool?: string;
  start?: (reach: PageReach) => void;
  readonly drawn?: readonly PartDrawn[];
  /* what a part does when the selection, or the part of a tool that was picked, changed */
  readonly follows?: () => void;
  readonly git?: PageGit;
  readonly commit?: PageCommit;
  readonly sharing?: PageSharing;
  readonly problems?: PageProblems;
  readonly toolbox?: PageToolbox;
  readonly links?: PageLinks;
  readonly debug?: PageDebug & { readonly host: HostDebug };
  readonly language?: PageLanguage;
  /* the presence the shared view of a guest draws, of the guest's collaboration */
  guest?: (collaboration: GuestCollaboration) => GuestPresenceOf;
  /* how each kind of item is shared, as the tools this page is given say it, made with what the part hands them */
  readonly formOf?: FormOf;
}
/* what a collaboration needs of the page that hosts it (spec 102): the page builds it and hands it to collaborate's part */
export interface SharedPage {
  /* the document of an item as the page holds it: undefined while it is on its way */
  doc: (item: Item) => unknown;
  /* writes it for a collaboration, as no command of the history */
  write: (item: Item, doc: unknown) => Promise<void>;
  /* The text of the file of an item, undefined while it is on its way and null where it is no text that is shared, and
     writing it for a collaboration: what a document that is shared as the text of its file needs (SharedForm, ofText) */
  text?: (item: Item) => string | null | undefined;
  writeText?: (item: Item, text: string) => Promise<void>;
  /* the item as it is now, which a rename or a move changed */
  now: (item: Item) => Item | undefined;
  /* an item the page knows, by its id */
  byId?: (id: string) => Item | undefined;
  /* tells the page that a document it holds may have changed; answers how to stop */
  onArrive: (listener: () => void) => () => void;
  /* draws the document again, once it changed */
  redraw: () => void;
  /* a wire into a room; the connection is loaded once it is first asked for */
  wire: (room: string, connecting: Connecting) => Wire | Promise<Wire>;
  /* the address of the shared view */
  sharedView: () => string;
  /* the version of the tool the project makes the documents of a kind with, by the name of the kind, where the page
     knows it: the guests of a collaboration are told, and one whose page has another takes no part */
  toolVersion?: (kind: string) => string | undefined;
  /* What a guest looks at that is no part of a document: the answer of a call a tool of the item lets guests look at, by
     the type of the tool ('' for that of its kind), as JSON; and the bytes of a file its document names. */
  callForGuest?: (item: Item, tool: string, name: string, args: string) => Promise<string>;
  bytes?: (item: Item, path: string) => Promise<Uint8Array>;
  /* What a hierarchy that is shared needs besides: the children of an item that holds items, read and kept up to date
     while holder holds them, as far as they were read; the canvas of a level, with the places of the cards of the
     items named and the arrows between them; a way to write it; and a call whenever the page drew anything again. */
  children?: (item: Item, holder: object) => readonly Item[] | undefined;
  release?: (holder: object) => void;
  canvas?: (level: Item, shown: ReadonlySet<string>) => CanvasDocument;
  writeCanvas?: (level: Item, before: CanvasDocument, after: CanvasDocument) => Promise<void>;
  onChanged?: (listener: () => void) => () => void;
  /* what the checks of the project found in the items named, as the guests they are shared with are told it */
  findings?: (items: readonly Item[]) => SharedFindings;
  /* A file of an item's level, as the page has it (undefined while it is on its way), and saving one over the version
     it was read as: what a document whose form shares files of its level needs (SharedForm, `files`). */
  file?: (owner: Item, path: string) => SharedFile | undefined;
  /* those of some files of an item's level that git ignores, which are not shared */
  ignored?: (owner: Item, paths: readonly string[]) => Promise<readonly string[]>;
  /* the same file read anew, as where a save of it was refused because it is another by now */
  fileNow?: (owner: Item, path: string) => Promise<{ text: string; version: string }>;
  saveFile?: (owner: Item, path: string, text: string, version: string) => Promise<unknown>;
}
/* a file of a level as a collaboration reads it */
export interface SharedFile {
  text: string;
  version: string;
  /* why it is not shared as text: it is none, or it could not be read */
  notText: string;
  /* whether the page can save it */
  writable: boolean;
}

/* ------------------------------------------------------------------------------------------------------------------
   Page to tool side: what a tool set gives the page, each by a tool's folder.
   ------------------------------------------------------------------------------------------------------------------ */

/* a way a tool shows an item in, apart from the text editor */
export type ShownWay = Exclude<DocMode, 'editor'>;

/* A run configuration a tool offers the title bar, as Rider's and IntelliJ's run widget lists them (Peter, 2026-12-20):
   what it is called and its icon, the heading All Configurations lists it under, and what Run, Debug and Stop do. Its
   id stays the same between visits, so that the one a person chose and the ones they ran last are found again. */
export interface RunConfiguration {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly group: string;
  run: () => void;
  /* where it can be started to be debugged */
  readonly debug?: () => void;
  /* while what it started runs: how it is stopped */
  readonly stop?: () => void;
}
/* the views of a tool set (src/core/loader/client/page-views.ts) */
export interface ToolViews {
  viewOf: (kind: string) => Tool | undefined;
  /* the ways a kind shows in, those its own tool shows and after them those other tools add to it; with an item, only
     the ways of the tools added to it (Item.tools) among those that show only where they were added */
  showsOf: (kind: string, item?: Item) => readonly ShownWay[];
  /* what draws a way another tool adds to a kind (ToolClient.adds), where it is one; a page whose tools add none says
     nothing */
  addedOf?: (kind: string, way: ShownWay, item?: Item) => Tool | undefined;
  /* the folder of the tool that adds a way to a kind, where another tool adds it */
  addedByOf?: (kind: string, way: ShownWay, item?: Item) => string | undefined;
  /* the tools a person can add to an item (AddedWay.added), each by its type and the name they add it by; a page whose
     tools add none says nothing */
  addableTo?: (item: Item) => readonly AddableTool[];
  /* of whatever document the tool has: the tool reads its own */
  // oxlint-disable-next-line typescript/no-explicit-any -- one slot holds the form of every tool's own document type, read and written both ways, so no one type fits
  keptOf: (kind: string) => KeptView<any> | undefined;
  ownTextOf: (kind: string) => boolean;
  textFileOf: (kind: string) => string | undefined;
  /* the small picture on the card of an item on a canvas, where its tool draws one of its own */
  thumbOf: (kind: string) => (() => VNode) | undefined;
  /* what the tool of a kind shows at the right of the breadcrumbs while an item of it shows on the canvas of a level
     (ToolClient.beside), where it has any; a page whose tools have none says nothing */
  besideOf?: (kind: string) => ((props: { item: Item; host: ToolHost }) => VNode | null) | undefined;
  /* the settings of the tool of a kind, where it has any; a page whose tools have none says nothing */
  settingsOf?: (kind: string) => readonly ToolSetting[];
  /* the tools without a kind that have settings of their own, as OSM Overpass, each with what it is called and its
     settings, as far as they came; a page whose tools have none says nothing */
  namedTools?: () => readonly NamedSettings[];
  /* the tools without a kind that serve files by their endings, as the language tools, as far as they came */
  servingTools?: (off?: boolean) => readonly ServingTool[];
  /* what the files of those tools look like in the text editor (ToolClient.look), as far as they came, of those the
     project runs none of as well */
  looks?: () => readonly ServedLook[];
  /* what the context menu of an item of a kind offers beside what every item has, where its tool offers more */
  menuOf?: (kind: string) => (item: Item, host: ToolHost) => readonly MenuEntry[];
  /* the run configurations the items of a kind offer the title bar, where its tool offers any */
  runsOf?: (kind: string) => ((items: readonly Item[], host: ToolHost) => readonly RunConfiguration[]) | undefined;
  /* the kinds other tools offer run configurations for, as far as those tools came */
  runsAddedTo?: () => readonly string[];
}
/* a tool a person can add to an item: its type without a version, and its name as they add it */
export interface AddableTool {
  readonly tool: string;
  readonly label: string;
}
/* a tool without a kind that has settings of its own: the name they are kept under, what its row is called, and them */
export interface NamedSettings {
  readonly name: string;
  readonly label: string;
  readonly settings: readonly ToolSetting[];
  /* its folder (data-gis-osm-overpass), where the page knows it */
  readonly tool?: string;
}
/* what the files a tool serves look like: what the tool is called (ToolNamed), their endings and their look */
export interface ServedLook {
  readonly name: string;
  readonly serves: readonly string[];
  readonly look: ToolLook;
}
/* what the Properties say of an item of a kind beside what they say of every item (src/core/loader/client/page-views.ts) */
export interface ToolProperties {
  linkedOf: (item: Item, host: ToolHost) => PropGroup | false;
  propertiesOf: (item: Item, host: ToolHost) => PropGroup | false;
}
/* what keeps a tool from reading a document, by its kind (the reads of each tool's package) */
export type ToolReads = Readonly<Record<string, (document: unknown) => string | undefined>>;

export type { Language, ProjectStorage, Storage, UpdateMethod };
