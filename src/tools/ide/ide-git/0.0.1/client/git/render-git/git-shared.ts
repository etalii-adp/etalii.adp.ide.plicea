/* What the parts of the Git window share. */
import type { CommitShown, GitTab } from '../../git-shared';
import {
  type Commit,
  type CommitDetails,
  type Compared as ComparedWith,
  type FileNamed,
  type GitRef,
  KEYS,
  type MenuEntry,
  type Vcs,
  inFull,
} from '../../../../../../../core/client/portal/tool/kit';
import { FILES_AT_ONCE } from '../../../../../../../core/storage/changes';
import { openHistory } from '../../file-history';
import { diffOfCommit, diffWithLocal, menu, project, show, state, update as updateState } from '../../reach';
import { BRANCHES_SAID, type Listed, folderOf, mine, nameOf } from '../ref-rows';
import { sameText } from '../../../../../../../core/platform/texts/same-text';
import { leading } from '../../../../../../../core/platform/present';
import { plural, whenOf } from '../../../../../../../core/storage/text';

export interface GitWindowState {
  /* which tab of the tool window shows; "Update Info" is there once an update brought something in, and a comparison
   once a branch was put beside what is checked out */
  tab: GitTab;
  /* what was compared last, until its tab is closed: the other, what was checked out then, and what each has */
  compared: { ref: string; here: string; found: ComparedWith } | null;
  rootsNamed: boolean;
  /* The commit whose details show, as it was read by itself, and what was asked for last: a commit as the repository was
   then, so that it is read again once something moved, and not again where it was refused. A commit that is selected
   and is no longer there is not selected any more. */
  details: CommitDetails | null;
  detailsOf: string;
  /* the repository that commit is of: nothing for the project's own, and a linked one by the id of its link */
  detailsIn: string;
  /* how many files of that commit are asked for: the first ones, and more once somebody asks for more */
  filesOf: string;
  filesAsked: number;
  /* What a commit of the log offers is written where the commands of a branch are known (commits.ts), which reads this
   file: it says here what the log is to open on a commit. */
  offered: (commit: Commit, x: number, y: number) => void;
  /* and what a branch or a tag of the branch tree offers (branches.ts) */
  offeredOnRef: (ref: GitRef) => MenuEntry[];
}

/* What the Git window shows, kept while other windows are looked at. */
export const gitWindow: GitWindowState = {
  tab: 'log',
  compared: null,
  rootsNamed: false,
  details: null,
  detailsOf: '',
  detailsIn: '',
  filesOf: '',
  filesAsked: FILES_AT_ONCE,
  offered: () => undefined,
  offeredOnRef: () => [],
};

/* "Show History" of a file: the commits that changed it, in a tab of its own */
export function showHistory(file: FileNamed, name: string): void {
  openHistory(file, name);
  gitWindow.tab = 'history';
  show('git');
  mine.changed();
}

/* reads the details of a commit, for the panel beside the list */
export function readDetails(hash: string, root: string): void {
  /* a commit of a linked repository is another than the one the project's own has by the same hash */
  if (gitWindow.filesOf !== root + hash) {
    gitWindow.filesOf = root + hash;
    gitWindow.filesAsked = FILES_AT_ONCE;
  }
  const asked = `${root}${hash}@${project.git.revision}@${gitWindow.filesAsked}`;
  if (asked === gitWindow.detailsOf) {
    return;
  }
  gitWindow.detailsOf = asked;
  if (gitWindow.details && sameText(gitWindow.details.hash, hash)) {
    gitWindow.details = null;
  }
  void project.git.readCommit(hash, gitWindow.filesAsked, root).then(
    found => {
      if (gitWindow.detailsOf !== asked) {
        return;
      }
      gitWindow.details = found;
      gitWindow.detailsIn = root;
      mine.changed();
    },
    () => {
      if (gitWindow.detailsOf !== asked || !sameText(state.git.selected, hash) || state.git.selectedOf !== root) {
        return;
      }
      updateState('git', log => {
        log.selected = '';
        log.selectedOf = '';
      });
      mine.changed();
    },
  );
}

/* a commit as its details show it: as it was read by itself, and until then as the log has it */
export function shownOf(commit: Listed, root: string, now: Date): CommitShown {
  const read = gitWindow.details?.hash === commit.hash && gitWindow.detailsIn === root ? gitWindow.details : null;
  const [subject, ...rest] = leading((read?.message ?? commit.message).split('\n'), 1);
  const groups: Array<{
    item?: Commit['touched'][number]['item'] | undefined;
    vcs: Vcs;
    files: Array<CommitShown['groups'][number]['files'][number]>;
  }> = [];
  for (const [at, file] of (read?.files ?? []).entries()) {
    let group = groups.find(one => one.item === file.item);
    if (!group) {
      groups.push((group = { item: file.item, vcs: file.vcs, files: [] }));
    }
    group.files.push({ at, name: nameOf(file.path), folder: folderOf(file.path), vcs: file.vcs });
  }
  const branches = read?.branches ?? [];
  const more = branches.length - BRANCHES_SAID;
  const unlisted = read ? read.fileCount - read.files.length : 0;
  return {
    subject,
    body: rest.join('\n').trim(),
    hash: commit.hash,
    author: commit.author,
    committer: commit.committer,
    when: { words: whenOf(commit.at, now), inFull: inFull(commit.at) },
    branches: branches.length
      ? `In ${plural(branches.length, 'branch', 'branches')}: ` +
        branches.slice(0, BRANCHES_SAID).join(', ') +
        (more > 0 ? ` and ${more} more` : '')
      : '',
    allBranches: branches.join(', '),
    groups: read ? groups : (commit.touched ?? []).map(touched => ({ ...touched, files: [] })),
    moreFiles: unlisted > 0 ? `${unlisted.toLocaleString('en-US')} more ${unlisted === 1 ? 'file' : 'files'}…` : '',
  };
}

/* "Show Diff" of a file of the commit whose details show: what the commit did to it */
export function fileDiff(at: number): void {
  const file = gitWindow.details?.files[at];
  if (gitWindow.details && file) {
    diffOfCommit({ path: file.path }, nameOf(file.path), gitWindow.details, file.was, gitWindow.detailsIn);
  }
}

/* what a file of that commit offers */
export function fileMenu(at: number, x: number, y: number): void {
  const [commit, file] = [gitWindow.details, gitWindow.details?.files[at]];
  if (!commit || !file) {
    return;
  }
  const [named, name] = [{ path: file.path }, nameOf(file.path)];
  /* a file of a linked repository is read, and is not one of the files that are checked out here */
  const own = !gitWindow.detailsIn;
  menu(
    [
      {
        label: 'Show Diff',
        shortcut: KEYS.diff,
        icon: 'diff',
        action: () => {
          fileDiff(at);
        },
      },
      own && {
        label: 'Compare with Local',
        action: () => {
          diffWithLocal(named, name, commit.hash);
        },
      },
      own && '-',
      own && {
        label: 'Show History',
        icon: 'clock',
        action: () => {
          showHistory(named, name);
        },
      },
    ],
    x,
    y,
  );
}
