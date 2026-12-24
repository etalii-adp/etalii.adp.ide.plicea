/* The questions of git (etalii.adp spec 109, contracts/git-questions.md). Whatever wants to know something of a
   repository, or wants something done to it, asks `git()`: one member for each row of the table of the program
   (program/run.ts), with what the row takes and a typed answer. A member that acts answers nothing.

   Two things answer. On a person's computer it is `programGit` (program/answers.ts), which runs the row and reads what
   git wrote; that reading is there and nowhere else. The program's own modules take `git` from there, so that it is the
   git that answers where no other was given. In the browser it is the browser's git, which answers from the
   clone. Where the two differ, the browser's answer is the one that is wrong. */
import type { ChangeState, Operation, RefKind } from '../storage/gen/adp/storage/v1/git_pb';

/* a file that is changed, by its path from the project's root folder */
export interface Changed {
  path: string;
  state: ChangeState;
  /* where a file that was renamed was, from the project's root folder */
  previous?: string;
}
export interface RefRead {
  name: string;
  label: string;
  kind: RefKind;
  /* the commit it points at, abbreviated and whole */
  hash: string;
  full: string;
  /* for a branch: the branch it follows, and how many commits each has that the other has not */
  upstream: string;
  ahead: number;
  behind: number;
}
/* a remote of the repository: its name and its fetch address, and its push address where that is another (spec 106) */
export interface RemoteRead {
  name: string;
  address: string;
  pushAddress: string;
}

export interface StatusRead {
  head: string;
  /* empty where no branch is checked out */
  branch: string;
  upstream: string;
  ahead: number;
  behind: number;
  /* every change by its path from the repository's folder */
  changed: Changed[];
}

/* a commit as the log has it */
export interface CommitRead {
  hash: string;
  short: string;
  parents: string[];
  author: string;
  email: string;
  /* when it was made, as RFC 3339 */
  at: string;
  /* who committed it, and when, as RFC 3339: the order git has the commits of a log in */
  committer: string;
  committed: string;
  /* its message, whole */
  message: string;
}

/* a commit of a history that is played (timeline): its hash, and when it was committed, in seconds since 1970 */
export interface MomentRead {
  hash: string;
  at: number;
}
/* a file a commit made, changed or took away, by its path from the repository's folder, with the object that holds what
   it is from then on; a file that has another name is one taken away and one made */
export interface ChangeRead {
  path: string;
  state: ChangeState;
  /* empty for a file that was taken away */
  blob: string;
}
/* a commit with who wrote it and what it changed */
export interface ChangesRead {
  hash: string;
  author: string;
  /* the first line of its message */
  subject: string;
  files: ChangeRead[];
}
/* a file of a commit, with the object that holds it */
export interface TreeFileRead {
  path: string;
  blob: string;
}

/* a file that is another between two commits, by its path from the repository's folder */
export interface FileRead {
  path: string;
  state: ChangeState;
  previous?: string;
}

export interface LineRead {
  hash: string;
  author: string;
  /* when it was made, as RFC 3339 */
  at: string;
  /* the first line of its message */
  message: string;
}

/* where a repository is, as git names it: its folder, where git keeps its own of this clone, and of every clone of it
   (which may be named from the folder that was asked) */
export interface WhereRead {
  top: string;
  own: string;
  common: string;
}
/* the last commit of what is checked out, with its short hash */
export interface LastCommitRead {
  hash: string;
  short: string;
  author: string;
  /* as ISO 8601, in the zone the author wrote it in */
  date: string;
  subject: string;
}
/* what a status says: the changes, and what is ignored (a file by its path, a folder that is ignored as a whole once,
   with a / at its end) */
export type StatusAnswer = StatusRead & { ignored: string[] };
/* a commit with the files it names, by their paths from the repository's folder */
export interface ShownRead {
  commit: CommitRead | null;
  files: FileRead[];
}
/* a merge before it is made: whether it would go through, and the files that would be in conflict */
export interface PreviewRead {
  clean: boolean;
  conflicts: string[];
}

/** What each question answers. */
export interface Answers {
  version: string;
  remotes: string[];
  remoteAddress: string;
  remotesWithAddresses: RemoteRead[];
  remoteAdd: void;
  remoteRename: void;
  remoteSetUrl: void;
  remoteRemove: void;
  /* the names of the tags a repository has at an address, without refs/tags/ */
  remoteTags: string[];
  /* empty where no branch is checked out, or no tag names the commit */
  headBranch: string;
  headTag: string;
  /* null in a repository without a commit */
  lastCommit: LastCommitRead | null;
  aheadBehind: { ahead: number; behind: number };
  where: WhereRead;
  status: StatusAnswer;
  /* the paths among those asked that are ignored */
  checkIgnore: string[];
  refs: RefRead[];
  log: CommitRead[];
  logAll: CommitRead[];
  /* every commit but the merges, the newest first, and what a part of them changed */
  timeline: MomentRead[];
  changes: ChangesRead[];
  /* the commit a branch stood at at a moment, by its first parents; empty where it was not there yet */
  stoodAt: string;
  /* every file of a commit, and how many bytes objects are, in the order they were asked; 0 for one that is not here */
  tree: TreeFileRead[];
  sizes: number[];
  /* the branches that have the commit behind them, a remote's as remote/branch */
  containing: string[];
  show: ShownRead;
  /* null where the commit has no such file */
  fileAt: Buffer | null;
  diff: FileRead[];
  blame: LineRead[];
  outgoing: CommitRead[];
  mergePreview: PreviewRead;
  checkName: void;
  add: void;
  commit: void;
  commitAs: void;
  restore: void;
  clean: void;
  forget: void;
  fetch: void;
  merge: void;
  rebase: void;
  mergeGoing: void;
  rebaseGoing: void;
  push: void;
  pushNew: void;
  branch: void;
  switch: void;
  switchDetached: void;
  branchRename: void;
  branchDelete: void;
  cherryPick: void;
  revert: void;
  reset: void;
  cherryPickGoing: void;
  revertGoing: void;
  /* a patch of the changes, as the document that is kept of them */
  patch: Buffer;
  apply: void;
  /* null where that side of the conflict has no such file */
  conflictSide: Buffer | null;
  resolveWith: void;
  cloneBare: void;
  worktree: void;
  init: void;
  clone: void;
}

/** What git is asked, by the row of git's table (program/run.ts, whose TABLE satisfies this) and the values each row
    takes: the port says it, so that it reads nothing of an adapter (etalii.adp spec 113, contracts/store-host.md GH-1). */
export interface GitRows {
  version: [];
  remotes: [];
  remoteAddress: [name: string, push: boolean];
  remotesWithAddresses: [];
  remoteAdd: [name: string, to: string];
  remoteRename: [from: string, to: string];
  remoteSetUrl: [name: string, to: string];
  remoteRemove: [name: string];
  remoteTags: [at: string];
  headBranch: [];
  headTag: [];
  lastCommit: [];
  aheadBehind: [upstream: string];
  where: [];
  status: [root: string];
  checkIgnore: [paths: readonly string[]];
  refs: [];
  log: [limit: number, skip: number, from: string, within: string];
  logAll: [limit: number, skip: number, within: string];
  timeline: [from: string, within: string];
  changes: [commits: readonly string[], within: string];
  stoodAt: [from: string, moment: number];
  tree: [at: string, within: string];
  sizes: [blobs: readonly string[]];
  containing: [commit: string];
  show: [commit: string, root: string];
  fileAt: [at: string, file: string];
  diff: [from: string, to: string, within: string];
  blame: [at: string, file: string];
  outgoing: [upstream: string, branch: string];
  mergePreview: [ours: string, theirs: string];
  checkName: [name: string];
  add: [paths: readonly string[]];
  commit: [messageFile: string, amend: boolean, paths: readonly string[]];
  commitAs: [messageFile: string, name: string, email: string, paths: readonly string[], amend?: boolean];
  restore: [paths: readonly string[]];
  clean: [paths: readonly string[]];
  forget: [paths: readonly string[]];
  fetch: [from: string];
  merge: [theirs: string];
  rebase: [onto: string];
  mergeGoing: [how: 'abort' | 'continue'];
  rebaseGoing: [how: 'abort' | 'continue'];
  push: [to: string, branch: string, as: string, force: boolean];
  pushNew: [to: string, branch: string];
  branch: [name: string, at: string];
  switch: [name: string];
  switchDetached: [at: string];
  branchRename: [from: string, to: string];
  branchDelete: [name: string, unmerged: boolean];
  cherryPick: [commit: string];
  revert: [commit: string];
  reset: [mode: 'soft' | 'mixed' | 'hard', commit: string];
  cherryPickGoing: [how: 'abort' | 'continue'];
  revertGoing: [how: 'abort' | 'continue'];
  patch: [paths: readonly string[]];
  apply: [patchFile: string];
  conflictSide: [side: 'base' | 'ours' | 'theirs', file: string];
  resolveWith: [side: 'ours' | 'theirs', file: string];
  cloneBare: [from: string, into: string];
  worktree: [into: string, at: string];
  init: [branch: string];
  clone: [from: string, into: string, at?: string];
}
export type GitRow = keyof GitRows;
export type RowValues<N extends GitRow> = GitRows[N];

/** git, as it is asked: every question in a folder, the repository's or the one a repository is made in. */
export type Git = { [N in GitRow]: (within: string, ...values: RowValues<N>) => Promise<Answers[N]> };

let given: Git | undefined;
let reference: Git | undefined;
/** What answers from now on. */
export function useGit(git: Git): void {
  given = git;
}
/** The git of the computer names itself (program/answers.ts): what answers where nothing else was given. */
export function referenceGit(git: Git): void {
  reference = git;
}
/** What answers: the git that was given, and the git of the computer where none was. */
export function git(): Git {
  const answers = given ?? reference;
  if (!answers) {
    throw new Error('No git was given to answer.');
  }
  return answers;
}

/* ---- what git's adapters are handed (etalii.adp spec 113, contracts/store-host.md, GitHost) ---------------------- */

/** What a folder that is watched says: the paths that changed, and the folders to read again where watching fails. */
export interface GitWatched {
  changed: (paths: string[]) => unknown;
  held: () => string[];
}
/** How long a hint waits before the paths are handed on, and how often a folder is read again where watching fails. */
export interface GitTiming {
  settleMs: number;
  longestMs: number;
  againMs: number;
}
/** How the system watches a folder; a test hands in one of its own. */
export type GitWatcher = (
  folder: string,
  hint: (path: string | null) => void,
  failed: (error: unknown) => void,
) => () => void;
/** A hosting service a remote may be at, as the online version lists them. */
export interface GitHosting {
  id: string;
  name: string;
  address: string;
  /* the user name a token is sent with, where the service asks for one */
  username: string;
}
/** What git's adapters need of whoever runs them, handed through the port so that git reads nothing of the program:
    the files the program keeps of its own (the git settings, an account's changelists and shelf), the watching of a
    folder, and the hosting services a remote of the online version may be at. */
export interface GitHost {
  read: (file: string) => Promise<string | null>;
  write: (file: string, text: string) => Promise<void>;
  watch: (folder: string, watched: GitWatched, timing: GitTiming, watcher?: GitWatcher) => () => void;
  timing: GitTiming;
  hosting: readonly GitHosting[];
}

let host: GitHost | undefined;
/** What git's adapters are handed from now on: the program and the worker hand it before git is asked anything. */
export function useGitHost(given: GitHost): void {
  host = given;
}
/** What git's adapters were handed. */
export function gitHost(): GitHost {
  if (!host) {
    throw new Error('git was handed no host: the program or the worker hands it first (useGitHost).');
  }
  return host;
}

/* ---- what git says of a project's root folder, as it is watched (program/status.ts, WatchedRoot) ------------------ */

/** What git says of the repository a project's root folder is in, at one moment. */
export interface RootRead {
  /* the branch that is checked out, or the tag or the commit where none is */
  branch: string;
  detached: string;
  /* the commit that is checked out, whole; empty in a repository with no commit yet */
  head: string;
  /* the message of that commit, which an amended commit starts from */
  lastMessage: string;
  upstream: string;
  ahead: number;
  behind: number;
  operation: Operation;
  fetched: string;
  refs: RefRead[];
  remotes: RemoteRead[];
  changed: Changed[];
  /* what git ignores of the project's root folder, each from there: a file, or a folder as a whole with a / at its
     end */
  ignored: string[];
  /* why git cannot be asked, where it cannot */
  unavailable: string;
  /* why no git can be run on this computer, where that is why */
  gitMissing?: string;
}
/** The repository a project's root folder is in, watched, as what answers a storage reads it (etalii.adp spec 113,
    contracts/store-host.md): the state as it was last read, and read again. */
export interface GitRoot {
  /** the repository's folder, and the project's root folder from it with / between its folders */
  readonly repository: string;
  readonly root: string;
  /** that folder, with where it is in the project: at the project's root folder, or at the link that leads to it
      (program/within.ts) */
  readonly within: { readonly root: string; readonly at: string };
  state: () => Promise<RootRead>;
  seen: () => Promise<RootRead>;
  settled: () => Promise<RootRead>;
  refresh: (tell?: boolean) => Promise<RootRead>;
  isNow: (state: RootRead) => boolean;
}
