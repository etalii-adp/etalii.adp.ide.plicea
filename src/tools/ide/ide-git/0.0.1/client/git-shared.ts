/* What git.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Commit, Item, Vcs } from '../../../../../core/client/common/tool/kit';
import type { VNode, ComponentChild } from 'preact';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import { useState } from 'preact/hooks';

/* a branch or a tag in the list: what it is called, what it shows as, whether it is the one that is checked out and
   whether the log is kept to it; note is what stands behind it, and behind and ahead how many commits a local branch
   has to take in and to push, drawn as the title bar draws them. depth is how many folders it is in, and a folder of
   branches is a row that is only there to be read. as is what the row is found by where that is not its name. */
export interface RefRow {
  name: string;
  label: string;
  icon: string;
  current: boolean;
  selected: boolean;
  note?: string;
  behind?: number;
  ahead?: number;
  depth?: number;
  folder?: boolean;
  as?: string;
  /* what it is among the refs of git: a local branch, one of a remote, or a tag; and of a folder, whether it shows
     what is in it */
  kind?: string;
  open?: boolean;
}

/* a label on a commit: a branch or a tag that is at it */
export interface RefLabel {
  name: string;
  colour: string;
  head: boolean;
}

/* a row of the log: a commit by its place in the log, when it was made in a few words, the labels on it, and whether
   it is the selected one */
export interface LogRow {
  at: number;
  commit: Commit;
  when: string;
  labels: readonly RefLabel[];
  selected: boolean;
  /* the repository it is of, where the log has the commits of several: its name, its colour, and whether the name
     shows beside the stripe in that colour, in a column as wide as the longest of the names, in letters */
  root?: { name: string; colour: string; named: boolean; letters: number };
}

/* the graph beside the log: a line from a commit to each of its parents, and a dot per commit */
export interface Graph {
  lines: ReadonlyArray<{ d: string; colour: string }>;
  dots: ReadonlyArray<{ x: number; y: number; colour: string }>;
  width: number;
  height: number;
}

/* The commit whose details show: the first line of its message and the rest of it, who made it when, in a few words
   and in full, who committed it where that is somebody else, the branches that have it, in a line and all of them,
   and its files under the item they are of. */
export interface CommitShown {
  subject: string;
  body: string;
  hash: string;
  author: string;
  committer: string;
  when: { words: string; inFull: string };
  branches: string;
  allBranches: string;
  groups: ReadonlyArray<{
    item?: Item | undefined;
    vcs: Vcs;
    /* at is which of the files that were read it is */
    files: ReadonlyArray<{ at: number; name: string; folder: string; vcs: Vcs }>;
  }>;
  /* how many files more the commit has than are listed, in words, where it has more */
  moreFiles: string;
}

/* what the Git tool window asks for; a filter gets its button, for the menu that goes under it */
export interface GitActions {
  search: (text: string) => void;
  branches: (button: HTMLElement) => void;
  users: (button: HTMLElement) => void;
  dates: (button: HTMLElement) => void;
  fetch: () => void;
  /* the repositories whose log can show are offered, where the project has linked ones */
  repositories: (button: HTMLElement) => void;
  /* the stripe of a commit's repository was clicked: the names of the repositories show, or no longer */
  nameRoots: () => void;
  keepTo: (ref: string) => void;
  /* a folder of branches is closed, or opened again */
  fold: (folder: string) => void;
  /* a branch or a tag is asked for what can be done with it */
  refMenu: (row: RefRow, x: number, y: number) => void;
  /* the bar between the branches and the log, or between the log and the commit, is taken hold of */
  resize: (part: 'branches' | 'details', event: PointerEvent) => void;
  /* a commit is selected, and asked for what can be done with it */
  select: (commit: Commit) => void;
  /* more of the files of the commit whose details show are listed */
  moreFiles: () => void;
  /* a file of that commit is asked for its difference, and for what can be done with it */
  fileDiff: (at: number) => void;
  fileMenu: (at: number, x: number, y: number) => void;
  menu: (commit: Commit, x: number, y: number) => void;
  /* the list of commits was scrolled */
  scrolled: (rows: HTMLElement) => void;
  open: (itemId: string) => void;
}

/* the small arrow of a button that opens a list under itself */
export const Drop = (): VNode => ico('dropdown', 'c-muted drop');

/* the tabs of the tool window, which are there once an update brought something in: the log, and what came in, with
   when that was; close takes "Update Info" away */
export type GitTab = 'log' | 'update' | 'compare' | 'history';

/* a tab beside the log: what it says, what closing it is called, and what closes it */
export interface MoreTab {
  id: Exclude<GitTab, 'log'>;
  label: ComponentChild;
  closes: string;
  close: () => void;
}

/* a commit that came in with an update, with when it was made in a few words and in full */
export interface IncomingRow {
  hash: string;
  message: string;
  author: string;
  when: string;
  inFull: string;
}

/* a commit of the history of a file, with when it was made in a few words and in full */
export interface HistoryRow extends IncomingRow {
  selected: boolean;
}

/* a commit that goes out with a push: its message, and who made it when, which shows when it is pointed at */
export interface OutgoingRow {
  hash: string;
  message: string;
  about: string;
}

/* a folder of the files a push sends, with the files of it by their names */
export interface OutgoingFolder {
  folder: string;
  files: ReadonlyArray<{ name: string; vcs: Vcs }>;
}

/* what PushForm is drawn with (usePushForm) */
export interface DrawnPushForm {
  chosen: number;
  choose: Dispatch<StateUpdater<number>>;
  define: ComponentChild;
  branch: string;
  remote: string;
  remoteBranch: string;
  isNew: boolean;
  rows: readonly OutgoingRow[];
  filesOf: (commit: number) => readonly OutgoingFolder[];
  count: (files: number) => string;
}

/* what PushForm shows and what its events do, worked out before it is drawn */
export function usePushForm({
  define,
  branch,
  remote,
  remoteBranch,
  isNew,
  rows,
  filesOf,
  count,
}: {
  /* what is asked of a repository with no remote, or nothing */
  define: ComponentChild;
  branch: string;
  remote: string;
  remoteBranch: string;
  isNew: boolean;
  rows: readonly OutgoingRow[];
  filesOf: (commit: number) => readonly OutgoingFolder[];
  count: (files: number) => string;
}): DrawnPushForm {
  const [chosen, choose] = useState(-1);
  return { chosen, choose, define, branch, remote, remoteBranch, isNew, rows, filesOf, count };
}
