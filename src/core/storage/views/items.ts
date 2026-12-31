/* The items of a project, their kinds and links, and what is said of its people, commits and files. */
import type { KindName, Point } from '../../platform/shapes';

export type { KindName, Point };

/* a tool of the document area, as a kind of item that opens in one names it (the tool.ts of the tool's folder);
   the tools are the catalogue's, and no list of them is kept here. It is the id of the tool; or what several kinds
   share, the text editor or a designer of library-designers. */
export type ToolName = KindName | 'code' | 'form' | 'check' | 'flow';
export type ToolWord = 'Diagram' | 'Designer' | 'Editor';

export interface KindInfo {
  readonly name: KindName;
  readonly label: string;
  readonly icon: string;
  readonly colour: string;
  /* its type, the media type its files name it by (adp/<tool>@<version>) */
  readonly type?: string | undefined;
  /* how an item of this kind is stored: a file suffix, the files of its folder, or '@' for inside its parent's file */
  readonly stored?: string | readonly string[] | undefined;
  readonly tool?: ToolName | undefined;
  /* its tool reads and writes real files: it opens in that tool wherever its file is */
  readonly files?: boolean | undefined;
  /* the document its tool reads is the text of its file as it is */
  readonly text?: boolean | undefined;
  /* its file is no text: the document is the file's bytes, as one text in base64 */
  readonly binary?: boolean | undefined;
  /* the other endings a file of it may have */
  readonly also?: readonly string[] | undefined;
  /* an item of it can be started: the Run menu lists the items of such kinds */
  readonly runs?: boolean | undefined;
  /* the endings of the files whose programs its tool debugs: the code editor offers breakpoints beside their lines */
  readonly debugs?: readonly string[] | undefined;
  /* its tool builds, tests or runs something whose output the Console tool window shows */
  readonly outputs?: boolean | undefined;
  /* an item of it adds nothing to its folder but holds items: a plain folder of a level can be made into one */
  readonly inherits?: boolean | undefined;
  /* a plain file of a level whose name ends in its stored ending can be made an item of it, keeping the file */
  readonly adopts?: boolean | undefined;
  /* an item of it can show on its level's canvas as a note whose text is its file, in the place of its card */
  readonly notes?: boolean | undefined;
  /* the keys the entry of one of its files may carry, in their order, with the values each may take where it is one
     of some (etalii.adp spec 117, FR-016) */
  readonly entryKeys?:
    | ReadonlyArray<{
        readonly key: string;
        readonly choices: readonly string[];
        readonly title?: string;
      }>
    | undefined;
}

/* modified, or added and not committed */
/* what git says of a file: modified, added, deleted, renamed, unversioned, or in conflict */
export type Vcs = 'M' | 'A' | 'D' | 'R' | 'U' | 'C';
export type ViewMode = 'logical' | 'files';
export type Severity = 'error' | 'warning' | 'info';

/* a repository linked in at an item and following a branch or a tag: one from outside the project, or the project's
   own, named by a dot, with the folder in it whose project is linked */
export interface RepoLink {
  readonly repo: string;
  readonly ref: string;
  readonly refs: readonly string[];
  readonly resolved: string;
  readonly root?: string | undefined;
  /** true where the folder is read as it is checked out: what is under the link is changed there */
  readonly editable?: boolean | undefined;
  /** the name the files of what it leads to go by, where they are named after their folder */
  readonly called?: string | undefined;
}

export type Relation = readonly [from: Item, to: Item, label: string];

/* A note on a level's canvas: where it is and how large, its color by name, its text as Markdown, and who added it and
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
  readonly children?: readonly Item[] | undefined;
  readonly childCount?: number | undefined;
  /* an icon chosen for this item, in place of the icon of its kind, and a color chosen for its icon */
  readonly icon?: string | undefined;
  readonly colour?: string | undefined;
  /* the keys its kind lets the entry of its file carry, with their values (etalii.adp spec 117, FR-016) */
  readonly entryKeys?: Readonly<Record<string, string>> | undefined;
  /* the tools added to it, as the .NET xUnit tests to a solution: each the type of a tool without a version, as
     adp/code-dotnet-tests-xunit; the ways they add show on it alone */
  readonly tools?: readonly string[] | undefined;
  /* made and not yet given content */
  readonly fresh?: boolean | undefined;
  /* a level: the kinds it takes, and the repository it comes from */
  readonly accepts?: readonly KindName[] | undefined;
  readonly link?: RepoLink | undefined;
  /* a level on the canvas: the flows between its children */
  readonly flows?: ReadonlyArray<readonly [from: Item, to: Item]> | undefined;
  /* an application's source: the name it has on disk where that is not made from the item's name, the files its folder
     holds beside its items, and the ones git ignores */
  readonly file?: string | undefined;
  readonly files?: readonly string[] | undefined;
  readonly ignoredFiles?: readonly string[] | undefined;

  /* from the levels: how it shows where it has a setting of its own, the layout its canvas shares, the places of the
     cards a person moved, and the notes on its canvas */
  readonly mode?: ViewMode | undefined;
  readonly showAll?: boolean | undefined;
  readonly shared?: ReadonlyMap<string, Point> | undefined;
  readonly own?: ReadonlyMap<string, Point> | undefined;
  readonly notes?: readonly Note[] | undefined;

  /* from git: whether it has changes that are not committed, and who last changed it */
  readonly vcs?: Vcs | undefined;
  readonly lastChange?: string | undefined;

  /* from the content of an ontology model: its relations; and for an entity type its attributes as "name: type", which
     of them are required, the model it is defined in when it is a reference, and its place in the diagram */
  readonly relations?: readonly Relation[];
  readonly attributes?: readonly string[];
  readonly required?: readonly boolean[];
  readonly definedIn?: string | undefined;
  readonly diagramX?: number | undefined;
  readonly diagramY?: number | undefined;

  /* a file of the File System view that is not an item of its own, such as .adp; a folder of such files has entries. A
     page makes these itself. */
  readonly pseudo?: true;
  readonly ignored?: boolean;
  readonly entries?: readonly Item[] | undefined;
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
  readonly files: ReadonlyArray<ShelvedFile & { readonly item?: Item | undefined; readonly was: string }>;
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
/* a file of a commit or of a rollback, as the page names one: the item it is of, and its path there */
export interface FileOf {
  readonly item: Item;
  readonly file: string;
}
/* a file of a shelved change: its path from the project's root folder, and what was done to it */
export interface ShelvedFile {
  readonly path: string;
  readonly vcs: Vcs;
}
