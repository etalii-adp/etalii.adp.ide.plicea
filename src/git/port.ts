/* The questions of git (etalii.adp spec 109, contracts/git-questions.md). Whatever wants to know something of a
   repository, or wants something done to it, asks `git()`: one member for each row of the table of the program
   (program/run.ts), with what the row takes and a typed answer. A member that acts answers nothing.

   Two things answer. On a person's computer it is `programGit` (program/answers.ts), which runs the row and reads what
   git wrote; that reading is there and nowhere else. The program's own modules take `git` from there, so that it is the
   git that answers where no other was given. In the browser it is the browser's git, which answers from the
   clone. Where the two differ, the browser's answer is the one that is wrong. */
import type { ChangeState, RefKind } from '../storage/gen/adp/storage/v1/git_pb';
import type { GitRow, RowValues } from './program/run';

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
  if (!answers) throw new Error('No git was given to answer.');
  return answers;
}
