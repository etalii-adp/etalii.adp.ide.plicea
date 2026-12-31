/* The contract between the page and its tools, in both directions, and nothing else: a tool reaches the page only
   through ToolHost, which the page provides (host.ts), and the page reaches a tool only through what a tool's folder
   gives its tool set as the page makes it of the tools' packages (src/core/loader/client/page-packages.ts, page-views.ts), whose
   shapes are the App side types below. checks.mjs holds both: a tool's folder imports nothing but src/core/client/portal/tool/ (host, kit and
   this file), the platform and the loader (src/core/platform/, src/core/loader/), the folders of other tools and packages; nothing of src/core/client/portal/tool/ imports a module
   that holds state of the window; and nothing outside the tool folders imports a file of one.

   This file declares and does nothing: it holds types alone. The shapes of the data a tool reads and hands back
   (an item, a sheet of the Properties, a document) are the model's (src/core/client/portal/ide/types.ts, src/core/storage/), named
   here as types only. A tool that needs more of the page adds it here, to every tool, and the page provides it.

   No member of it is meaningful for one tool alone (etalii.adp spec 110, FR-026): what a single tool needs of the page
   is no member of the contract, and what several tools are built from that is no part of the page (the form, flow,
   check and code designers, src/tools/base/library-designers/0.0.1/) they import themselves. test/unit/tool-interface.test.ts counts
   which tools use each member and refuses one that a single tool uses, unless it lists it with its reason. */
import type {
  DeepReadonly,
  DocMode,
  EditCommand,
  Edits,
  Item,
  ItemChecked,
  KindInfo,
  KindName,
  Point,
  ToolName,
  ToolProblem,
  ToolboxEntry,
  ToolboxGroup,
  Ways,
} from './types';
import type { MenuEntry } from './popups';
import type { Copied } from '../../storage/local/session-kept';
import type {
  Added,
  Done,
  FileState,
  FileText,
  ItemInDocument,
  LinkableDocument,
  ProjectStorage,
  RepositoryInfo,
  SizeInfo,
  Storage,
  UserFacts,
} from '../../storage';
import type { VNode } from 'preact';
import type { Language } from '../../platform/client/language';
import type { UpdateMethod } from '../../storage/local';

/* The shapes a tool and the page hand each other, which the parts of the tool kit (parts.ts) are built on. */

/* Where a tool keeps which of its ways it shows in: in its document, for the ways it names here, so that the next
   person who opens the document sees it as it was left. of reads it from a document, and set puts it into one. */
export interface KeptView<T> {
  among: readonly DocMode[];
  of: (doc: DeepReadonly<T> | null | undefined) => DocMode;
  set: (doc: T, view: DocMode) => void;
  empty: () => T;
}
/* Changes the document of the tool. Afterwards the tool shows it as it is now, and marks an element: the one that is
   named, or that pick answers once the change is made, none for '', and the one that was marked when nothing is
   said; with name, typing its name starts. by names the elements as the document the tool was drawn with has them: where
   another changed it since and they went elsewhere, by is given that document, and what changed since is kept beside
   what it made. Of a tool that asks where its elements are (asks), by is given the document as it is and what its
   elements are called in it (Named), and pick is named by where they are too. */
export type Change<T> = (
  by: (doc: T, named: Named) => void,
  pick?: string | (() => string | undefined),
  name?: boolean,
) => Promise<void>;
/* What the elements a change is about are called in the document it is made of: one, or several of which those that are
   gone are left out. Where the one, or every one of the several, is gone, the change is not made. */
export interface Named {
  readonly one: (element: string) => string;
  readonly all: (elements: readonly string[]) => string[];
  /* the same of one, and nothing where it is gone */
  readonly at: Moves['at'];
}
/* Where the elements of a document are in a later one: whether each is still where it was, and where one is now, which
   is nowhere for one that is gone. */
export interface Moves {
  readonly still: boolean;
  readonly at: (element: string) => string | undefined;
}
export type Followed<T> = (from: DeepReadonly<T>, to: DeepReadonly<T>) => Moves;
/* what the Toolbox adds to a tool: the entry, where on the plane of the diagram it was dropped, when it was, and the
   element that is marked */
export interface Adding {
  entry: string;
  /* where on the plane of a diagram it was dropped */
  at?: Point | undefined;
  /* where on the page it was dropped (clientX, clientY), as a tool that draws no plane (a map) finds its place by */
  dropped?: Point | undefined;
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
  add: (parent: Item, kind: KindName, folder?: string, file?: string) => Promise<Added>;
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
  ofKind: (kind: KindName) => Item[];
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
  /* the icon of an item as it is drawn everywhere: its own or its kind's, in its color */
  itemIcon: (item: Pick<Item, 'kind' | 'icon' | 'colour' | 'pseudo'>) => VNode;
  /* opens the icon picker at a point of the page, for a part of a tool's document that can have an icon; the icon that
     is chosen is told by its name, which ico draws, and none by an empty one */
  pickIcon: (asked: IconAsked, at: Point) => void;
}
/* what an icon is picked for: what that is called, the icon it has now, or an empty text, and what the choice of no
   icon is called */
export interface IconAsked {
  readonly name: string;
  readonly current: string;
  readonly none: string;
  readonly choose: (icon: string) => void;
}

/* ide-settings, the settings of the IDE (etalii.adp spec 116, FR-012, part D): what holds of a tool's settings on the
   levels of the project. A tool's backend and its form on disk read and write the settings files through
   ide-settings' service/public.ts and disk/public.ts */
export interface HostSettings {
  /* what holds of a setting of the tool of a kind (ToolSetting), at the most specific level that sets it, or its
     default; undefined for a setting the tool does not have */
  setting: (kind: KindName, key: string) => string | boolean | undefined;
  /* opens the Settings dialog at the tools, searched for these words, as the label of the tool that asks for a setting
     of its own, at the level of the person; `kept` is called once what they changed there is kept */
  open: (words: string, kept?: () => void) => void;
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
   avatar's figure (an icon name) and color (a color of the palette, by its name), where its pointer is and what it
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

export type { Language, ProjectStorage, Storage, UpdateMethod };
