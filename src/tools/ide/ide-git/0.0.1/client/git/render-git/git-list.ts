/* The commits the Git window lists, and their graph. */
import { EVERY_ROOT, type project, refused, state, update as updateState } from '../../reach';
import { type Listed, NEAR_THE_END, OWN, mine } from '../ref-rows';
import { graphOf, labelsOf } from '../../git-graph';
import { gitWindow } from './git-shared';
import type { GitLog } from '../../../../../../../core/client/contract/types';
import type { Commit } from '../../../../../../../core/client/portal/tool/kit';
import type { Graph, RefLabel } from '../../git-shared';

/** What the rest of it takes of this. */
export interface GitListParts {
  readonly listed: Commit | undefined;
  readonly linked: (typeof project.git)['linked'][number] | undefined;
  readonly every: boolean;
  readonly labels: Map<string, RefLabel[]>;
  readonly roots: string[];
  readonly letters: number;
  readonly graph: Graph;
  readonly again: () => void;
  readonly readOn: (rows: HTMLElement) => void;
}

/* what it is handed */
interface GitListPartsGiven {
  readonly git: typeof project.git;
  readonly log: GitLog;
  readonly commits: readonly Commit[];
}

/** The commits the Git window lists, and their graph. */
export function makeGitList({ git, log, commits }: GitListPartsGiven): GitListParts {
  /* a linked repository whose link is gone has no log any more: that of every repository shows */
  const linked = git.linked.find(one => one.id === log.root);
  /* the window's state says so once this is drawn: what draws changes no state */
  if (log.root && log.root !== EVERY_ROOT && !linked) {
    queueMicrotask(() => {
      if (state.git.root === log.root) {
        updateState('git', kept => void (kept.root = EVERY_ROOT));
      }
    });
  }
  /* Where the project has linked repositories, the log is that of all of them in one list, each commit with the
     repository it is of, until it is kept to one. A branch is one of the project's own repository, and keeps the log
     to that one. */
  const every = !!git.linked.length && log.root === EVERY_ROOT && !log.branch;
  const roots = every ? ['', ...git.linked.map(one => one.id)] : [];
  const letters = Math.max(OWN.length, ...git.linked.map(one => one.name.length));
  /* the storage keeps the log to what the filters say, and the log shows again once it is read so; of a linked
     repository it is the log of what its link follows */
  const kept = git.keepLogTo({
    root: linked ? linked.id : '',
    every,
    branch: linked ? '' : (log.branch ?? ''),
    author: log.user ?? '',
    text: log.search,
    days: log.days ?? 0,
  });
  if (kept) {
    void kept.then(mine.changed);
  }
  /* what a filter changed is the window's state, which draws the log again; the rest is the tool window's own */
  const again = mine.changed;
  /* whole says that every commit of what the log is kept to shows: all of them, or all a branch has behind it */
  const whole = !Boolean(log.search || log.user || log.days);
  const graph = graphOf(commits, whole, git.more);
  /* the branches and tags that are at a commit: those of the project's own repository, and of a linked one what its
     link follows and the branches and tags there */
  const labels = labelsOf([
    ...(linked ? [] : [{ root: '', refs: git.refs, head: git.branch }]),
    ...(linked ? [linked] : every ? git.linked : []).map(one => ({ root: one.id, refs: one.refs, head: one.at })),
  ]);
  /* Near the end of what is read, the next commits are read: as the list is scrolled, and where what is read does not
     fill it, as of a log that is kept to a text few commits have. A list that does not show reads nothing. */
  const readOn = (rows: HTMLElement): void => {
    if (git.more && rows.clientHeight && rows.scrollTop + rows.clientHeight > rows.scrollHeight - NEAR_THE_END) {
      void git.moreLog().then(mine.changed, refused);
    }
  };
  /* The commit whose details show: the one that is selected, and the newest one where none is. A commit that is
     selected stays so where the log is kept to something it is not part of: its details are what was read of it. */
  /* one that is not listed and that no branch has any more was gone with its branch: git still reads it, as nothing
     takes a commit away at once, but it is selected no more and the newest one shows */
  const isListed = (commit: Listed & { root: string }) =>
    commit.hash === log.selected && commit.root === log.selectedOf;
  if (
    log.selected &&
    !commits.some(isListed) &&
    gitWindow.details?.hash === log.selected &&
    gitWindow.detailsIn === log.selectedOf &&
    !gitWindow.details.branches.length
  ) {
    log.selected = '';
    log.selectedOf = '';
  }
  const listed = commits.find(isListed) ?? (log.selected ? undefined : commits[0]);
  return { listed, linked, every, labels, roots, letters, graph, again, readOn };
}
