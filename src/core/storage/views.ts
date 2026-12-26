/* What a page gets from the stores: plain shapes it reads and never writes. An item is the same object for as long as
   it exists, so a page can keep hold of it; a store brings it up to date in place when the backend tells of a change.
   Every field is read-only: a page changes something by asking a store, which asks the backend. */

export type KindName = string;
/* a tool of the document area, as a kind of item that opens in one names it (the tool.ts of the tool's folder);
   the tools are the catalogue's, and no list of them is kept here */
export type ToolName = string;
export type ToolWord = 'Diagram' | 'Designer' | 'Editor';

export interface KindInfo {
  readonly name: KindName;
  readonly label: string;
  readonly icon: string;
  readonly colour: string;
  /* its type, the media type its files name it by (adp/<tool>@<version>) */
  readonly type?: string;
  /* how an item of this kind is stored: a file suffix, the files of its folder, or '@' for inside its parent's file */
  readonly stored?: string | readonly string[];
  readonly tool?: ToolName;
  /* its tool reads and writes real files: it opens in that tool wherever its file is */
  readonly files?: boolean;
  /* the document its tool reads is the text of its file as it is */
  readonly text?: boolean;
  /* its file is no text: the document is the file's bytes, as one text in base64 */
  readonly binary?: boolean;
  /* the other endings a file of it may have */
  readonly also?: readonly string[];
  /* an item of it can be started: the Run menu lists the items of such kinds */
  readonly runs?: boolean;
  /* the endings of the files whose programs its tool debugs: the code editor offers breakpoints beside their lines */
  readonly debugs?: readonly string[];
  /* its tool builds, tests or runs something whose output the Console tool window shows */
  readonly outputs?: boolean;
  /* an item of it adds nothing to its folder but holds items: a plain folder of a level can be made into one */
  readonly inherits?: boolean;
  /* a plain file of a level whose name ends in its stored ending can be made an item of it, keeping the file */
  readonly adopts?: boolean;
  /* an item of it can show on its level's canvas as a note whose text is its file, in the place of its card */
  readonly notes?: boolean;
  /* the keys the entry of one of its files may carry, in their order, with the values each may take where it is one
     of some (etalii.adp spec 117, FR-016) */
  readonly entryKeys?: ReadonlyArray<{
    readonly key: string;
    readonly choices: readonly string[];
    readonly title?: string;
  }>;
}

/* modified, or added and not committed */
/* what git says of a file: modified, added, deleted, renamed, unversioned, or in conflict */
export type Vcs = 'M' | 'A' | 'D' | 'R' | 'U' | 'C';
export type ViewMode = 'logical' | 'files';
export type Severity = 'error' | 'warning' | 'info';
export interface Point {
  readonly x: number;
  readonly y: number;
}

/* a repository linked in at an item and following a branch or a tag: one from outside the project, or the project's
   own, named by a dot, with the folder in it whose project is linked */
export interface RepoLink {
  readonly repo: string;
  readonly ref: string;
  readonly refs: readonly string[];
  readonly resolved: string;
  readonly root?: string;
  /** true where the folder is read as it is checked out: what is under the link is changed there */
  readonly editable?: boolean;
  /** the name the files of what it leads to go by, where they are named after their folder */
  readonly called?: string;
}

export type Relation = readonly [from: Item, to: Item, label: string];

/* A note on a level's canvas: where it is and how large, its colour by name, its text as Markdown, and who added it and
   when. A note of an item (of) shows that child of the level in the place of its card: its text is the item's file,
   and text is empty. */
export interface Note {
  readonly id: string;
  readonly of?: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly colour: string;
  readonly text: string;
  readonly author: string;
  readonly addedAt: Date;
}
/* where a note is and how large */
export interface NoteBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
/* what of a note is changed: only what is given */
export interface NoteChange {
  readonly box?: NoteBox;
  readonly colour?: string;
  readonly text?: string;
}

/* One item of the hierarchy. Every item has an id, a name, a kind and a parent; the rest is there for the items it
   applies to. */
export interface Item {
  /* a ShortGuid: it stays the same when the item is renamed or moved */
  readonly id: string;
  readonly name: string;
  readonly kind: KindName;
  readonly parent: Item | null;
  /* for an item that holds items: the children that were read, and how many there are, read or not */
  readonly children?: readonly Item[];
  readonly childCount?: number;
  /* an icon chosen for this item, in place of the icon of its kind, and a colour chosen for its icon */
  readonly icon?: string;
  readonly colour?: string;
  /* the keys its kind lets the entry of its file carry, with their values (etalii.adp spec 117, FR-016) */
  readonly entryKeys?: Readonly<Record<string, string>>;
  /* the tools added to it, as the .NET XUnit Tests to a solution: each the type of a tool without a version, as
     adp/code-net-tests-xunit; the ways they add show on it alone */
  readonly tools?: readonly string[];
  /* made and not yet given content */
  readonly fresh?: boolean;
  /* a level: the kinds it takes, and the repository it comes from */
  readonly accepts?: readonly KindName[];
  readonly link?: RepoLink;
  /* a level on the canvas: the flows between its children */
  readonly flows?: ReadonlyArray<readonly [from: Item, to: Item]>;
  /* an application's source: the name it has on disk where that is not made from the item's name, the files its folder
     holds beside its items, and the ones git ignores */
  readonly file?: string;
  readonly files?: readonly string[];
  readonly ignoredFiles?: readonly string[];

  /* from the levels: how it shows where it has a setting of its own, the layout its canvas shares, the places of the
     cards a person moved, and the notes on its canvas */
  readonly mode?: ViewMode;
  readonly showAll?: boolean;
  readonly shared?: ReadonlyMap<string, Point>;
  readonly own?: ReadonlyMap<string, Point>;
  readonly notes?: readonly Note[];

  /* from git: whether it has changes that are not committed, and who last changed it */
  readonly vcs?: Vcs;
  readonly lastChange?: string;

  /* from the content of an ontology model: its relations; and for an entity type its attributes as "name: type", which
     of them are required, the model it is defined in when it is a reference, and its place in the diagram */
  readonly relations?: readonly Relation[];
  readonly attributes?: readonly string[];
  readonly required?: readonly boolean[];
  readonly definedIn?: string;
  readonly diagramX?: number;
  readonly diagramY?: number;

  /* a file of the File System view that is not an item of its own, such as .adp; a folder of such files has entries. A
     page makes these itself. */
  readonly pseudo?: true;
  readonly ignored?: boolean;
  readonly entries?: readonly Item[];
}
/* an item as the store that owns a field writes it */
export type Writable<T> = { -readonly [K in keyof T]: T[K] };

export interface Problem {
  readonly severity: Severity;
  readonly message: string;
  readonly item: Item;
  /* the files it touches, from the project's root folder; where it disables them, none is changed until it is gone */
  readonly paths: readonly string[];
  readonly disables: boolean;
  /* what repairs it: the file at a path opens as text */
  readonly action?: { readonly label: string; readonly path: string };
  /* where in that file it is, from 1, where a tool's check said so: the file opens as text there */
  readonly line?: number;
  readonly column?: number;
  /* what the program that found it calls it, as TS2322 */
  readonly toolCode?: string;
  /* who found it, as the name of a language service, where a service told it as it found it */
  readonly foundBy?: string;
}
/** How far the check of the files of an item is that is a folder; the counts, the packages that were not found and what
    checked it, as `TypeScript 6.0.3`, are of the last check that ended. */
export interface ItemChecked {
  readonly state: 'off' | 'waiting' | 'checking' | 'checked' | 'failed';
  readonly errors: number;
  readonly warnings: number;
  readonly missing: readonly string[];
  readonly by: string;
}

export interface IconChoice {
  readonly name: string;
  readonly label: string;
  readonly keywords: string;
}
export type IconGroup = readonly [category: string, icons: readonly IconChoice[]];

export interface UserInfo {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly initials: string;
}
export interface ProjectInfo {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly colour: string;
  readonly path: string;
  readonly branch: string;
  readonly about: string;
  readonly opened: string;
  readonly asset: boolean;
  readonly errors: number;
  /* the workspace its repository is in; empty for one in a folder outside every workspace */
  readonly workspaceId: string;
}
/* a workspace of who is signed in: a named folder of that person's own that holds repositories */
export interface WorkspaceInfo {
  readonly id: string;
  readonly name: string;
  readonly folder: string;
  readonly repositories: number;
}

export interface Commit {
  /* its hash as git abbreviates it, the lane it is drawn in, and its parents by their hashes */
  readonly hash: string;
  /* its whole hash, where the storage has one */
  readonly full: string;
  /* the repository it is of: nothing for the project's own, and a linked one by the id of its link. Two repositories
     may have a commit by one hash, so a commit of a log is found by both. */
  readonly root: string;
  readonly lane: number;
  readonly parents: readonly string[];
  /* the lane the line to each parent runs in; none where the storage leaves that to whoever draws */
  readonly parentLanes: readonly number[];
  readonly message: string;
  readonly author: string;
  /* who committed it, where that is somebody else than its author */
  readonly committer: string;
  readonly at: Date;
  readonly touched: ReadonlyArray<{ readonly item: Item; readonly vcs: Vcs }>;
}
/* What a log is kept to: what a branch or a tag has behind it, the commits of an author, the ones whose message holds
   a text or whose hash starts with it, and the ones of the last days, today being the first. Nothing and 0 keep it to
   nothing. */
export interface LogFilter {
  /* the repository whose log it is: nothing for the project's own, and a linked one by the id of its link */
  readonly root?: string;
  /* the log of every repository in one list, the project's own and the linked ones: root is not read then, and a
     branch keeps the project's own to it */
  readonly every?: boolean;
  readonly branch: string;
  readonly author: string;
  readonly text: string;
  readonly days: number;
}
/* A commit as it is read by itself: with its whole message, the first of the files of the project it changed, each
   with the item it is of where that is here, how many files it changed, and the branches that have it behind them. */
export interface CommitDetails {
  readonly hash: string;
  readonly parents: readonly string[];
  readonly message: string;
  readonly author: string;
  readonly email: string;
  readonly committer: string;
  readonly at: Date;
  readonly files: ReadonlyArray<ShelvedFile & { readonly item?: Item; readonly was: string }>;
  readonly fileCount: number;
  readonly branches: readonly string[];
}
/* A file as the page names one for its difference, its history and the commits of its lines: a file of an item, or a
   file by its path from the project's root folder, as one of a commit whose item is gone. */
export type FileNamed = FileOf | { readonly path: string };
/* Both texts of a file: before and after, each nothing where there is no such file, as before a file was added.
   notText says why the texts are not shown, where they are not. */
export interface FileDifference {
  readonly before: string | null;
  readonly after: string | null;
  readonly notText: string;
}
/* A file in conflict: the person's side, what both sides started from and the other side, each nothing where it has
   no such file, and the result so far, which is the file as it is on disk. notText says why the texts are not shown,
   where they are not. */
export interface Conflict {
  readonly yours: string | null;
  readonly base: string | null;
  readonly theirs: string | null;
  readonly result: string;
  readonly notText: string;
}
/* what a difference is between: the commit before, which is the one that is checked out where none is named; the
   commit after, which is the file as it is on disk where none is named; and the path the file had before, from the
   project's root folder, where it had another */
export interface Between {
  readonly from?: string;
  readonly to?: string;
  readonly was?: string;
  /* the linked repository the commits are of, by the id of its link; none for the project's own */
  readonly root?: string;
}
/* the commit that last changed a line of a file: its hash, who made it when, and the first line of its message */
export interface LineBy {
  readonly hash: string;
  readonly author: string;
  readonly at: Date;
  readonly message: string;
}
/* how a branch is reset to a commit: soft leaves the files and what is to be committed, mixed leaves the files, and
   hard leaves neither */
export type ResetWay = 'soft' | 'mixed' | 'hard';
/* A branch or a tag. A branch says which one it follows, where it follows one, and how many commits it has that that
   one has not, and the other way round. */
export interface GitRef {
  readonly name: string;
  readonly label: string;
  readonly kind: 'local' | 'remote' | 'tag';
  readonly hash: string;
  readonly upstream: string;
  readonly ahead: number;
  readonly behind: number;
}
/* A remote of the project's repository: where it fetches from, where it pushes to where that is elsewhere, and the
   branches that follow a branch of it (spec 106). */
export interface GitRemote {
  readonly name: string;
  readonly address: string;
  readonly pushAddress: string;
  readonly followedBy: readonly string[];
}
/* A linked repository as git has it beside the project's own: by the id of its link and the name the link shows by,
   with the branch or the tag the link follows, which is all that is read of it, and the branches and tags it has. It
   is read-only here, unless its link reads it as it is checked out: editable says that what is changed there is
   committed here, in that repository. */
export interface LinkedRepository {
  readonly id: string;
  readonly name: string;
  readonly at: string;
  /* true where what the link follows is a tag */
  readonly tag: boolean;
  readonly editable: boolean;
  /* the message of the commit that is checked out there */
  readonly lastMessage: string;
  readonly refs: readonly GitRef[];
  /* where it is, as its link names it: an address, or a folder of this computer (spec 106, FR-010) */
  readonly repository: string;
  /* where it goes: the address its link names, or the remotes of that folder's repository; none where it goes nowhere */
  readonly remotes: readonly GitRemote[];
}
/* a file that is not committed: its path in the folder of its item, the changelist it is in, and where it was before
   it was renamed */
export interface ChangedFile {
  readonly file: string;
  readonly vcs: Vcs;
  readonly changelist: string;
  readonly was: string;
}
export interface Change {
  /* the repository it is of: the project's own, by an empty text, or that of a link, by the id of the link */
  readonly root: string;
  readonly item: Item;
  readonly files: readonly ChangedFile[];
}
/* a file of a commit or of a rollback, as the page names one: the item it is of, and its path there */
export interface FileOf {
  readonly item: Item;
  readonly file: string;
}
export interface Changelist {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
}
/* a file of a shelved change: its path from the project's root folder, and what was done to it */
export interface ShelvedFile {
  readonly path: string;
  readonly vcs: Vcs;
}
/* Changes that were set aside under a name. deleted says that it was unshelved or deleted, and is listed as that
   until it is restored or deleted for good. */
export interface Shelved {
  readonly id: string;
  readonly name: string;
  readonly at: Date;
  readonly deleted: boolean;
  readonly files: readonly ShelvedFile[];
}

/* how an update takes in what the remote has: merged, rebased, or with the branch reset to it */
export type UpdateWay = 'merge' | 'rebase' | 'reset';
/* What an update brought in: when it was, the commits that came in, the newest first, and the files of the project
   that are another now, each by its path from the project's root folder. */
export interface UpdateInfo {
  readonly at: Date;
  readonly commits: ReadonlyArray<{
    readonly hash: string;
    readonly message: string;
    readonly author: string;
    readonly at: Date;
  }>;
  readonly files: readonly ShelvedFile[];
}

/* What a push would send: the branch that is checked out, the remote and the branch there it goes to, and the commits
   that go, the newest first, each with the files of the project it changed. newBranch says that the remote has no such branch yet and the push
   makes it; protectedBranch that nobody writes over it, so that "Force Push" is not offered. */
export interface Outgoing {
  readonly branch: string;
  readonly remote: string;
  readonly remoteBranch: string;
  readonly newBranch: boolean;
  readonly protectedBranch: boolean;
  readonly commits: ReadonlyArray<{
    readonly hash: string;
    readonly message: string;
    readonly author: string;
    readonly at: Date;
    readonly files: readonly ShelvedFile[];
  }>;
}

/* A branch, a tag or a commit beside what is checked out: the commits only it has, the commits only what is checked
   out has, both the newest first, and the files of the project that are another there. */
export interface Compared {
  readonly theirs: Outgoing['commits'];
  readonly ours: Outgoing['commits'];
  readonly files: readonly ShelvedFile[];
}
/* how a checkout goes on where local changes are in its way: it sets them aside and puts them back, or gives them up */
export type CheckoutWay = '' | 'smart' | 'force';

/* a file beside the items: its text, what it holds in a few words, and how to colour it where its name does not say */
export interface FileText extends FileState {
  readonly text: string;
  readonly holds: string;
  readonly syntax: string;
}
/* What a file is beside its text. notText says why a file is not opened: it is not text, it is too large, or it could
   not be read; nothing of such a file is shown. readOnly says that an error of the project's files touches it, and
   version is another whenever its content is. editable says that its text can be saved as text: the storage writes
   text, and no error keeps this file from being written as one. notWritten says why a document is shown and not
   changed, where the storage gave a reason. */
export interface FileState {
  readonly notText: string;
  readonly readOnly: boolean;
  readonly version: string;
  readonly editable: boolean;
  readonly notWritten?: string;
}

/* What the New Project wizard asks, and the recipes it makes a project of. A size says how large the solution is; a
   question offers options; a recipe is a set of elements that go in one area of the hierarchy. */
export interface SolutionSizeInfo {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly icon: string;
  readonly scale: number;
  readonly parts: readonly string[];
  readonly suggests: readonly string[];
  /* the field of work it is a kind of */
  readonly field: string;
}
export interface WizardOptionInfo {
  readonly id: string;
  readonly label: string;
  readonly about: string;
}
export interface WizardQuestionInfo {
  readonly id: string;
  readonly title: string;
  readonly about: string;
  readonly step: 'technology' | 'delivery';
  readonly options: readonly WizardOptionInfo[];
  /* the fields of work it is asked for; none means every field */
  readonly fields: readonly string[];
}
export interface RecipeElementInfo {
  readonly name: string;
  readonly kind: KindName;
  readonly icon: string;
  readonly children: readonly RecipeElementInfo[];
}
export interface RecipeInfo {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly area: string;
  readonly elements: readonly RecipeElementInfo[];
  readonly count: number;
}
export interface RecipeAreaInfo {
  readonly name: string;
  readonly icon: string;
}
/* an example a new project can be made as a copy of: what it shows, the branch a copy is on, and what the list of
   projects says of a copy */
export interface ProjectExampleInfo {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly icon: string;
  readonly parts: readonly string[];
  readonly branch: string;
  readonly summary: string;
  /* the field of work it is of, or empty */
  readonly field: string;
}
/* A field of work a project can be for, and a tool a project can start with, each as the tools of the build say them
   (etalii.adp spec 127). A tool is kept by its option, which brings its recipe: one item of its kind. */
export interface WizardFieldInfo {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly icon: string;
  readonly tools: readonly string[];
  readonly software: boolean;
}
export interface WizardToolInfo {
  readonly id: string;
  readonly kind: KindName;
  readonly label: string;
  readonly about: string;
  readonly keywords: readonly string[];
  readonly field: string;
  readonly icon: string;
  readonly picture: string;
  readonly usual: boolean;
  readonly here: boolean;
  readonly option: string;
  readonly recipe: string;
}
/* A service that keeps repositories, as the wizard and Manage Remotes offer it (spec 106): what it asks, and the
   patterns of a remote's address, of its page for a new repository and of its page that makes a token, each with its
   fields between { and }. */
export interface HostingServiceInfo {
  readonly id: string;
  readonly name: string;
  readonly asks: readonly string[];
  readonly address: string;
  readonly newPage: string;
  readonly tokenPage: string;
  readonly username: string;
}
/* the answers of the wizard, as a project is made of them; with an example, the project is a copy of that and the
   other answers say nothing */
export interface ProjectAnswers {
  readonly name: string;
  readonly path?: string;
  readonly branch?: string;
  readonly sizeId: string;
  readonly optionIds: readonly string[];
  readonly recipeIds: readonly string[];
  readonly exampleId?: string;
  /* the workspace it is made in where no path is given; the person's first where none is named */
  readonly workspaceId?: string;
  /* where its repository goes, as origin; nothing for "Not now" (spec 106) */
  readonly remote?: string;
  /* true for a project with nothing in it: no kind, no choice, no recipe and no example beside it (spec 125) */
  readonly empty?: boolean;
}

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
  commitMessage?: string;
  /* the conversation the Agent tool window shows; empty for one that was not started yet */
  agentConversationId: string;
  /* the groups the document area is split into; nothing while it is one group, which tabIds and documentId are */
  editors?: EditorsKept;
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
