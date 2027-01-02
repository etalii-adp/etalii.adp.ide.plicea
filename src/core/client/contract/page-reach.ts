/* What reaches from a tool into the page, and the parts and windows it adds. */
import type {
  DocMode,
  FailedStep,
  GitLog,
  Item,
  KindInfo,
  KindName,
  Offer,
  PropActions,
  PropSheet,
  Severity,
  ToolName,
  ToolboxEntry,
  ToolboxGroup,
  ViewMode,
  Ways,
} from './types';
import type { Done, FileNamed, ProjectStorage, Storage } from '../../storage';
import type { personal } from '../../storage/local';
import type { Popups } from './popups';
import type { HostToolbox } from './contract';
import type { Connecting, Wire } from '../../storage/collaborate/wire';
import type { CanvasDocument } from '../../storage/collaborate/canvas';
import type { SharedFindings } from '../../storage/collaborate/findings';

/* ------------------------------------------------------------------------------------------------------------------
   What a tool adds to the page itself, besides views of its items (etalii.adp spec 113, contracts/page-part.md): the
   Git tool window, the commit and the log are git storage's. The page hands such a part what it reaches of the page
   (PageReach), so that the part imports nothing of the shell; and it asks the part what only the part does (PageGit).
   ------------------------------------------------------------------------------------------------------------------ */

/* the window's state a part keeps, of the window's state as a whole */
export interface PartState {
  git: GitLog;
  commitMessage?: string | undefined;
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
  openAsText: (path: string, at?: { readonly line: number; readonly column?: number | undefined }) => Promise<void>;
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
    color: (item: Pick<Item, 'kind' | 'color' | 'pseudo'>) => string;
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
  readonly popups: Popups;
  /* what the page says where the computer of the program has no git it can run; without it, the part's own words */
  readonly gitMissing?: ((why: string) => void) | undefined;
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
    over?: Offer['over'],
  ) => Offer;
  /* the kinds of item a level takes, as entries, and the kind an entry stands for */
  kindEntries: (kinds: readonly KindName[]) => ToolboxEntry[];
  kindOf: (entry: string) => KindName;
  /* why nothing can be added to an item */
  lockedBy: (item: Item) => string;
  render: () => void;
}
/* a tool without a kind that serves the files of a project by their endings (ToolNamed.serves): its type, as its
   service is asked by, and what it is called */
export interface ServingTool {
  readonly tool: string;
  readonly name: string;
  readonly label: string;
  readonly serves: readonly string[];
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
  toolVersion?: (kind: KindName) => string | undefined;
  /* What a guest looks at that is no part of a document: the answer of a call a tool of the item lets guests look at, by
     the type of the tool ('' for that of its kind), as JSON; and the bytes of a file its document names. */
  callForGuest?: (item: Item, tool: string, name: string, args: string) => Promise<string>;
  bytes?: (item: Item, path: string) => Promise<Uint8Array>;
  /* the tool of a kind that Plicea does not come with, as a guest who agreed to run it is sent it, as JSON
     (src/core/loader/sent.ts) */
  toolSent?: (kind: KindName) => Promise<string>;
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
